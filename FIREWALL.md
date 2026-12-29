# Firewall: why and special cases

Step 5 of [INSTALL.md](INSTALL.md) sets up the firewall of a node: follow it there. This page
explains why the node needs its own rule, and covers the cases that step 5 does not: a peer
without a fixed address, a server behind a router, changing the peers, port 80, outgoing traffic,
and other systems. Later, the installer will set up this firewall for you. Replace the words in
CAPITALS by your own values.

> Tested on Ubuntu 26.04 LTS with Docker 29.10 and UFW, including a reboot, and on the nodes of the
> Odisee OME team, which wrote this page.
> Not yet tested on older releases such as Ubuntu 22.04, or behind NAT.

## Two locks: the certificate and the firewall

Peers reach a node only over TLS, on one port (5119 inside the node; `OME_TLS_PORT` on the server,
5119 by default). Port 119 of INN is never published.

1. **The certificate** is the first lock. The TLS container (stunnel) accepts only the certificate
   it pinned for each peer. Without it, nobody gets past the TLS handshake, so nobody else can send
   articles.
2. **The firewall** is the second lock. Only the addresses of your peers reach the TLS port at
   all. A stranger is refused by the kernel, before any TLS code runs: a scan sees nothing, and a
   flaw in stunnel or OpenSSL cannot be reached from the internet.

Keep both. Leave out the firewall only for a peer that has no fixed address (see below).

## Why your firewall does not protect the TLS port

Docker publishes the TLS port of the node on the host with DNAT. That traffic takes the *forward*
path through the host, while UFW and firewalld filter the *input* path. So `ufw deny 5119` has no
effect: anyone who reaches the published port talks to stunnel. That is why the node gets a rule of
its own.

## What the rule looks like

Step 5 of INSTALL.md writes `/etc/nftables/ome-nntp-peers.nft`. With two peers, it looks like
this (the two addresses are examples):

```text
#!/usr/sbin/nft -f
# Only the NNTP peers may reach the TLS port (5119 in the container). See FIREWALL.md.

# Replace the whole table in one step: create it if needed, delete it, add it again.
table inet ome_nntp
delete table inet ome_nntp

table inet ome_nntp {
    set peers {
        type ipv4_addr
        elements = { 203.0.113.10, 198.51.100.20 }
    }

    chain forward {
        # Before Docker (priority 0) and firewalld (priority +10).
        type filter hook forward priority filter - 5; policy accept;

        # Connections from a published port (DNAT) to the TLS port of the node.
        ct status dnat tcp dport 5119 ip saddr != @peers reject with tcp reset
        ct status dnat tcp dport 5119 meta nfproto ipv6 reject with tcp reset
    }
}
```

What each part does:

1. **Its own table**, `inet ome_nntp`. It does not touch the rules of Docker, UFW or firewalld,
   and the same table runs on the nodes of the Odisee OME team, whatever their distribution or
   firewall.
2. **The set `peers`**: the IPv4 addresses of your peers. Without peers, there is no `elements`
   line, so the set is empty and nobody can reach the TLS port. An empty `elements = { }` is not
   valid.
3. **The chain `forward`** runs before Docker and firewalld. It refuses every connection to the
   TLS port that does not come from a peer, and every IPv6 connection.
4. **Port 5119 in the container**: the rule works whatever port the host publishes
   (`OME_TLS_PORT`).

**Why IPv4 only.** `deploy/compose.yaml` publishes the port as `0.0.0.0:5119`, so on IPv4 only.
Docker sends IPv6 connections to a published port through a proxy instead of DNAT, so the rule
would not see them. Keep the `0.0.0.0`.

**Why not the `nftables` service** of Debian or Ubuntu: its `/etc/nftables.conf` starts with
`flush ruleset`, which also removes the rules of Docker and UFW. The service
`ome-nntp-firewall` of step 5 loads only this table.

**A server at a cloud provider** counts as reachable directly, even when the provider gives the
server a private address and translates its public address to it: the server still sees the
real address of each peer, so the rule works.

## Change the peers

Do this when you add a peer (step 8 of INSTALL.md), remove one, or when the address of a peer
changes.

1. Open the rule: `sudo nano /etc/nftables/ome-nntp-peers.nft`
2. Change the line `elements`, under `type ipv4_addr`. The whole line, with one peer:

   ```text
           elements = { PEER_IP }
   ```

   With two peers, a comma in between:

   ```text
           elements = { PEER_IP, SECOND_PEER_IP }
   ```

   No peers left? Remove the whole line.
3. Save with Ctrl+O and Enter, close with Ctrl+X.
4. Check the file and load it:

   ```shell
   sudo nft -c -f /etc/nftables/ome-nntp-peers.nft && sudo systemctl reload ome-nntp-firewall
   ```

   No output means it worked.
5. At a cloud provider: change its firewall for port 5119 the same way.

To find the address of a peer from its DNS name: `getent ahostsv4 PEER_DNS_NAME`. That is the
address it is reached on; ask the peer whether it also connects from there.

## A peer without a fixed address

Some peers connect from an address that changes, for example a node on a Kubernetes cluster that
sends from whichever machine its pod runs on. The set `peers` holds addresses, not certificates,
so the rule cannot let such a peer in.

