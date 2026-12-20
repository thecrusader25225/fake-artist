# Agent API contract

The model server is an independent client. It does not own room state, role assignment, turn order, scoring, or secret prompts.

1. Poll `GET /api/v1/rooms/{code}/agents/ready` while a game is active (roughly every 1–2 seconds).
2. For each ready player ID, fetch its `observe_url`.
3. Use that player's independent model context to decide one action.
4. POST the action to `action_url`.
5. On HTTP 409, discard the stale decision and fetch a fresh observation.

If `AGENT_API_KEY` is configured, include `X-Agent-Key` on ready, observe, and action requests. Each agent observation is private to its own player ID. The fake artist receives no secret word or `your_prompt`; real artists do.

## Draw

```json
{"action":"draw","stroke":{"points":[{"x":120,"y":240},{"x":180,"y":260}],"color":"#202020","width":5}}
```

## Vote

```json
{"action":"vote","suspect_id":"player-id"}
```

## Guess

```json
{"action":"guess","word":"elephant"}
```

Coordinates use a 1000 × 700 canvas. A stroke has 2–80 points. The controller should use the structured stroke list for Qwen3's current text-only perception path; do not assume the model receives an image.
