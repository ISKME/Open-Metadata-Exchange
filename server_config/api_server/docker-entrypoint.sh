#!/bin/sh

set -e

# Render .env from the runtime config so credentials never end up in the image.
OME_CONFIG="${OME_CONFIG:-/run/secrets/ome_config}"
if [ ! -f "${OME_CONFIG}" ]; then
	echo "Config not found at ${OME_CONFIG}; mount config.json there." >&2
	exit 1
fi
# render_config.py needs Jinja2, installed in the image's venv (uv venv in /, see Dockerfile-api).
/.venv/bin/python /usr/local/lib/ome/render_config.py "${OME_CONFIG}" /app/.env.j2

exec "$@"
