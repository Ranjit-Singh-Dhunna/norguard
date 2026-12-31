import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import type { ClanId, GameCommand, GameState } from '@norguard/shared';
import { CLAN_LIST, createGame, dispatchCommand, projectStateForPlayer } from '@norguard/engine';

interface LobbyPlayer {
  id: string;
  token: string;
  name: string;
  clanId: ClanId;
  ws: WebSocket | null;
}

interface Room {
  code: string;
  hostId: string;
  players: LobbyPlayer[];
  state: GameState | null;
  draftPhase: boolean;
  draftDeck: ClanId[];
  draftOrder: string[];
  draftPicks: Record<number, { playerId: string; name: string; clanId: ClanId }>;
  draftIdx: number;
  maxYears: 7 | 10;
  decisionTimer?: ReturnType<typeof setTimeout>;
  engagedTerritoryId: string | null;
  engagedPlayerId: string | null;
}

function cryptoShuffle<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randomBytes(4).readUInt32BE(0) % (i + 1);
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

type ClientMessage =
  | { type: 'CREATE_ROOM'; name: string; clanId?: ClanId }
  | { type: 'JOIN_ROOM'; code: string; name: string; clanId?: ClanId; token?: string }
  | { type: 'START_GAME'; maxYears?: number }
  | { type: 'PICK_CLAN'; deckIndex: number }
  | { type: 'DRAFT_DONE' }
  | { type: 'ENGAGE'; territoryId: string | null }
  | { type: 'COMMAND'; command: Omit<GameCommand, 'playerId'> };

const BUILD_TAG = '2026-12-30-rand-v3';
const HOST = process.env.HOST ?? '0.0.0.0';
const PORT = Number(process.env.PORT ?? 4000);
const rooms = new Map<string, Room>();
const socketMeta = new Map<WebSocket, { roomCode: string; playerId: string }>();

function makeCode(): string {
  return randomBytes(3).toString('hex').toUpperCase();
}

function sendJson(ws: WebSocket | null, payload: unknown) {
  if (!ws || ws.readyState !== ws.OPEN) return;
  ws.send(JSON.stringify(payload));
}

function broadcastEngage(room: Room) {
  for (const p of room.players) {
    sendJson(p.ws, {
      type: 'ENGAGE',
      playerId: room.engagedPlayerId,
      territoryId: room.engagedTerritoryId,
    });
  }
}

function scheduleDisconnectedDecision(room: Room) {
  clearTimeout(room.decisionTimer);
  const state = room.state;
  if (!state || !room.players.some(candidate => candidate.ws)) return;
  const prompt = state.pendingPrompt;
  const turnPlayerId = prompt?.playerId ?? (state.phase === 'actions' ? state.currentPlayerId : null);
  const player = room.players.find(candidate => candidate.id === turnPlayerId);
  if (!player || player.ws) return;

  const playerId = player.id;
  let command: GameCommand;
  switch (prompt?.type) {
    case undefined:
      command = { type: 'PASS', playerId };
      break;
    case 'TRADE':
    case 'SCORCH':
    case 'RAID':
    case 'HUNT':
    case 'CHOOSE_RECRUIT':
    case 'CHOOSE_MOVE':
    case 'CHOOSE_BUILD':
      command = { type: 'SKIP_ACTION', playerId };
      break;
    case 'SETUP_PLACE_TILE':
    case 'PLACE_TILE': {
      const placement = prompt.validPlacements[0];
      if (!placement) return;
      command = { type: prompt.type, placement, playerId };
      break;
    }
    case 'SETUP_PLACE_UNITS':
    case 'RESPAWN_UNITS':
    case 'CREATURE_TARGET': {
      const territoryId = prompt.validTerritoryIds[0];
      if (!territoryId) return;
      command = { type: prompt.type, territoryId, playerId };
      break;
    }
    case 'DRAFT_DEVELOPMENT': {
      const cardId = prompt.options[0];
      if (!cardId) return;
      command = { type: 'DRAFT_CARD', cardId, playerId };
      break;
    }
    case 'CHOOSE_WILD': {
      const choice = prompt.options.includes('food') ? 'food' : prompt.options[0];
      if (!choice) return;
      command = { type: 'CHOOSE_WILD', choice, playerId };
      break;
    }
    case 'COMBAT_FOOD':
      command = { type: 'COMBAT_FOOD', food: 0, playerId };
      break;
    case 'CHOOSE_DIE_FACE':
      command = { type: 'CHOOSE_DIE_FACE', choice: { axes: 1, skulls: 0 }, playerId };
      break;
    case 'CHOOSE_RETREAT': {
      const territoryId = prompt.validTerritoryIds[0];
      if (!territoryId) return;
      command = { type: 'CHOOSE_RETREAT', territoryId, playerId };
      break;
    }
    case 'BATTLE_RESULT':
      command = { type: 'DISMISS_BATTLE', playerId };
      break;
  }
  room.decisionTimer = setTimeout(() => {
    if (room.state !== state || player.ws) return;
    try {
      room.state = dispatchCommand(state, command);
      broadcastRoom(room);
    } catch (error) {
      console.error('Could not resolve a disconnected player decision', error);
    }
  }, 60_000);
  room.decisionTimer.unref();
}

