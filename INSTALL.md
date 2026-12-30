# Install an OME node

This guide installs one OME node on a Linux server, from an empty server to the first peer.
Every step says what you do, the commands to paste, and what you should see. Replace the words
in CAPITALS by your own values, such as `YOUR_DNS_NAME`.

A node runs these containers:

| Container | What it does | Reached by |
|---|---|---|
| `nntp-server` | INN: stores the metadata as articles and exchanges them with your peers | The API and `nntp-tls` only, inside the server |
| `nntp-tls` | stunnel: the TLS between your node and its peers | Your peers, on port 5119 |
| `fastapi-server` | The API: reads and posts articles in INN | The website only, inside the server |
| `imls-react` | The website | Your library's network, on port 80 |
| `nntp-net` | Holds the network of INN and stunnel, so it survives a restart of either | Nobody: it does nothing else |

**Peers only talk over TLS.** Both sides show a certificate, and each side accepts only the
certificate it got from that peer beforehand (mutual TLS with pinned, self-signed certificates).
So nobody on the way can read the articles, and a node that is not your peer cannot send you any.
Port 119 of INN is never published: only the API and stunnel use it, inside the server.

The guide uses [`deploy/compose.yaml`](deploy/compose.yaml): the node runs from the published
images, so the server needs no source code and builds nothing. To work on the code of OME, see
[README.md](README.md) instead (`docker-compose.yml` in the root is for development only).

