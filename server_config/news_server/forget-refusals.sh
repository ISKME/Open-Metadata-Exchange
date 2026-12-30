#!/bin/sh
# Once per node, at the first start after the update to seeding (#362).
#
# Before that update, innd refused cards older than 10 days (artcutoff) and remembered
# every refusal in its history. A peer that now sends all its cards would be refused
# again, for good. This forgets those refusals: the lines of history without a storage
# token. Cards this node has keep their line, so they still arrive only once.
#
# Runs as user news, before innd starts. Writes the new history next to the old one and
# only replaces it when the new index is built, so a failure leaves the node as it was.
set -eu

. /usr/lib/news/innshellvars

cd "${PATHDB}"
stamp=ome-forgot-refusals
if [ -e "${stamp}" ]; then
	exit 0
fi

if [ -s history ]; then
	# A line is "[hash]<TAB>times<TAB>token"; a remembered refusal has no token
	awk -F '\t' 'NF >= 3 && $3 != ""' history >history.ome-new
	kept=$(wc -l <history.ome-new)
	forgotten=$(($(wc -l <history) - kept))
	if [ "${forgotten}" -gt 0 ]; then
		makedbz -f history.ome-new -s "$((kept + 1))"
		for part in "" .dir .hash .index; do
			mv "history.ome-new${part}" "history${part}"
		done
		echo "Forgot ${forgotten} cards this node refused before seeding (#362), so its peers can send them again" >&2
	fi
	rm -f history.ome-new history.ome-new.dir history.ome-new.hash history.ome-new.index
fi

date -u >"${stamp}"
