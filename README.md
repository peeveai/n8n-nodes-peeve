# n8n-nodes-peeve

An [n8n](https://n8n.io) community node for [Peeve](https://peeve.ai). It reads your Peeve conversations, appointments, leads and analytics so you can send them to a CRM, a sheet, Slack or a report.

The node only reads. It never changes anything in Peeve.

## Install

In n8n, go to **Settings > Community Nodes > Install** and enter `@peeve/n8n-nodes-peeve`.

## Credential

The node uses a Peeve **personal token** (`pv_ut_...`).

1. In Peeve, open **Settings > Personal tokens** and create a token.
2. In n8n, create a **Peeve API** credential and paste the token.

The token acts with your own workspace role, read live on every call. The workspace secret key (`sk_...`) and the publishable key (`pk_...`) do not work here. See [Credentials](https://docs.peeve.ai/authentication/credentials).

## Operations

| Resource | Operation | Peeve endpoint |
|---|---|---|
| Conversation | Get (with transcript) | `GET /v1/sessions/{id}` |
| Conversation | Get Many | `GET /v1/sessions` |
| Appointment | Get | `GET /v1/meetings/{id}` |
| Appointment | Get Many | `GET /v1/meetings` |
| Lead | Get | `GET /v1/leads/{id}` |
| Lead | Get Many | `GET /v1/leads` |
| Analytics | Get Overview | `GET /v1/overview` |
| Analytics | Get Report (value, resolution time, intents, routes, paths, channels, conversion, NPS, CSAT, usage) | `GET /v1/analytics` |
| Analytics | Get Churn (Scale plan) | `GET /v1/analytics/churn` |
| Analytics | Get Page Stats | `GET /v1/analytics/routes` |
| Analytics | Get Credit Usage | `GET /v1/usage` |
| Analytics | Get Satisfaction Responses | `GET /v1/satisfaction` |

Get Many operations page through Peeve's cursors for you. Turn on **Return All**, or set a **Limit**. Filters cover the ones Peeve offers: channel, status, resolution, dates, contact, conversation and more.

The node is usable as an AI agent tool.

## Example: post yesterday's unsolved conversations to Slack

A daily digest of the conversations your Peeve agent could not solve, so someone on the team can follow up.

1. **Schedule Trigger**: every day at 09:00.
2. **Peeve**:
   - Resource: **Conversation**
   - Operation: **Get Many**
   - Return All: on
   - Filters > Resolution: **Unsolved**
   - Filters > Created After: `{{ $now.minus({ days: 1 }).toISO() }}`
3. **Slack** (Send Message), one message per conversation:
   ```
   Unsolved {{ $json.channel }} conversation: {{ $json.subject || $json.intent }}
   Reason: {{ $json.resolution_reason }}
   Page: {{ $json.page_url }}
   Conversation ID: {{ $json.id }}
   ```

Each item the Peeve node returns is one conversation, for example:

```json
{
  "id": "ses_8f2k1m4q",
  "object": "session",
  "channel": "agent",
  "session_kind": "support",
  "voice_used": false,
  "contact_id": "con_3n7p2x",
  "subject": "Cannot connect Stripe",
  "intent": "connect_stripe",
  "intent_class": "do",
  "completed": true,
  "resolution": "unsolved",
  "resolution_reason": "The Stripe OAuth screen returned an error the agent could not fix",
  "resolution_confidence": 0.86,
  "page_url": "https://app.example.com/settings/billing",
  "country": "US",
  "started_at": "2026-12-14T15:02:11Z",
  "ended_at": "2026-12-14T15:06:40Z",
  "duration_ms": 269000
}
```

To read the full transcript of one of them, add another Peeve node with **Conversation > Get**, set **Conversation ID** to `{{ $json.id }}`, and leave **Include Transcript** on.

## Limits and errors

All `/v1` calls share one rate limit per token. On a `429` the node waits for the `Retry-After` time and tries again, up to 3 times. If Peeve asks for a wait longer than 60 seconds, the node stops and says so instead of holding the workflow open. A `5xx` is retried 3 times with a short backoff.

Each error says what went wrong and includes Peeve's request ID. Send that ID to support@peeve.ai if a problem keeps happening.

## Development

```bash
npm install
npm run build
npm run lint
npm test
npm run dev   # starts n8n with this node loaded
```

## Releasing

Publishing to npm happens only through GitHub Actions, when a GitHub Release is published:

1. On `main`, bump the version with `npm version 0.2.0 --no-git-tag-version`, add an entry to `CHANGELOG.md`, and commit both.
2. Publish a GitHub Release with a new tag named after that version, for example `0.2.0`, targeting `main`.
3. The Publish workflow checks that `package.json` in the tagged commit has the tag's version, then lints, tests, builds and publishes the package to npm with provenance, through npm trusted publishing. If the versions differ it stops without publishing.

See the comments at the top of `.github/workflows/publish.yml` for the npm auth setup.

## License

MIT
