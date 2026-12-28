# Family AI on Render Free

Use this path to move an existing Telegram household. It does not require an always-on Mac, a Render disk or an n8n Cloud subscription. The Mac is needed once for a final database sync. Do not run two pollers for one Telegram token.

## 1. Protect existing records

The scripts assume the original Compose project is named gharai. Confirm the volume and container names before running. Use Node 24 and Docker Desktop. Keep the private directory outside any repository or synced folder.

    npm ci --omit=dev --ignore-scripts
    export PRIVATE="$HOME/family-ai-private"
    mkdir -p "$PRIVATE"
    chmod 700 "$PRIVATE"
    bash backup.sh "$PRIVATE"

If you already have a private render.env and verified Neon copy, use that directory for PRIVATE and skip key generation. Otherwise use a dedicated Neon Free project with a direct connection URL. Generate keys once with the command below and add the remaining values from .env.render.example using a local editor.

    node manage.mjs keys "$PRIVATE/render.env"
    node --env-file="$PRIVATE/render.env" manage.mjs sync "$PRIVATE/your-backup.sqlite"

Never post, commit or screenshot credentials. Keep an independent secure copy of STATE_KEY. Losing it makes the encrypted database unreadable. Rotate previously shared Telegram and Gemini credentials before production. Keep the same bot identity. Update the local bot and both deployment settings together.

## 2. Create one Web Service

Connect the GitHub repository, branch main. Select Singapore, Free, Node, root blank and automatic deployments off. Use npm ci --omit=dev --ignore-scripts for build, npm start for start and /healthz for health. Alternatively deploy render.yaml as a Blueprint. No additional service is needed. Render supplies PORT. The server listens on 0.0.0.0. Do not deploy the Docker Compose stack.

Load the eight entries in the private render.env into Render environment settings. Do not add PUBLIC_URL there.

| Variable | Value |
| --- | --- |
| NODE_VERSION | 24 |
| MODEL | gemini-3.5-flash-lite, or a compatible JSON and multimodal model available under your free quota |
| TELEGRAM_TOKEN | BotFather token for the original bot |
| GEMINI_API_KEY | Key for an unbilled Gemini project |
| DATABASE_URL | Dedicated Neon direct connection URI, TLS required |
| STATE_KEY | Generated 64 hexadecimal characters, same key used for migration |
| WEBHOOK_SECRET | Independent generated Telegram verification secret |
| N8N_SECRET | Independent generated bearer secret for jobs |

The root and /healthz only check the process. The authenticated /ready endpoint checks database decryption, bot identity and webhook secret. No automatic registration occurs during builds or restarts.

## 3. Move the original bot once

Pause chat use briefly. Check for imminent reminders. Replace the example URL with the exact Render HTTPS origin, without a trailing slash.

    bash cutover.sh "$PRIVATE" https://your-service.onrender.com

This verifies readiness before stopping the original local automation containers, takes a fresh read-only backup, updates only an inactive snapshot, then calls Telegram setWebhook for /telegram and verifies the URL. It never drops pending Telegram updates. It does not remove the original Docker volumes. Use /list and /report in the existing paired chat, then confirm a test reminder. For new members only, run node --env-file="$PRIVATE/render.env" manage.mjs invite and share the single-use link privately.

If cutover stops before registration, fix the error and retry. If registration is uncertain, check the webhook and cloud state first. To pause cloud writes and remove the webhook run node --env-file="$PRIVATE/render.env" manage.mjs pause. Export a fresh copy with node --env-file="$PRIVATE/render.env" manage.mjs export "$PRIVATE/recovery.sqlite" using a new filename. Do not resume a stale local database after cloud writes. Restore the verified export to a separate volume first and check records. Never delete the original volume.

## 4. Enable cloud n8n delivery

On the public GitHub repository open Settings → Secrets and variables → Actions. Create a repository secret N8N_SECRET matching Render. FAMILY_AI_URL is optional for the original deployment. It defaults to https://family-ai-4aek.onrender.com. For your own deployment change the trusted hostname in run-n8n.sh and the workflow fallback before use. Only these two settings belong in Actions. Keep workflow changes restricted to trusted maintainers.

Enable Actions, then select Family AI n8n delivery → Run workflow on main. A standard public Linux runner imports render-n8n.json and executes it inside a temporary n8n container. The HTTP node posts to /jobs with bearer authentication. No database, Telegram or Gemini keys are needed on GitHub. The original family-ai.json remains for local Docker polling only. Delivery runs on main in public repositories only. Missing credentials fail explicitly. Changes to the workflow or its runner also trigger a verification run.

## Operational limits

Render may sleep after 15 minutes. Cold starts and Telegram retries can delay responses. New messages are committed before acknowledgment and also trigger pending jobs. GitHub schedules run at minutes 13 and 43 UTC each hour, can be delayed or skipped, and may be disabled after 60 days without public repository activity. Reminders can arrive over 30 minutes late. Do not rely on this for critical alarms. Delivery is at least once in normal retries, with possible duplicates if a process fails after sending and before writing state. Check failed runs manually.

Neon stores one encrypted, compressed SQLite snapshot in a PostgreSQL row. Each operation takes a row lock, uses a private temporary file and commits changed state back to Postgres. Designed for a small household. Long provider requests can delay other work. Keep independent periodic exports. All existing IST schedules remain in IST.

Free allowances can change. Use the free Neon plan, a public repository with standard runners, a Gemini project without billing, and Render Free without paid add-ons. Monitor usage and avoid paid overages. Do not use Render Free Postgres for long-term storage.

References: [Render limits](https://render.com/docs/free), [Telegram webhook](https://core.telegram.org/bots/api#setwebhook), [Neon plans](https://neon.com/pricing), [GitHub scheduling](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule).
