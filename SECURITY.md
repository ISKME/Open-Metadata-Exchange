# Security Policy

## Supported Versions

This project does not yet have a multi-version support matrix. Releases use
[calendar versioning](https://calver.org) (`yyyy.mm.dd`, see
[CONTRIBUTING.md](CONTRIBUTING.md#make-a-release)), and only the latest commit on `main` is
supported with security fixes. If you are running an older tagged release, update to the
latest release or to `main` before reporting an issue, if you can.

## Reporting a Vulnerability

Please do not open a public GitHub issue for a security vulnerability.

The preferred way to report a vulnerability is through GitHub's private vulnerability
reporting: go to the **Security** tab of this repository and click **Report a vulnerability**.
This opens a private advisory that only the maintainers can see, and lets us work with you on
a fix before any public disclosure.

At the time of writing, private vulnerability reporting still needs to be turned on for this
repository by a maintainer with admin access. If the **Report a vulnerability** button isn't
available to you, or you'd rather not use GitHub for this, email
[support@iskme.org](mailto:support@iskme.org) instead, with as much detail as you can:
affected component (FastAPI server, NNTP/INN peering, frontend, etc.), steps to reproduce, and
the potential impact.

We will try to acknowledge a report within a few business days. This is the response-time
goal we are adopting with this policy, not a record of past performance — the project is
young, and we intend to keep to it as the network grows.

### Please don't

OME is a federated network: running nodes exchange metadata records with real peers over
NNTP. Because of that, in addition to the usual "no public disclosure before a fix," please:

* Don't test a vulnerability, exploit, or fuzzing against a node you do not own or operate,
  including other contributors' or institutions' deployed OME nodes, without their explicit
  permission first.
* Don't use peering or channel creation against production nodes to demonstrate an issue;
  use your own node(s) or a local/test deployment (see [INSTALL.md](INSTALL.md) and
  [CONTRIBUTING.md](CONTRIBUTING.md)) instead.
* Don't post details of an unpatched vulnerability anywhere public (issues, pull requests,
  social media, mailing lists) until a fix has been released and reporters have had a
  reasonable amount of time to update.

Thank you for helping keep OME and its community of nodes safe.
