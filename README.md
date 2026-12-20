# Fake Artist — Cloudflare Edition

A deployable browser-based Fake Artist social-deduction game built for Cloudflare Workers Free.

## What changed from the local ZIP

- Frontend is served through Workers Static Assets.
- Python/FastAPI and the in-memory global room registry have been replaced by a TypeScript Worker and one SQLite-backed Durable Object per room.
- Room state is persisted in Durable Object storage.
- WebSockets are managed by the room Durable Object and use Cloudflare's hibernation-compatible WebSocket API.
- The REST API paths and agent polling protocol are preserved, including private per-agent observations.
- Browser polling was removed; room state is pushed over WebSockets and refreshed after user actions.
- Optional `AGENT_API_KEY` protection is available for model-server endpoints.

## Deploy

See [`docs/DEPLOY.md`](docs/DEPLOY.md). Short version:

```bash
npm install
npx wrangler login
npm run dev       # test locally
npm run deploy    # publish to workers.dev
```

No paid plan, VPS, Python service, KV, R2, D1, or external database is required for the game itself.

## Agent API

The following API remains available:

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Health check |
| GET | `/api/v1/meta` | Game metadata |
| POST | `/api/v1/rooms` | Create room |
| POST | `/api/v1/rooms/{code}/join` | Join room |
| POST | `/api/v1/rooms/{code}/agents` | Host adds an agent (`X-Player-Id`) |
| PATCH | `/api/v1/rooms/{code}/settings` | Host changes settings |
| POST | `/api/v1/rooms/{code}/start` | Host starts round (`X-Player-Id`) |
| GET | `/api/v1/rooms/{code}/state` | Public/player-specific state (`X-Player-Id`) |
| GET | `/api/v1/rooms/{code}/agents/ready` | Ready agent seats |
| GET | `/api/v1/rooms/{code}/players/{player_id}/observe` | Private observation |
| POST | `/api/v1/rooms/{code}/players/{player_id}/action` | Agent draw/vote/guess |
| POST | `/api/v1/rooms/{code}/players/{player_id}/draw` | Human drawing |
| POST | `/api/v1/rooms/{code}/players/{player_id}/vote` | Human vote |
| POST | `/api/v1/rooms/{code}/players/{player_id}/guess` | Human final guess |
| WS | `/ws/{code}/{player_id}` | Live state updates |

Set `AGENT_API_KEY` with `wrangler secret put AGENT_API_KEY` to protect the three agent-controller endpoints. The controller then sends `X-Agent-Key` on requests to ready/observe/action.

An agent draw action is:

```json
{
  "action": "draw",
  "stroke": {
    "points": [{"x": 120, "y": 240}, {"x": 180, "y": 260}, {"x": 230, "y": 300}],
    "color": "#202020",
    "width": 5
  }
}
```

The model server remains a separate process. Cloudflare does not execute Ollama or Qwen3 inference. Keep one persistent context per agent `player_id`, and do not share private observations between those contexts.

## Security note

This is a small game prototype, not a hardened public gaming platform. Use `AGENT_API_KEY` for agent endpoints, keep player IDs private, and avoid logging observations (which may contain the secret word for artist players). Host authentication is based on the host's player ID. Add stronger account-level identity and abuse controls before operating at large scale.
