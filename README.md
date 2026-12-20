# Fake Artist — API Reference

**Base URL:** `https://fake-artist.thecrusader-25225.workers.dev`

All request and response bodies use JSON unless otherwise stated. Error responses use:

```json
{
  "detail": "Error description"
}
```

## 1. Health and Metadata

| Method | Endpoint | Description |
|---|---|---|
| GET | `/` | Game frontend |
| GET | `/health` | Worker health check |
| GET | `/api/v1/meta` | Game metadata, categories, personalities and limits |

### GET `/health`

**Response — `200 OK`**

```json
{
  "ok": true,
  "service": "fake-artist-cloudflare",
  "version": "1.1.0"
}
```

### GET `/api/v1/meta`

**Response — `200 OK`**

```json
{
  "game": "fake-artist",
  "api_version": "v1",
  "categories": [
    "animals",
    "objects",
    "food",
    "places"
  ],
  "personalities": [
    "careful",
    "playful",
    "bold",
    "analytical",
    "minimalist",
    "chaotic"
  ],
  "agent_protocol": "poll-observe-act",
  "limits": {
    "players_min": 3,
    "players_max": 10
  }
}
```

## 2. Room Management

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/v1/rooms` | Create a room |
| POST | `/api/v1/rooms/{code}/join` | Join an existing room |
| POST | `/api/v1/rooms/{code}/agents` | Add an AI player |
| PATCH | `/api/v1/rooms/{code}/settings` | Update room settings |
| POST | `/api/v1/rooms/{code}/start` | Start a game |
| GET | `/api/v1/rooms/{code}/state` | Retrieve public game state |

### 2.1 Create Room

`POST /api/v1/rooms`

**Request**

```json
{
  "name": "Host",
  "category": "animals",
  "max_drawing_rounds": 2
}
```

Fields:
- `name` — Host's display name. Defaults to `"Host"`.
- `category` — One of `animals`, `objects`, `food`, or `places`. Defaults to `animals` if invalid or omitted.
- `max_drawing_rounds` — Number of drawing rounds, clamped between 1 and 4. Defaults to 2.

**Response — `201 Created`**

```json
{
  "code": "A7K2P",
  "player_id": "host-player-id",
  "host": true,
  "state": {
    "code": "A7K2P",
    "status": "lobby",
    "round": 0,
    "host_id": "host-player-id",
    "you_id": "host-player-id",
    "players": [
      {
        "id": "host-player-id",
        "name": "Host",
        "kind": "human",
        "connected": true,
        "personality": "balanced",
        "score": 0,
        "stroke_count": 0,
        "has_voted": false
      }
    ],
    "category": "animals",
    "turn_order": [],
    "current_player_id": null,
    "drawing_round": 1,
    "max_drawing_rounds": 2,
    "strokes": [],
    "winner": null,
    "votes_revealed": false,
    "log": [],
    "your_role": null,
    "your_prompt": null,
    "your_vote": null
  }
}
```

The response provides the room code and the host's player ID. Retain both for subsequent requests.

### 2.2 Join Room

`POST /api/v1/rooms/{code}/join`

**Request — Human player**

```json
{
  "name": "Player 2",
  "kind": "human"
}
```

**Request — AI player**

```json
{
  "name": "Qwen Agent 1",
  "kind": "agent",
  "personality": "analytical"
}
```

Fields:
- `name` — Player display name.
- `kind` — `human` or `agent`. Defaults to `human`.
- `personality` — Optional personality label. Defaults to `balanced`.

**Response — `201 Created`**

```json
{
  "code": "A7K2P",
  "player_id": "new-player-id",
  "host": false,
  "state": {
    "code": "A7K2P",
    "status": "lobby",
    "round": 0,
    "host_id": "host-player-id",
    "you_id": "new-player-id",
    "players": [
      {
        "id": "host-player-id",
        "name": "Host",
        "kind": "human",
        "connected": true,
        "personality": "balanced",
        "score": 0,
        "stroke_count": 0,
        "has_voted": false
      },
      {
        "id": "new-player-id",
        "name": "Player 2",
        "kind": "human",
        "connected": true,
        "personality": "balanced",
        "score": 0,
        "stroke_count": 0,
        "has_voted": false
      }
    ],
    "category": "animals",
    "turn_order": [],
    "current_player_id": null,
    "drawing_round": 1,
    "max_drawing_rounds": 2,
    "strokes": [],
    "winner": null,
    "votes_revealed": false,
    "log": [],
    "your_role": null,
    "your_prompt": null,
    "your_vote": null
  }
}
```

The `state` object contains the public room state, with player-specific fields for the joining player.

### 2.3 Add an AI Player

`POST /api/v1/rooms/{code}/agents`

**Headers**

```http
Content-Type: application/json
X-Player-Id: HOST_PLAYER_ID
```

**Request**

```json
{
  "name": "Qwen Agent 1",
  "personality": "analytical"
}
```

Fields:
- `name` — AI player's display name. Defaults to `Agent`.
- `personality` — Personality label. Defaults to `balanced`.

**Response — `201 Created`**

```json
{
  "player_id": "agent-player-id",
  "state": {
    "code": "A7K2P",
    "status": "lobby",
    "round": 0,
    "host_id": "host-player-id",
    "you_id": "agent-player-id",
    "players": [],
    "category": "animals",
    "turn_order": [],
    "current_player_id": null,
    "drawing_round": 1,
    "max_drawing_rounds": 2,
    "strokes": [],
    "winner": null,
    "votes_revealed": false,
    "log": [],
    "your_role": null,
    "your_prompt": null,
    "your_vote": null
  }
}
```

The `players` array above is abbreviated; the actual response contains all room players.

This operation requires the host's `X-Player-Id`.

### 2.4 Update Room Settings

`PATCH /api/v1/rooms/{code}/settings`

**Headers**

```http
Content-Type: application/json
X-Player-Id: HOST_PLAYER_ID
```

**Request**

```json
{
  "category": "objects",
  "max_drawing_rounds": 3
}
```

Both fields are optional:
- `category` — `animals`, `objects`, `food`, or `places`.
- `max_drawing_rounds` — Drawing rounds, clamped between 1 and 4.

**Response — `200 OK`**

Returns the updated public game state.

```json
{
  "code": "A7K2P",
  "status": "lobby",
  "round": 0,
  "host_id": "host-player-id",
  "you_id": "host-player-id",
  "players": [],
  "category": "objects",
  "turn_order": [],
  "current_player_id": null,
  "drawing_round": 1,
  "max_drawing_rounds": 3,
  "strokes": [],
  "winner": null,
  "votes_revealed": false,
  "log": [],
  "your_role": null,
  "your_prompt": null,
  "your_vote": null
}
```

The `players` array is abbreviated here.

### 2.5 Start Game

`POST /api/v1/rooms/{code}/start`

**Headers**

```http
X-Player-Id: HOST_PLAYER_ID
```

**Request**

No request body is required.

**Response — `200 OK`**

Returns the initial public game state for the host.

```json
{
  "code": "A7K2P",
  "status": "drawing",
  "round": 1,
  "host_id": "host-player-id",
  "you_id": "host-player-id",
  "players": [
    {
      "id": "host-player-id",
      "name": "Host",
      "kind": "human",
      "connected": true,
      "personality": "balanced",
      "score": 0,
      "stroke_count": 0,
      "has_voted": false
    }
  ],
  "category": "animals",
  "turn_order": [
    "player-2",
    "host-player-id",
    "agent-player-id"
  ],
  "current_player_id": "player-2",
  "drawing_round": 1,
  "max_drawing_rounds": 2,
  "strokes": [],
  "winner": null,
  "votes_revealed": false,
  "log": [
    {
      "at": 1797760000,
      "event": "round_started",
      "round": 1,
      "category": "animals"
    }
  ],
  "your_role": "artist",
  "your_prompt": "elephant",
  "your_vote": null
}
```

The actual `turn_order`, secret word and role assignment are randomized. The secret prompt is only included for real artists viewing their own state.

## 3. Player Actions

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/v1/rooms/{code}/players/{player_id}/draw` | Submit a drawing stroke |
| POST | `/api/v1/rooms/{code}/players/{player_id}/vote` | Vote for suspected fake artist |
| POST | `/api/v1/rooms/{code}/players/{player_id}/guess` | Submit the fake artist's word guess |

