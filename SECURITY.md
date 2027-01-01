# Security Policy

## Supported versions

This project releases with [calendar versioning](https://calver.org), `yyyy.mm.dd`. Only the
latest release (`stable`, see [INSTALL.md](INSTALL.md#update-the-node)) is supported. There is
no formal backport policy today: a fix lands on `main` and ships in the next release, not as a
patch to an older one. OME nodes are long-running infrastructure (see
[Governance.md](Governance.md)), so node operators should plan to update promptly when a
security fix ships.

## Reporting a vulnerability

Please report security issues privately to <support@iskme.org> rather than opening a public
issue. Include what you found, how to reproduce it, and its impact if you can. (Maintainers:
consider a dedicated `security@` alias instead of reusing the Code of Conduct contact.)

If a maintainer enables GitHub's private vulnerability reporting for this repository
(**Settings → Code security**), reporting through the **Security** tab would also work.

Do not open a public issue for a suspected vulnerability.

## Response time

This is a best-effort community project. There is no committed SLA for acknowledgment or a
fix, but we will respond as soon as we're able.

## Scope

This covers the `Open-Metadata-Exchange` node, server, and frontend code in this repository.
Vulnerabilities in a third-party dependency are in scope too, if they aren't already tracked:
Dependabot and `npm audit --audit-level=high` (in CI) already cover known CVEs in frontend
dependencies, so check there first.
