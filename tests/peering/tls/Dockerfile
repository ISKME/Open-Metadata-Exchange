# Tools of the TLS peering test, not a sidecar (the sidecars use the real image, Dockerfile-stunnel
# in the root): openssl to make certificates and try handshakes, netcat for a plain connection,
# and tcpdump for the sniffer.
FROM debian:stable

RUN apt-get update \
    && apt-get install --yes --no-install-recommends openssl netcat-openbsd tcpdump \
    && rm -rf /var/lib/apt/lists/*

ENTRYPOINT ["sleep", "infinity"]