function broadcastRoom(room: Room) {
  scheduleDisconnectedDecision(room);
  const lobby = {
    code: room.code,
    hostId: room.hostId,
    started: room.state !== null,
    draftPhase: room.draftPhase,
    draft: room.draftPhase
      ? {
          totalCards: room.draftDeck.length,
          picks: room.draftPicks,
          draftOrder: room.draftOrder,
          currentPlayerId: room.draftOrder[room.draftIdx] ?? null,
        }
      : null,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      clanId: p.clanId,
      connected: p.ws !== null && p.ws.readyState === p.ws.OPEN,
    })),
  };

  for (const p of room.players) {
    if (room.state) {
      sendJson(p.ws, {
        type: 'STATE',
        lobby,
        state: projectStateForPlayer(room.state, p.id),
      });
    } else {
      sendJson(p.ws, { type: 'LOBBY', lobby });
    }
  }
}

const server = createServer((req, res) => {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-methods', 'GET, OPTIONS');
  res.setHeader('access-control-allow-headers', 'content-type');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }
  const path = (req.url ?? '/').split('?')[0];
  if (path === '/' || path === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, service: 'norguard-server', build: BUILD_TAG, rooms: rooms.size }));
    return;
  }
  res.writeHead(404);
  res.end('Not Found');
});

const wss = new WebSocketServer({ server });

