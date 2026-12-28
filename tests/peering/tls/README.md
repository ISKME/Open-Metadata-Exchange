# TLS peering test

Three INN nodes peer with each other over **mutual TLS**, as every node does since #531 (see
"TLS between peers" in `INSTALL.md`): the real sidecar image (`Dockerfile-stunnel` in the root),
and `"tls": {"enabled": true}` in `node-*.json`. The NNTP container and its sidecar both render
their config from that file, as on a real node. The test shows that peering is encrypted and
authenticated, that other containers cannot use the plain legs, and that INN tells the peers apart.

```text
node-a --plain, loopback--> sidecar of a ==== TLS, mutual ====> sidecar of b --plain, loopback--> node-b
  innfeed sends peer N to       one TLS port (5119), the name a peer sends (SNI)           connects to INN from
  127.0.2.N:11901               picks the service that accepts only its certificate        127.0.1.N (N: the place
                                                                                           of the peer in "peers")
```

- **The sidecar shares the network of its node** (`network_mode: service:node-a`). The plain legs
  (innfeed to the sidecar, and the sidecar to INN) only use the loopback of that container, so no
  other container can reach them. The plain legs are closed to other containers. Port 119 of INN is still reachable on the
  test network, but INN refuses a feeder it does not know.
- **One TLS port for all peers.** A peer sends its own name as SNI. The sidecar has one service
  per peer. It pins the certificate of that peer, and it connects to INN from an address of its own,
  `127.0.1.N`. `incoming.conf` trusts exactly that address for that peer.
- **The master service refuses everyone.** A client with no name, or with an unknown name, ends up
  there. It pins a certificate that the entrypoint makes and of which it throws the key away, and it
  connects to a port where nothing listens.
- **Self-signed, pinned certificates.** Each node trusts exactly the certificates of its peers. There
  is no CA. `gen-certs.sh` makes them per test run in a Docker volume, with a folder per node as a
  real node has it (`tls.cert_dir`: `own.crt`, `own.key`, `peers/<peer>.crt`); no keys are committed.

## Run the test

Requirements: Docker with Docker Compose v2, and [uv](https://docs.astral.sh/uv/). From the root
of the repository:

```shell
uv run pytest tests/peering/tls -m peering -v
```

`uv run pytest tests/peering -m peering` runs this test and the plain peering test, each with its
own Docker network.

When a run fails, the message holds the logs of the nodes and the sidecars. In CI the logs of all
services are also saved in the `peering-logs` artifact, in the folder `tls/`, next to the logs of the
plain peering test.

## What the tests prove

| Test | Proves |
| ---- | ------ |
| `test_article_reaches_every_peer_over_tls` | An article from any node arrives on both others (6 directions). |
| `test_traffic_between_nodes_is_encrypted` | tcpdump on node-a: the article is readable on the loopback (innfeed to sidecar) and not on `eth0` (sidecar to peers). |
| `test_plain_legs_are_closed_to_other_containers` | From another container, port 11901 of a node is closed and an `IHAVE` gets no answer. |
| `test_a_stranger_cannot_feed_inn_directly` | INN refuses a feeder it does not know on port 119. |
| `test_trusted_certificate_with_its_own_name_is_let_in` | Control: the certificate of node-a with its own name gets the INN greeting. |
| `test_a_third_party_is_refused` | Refused: an unknown certificate (with or without a name), no certificate, the certificate of node-a with the name of node-c, no name, an unknown name. |
| `test_plain_nntp_on_the_tls_port_is_refused` | Plain NNTP on the TLS port gets no answer. |
| `test_a_sidecar_connects_to_inn_from_an_address_per_peer` | On node-c, node-a and node-b connect to INN from two addresses. |
| `test_inn_recognises_each_peer_by_its_own_address` | innd of node-c logs node-a and node-b as peers, each from its own address. |
| `test_both_containers_use_the_config_rendered_from_config_json` | innfeed, `incoming.conf` and `stunnel.conf` of each node use the same addresses for each peer. |

## Files

| File | Purpose |
| ---- | ------- |
| `compose.yaml` | Nodes, sidecars (real image, sharing the network of their node), `certgen`, `intruder` and `sniffer` |
| `Dockerfile` | The tools image (not a sidecar): openssl, netcat, tcpdump |
| `gen-certs.sh` | Makes the certificates of the nodes and the `intruder` in the shared volume |
| `node-a.json`, `node-b.json`, `node-c.json` | `config.json` of each node, read by the NNTP container and its sidecar |
| `helpers.py`, `conftest.py`, `test_tls_peering.py` | `TlsNodes` helper, session fixture, tests |

## Limits (on purpose, for later)

- **One volume holds all keys.** Every sidecar can read every key here; a real node only has its own.
- **Watchtower.** In a real deploy the sidecar must restart when Watchtower replaces the NNTP
  container, because it shares its network. This is not tested here.
- **The TLS port is published on the NNTP service**, since the sidecar cannot publish ports itself.
  In this test nothing is published: the nodes reach each other over the Docker network.
- **Certificates** are made per test run and thrown away. Exchange, renewal and revocation in
  production are not solved here.
- **Readers** (nnrpd, the API) are out of scope; only peering is encrypted.
