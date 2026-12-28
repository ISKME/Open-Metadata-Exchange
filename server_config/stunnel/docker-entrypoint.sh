#!/bin/sh

# Render stunnel.conf from the runtime config, check the certificates and start stunnel
# in the foreground.
OME_CONFIG="${OME_CONFIG:-/run/secrets/ome_config}"
if [ ! -f "${OME_CONFIG}" ]; then
	echo "Config not found at ${OME_CONFIG}; mount config.json there." >&2
	exit 1
fi
python3 /usr/local/lib/ome/check_config.py "${OME_CONFIG}" || exit 1

# Reads one thing from config.json: enabled, cert_dir, hostname, or the peers as "name dns_name".
config() {
	python3 -c '
import json, sys
config = json.load(open(sys.argv[1]))
tls = config.get("tls", {})
what = sys.argv[2]
if what == "enabled":
    print("yes" if tls.get("enabled", True) else "no")
elif what == "cert_dir":
    print(tls.get("cert_dir", "/certs"))
elif what == "hostname":
    print(config["hostname"])
else:
    for peer in config["peers"]:
        print(peer["name"], peer["dns_name"])
' "${OME_CONFIG}" "$1"
}

if [ "$(config enabled)" != yes ]; then
	echo '"tls": {"enabled": false} is set in config.json, but this node peers over TLS: remove it from config.json. Plain NNTP between peers is only for development (docker-compose.yml in the repository).' >&2
	exit 1
fi

cert_dir=$(config cert_dir)
hostname=$(config hostname)

# Stop with a clear message here, not with a TLS error later in the log of stunnel.
for file in "${cert_dir}/own.crt" "${cert_dir}/own.key"; do
	if [ ! -r "${file}" ]; then
		echo "Certificate file ${file} not found." >&2
		exit 1
	fi
done
if ! openssl x509 -in "${cert_dir}/own.crt" -noout -checkhost "${hostname}" | grep -q 'does match'; then
	echo "${cert_dir}/own.crt is not a certificate for ${hostname} (the hostname in config.json)." >&2
	exit 1
fi
config peers | while read -r name dns_name; do
	file="${cert_dir}/peers/${name}.crt"
	if [ ! -r "${file}" ]; then
		echo "Certificate ${file} of peer ${name} not found." >&2
		exit 1
	fi
	if ! openssl x509 -in "${file}" -noout -checkhost "${dns_name}" | grep -q 'does match'; then
		echo "${file} is not a certificate for ${dns_name} (the dns_name of peer ${name})." >&2
		exit 1
	fi
done || exit 1

# The service that takes every connection from a peer without a service of its own refuses
# them all: it only trusts a certificate of which the key is thrown away right here.
openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 3650 \
	-subj "/CN=nobody" -keyout /dev/null -out /tmp/nobody.crt 2>/dev/null || exit 1

python3 /usr/local/lib/ome/render_config.py "${OME_CONFIG}" /etc/stunnel/stunnel.conf.j2 || exit 1

# This container shares a network that a small holder container owns (see deploy/compose.yaml),
# so that network stays the same when the NNTP container restarts: stunnel keeps working.
exec stunnel4 /etc/stunnel/stunnel.conf