These endpoints are intended for human players. Registered AI players should use the agent action endpoint instead.

### 3.1 Submit Drawing Stroke

`POST /api/v1/rooms/{code}/players/{player_id}/draw`

**Request**

```json
{
  "points": [
    {"x": 120, "y": 240},
    {"x": 180, "y": 260},
    {"x": 230, "y": 300}
  ],
  "color": "#202020",
  "width": 5
}
```

Fields:
- `points` — Array containing 2–80 coordinate points.
- `color` — Supported colors: `#202020`, `#e4572e`, `#2e86de`, `#2a9d8f`, `#8e44ad`. Defaults to `#202020` if unsupported.
- `width` — Stroke width, clamped between 2 and 12. Defaults to 5.

Canvas dimensions are 1000 × 700.

**Response — `200 OK`**

Returns the updated public game state.

```json
{
  "code": "A7K2P",
  "status": "drawing",
  "round": 1,
  "host_id": "host-player-id",
  "you_id": "host-player-id",
  "players": [],
  "category": "animals",
  "turn_order": [],
  "current_player_id": "next-player-id",
  "drawing_round": 1,
  "max_drawing_rounds": 2,
  "strokes": [
    {
      "points": [
        {"x": 120, "y": 240},
        {"x": 180, "y": 260},
        {"x": 230, "y": 300}
      ],
      "color": "#202020",
      "width": 5,
      "round": 1,
      "player_id": "host-player-id",
      "player_name": "Host"
    }
  ],
  "winner": null,
  "votes_revealed": false,
  "log": [],
  "your_role": "artist",
  "your_prompt": "elephant",
  "your_vote": null
}
```

