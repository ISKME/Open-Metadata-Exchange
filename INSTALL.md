# Install an OME node

This guide installs one OME node on a Linux server, from an empty server to the first peer.
Every step says what you do, the commands to paste, and what you should see. Replace the words
in CAPITALS by your own values, such as `YOUR_DNS_NAME`.

A node runs three containers:

| Container | What it does | Reached by |
|---|---|---|
| `nntp-server` | INN: stores the metadata as articles and exchanges them with your peers | Your peers, on port 119 |
| `fastapi-server` | The API: reads and posts articles in INN | The website only, inside the server |
| `imls-react` | The website | Your library's network, on port 80 |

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
   IPv4 address of the server. Your peers use this name to reach you, and to recognise you. Give the
   record a short TTL (about 5 minutes), so a new address reaches your peers quickly.

3. **The network:**

   | Port | Direction | Open for | Why |
   |---|---|---|---|
   | 119/tcp | In | Your peers only | Your peers send articles to your node (NNTP) |
   | 80/tcp | In | Your library's own network only, never the internet | The website and the API |
   | 22/tcp | In | You | SSH, to manage the server |
   | 119/tcp | Out | Your peers | Your node sends articles to its peers |
   | 80/tcp, 443/tcp | Out | The internet | To install Docker and download the OME images |

   Port 80 serves the website over plain HTTP, without encryption, and the API has no login of
   its own yet. So do not open it to the internet. HTTPS is planned.

   Does your network only allow outgoing traffic to a list of hosts? See
   [FIREWALL.md](FIREWALL.md#outgoing-traffic).

   Is the server behind a router (in your own building)? Then the router must forward port 119
   to the server. Step 4 explains how to let only your peers in.

4. **A peer**, to exchange metadata with: another OME node that agrees to peer with you. You can
   install the node first and add peers later (step 7).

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
- `peers` stays empty for now: the node starts without peers. You add them in step 7.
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
wrong, the node says which one when it starts (step 5), and does not start.

## 4. Let only your peers reach port 119

Peering has no password: INN accepts articles from every address in its list of peers. So port
119 must be open for your peers, and closed for everyone else.

**Your firewall alone does not do that.** Docker opens the published ports of a container itself,
past UFW and firewalld: `ufw deny 119` has no effect. So the node gets one small extra rule, an
nftables table `ome_nntp`, loaded at every boot before Docker. Why this works, and the special
cases, are in [FIREWALL.md](FIREWALL.md).

Do all four parts now, also without peers: then port 119 is closed for everyone, and step 7
opens it for your peers.

1. **Outside the server:**
   - At a cloud provider with a firewall for the server: do not open port 119 yet. Step 7 opens
     it for your peers.
   - Behind a router (in your own building): forward port 119 of the router to port 119 of the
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
   # Only the NNTP peers may reach port 119 of the NNTP container. See FIREWALL.md.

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

           # Connections from a published port (DNAT) to NNTP (port 119 in the container).
           ct status dnat tcp dport 119 ip saddr != @peers reject with tcp reset
           ct status dnat tcp dport 119 meta nfproto ipv6 reject with tcp reset
       }
   }
   EOF
   sudo nft -c -f /etc/nftables/ome-nntp-peers.nft
   ```

   The set `peers` is still empty: step 7 adds your peers to it. The last command checks the
   file. No output means it is valid.

4. **Load the rule at every boot, before Docker.** Paste the whole block:

   ```shell
   sudo tee /etc/systemd/system/ome-nntp-firewall.service > /dev/null <<'EOF'
   [Unit]
   Description=OME: only the NNTP peers may reach port 119 (nftables table ome_nntp)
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
   be loaded, Docker does not start either, so port 119 is never open without the rule.

