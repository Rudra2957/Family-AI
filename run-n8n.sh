#!/bin/bash
set -eu
[[ "$PUBLIC_URL" =~ ^https://[a-z0-9-]+\.onrender\.com$ ]] || exit 1
[[ "$N8N_SECRET" =~ ^[a-f0-9]{64}$ ]] || exit 1
docker run --rm --entrypoint sh -e N8N_BLOCK_ENV_ACCESS_IN_NODE=false -e N8N_DIAGNOSTICS_ENABLED=false \
 -e PUBLIC_URL -e N8N_SECRET -v "$PWD/render-n8n.json:/tmp/jobs.json:ro" \
 docker.n8n.io/n8nio/n8n:3.7.6 -c 'n8n import:workflow --input=/tmp/jobs.json && n8n execute --id=FamilyCloudJobs1' >/dev/null 2>&1
