# An OME node on Kubernetes (experimental)

`inn.yaml` runs the NNTP server (INN) of one OME node on Kubernetes, with the same image and the
same `config.json` as `deploy/compose.yaml`. It is tested on a local cluster only, with three OME
nodes: two in the cluster and one Docker Compose node outside it
([test report](../../tests/kubernetes/README.md)). It is not ready for production yet: see
[Before production](#before-production). The API and the frontend are not part of it yet.

## From Compose to Kubernetes

| Docker Compose (`deploy/compose.yaml`) | Kubernetes (`inn.yaml`) | Why |
| -------------------------------------- | ----------------------- | --- |
| Service `nntp-server` | StatefulSet `inn`, always 1 replica | INN keeps its own data and one innd owns the spool: it does not scale out. The pod is always `inn-0` and gets the same volumes back after a restart. |
| Volumes `nntp-db`, `nntp-spool` | PersistentVolumeClaims `db-inn-0` (1 Gi), `spool-inn-0` (5 Gi) | Articles, history and the backlog for the peers survive a restart or a new pod. |
| Secret `ome_config` from `config.json` | Secret `ome-config`, mounted at `/run/secrets/ome_config` | Same file, same path; never in the image. |
| `healthcheck` of the image | Startup and readiness probe, same command; liveness probe only checks that innd answers | Ready only while innd accepts articles. Throttled (full disk) or paused, the pod gets no traffic but is not restarted: a restart would not fix it and would lose innfeed's backlog. |
| Port `1119:119` | Service `inn-peers` (NodePort, or LoadBalancer on a cloud) | How peers outside the cluster reach the node. |
| Network `ome_net` | Service `inn` (headless) | How peers inside the same cluster reach it: `inn.<namespace>.svc.cluster.local`. |

## Start a node

One OME node per namespace. Create its config first (see `config.json.example`), then:

```shell
kubectl create namespace ome
kubectl -n ome create secret generic ome-config --from-file=config.json=./config.json
kubectl -n ome apply -f deploy/kubernetes/inn.yaml
kubectl -n ome get pod inn-0 --watch   # Ready 1/1 after about 10 seconds
```

A changed `config.json` takes effect only when the pod starts: the entrypoint renders the INN
config once, and a file mounted with `subPath` is never refreshed. Update the Secret, then restart
the pod:

```shell
kubectl -n ome create secret generic ome-config --from-file=config.json=./config.json \
  --dry-run=client -o yaml | kubectl apply -f -
kubectl -n ome delete pod inn-0
```

On a real cluster, use `type: LoadBalancer` for the Service `inn-peers`: the cloud, or MetalLB on
bare metal, then puts a fixed address in front of it. Keep `externalTrafficPolicy: Local`:

```yaml
spec:
  type: LoadBalancer
  externalTrafficPolicy: Local  # keep the peer's source address
```

## How peers reach the node, and how they recognise it

Peers push articles, and a node accepts a connection only from an address it knows for a peer
(`incoming.conf`). On Kubernetes, the address peers send to and the address the node's own traffic
comes from are not the same thing:

| Direction | Address | Tested on the local cluster |
| --------- | ------- | --------------------------- |
| Peer → node | The address of `inn-peers` (NodePort or load balancer). Its DNS name is the node's `dns_name` for its peers. | The node saw the peer's real address. `externalTrafficPolicy: Local` keeps it; without it, Kubernetes replaces it with an internal address and INN refuses the peer. |
| Node → peer | The pod IP is replaced (NAT) by the address of the Kubernetes node, or of a NAT gateway on a cloud. | The peer saw the Kubernetes node's address, not the pod IP. |

Locally both are the same machine and address, so peering works both ways. On a cloud cluster they
are usually two different addresses: the load balancer for incoming traffic, a node or NAT gateway
address for outgoing traffic. A peer that trusts only the node's `dns_name` then refuses the node.

## Before production

What the cluster needs:

1. **A fixed public address and DNS name** for `inn-peers`, with a short DNS TTL (about 5
   minutes), so peers find the node again after a change.
2. **A fixed outgoing address.** This is not the address of the node's `dns_name` (the load
   balancer), but the address the node's own connections to its peers come from. Ideally the two
   are the same. If they are not, give the outgoing address to every peer: each peer must also
   trust it (`incoming_ip` in its `config.json`). Outgoing traffic is always NATed; what matters is
   that it leaves from one address that does not change when the pod moves: a NAT gateway on a cloud,
   or an egress gateway on bare metal (for example a `CiliumEgressGatewayPolicy` with Cilium).
3. **The peer's address kept** on incoming connections: `externalTrafficPolicy: Local`, and a load
   balancer that does not replace the source address (a TCP or network load balancer, not an HTTP
   proxy). A gateway such as Envoy opens a new connection, so INN sees the gateway's address for
   every peer: keep port 119 out of it, the gateway can stay in front of HTTPS.
4. **Outgoing TCP to the peers' port 119.** innfeed pushes articles over a direct TCP connection,
   so it cannot go through an HTTP proxy.
5. **Storage** with `ReadWriteOnce` volumes that keep their data when a pod moves.

Known limitations of the node itself, found in the test:

1. **Peer names are looked up once.** INN resolves the peers in `incoming.conf` only when it loads
   the file. A peer that starts later or gets a new IP (every pod restart) is refused with `501`
   until `ctlinnd reload incoming.conf`. Fix planned:
   [odisee-ome-2627/Open-Metadata-Exchange#394](https://github.com/odisee-ome-2627/Open-Metadata-Exchange/issues/394).
2. **The backlog for a peer waits in memory.** An article a peer missed is sent only when innfeed
   wakes up (a new article, `ctlinnd flush innfeed!`, a restart). If the pod restarts first, that
   peer never gets it. Pods restart often on Kubernetes. Fix planned:
   [odisee-ome-2627/Open-Metadata-Exchange#308](https://github.com/odisee-ome-2627/Open-Metadata-Exchange/issues/308).
3. **Logs.** `kubectl logs` only shows the entrypoint: INN logs inside the container. Fix planned:
   [odisee-ome-2627/Open-Metadata-Exchange#294](https://github.com/odisee-ome-2627/Open-Metadata-Exchange/issues/294).
4. **A new peer needs a restart.** The entrypoint writes the peers into the INN config
   (`incoming.conf`, `innfeed.conf`, `newsfeeds`) only when the pod starts. `ctlinnd reload` looks
   up the names already in it again, but does not add a peer. So a new peer in `config.json` means
   a restart of the pod (see [Start a node](#start-a-node)), which also gives it a new pod IP
   (limitation 1). Only the nodes that peer with the new node directly need it.
5. **Root at start.** The entrypoint runs as root to render the config, and innd then drops to the
   user `news`. A cluster that only allows non-root pods (Pod Security Standard `restricted`)
   refuses the pod. Not tested.

Not tested yet: pods on different Kubernetes nodes, a cloud load balancer and cloud storage, the API
and the frontend.
