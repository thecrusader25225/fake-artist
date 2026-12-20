export interface Env {
  ROOMS: DurableObjectNamespace;
  ASSETS: Fetcher;
  APP_VERSION?: string;
  AGENT_API_KEY?: string;
}

type Player = {
  id: string; name: string; kind: "human" | "agent"; connected: boolean;
  personality: string; score: number; role: "fake" | "artist" | null;
  strokes: Stroke[]; vote: string | null; guessed_word: string | null; last_seen: number;
};
type Point = { x: number; y: number };
type Stroke = { points: Point[]; color: string; width: number; round: number };
type Room = {
  code: string; host_id: string; players: Record<string, Player>;
  status: "lobby" | "drawing" | "voting" | "fake_guess" | "results";
  round_no: number; category: string; secret_word: string | null; fake_id: string | null;
  turn_order: string[]; turn_index: number; drawing_round: number;
  strokes_per_turn: number; max_drawing_rounds: number; votes_revealed: boolean;
  winner: "fake" | "artists" | null; log: Record<string, unknown>[]; created_at: number;
};

const PROMPTS: Record<string, string[]> = {
  animals: ["elephant", "giraffe", "octopus", "penguin", "butterfly", "turtle", "kangaroo", "dolphin"],
  objects: ["umbrella", "bicycle", "teapot", "backpack", "crown", "lighthouse", "guitar", "rocket"],
  food: ["pineapple", "hamburger", "ice cream", "sushi", "watermelon", "pretzel", "cupcake", "taco"],
  places: ["castle", "beach", "airport", "mountain", "library", "circus", "volcano", "space station"]
};
const PERSONALITIES = ["careful", "playful", "bold", "analytical", "minimalist", "chaotic"];
const COLORS = new Set(["#202020", "#e4572e", "#2e86de", "#2a9d8f", "#8e44ad"]);
const json = (data: unknown, status = 200) => Response.json(data, { status });
const err = (detail: string, status: number) => json({ detail }, status);
const id = () => crypto.randomUUID().replaceAll("-", "").slice(0, 18);
function roomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(5));
  return [...bytes].map(x => alphabet[x % alphabet.length]).join("");
}
function player(name: string, kind: "human" | "agent", personality = "balanced"): Player {
  return { id: id(), name: name.trim(), kind, connected: true, personality, score: 0, role: null, strokes: [], vote: null, guessed_word: null, last_seen: Date.now() / 1000 };
}
function currentPlayer(r: Room): string | null {
  return r.status === "drawing" && r.turn_index < r.turn_order.length ? r.turn_order[r.turn_index] : null;
}
function addLog(r: Room, event: string, data: Record<string, unknown> = {}) {
  r.log.push({ at: Date.now() / 1000, event, ...data }); r.log = r.log.slice(-250);
}
function publicState(r: Room, viewerId?: string | null) {
  const viewer = viewerId ? r.players[viewerId] : undefined;
  const players = Object.values(r.players).map(p => {
    const item: Record<string, unknown> = { id: p.id, name: p.name, kind: p.kind, connected: p.connected, personality: p.personality, score: p.score, stroke_count: p.strokes.length, has_voted: p.vote !== null };
    if (r.status === "results" || r.votes_revealed) item.vote = p.vote;
    if (r.status === "results") item.role = p.role;
    return item;
  });
  const strokes = Object.values(r.players).flatMap(p => p.strokes.map(s => ({ ...s, player_id: p.id, player_name: p.name })));
  const state: Record<string, unknown> = {
    code: r.code, status: r.status, round: r.round_no, host_id: r.host_id, you_id: viewerId ?? null,
    players, category: r.category, turn_order: r.turn_order, current_player_id: currentPlayer(r),
    drawing_round: r.drawing_round, max_drawing_rounds: r.max_drawing_rounds, strokes,
    winner: r.winner, votes_revealed: r.votes_revealed, log: r.log.slice(-40)
  };
  if (r.status === "results") { state.secret_word = r.secret_word; state.fake_id = r.fake_id; }
  if (viewer) {
    state.your_role = r.status === "lobby" ? null : viewer.role;
    state.your_prompt = viewer.role === "artist" && !["lobby", "results"].includes(r.status) ? r.secret_word : null;
    state.your_vote = viewer.vote;
  }
  return state;
}
function availableActions(r: Room, pid: string): string[] {
  const p = r.players[pid]; if (!p) return [];
  if (r.status === "drawing" && currentPlayer(r) === pid) return ["draw"];
  if (r.status === "voting" && !p.vote) return ["vote"];
  if (r.status === "fake_guess" && pid === r.fake_id) return ["guess"];
  return [];
}
function observation(r: Room, pid: string) {
  const p = r.players[pid];
  const state = publicState(r, pid) as Record<string, unknown>;
  state.your_role = p.role;
  state.your_prompt = p.role === "artist" ? r.secret_word : null;
  state.available_actions = availableActions(r, pid);
  state.private_instruction = r.status === "drawing"
    ? (p.role === "fake"
      ? "You are the fake artist. You do not know the secret word. Infer it from visible strokes, draw a plausible but not overly revealing stroke, and try to avoid detection."
      : `You are a real artist. The secret word is '${r.secret_word}'. Draw a recognizable but not overly obvious stroke while helping your team identify the subject.`)
    : "";
  return state;
}
function startRound(r: Room) {
  if (!["lobby", "results"].includes(r.status)) throw new Error("A round is already in progress");
  const players = Object.values(r.players); if (players.length < 3) throw new Error("At least 3 players are required");
  r.round_no++; r.category = PROMPTS[r.category] ? r.category : "animals";
  r.secret_word = PROMPTS[r.category][Math.floor(Math.random() * PROMPTS[r.category].length)];
  r.fake_id = players[Math.floor(Math.random() * players.length)].id;
  for (const p of players) { p.role = p.id === r.fake_id ? "fake" : "artist"; p.strokes = []; p.vote = null; p.guessed_word = null; }
  r.turn_order = players.map(p => p.id).sort(() => Math.random() - 0.5);
  r.turn_index = 0; r.drawing_round = 1; r.votes_revealed = false; r.winner = null; r.status = "drawing";
  addLog(r, "round_started", { round: r.round_no, category: r.category });
}
function draw(r: Room, pid: string, input: any) {
  if (r.status !== "drawing") throw new Error("Drawing phase is not active");
  if (currentPlayer(r) !== pid) throw new Error("It is not this player's turn");
  const points = input?.points;
  if (!Array.isArray(points) || points.length < 2 || points.length > 80) throw new Error("A stroke must contain 2–80 points");
  const clean = points.map((pt: any) => {
    const x = Number(pt?.x), y = Number(pt?.y);
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 1000 || y < 0 || y > 700) throw new Error("Point outside canvas");
    return { x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 };
  });
  const color = COLORS.has(String(input.color)) ? String(input.color) : "#202020";
  const width = Math.max(2, Math.min(12, Math.trunc(Number(input.width) || 5)));
  r.players[pid].strokes.push({ points: clean, color, width, round: r.drawing_round });
  addLog(r, "stroke_added", { player_id: pid, round: r.drawing_round });
  r.turn_index++;
  if (r.turn_index >= r.turn_order.length) {
    if (r.drawing_round < r.max_drawing_rounds) { r.drawing_round++; r.turn_index = 0; }
    else { r.status = "voting"; r.votes_revealed = false; addLog(r, "voting_started"); }
  }
}
function vote(r: Room, pid: string, suspect: string) {
  if (r.status !== "voting") throw new Error("Voting phase is not active");
  if (pid === suspect) throw new Error("You cannot vote for yourself");
  if (!r.players[suspect]) throw new Error("Unknown player");
  if (r.players[pid].vote) throw new Error("You have already voted");
  r.players[pid].vote = suspect; addLog(r, "vote_cast", { player_id: pid });
  if (Object.values(r.players).every(p => p.vote !== null)) resolveVotes(r);
}
function resolveVotes(r: Room) {
  r.votes_revealed = true;
  const counts: Record<string, number> = {};
  for (const p of Object.values(r.players)) if (p.vote) counts[p.vote] = (counts[p.vote] || 0) + 1;
  const max = Math.max(0, ...Object.values(counts));
  const leaders = Object.keys(counts).filter(pid => counts[pid] === max);
  const identified = leaders.length === 1 && leaders[0] === r.fake_id;
  if (identified) { r.status = "fake_guess"; addLog(r, "fake_identified"); }
  else {
    r.status = "results"; r.winner = "fake"; if (r.fake_id) r.players[r.fake_id].score += 2;
    for (const p of Object.values(r.players)) if (p.role !== "fake" && p.vote === r.fake_id) p.score++;
    addLog(r, "fake_escaped");
  }
}
function guess(r: Room, pid: string, word: string) {
  if (r.status !== "fake_guess" || pid !== r.fake_id) throw new Error("Only the identified fake artist can guess now");
  const correct = word.trim().toLocaleLowerCase() === (r.secret_word || "").toLocaleLowerCase();
  if (correct) { r.players[pid].score += 3; r.winner = "fake"; }
  else { r.winner = "artists"; for (const p of Object.values(r.players)) if (p.role === "artist") p.score++; }
  r.status = "results"; addLog(r, "fake_guess", { correct });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/health") return json({ ok: true, service: "fake-artist-cloudflare", version: env.APP_VERSION || "1.1.0" });
    if (url.pathname === "/api/v1/meta") return json({ game: "fake-artist", api_version: "v1", categories: Object.keys(PROMPTS), personalities: PERSONALITIES, agent_protocol: "poll-observe-act", limits: { players_min: 3, players_max: 10 } });
    if (url.pathname === "/api/v1/rooms" && request.method === "POST") {
      const code = roomCode();
      const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
      const headers = new Headers(request.headers);
      headers.set("X-Resolved-Room-Code", code);
      const body = await request.arrayBuffer();
      return stub.fetch("https://room.internal/__create", { method: "POST", headers, body });
    }
    const roomMatch = url.pathname.match(/^\/api\/v1\/rooms\/([A-Za-z0-9]{5})(?:\/|$)/);
    const wsMatch = url.pathname.match(/^\/ws\/([A-Za-z0-9]{5})\//);
    const code = (roomMatch?.[1] || wsMatch?.[1])?.toUpperCase();
    if (code) {
      const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
      return stub.fetch(request);
    }
    if (url.pathname.startsWith("/api/")) return err("Not found", 404);
    return env.ASSETS.fetch(request);
  }
};

