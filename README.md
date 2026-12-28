# Family AI

A Telegram assistant for families who switch between Hindi, English and Hinglish. Each paired account has its own expense ledger, reminders, notes and shopping list.

![Family AI workflow diagram showing the inbox and reminder schedules](workflow.svg)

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

## How the automation runs

The [n8n workflow](family-ai.json) has four nodes in two independent branches. Every 10 seconds n8n calls the inbox endpoint. Every 30 seconds it checks for due reminders and scheduled summaries. The [Node.js service](server.mjs) handles Telegram polling, account separation, AI requests and storage. The diagram illustrates the architecture.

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

See the [cloud setup and migration guide](RENDER.md) for Telegram webhooks, encrypted Neon storage and the n8n workflow on GitHub Actions. The diagram above describes local polling. Cloud reminders are best effort.

## Run locally on macOS

Use Docker Desktop, a dedicated Telegram bot from [BotFather](https://t.me/BotFather) with no active webhook, and a [Gemini API key](https://aistudio.google.com/apikey). Use a separate bot for each running instance.

1. Copy `.env.example` to `.env`. Set TELEGRAM_TOKEN and GEMINI_API_KEY locally. Keep the file private.
2. Run `docker compose up -d`. The default local ports are 5689 and 8787. Stop any conflicting instance first.
3. Open [n8n](http://127.0.0.1:5689), create the local owner account, import `family-ai.json` and publish the workflow.
4. Run `bash pair.command` and tap Start in Telegram. Each invitation expires after 30 minutes and works once. Keep it private.
5. Send /help and try the example above. Use /morning off or /weekly off to disable automatic summaries.

## Tests and limitations

With Node.js 24, run `node test.mjs`, `node telegram-test.mjs` and `node feature-test.mjs`. Tests use temporary in-memory databases and simulated providers.

Schedules use IST. For local use, the host must stay awake and connected. Missed reminders can arrive late. The active Telegram setup uses polling. The legacy Twilio adapter is included as a module dependency and is inactive.

Telegram processes messages. Gemini receives AI requests and relevant conversation context. Weather queries use Open-Meteo and headlines come from BBC India. Local administrators can access the SQLite volume. Review AI drafts before confirming. Provider charges may apply.
