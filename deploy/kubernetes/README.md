# Install an OME node on Kubernetes

This guide installs the NNTP server (INN) of one OME node on Kubernetes, from an empty namespace to
the first peer, with TLS between the peers. Every step says what you do, the commands to paste, and
what you should see. Replace the words in CAPITALS by your own values, such as `YOUR_DNS_NAME`.

It is the Kubernetes version of [INSTALL.md](../../INSTALL.md) (Docker Compose): the same images,
the same `config.json`, the same peering. The API and the website are not part of it yet.

Status: tested on a bare-metal cluster (k3s, Cilium, MetalLB, Envoy Gateway, OpenEBS LVM), with a
Docker Compose node as peer: [test report](../../tests/kubernetes/field-k8s.md).

## Contents

| Step | What you do |
|---|---|
| [0. What you need](#0-what-you-need) | Check the cluster |
| [1. How the files fit together](#1-how-the-files-fit-together) | Understand `base/`, `tls/` and your overlay |
| [2. Write `config.json`](#2-write-configjson) | The settings of your node |
| [3. Make a certificate](#3-make-a-certificate) | The identity of your node for its peers |
| [4. Create the namespace and the Secrets](#4-create-the-namespace-and-the-secrets) | Put the config and the certificate in the cluster |
| [5. Write your overlay](#5-write-your-overlay) | Your StorageClass, your address, your release |
| [6. Start the node](#6-start-the-node) | `kubectl apply -k` |
| [7. Let your peers in](#7-let-your-peers-in) | A gateway or an address of its own |
| [8. Add a peer](#8-add-a-peer) | Exchange certificates and names |
| [9. Check peering](#9-check-peering) | See the connections in the log |

Then: [Change the config or update](#change-the-config-or-update) ·
[Troubleshooting](#troubleshooting) · [Why TLS, and not the address of a peer](#why-tls-and-not-the-address-of-a-peer) ·
[Known limitations](#known-limitations)

## 0. What you need

| What | Why | Tested with |
|---|---|---|
| A cluster and `kubectl` with Kustomize (any recent `kubectl`) | To run the node | k3s 1.36 |
| A StorageClass with `ReadWriteOnce` volumes that keep their data | Articles, history and the backlog for the peers must survive a restart | OpenEBS LVM LocalPV |
| A way in for the peers: **A.** a gateway with a TCP listener (Gateway API, such as Envoy Gateway), **B.** a Service of type `LoadBalancer`, or both | Peers push articles to your node | Both: Envoy Gateway and MetalLB |
| Outgoing TCP from the pods to the TLS port of your peers (5119 by default) | Your node pushes articles to its peers | |
| A DNS name for your node, pointing to the address of step 7 | Your peers use it to reach you, and the certificate is made for it | |
| `openssl` and `git` on the machine where you run `kubectl` | Step 3; and Kustomize fetches the product files from GitHub with `git` | |
| A peer: another OME node that agrees to peer with you, over TLS | To exchange metadata (step 8) | A Docker Compose node with `compose.tls.yaml` |

The pod runs as root at start (see [Known limitations](#known-limitations)). The address your pods
connect **from** does not matter: peers recognise your node by its certificate, not by its address.

## 1. How the files fit together

The files work in layers, like the compose files of a Docker Compose node. Each layer only says
what it adds or changes; Kustomize (inside `kubectl`) puts them on top of each other.

| Layer | Docker Compose | Kubernetes | Whose |
|---|---|---|---|
| The node | `compose.yaml` | [`base/`](base/kustomization.yaml): the StatefulSet `inn`, the Services `inn` and `inn-peers` | The product |
| TLS between peers | `compose.tls.yaml` | [`tls/`](tls/kustomization.yaml): the TLS container next to INN, only the TLS port for peers | The product |
| Your settings | `compose.local.yaml`, `.env` | **Your overlay**: one `kustomization.yaml` (step 5), as in [`example/`](example/kustomization.yaml) | You |
| The config | `config.json` | Secret `ome-config` | You |
| The certificates | `tls/own.crt`, `tls/own.key` | Secret `ome-tls` | You |
| The certificates of the peers | `tls/peers/` | Secret `ome-tls-peers` | You |
| Put together and start | `docker compose -f … -f … up -d` | `kubectl apply -k YOUR_FOLDER` | |
| Show the result only | `docker compose config` | `kubectl kustomize YOUR_FOLDER` | |

The rules are the same as in Compose: something with a new name is added, something with the same
name is changed, and a `replace` replaces (like `!override`).

What runs:

| Kubernetes object | What it is |
|---|---|
| StatefulSet `inn`, pod `inn-0` | Always 1 pod: INN owns its data and does not scale out. Two containers: `inn` and `tls` |
| PersistentVolumeClaims `db-inn-0` (1 Gi), `spool-inn-0` (5 Gi) | The data, kept when the pod restarts |
| Service `inn-peers` | For peers outside the cluster: only the TLS port 5119 |
| Service `inn` | Inside the cluster (for a gateway): `inn.<namespace>.svc.cluster.local` |

You keep your own files in one folder on your machine, outside this repository:

```text
ome-node/
├── kustomization.yaml      your overlay (step 5): may go in your own Git
└── secrets/                never in Git, never in a chat or an issue
    ├── config.json         step 2
    ├── own.crt             step 3: you send this one to your peers
    ├── own.key             step 3: stays here
    └── peers/
        └── PEER_NAME.crt   step 8: one per peer
```

## 2. Write `config.json`

Replace the name of your organisation and the DNS name of your node, then paste the whole block.
The passwords are generated; you never need to type them.

```shell
mkdir -p ome-node/secrets/peers && cd ome-node
OME_ORGANIZATION="ACME Library"
OME_HOSTNAME="ome.acme.example"
cat > secrets/config.json <<EOF
{
    "organization": "$OME_ORGANIZATION",
    "hostname": "$OME_HOSTNAME",
    "peers": [],
    "nntp_user": {
        "username": "ome-api",
        "password": "$(openssl rand -hex 20)"
    },
    "nntp_debug_user": {
        "username": "debugreader",
        "password": "$(openssl rand -hex 20)"
    },
    "tls": {"enabled": true}
}
EOF
chmod 600 secrets/config.json
```

- `hostname` is the DNS name of your node: your peers put the same name in their `config.json`, and
  your certificate is made for it (step 3).
- `peers` stays empty for now. You add them in step 8.
- `"tls": {"enabled": true}` is needed with the `tls/` layer. Leave out `tls.cert_dir`: the
  certificates are mounted at the default place.
- All fields: [Reference: the config file](../../INSTALL.md#reference-the-config-file).

## 3. Make a certificate

A key and a self-signed certificate for your node, with the `hostname` of step 2 as name. Still in
`ome-node/`:

```shell
openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 365 \
  -keyout secrets/own.key -out secrets/own.crt \
  -subj "/CN=$OME_HOSTNAME" -addext "subjectAltName=DNS:$OME_HOSTNAME"
chmod 600 secrets/own.key
openssl x509 -in secrets/own.crt -noout -subject
```

You should see `subject=CN=` and your DNS name. `own.crt` is public: you send it to your peers.
`own.key` never leaves this folder and the cluster.

## 4. Create the namespace and the Secrets

One OME node per namespace. This guide uses `ome`.

```shell
kubectl create namespace ome
kubectl -n ome create secret generic ome-config --save-config \
  --from-file=config.json=secrets/config.json
kubectl -n ome create secret generic ome-tls --save-config \
  --from-file=own.crt=secrets/own.crt --from-file=own.key=secrets/own.key
kubectl -n ome create secret generic ome-tls-peers --save-config --from-file=secrets/peers/
kubectl -n ome get secrets
```

You should see `ome-config` (1 key), `ome-tls` (2) and `ome-tls-peers` (0 for now: every file in
`secrets/peers/` becomes one key). `--save-config` lets you update them later with
`kubectl apply` (step 8) without a warning.

## 5. Write your overlay

Your overlay says which product layers you use and what is yours. Replace the four values in
CAPITALS, and keep the ways in you use (A, B or both, step 7).

| Value | What | Example |
|---|---|---|
| `RELEASE` | The release of OME, the same for both lines that use it and for both images | `2026.12.23` |
| `YOUR_STORAGECLASS` | From `kubectl get storageclass` | `lvm-ssd` |
| `YOUR_GATEWAY`, `YOUR_GATEWAY_NAMESPACE` | Only for A: your Gateway and its namespace | `ome-gateway`, `ome` |
| `YOUR_ADDRESS` | Only for B, optional: a fixed address from MetalLB | `192.0.2.14` |

```shell
cat > kustomization.yaml <<'EOF'
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
namespace: ome

resources:
  - https://github.com/odisee-ome-2627/Open-Metadata-Exchange//deploy/kubernetes/base?ref=RELEASE
  - tcproute.yaml                       # A. through a gateway: remove this line if you only use B

components:
  - https://github.com/odisee-ome-2627/Open-Metadata-Exchange//deploy/kubernetes/tls?ref=RELEASE

patches:
  # Your StorageClass for the two volumes of INN.
  - target: {kind: StatefulSet, name: inn}
    patch: |-
      - op: add
        path: /spec/volumeClaimTemplates/0/spec/storageClassName
        value: YOUR_STORAGECLASS
      - op: add
        path: /spec/volumeClaimTemplates/1/spec/storageClassName
        value: YOUR_STORAGECLASS
  # B. An address of its own: remove this patch if you only use A.
  - target: {kind: Service, name: inn-peers}
    patch: |-
      - op: replace
        path: /spec/type
        value: LoadBalancer
      # Optional, with MetalLB: a fixed address.
      # - op: add
      #   path: /metadata/annotations
      #   value: {metallb.io/loadBalancerIPs: YOUR_ADDRESS}

images:
  - name: ghcr.io/odisee-ome-2627/ome-nntp
    newTag: RELEASE
  - name: ghcr.io/odisee-ome-2627/ome-stunnel
    newTag: RELEASE
EOF
```

For **A**, also write the route from your gateway to the node:

```shell
cat > tcproute.yaml <<'EOF'
apiVersion: gateway.networking.k8s.io/v1
kind: TCPRoute
metadata:
  name: inn-tls
spec:
  parentRefs:
    - name: YOUR_GATEWAY
      namespace: YOUR_GATEWAY_NAMESPACE
      sectionName: nntp-tls
  rules:
    - backendRefs:
        - name: inn
          port: 5119
EOF
```

Check the result, without changing anything in the cluster:

```shell
kubectl kustomize . | grep -E '^kind:|image:'
```

You should see the two Services, the StatefulSet (and the `TCPRoute` for A), and both images with
your release.

A release before TLS was added to the product (such as `2026.12.09`) has no `ome-stunnel` image
and no `tls/` folder: use a newer one.

## 6. Start the node

```shell
kubectl apply -k .
kubectl -n ome rollout status statefulset/inn
kubectl -n ome get pod,pvc -o wide
```

You should see `inn-0` with `2/2 Running`, and both volumes `Bound`. The first start takes up to a
minute: the images are pulled and the volumes made.

The `tls` container checks the certificates at start. Look at its log:

```shell
kubectl -n ome logs inn-0 -c tls --tail 20
```

You should see `Configuration successful` and `Service [tls-in] ... bound to 0.0.0.0:5119`. (The
line `Binding service [tls-in] to :::5119: Address already in use` is harmless: IPv6 shares the
port with IPv4.) If a certificate is missing or is not for the right name, the container stops
with a message that says which file, and the pod shows `1/2` and `Error`. See
[Troubleshooting](#troubleshooting).

## 7. Let your peers in

Peers connect to port **5119** of your DNS name, over TLS. One way is enough; you can also keep
both, as in the [test](../../tests/kubernetes/field-k8s.md). Your DNS name points to one address, so
your peers use that one; the other stays available, for example to move from one to the other.

| | A. Through a gateway | B. An address of its own |
|---|---|---|
| What | The gateway of your cluster (Gateway API, such as Envoy Gateway) passes the TLS connection to the Service `inn`, without opening it | The Service `inn-peers` is a `LoadBalancer` (cloud, or MetalLB on bare metal) |
| You need | A TCP listener on port 5119 on the gateway, and `tcproute.yaml` (step 5) | The patch on `inn-peers` (step 5) |
| Choose it when | Your cluster sends all traffic from outside through one gateway (as at Internet Archive) | Your cluster has no gateway, or you may give the node an address of its own |
| The address for your DNS name | The address of the gateway | `EXTERNAL-IP` of `kubectl -n ome get svc inn-peers` |

For **A**, the gateway needs this listener, which allows routes from the namespace of the node:

```yaml
listeners:
  - name: nntp-tls
    protocol: TCP
    port: 5119
    allowedRoutes:
      namespaces:
        from: Same          # or All / Selector, if the gateway is in another namespace
```

Then point your DNS name to that address, and check from a computer **outside** the cluster:

```shell
openssl s_client -connect YOUR_DNS_NAME:5119 -servername test </dev/null 2>&1 | grep -E 'subject=|alert'
```

You should see `subject=CN=` with your DNS name: your node answers with its certificate. An `alert`
after it is good too: the node asked for a certificate the test did not have, and refused it.

The gateway hides the address of the peer from INN. With TLS that does not matter: see
[Why TLS](#why-tls-and-not-the-address-of-a-peer).

## 8. Add a peer

Both sides add each other. First exchange these details with the admin of the peer, over a way you
trust:

| You give | You get |
|---|---|
| Your DNS name (`hostname` in `config.json`) | Their DNS name |
| `secrets/own.crt` (never `own.key`) | Their certificate |
| Your TLS port, if it is not 5119 | Their TLS port, if it is not 5119 |

No address is needed: the certificate tells who the peer is.

1. **Save their certificate** as `secrets/peers/PEER_NAME.crt`. `PEER_NAME` is a short name of your
   choice, in one word (letters, digits, `-`, `_` or `.`). Check that it is for their DNS name:

   ```shell
   openssl x509 -in secrets/peers/PEER_NAME.crt -noout -subject
   ```

2. **Add the peer to `config.json`.** Replace the line `"peers": [],` in `secrets/config.json` by:

   ```json
   "peers": [
       { "name": "PEER_NAME", "dns_name": "PEER_DNS_NAME" }
   ],
   ```

   The `name` must be the same as the file name of step 1. Add `"tls_port": 119` (for example) only
   when the peer uses another TLS port than yours. For a second peer, put a comma after the `}`
   and add the next `{ ... }`.

3. **Update both Secrets and restart the pod,** so the node reads them again:

   ```shell
   kubectl -n ome create secret generic ome-config --from-file=config.json=secrets/config.json \
     --dry-run=client -o yaml | kubectl apply -f -
   kubectl -n ome create secret generic ome-tls-peers --from-file=secrets/peers/ \
     --dry-run=client -o yaml | kubectl apply -f -
   kubectl -n ome rollout restart statefulset/inn
   kubectl -n ome rollout status statefulset/inn
   ```

   This keeps all articles: they are in the volumes.

## 9. Check peering

Watch the log of the `tls` container while articles go back and forth (your node connects to its
peers within a few minutes after a start, and with every new article):

```shell
kubectl -n ome logs inn-0 -c tls -f | grep -E 'peer|LOG3'
```

| You see | Meaning |
|---|---|
| `Service [to-peer-1] connected remote server`, and **no** `LOG3` line after it | Your node reached peer 1 and both sides accepted the certificates |
| `SNI: switched to service [from-peer-1]`, then `Service [from-peer-1] connected remote server from 127.0.1.1`, and no `LOG3` | Peer 1 reached your node over TLS, and INN knows it as that peer |
| `LOG3 ... alert unknown ca` | The **other** side does not accept your certificate: it has an old or wrong `own.crt` of yours |
| `LOG3 ... certificate verify failed` | **Your** side does not accept theirs: `secrets/peers/PEER_NAME.crt` is not the certificate the peer uses |
| `LOG3 ... Connection refused`, or a time-out, at `to-peer` | Outgoing 5119 is blocked, or the peer's DNS name or TLS port is wrong |
| Nothing at `from-peer` | The peer does not reach your node: check step 7, and the peer's `config.json` |

`connected remote server` alone only means that the connection was made: the certificates are
checked right after it. A `LOG3` line is an error.

From then on, every article reaches the other node within a few minutes. When a peer cannot be
reached, your node keeps the articles for it and sends them later.

## Change the config or update

The node reads `config.json` and the certificates only when the pod starts. After every change:
update the Secret (as in step 8, part 3) and restart the pod.

To update to a new release: change `RELEASE` in your `kustomization.yaml` (all four places), then:

```shell
kubectl diff -k .       # what changes, nothing applied yet
kubectl apply -k .
kubectl -n ome rollout status statefulset/inn
```

Renew your certificate before it ends (step 3 made it for 365 days), and send the new `own.crt` to
your peers: they pin the old one. This is not automated yet.

## Troubleshooting

| You see | Cause | What to do |
|---|---|---|
| `inn-0` stays `Pending`, event `didn't match PersistentVolume's node affinity` | Local storage (such as LVM LocalPV): the volume is on one machine, and that machine is down or cordoned | Bring the machine back. The pod can only run where its volume is |
| `inn-0` stays `Pending`, `unbound PersistentVolumeClaims` | No StorageClass, or a wrong name | `kubectl get storageclass`, fix step 5 |
| `inn-0` is `1/2` and `Error`; `kubectl -n ome logs inn-0 -c tls` says `Certificate /certs/peers/PEER_NAME.crt of peer PEER_NAME not found.` | The Secret `ome-tls-peers` lacks that file, or the file name is not the `name` in `config.json` | Step 8, parts 1 and 3 |
| The same, with `Certificate file /certs/own.crt not found.` | The Secret `ome-tls` is missing or lacks a key | Step 4 |
| The same, with `... is not a certificate for ...` | A certificate was made for another name than `hostname` (own) or `dns_name` (peer) | Step 3, or ask the peer for the right certificate |
| The same, with `"tls": {"enabled": true} is not set in config.json` | The `tls/` layer is used, but TLS is off in `config.json` | Step 2 |
| A peer gets `200 ... NNRP ... (no posting)` | It reached INN without TLS, so INN sees a reader, not a peer | Both sides must use TLS and the TLS port |
| A peer gets `480 Authentication required` after `CHECK` | The same: INN does not know the connection as a peer | As above |
| `inn-0` is `1/2` for minutes | INN does not answer yet (first start, or a full disk) | `kubectl -n ome logs inn-0 -c inn` |

## Why TLS, and not the address of a peer

Without TLS, INN recognises a peer by its address (`incoming.conf`). On Kubernetes that address is
not reliable, in both directions. This was tested on a bare-metal cluster
([test report](../../tests/kubernetes/field-k8s.md)):

| Direction | Without TLS | With TLS |
|---|---|---|
| Peer → your node, through a gateway | The gateway opens a new connection: INN sees the gateway for every peer, and refuses them all | The gateway passes TLS on; the `tls` container picks the peer by its certificate and hands it to INN from an address of its own (`127.0.1.N`) |
| Your node → peer | The connection leaves from the address of the machine the pod runs on, which changes when the pod moves. The peer refuses it | The peer checks your certificate, not your address |
| A password per peer | Does not help: INN picks the peer by address before any password is sent | |

So the node needs no fixed outgoing address, no egress gateway and no exception in the network.

## Known limitations

1. **A new peer needs a restart of the pod.** The node writes its peers into the INN config only at
   start (step 8, part 3).
2. **Root at start.** The entrypoint runs as root to write the config; INN then drops to the user
   `news`. A namespace with the Pod Security Standard `restricted` refuses the pod.
3. **The backlog for a peer waits in memory.** An article a peer missed is sent only when innfeed
   wakes up (a new article, `ctlinnd flush innfeed!`, a restart). If the pod restarts first, that
   peer never gets it. Fixed in our fork by flushing innfeed every 5 minutes, a pull request follows:
   [odisee-ome-2627/Open-Metadata-Exchange#412](https://github.com/odisee-ome-2627/Open-Metadata-Exchange/pull/412).
4. **One pod per node.** INN owns its data. Two nodes for one organisation are two namespaces that
   peer with each other.
5. **Logs.** INN logs to `kubectl -n ome logs inn-0 -c inn`, TLS to `-c tls`.
6. **No firewall rule for 5119 yet.** The TLS port is open for everyone; only a peer with a pinned
   certificate can peer. A NetworkPolicy can narrow it further, if you know your peers' addresses.

Not tested yet: a cloud load balancer and cloud storage, the API and the website on Kubernetes.