export class RoomDurableObject {
  private room: Room | null = null;
  private loaded: Promise<void>;
  constructor(private ctx: DurableObjectState, private env: Env) {
    this.loaded = this.ctx.blockConcurrencyWhile(async () => {
      this.room = await this.ctx.storage.get<Room>("room") ?? null;
    });
  }
  private async save() { if (this.room) await this.ctx.storage.put("room", this.room); }
  private async broadcast() {
    if (!this.room) return;
    for (const socket of this.ctx.getWebSockets()) {
      try {
        const attachment = socket.deserializeAttachment() as { player_id?: string } | null;
        socket.send(JSON.stringify({ type: "state", state: publicState(this.room, attachment?.player_id) }));
      } catch { try { socket.close(1011, "Broadcast failed"); } catch {} }
    }
  }
  private requireRoom(): Room { if (!this.room) throw new HttpError("Room not found", 404); return this.room; }
  private requirePlayer(r: Room, pid: string): Player { const p = r.players[pid]; if (!p) throw new HttpError("Player not found in room", 404); return p; }
  private host(r: Room, request: Request) { if (request.headers.get("X-Player-Id") !== r.host_id) throw new HttpError("Only the host can perform this action", 403); }
  private agentAuth(request: Request) {
    if (this.env.AGENT_API_KEY && request.headers.get("X-Agent-Key") !== this.env.AGENT_API_KEY) throw new HttpError("Invalid agent API key", 401);
  }
  async fetch(request: Request): Promise<Response> {
    await this.loaded;
    const url = new URL(request.url);
    if (url.pathname === "/__create" && request.method === "POST") {
      if (this.room) return err("Room already exists", 409);
      const body: any = await request.json();
      const name = String(body.name || "Host").trim().slice(0, 24) || "Host";
      const resolvedCode = request.headers.get("X-Resolved-Room-Code") || "";
      if (!resolvedCode) return err("Missing room code", 500);
      const host = player(name, "human");
      this.room = { code: resolvedCode, host_id: host.id, players: { [host.id]: host }, status: "lobby", round_no: 0,
        category: PROMPTS[body.category] ? body.category : "animals", secret_word: null, fake_id: null,
        turn_order: [], turn_index: 0, drawing_round: 1, strokes_per_turn: 1,
        max_drawing_rounds: Math.max(1, Math.min(4, Number(body.max_drawing_rounds) || 2)),
        votes_revealed: false, winner: null, log: [], created_at: Date.now() / 1000 };
      await this.save();
      return json({ code: resolvedCode, player_id: host.id, host: true, state: publicState(this.room, host.id) }, 201);
    }
    if (url.pathname.startsWith("/ws/") && request.headers.get("Upgrade") === "websocket") return this.connectSocket(request);
    try {
      const r = this.requireRoom();
      const path = url.pathname;
      const join = path.match(/^\/api\/v1\/rooms\/[^/]+\/join$/);
      if (join && request.method === "POST") {
        if (!["lobby", "results"].includes(r.status)) return err("Round already in progress", 409);
        if (Object.keys(r.players).length >= 10) return err("Room is full (10 players maximum)", 409);
        const body: any = await request.json(); if (!["human", "agent"].includes(body.kind || "human")) return err("kind must be human or agent", 422);
        const p = player(String(body.name || "Player").trim().slice(0, 24) || "Player", body.kind || "human", String(body.personality || "balanced"));
        r.players[p.id] = p; addLog(r, "player_joined", { player_id: p.id, name: p.name, kind: p.kind });
        await this.save(); await this.broadcast(); return json({ code: r.code, player_id: p.id, host: false, state: publicState(r, p.id) }, 201);
      }
      if (path.endsWith("/agents") && request.method === "POST") {
        this.host(r, request); if (!["lobby", "results"].includes(r.status)) return err("Cannot add agents during a round", 409);
        if (Object.keys(r.players).length >= 10) return err("Room is full", 409);
        const body: any = await request.json(); const p = player(String(body.name || "Agent").trim().slice(0, 24) || "Agent", "agent", String(body.personality || "balanced"));
        r.players[p.id] = p; addLog(r, "agent_added", { player_id: p.id, name: p.name, personality: p.personality });
        await this.save(); await this.broadcast(); return json({ player_id: p.id, state: publicState(r, p.id) }, 201);
      }
      if (path.endsWith("/settings") && request.method === "PATCH") {
        this.host(r, request); if (!["lobby", "results"].includes(r.status)) return err("Round in progress", 409);
        const body: any = await request.json();
        if (body.category !== undefined) { if (!PROMPTS[body.category]) return err("Unknown category", 422); r.category = body.category; }
        if (body.max_drawing_rounds !== undefined) r.max_drawing_rounds = Math.max(1, Math.min(4, Number(body.max_drawing_rounds)));
        await this.save(); await this.broadcast(); return json(publicState(r, request.headers.get("X-Player-Id")));
      }
      if (path.endsWith("/start") && request.method === "POST") {
        this.host(r, request); try { startRound(r); } catch (e) { return err((e as Error).message, 409); }
        await this.save(); await this.broadcast(); return json(publicState(r, request.headers.get("X-Player-Id")));
      }
      if (path.endsWith("/state") && request.method === "GET") {
        const pid = request.headers.get("X-Player-Id"); if (pid) this.requirePlayer(r, pid);
        return json(publicState(r, pid));
      }
      const observe = path.match(/\/players\/([^/]+)\/observe$/);
      if (observe && request.method === "GET") {
        this.agentAuth(request); const p = this.requirePlayer(r, observe[1]);
        if (p.kind !== "agent") return err("Observation endpoint is for registered agents", 403);
        if (r.status === "lobby") return json({ phase: "lobby", available_actions: [] });
        return json(observation(r, p.id));
      }
      if (path.endsWith("/agents/ready") && request.method === "GET") {
        this.agentAuth(request);
        const ready = Object.values(r.players).flatMap(p => {
          const actions = availableActions(r, p.id);
          return p.kind === "agent" && actions.length ? [{ player_id: p.id, name: p.name, actions,
            observe_url: `/api/v1/rooms/${r.code}/players/${p.id}/observe`, action_url: `/api/v1/rooms/${r.code}/players/${p.id}/action` }] : [];
        });
        return json({ room: r.code, phase: r.status, ready });
      }
      const action = path.match(/\/players\/([^/]+)\/action$/);
      if (action && request.method === "POST") {
        this.agentAuth(request); const pid = action[1]; const p = this.requirePlayer(r, pid);
        if (p.kind !== "agent") return err("Only registered agents may use this endpoint", 403);
        const body: any = await request.json();
        try {
          if (body.action === "draw") draw(r, pid, body.stroke || {});
          else if (body.action === "vote") vote(r, pid, String(body.suspect_id || ""));
          else if (body.action === "guess") guess(r, pid, String(body.word || ""));
          else return err("action must be draw, vote, or guess", 422);
        } catch (e) { return err((e as Error).message, 409); }
        await this.save(); await this.broadcast(); return json({ ok: true, state: publicState(r, pid) });
      }
      const drawMatch = path.match(/\/players\/([^/]+)\/draw$/);
      if (drawMatch && request.method === "POST") {
        const pid = drawMatch[1]; if (this.requirePlayer(r, pid).kind !== "human") return err("Use the agent action endpoint for AI players", 403);
        try { draw(r, pid, await request.json()); } catch (e) { return err((e as Error).message, 409); }
        await this.save(); await this.broadcast(); return json(publicState(r, pid));
      }
      const voteMatch = path.match(/\/players\/([^/]+)\/vote$/);
      if (voteMatch && request.method === "POST") {
        const pid = voteMatch[1]; if (this.requirePlayer(r, pid).kind !== "human") return err("Use the agent action endpoint for AI players", 403);
        const body: any = await request.json(); try { vote(r, pid, String(body.suspect_id || "")); } catch (e) { return err((e as Error).message, 409); }
        await this.save(); await this.broadcast(); return json(publicState(r, pid));
      }
      const guessMatch = path.match(/\/players\/([^/]+)\/guess$/);
      if (guessMatch && request.method === "POST") {
        const pid = guessMatch[1]; if (this.requirePlayer(r, pid).kind !== "human") return err("Use the agent action endpoint for AI players", 403);
        const body: any = await request.json(); try { guess(r, pid, String(body.word || "")); } catch (e) { return err((e as Error).message, 409); }
        await this.save(); await this.broadcast(); return json(publicState(r, pid));
      }
      return err("Not found", 404);
    } catch (e) {
      if (e instanceof HttpError) return err(e.message, e.status);
      return err("Internal server error", 500);
    }
  }
  private async connectSocket(request: Request): Promise<Response> {
    const r = this.room; if (!r) return err("Room not found", 404);
    const url = new URL(request.url); const match = url.pathname.match(/^\/ws\/[^/]+\/([^/]+)$/);
    const pid = match?.[1]; if (!pid || !r.players[pid]) return new Response(null, { status: 404 });
    const pair = new WebSocketPair(); const client = pair[0], server = pair[1];
    this.ctx.acceptWebSocket(server); server.serializeAttachment({ player_id: pid });
    r.players[pid].connected = true; r.players[pid].last_seen = Date.now() / 1000;
    await this.save();
    await this.broadcast();
    return new Response(null, { status: 101, webSocket: client });
  }
  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    if (typeof message === "string" && message === "ping") ws.send("pong");
  }
  async webSocketClose(ws: WebSocket) { await this.markDisconnected(ws); }
  async webSocketError(ws: WebSocket) { await this.markDisconnected(ws); }
  private async markDisconnected(ws: WebSocket) {
    const attachment = ws.deserializeAttachment() as { player_id?: string } | null;
    const p = attachment?.player_id && this.room?.players[attachment.player_id];
    if (p) { p.connected = false; p.last_seen = Date.now() / 1000; await this.save(); await this.broadcast(); }
  }
}
class HttpError extends Error { constructor(message: string, public status: number) { super(message); } }
