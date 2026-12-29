#!/bin/sh

# if [ ! -f etc/key.pem ]; then
# 	echo "Generating SSL key"
# 	openssl req -x509 -newkey rsa:4096 -sha256 -days 3650 -nodes -keyout etc/key.pem -out etc/cert.pem -subj "/CN=news.localhost"
# fi

# innd, innfeed and nnrpd log through syslog. Start a small syslog daemon first, so that every
# message, also the reason why innd refuses to start, reaches the output of the container.
# /etc/syslog.conf sends everything to stdout, so `docker logs` shows it.
busybox syslogd -n -S &
syslogd_pid=$!

# INN keeps its data in two volumes (see docker-compose.yml). A host folder used as a volume starts
# empty, so add the starting files of the image that are missing. Existing data is never replaced.
cp -a --update=none /usr/local/share/ome/news-db/. /var/lib/news/
cp -a --update=none /usr/local/share/ome/news-spool/. /var/spool/news/
chown news:news /var/lib/news /var/spool/news

# Render templates from the runtime config so credentials never end up in the image.
OME_CONFIG="${OME_CONFIG:-/run/secrets/ome_config}"
if [ ! -f "${OME_CONFIG}" ]; then
	echo "Config not found at ${OME_CONFIG}; mount config.json there." >&2
	exit 1
fi
python3 /usr/local/lib/ome/check_config.py "${OME_CONFIG}" || exit 1
# The public keys of the libraries whose signed newgroups this node accepts. Checked
# before the templates, because control.ctl.local trusts the same libraries.
python3 /usr/local/lib/ome/library_keys.py || exit 1
find /etc/news /usr/local/bin -name '*.j2' -exec \
	python3 /usr/local/lib/ome/render_config.py "${OME_CONFIG}" {} + || exit 1
chown root:news /etc/news -R
chmod a+x /usr/local/bin/preseed.sh

# innfeed quietly ignores a wrong reconnect time, so check the values from config.json here.
initial=$(sed -n 's/^[[:space:]]*initial-reconnect-time:[[:space:]]*//p' /etc/news/innfeed.conf)
max=$(sed -n 's/^[[:space:]]*max-reconnect-time:[[:space:]]*//p' /etc/news/innfeed.conf)
for seconds in "${initial}" "${max}"; do
	case "${seconds}" in
	'' | *[!0-9]* | 0*)
		echo "innfeed reconnect times in config.json must be whole seconds, 1 or more: got '${initial}' and '${max}'" >&2
		exit 1
		;;
	esac
done
if [ "${initial}" -gt "${max}" ]; then
	echo "innfeed initial_reconnect_time (${initial}) in config.json is longer than max_reconnect_time (${max})" >&2
	exit 1
fi

# innfeed keeps the backlog for an unreachable peer in memory: after a short outage it stays there
# until something restarts innfeed, and a power cut loses it (#308). A normal INN install flushes
# innfeed every night from cron (news.daily); this image has no cron, so flush it here instead.
# Default every 5 minutes (agreed with ISKME); the peering tests set a shorter interval.
flush_interval="${OME_INNFEED_FLUSH_INTERVAL:-300}"
case "${flush_interval}" in
'' | *[!0-9]* | 0*)
	echo "OME_INNFEED_FLUSH_INTERVAL must be whole seconds, 1 or more: got '${flush_interval}'" >&2
	exit 1
	;;
esac

# Seeding (#362): this node sends every newsgroup and card to its peers, so a peer that
# joins late gets them. A new peer soon after the start, then every peer once a day; an
# unreachable peer is tried again at every check. The peering tests set shorter times.
seed_first_wait="${OME_SEED_FIRST_WAIT:-30}"
seed_retry="${OME_SEED_RETRY:-300}"
seed_interval="${OME_SEED_INTERVAL:-86400}"
seed_group_wait="${OME_SEED_GROUP_WAIT:-30}"
for setting in "OME_SEED_FIRST_WAIT=${seed_first_wait}" "OME_SEED_RETRY=${seed_retry}" \
	"OME_SEED_INTERVAL=${seed_interval}" "OME_SEED_GROUP_WAIT=${seed_group_wait}"; do
	case "${setting#*=}" in
	'' | *[!0-9]* | 0*)
		echo "${setting%%=*} must be whole seconds, 1 or more: got '${setting#*=}'" >&2
		exit 1
		;;
	esac
done

. /usr/lib/news/innshellvars