5. **Port 80, only without a firewall in front.** Docker opens port 80 (the website and the API)
   past your firewall too. Is the server reachable from the internet, with no firewall of your
   provider or router in front of it? Then publish port 80 on the server itself only:

   ```shell
   echo "OME_HTTP_PORT=127.0.0.1:80" | sudo tee -a /opt/ome/.env
   ```

   You then reach the website through an SSH tunnel (step 6). See "Port 80" in
   [FIREWALL.md](FIREWALL.md#port-80-the-website-and-the-api) for the other cases.

Check it:

```shell
sudo systemctl is-active ome-nntp-firewall
sudo nft list table inet ome_nntp
```

You should see `active`, and then the table `ome_nntp` with the set `peers`. `ufw status` does not
show this rule: it is in its own table.

## 5. Start the node

```shell
cd /opt/ome
sudo docker compose up -d
```

The first time, Docker downloads the three images (about 1 GB), so this takes a minute or two.
The node runs the latest release (`stable`), see [Update the node](#update-the-node).

Check it:

```shell
sudo docker compose ps --format "table {{.Service}}\t{{.Status}}"
```

You should see the three containers, all `Up`, and `nntp-server` with `(healthy)`. The API waits
until INN is healthy, so it can take half a minute before all three are up.

The containers start again by themselves after a reboot or a crash (`restart: unless-stopped`).

**`up -d` says `dependency failed to start`, or a container keeps restarting?** Look at the log
of INN first, then of the API:

```shell
sudo docker compose logs nntp-server --tail 20
sudo docker compose logs fastapi-server --tail 20
```

When a value in `config.json` is wrong, the log says `config.json has a problem, so this node
does not start:`, followed by the field and what it expects. Fix it:

1. Open the file: `sudo nano /opt/ome/config.json`
2. Fix the field the message names.
3. Save with Ctrl+O and Enter, close with Ctrl+X.
4. Start the node again: `sudo docker compose up -d --force-recreate`

## 6. Check the node

1. **The website and the API answer**, on the server itself:

   ```shell
   curl -s -o /dev/null -w "%{http_code}\n" http://localhost/imls/
   curl -s http://localhost/api/list; echo
   ```

   You should see `200`, and then a list of newsgroups between `[` and `]`, with at least
   `local.general` and `local.test`: INN makes those two itself.

2. **Port 119 is closed for strangers.** Test from a computer **outside** your server that is not
   one of your peers, such as your own laptop.

   On Linux or macOS:

   ```shell
   curl -v --max-time 5 telnet://YOUR_DNS_NAME:119
   ```

   You should see `Connection refused`. A time-out also means closed: then something else blocks
   the port first, such as the firewall of your cloud provider.

   On Windows, in PowerShell:

   ```powershell
   Test-NetConnection YOUR_DNS_NAME -Port 119
   ```

   You should see `TcpTestSucceeded : False`.

   Do you get through instead (`200 ... InterNetNews ... ready`, or `TcpTestSucceeded : True`)?
   Then anyone can send articles to your node: check step 4.

3. **Open the website.** It is not open to the internet (step 0). From a computer in your library's
   network, open `http://SERVER_ADDRESS/imls/`. From anywhere else, use an SSH tunnel:

   ```shell
   ssh -L 8080:localhost:80 YOU@SERVER_ADDRESS
   ```

   `YOU` is your user on the server. Keep that SSH session open and browse to
   `http://localhost:8080/imls/`.

## 7. Add a peer

A peer is another OME node that exchanges articles with yours. Both sides add each other, so
first exchange these details with the admin of the peer:

| You give | You get |
|---|---|
| The DNS name of your node (`hostname` in your `config.json`) | The DNS name of their node |
| The IPv4 address your node connects **from**, if it is not the address behind your DNS name | Their address, if it is not the one behind their DNS name |
| Your port for peers, if it is not 119 | Their port, if it is not 119 |

Which address does your node connect from?

- **Over the internet** (the usual case): on a cloud server, almost always the address behind
  your DNS name. To be sure, compare `curl -4 -s https://ifconfig.me; echo` with
  `getent hosts YOUR_DNS_NAME` on the server.
- **In the same network as the peer** (two servers of one organisation): the internal address of
  the server, from `hostname -I`.

Then, on your server. `PEER_DNS_NAME` and `PEER_IP` are the DNS name and the IPv4 address of your
peer.

1. **Add the peer to `config.json`.**
   1. Open the file: `sudo nano /opt/ome/config.json`
   2. Replace the line `"peers": [],` by the lines below, with the name and the DNS name of your
      peer instead of the example:

      ```json
      "peers": [
          { "name": "widget", "dns_name": "ome.widget.example" }
      ],
      ```

   3. Save with Ctrl+O and Enter, close with Ctrl+X.

   `name` is a short name of your choice, in one word (letters, digits, `-`, `_` or `.`). Add
   `"port"` or `"incoming_ip"` only when the peer gave you one, see
   [Reference: the config file](#reference-the-config-file). For a second peer, put a comma after
   the `}` of the first one and add the next `{ ... }`.

2. **Let the peer through the firewall.**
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
   5. At a cloud provider: allow port 119 from this address in its firewall too.

3. **Restart the node,** so it reads `config.json` again:

   ```shell
   cd /opt/ome
   sudo docker compose up -d --force-recreate
   ```

   This keeps all articles: they are in volumes, see [Where the data is](#where-the-data-is).

4. **Check the connection both ways.** From your server, connect to the peer:

   ```shell
   curl -v --max-time 5 telnet://PEER_DNS_NAME:119
   ```

   Stop `curl` with Ctrl+C. Ask the admin of the peer to run the same command towards your node.

   | You see | Meaning |
   |---|---|
   | `200 ... InterNetNews ... ready (transit mode)` | It works: the other node knows you as a peer and accepts your articles |
   | `200` or `201` with `NNRP`, without `(transit mode)` | You reach the other node, but it does not know you as a peer: check the address you gave (the table above) and its `config.json` |
   | `Connection refused` | Check the address or name first: is there an OME node at all? Then the firewall of the other side (part 2 on their server) |
   | A time-out | Something blocks the way, such as the firewall of a cloud provider or a router |

From then on, every article reaches the other node within a few minutes. When a peer cannot be
reached, your node keeps the articles for it and sends them later. There is no need to post a
test article: articles are never removed, so it would stay on every node of the network.

## Update the node

```shell
cd /opt/ome
sudo docker compose pull
sudo docker compose up -d
```

`pull` downloads the latest release and `up -d` restarts only the containers that have a new
image. The articles stay. Read the release notes first: they say when a release needs a change in
`config.json`.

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
of `config.json` in a safe place: it is the only file you need to rebuild the node.

`docker compose down --volumes` deletes all articles. To keep the data in a folder of your own
(for example on a NAS), use a host folder instead, such as `./data/nntp-db:/var/lib/news`:
an empty folder is filled at the first start.

## Other platforms and tools

This guide covers one way: a Linux server with Docker Compose, the way that is tested. Other ways
exist; they are added to this guide when partners need them.

| Platform or tool | Status |
|---|---|
| **Kubernetes** | The NNTP server only, with TLS between peers. Tested on a bare-metal cluster. See [deploy/kubernetes](deploy/kubernetes/README.md). |
| **NAS, Raspberry Pi** | Not supported yet: the images are for x86-64 only, and most NAS systems have no nftables for step 4. |
| **Docker Desktop** (Windows, macOS) | For development only, not for a node that peers: see [README.md](README.md). |
| **Ansible** | The Odisee OME team, which wrote this guide, configures its own nodes with Ansible. Not part of this repository yet. |
| **OpenTofu** | The Odisee OME team creates its cloud servers with OpenTofu (server, fixed address, firewall). Not part of this repository yet. |
| **cloud-init** | The Odisee OME team prepares its new servers with cloud-init. A block to paste when you create a cloud server is planned. |

Ansible, OpenTofu and cloud-init are tested on the nodes of the Odisee OME team. Would you like to
use one of them? Open an issue, so they can be added for partners who need them.

## Next steps

1. **Use the website:** `http://SERVER_ADDRESS/imls/`, from your library's network
   (step 6).
2. **Connect your CMS:** set `cms_plugin` in `config.json`, see
   [Reference: the config file](#reference-the-config-file) and [the plugins](server/plugins/README.md).
   To show OME
   inside a page of your CMS, see [Integration into your platform](#integration-into-your-platform).
3. **Create newsgroups** for your library: to be documented. How a library signs its newsgroups,
   and how the other nodes trust its key, is still being decided.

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
| peers[i].port              | optional, a number                           | The port to send articles to, without quotes. Default 119              |
| peers[i].incoming\_ip      | optional, an IP address                      | Only when the peer connects from another address than its `dns_name`, for example behind a NAT gateway. Ask the peer.[^1] |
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

[^1]: On a Linux server, INN sees the real address of a peer: leave `incoming_ip` out. On Docker
    Desktop (Windows and macOS), INN sees every peer at the gateway of the Docker network,
    `172.21.0.1`. There, set `incoming_ip` of the peer to `172.21.0.1`. Use this for development
    only: anything that reaches the gateway then counts as that peer.

## Settings

Settings of `compose.yaml` go in a file `.env` next to it. All are optional.

| **Variable**    | **Default**                | **Comment**                                       |
|-----------------|----------------------------|---------------------------------------------------|
| `OME_VERSION`   | `stable`                   | A release such as `2026.11.25`, to stay on it     |
| `OME_REGISTRY`  | `ghcr.io/odisee-ome-2627`  | Where the images come from                        |
| `OME_CONFIG`    | `./config.json`            | Path to `config.json`                             |
| `OME_HTTP_PORT` | `80`                       | Port of the website and the API. An address in front, such as `127.0.0.1:80`, publishes it on that address only |
| `OME_NNTP_PORT` | `119`                      | Port for the peers. Open this port at your cloud provider or router instead of 119; the rule of [FIREWALL.md](FIREWALL.md) stays the same |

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
