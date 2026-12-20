# Deploy to Cloudflare Workers Free

This version is Cloudflare-native: the browser app is served as a Worker Static Asset, and each room is coordinated by one SQLite-backed Durable Object. It does not need a VPS, Python runtime, external database, KV namespace, R2 bucket, or paid Workers plan.

## 1. Prerequisites

- A Cloudflare account on the Workers Free plan.
- Node.js 20.19+ (or a current supported Node LTS) and npm.
- Wrangler CLI access to your Cloudflare account.

From this directory:

```bash
npm install
npx wrangler login
```

## 2. Local development

```bash
npm run dev
```

Wrangler runs the Worker, static frontend, and local Durable Object emulator. Open the local URL printed by Wrangler.

## 3. Deploy

```bash
npm run deploy
```

The first deployment provisions the SQLite-backed Durable Object class from the migration in `wrangler.toml`. Wrangler prints the public `workers.dev` URL. Open it and host a room.

The configuration deliberately uses `new_sqlite_classes`; SQLite-backed Durable Objects are the Durable Object backend supported on the Workers Free plan. Do not change this to a legacy key-value-backed Durable Object namespace.

## 4. Optional agent API protection

AI agent endpoints are open by default to preserve the simple local prototype's API contract. For a public deployment, set a secret before deploying:

```bash
npx wrangler secret put AGENT_API_KEY
```

Use a long random secret. The model server must send it in the `X-Agent-Key` header on these endpoints:

- `GET /api/v1/rooms/{code}/agents/ready`
- `GET /api/v1/rooms/{code}/players/{player_id}/observe`
- `POST /api/v1/rooms/{code}/players/{player_id}/action`

The host's `X-Player-Id` header remains required for host-only actions. Player IDs are bearer-like room credentials: do not publish them or log them.

## 5. Model-server connectivity

Cloudflare hosts the game only. Ollama/Qwen3 remains on your own machine or GPU VM. The model server should call the public Worker API over HTTPS. Do not expose Ollama's port `11434` to the public internet; only the model-controller process needs outbound access to the game API.

The agent protocol remains poll → observe → act. Poll at a conservative interval (about 1–2 seconds while a match is active), not continuously at sub-second intervals. Each ready agent receives a separate observation and the controller should retain one independent context per `player_id`.

## Free-plan notes

Cloudflare's current published Workers Free limits include 100,000 Worker requests/day and 10 ms CPU per Worker HTTP request. SQLite-backed Durable Objects are available on Free; the current published Durable Object Free allowances include 100,000 requests/day and 13,000 GB-seconds/day, with a 5 GB SQLite storage allowance per account. WebSocket traffic also consumes Durable Object request/message allowance. The game uses WebSocket hibernation-compatible handlers and sends state only on game events rather than polling from every browser tab.

These are quotas, not a promise of unlimited traffic. A public game with many rooms, high-frequency agent polling, or many WebSocket messages can exhaust the free allowances. Check the live Cloudflare dashboard and pricing pages before opening the game to a large audience.

## Room lifecycle and persistence

Room state is persisted inside its Durable Object. It survives Worker isolate restarts and normal idle periods. This package does not currently implement automatic room expiry or a global match-history database. Room data remains stored until you delete the Durable Object data/namespace or implement cleanup.

## Troubleshooting

- **Deployment says migration/class missing:** run `npm run deploy` from the project root and keep the `new_sqlite_classes = ["RoomDurableObject"]` migration intact.
- **Room creation returns 500:** confirm the `ROOMS` binding and migration are present in the deployed Worker version.
- **Agent receives 401:** check `AGENT_API_KEY` and send the exact value in `X-Agent-Key`.
- **Browser connects but doesn't update:** ensure `/ws/*` remains in `assets.run_worker_first`; browser WebSockets must use the same host as the app.
