#!/bin/bash
# Run on the original Mac after Render is healthy, before enabling GitHub scheduling.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
dir=${1:?Pass absolute path to your private backup directory}
export PUBLIC_URL=${2:?Pass the HTTPS Render service origin}
admin(){ node --env-file="$dir/render.env" manage.mjs "$@"; }
admin check
docker stop gharai-n8n-1 >/dev/null
echo "Waiting for in-flight local jobs to finish..."
sleep 5
docker stop -t 120 gharai-assistant-1 >/dev/null
backup=$(bash backup.sh "$dir" | tail -1)
echo "Final backup: $backup"
admin sync "$backup"
admin activate
echo "Send /list and /report in Telegram, then enable scheduled deliveries."
