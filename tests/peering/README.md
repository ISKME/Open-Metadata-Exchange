# Peering test with two local nodes

Two INN nodes run on one machine and peer with each other. An article posted on `node-a`
must arrive on `node-b`. This tests the INN configuration of this repository (templates,
entrypoint, peers in `config.json`) without the API or the frontend.

These nodes peer over plain NNTP (`"tls": {"enabled": false}` in `node-*.json`), so the tests
can look at INN alone. A real node peers over TLS: that is tested in [`tls/`](tls/README.md).

```text
          Docker network "peering" (172.30.0.0/24)
 node-a  172.30.0.11  <--- NNTP 119 --->  node-b  172.30.0.12
```

## What is in this folder

| File | Purpose |
| ---- | ------- |
| `compose.yaml` | Builds the image from `Dockerfile-nntp` and starts two nodes with fixed IPs |
| `node-a.json` | Config of node-a: its own name, and node-b as its peer |
| `node-b.json` | Config of node-b: its own name, and node-a as its peer |
| `node-c.json` | Config of node-c, a node that joins late: only in `test_seeding.py` (Compose profile `late`), with node-a as its peer |
| `conftest.py` | pytest fixture: makes the test library keys, starts both nodes, waits for INN, creates `ome.test`, always cleans up |
| `nodes.py` | Helpers that run `ctlinnd`, `inews`, `grephistory` and `sm` in a node with `docker compose exec` |
| `test_healthcheck.py` | Checks that the image turns healthy, and that its healthcheck fails while innd is throttled |
| `test_restart.py` | Stops node-b cleanly and kills it hard, and checks that it starts again with its articles |
| `test_innfeed_config.py` | Checks that the innfeed reconnect times from the config end up in `innfeed.conf` |
| `test_wrong_config.py` | Checks that a node with a wrong peer in `config.json` stops and names the field |
| `test_round_trip.py` | Posts an article on one node and checks that it arrives on the other, both ways |
| `test_innfeed_config.py` | Checks that the innfeed reconnect times from the config end up in `innfeed.conf` |
| `test_healthcheck.py` | Checks that the image turns healthy, and that its healthcheck fails while innd is throttled |
| `test_volumes.py` | Checks that a new container keeps the articles, and that empty host folders work |
| `test_logs.py` | Checks that INN's own messages reach `docker logs`: the reason a broken config stops a node, and the messages of a clean stop |
| `test_store_and_forward.py` | Stops node-b, posts three articles on node-a, starts node-b again and checks that each arrives exactly once (#251) |
| `test_backlog.py` | Checks that the backlog for a peer that was down survives a power cut of the sender (#308) |
| `test_retention.py` | Runs INN's cleanup as if ten years passed, and checks that the articles of a newsgroup (#380) and the newgroup messages (#362) stay |
| `test_seeding.py` | node-c joins late: node-a adds it as a peer and sends it the signed newsgroups and their cards, also after a first failed try; a newsgroup made by hand does not go, until node-c creates it and `ome-seed` sends again; nothing arrives twice (#362) |
| `test_old_articles.py` | node-b offers node-a a card from 400 days ago, and a card that node-a refused before its newsgroup existed: node-a takes both, so a node that joins late can get them (#362) |
| `test_stranger.py` | A container that is not a peer cannot feed, stream or post an article; a client that logs in can read and post |
| `test_volumes.py` | Checks that a new container keeps the articles, and that empty host folders work |
| `test_peer_channels.py` | `ome-newgroup` on one node creates a channel on both; a peer cannot create one outside `ome.` or in a namespace protected by a key, cannot make a channel moderated or remove one; the API user cannot create a channel (#506) |
| `test_signed_newgroups.py` | A newgroup signed by a library creates the group on both nodes; unsigned, untrusted, changed or out-of-namespace messages, `rmgroup` and `checkgroups` change nothing; sending the newgroups again brings a missed group and restarts nothing; a wrong fingerprint stops the node |

Each config is mounted as a Docker secret in `/run/secrets/`, and `OME_CONFIG` tells the
entrypoint which file to read. The fixture adds a `libraries` block to both configs, with
throw-away keys of three test libraries (Odisee, HoGent, ISKME) made with `tools/ome_control`
at the start of every run, so the tests also need GnuPG (`gpg`). The passwords are test values only. Both configs set short
innfeed reconnect times (2 s, at most 10 s), so a node retries a peer within seconds after
an outage instead of after 30 s or more.
The compose file sets `OME_INNFEED_FLUSH_INTERVAL` to 15 s, so the backlog tests do not
wait for the default flush of every 5 minutes.

## Run the test

Requirements: Docker with Docker Compose v2, and [uv](https://docs.astral.sh/uv/).
From the root of the repository:

```shell
uv run pytest tests/peering -m peering -v
```

- The tests are marked `peering` and skipped by a plain `uv run pytest`, because they build
  an image and start containers.
- The tests are marked `thread_unsafe` and `iterations(1)`: the two nodes are shared, so
  each test runs once, one after the other, even with `--parallel-threads` or `--iterations`
  (pytest-run-parallel, used by the rest of the test suite).
- The test builds the image, starts both nodes, waits until INN answers `ctlinnd mode`,
  creates `ome.test` on both, posts an article with a unique `Message-ID` on one node and
  waits up to 90 seconds until `grephistory` finds it on the other. It also checks that
  `Path` shows the article came from the other node.
- The containers are always removed afterwards, also when a test fails.
- When an article does not arrive, the test fails with the `Message-ID` and the
  `innfeed.log` of both nodes.

The `peering` job in `.github/workflows/ci.yml` runs this command on every pull request and
push to `main`. It sets `PEERING_LOGS_DIR`: when that variable is set, the fixture writes the
`docker compose logs` and `innfeed.log` of each node to that folder just before the containers
are removed. When the job fails, the folder is uploaded as the `peering-logs` artifact.
Without the variable nothing is written.

## Run the test by hand

Use these steps to look at what happens step by step, for example when the automatic test
fails.

1. Start both nodes from this folder:

   ```shell
   docker compose up -d --build
   docker compose ps
   ```

2. Create the newsgroup on both nodes. A node only stores articles in groups it knows:

   ```shell
   docker compose exec node-a ctlinnd newgroup ome.test
   docker compose exec node-b ctlinnd newgroup ome.test
   ```

3. Open a shell on node-a and post an article:

   ```shell
   docker compose exec node-a bash
   printf "Newsgroups: ome.test\nFrom: test@node-a.invalid\nSubject: Peering test 1\n\nHello from node A\n" | NNTPSERVER=localhost inews -h
   exit
   ```

4. Check that the article arrived on node-b:

   ```shell
   docker compose exec node-b ls /var/spool/news/articles/ome/test
   docker compose exec node-b cat /var/spool/news/articles/ome/test/1
   ```

5. Clean up:

   ```shell
   docker compose down
   ```

## Expected result

The article is stored on node-b, and its `Path` header shows that it came through node-a:

```text
Path: node-b!node-a!.POSTED.localhost!not-for-mail
```

Read `Path` from right to left: posted on node-a, then stored on node-b.

## When it does not work

Look at both sides:

| Question | Where to look |
| -------- | ------------- |
| Did node-a send the article? | `docker compose exec node-a tail -n 20 /var/log/news/innfeed.log` |
| Did node-b refuse it? | `docker compose exec node-a grep -v ' queue: ' /var/log/news/innfeed.log` (`501 Unknown MODE variant` means node-b does not accept node-a as a peer) |
| Does node-a find node-b? | `docker compose exec node-a getent hosts node-b` |
| Does the node read the right config? | `docker compose exec node-a printenv OME_CONFIG` |

Known pitfalls:

- **`news.notice` stays empty.** innd logs to syslog, and the image does not run a syslog
  daemon. Only `innfeed.log` shows what was sent.
- **PowerShell drops the double quotes** inside a command passed to `docker compose exec ... sh -c '...'`.
  Post from a shell inside the container (step 3) instead.
- **`inews` needs a server.** `server` is not set in `inn.conf`, so without `NNTPSERVER=localhost`
  the article is only spooled on disk and not posted.
- **Unique names.** Each node needs its own `hostname` in its config. INN refuses an article
  whose `Path` already contains its own name.
- **Service names.** Nodes find each other by their Compose service name (`node-a`, `node-b`),
  which must match `dns_name` in the configs.

## What this test does not prove

The test proves that articles arrive in both directions between two configured peers. It
does not test that unknown hosts are refused. In a deployment that is done by `incoming.conf`
(a peer is recognised by the IP of its `dns_name` or its `incoming_ip`) and the host firewall.

The containers talk directly inside one Docker network. Firewalls, published ports, the real
source IP behind NAT and DNS on the internet need a real deployment to test.