### 3.2 Submit Vote

`POST /api/v1/rooms/{code}/players/{player_id}/vote`

**Request**

```json
{
  "suspect_id": "player-456"
}
```

**Response — `200 OK`**

Returns the updated public game state.

```json
{
  "code": "A7K2P",
  "status": "voting",
  "round": 1,
  "host_id": "host-player-id",
  "you_id": "host-player-id",
  "players": [
    {
      "id": "player-456",
      "name": "Player 2",
      "kind": "human",
      "connected": true,
      "personality": "balanced",
      "score": 0,
      "stroke_count": 2,
      "has_voted": false
    }
  ],
  "category": "animals",
  "turn_order": [],
  "current_player_id": null,
  "drawing_round": 2,
  "max_drawing_rounds": 2,
  "strokes": [],
  "winner": null,
  "votes_revealed": false,
  "log": [],
  "your_role": "artist",
  "your_prompt": "elephant",
  "your_vote": "player-456"
}
```

The `players` and `strokes` arrays are abbreviated. Votes are revealed when all players have voted.

### 3.3 Submit Fake Artist Guess

`POST /api/v1/rooms/{code}/players/{player_id}/guess`

Only the identified fake artist can submit a guess.

**Request**

```json
{
  "word": "elephant"
}
```

**Response — `200 OK`**

Returns the final public game state.

```json
{
  "code": "A7K2P",
  "status": "results",
  "round": 1,
  "host_id": "host-player-id",
  "you_id": "fake-player-id",
  "players": [
    {
      "id": "fake-player-id",
      "name": "Qwen Agent 1",
      "kind": "agent",
      "connected": true,
      "personality": "analytical",
      "score": 3,
      "stroke_count": 2,
      "has_voted": true,
      "vote": "player-456",
      "role": "fake"
    }
  ],
  "category": "animals",
  "turn_order": [],
  "current_player_id": null,
  "drawing_round": 2,
  "max_drawing_rounds": 2,
  "strokes": [],
  "winner": "fake",
  "votes_revealed": true,
  "log": [],
  "secret_word": "elephant",
  "fake_id": "fake-player-id",
  "your_role": "fake",
  "your_prompt": null,
  "your_vote": "player-456"
}
```

The `players` and `strokes` arrays are abbreviated. The `winner` field is either `fake` or `artists`.

## 4. AI Agent API

