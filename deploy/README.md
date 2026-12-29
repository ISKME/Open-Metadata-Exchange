# Deploy an OME node

This folder holds what you need to run an OME node from the published images. Nothing here
builds an image or needs the source code.

| File | Status | What |
|---|---|---|
| [`compose.yaml`](compose.yaml) | **Supported** | One node with Docker Compose on a Linux server, peering over TLS. Follow [INSTALL.md](../INSTALL.md). |
| [`kubernetes/`](kubernetes/README.md) | **Experimental** | The NNTP server of one node on Kubernetes, with TLS between peers: an install guide and Kustomize layers. Tested on a bare-metal cluster ([report](../tests/kubernetes/field-k8s.md)). |

The other Docker Compose files in this repository are not for a node that peers:

| File | For |
|---|---|
| [`docker-compose.yml`](../docker-compose.yml) | Development: builds the images from the source and mounts the code |
| [`tests/peering/compose.yaml`](../tests/peering/compose.yaml) | The peering tests: two nodes on one machine, without TLS |
| [`tests/peering/tls/compose.yaml`](../tests/peering/tls/compose.yaml) | The TLS peering test: three nodes on one machine, as `compose.yaml` runs them |
| [`tests/kubernetes/compose-c.yaml`](../tests/kubernetes/compose-c.yaml) | The Kubernetes test: the third node, outside the cluster |