# A container that was killed (power cut, crash, a Docker stop timeout that ran out) keeps these
# files. innd then finds its own PID in the old innd.pid, thinks it is already running and exits
# without a message, so the node stays down. Nothing of INN runs yet at this point, so they are
# safe to remove. Articles, history and the innfeed backlog (*.input, *.output) are not touched.
for stale in "${PATHRUN}"/*.pid "${PATHRUN}/control" "${PATHRUN}/nntpin" "${PATHSPOOL}"/innfeed/*.lock; do
	if [ -e "${stale}" ]; then
		echo "Removing ${stale} left by a previous run" >&2
		rm -f "${stale}"
	fi
done

# Once, after the update to seeding (#362): forget the old cards innd refused and remembered,
# so the peers can send them now. As user news, like innd, before innd starts.
if ! setpriv --reuid=news --regid=news --init-groups /usr/local/lib/ome/forget-refusals.sh; then
	echo "Could not forget the old refusals: history is unchanged, trying again at the next start" >&2
fi

# Support for implicit TLS
nnrpd -D -p 563 -S

# This script runs as root, so innd would inherit HOME=/root. pgpverify runs gpg1 as user
# news, which cannot create /root/.gnupg, and then refuses every signed newgroup.
HOME=$(getent passwd news | cut -d: -f6)
export HOME

# innd only acts on SIGTERM when it next wakes up, which can take minutes on a quiet node, so
# Docker would kill it and leave innd.pid behind. This script stays in front instead and turns
# Docker's stop signal into a clean "ctlinnd shutdown".
/usr/lib/news/bin/innd "$@" &
innd_pid=$!

# The flush writes innfeed's backlog to disk and restarts innfeed, which then sends it. The loop
# runs next to innd. A flush should never fail (innfeed! is always in newsfeeds); if it does,
# the backlog is not sent, so say why in the logs and try again next time.
(
	while sleep "${flush_interval}"; do
		if ! out=$(ctlinnd -t 30 flush 'innfeed!' 2>&1); then
			echo "Flushing innfeed failed, trying again in ${flush_interval} s: ${out}" >&2
		fi
	done
) &
flusher_pid=$!

# As user news, like innd: a root process that writes in the folders of news could be
# tricked by a link into overwriting any file of the system.
setpriv --reuid=news --regid=news --init-groups python3 /usr/local/lib/ome/seed_peers.py --loop \
	--first-wait "${seed_first_wait}" --retry "${seed_retry}" \
	--interval "${seed_interval}" --group-wait "${seed_group_wait}" &
seeder_pid=$!

stopping=
# shellcheck disable=SC2317,SC2329  # Called by the trap below (SC2317 before shellcheck 0.11)
stop_innd() {
	[ -n "${stopping}" ] && return  # A second signal: the shutdown is already running
	stopping=1
	kill "${flusher_pid}" "${seeder_pid}" 2>/dev/null  # No flush or seeding during the shutdown
	ctlinnd shutdown "container stop" >/dev/null 2>&1 || kill "${innd_pid}"
}
trap stop_innd TERM INT

# wait returns early when a stop signal runs the trap. Only then is innd still shutting down, so
# wait until it is gone: another signal can end a wait early too, and if this script (PID 1)
# ended now, the kernel would kill innd halfway. Otherwise innd stopped by itself and rc is
# already its exit code.
wait "${innd_pid}"
rc=$?
if [ -n "${stopping}" ]; then
	while kill -0 "${innd_pid}" 2>/dev/null; do  # Signal 0 only checks that innd still runs
		wait "${innd_pid}"
		rc=$?
	done
fi
kill "${flusher_pid}" "${seeder_pid}" 2>/dev/null  # Also when innd stopped by itself

# innd tells innfeed to stop. innfeed then saves its backlog, removes innfeed.pid and exits.
# Wait for that (at most 20 s), or the kernel kills innfeed when this script ends. The pid file,
# not the process, tells when it is done: an exited innfeed stays a zombie of this script.
n=0
while [ -f "${PATHRUN}/innfeed.pid" ] && [ "${n}" -lt 40 ]; do
	sleep 0.5
	n=$((n + 1))
done

# The nnrpd for port 563 runs on its own. Stop it too, so it leaves no nnrpd-563.pid behind.
if [ -f "${PATHRUN}/nnrpd-563.pid" ]; then
	kill "$(cat "${PATHRUN}/nnrpd-563.pid")" 2>/dev/null
	rm -f "${PATHRUN}/nnrpd-563.pid"
fi
# Stop syslogd last, so the messages of the shutdown are in the logs too. A short pause lets it
# write what is still in its socket.
sleep 0.5
kill "${syslogd_pid}" 2>/dev/null
exit "${rc}"  # The exit code of innd becomes the exit code of the container