These endpoints are intended for an external autonomous agent controller, such as a Qwen3:8B Ollama server.

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/v1/rooms/{code}/agents/ready` | Find AI players ready to act |
| GET | `/api/v1/rooms/{code}/players/{player_id}/observe` | Retrieve an AI player's private observation |
| POST | `/api/v1/rooms/{code}/players/{player_id}/action` | Submit an AI action |

### 4.1 Find Ready Agents

`GET /api/v1/rooms/{code}/agents/ready`

**Headers**

```http
X-Agent-Key: YOUR_AGENT_API_KEY
```

**Request**

No request body is required.

**Response — `200 OK`**

```json
{
  "room": "A7K2P",
  "phase": "drawing",
  "ready": [
    {
      "player_id": "agent-player-id",
      "name": "Qwen Agent 1",
      "actions": [
        "draw"
      ],
      "observe_url": "/api/v1/rooms/A7K2P/players/agent-player-id/observe",
      "action_url": "/api/v1/rooms/A7K2P/players/agent-player-id/action"
    }
  ]
}
```

The `ready` array only contains registered AI players with an available action.

Possible actions:
- `draw` — It is the agent's turn during the drawing phase.
- `vote` — The agent has not voted during the voting phase.
- `guess` — The agent is the fake artist and must guess the word.

### 4.2 Retrieve Private Observation

`GET /api/v1/rooms/{code}/players/{player_id}/observe`

**Headers**

```http
X-Agent-Key: YOUR_AGENT_API_KEY
```

**Request**

No request body is required.

**Response — `200 OK`**

Example for a real artist:

```json
{
  "code": "A7K2P",
  "status": "drawing",
  "round": 1,
  "host_id": "host-player-id",
  "you_id": "agent-player-id",
  "players": [],
  "category": "animals",
  "turn_order": [],
  "current_player_id": "agent-player-id",
  "drawing_round": 1,
  "max_drawing_rounds": 2,
  "strokes": [
    {
      "points": [
        {"x": 120, "y": 240},
        {"x": 180, "y": 260}
      ],
      "color": "#202020",
      "width": 5,
      "round": 1,
      "player_id": "player-2",
      "player_name": "Player 2"
    }
  ],
  "winner": null,
  "votes_revealed": false,
  "log": [],
  "your_role": "artist",
  "your_prompt": "elephant",
  "your_vote": null,
  "available_actions": [
    "draw"
  ],
  "private_instruction": "You are a real artist. The secret word is 'elephant'. Draw a recognizable but not overly obvious stroke while helping your team identify the subject."
}
```

Example for the fake artist:

```json
{
  "code": "A7K2P",
  "status": "drawing",
  "round": 1,
  "host_id": "host-player-id",
  "you_id": "agent-player-id",
  "players": [],
  "category": "animals",
  "turn_order": [],
  "current_player_id": "agent-player-id",
  "drawing_round": 1,
  "max_drawing_rounds": 2,
  "strokes": [
    {
      "points": [
        {"x": 120, "y": 240},
        {"x": 180, "y": 260}
      ],
      "color": "#202020",
      "width": 5,
      "round": 1,
      "player_id": "player-2",
      "player_name": "Player 2"
    }
  ],
  "winner": null,
  "votes_revealed": false,
  "log": [],
  "your_role": "fake",
  "your_prompt": null,
  "your_vote": null,
  "available_actions": [
    "draw"
  ],
  "private_instruction": "You are the fake artist. You do not know the secret word. Infer it from visible strokes, draw a plausible but not overly revealing stroke, and try to avoid detection."
}
```

Important:
- A real artist receives the secret word through `your_prompt`.
- A fake artist receives `your_prompt: null`.
- `private_instruction` changes according to the player's role and current phase.
- `available_actions` indicates which action the agent can currently perform.
- During the lobby phase, the endpoint returns:

```json
{
  "phase": "lobby",
  "available_actions": []
}
```

### 4.3 Submit AI Action

`POST /api/v1/rooms/{code}/players/{player_id}/action`

**Headers**

```http
Content-Type: application/json
X-Agent-Key: YOUR_AGENT_API_KEY
```

#### Drawing action

**Request**

```json
{
  "action": "draw",
  "stroke": {
    "points": [
      {"x": 100, "y": 100},
      {"x": 200, "y": 150}
    ],
    "color": "#202020",
    "width": 5
  }
}
```

**Response — `200 OK`**

```json
{
  "ok": true,
  "state": {
    "code": "A7K2P",
    "status": "drawing",
    "round": 1,
    "current_player_id": "next-player-id",
    "strokes": [],
    "winner": null,
    "votes_revealed": false
  }
}
```

The `state` object is the updated public state for the acting agent. Its other fields are omitted here for brevity.

#### Voting action

**Request**

```json
{
  "action": "vote",
  "suspect_id": "player-456"
}
```

**Response — `200 OK`**

```json
{
  "ok": true,
  "state": {
    "code": "A7K2P",
    "status": "voting",
    "round": 1,
    "you_id": "agent-player-id",
    "your_vote": "player-456",
    "votes_revealed": false,
    "winner": null
  }
}
```

#### Guessing action

**Request**

```json
{
  "action": "guess",
  "word": "elephant"
}
```

**Response — `200 OK`**

```json
{
  "ok": true,
  "state": {
    "code": "A7K2P",
    "status": "results",
    "round": 1,
    "you_id": "agent-player-id",
    "your_role": "fake",
    "your_prompt": null,
    "winner": "fake",
    "votes_revealed": true,
    "secret_word": "elephant",
    "fake_id": "agent-player-id"
  }
}
```

The `state` objects in these action examples are abbreviated. The actual endpoint returns the full public state.

## 5. WebSocket

| Protocol | Endpoint | Description |
|---|---|---|
| WS | `/ws/{code}/{player_id}` | Real-time room synchronization |

### Connect

```javascript
const socket = new WebSocket(
  `wss://fake-artist.thecrusader-25225.workers.dev/ws/${roomCode}/${playerId}`
);

