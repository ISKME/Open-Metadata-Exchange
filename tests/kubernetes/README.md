# OME nodes on a local Kubernetes cluster

A manual test of `deploy/kubernetes/inn.yaml`: does the NNTP server (INN) of an OME node run on
Kubernetes, and do OME nodes peer there? It is the base of the Kubernetes note for Internet
Archive ([#369](https://github.com/odisee-ome-2627/Open-Metadata-Exchange/issues/369)). The test on a bare-metal cluster with a gateway and TLS is [field-k8s.md](field-k8s.md) ([#389](https://github.com/odisee-ome-2627/Open-Metadata-Exchange/issues/389)).

Terms: an **OME node** is our three containers (here only INN); a **Kubernetes node** is a server
of the cluster.

This test is from before TLS between peers: the OME nodes peer over plain NNTP on port 119, and
INN tells them apart by their address. To repeat it, use `inn.yaml` of the release `2026.12.19`
(step 1), and keep `"tls": {"enabled": false}` in the configs. Today's `deploy/kubernetes/base/`
has TLS: see [field-k8s.md](field-k8s.md) for that test.

## What is tested

| Scenario | Setup | Question |
| -------- | ----- | -------- |
| A | Two OME nodes in one cluster, each in its own namespace (`ome-a`, `ome-b`) | Do they peer with each other inside the cluster? |
| B | One OME node in the cluster, one Compose node outside it | Does the outside node peer through the `inn-peers` Service, and does INN see its real address? |

## Setup

- Kubernetes in Docker Desktop (cluster type kind, Kubernetes 1.36.1): one control-plane node and
  one worker node. The control plane does not take pods (taint `NoSchedule`), so every pod runs on
  the worker.
- Storage class `standard` (local-path).
- Image `ghcr.io/odisee-ome-2627/ome-nntp:stable`, the public image a partner pulls. Not changed.
- Configs: `node-a.json` and `node-b.json` in this folder (test passwords only). Each OME node
  knows the other by the name of its headless Service, `inn.<namespace>.svc.cluster.local`.
  The release `2026.11.24` still needed `port` and `incoming_ip` for every peer; later images do not.
- Scenario B: OME node C runs with Docker Compose (`compose-c.yaml`, `node-c.json`) on the Docker
  network of the Kubernetes nodes (`kind`, fixed address `172.19.0.50`), so it reaches them the
  way a partner on the internet reaches a load balancer. C knows A by the worker's address and the
  NodePort of `inn-peers` (`172.19.0.2:31840`); A knows C by `172.19.0.50`. Fixed addresses on
  both sides, so finding 2 does not play here.

## Steps

Run from the root of the repository.

1. Start OME node A:

   ```shell
   kubectl create namespace ome-a
   kubectl -n ome-a create secret generic ome-config --from-file=config.json=tests/kubernetes/node-a.json
   kubectl -n ome-a apply -f https://raw.githubusercontent.com/odisee-ome-2627/Open-Metadata-Exchange/2026.12.19/deploy/kubernetes/inn.yaml
   ```

2. Check the pod network and the headless Service from a temporary pod:

   ```shell
   kubectl run ping-test -it --rm --restart=Never --image=busybox:1.37 -- \
     sh -c "ping -c 3 <pod IP of inn-0>; nslookup inn.ome-a.svc.cluster.local"
   ```

   The name resolves to the pod IP itself, not to a virtual Service IP.

3. Start OME node B: step 1 with `ome-b` and `node-b.json`.

4. Create the test group on both nodes and post an article on A:

   ```shell
   kubectl -n ome-a exec inn-0 -- ctlinnd newgroup ome.test
   kubectl -n ome-b exec inn-0 -- ctlinnd newgroup ome.test
   printf "Newsgroups: ome.test\nFrom: test@k8s-a.invalid\nSubject: Kubernetes peering 1\nMessage-ID: <k8s-1@k8s-a.invalid>\n\nHello from OME node A on Kubernetes\n" \
     | kubectl -n ome-a exec -i inn-0 -- env NNTPSERVER=localhost inews -h
   ```

5. Find the article on B and show where it came from:

   ```shell
   kubectl -n ome-b exec inn-0 -- sh -c 'token=$(/usr/lib/news/bin/grephistory "<k8s-1@k8s-a.invalid>") \
     && /usr/lib/news/bin/sm -H "$token" | grep -E "^(Path|Subject|Message-ID):"'
   ```

   `Path` reads right to left: posted on A (`k8s-a`), then stored on B (`k8s-b`).

6. The other way: post `<k8s-2@k8s-b.invalid>` on B and look for it on A (same commands, `a` and
   `b` swapped). It did not arrive (finding 2). After this on A, the next article did:

   ```shell
   kubectl -n ome-a exec inn-0 -- ctlinnd reload incoming.conf "peer address changed"
   ```

7. Delete the pod of A, note its new IP and look for `<k8s-1@k8s-a.invalid>` again (step 5 on A):

   ```shell
   kubectl -n ome-a get pod inn-0 -o wide
   kubectl -n ome-a delete pod inn-0
   kubectl -n ome-a get pod inn-0 -o wide
   ```

8. Post `<k8s-4@k8s-a.invalid>` on A and look for it on B (step 5). It did not arrive; innfeed on
   A logged why:

   ```shell
   kubectl -n ome-a exec inn-0 -- tail -n 15 /var/log/news/innfeed.log
   ```

   Then reload `incoming.conf` on B (step 6 on B), post `<k8s-5@k8s-a.invalid>` on A, and look
   for both on B.

9. Scenario B. Start C, give A its new config (C added as a peer) and restart A:

   ```shell
   docker compose -f tests/kubernetes/compose-c.yaml up -d
   kubectl -n ome-a create secret generic ome-config --from-file=config.json=tests/kubernetes/node-a.json \
     --dry-run=client -o yaml | kubectl apply -f -
   kubectl -n ome-a delete pod inn-0
   docker exec compose-c ctlinnd newgroup ome.test
   ```

   The pod reads a changed Secret only when it starts: the entrypoint renders the config once, and
   a file mounted with `subPath` is never refreshed.

10. C to A: post `<c-1@compose-c.invalid>` on C (`docker exec -i compose-c` instead of `kubectl
    exec`), find it on A, and show the connections in the pod with a temporary container (the INN
    image has no `netstat`):

    ```shell
    kubectl -n ome-a debug inn-0 -it --image=busybox:1.37 --target=inn -- netstat -tn
    kubectl -n ome-a logs inn-0 -c <name of the debugger container>
    ```

11. A to C: post `<a-c-1@k8s-a.invalid>` on A, find it on C, and show at once which address C
    sees (innfeed closes an idle connection, so look right after posting):

    ```shell
    docker run --rm --network container:compose-c busybox:1.37 netstat -tn
    ```

12. C to A to B: B refused A again after the restart of step 9 (finding 2), so `c-1` waited on A
    (finding 3). Reload `incoming.conf` on B (step 6 on B), push the waiting articles out without a
    new article, and find `c-1` on B:

    ```shell
    kubectl -n ome-a exec inn-0 -- ctlinnd flush innfeed!
    ```

## Results

| # | Test | Result |
| - | ---- | ------ |
| 1 | INN starts with the public image and `config.json` as a Secret, no change to the image | ✅ Ready about 10 s after the image pull |
| 2 | The volumes are created and bound (PVCs `db-inn-0`, `spool-inn-0`) | ✅ |
| 3 | The image healthcheck works as startup and liveness probe | ✅ Ready 1/1 |
| 4 | The headless Service name resolves to the pod IP | ✅ `inn.ome-a.svc.cluster.local` → `10.244.1.4` |
| 5a | Scenario A: an article posted on A arrives on B | ✅ `Path: k8s-b!k8s-a!.POSTED.localhost!not-for-mail`; B trusts A by its DNS name only |
| 5b | Scenario A: an article posted on B arrives on A | ❌ then ✅: refused with `501` because A started before B (finding 2); after `ctlinnd reload incoming.conf` on A, `k8s-3` arrived with `Path: k8s-a!k8s-b!.POSTED.localhost!not-for-mail`, and `k8s-2` with it (finding 3) |
| 6 | Delete the pod: the articles are still there | ✅ The StatefulSet made a new `inn-0` with the same volumes; `<k8s-1@k8s-a.invalid>` still found; pod IP `10.244.1.4` → `10.244.1.9` |
| 7 | Delete the pod (new IP): does the peer still accept it? | ❌ then ✅: B refused A's new IP with `501` (finding 2, also after a correct start order); after `ctlinnd reload incoming.conf` on B, `k8s-4` and `k8s-5` arrived (finding 3) |
| 8a | Scenario B, C to A: A sees the real address of C | ✅ `c-1` arrived, `Path: k8s-a!compose-c!...`; in the pod: `10.244.1.10:119` ← `172.19.0.50:40838` (`externalTrafficPolicy: Local` keeps it) |
| 8b | Scenario B, A to C: which address does C see? | ✅ `a-c-1` arrived, `Path: compose-c!k8s-a!...`; C sees `172.19.0.2` (the Kubernetes node), not the pod IP `10.244.1.10` (finding 4) |
| 9 | Three OME nodes: an article from C reaches B through A (B does not peer with C) | ✅ after the reload on B and `ctlinnd flush innfeed!` on A, no new article needed: `Path: k8s-b!k8s-a!compose-c!.POSTED.localhost!not-for-mail` |

## Findings

1. **Logs.** `kubectl logs` (and the log view of a tool such as FreeLens) only shows the
   entrypoint rendering the templates. innd and controlchan log to syslog, which the image does
   not run, and innfeed writes to `/var/log/news/innfeed.log`. A Kubernetes platform collects logs
   from stdout, so INN's own messages never reach it: [#294](https://github.com/odisee-ome-2627/Open-Metadata-Exchange/issues/294) (PR [#328](https://github.com/odisee-ome-2627/Open-Metadata-Exchange/pull/328)) is needed before a node runs
   on Kubernetes.
2. **Peer addresses are looked up once.** INN resolves the names in `incoming.conf` only when it
   loads the file (at start or `ctlinnd reload incoming.conf`). A started before B existed, so A
   had no address for B and answered B with `501 Unknown MODE variant` (not a peer), while B,
   started later, accepted A. On Kubernetes a pod gets a new IP at every restart and nodes start
   in any order; with Compose this stays hidden because containers have fixed IPs.
   Proven: after `ctlinnd reload incoming.conf` on A, the next article from B arrived. The same
   happens to any peer whose address changes (a home node with a dynamic IP, [#268](https://github.com/odisee-ome-2627/Open-Metadata-Exchange/issues/268)).
3. **A refused article waits in memory only.** After the `501`, innfeed reported an empty backlog
   ("No more articles on tape", "All out of articles in the backlog") but kept the article in
   memory, not on disk. It went out only after the reload and a new article that made innfeed
   connect again: seen twice, `k8s-2` with `k8s-3` (test 5b) and `k8s-4` with `k8s-5` (test 7),
   and `k8s-2` was still on A after the pod restart of test 6. Without such a trigger it stays
   stuck, and a restart of the sending pod in the meantime loses it for that peer.
   `ctlinnd flush innfeed!` also sends it (test 9), which supports a periodic flush as the fix.
   This is bug [#308](https://github.com/odisee-ome-2627/Open-Metadata-Exchange/issues/308), measured earlier with Compose; on Kubernetes pods restart often, so it
   matters more.
   Standard INN installs flush innfeed daily from cron (`news.daily`); the image has no cron.
4. **A pod goes out with another address than the one peers send to.** Traffic from a pod to a
   peer outside the cluster leaves with the address of the Kubernetes node (NAT), never with the
   pod IP. Here that is the same machine and address as the NodePort peers connect to
   (`172.19.0.2`), so C accepts A. On a cloud cluster these are usually two addresses: peers send
   to the load balancer, but the node's traffic comes from a node or NAT gateway address (inferred,
   to test in [#389](https://github.com/odisee-ome-2627/Open-Metadata-Exchange/issues/389)). A peer that trusts only the node's `dns_name` (the load balancer) then refuses
   it with `501`. So a node behind a load balancer needs a fixed outgoing address that its peers
   also trust: an argument to keep `incoming_ip` as an optional extra address in [#377](https://github.com/odisee-ome-2627/Open-Metadata-Exchange/issues/377), unless the
   outgoing address can equal the load balancer's. TLS identities ([#365](https://github.com/odisee-ome-2627/Open-Metadata-Exchange/issues/365)) remove the problem.

## Not tested here

- Pods on different Kubernetes nodes: the local control plane takes no pods.
- A cloud load balancer and cloud storage: [#389](https://github.com/odisee-ome-2627/Open-Metadata-Exchange/issues/389).
- The API and the frontend: plain Deployments, in [#389](https://github.com/odisee-ome-2627/Open-Metadata-Exchange/issues/389).