Other platforms (Kubernetes, a NAS) and tools (Ansible, OpenTofu, cloud-init) are in
[Other platforms and tools](#other-platforms-and-tools).

## 0. What you need

1. **A Linux server** with:
   - Debian 13, or Ubuntu 24.04 or later. This guide is tested on Debian 13 and Ubuntu.
   - An x86-64 (amd64) processor. The images do not exist for ARM yet.
   - At least 2 GB of memory and 20 GB of disk.
   - A user that can run `sudo`.

   A small virtual machine at a cloud provider is enough. The server must stay on: your peers
   send articles to it at any time.

2. **A DNS name** for the node, such as `ome.your-library.example`, that points to the public
   IPv4 address of the server. Your peers use this name to reach you, and your certificate carries
   it (step 4). Give the record a short TTL (about 5 minutes), so a new address reaches your peers
   quickly.

3. **The network:**

   | Port | Direction | Open for | Why |
   |---|---|---|---|
   | 5119/tcp | In | Your peers only | Your peers send articles to your node (NNTP over TLS) |
   | 80/tcp | In | Your library's own network only, never the internet | The website and the API |
   | 22/tcp | In | You | SSH, to manage the server |
   | 5119/tcp | Out | Your peers | Your node sends articles to its peers (NNTP over TLS) |
   | 80/tcp, 443/tcp | Out | The internet | To install Docker and download the OME images |

   Port 80 serves the website over plain HTTP, without encryption, and the API has no login of
   its own yet. So do not open it to the internet. HTTPS is planned.

   Does your network only allow outgoing traffic to a list of hosts? See
   [FIREWALL.md](FIREWALL.md#outgoing-traffic).

   Is the server behind a router (in your own building)? Then the router must forward port 5119
   to the server. Step 5 explains how to let only your peers in.

   Why 5119, and not 563, the port for NNTP over TLS? Port 563 is for newsreaders. Port 5119 only
   takes other nodes (transit), and RFC 8143 asks for a separate port for that.

4. **A peer**, to exchange metadata with: another OME node that agrees to peer with you. You can
   install the node first and add peers later (step 8).

## 1. Install Docker

Install Docker Engine and its Compose plugin from Docker's own package repository. The Docker
packages of Debian and Ubuntu (`docker.io`) can be too old for `compose.yaml`.

Paste the block for your system. To check which one you have: `grep PRETTY_NAME /etc/os-release`.

**Debian:**

```shell
sudo apt-get update
sudo apt-get install -y ca-certificates curl openssl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/debian/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
sudo tee /etc/apt/sources.list.d/docker.sources > /dev/null <<EOF
Types: deb
URIs: https://download.docker.com/linux/debian
Suites: $(. /etc/os-release && echo "$VERSION_CODENAME")
Components: stable
Signed-By: /etc/apt/keyrings/docker.asc
EOF
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
```

**Ubuntu:**

```shell
sudo apt-get update
sudo apt-get install -y ca-certificates curl openssl
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc
sudo tee /etc/apt/sources.list.d/docker.sources > /dev/null <<EOF
Types: deb
URIs: https://download.docker.com/linux/ubuntu
Suites: $(. /etc/os-release && echo "$VERSION_CODENAME")
Components: stable
Signed-By: /etc/apt/keyrings/docker.asc
EOF
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin
```

Another system? Follow [Docker's install guide](https://docs.docker.com/engine/install/).

Check it:

```shell
sudo docker run --rm hello-world
sudo docker compose version
```

You should see `Hello from Docker!`, and `Docker Compose version` followed by a version number,
such as `v5.8.1`.

This guide runs every `docker` command with `sudo`. You could add your user to the `docker`
group instead, but that group gives the same power as root on the server.

## 2. Get the compose file

All files of the node go in one folder, `/opt/ome`:

```shell
sudo mkdir -p /opt/ome
cd /opt/ome
sudo curl -fsSLO https://raw.githubusercontent.com/ISKME/Open-Metadata-Exchange/main/deploy/compose.yaml
```

Check it:

```shell
ls -l /opt/ome
```

You should see `compose.yaml`. The node needs no other file from the repository.

## 3. Write `config.json`

`config.json` holds the settings of your node and the passwords with which the API logs in to
INN. Docker gives it to the containers when they start; it is never part of an image.

Replace the example name of your organisation and the DNS name of your node (from step 0) in the
second and third line, then paste the whole block. The passwords are generated on the server; you never need to
type them.

```shell
cd /opt/ome
OME_ORGANIZATION="ACME Library"
OME_HOSTNAME="ome.acme.example"
sudo tee config.json > /dev/null <<EOF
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
    }
}
EOF
sudo chmod 600 config.json
```

- `hostname` must be the DNS name from step 0: your peers put the same name in their own
  `config.json`.
- `peers` stays empty for now: the node starts without peers. You add them in step 8.
- `nntp_user` is the account with which the API reads and posts articles in INN.
- `nntp_debug_user` lets you read the articles with a newsreader, to look for problems.
- Without a CMS, leave out `cms_plugin`. To connect a CMS, see [Reference: the config file](#reference-the-config-file).

`chmod 600` lets only root read the file, because it holds the passwords. For the same reason,
never paste `config.json` in an e-mail, a chat or an issue.

Check it:

```shell
sudo ls -l /opt/ome
```

You should see `-rw------- 1 root root` in front of `config.json`. If a value in `config.json` is
wrong, the node says which one when it starts (step 6), and does not start.

## 4. Make the certificate of your node

Your node proves who it is with a certificate, for the DNS name in `hostname` of your
`config.json`. You make it yourself (self-signed): no certificate authority is needed, because
each peer pins the certificate it gets from you (step 8).

Replace `YOUR_DNS_NAME` (twice) and paste the whole block:

```shell
cd /opt/ome
sudo mkdir -p tls/peers
sudo openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 365 \
  -keyout tls/own.key -out tls/own.crt -subj "/CN=YOUR_DNS_NAME" \
  -addext "subjectAltName=DNS:YOUR_DNS_NAME"
sudo chmod 600 tls/own.key
```

This makes two files in `/opt/ome/tls`:

| File | What | Who gets it |
|---|---|---|
| `own.crt` | The certificate: your DNS name and your public key | Every peer (step 8). It is not secret. |
| `own.key` | The private key | Nobody. It never leaves the server: not by e-mail, not in a chat, not in Git. |

The folder `tls/peers` stays empty for now: in step 8 you put the certificate of each peer there.

Check it:

```shell
sudo openssl x509 -in /opt/ome/tls/own.crt -noout -subject -enddate
```

You should see `subject=CN=` followed by your DNS name, and `notAfter=` with a date one year from
now. Before that date, make a new certificate the same way and send it to your peers again:
they pin this one, so they need the new one too. This is not automated yet.

## 5. Let only your peers reach the TLS port

Your certificate keeps strangers out: without a certificate that you pinned, nobody gets past the
TLS handshake. The firewall is a second lock: only the addresses of your peers reach the TLS port
at all, so a stranger never even reaches stunnel.

**Your firewall alone does not do that.** Docker opens the published ports of a container itself,
past UFW and firewalld: `ufw deny 5119` has no effect. So the node gets one small extra rule, an
nftables table `ome_nntp`, loaded at every boot before Docker. Why this works, and the special
cases, are in [FIREWALL.md](FIREWALL.md).

Do all parts now, also without peers: then the TLS port is closed for everyone, and step 8 opens
it for your peers.

> **A peer without a fixed address?** Some peers, such as a node on a Kubernetes cluster, connect
> from an address that changes. Then this rule cannot let them in. Do the steps below anyway, and
> see [A peer without a fixed address](FIREWALL.md#a-peer-without-a-fixed-address) when you add
> that peer.

1. **Outside the server:**
   - At a cloud provider with a firewall for the server: do not open port 5119 yet. Step 8 opens
     it for your peers.
   - Behind a router (in your own building): forward port 5119 of the router to port 5119 of the
     server. Read "Behind a router with NAT" in [FIREWALL.md](FIREWALL.md) first.

2. **Check that nftables is installed:**

   ```shell
   sudo nft --version
   ```

   You should see `nftables v1.` followed by a number. Command not found? Install it with
   `sudo apt-get install -y nftables`. Do not enable the `nftables` service: it would remove the
   rules of Docker (see [FIREWALL.md](FIREWALL.md)).

3. **Write the rule.** Paste the whole block:

   ```shell
   sudo mkdir -p /etc/nftables
   sudo tee /etc/nftables/ome-nntp-peers.nft > /dev/null <<'EOF'
   #!/usr/sbin/nft -f
   # Only the NNTP peers may reach the TLS port (5119 in the container). See FIREWALL.md.

   # Replace the whole table in one step: create it if needed, delete it, add it again.
   table inet ome_nntp
   delete table inet ome_nntp

   table inet ome_nntp {
       set peers {
           type ipv4_addr
       }

       chain forward {
           # Before Docker (priority 0) and firewalld (priority +10).
           type filter hook forward priority filter - 5; policy accept;

           # Connections from a published port (DNAT) to the TLS port of the node.
           ct status dnat tcp dport 5119 ip saddr != @peers reject with tcp reset
           ct status dnat tcp dport 5119 meta nfproto ipv6 reject with tcp reset
       }
   }
   EOF
   sudo nft -c -f /etc/nftables/ome-nntp-peers.nft
   ```

   The set `peers` is still empty: step 8 adds your peers to it. The last command checks the
   file. No output means it is valid.

4. **Load the rule at every boot, before Docker.** Paste the whole block:

   ```shell
   sudo tee /etc/systemd/system/ome-nntp-firewall.service > /dev/null <<'EOF'
   [Unit]
   Description=OME: only the NNTP peers may reach the TLS port (nftables table ome_nntp)
   After=firewalld.service ufw.service
   Before=docker.service

   [Service]
   Type=oneshot
   RemainAfterExit=yes
   ExecStart=/usr/sbin/nft -f /etc/nftables/ome-nntp-peers.nft
   ExecReload=/usr/sbin/nft -f /etc/nftables/ome-nntp-peers.nft

   [Install]
   WantedBy=multi-user.target
   EOF
   sudo mkdir -p /etc/systemd/system/docker.service.d
   sudo tee /etc/systemd/system/docker.service.d/ome-nntp-firewall.conf > /dev/null <<'EOF'
   [Unit]
   Requires=ome-nntp-firewall.service
   After=ome-nntp-firewall.service
   EOF
   sudo systemctl daemon-reload
   sudo systemctl enable --now ome-nntp-firewall
   sudo systemctl restart docker
   ```

   The first file loads the rule at boot. The second makes Docker wait for it: if the rule cannot
   be loaded, Docker does not start either, so the TLS port is never open without the rule.

5. **Port 80, only without a firewall in front.** Docker opens port 80 (the website and the API)
   past your firewall too. Is the server reachable from the internet, with no firewall of your
   provider or router in front of it? Then publish port 80 on the server itself only:

   ```shell
   echo "OME_HTTP_PORT=127.0.0.1:80" | sudo tee -a /opt/ome/.env
   ```

   You then reach the website through an SSH tunnel (step 7). See "Port 80" in
   [FIREWALL.md](FIREWALL.md#port-80-the-website-and-the-api) for the other cases.

Check it:

```shell
sudo systemctl is-active ome-nntp-firewall
sudo nft list table inet ome_nntp
```

You should see `active`, and then the table `ome_nntp` with the set `peers`. `ufw status` does not
show this rule: it is in its own table.

## 6. Start the node

```shell
cd /opt/ome
sudo docker compose up -d
```

The first time, Docker downloads the images (about 1 GB), so this takes a minute or two.
The node runs the latest release (`stable`), see [Update the node](#update-the-node).

Check it:

```shell
sudo docker compose ps --format "table {{.Service}}\t{{.Status}}"
```

You should see the five containers, all `Up`, and `nntp-server` with `(healthy)`. The API and the
TLS container wait until INN is healthy, so it can take half a minute before all of them are up.

The containers start again by themselves after a reboot or a crash (`restart: unless-stopped`).

**`up -d` says `dependency failed to start`, or a container keeps restarting?** Look at the log
of INN first, then of the TLS container and the API:

```shell
sudo docker compose logs nntp-server --tail 20
sudo docker compose logs nntp-tls --tail 20
sudo docker compose logs fastapi-server --tail 20
```

When a value in `config.json` is wrong, the log says `config.json has a problem, so this node
does not start:`, followed by the field and what it expects. Fix it:

1. Open the file: `sudo nano /opt/ome/config.json`
2. Fix the field the message names.
3. Save with Ctrl+O and Enter, close with Ctrl+X.
4. Start the node again: `sudo docker compose up -d --force-recreate`

When a certificate is missing or is not for the right name, the log of `nntp-tls` says which file
and which name, such as `Certificate file /certs/own.crt not found.` Fix it as in step 4 (your own
certificate) or step 8 (the certificate of a peer), and start the node again the same way.

## 7. Check the node

1. **The website and the API answer**, on the server itself:

   ```shell
   curl -s -o /dev/null -w "%{http_code}\n" http://localhost/imls/
   curl -s http://localhost/api/list; echo
   ```

   You should see `200`, and then a list of newsgroups between `[` and `]`, with at least
   `local.general` and `local.test`: INN makes those two itself.

2. **The TLS port is closed for strangers, and port 119 is not open.** Test from a computer
   **outside** your server that is not one of your peers, such as your own laptop.

   On Linux or macOS:

   ```shell
   curl -v --max-time 5 telnet://YOUR_DNS_NAME:5119
   curl -v --max-time 5 telnet://YOUR_DNS_NAME:119
   ```

   You should see `Connection refused` twice. A time-out also means closed: then something else
   blocks the port first, such as the firewall of your cloud provider.

   On Windows, in PowerShell:

   ```powershell
   Test-NetConnection YOUR_DNS_NAME -Port 5119
   Test-NetConnection YOUR_DNS_NAME -Port 119
   ```

   You should see `TcpTestSucceeded : False` twice.

   Do you get through on 5119 instead (`Connected to`, or `TcpTestSucceeded : True`)? Then the
   firewall rule does not work: check step 5. Strangers still cannot send articles without a
   certificate you pinned, but they should not reach the port at all.

3. **Open the website.** It is not open to the internet (step 0). From a computer in your library's
   network, open `http://SERVER_ADDRESS/imls/`. From anywhere else, use an SSH tunnel:

   ```shell
   ssh -L 8080:localhost:80 YOU@SERVER_ADDRESS
   ```

   `YOU` is your user on the server. Keep that SSH session open and browse to
   `http://localhost:8080/imls/`.

## 8. Add a peer

A peer is another OME node that exchanges articles with yours. Both sides add each other, so
first exchange these details with the admin of the peer, over a way you trust (for example a
call, or a chat where you know who is on the other side):

| You give | You get |
|---|---|
| The DNS name of your node (`hostname` in your `config.json`) | The DNS name of their node |
| Your certificate, `/opt/ome/tls/own.crt` (never `own.key`) | Their certificate |
| The IPv4 address your node connects **from** | The address their node connects from, or "it changes" |
| Your port for peers, if it is not 5119 | Their port, if it is not 5119 |

To show your certificate, so you can paste it in a message: `sudo cat /opt/ome/tls/own.crt`.
It starts with `-----BEGIN CERTIFICATE-----`.

Which address does your node connect from?

- **Over the internet** (the usual case): on a cloud server, almost always the address behind
  your DNS name. To be sure, compare `curl -4 -s https://ifconfig.me; echo` with
  `getent hosts YOUR_DNS_NAME` on the server.
- **In the same network as the peer** (two servers of one organisation): the internal address of
  the server, from `hostname -I`.

Then, on your server. `PEER_NAME` is a short name of your choice for the peer, in one word
(letters, digits, `-`, `_` or `.`). `PEER_DNS_NAME` and `PEER_IP` are the DNS name and the IPv4
address of your peer.

1. **Save the certificate of the peer** as `tls/peers/PEER_NAME.crt`:
   1. Open a new file: `sudo nano /opt/ome/tls/peers/PEER_NAME.crt`
   2. Paste the certificate you got, from `-----BEGIN CERTIFICATE-----` up to and with
      `-----END CERTIFICATE-----`.
   3. Save with Ctrl+O and Enter, close with Ctrl+X.

   Check it:

   ```shell
   sudo openssl x509 -in /opt/ome/tls/peers/PEER_NAME.crt -noout -subject -enddate
   ```

   You should see `subject=CN=PEER_DNS_NAME`. Another name? Then it is not the certificate of
   this peer, and the TLS container will not start.

2. **Add the peer to `config.json`.**
   1. Open the file: `sudo nano /opt/ome/config.json`
   2. Replace the line `"peers": [],` by the lines below, with `PEER_NAME` and the DNS name of
      your peer instead of the example:

      ```json
      "peers": [
          { "name": "widget", "dns_name": "ome.widget.example" }
      ],
      ```

   3. Save with Ctrl+O and Enter, close with Ctrl+X.

   The `name` must be the same as the file name of the certificate, without `.crt`. Add
   `"tls_port"` only when the peer uses another port than 5119, see
   [Reference: the config file](#reference-the-config-file). For a second peer, put a comma after
   the `}` of the first one and add the next `{ ... }`.

3. **Let the peer through the firewall.**
   1. Open the rule: `sudo nano /etc/nftables/ome-nntp-peers.nft`
   2. Under the line `type ipv4_addr`, add this line, with the address of your peer:

      ```text
              elements = { PEER_IP }
      ```

      With two peers: `elements = { PEER_IP, SECOND_PEER_IP }`, with a comma in between.
      There is only one `elements` line.
   3. Save with Ctrl+O and Enter, close with Ctrl+X.
   4. Check the file and load it:

      ```shell
      sudo nft -c -f /etc/nftables/ome-nntp-peers.nft && sudo systemctl reload ome-nntp-firewall
      ```

      No output means it worked.
   5. At a cloud provider: allow port 5119 from this address in its firewall too.

   The address of the peer changes (it said "it changes")? Then see
   [A peer without a fixed address](FIREWALL.md#a-peer-without-a-fixed-address) instead.

4. **Restart the node,** so it reads `config.json` and the certificate again:

   ```shell
   cd /opt/ome
   sudo docker compose up -d --force-recreate
   ```

   This keeps all articles: they are in volumes, see [Where the data is](#where-the-data-is).

5. **Check the connection both ways.** From your server, connect to the peer over TLS, the way
   your node does. Replace `YOUR_DNS_NAME`, `PEER_DNS_NAME` and `PEER_NAME`:

   ```shell
   cd /opt/ome
   printf 'QUIT\r\n' | sudo timeout 10 openssl s_client -quiet \
     -connect PEER_DNS_NAME:5119 -servername YOUR_DNS_NAME \
     -cert tls/own.crt -key tls/own.key \
     -CAfile tls/peers/PEER_NAME.crt -verify_hostname PEER_DNS_NAME -verify_return_error
   ```

   `-servername` is **your** name: it tells the peer which of its peers is calling. Ask the admin
   of the peer to run the same command towards your node.

   | You see | Meaning |
   |---|---|
   | `200 ... InterNetNews server ... ready (transit mode)`, then `205` | It works: the other node knows your certificate and takes you as a peer |
   | `alert certificate required`, `alert unknown ca` or `handshake failure` | The other node does not have your certificate, or not under your DNS name: check their `tls/peers/` and their `config.json`, and the name after `-servername` |
   | `verify error` | The certificate the other node shows is not the one you saved in `tls/peers/`: ask for it again |
   | `Connection refused` | Check the address or name first: is there an OME node at all? Then the firewall of the other side (part 3 on their server) |
   | A time-out | Something blocks the way, such as the firewall of a cloud provider or a router |

From then on, every article reaches the other node within a few minutes. When a peer cannot be
reached, your node keeps the articles for it and sends them later. There is no need to post a
test article: articles are never removed, so it would stay on every node of the network.

**The articles from before.** Within a minute after the restart, your node also sends the new
peer everything it already has: first the newsgroups, then their articles. It does that again
for every peer once a day, so a newsgroup that the peer creates later still gets its older
articles. The peer refuses what it already has, so nothing arrives twice. To send everything
now, for example after the peer lost its data:

```shell
cd /opt/ome
sudo docker compose exec nntp-server ome-seed PEER_NAME
```

`PEER_NAME` is the `name` of the peer in your `config.json`; without it, all peers. A
newsgroup that was made by hand on your node (`ctlinnd newgroup`) does not reach the peer: its
admin creates it too, and the next round brings its articles.

## Coming from a node without TLS

Nodes installed before TLS became the default peered over plain NNTP on port 119. A node with
TLS cannot peer with a node without, so agree on a moment with your peers and switch together.

1. Make the certificate of your node (step 4), and exchange certificates with each peer
   (step 8, part 1).
2. In `/etc/nftables/ome-nntp-peers.nft`, replace `dport 119` by `dport 5119` (twice), and load
   it: `sudo nft -c -f /etc/nftables/ome-nntp-peers.nft && sudo systemctl reload ome-nntp-firewall`.
   At a cloud provider or on a router: open 5119 for your peers instead of 119.
3. Remove `OME_NNTP_PORT` from `/opt/ome/.env`, if it is there, and `"port"` and `"incoming_ip"`
   from the peers in `config.json`: with TLS they are not used. A `"tls"` block with
   `"enabled": false` must go too.
4. Download the new `compose.yaml` (step 2) and start the node:
   `sudo docker compose up -d --remove-orphans`.
5. Check the node (step 7) and the connection to each peer (step 8, part 5).

## Update the node

```shell
cd /opt/ome
sudo docker compose pull
sudo docker compose up -d
```

`pull` downloads the latest release and `up -d` restarts only the containers that have a new
image. The articles stay. Read the release notes first: they say when a release needs a change in
`config.json`.

A node installed before TLS became the default: see
[Coming from a node without TLS](#coming-from-a-node-without-tls) first.

To stay on one release instead of following `stable`, put it in a file `.env` next to
`compose.yaml`, such as `OME_VERSION=2026.11.25`. See [Settings](#settings).

To update automatically, start the node with `sudo docker compose --profile autoupdate up -d`.
[Watchtower](https://github.com/nicholas-fedor/watchtower) then checks every hour for a new `stable`
image. It is off by default: it needs access to the Docker socket (root on the host),
and it does not check who published an image.

## Where the data is

INN keeps its data in two Docker volumes, so a new image or `docker compose down` keeps it:

| Volume       | Folder in the container | What is in it                                                   |
|--------------|-------------------------|-----------------------------------------------------------------|
| `nntp-db`    | `/var/lib/news`         | The newsgroups (`active`) and the history of every article      |
| `nntp-spool` | `/var/spool/news`       | The articles, their overview, and the backlog for unreachable peers |

INN never removes an article of a newsgroup (`expire.ctl`). 100,000 metadata cards take about 1 GB.

The config is not in a volume: it is made again from `config.json` at every start. Keep a copy
of `config.json` and of the folder `tls` in a safe place: together they are all you need to
rebuild the node. Without `tls/own.key`, a rebuilt node needs a new certificate, and every peer
has to pin it again (step 8). The copy holds secrets: keep it where only you can read it.

`docker compose down --volumes` deletes all articles. To keep the data in a folder of your own
(for example on a NAS), use a host folder instead, such as `./data/nntp-db:/var/lib/news`:
an empty folder is filled at the first start.

## Other platforms and tools

This guide covers one way: a Linux server with Docker Compose, the way that is tested. Other ways
exist; they are added to this guide when partners need them.

| Platform or tool | Status |
|---|---|
| **Kubernetes** | Experimental: tested on a local cluster only, the NNTP server only. See [deploy/kubernetes](deploy/kubernetes/README.md). |
| **NAS, Raspberry Pi** | Not supported yet: the images are for x86-64 only, and most NAS systems have no nftables for step 5. |
| **Docker Desktop** (Windows, macOS) | For development only, not for a node that peers: see [README.md](README.md). |
| **Ansible** | The Odisee OME team, which wrote this guide, configures its own nodes with Ansible. Not part of this repository yet. |
| **OpenTofu** | The Odisee OME team creates its cloud servers with OpenTofu (server, fixed address, firewall). Not part of this repository yet. |
| **cloud-init** | The Odisee OME team prepares its new servers with cloud-init. A block to paste when you create a cloud server is planned. |

Ansible, OpenTofu and cloud-init are tested on the nodes of the Odisee OME team. Would you like to
use one of them? Open an issue, so they can be added for partners who need them.

## Next steps

1. **Use the website:** `http://SERVER_ADDRESS/imls/`, from your library's network
   (step 7).
2. **Connect your CMS:** set `cms_plugin` in `config.json`, see
   [Reference: the config file](#reference-the-config-file) and [the plugins](server/plugins/README.md).
   To show OME
   inside a page of your CMS, see [Integration into your platform](#integration-into-your-platform).
3. **Create channels** (newsgroups) for your library: see [Create a channel](#create-a-channel).

## Create a channel

A channel is a newsgroup in INN, such as `ome.odisee.math`. A new channel goes to every peer as
a `newgroup` message; a node that joins later gets it too, before the cards. Channels live
under `ome.`; a node refuses any other name.

There are two ways, and a node supports both at the same time:

| **Way**    | **Who may create a channel**                 | **What you set up**                       |
|------------|----------------------------------------------|-------------------------------------------|
| By a peer  | Every node you peer with, anywhere under `ome.` | Nothing: this is the default           |
| Signed     | Only one library, in its own namespace (such as `ome.odisee.*`), with its key | The library's key in `libraries` in `config.json`, on every node |

**By a peer.** On your node:

```bash
sudo docker compose exec nntp-server ome-newgroup ome.compsci.algo "Algorithms"
```

You should see `Created ome.compsci.algo; the peers create it when they get the message.` The
name: `ome.`, then parts of lowercase letters, digits, `+`, `-` or `_`, separated by dots. The
description: one line.

You trust your peers here: you agreed with each of them to peer. A peer can create a channel,
not remove one: `rmgroup` and `checkgroups` only leave a message in the log of each node. A
channel can never be made moderated.

**Signed.** A namespace in `libraries` is protected: a channel in it needs a `newgroup` signed
with that library's key, and an unsigned one is refused on every node that has the key. The
library makes the key and the message on its own computer, so the private key never enters a
node:

```bash
uv run python -m tools.ome_control --homedir ~/.ome-key --namespace ome.odisee \
  --name Odisee --mail admin@example.org make-key
uv run python -m tools.ome_control --homedir ~/.ome-key --namespace ome.odisee \
  --name Odisee --mail admin@example.org fingerprint      # and: public-key
uv run python -m tools.ome_control --homedir ~/.ome-key --namespace ome.odisee \
  --name Odisee --mail admin@example.org newgroup ome.odisee.math "Odisee: Mathematics" \
  > newgroup.txt
```

Send the fingerprint and the public key to the admin of every node by a way you trust (not only
by mail), for their `libraries` block. Then hand the message to your node:

```bash
sudo docker compose exec -T -u news nntp-server /usr/lib/news/bin/rnews < newgroup.txt
```

## Reference: the config file

The node checks `config.json` at every start. A wrong value stops the node with a message that
names the field.

| **Field**                  | **Value**                                    | **Comment**                                                            |
|----------------------------|----------------------------------------------|------------------------------------------------------------------------|
| organization               | Name of your organisation                    |                                                                        |
| hostname                   | DNS name of your node                        | The name your peers put in `dns_name`                                  |
| peers                      | List of peers                                | `[]` while you have no peers yet                                       |
| peers[i].name              | Short name of the peer                       | One word: letters, digits, `-`, `_` or `.`; not `ME`                   |
| peers[i].dns\_name         | DNS name of the peer                         |                                                                        |
| peers[i].tls\_port         | optional, a number                           | The TLS port of the peer, without quotes, when it is not 5119          |
| peers[i].port              | optional, a number                           | Development only, with TLS off: the plain port of the peer. Default 119 |
| peers[i].incoming\_ip      | optional, an IP address                      | Development only, with TLS off: an extra address to trust for the peer.[^1] With TLS, a peer is known by its certificate |
| nntp\_user                 |                                              | The account with which the API reads and posts articles in INN         |
| nntp\_user.username        | One word                                     | Letters, digits, `-`, `_` or `.`                                       |
| nntp\_user.password        | Not empty, on one line                       | Make one with `openssl rand -hex 20`                                   |
| nntp\_debug\_user          |                                              | An account to read the articles with a newsreader, to look for problems |
| nntp\_debug\_user.username | One word                                     |                                                                        |
| nntp\_debug\_user.password | Not empty, on one line                       | Make one with `openssl rand -hex 20`                                   |
| cms\_plugin                | optional, Python class of the plugin for your CMS | Such as `server.plugins.qubes.plugin.QubesPlugin`. Leave it out without a CMS |
| local\_newsgroups          | optional list of strings                     | Newsgroups to create locally when the NNTP server starts. For example, `["ome.odisee"]` |
| dspace.newsgroup           | optional, newsgroup name                     | The channel of the DSpace plugin. Also created when the NNTP server starts |
| innfeed                    | optional                                     | How innfeed retries a peer that cannot be reached. Whole seconds, at least 1; initial not above max, or the NNTP container does not start |
| innfeed.initial\_reconnect\_time | seconds                                | First wait before a retry, doubled after each failure. Default 30      |
| innfeed.max\_reconnect\_time | seconds                                    | Longest wait between retries. Default 3600                             |
| tls                        | optional                                     | Leave it out: peers use TLS by default (step 4)                        |
| tls.enabled                | optional, `true` or `false`                  | Default `true`. `false` is for development only (`docker-compose.yml` in the repository): `compose.yaml` does not start without TLS |
| tls.cert\_dir              | optional                                     | Folder of the certificates in the TLS container. Default `/certs`       |
| libraries                  | optional list                                | Namespaces protected by the key of their library: only its signed newgroups create channels there. Your own library included. See [Create a channel](#create-a-channel). Default: none, then every peer may create channels under `ome.` |
| libraries[i].name          | name of the library                          |                                                                        |
| libraries[i].namespace     | such as `ome.odisee`                         | The library may create groups under it (`ome.odisee.*`) and nowhere else. Lower case, at least two parts, no overlap with another library |
| libraries[i].fingerprint   | 40 hexadecimal digits                        | Pins the key: a key with another fingerprint stops the NNTP container  |
| libraries[i].public\_key   | ASCII-armored PGP public key                 | One key, with exactly one user ID: the namespace                       |

[^1]: For development on Docker Desktop (Windows and macOS), with TLS off: INN sees every peer at
    the gateway of the Docker network, `172.21.0.1`. There, set `incoming_ip` of the peer to
    `172.21.0.1`. Anything that reaches the gateway then counts as that peer.

## Settings

Settings of `compose.yaml` go in a file `.env` next to it. All are optional.

| **Variable**    | **Default**                | **Comment**                                       |
|-----------------|----------------------------|---------------------------------------------------|
| `OME_VERSION`   | `stable`                   | A release such as `2026.11.25`, to stay on it     |
| `OME_REGISTRY`  | `ghcr.io/odisee-ome-2627`  | Where the images come from                        |
| `OME_CONFIG`    | `./config.json`            | Path to `config.json`                             |
| `OME_HTTP_PORT` | `80`                       | Port of the website and the API. An address in front, such as `127.0.0.1:80`, publishes it on that address only |
| `OME_TLS_PORT`  | `5119`                     | Port for the peers on the server. Open this port at your cloud provider or router instead of 5119; the rule of step 5 stays the same. Your peers set it as `tls_port` for your node |
| `OME_TLS_DIR`   | `./tls`                    | The folder with `own.crt`, `own.key` and `peers/` (step 4)             |

After a change in `.env`, run `sudo docker compose up -d`.

## CMS integration and development

The sections below are not needed to install a node and peer. They describe the node database, how
to show OME in your own CMS, and the DSpace test repository.

They came after release `2026.12.09`, so a node on that release does not have them yet. Their
`docker compose` commands are for the `docker-compose.yml` in the root of this repository.
[`deploy/compose.yaml`](deploy/compose.yaml) has no database yet: that node peers, and people can
read cards, but it cannot save cards or subscribe to channels.

## The node database

Every node has its own PostgreSQL (`ome-db`) for state that never goes over
NNTP: which cards were saved or published under which CMS ID, and which
channels the library subscribes to. FastAPI opens it at start and applies the SQL files in
`server/migrations/` that are new. Without `OME_DATABASE_URL` FastAPI starts
without it.

Its password is the Docker secret `ome_db_password`, a file next to
`config.json` that is never in git. Create it once:

```sh
openssl rand -base64 24 > ome_db_password
```

```sh
docker compose up -d ome-db                                   # start
docker compose exec ome-db psql -U ome -d ome                 # inspect, \dt lists the tables
docker compose down && docker compose up -d                   # the database stays
docker compose rm -sf ome-db \
  && docker volume rm "$(docker compose config | sed -n 's/^name: //p')_ome_pgdata"   # reset: empty database
```

The reset only removes the volume `ome_pgdata` of this compose project, named after the
project (`docker compose config` shows the name on its first line).

`ome-db` publishes no port. FastAPI reaches it over the compose network, and
`psql` runs inside the container. The tests use a throwaway database of their
own, so they never touch the data of the node:

```sh
docker run -d --rm --name ome-db-test -e POSTGRES_DB=ome -e POSTGRES_USER=ome \
  -e POSTGRES_PASSWORD=ome -p 127.0.0.1:15432:5432 postgres:18
OME_DATABASE_URL=postgresql://ome:ome@127.0.0.1:15432/ome uv run pytest tests/test_db.py
docker stop ome-db-test
```

Without `OME_DATABASE_URL` those tests are skipped.

## Backend

### Plugin

`cms_plugin` in `config.json` chooses the plugin of the node: the class that reads the
metadata of your library system and, for DSpace, saves cards into it. The backend gets it as
`CMS_PLUGIN`. Without it the node runs the generic plugin and has no channel of its own. See
[the OME plugins](server/plugins/README.md), and [the DSpace plugin](#the-dspace-plugin) for a
DSpace repository.

## Frontend

The node serves the OME app on `/imls/`, and `/imls/ome.js` for a page of your own CMS. See
[frontend/README.md](frontend/README.md).

### Integration into your platform

A library shows OME inside a page of its own CMS or library system. The node serves the
script, the page only needs an element and a script tag:

```html
<div data-ome data-base-path="/ome">Loading OME. If this stays, the OME node could not be reached.</div>
<script type="module" src="https://node.example.org/imls/ome.js"></script>
```

- OME replaces the text in the element when it starts, or says that it could not load. The
  reason is then in the console of the browser. The text only stays when `ome.js` itself did
  not load.
- `data-base-path` is the path of that page. Every path under it must show the same page,
  so links and deep links into OME work (a rewrite rule, or a route like `/ome/**`).
- Add a link to that page in the menu of the CMS, as for any other page. OME does not change
  the menu of the page around it.
- OME calls the API of the node that served `ome.js`. Set `data-api-url` only for another node.
- OME leaves the page around it alone: no header or footer of its own, and its styles only apply
  inside the element (its `<style>` tags go to `<head>`, its popups to `<body>`). It loads its
  code, styles and icons only from the node.
- With a Content Security Policy, allow the node in `script-src`, `style-src`, `connect-src`
  and `img-src`, plus `data:` in `img-src`. Thumbnails of other libraries can be on any site,
  so add `https:` to `img-src` to show them. OME adds `<style>` tags, so either allow `'unsafe-inline'` in `style-src` or
  give the element `data-nonce` with the nonce of the page.
- A page that adds the element later, such as a single-page app, works too: OME starts when the
  element appears and stops when it goes.
- OME has an accessibility statement and a privacy statement under its own path, such as
  `/ome/accessibility` and `/ome/privacy`. Inside a CMS they have no link of their own, because the
  footer belongs to the CMS. Link to them from the accessibility statement and the privacy policy
  of the library website, or from its footer next to them.
- The app on a node (`/imls/`) has `noindex` and the node has a `robots.txt` that keeps out
  `/api/` and the API docs. On a CMS page the library decides if search engines index OME, as for
  any other page.

DSpace does not allow a script in a page, so it needs a route. `cms/dspace` builds the DSpace UI
with a page `/ome`, a link "OME" in its menu, and loads `ome.js` through its theme config. See
[the DSpace UI with OME](#the-dspace-ui-with-ome).

## DSpace test repository (development only)

A local DSpace to test OME against. It only starts with the profile `dev`. Its version is
`DSPACE_VER`, by default `dspace-10.1` (`docker-compose.yml` and `.env.example`): OME is tested
against DSpace 10.1.
It needs about 2 GB of free Docker memory and port 8080. Put the DSpace variables from
`.env.example` in `.env` before the first start.

```sh
docker compose --profile dev up -d     # start OME and DSpace
docker compose --profile dev --profile dspace-ui up -d   # also the DSpace UI
docker compose --profile "*" down      # stop everything, the volumes stay
docker compose --profile "*" down -v   # stop and delete all volumes
```

`down -v` deletes every volume of the project: the DSpace data and also the node database
(`ome_pgdata`). The INN articles have no volume: they are gone after every `down`, with or
without `-v`.

### Admin, collection and deposit account

Run this after every fresh start. It is safe to run again.

```sh
uv run --env-file .env scripts/dspace_bootstrap.py
```

It creates the admin, the collection `Course material` in the community `OME test`, and the
deposit account that OME saves with. Put the two lines it prints in `.env`.

### Test items

Fill the collection after the bootstrap. It is safe to run again: items that are already
there are skipped.

```sh
uv run --env-file .env scripts/seed_dspace.py              # the open set in seed/open
uv run --env-file .env scripts/seed_dspace.py seed/local   # course material, never in git
```

`seed/open/manifest.json` shows the format. Only `id`, `title` and `licence` are required, and `id`
must never change. A `file` (PDF, EPUB, dataset) is uploaded with the item, a `url` is only a link.
Put course material and its files in `seed/local/`, which is in
`.gitignore`. The script runs `dspace oai import` at the end, so OME sees the new items.

### URLs

On a server, set `DSPACE_HOST` in `.env` to its public address before the bootstrap and the
seed. Every item stores the link to its page, and other nodes open it, so items made with
`localhost` keep that link. Use `localhost` below on your own machine.

- REST API: `http://localhost:8080/server/api`
- OAI-PMH, where OME reads: `http://localhost:8080/server/oai/request?verb=Identify`
- SWORD v2, where OME saves: `http://localhost:8080/server/swordv2/servicedocument`
- DSpace UI, only with the profile `dspace-ui`: `http://localhost:4001`, with OME at
  `http://localhost:4001/ome`

New items only show up in OAI-PMH after
`docker compose --profile dev exec dspace /dspace/bin/dspace oai import`.

### The DSpace UI with OME

The profile `dspace-ui` builds the DSpace UI from its source with one extra page, `/ome`,
and a link to it in the menu (`cms/dspace`). The first build takes about 15 minutes and 4 GB of Docker memory.
`cms/dspace/config.prod.yml` loads `ome.js` from the node on `http://localhost:4000` (the
frontend container, not `npm run start`). For another node, set
`DSPACE_THEMES_0_HEADTAGS_0_ATTRIBUTES_SRC` to its `ome.js` in the `environment` of the
`dspace-ui` service. After a change
in `cms/dspace`, start with `--build`.

### The DSpace plugin

To publish items from this DSpace on your node, set the plugin in your local `config.json`:

```json
"cms_plugin": "server.plugins.dspace.plugin.DSpacePlugin"
```

The plugin reads DSpace through OAI-PMH and saves through SWORD v2. Add a `dspace` block to
the same `config.json`:

```json
"dspace": {
    "server_url": "http://dspace:8080/server",
    "public_server_url": "http://localhost:8080/server",
    "handle_prefix": "123456789",
    "collection_handle": "123456789/2",
    "newsgroup": "ome.example",
    "site_name": "Example Library",
    "logo": "https://example.org/logo.png",
    "librarian_contact": "librarian@example.org",
    "deposit_email": "deposit@ome.test",
    "deposit_password": "change-me"
}
```

`env.j2` turns every key into a `DSPACE_*` variable for the backend (`server_url` becomes
`DSPACE_SERVER_URL`, and so on). Every setting has a default, so a node without a `dspace`
block still starts.

- `server_url` is where the backend reaches DSpace. Inside Docker that is `dspace:8080`, not
  `localhost`. The plugin reads OAI-PMH at `<server_url>/oai/request`; add `oai_url` only
  when your OAI-PMH endpoint is somewhere else.
- `collection_handle` is the collection that is read and saved into. Use the handle that the
  bootstrap printed.
- `collection_uuid` is optional: the UUID of that same collection. Without it, Save refuses a
  card when any item in the whole DSpace already has its link. With it, only items in this
  collection count. Set it when several libraries share one DSpace.
- `newsgroup`, `site_name`, `logo` and `librarian_contact` are your library's own: the values
  above are placeholders. `newsgroup` is required on a node whose `cms_plugin` is the DSpace
  plugin: the Explore page takes the first newsgroup of the node's own plugin. The news
  server creates this group at start-up, so fill in the name only here. Do not add it to
  `local_newsgroups` as well: that list is for the channels of other libraries. Without
  `site_name`, `logo` and `librarian_contact` the defaults of `OMEPlugin` apply.
- `handle_prefix` is your DSpace's handle prefix. It is optional and only needed to publish
  `hdl.handle.net` links.
- `public_server_url`, `deposit_email` and `deposit_password` are only needed to save cards
  from other libraries into this DSpace (`POST /api/channel/{name}/save`). The plugin
  deposits them through SWORD v2 into the collection of `collection_handle`. Use the deposit
  account that the bootstrap created (`DSPACE_DEPOSIT_EMAIL` and `DSPACE_DEPOSIT_PASSWORD`
  in `.env`), never the admin.
- `public_server_url` is DSpace's own `dspace.server.url`: `http://${DSPACE_HOST}:8080/server`
  in `docker-compose.yml`. SWORD only knows the collection under that address, so the
  plugin sends the deposit to `server_url` with the host of `public_server_url`. Leave it
  out when `server_url` already is that address.

See `server/plugins/dspace/README.md`.
