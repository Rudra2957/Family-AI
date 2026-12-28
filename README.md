# Family AI

A Telegram assistant for families who switch between Hindi, English and Hinglish. Each paired account has its own expense ledger, reminders, notes and shopping list.

[Cloud deployment](RENDER.md) · [n8n workflow](render-n8n.json) · [Delivery runs](https://github.com/Rudra2957/Family-AI/actions/workflows/delivery.yml)

![Telegram webhooks and GitHub Actions reach Node.js on Render, with Gemini and encrypted Neon storage](workflow.svg)

## From a message to a ledger entry

Illustrative Telegram conversation

> **You** · Aaj doodh pe ₹60 aur sabzi pe ₹140 kharch hue.
>
> **Family AI** · ₹60.00 Milk<br>
> ₹140.00 Vegetables<br>
> Reply YES to save or CANCEL to discard.
>
> **You** · YES
>
> **Family AI** · Saved privately.<br>
> ₹60.00 Milk<br>
> ₹140.00 Vegetables

Gemini extracts draft entries from text, voice notes and receipt images. Node.js validates the amounts and stores confirmed expenses as integer paise in SQLite. The monthly report uses a database sum. On an empty ledger, the example above gives a total of ₹200.

## How the cloud version works

**Messages.** Telegram sends updates to `POST /telegram` on [Render](render.yaml). The [web service](cloud.mjs) checks Telegram’s secret header and persists incoming updates before acknowledging them. The bot handles paired private chats and ignores duplicate update IDs.

**Scheduled delivery.** [GitHub Actions](.github/workflows/delivery.yml) starts [n8n in Docker](run-n8n.sh) at minutes 13 and 43 of each hour. The [cloud workflow](render-n8n.json) calls the authenticated `POST /jobs` endpoint. Render checks for pending replies, reminders, daily briefings and Sunday expense summaries. Incoming chats also trigger a check. No personal computer needs to stay online.

**Storage.** [The storage module](storage.mjs) keeps a compressed, AES-256-GCM encrypted SQLite snapshot in Neon Postgres. A row lock serializes updates. Each operation uses a temporary working copy on Render. This approach preserves the original SQLite schema and suits a small household. Keep a separate backup and a secure copy of the encryption key.

## Pair a second Telegram account

Run this once per person from an authorized admin machine with Node.js 24, dependencies installed and the private environment file outside the repository.

```sh
node --env-file="$PRIVATE/render.env" manage.mjs invite
```

Open the link in the intended Telegram account and tap **Start**. The invitation works once and expires after 30 minutes. Anyone with the unused link can redeem it. Account separation follows the Telegram account ID, so two devices signed in to one account share the same records. Different accounts have separate records.

## Try it in Telegram

| Try in Telegram | Result |
| --- | --- |
| Roz subah 7 baje walk yaad dilana | Draft a daily reminder. Check the time and reply YES. |
| /list or /stop 12 | View reminders or stop reminder 12 |
| /buy rice or /shopping | Add or view shopping items |
| /note Call the plumber or /todo Book tickets | Save a personal note or task |
| /week or /report | Review the last seven days or the current month |
| /morning 08:00 Chandigarh | Opt in to weather, BBC India headlines and tasks |
| /weekly 18:00 | Schedule a Sunday expense summary |
| /forget | Clear the last four general chat exchanges |

## Deploy on Render Free

See the [cloud setup and migration guide](RENDER.md) for Telegram webhooks, encrypted Neon storage and the n8n workflow on GitHub Actions. Free services can sleep or delay scheduled runs. Use a separate alarm for time-critical tasks.

## Run locally on macOS

The [local diagram](local-workflow.svg) shows the [polling workflow](family-ai.json). Use Docker Desktop, a dedicated Telegram bot from [BotFather](https://t.me/BotFather) with no active webhook, and a [Gemini API key](https://aistudio.google.com/apikey). Use a separate bot for each running instance.

1. Copy `.env.example` to `.env`. Set TELEGRAM_TOKEN and GEMINI_API_KEY locally. Keep the file private.
2. Run `docker compose up -d`. The default local ports are 5689 and 8787. Stop any conflicting instance first.
3. Open [n8n](http://127.0.0.1:5689), create the local owner account, import `family-ai.json` and publish the workflow.
4. Run `bash pair.command` and tap Start in Telegram. Each invitation expires after 30 minutes and works once. Keep it private.
5. Send /help and try the example above. Use /morning off or /weekly off to disable automatic summaries.

## Tests and limitations

With Node.js 24, run `npm test` and `node delivery-test.mjs`. The delivery test simulates all three types of scheduled messages and checks that repeated runs do not resend them. Tests use temporary in-memory databases and simulated providers.

Schedules use IST. For local use, the host must stay awake and connected. Missed reminders can arrive late. Only the local setup uses polling. The legacy Twilio adapter is included as a module dependency and is inactive.

Telegram processes messages. Gemini receives AI requests and relevant conversation context. Weather queries use Open-Meteo and headlines come from BBC India. Local administrators can access the SQLite volume. Review AI drafts before confirming. Provider charges may apply.
