#!/bin/sh
# Generate the self-signed certificates for the TLS peering test. Test use only.
#
#   <out>/<node>/own.crt, own.key, peers/<peer>.crt
#                                  the folder of each node, as a real node has it ("tls.cert_dir"
#                                  in node-*.json): its own certificate and key, and the
#                                  certificate of each peer
#   <out>/<name>.crt, <name>.key   the same certificates in one place, for the intruder probes
#                                  (node-a, node-b, node-c, and intruder, which nobody trusts)
#
# There is no CA: each node trusts exactly the certificates of its peers.
# Every container can read every file here because the test uses one volume; a real node only
# has its own key. Usage: gen-certs.sh <output directory>
set -eu

out="${1:?usage: gen-certs.sh <output directory>}"
nodes="node-a node-b node-c"
mkdir -p "${out}"

for name in ${nodes} intruder; do
	openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes \
		-keyout "${out}/${name}.key" -out "${out}/${name}.crt" \
		-days 30 -subj "/CN=${name}" -addext "subjectAltName=DNS:${name}" 2>/dev/null
	chmod 0644 "${out}/${name}.crt"
	chmod 0600 "${out}/${name}.key"
done

for node in ${nodes}; do
	mkdir -p "${out}/${node}/peers"
	cp -p "${out}/${node}.crt" "${out}/${node}/own.crt"
	cp -p "${out}/${node}.key" "${out}/${node}/own.key"
	for peer in ${nodes}; do
		if [ "${peer}" != "${node}" ]; then
			cp -p "${out}/${peer}.crt" "${out}/${node}/peers/${peer}.crt"
		fi
	done
done
echo "Certificates written to ${out}"
