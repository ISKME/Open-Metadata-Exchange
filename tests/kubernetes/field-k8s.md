# Field test `field-k8s`: OME peering on bare-metal Kubernetes behind Envoy

Part of [odisee-ome-2627/Open-Metadata-Exchange#389](https://github.com/odisee-ome-2627/Open-Metadata-Exchange/issues/389). Tested on 21 and 22 December 2026. How to install a node like this: [deploy/kubernetes](../../deploy/kubernetes/README.md).

## Summary

Internet Archive runs Kubernetes on bare metal with Cilium, MetalLB and Envoy Gateway
([ISKME#481](https://github.com/ISKME/Open-Metadata-Exchange/pull/481), comment of Ray, 3-12).
In that setup, INN cannot recognise peers by their address:

1. **Inbound:** Envoy terminates TCP, so INN sees the address of the Envoy pod, not the peer.
2. **Outbound:** traffic leaves with the address of whichever machine the pod runs on, not the address peers know.

We rebuilt this setup, reproduced both problems, and tested three fixes:

| # | Test | Result |
|---|---|---|
| 1 | Outbound, address-based trust | ❌ The peer refuses: the pod calls from the machine's address |
| 2 | Inbound through Envoy, address-based trust | ❌ INN sees Envoy and treats the peer as a reader |
| 3 | Inbound through a dedicated MetalLB address (no Envoy) | ✅ INN sees the real peer address |
| 4 | A password per peer instead of the address | ❌ `innd` picks the peer by address before any command; a password only adds a check on top |
| 5 | **TLS (stunnel sidecar) through Envoy, both directions** | ✅ Works, with no fixed address and no exception in the network |
| 6 | TLS after a pod restart | ✅ Works, cards kept on the volume |
| 7 | TLS with the product's `tls/` layer instead of our own patch | ✅ Works, both directions |
| 8 | The install guide, followed on two new nodes | ✅ Works; a missing or wrong certificate is refused, and the card arrives once it is fixed |

**Conclusion:** with TLS between peers (mutual TLS, pinned self-signed certificates, Envoy as TCP passthrough),
an OME node runs on a standard Kubernetes setup behind Envoy. Peers are recognised by their certificate,
so neither the inbound nor the outbound address matters.

## Setup

All machines are VMs on one Proxmox host on a home network (`192.168.0.0/24`).

| Machine | Address | Role |
|---|---|---|
| `k8s-1` | 192.168.0.11 | Kubernetes server (k3s 1.36), 2 vCPU, 2.5 GB |
| `k8s-2` | 192.168.0.12 | Kubernetes agent (k3s 1.36), 2 vCPU, 2 GB |
| `ome-peer` | 192.168.0.13 | A normal OME node with Docker Compose, installed by following `INSTALL.md`, 1 vCPU, 1 GB |
| MetalLB | 192.168.0.14 | Direct address of INN (Service `inn-peers`, no Envoy) |
| MetalLB | 192.168.0.15 | Address of Envoy Gateway (ports 119 and 5119) |

Cluster, chosen to match Internet Archive:

| Part | Version | Notes |
|---|---|---|
| k3s | 1.36 | Flannel, kube-proxy, Traefik and ServiceLB disabled |
| Cilium | 1.20.6 | CNI, kube-proxy replacement |
| MetalLB | 0.16.2 | L2 mode, pool `192.168.0.14-20` |
| OpenEBS LVM LocalPV | 1.10.1 | StorageClass `lvm-ssd`, `ReadWriteOnce`, `WaitForFirstConsumer` |
| Envoy Gateway | 1.10.1 | `Gateway` + `TCPRoute` (Gateway API v1) |
| OME images | `dev-cd8a473` | `main` of 18-12; release `2026.12.09` has no TLS yet |

The OME node is the product's `deploy/kubernetes/inn.yaml` with a Kustomize overlay for the MetalLB
address and the StorageClass. In tests 5 and 6 the overlay also added the TLS sidecar itself; from
test 7 on, that part is the product's `deploy/kubernetes/tls/` layer (since then part of `base/`).
The cluster files are in our hosting repository (odisee-ome-2627/ome-infra, [#523](https://github.com/odisee-ome-2627/Open-Metadata-Exchange/issues/523)).

There is no DNS at home: names are given with `hostAliases` (pod) and `extra_hosts` (Compose).
Stunnel only resolves the name and checks it against the certificate, so real DNS behaves the same.

## Tests

### 0. Building blocks

1. **MetalLB keeps the client address** (`externalTrafficPolicy: Local`): a test web server on 192.168.0.14
   logged the client `192.168.0.5` (Proxmox), not a node address.
2. **MetalLB follows the pod:** after the pod moved from `k8s-1` to `k8s-2`, the ARP entry for 192.168.0.14
   on Proxmox moved from the MAC of `k8s-1` to the MAC of `k8s-2`.
3. **LVM keeps data and ties a pod to its node:** a file on the volume survived a pod deletion; a file in
   `/tmp` did not. With `k8s-2` cordoned, the pod stayed `Pending`:
   `1 node(s) didn't match PersistentVolume's node affinity, 1 node(s) were unschedulable`.
4. **INN on the cluster:** pod `inn-0` Running in 22 s, PVCs `db-inn-0` (1 Gi) and `spool-inn-0` (5 Gi) Bound on `lvm-ssd`.

### 1. Outbound, address-based trust (Ray's problem 2)

`ome-peer` knows `field-k8s` as `192.168.0.14`. INN on the cluster calls `ome-peer`:

```text
$ kubectl -n ome exec inn-0 -- timeout 5 bash -c 'exec 3<>/dev/tcp/192.168.0.13/119; head -1 <&3'
bash: connect: Connection refused
```

The connection leaves as `192.168.0.12` (the machine of the pod), which the firewall of `ome-peer` does not allow.
With `192.168.0.12` added to the firewall, INN does not know the address and sends the caller to the readers:

```text
200 ome-peer.home.arpa InterNetNews NNRP server INN 2.7.3 ready (no posting)
```

Only with `"incoming_ip": "192.168.0.12"` in the config of `ome-peer`:

```text
200 ome-peer.home.arpa InterNetNews server INN 2.7.3 ready (transit mode)
Path: ome-peer.home.arpa!field-k8s.home.arpa!.POSTED.localhost!not-for-mail
```

This only works while the pod stays on `k8s-2`. At Internet Archive the outbound address is not fixed.

### 2. Inbound through Envoy, address-based trust (Ray's problem 1)

From `ome-peer`, to the direct address and to Envoy:

```text
$ timeout 5 bash -c 'exec 3<>/dev/tcp/192.168.0.14/119; head -1 <&3'
200 field-k8s.home.arpa InterNetNews server INN 2.7.3 ready (transit mode)
$ timeout 5 bash -c 'exec 3<>/dev/tcp/192.168.0.15/119; head -1 <&3'
200 field-k8s.home.arpa InterNetNews NNRP server INN 2.7.3 ready (no posting)
```

Envoy is a proxy: it opens a new connection to INN from its own pod address, so INN does not recognise the peer.

### 3. Inbound through a dedicated MetalLB address

Shown in test 2: through `192.168.0.14` (Service `inn-peers`, `type: LoadBalancer`, `externalTrafficPolicy: Local`)
INN sees the real address of `ome-peer` and accepts it as a peer. This needs an address outside Envoy,
so an exception in the platform's setup, and it does not solve the outbound problem.

### 4. A password per peer

`password` added by hand to the entry of `field-k8s` in `incoming.conf` of `ome-peer`, then `ctlinnd reload`.

| Allowed addresses | Login | Result |
|---|---|---|
| `.14` only (caller is `.12`) | right password | `200 ... NNRP`, `AUTHINFO` → `481` (checked by `nnrpd` against the readers' file), `MODE STREAM` → `501` |
| `.14`, `.12` | right password | `200 ... (transit mode)`, `281`, `203`, `CHECK` allowed |
| `.14`, `.12` | wrong password | `481`, `203`, `CHECK` → `480 Authentication required for command` |
| `.14`, `.12` | none | `203`, `CHECK` → `480` |

`innd` chooses between peer and reader by address, before the caller sends a command. A password is an
extra check on top of the address, not a replacement. It does not help when the address is unknown ([#500](https://github.com/odisee-ome-2627/Open-Metadata-Exchange/issues/500)).

### 5. TLS through Envoy, both directions

Both nodes run Maxim's stunnel sidecar (`ome-stunnel`), with `"tls": {"enabled": true}` and each peer's
`dns_name` set to the name in its certificate. Envoy has a second listener on 5119 with a `TCPRoute` to
`inn:5119`: it passes the encrypted bytes on without opening them.

How a connection is recognised: stunnel checks the peer's certificate against the pinned copy
(`peers/<name>.crt`), picks the peer by SNI, and connects to INN from a fixed local address (`127.0.1.N`)
that `incoming.conf` trusts for that one peer.

Sidecar log in the pod, after `ome-peer` connected through Envoy:

```text
Service [from-peer-1] connected remote server from 127.0.1.1:48023
```

`ome-peer`'s sidecar log: `TLS connected: new session negotiated`, `TLSv1.3 ciphersuite: TLS_AES_256_GCM_SHA384`.

Card from the cluster to `ome-peer` (leaves as `192.168.0.12`, which `ome-peer` no longer checks):

```text
Path: ome-peer.home.arpa!field-k8s.home.arpa!.POSTED.localhost!not-for-mail
Subject: TLS from Kubernetes
```

Card from `ome-peer` through Envoy (`192.168.0.15:5119`) to the cluster:

```text
Path: field-k8s.home.arpa!ome-peer.home.arpa!.POSTED.localhost!not-for-mail
Subject: TLS through Envoy
```

### 6. TLS after a pod restart

`kubectl -n ome delete pod inn-0`; the StatefulSet starts a new pod with the same volumes and a new pod address.

```text
$ kubectl -n ome get pod inn-0 -o wide
NAME    READY   STATUS    RESTARTS   AGE   IP            NODE
inn-0   2/2     Running   0          8s    10.42.1.170   k8s-2
```

The card from test 5 is still there (kept on the volume):

```text
$ kubectl -n ome exec inn-0 -c inn -- sh -c 'token=$(/usr/lib/news/bin/grephistory "<tls-2@ome-peer.invalid>") && /usr/lib/news/bin/sm -H "$token" | grep -E "^Subject:"'
Subject: TLS through Envoy
```

Card from the cluster to `ome-peer`:

```text
Path: ome-peer.home.arpa!field-k8s.home.arpa!.POSTED.localhost!not-for-mail
Subject: TLS after restart
```

Card from `ome-peer` through Envoy to the restarted pod:

```text
Path: field-k8s.home.arpa!ome-peer.home.arpa!.POSTED.localhost!not-for-mail
Subject: TLS to restarted pod
```

### 7. TLS with the product's `tls/` layer

The sidecar patch of our overlay was replaced by the product's layers (`base/` + `tls/`), with the
peer certificates in their own Secret `ome-tls-peers`. `kubectl diff -k` showed only the intended
changes: the certificate mounts, the volume `tls-peers`, and `inn-peers` carrying 5119 instead of 119.

Card from the cluster to `ome-peer`:

```text
Path: ome-peer.home.arpa!field-k8s.home.arpa!.POSTED.localhost!not-for-mail
Subject: TLS with the product component
```

Card from `ome-peer` through Envoy to the cluster:

```text
Path: field-k8s.home.arpa!ome-peer.home.arpa!.POSTED.localhost!not-for-mail
Subject: TLS to the product component
```

### 8. The install guide, followed on two new nodes

Two new nodes, `a.gids.test` and `b.gids.test`, each in a namespace of its own, made only with the
commands of [deploy/kubernetes/README.md](../../deploy/kubernetes/README.md), way in B (MetalLB
addresses 192.168.0.16 and .17). The only differences: the product files from the local branch
instead of GitHub (not pushed yet), and `hostAliases` for the names (no DNS).

| Step | Result |
|---|---|
| 2–4 Config, certificate, Secrets | `subject=CN=a.gids.test`; Secrets with 1, 2 and 0 keys |
| 5–6 Overlay, start | `inn-0` `2/2 Running` in 9 s, both volumes `Bound`, `inn-peers` on .16 and .17 |
| 7 TLS port from outside | `subject=CN=a.gids.test`, then `alert certificate required`: the node refuses a caller without a certificate |
| 8 Add the peer | Both pods `2/2 Running` after the restart |
| 9 Cards both ways | `Path: b.gids.test!a.gids.test!...` on B, `Path: a.gids.test!b.gids.test!...` on A; `[from-peer-1] connected ... from 127.0.1.1` |

Two failures, each restored afterwards:

1. **Peer certificate missing** (empty `ome-tls-peers` on B): `inn-0` `1/2 Error`, log of `tls`:
   `Certificate /certs/peers/a.crt of peer a not found.`
2. **Wrong peer certificate with the right name** on B: B logs `certificate verify failed`, A logs
   `alert unknown ca`; the card from A does not arrive. With the right certificate back, the card
   arrives without being posted again (the backlog of innfeed).

## What this means for a node on Kubernetes

1. Peers reach the node through the platform's normal gateway (Envoy, `TCPRoute` on 5119). No dedicated address needed.
2. The outbound address does not matter: no egress gateway, no `incoming_ip`.
3. Each node needs a DNS name equal to the name in its certificate, and peers exchange certificates (`own.crt`).
4. The pod needs a persistent volume (`ReadWriteOnce` is enough); with local storage it stays on its machine.

## Open points

1. **Release with TLS:** `stable` (2026.12.09) has no TLS yet; this test used `dev-cd8a473`.
2. **Outbound port 5119:** stunnel calls its peers on 5119. Internet Archive can reach port 119 outbound;
   5119 needs to be allowed too. If only 119 is possible, no product change is needed: `peers[].tls_port`
   in `config.json` sets the TLS port of one peer, and that peer accepts TLS on 119 (on Kubernetes, the
   gateway can take 119 outside and pass it on to 5119 inside).
3. **Firewall and guide:** with TLS, port 119 is no longer published by Compose and 5119 is published for everyone
   (the certificate keeps strangers out). `FIREWALL.md` and the nftables table only cover 119: follow-up in [#524](https://github.com/odisee-ome-2627/Open-Metadata-Exchange/issues/524).
   On the cluster, the Envoy listener on 119 is no longer needed with TLS.
4. **Real DNS names** instead of `hostAliases`/`extra_hosts` (expected to behave the same).
5. **API and frontend** on the cluster: not tested; only INN runs there.