wss.on('connection', (ws) => {
  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString()) as ClientMessage;

      if (msg.type === 'CREATE_ROOM') {
        const code = makeCode();
        const player: LobbyPlayer = {
          id: `p1`,
          token: randomBytes(12).toString('hex'),
          name: msg.name.trim() || 'Player 1',
          clanId: 'stag', // reassigned randomly when match starts
          ws,
        };
        const room: Room = {
          code,
          hostId: player.id,
          players: [player],
          state: null,
          draftPhase: false,
          draftDeck: [],
          draftOrder: [],
          draftPicks: {},
          draftIdx: 0,
          maxYears: 7,
          engagedTerritoryId: null,
          engagedPlayerId: null,
        };
        rooms.set(code, room);
        socketMeta.set(ws, { roomCode: code, playerId: player.id });
        sendJson(ws, { type: 'JOINED', code, playerId: player.id, token: player.token });
        broadcastRoom(room);
        return;
      }

      if (msg.type === 'JOIN_ROOM') {
        const code = msg.code.trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          sendJson(ws, { type: 'ERROR', message: `Room ${code} not found.` });
          return;
        }

        // Reconnect support via session token
        if (msg.token) {
          const existing = room.players.find((p) => p.token === msg.token);
          if (existing) {
            const previousSocket = existing.ws;
            existing.ws = ws;
            if (previousSocket && previousSocket !== ws) {
              socketMeta.delete(previousSocket);
              previousSocket.close(1000, 'Reconnected from another socket');
            }
            socketMeta.set(ws, { roomCode: code, playerId: existing.id });
            if (room.state) {
              const sp = room.state.players.find((p) => p.id === existing.id);
              if (sp) sp.connected = true;
            }
            sendJson(ws, { type: 'JOINED', code, playerId: existing.id, token: existing.token });
            broadcastRoom(room);
            return;
          }
        }

        if (room.state) {
          sendJson(ws, { type: 'ERROR', message: 'Game already started.' });
          return;
        }
        if (room.players.length >= 5) {
          sendJson(ws, { type: 'ERROR', message: 'Room is full (max 5 players).' });
          return;
        }
        const player: LobbyPlayer = {
          id: `p${room.players.length + 1}`,
          token: randomBytes(12).toString('hex'),
          name: msg.name.trim() || `Player ${room.players.length + 1}`,
          clanId: 'wolf', // reassigned randomly when match starts
          ws,
        };
        room.players.push(player);
        socketMeta.set(ws, { roomCode: code, playerId: player.id });
        sendJson(ws, { type: 'JOINED', code, playerId: player.id, token: player.token });
        broadcastRoom(room);
        return;
      }

      const meta = socketMeta.get(ws);
      if (!meta) {
        sendJson(ws, { type: 'ERROR', message: 'Join a room first.' });
        return;
      }
      const room = rooms.get(meta.roomCode);
      if (!room) return;

      if (msg.type === 'START_GAME') {
        if (meta.playerId !== room.hostId) {
          sendJson(ws, { type: 'ERROR', message: 'Only the host can start the game.' });
          return;
        }
        if (room.players.length < 2) {
          sendJson(ws, { type: 'ERROR', message: 'Need at least 2 players to start.' });
          return;
        }
        // Enter live synchronized Mystery Clan Draft:
        // Randomize BOTH the 7 face-down clan cards AND the player picking order!
        room.maxYears = msg.maxYears === 10 ? 10 : 7;
        room.draftPhase = true;
        room.draftDeck = cryptoShuffle(CLAN_LIST.map((c) => c.id));
        room.draftOrder = cryptoShuffle(room.players.map((p) => p.id));
        room.draftPicks = {};
        room.draftIdx = 0;
        room.engagedTerritoryId = null;
        room.engagedPlayerId = null;
        broadcastRoom(room);
        return;
      }

      if (msg.type === 'PICK_CLAN' && room.draftPhase) {
        const curPlayerId = room.draftOrder[room.draftIdx];
        const curPlayer = room.players.find((p) => p.id === curPlayerId);
        if (!curPlayer || meta.playerId !== curPlayer.id) {
          sendJson(ws, { type: 'ERROR', message: 'Wait for your turn to pick a Clan card.' });
          return;
        }
        const di = msg.deckIndex;
        if (di < 0 || di >= room.draftDeck.length || room.draftPicks[di]) {
          sendJson(ws, { type: 'ERROR', message: 'That Clan card was already taken.' });
          return;
        }
        if (Object.values(room.draftPicks).some((p) => p.playerId === curPlayer.id)) {
          sendJson(ws, { type: 'ERROR', message: 'You already picked a Clan card.' });
          return;
        }
        const clanId = room.draftDeck[di]!;
        curPlayer.clanId = clanId;
        room.draftPicks[di] = { playerId: curPlayer.id, name: curPlayer.name, clanId };
        broadcastRoom(room);
        return;
      }

      if (msg.type === 'DRAFT_DONE' && room.draftPhase) {
        const curPlayerId = room.draftOrder[room.draftIdx];
        const curPlayer = room.players.find((p) => p.id === curPlayerId);
        if (!curPlayer || meta.playerId !== curPlayer.id) return;
        if (!Object.values(room.draftPicks).some((p) => p.playerId === curPlayer.id)) return;
        if (room.draftIdx + 1 >= room.draftOrder.length) {
          room.draftPhase = false;
          // Keep the exact randomized turn order chosen at START_GAME:
          // whoever picked their Clan 1st also places the 1st tile and goes 1st in Year 1!
          const orderedPlayers = room.draftOrder
            .map((id) => room.players.find((p) => p.id === id))
            .filter((p): p is LobbyPlayer => Boolean(p))
            .map((p) => ({ id: p.id, name: p.name, clanId: p.clanId }));
          room.state = createGame(orderedPlayers, Date.now() % 1000000, {
            interactiveSetup: true,
            maxYears: room.maxYears,
          });
          broadcastRoom(room);
        } else {
          room.draftIdx += 1;
          broadcastRoom(room);
        }
        return;
      }

      if (msg.type === 'ENGAGE' && room.state) {
        const activeId = room.state.pendingPrompt?.playerId ?? room.state.currentPlayerId;
        // ONLY the player currently taking a turn may broadcast an engagement highlight!
        if (meta.playerId !== activeId) return;
        room.engagedPlayerId = meta.playerId;
        room.engagedTerritoryId = msg.territoryId;
        broadcastEngage(room);
        return;
      }

      if (msg.type === 'COMMAND' && room.state) {
        const fullCmd = { ...msg.command, playerId: meta.playerId } as GameCommand;
        room.state = dispatchCommand(room.state, fullCmd);
        room.engagedTerritoryId = null;
        room.engagedPlayerId = null;
        broadcastRoom(room);
        broadcastEngage(room);
        return;
      }
    } catch (err) {
      sendJson(ws, {
        type: 'ERROR',
        message: err instanceof Error ? err.message : 'Unexpected server error.',
      });
    }
  });

  ws.on('close', () => {
    const meta = socketMeta.get(ws);
    if (!meta) return;
    socketMeta.delete(ws);
    const room = rooms.get(meta.roomCode);
    if (!room) return;
    const pl = room.players.find((p) => p.id === meta.playerId);
    if (!pl || pl.ws !== ws) return;
    pl.ws = null;
    if (room.state) {
      const sp = room.state.players.find((p) => p.id === meta.playerId);
      if (sp) sp.connected = false;
    }
    broadcastRoom(room);
  });
});

server.listen(PORT, HOST, () => {
  console.log(`Norguard live multiplayer server listening on ws://${HOST}:${PORT}`);
});

function shutdown() {
  wss.clients.forEach((client) => client.close(1001, 'Server shutting down'));
  wss.close(() => {
    server.close(() => process.exit(0));
  });
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