Then open the TLS port for everyone. The certificate still keeps strangers out: they cannot send
articles. But you give up the second lock, **for all your peers at once**: anyone on the internet
can reach stunnel and start a TLS handshake.

1. Open the rule: `sudo nano /etc/nftables/ome-nntp-peers.nft`
2. Put a `#` in front of the two lines that start with `ct status dnat tcp dport 5119`.
3. Save, check and load it:

   ```shell
   sudo nft -c -f /etc/nftables/ome-nntp-peers.nft && sudo systemctl reload ome-nntp-firewall
   ```

4. At a cloud provider: allow port 5119 from everywhere in its firewall.

Does the peer change between a few known address ranges? Then you can keep the lock: ask for the
ranges, and add them to the set with `flags interval;` under `type ipv4_addr`, such as
`elements = { 192.0.2.0/24, 198.51.100.20 }`.

## Behind a router with NAT (not tested yet)

This setup is not tested yet. This section will be updated after a test.

1. Let the router forward port 5119 to port 5119 of your server.
2. Find out which address your server sees. On the server run:

   ```shell
   sudo tcpdump -n -c 1 -i any 'tcp port 5119 and tcp[tcpflags] & tcp-syn != 0'
   ```

   and connect from a host **outside** your network: `curl -v --max-time 5 telnet://YOUR_PUBLIC_ADDRESS:5119`.
   Never test from inside your own network: then the server always sees your router.
3. Look at the source address that tcpdump prints:

   | You see | Meaning | What to do |
   | --- | --- | --- |
   | the public address of the outside host | the router passes addresses on | use the rule of step 5 with the addresses of your peers |
   | an address of your router or network | the router replaces the address, so the server cannot tell peers apart | allow port 5119 only for your peers **on the router** itself; the rule of step 5 cannot help. The certificates still tell your peers apart. |

## Check it from outside

Test from a computer outside your server, on the address and port your peers use:

```shell
curl -v --max-time 5 telnet://YOUR_DNS_NAME:5119
```

On Windows, in PowerShell: `Test-NetConnection YOUR_DNS_NAME -Port 5119`.

| Result | Meaning |
| --- | --- |
| `Connection refused`, at once | The rule refuses this computer. Right for a stranger; for a peer, check its address in `elements` |
| `Connected to`, or `TcpTestSucceeded : True` | This computer reaches the TLS port. Right for a peer; for a stranger, check step 5. Stop `curl` with Ctrl+C. |
| A time-out | Something else blocks it, such as the firewall of your cloud provider, or the node does not run (`cd /opt/ome && sudo docker compose ps`) |

`Connected to` only shows that the port is reachable. Whether a peer gets in depends on its
certificate: test that with step 8, part 5, of INSTALL.md.

After a reboot, the rule is loaded before Docker, and Docker starts the node again by itself.

## Port 80: the website and the API

`deploy/compose.yaml` also publishes port 80, for the website and the API. Docker opens it past
UFW and firewalld too, so `ufw deny 80` has no effect either.

Port 80 must not be reachable from the internet: the website has no HTTPS yet, and the API has no
login of its own. Pick the line that fits your server:

| Your server | What to do |
| --- | --- |
| At a cloud provider | In the firewall of the provider, do not allow port 80 from the internet. Reach the website through an SSH tunnel (step 7 of INSTALL.md). |
| In your own building, behind a router | Do not forward port 80 on the router. The library's network reaches the website; the internet does not. |
| Reachable from the internet with no firewall in front | Publish port 80 on one address of the server only: see below. |

To publish port 80 on one address only, create a file `.env` next to `compose.yaml` with one of
these lines, then run `sudo docker compose up -d` in `/opt/ome`:

- `OME_HTTP_PORT=127.0.0.1:80`: only the server itself. Reach the website through an SSH tunnel.
- `OME_HTTP_PORT=10.0.0.5:80`: only through the internal address of the server (replace
  `10.0.0.5` by yours, from `hostname -I`).

## Outgoing traffic

Most servers may connect to the whole internet, and then there is nothing to do. Does your network
only allow outgoing traffic to a list of hosts? Then allow these, besides port 5119 to your peers:

| Host | Port | Used for |
| --- | --- | --- |
| The package servers of Debian or Ubuntu | 80, 443 | `apt-get` (step 1) |
| `download.docker.com` | 443 | Docker (step 1) |
| `registry-1.docker.io`, `auth.docker.io` | 443 | The Docker test in step 1, and Watchtower |
| `production.cloudfront.docker.com`, `production.cloudflare.docker.com` | 443 | The files of those images. Docker Hub uses one of the two. |
| `raw.githubusercontent.com` | 443 | `compose.yaml` (step 2) |
| `ghcr.io`, `pkg-containers.githubusercontent.com` | 443 | The OME images (step 6) and their files |
| `registry.k8s.io` and the mirror it sends you to (`*.pkg.dev`, or an Amazon S3 address) | 443 | The small image of `nntp-net` (step 6) |

## Other systems

1. **RHEL or Rocky Linux:** install nftables with `sudo dnf install -y nftables`. The rest of step 5
   is the same.
2. **Docker Desktop and Synology** have no nftables: allow port 5119 only for your peers on your
   router. These are not supported for a node that peers (see INSTALL.md, "Other platforms and
   tools").