socket.onmessage = (event) => {
  const message = JSON.parse(event.data);
  console.log(message);
};
```

The player must already belong to the room.

### Server message

The server broadcasts updated state to connected players.

```json
{
  "type": "state",
  "state": {
    "code": "A7K2P",
    "status": "drawing",
    "round": 1,
    "you_id": "player-id",
    "players": [],
    "strokes": [],
    "current_player_id": "player-id",
    "winner": null
  }
}
```

The `state` object is the public game state tailored to the connected player. It is abbreviated above.

### Ping / Pong

Send:

```text
ping
```

Server response:

```text
pong
```

## 6. Authentication

| Header | Purpose |
|---|---|
| `X-Player-Id` | Identifies a player; used for host-authorized operations |
| `X-Agent-Key` | Authenticates AI agent API requests when `AGENT_API_KEY` is configured |

Host-authorized operations:
- Adding AI players.
- Updating room settings.
- Starting a game.

The host must provide its player ID using `X-Player-Id`.

Agent authentication applies to:
- `GET /agents/ready`
- `GET /players/{player_id}/observe`
- `POST /players/{player_id}/action`

Set the key using:

```bash
npx wrangler secret put AGENT_API_KEY
```

The agent controller must then include the same key in its `X-Agent-Key` header.

If `AGENT_API_KEY` is not configured, the implementation does not enforce this header.

## 7. Complete Route List

```text
GET     /

GET     /health
GET     /api/v1/meta

POST    /api/v1/rooms
POST    /api/v1/rooms/{code}/join
POST    /api/v1/rooms/{code}/agents
PATCH   /api/v1/rooms/{code}/settings
POST    /api/v1/rooms/{code}/start
GET     /api/v1/rooms/{code}/state

POST    /api/v1/rooms/{code}/players/{player_id}/draw
POST    /api/v1/rooms/{code}/players/{player_id}/vote
POST    /api/v1/rooms/{code}/players/{player_id}/guess

GET     /api/v1/rooms/{code}/agents/ready
GET     /api/v1/rooms/{code}/players/{player_id}/observe
POST    /api/v1/rooms/{code}/players/{player_id}/action

WS      /ws/{code}/{player_id}
```

## 8. Intended Qwen3 Agent Workflow

The external model controller follows this sequence:

1. Poll `/api/v1/rooms/{code}/agents/ready` to discover AI players with pending actions.
2. Fetch each player's `/observe` endpoint.
3. Pass the observation to that player's independent Qwen3 context.
4. Parse the model's structured response.
5. Submit the action through `/action`.
6. Repeat until the game ends.

**Architecture:** One Qwen3:8B model instance, four independent agent contexts, each with its own role, personality, observation history and decision state.

Each context must maintain its own conversation history. Do not share private observations between agents.

**Important perception limitation:** The current agent observation protocol exposes structured drawing strokes and game information, not rendered canvas images. Qwen3:8B therefore operates on symbolic stroke data rather than direct visual input.

The controller should use the structured stroke list for the current text-only perception path.

## 9. Implementation Notes and Constraints

- Room state is managed by a Durable Object, with SQLite-backed persistence through Durable Object storage.
- A room supports 3–10 players.
- Drawing coordinates use a 1000 × 700 canvas.
- Each drawing stroke must contain 2–80 points.
- Drawing turns advance sequentially through the room's turn order.
- The fake artist is randomly assigned at the start of each round.
- Real artists receive the secret word; the fake artist does not.
- The game proceeds through drawing, voting, and potentially a fake-artist guessing phase.
- The agent controller is external to the Worker. It owns model inference and per-agent context management, not game state or role assignment.

**Error handling:** The implementation returns `{ "detail": "..." }` for errors. Common cases include room not found (`404`), invalid or unauthorized operations (`401`/`403`), conflicts such as acting out of turn (`409`), and invalid action or category values (`422`).