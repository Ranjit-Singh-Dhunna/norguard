import { Suspense, lazy, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  type ClanId,
  type CreatureMoveEvent,
  type GameCommand,
  type PlacedTile,
  type ProjectedGameState,
  type Rotation,
  type ResourceType,
} from '@norguard/shared';
import {
  BUILDINGS,
  CARDS,
  CLANS,
  CREATURES,
  TILES,
} from '@norguard/engine';
import { BattleOverlay } from './BattleOverlay';
import { Board3DView } from './Board3DView';
import { BoardView, TileMiniPreview } from './BoardView';
import { ClanDraft } from './ClanDraft';
import { FriendsDrawer } from './FriendsDrawer';
import { GuideModal } from './GuideModal';
import { FameIcon, FoodIcon, StoneIcon, SwordsIcon, WoodIcon } from './Icons';
import { LandingBackdrop3D } from './LandingBackdrop3D';
import { NordicCard } from './NordicCard';
import { YearSummaryModal, type CreatureReplayState } from './YearSummaryModal';
import { getModelSprite } from './modelSprites';
import { AudioToggle } from './audio/AudioToggle';
import { soundManager } from './audio/soundManager';
import { useGameAudio } from './audio/useGameAudio';
import { getSocialProvider, type AuthFeedback, type SocialSnapshot } from './social';

const legacyClient = import.meta.env.VITE_LEGACY_CLIENT === 'true';
const ModelViewer3D = lazy(() => import('./ModelViewer3D'));

interface OnlineLobby {
  code: string;
  hostId: string;
  started: boolean;
  maxYears?: 7 | 10;
  draftPhase?: boolean;
  draft?: {
    totalCards: number;
    picks: Record<number, { playerId: string; name: string; clanId: ClanId }>;
    draftOrder?: string[];
    currentPlayerId: string | null;
  } | null;
  players: Array<{ id: string; name: string; clanId: ClanId; connected: boolean }>;
}

const PHASE_LABELS: Record<string, string> = {
  setup: 'Setup',
  start_of_year: 'Start',
  actions: 'Actions',
  harvest: 'Harvest',
  winter: 'Winter',
  creatures: 'Creatures',
  end_of_year: 'End',
  game_over: 'Game Over',
};

const ROTATIONS: Rotation[] = [0, 90, 180, 270];
const EMPTY_ID_SET = new Set<string>();

function readRoomToken(code: string): string | undefined {
  try {
    return window.sessionStorage.getItem(`norguard_token_${code}`) ?? undefined;
  } catch {
    return undefined;
  }
}

function readSavedLegacyRoom(): string {
  if (!legacyClient) return '';
  try { return sessionStorage.getItem('norguard_last_room') ?? ''; }
  catch { return ''; }
}

const LEGACY_RECOVERY_KEY = 'norguard_legacy_recovery';

function readLegacyRecovery(server: string): { code: string; token: string } | null {
  if (!legacyClient) return null;
  try {
    const saved = JSON.parse(window.localStorage.getItem(LEGACY_RECOVERY_KEY) ?? 'null');
    if (saved?.server === server && typeof saved.code === 'string' && typeof saved.token === 'string') return saved;
  } catch {
    // Safari can block storage or restore invalid data.
  }
  return null;
}

function forgetLegacyRoom(server: string, code: string | undefined) {
  if (!legacyClient || !code) return;
  try {
    if (readSavedLegacyRoom() === code) sessionStorage.removeItem('norguard_last_room');
  } catch { /* Storage is optional. */ }
  try {
    if (readLegacyRecovery(server)?.code === code) localStorage.removeItem(LEGACY_RECOVERY_KEY);
  } catch { /* Storage is optional. */ }
}

function normalizeWsUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (trimmed.startsWith('https://')) return `wss://${trimmed.slice('https://'.length)}`;
  if (trimmed.startsWith('http://')) return `ws://${trimmed.slice('http://'.length)}`;
  if (trimmed.startsWith('wss://') || trimmed.startsWith('ws://')) return trimmed;
  return `wss://${trimmed}`;
}

function getInitialServerUrl(): string {
  if (typeof window !== 'undefined') {
    const queryServer = new URLSearchParams(window.location.search).get('server');
    if (queryServer) return normalizeWsUrl(queryServer);
  }
  const envUrl = import.meta.env.VITE_WS_URL;
  if (typeof envUrl === 'string' && envUrl.trim()) {
    return normalizeWsUrl(envUrl);
  }
  if (typeof window !== 'undefined') {
    let saved: string | null = null;
    try { saved = window.localStorage.getItem('norguard_server_url'); } catch { /* Storage is optional. */ }
    if (saved && saved.trim()) return normalizeWsUrl(saved);
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1' || (legacyClient && window.location.protocol === 'http:')) {
      return `ws://${host}:4000`;
    }
  }
  return '';
}

type ClientCommand = GameCommand extends infer C
  ? C extends GameCommand
    ? Omit<C, 'playerId'> & { playerId?: string }
    : never
  : never;

export function App() {
  // Online WebSocket room state
  const wsRef = useRef<WebSocket | null>(null);
  const wsUrlRef = useRef<string>('');
  const [serverUrl, setServerUrl] = useState<string>(getInitialServerUrl);
  const [connStatus, setConnStatus] = useState<'idle' | 'connecting' | 'connected'>('idle');
  const [onlineName, setOnlineName] = useState('');
  const [joinCode, setJoinCode] = useState(() => {
    if (typeof window === 'undefined') return '';
    const invitedRoom = new URLSearchParams(window.location.search).get('room');
    if (invitedRoom) return invitedRoom.trim().toUpperCase();
    return readSavedLegacyRoom();
  });
  const [showFriends, setShowFriends] = useState(false);
  const [socialAuthNotice, setSocialAuthNotice] = useState<AuthFeedback | null>(null);
  const socialProvider = useMemo(() => getSocialProvider(), []);
  const [socialSnap, setSocialSnap] = useState<SocialSnapshot>({
    mode: socialProvider.mode,
    user: null,
    friends: [],
    incomingRequests: [],
    outgoingRequests: [],
    incomingInvites: [],
    outgoingInvites: [],
  });
  const pendingInviteCodeRef = useRef<string | null>(null);
  const pendingInviteRecipientRef = useRef<{ id: string; name: string } | null>(null);
  const seenSocialRef = useRef<{ userId: string | null; ids: Set<string> }>({
    userId: null,
    ids: new Set(),
  });

  const refreshSocial = async () => {
    try {
      const snap = await socialProvider.getSnapshot();
      setSocialSnap(snap);
      const feedback = socialProvider.consumeAuthFeedback();
      if (feedback) {
        setSocialAuthNotice(feedback);
        setShowFriends(true);
      }
    } catch {
      // ignore transient network errors
    }
  };

  useEffect(() => {
    void refreshSocial();
    return socialProvider.subscribe(() => {
      void refreshSocial();
    });
  }, [socialProvider]);

  // Chime when a brand-new incoming friend request or game invite arrives (skip initial load/sign-in).
  useEffect(() => {
    const userId = socialSnap.user?.id ?? null;
    if (!userId) {
      seenSocialRef.current = { userId: null, ids: new Set() };
      return;
    }
    const nextIds = new Set<string>();
    for (const req of socialSnap.incomingRequests) nextIds.add(`req:${req.friendshipId}`);
    for (const inv of socialSnap.incomingInvites) nextIds.add(`inv:${inv.id}`);

    if (seenSocialRef.current.userId !== userId) {
      seenSocialRef.current = { userId, ids: nextIds };
      return;
    }
    let hasNew = false;
    for (const id of nextIds) {
      if (!seenSocialRef.current.ids.has(id)) {
        hasNew = true;
        break;
      }
    }
    seenSocialRef.current.ids = nextIds;
    if (hasNew) {
      soundManager.play('social_receive');
    }
  }, [socialSnap]);

  const [matchYears, setMatchYears] = useState<7 | 10>(7);
  const [onlineLobby, setOnlineLobby] = useState<OnlineLobby | null>(null);
  const [onlineView, setOnlineView] = useState<ProjectedGameState | null>(null);
  const [onlinePlayerId, setOnlinePlayerId] = useState<string | null>(null);
  const [engagedTerritoryId, setEngagedTerritoryId] = useState<string | null>(null);
  const [engagedPlayerId, setEngagedPlayerId] = useState<string | null>(null);

  // UI selection states
  const [selectedTerritoryId, setSelectedTerritoryId] = useState<string | null>(null);
  const [selectedBuildRegionKey, setSelectedBuildRegionKey] = useState<string | null>(null);
  const [dismissedSummaryYear, setDismissedSummaryYear] = useState<number>(0);
  const [moveFromId, setMoveFromId] = useState<string | null>(null);
  const [moveCount, setMoveCount] = useState(1);
  const [exploreRotation, setExploreRotation] = useState<Rotation>(0);
  const [combatFood, setCombatFood] = useState(0);
  const [combatUnits, setCombatUnits] = useState(1);
  const [lowGraphics, setLowGraphics] = useState(() => {
    if (legacyClient) return false;
    try { return localStorage.getItem('norguard_graphics') === 'low'; }
    catch { return false; }
  });
  const toggleGraphics = () => {
    const next = !lowGraphics;
    setLowGraphics(next);
    try { localStorage.setItem('norguard_graphics', next ? 'low' : 'full'); }
    catch { /* The current setting still applies. */ }
  };
  const [boardMode, setBoardMode] = useState<'3d' | '2d'>(() => legacyClient || new URLSearchParams(window.location.search).get('board') === '2d' ? '2d' : '3d');
  const [showModels, setShowModels] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [draftMinimized, setDraftMinimized] = useState(false);
  const [showLog, setShowLog] = useState(true);
  const [showUpgradePicker, setShowUpgradePicker] = useState(false);
  const [stoneMode, setStoneMode] = useState<'none' | 'replace' | 'cull'>('none');
  const [deployChief, setDeployChief] = useState(true);
  const [includeChief, setIncludeChief] = useState(false);
  const [offer, setOffer] = useState<ResourceType[]>([]);
  const [activeCreatureMove, setActiveCreatureMove] = useState<CreatureMoveEvent | null>(null);
  const [summaryStepIdx, setSummaryStepIdx] = useState(0);
  const lastSummaryYearRef = useRef<number>(0);
  const logListRef = useRef<HTMLDivElement | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (!showUpgradePicker) return;
    const cancelOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowUpgradePicker(false);
    };
    window.addEventListener('keydown', cancelOnEscape);
    return () => window.removeEventListener('keydown', cancelOnEscape);
  }, [showUpgradePicker]);

  const latestLogId = onlineView?.log[onlineView.log.length - 1]?.id;
  useLayoutEffect(() => {
    if (showLog && logListRef.current) {
      logListRef.current.scrollTop = logListRef.current.scrollHeight;
    }
  }, [showLog, latestLogId]);

  const copyRoomCode = (code: string) => {
    const done = () => {
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(code).then(done).catch(() => {
        const ta = document.createElement('textarea');
        ta.value = code;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        done();
      });
    } else {
      const ta = document.createElement('textarea');
      ta.value = code;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      done();
    }
  };

  const showError = (msg: string) => {
    soundManager.play('error', { volume: 0.75 });
    setErrorMsg(msg);
    if (!legacyClient) setTimeout(() => setErrorMsg((cur) => (cur === msg ? null : cur)), 4000);
  };

  const view: ProjectedGameState | null = onlineView;
  useEffect(() => {
    if (view?.activeBattle) setCombatUnits(view.activeBattle.attackerUnits);
    else setCombatUnits(1);
  }, [view?.activeBattle?.id]);
  const audioSummaryOpen = Boolean(
    view?.lastYearSummary && view.lastYearSummary.players.length > 0 && view.phase !== 'harvest' && view.phase !== 'creatures' &&
      view.lastYearSummary.year > dismissedSummaryYear &&
      view.phase !== 'game_over',
  );
  useGameAudio(view, audioSummaryOpen, summaryStepIdx);

  // Auto-select source territory on Move if there is only 1 valid source!
  useEffect(() => {
    const pr = view?.pendingPrompt;
    if (pr?.type === 'CHOOSE_BUILD') {
      if (pr.validOptions.length === 1) {
        setSelectedBuildRegionKey(pr.validOptions[0]!.regionKey);
      } else if (!selectedBuildRegionKey || !pr.validOptions.some((o) => o.regionKey === selectedBuildRegionKey)) {
        setSelectedBuildRegionKey(null);
      }
    } else {
      setSelectedBuildRegionKey(null);
    }
    if (pr?.type === 'COMBAT_FOOD') {
      setCombatFood(0);
    }
    setIncludeChief(false);
    if (pr?.type === 'CHOOSE_MOVE') {
      const uniqueSources = [...new Set(pr.validPairs.map((p) => p.fromId))];
      if (uniqueSources.length === 1) {
        const only = uniqueSources[0]!;
        setMoveFromId(only);
        setMoveCount(1);
      } else if (!moveFromId || !uniqueSources.includes(moveFromId)) {
        setMoveFromId(null);
        setMoveCount(1);
      }
    } else {
      setMoveFromId(null);
    }
    if (pr?.type === 'PLACE_TILE' || pr?.type === 'SETUP_PLACE_TILE') {
      const availableRots = ROTATIONS.filter((r) => pr.validPlacements.some((vp) => vp.rotation === r));
      if (availableRots.length > 0 && !availableRots.includes(exploreRotation)) {
        setExploreRotation(availableRots[0]!);
      }
    }
  }, [view?.pendingPrompt]);

  const sendCommand = (cmd: ClientCommand) => {
    if (!view) return;
    const myPrompt = view.pendingPrompt?.playerId === view.youId;
    const myTurn = view.phase === 'actions' && !view.pendingPrompt && view.currentPlayerId === view.youId;
    if (!myPrompt && !myTurn) {
      showError('Wait for your turn: view only while another player acts.');
      return;
    }
    const socket = wsRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      showError('Connection lost. Reconnect to resume your turn.');
      return;
    }
    const { playerId: _ignored, ...rest } = cmd;
    // Tactile immediate tabletop audio feedback for player actions
    soundManager.unlock();
    if (cmd.type === 'PLAY_CARD') soundManager.play('card_play');
    else if (cmd.type === 'RECRUIT' || cmd.type === 'SETUP_PLACE_UNITS' || cmd.type === 'RESPAWN_UNITS') soundManager.play('recruit');
    else if (cmd.type === 'MOVE' || cmd.type === 'CHOOSE_RETREAT') soundManager.play('move');
    else if (cmd.type === 'DRAFT_CARD') soundManager.play('card_pick');
    else if (cmd.type === 'STONE_REPLACE' || cmd.type === 'STONE_CULL' || cmd.type === 'STONE_UPGRADE') soundManager.play('stone');
    else if (cmd.type === 'PASS' || cmd.type === 'COMBAT_FOOD' || cmd.type === 'SKIP_ACTION') soundManager.play('click');
    socket.send(JSON.stringify({ type: 'COMMAND', command: rest }));
  };

  const sendCommandRef = useRef(sendCommand);
  sendCommandRef.current = sendCommand;
  const emptyHandTurnKey = view?.phase === 'actions' && !view.pendingPrompt &&
    view.currentPlayerId === view.youId && view.yourHand.length === 0
    ? `${view.id}:${view.year}:${view.youId}`
    : null;
  useEffect(() => {
    if (!emptyHandTurnKey || connStatus !== 'connected' || audioSummaryOpen) return;
    const timer = window.setTimeout(() => sendCommandRef.current({ type: 'PASS' }), 260);
    return () => window.clearTimeout(timer);
  }, [emptyHandTurnKey, connStatus, audioSummaryOpen]);

  const connectAndSend = (payload: unknown) => {
    const targetUrl = normalizeWsUrl(serverUrl);
    if (!targetUrl) {
      showError('Enter your multiplayer server URL (e.g. wss://your-server.onrender.com).');
      return;
    }
    setErrorMsg(null);
    if (targetUrl !== serverUrl) setServerUrl(targetUrl);
    try {
      window.localStorage.setItem('norguard_server_url', targetUrl);
    } catch {
      // Ignore storage errors in private browsing.
    }

    if (
      wsRef.current &&
      wsRef.current.readyState === WebSocket.OPEN &&
      wsUrlRef.current === targetUrl
    ) {
      wsRef.current.send(JSON.stringify(payload));
      return;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore close errors.
      }
      wsRef.current = null;
    }

    setConnStatus('connecting');
    wsUrlRef.current = targetUrl;
    let ws: WebSocket;
    try {
      ws = new WebSocket(targetUrl);
    } catch {
      setConnStatus('idle');
      showError('Invalid server URL. Use wss://... or ws://localhost:4000.');
      return;
    }
    wsRef.current = ws;
    const connectionTimer = window.setTimeout(() => {
      if (wsRef.current !== ws || ws.readyState !== WebSocket.CONNECTING) return;
      ws.close();
      showError('The multiplayer server did not connect. Tap to try again.');
    }, 45_000);
    ws.onopen = () => {
      window.clearTimeout(connectionTimer);
      if (wsRef.current !== ws) return;
      setConnStatus('connected');
      ws.send(JSON.stringify(payload));
    };
    ws.onmessage = (ev) => {
      if (wsRef.current !== ws) return;
      const msg = JSON.parse(String(ev.data));
      if (msg.type === 'JOINED') {
        setOnlinePlayerId(msg.playerId);
        // sessionStorage is per-tab so two tabs on localhost can join as distinct players!
        try {
          sessionStorage.setItem(`norguard_token_${msg.code}`, msg.token);
          if (legacyClient) sessionStorage.setItem('norguard_last_room', msg.code);
        } catch {
          // A room can still be played if Safari blocks session storage.
        }
        if (legacyClient) {
          try {
            localStorage.setItem(LEGACY_RECOVERY_KEY, JSON.stringify({ server: targetUrl, code: msg.code, token: msg.token }));
          } catch { /* Storage is optional. */ }
        }
        if (pendingInviteRecipientRef.current) {
          const target = pendingInviteRecipientRef.current;
          pendingInviteRecipientRef.current = null;
          void socialProvider
            .sendGameInvite(target.id, msg.code)
            .then(() => {
              soundManager.unlock();
              soundManager.play('social_send');
              setSocialAuthNotice({ kind: 'ok', text: `Invited ${target.name} to Room ${msg.code}!` });
              return refreshSocial();
            })
            .catch((err) => {
              showError(err instanceof Error ? err.message : 'Failed to send invite.');
            });
        }
        if (pendingInviteCodeRef.current === msg.code) {
          pendingInviteCodeRef.current = null;
        }
      } else if (msg.type === 'LOBBY') {
        setOnlineLobby(msg.lobby);
      } else if (msg.type === 'STATE') {
        setOnlineLobby(msg.lobby);
        setOnlineView(msg.state);
      } else if (msg.type === 'ENGAGE') {
        setEngagedPlayerId(msg.playerId ?? null);
        setEngagedTerritoryId(msg.territoryId ?? null);
      } else if (msg.type === 'ERROR') {
        showError(msg.message);
      }
    };
    ws.onclose = (event) => {
      window.clearTimeout(connectionTimer);
      if (wsRef.current === ws) {
        wsRef.current = null;
        setConnStatus('idle');
        if (legacyClient && event.code !== 1000) {
          setErrorMsg(current => current ?? `Multiplayer connection closed (code ${event.code}). Reconnect to resume.`);
        }
      }
    };
    ws.onerror = () => {
      if (wsRef.current !== ws) return;
      setConnStatus('idle');
      showError('Could not connect to multiplayer server. If on Render free tier, wait ~30s and retry.');
    };
  };

  const connectAndSendRef = useRef(connectAndSend);
  connectAndSendRef.current = connectAndSend;
  const triedLegacyResume = useRef(false);
  useEffect(() => {
    if (triedLegacyResume.current || !legacyClient) return;
    triedLegacyResume.current = true;
    const code = readSavedLegacyRoom();
    const invitedRoom = new URLSearchParams(window.location.search).get('room')?.trim().toUpperCase();
    if (invitedRoom && invitedRoom !== code) return;
    const token = code ? readRoomToken(code) : undefined;
    if (token) connectAndSendRef.current({ type: 'JOIN_ROOM', code, token, name: 'Returning player' });
  }, []);

  const legacyRecovery = readLegacyRecovery(normalizeWsUrl(serverUrl));
  const reconnectNotice = onlineLobby && connStatus !== 'connected' ? (
    <div role="status" style={{ position: 'fixed', top: 12, left: '50%', transform: 'translateX(-50%)', zIndex: 3000 }}>
      <button disabled={connStatus === 'connecting'} onClick={() => connectAndSend({
        type: 'JOIN_ROOM',
        code: onlineLobby.code,
        name: onlineName.trim() || 'New Viking',
        token: readRoomToken(onlineLobby.code) ?? (legacyRecovery?.code === onlineLobby.code ? legacyRecovery.token : undefined),
      })}>
        {connStatus === 'connecting' ? 'Reconnecting…' : 'Connection lost · Reconnect'}
      </button>
    </div>
  ) : null;

  const highlightSlotRegionKeys = useMemo(() => {
    const set = new Set<string>();
    const pr = view?.pendingPrompt;
    if (pr?.type === 'CHOOSE_BUILD') {
      if (selectedBuildRegionKey) set.add(selectedBuildRegionKey);
      else pr.validOptions.forEach((o) => set.add(o.regionKey));
    }
    return set;
  }, [view?.pendingPrompt, selectedBuildRegionKey]);

  const { sourceTerritoryIds, destTerritoryIds } = useMemo(() => {
    const src = new Set<string>();
    const dst = new Set<string>();
    const pr = view?.pendingPrompt;
    if (!pr) return { sourceTerritoryIds: src, destTerritoryIds: dst };

    if (
      pr.type === 'SETUP_PLACE_UNITS' ||
      pr.type === 'CHOOSE_RECRUIT' ||
      pr.type === 'RESPAWN_UNITS' ||
      pr.type === 'CREATURE_TARGET' ||
      pr.type === 'CHOOSE_RETREAT'
    ) {
      pr.validTerritoryIds.forEach((id) => dst.add(id));
    } else if (pr.type === 'SCORCH') {
      pr.targets.forEach(id => dst.add(id));
    } else if (pr.type === 'CHOOSE_BUILD') {
      // Yellow slot beacons only: never emit blue territory pointers while building!
      void dst;
    } else if (pr.type === 'CHOOSE_MOVE') {
      if (moveFromId) {
        src.add(moveFromId);
        pr.validPairs.filter((p) => p.fromId === moveFromId).forEach((p) => dst.add(p.toId));
      } else {
        pr.validPairs.forEach((p) => src.add(p.fromId));
      }
    }
    return { sourceTerritoryIds: src, destTerritoryIds: dst };
  }, [view?.pendingPrompt, moveFromId]);

  const handleBoardTerritoryClick = (tid: string) => {
    const pr = view?.pendingPrompt;
    const isMyAct =
      view &&
      ((pr && pr.playerId === view.youId) ||
        (view.phase === 'actions' && !pr && view.currentPlayerId === view.youId));
    if (!isMyAct) {
      // Observers do not broadcast or overwrite the active player's engagement highlight!
      return;
    }
    if (!tid) {
      setSelectedTerritoryId(null);
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'ENGAGE', territoryId: null }));
      }
      return;
    }
    setSelectedTerritoryId(tid);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'ENGAGE', territoryId: tid }));
    }
    if (!pr || pr.playerId !== view?.youId) return;

    if (pr.type === 'SETUP_PLACE_UNITS' && pr.validTerritoryIds.includes(tid)) {
      sendCommand({ type: 'SETUP_PLACE_UNITS', territoryId: tid, deployChief });
    } else if (pr.type === 'CHOOSE_RECRUIT' && pr.validTerritoryIds.includes(tid)) {
      sendCommand({ type: 'RECRUIT', territoryId: tid, deployChief });
    } else if (pr.type === 'RESPAWN_UNITS' && pr.validTerritoryIds.includes(tid)) {
      sendCommand({ type: 'RESPAWN_UNITS', territoryId: tid, deployChief });
    } else if (pr.type === 'CREATURE_TARGET' && pr.validTerritoryIds.includes(tid)) {
      sendCommand({ type: 'CREATURE_TARGET', territoryId: tid });
    } else if (pr.type === 'SCORCH' && pr.targets.includes(tid)) {
      sendCommand({ type: 'SCORCH', target: tid });
    } else if (pr.type === 'CHOOSE_RETREAT' && pr.validTerritoryIds.includes(tid)) {
      sendCommand({ type: 'CHOOSE_RETREAT', territoryId: tid });
    } else if (pr.type === 'CHOOSE_MOVE') {
      if (!moveFromId) {
        const match = pr.validPairs.find((p) => p.fromId === tid);
        if (match) {
          setMoveFromId(tid);
          setMoveCount(1);
        }
      } else {
        const pair = pr.validPairs.find((p) => p.fromId === moveFromId && p.toId === tid);
        if (pair) {
          sendCommand({ type: 'MOVE', fromId: moveFromId, toId: tid, includeChief: includeChief && (!view.territories[tid]?.ownerId || view.territories[tid]?.ownerId === view.youId), count: Math.max(1, Math.min(pair.maxUnits, moveCount)) });
          setMoveFromId(null);
          setMoveCount(1);
        } else if (pr.validPairs.some((p) => p.fromId === tid)) {
          setMoveFromId(tid);
          setMoveCount(1);
        }
      }
    }
  };

  const handleSelectPlacement = (placement: PlacedTile) => {
    if (view?.pendingPrompt?.type === 'SETUP_PLACE_TILE') {
      sendCommand({ type: 'SETUP_PLACE_TILE', placement });
    } else {
      sendCommand({ type: 'PLACE_TILE', placement });
    }
  };

  // === Mystery Face-Down Clan Card Flip Draft (Online) ===
  if (!view && onlineLobby?.draftPhase && onlineLobby.draft && onlinePlayerId) {
    const orderIds =
      onlineLobby.draft.draftOrder && onlineLobby.draft.draftOrder.length > 0
        ? onlineLobby.draft.draftOrder
        : onlineLobby.players.map((p) => p.id);
    const orderedPlayers = orderIds
      .map((id) => onlineLobby.players.find((p) => p.id === id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p));
    const draftPlayers = orderedPlayers.length > 0 ? orderedPlayers : onlineLobby.players;
    const curIdx = draftPlayers.findIndex((p) => p.id === onlineLobby.draft!.currentPlayerId);
    const curPl = curIdx >= 0 ? draftPlayers[curIdx]! : draftPlayers[0]!;
    const nextPl = curIdx >= 0 && curIdx + 1 < draftPlayers.length ? draftPlayers[curIdx + 1]! : null;
    return (
      <>
        {reconnectNotice}
        <ClanDraft
          playerNames={draftPlayers.map((p) => p.name)}
          onComplete={() => {}}
          onCancel={() => {
            setOnlineLobby(null);
                  forgetLegacyRoom(normalizeWsUrl(serverUrl), onlineLobby?.code);
            setOnlinePlayerId(null);
          }}
          online={{
            totalCards: onlineLobby.draft.totalCards,
            picks: onlineLobby.draft.picks,
            currentPlayerId: onlineLobby.draft.currentPlayerId,
            youId: onlinePlayerId,
            currentPlayerName: curPl.name,
            nextPlayerName: nextPl?.name ?? null,
            onPick: (deckIndex) => {
              soundManager.unlock();
              soundManager.play('clan_pick');
              wsRef.current?.send(JSON.stringify({ type: 'PICK_CLAN', deckIndex }));
            },
            onNext: () => {
              soundManager.unlock();
              soundManager.play('click');
              wsRef.current?.send(JSON.stringify({ type: 'DRAFT_DONE' }));
            },
          }}
        />
      </>
    );
  }

  const handleInviteFriend = async (recipientId: string, friendName: string): Promise<string> => {
    if (onlineLobby?.code) {
      await socialProvider.sendGameInvite(recipientId, onlineLobby.code);
      soundManager.unlock();
      soundManager.play('social_send');
      return `Invited ${friendName} to Room ${onlineLobby.code}!`;
    }
    // Not in a room yet: auto-create one and dispatch invite as soon as JOINED arrives
    pendingInviteRecipientRef.current = { id: recipientId, name: friendName };
    const hostName = onlineName.trim() || 'New Viking';
    connectAndSend({ type: 'CREATE_ROOM', name: hostName });
    return `Creating room and inviting ${friendName}…`;
  };

  const handleAcceptInvite = async (inviteId: string, roomCode: string) => {
    await socialProvider.respondGameInvite(inviteId, 'accepted');
    const code = roomCode.trim().toUpperCase();
    const nameToUse = onlineName.trim() || 'New Viking';
    setJoinCode(code);
    setShowFriends(false);
    pendingInviteCodeRef.current = code;
    connectAndSend({
      type: 'JOIN_ROOM',
      code,
      name: nameToUse,
      token: readRoomToken(code),
    });
  };

  const handleDeclineInvite = async (inviteId: string) => {
    await socialProvider.respondGameInvite(inviteId, 'declined');
  };

  const socialBadgeCount = socialSnap.incomingInvites.length + socialSnap.incomingRequests.length;

  // Pure aesthetic Nordic landing page over live sunlit sea, ships & fjord backdrop!
  if (!view) {
    return (
      <div className={`lobby-screen pure-nordic${lowGraphics ? ' low-graphics' : ''}`}>
        {!legacyClient && !lowGraphics && <LandingBackdrop3D />}
        {showGuide && <GuideModal onClose={() => setShowGuide(false)} />}
        {showFriends && (
          <FriendsDrawer
            provider={socialProvider}
            snapshot={socialSnap}
            activeRoomCode={onlineLobby?.code ?? null}
            defaultDisplayName={onlineName}
            initialNotice={socialAuthNotice}
            onClearInitialNotice={() => setSocialAuthNotice(null)}
            onClose={() => setShowFriends(false)}
            onRefresh={refreshSocial}
            onInviteFriend={handleInviteFriend}
            onAcceptInvite={handleAcceptInvite}
            onDeclineInvite={handleDeclineInvite}
          />
        )}

        {/* Top-right landing bar: Guide · Audio · Friends */}
        <div className="landing-top-right">
          <button
            className="landing-pill-btn guide-i-btn"
            onClick={() => setShowGuide(true)}
            title="Game Guide & Rules"
          >
            i
          </button>
          {!legacyClient && <button
            type="button"
            className={`landing-pill-btn ${lowGraphics ? 'active' : ''}`}
            aria-pressed={lowGraphics}
            onClick={toggleGraphics}
            title="Use simpler water and turn off scenery and animation effects"
          >
            Low graphics
          </button>}
          {!legacyClient && <AudioToggle variant="landing" />}
          <button
            className={`landing-pill-btn ${showFriends ? 'active' : ''}`}
            onClick={() => setShowFriends((v) => !v)}
            title="Friends & Invites"
          >
            Friends
            {socialBadgeCount > 0 && <span className="friends-badge-dot">{socialBadgeCount}</span>}
          </button>
        </div>

        {/* Live incoming invite toast when Friends drawer is closed */}
        {!showFriends && socialSnap.incomingInvites[0] && (
          <div className="invite-live-toast">
            <div>
              <strong>{socialSnap.incomingInvites[0].senderName}</strong> invited you to Room{' '}
              <b>{socialSnap.incomingInvites[0].roomCode}</b>
            </div>
            <button
              className="primary"
              onClick={() =>
                void handleAcceptInvite(
                  socialSnap.incomingInvites[0]!.id,
                  socialSnap.incomingInvites[0]!.roomCode,
                )
              }
            >
              Join
            </button>
            <button
              onClick={() => void handleDeclineInvite(socialSnap.incomingInvites[0]!.id)}
              title="Dismiss"
            >
              ×
            </button>
          </div>
        )}

        {!legacyClient && errorMsg && <div className="error-toast">{errorMsg}</div>}
        <div className="lobby-card pure-nordic-card" style={{ position: 'relative', zIndex: 2 }}>
          <div className="lobby-header pure-nordic-head">
            <div className="lobby-ornament" aria-hidden="true">
              <span />
              <i>ᛟ</i>
              <span />
            </div>
            <h1>Norguard</h1>
            <div className="lobby-sub">Uncharted Lands</div>
          </div>

          <div className="lobby-section">
            {legacyClient && errorMsg && <p role="alert">{errorMsg}</p>}
            {connStatus === 'connecting' && (
              <div style={{ fontSize: 12, color: 'var(--gold)', textAlign: 'center', marginBottom: 4 }}>
                Connecting... free hosts may take ~30s to wake up.
              </div>
            )}

            {reconnectNotice}
            {!onlineLobby ? (
              <>
                <input
                  aria-label="Enter Name"
                  placeholder="Enter Name"
                  value={onlineName}
                  onChange={(e) => setOnlineName(e.target.value)}
                />
                <input
                  aria-label="Room Code (optional)"
                  placeholder="Room Code (optional)"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                />
                {legacyRecovery && (
                  <button disabled={connStatus === 'connecting'} onClick={() => connectAndSend({
                    type: 'JOIN_ROOM',
                    code: legacyRecovery.code,
                    token: legacyRecovery.token,
                    name: 'Returning player',
                  })}>
                    Resume game · {legacyRecovery.code}
                  </button>
                )}
                <div className="lobby-actions">
                  <button
                    className="primary start-cta"
                    style={{ width: '100%' }}
                    onClick={() => {
                      const code = joinCode.trim().toUpperCase();
                      if (code) {
                        connectAndSend({
                          type: 'JOIN_ROOM',
                          code,
                          name: onlineName,
                          token: readRoomToken(code),
                        });
                      } else {
                        connectAndSend({ type: 'CREATE_ROOM', name: onlineName });
                      }
                    }}
                  >
                    {joinCode.trim() ? 'Join Room' : 'Create Room'}
                  </button>
                </div>
              </>
            ) : (
              <div className="panel-card lobby-room-panel">
                <h3>
                  <span>Lobby</span>
                  <span>{onlineLobby.players.length}/5 Players</span>
                </h3>
                <div className="room-code-bar">
                  <div className="room-code-value">
                    <span className="room-code-label">ROOM CODE</span>
                    <b>{onlineLobby.code}</b>
                  </div>
                  <button
                    className={`copy-code-btn ${copiedCode ? 'copied' : ''}`}
                    onClick={() => copyRoomCode(onlineLobby.code)}
                    title="Copy room code"
                  >
                    {copiedCode ? '✓ Copied!' : 'Copy Code'}
                  </button>
                </div>
                {onlineLobby.players.map((p) => (
                  <div key={p.id} className="stats-row" style={{ marginBottom: 4 }}>
                    <b>{p.name}</b>
                    {p.id === onlineLobby.hostId && <span style={{ opacity: 0.72 }}> · Creator</span>}
                  </div>
                ))}
                {onlinePlayerId === onlineLobby.hostId && (
                  <>
                  <label>
                    Match length{' '}
                    <select className="match-length-select" value={matchYears} onChange={event => setMatchYears(event.target.value === '10' ? 10 : 7)}>
                      <option value={7}>7 years</option>
                      <option value={10}>10 years</option>
                    </select>
                  </label>
                  <button
                    className="primary start-cta"
                    style={{ marginTop: 10, width: '100%' }}
                    disabled={onlineLobby.players.length < 2}
                    onClick={() => wsRef.current?.send(JSON.stringify({ type: 'START_GAME', maxYears: matchYears }))}
                  >
                    {onlineLobby.players.length < 2 ? 'Waiting for another player' : 'Begin Match'}
                  </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const matchLength = view.maxYears ?? onlineLobby?.maxYears ?? 7;
  const viewerPlayer = view.players.find((p) => p.id === view.youId)!;
  const prompt = view.pendingPrompt;
  const isMyPrompt = prompt?.playerId === view.youId;
  const isMyTurn = view.phase === 'actions' && !prompt && view.currentPlayerId === view.youId;
  const activePlayerName =
    view.players.find((p) => p.id === (prompt?.playerId ?? view.currentPlayerId))?.name ?? 'Player';
  const isViewOnly = !isMyTurn && !isMyPrompt;
  const summaryOpen = Boolean(
    view.lastYearSummary && view.lastYearSummary.players.length > 0 && view.phase !== 'harvest' && view.phase !== 'creatures' &&
      view.lastYearSummary.year > dismissedSummaryYear &&
      view.phase !== 'game_over',
  );
  // Reset summary step index cleanly without extra setState-in-render!
  const activeSummaryYear = view.lastYearSummary?.year ?? 0;
  const effectiveSummaryStepIdx =
    activeSummaryYear !== lastSummaryYearRef.current ? 0 : summaryStepIdx;
  if (activeSummaryYear !== lastSummaryYearRef.current) {
    lastSummaryYearRef.current = activeSummaryYear;
  }
  // Compute creatureReplay SYNCHRONOUSLY on Frame 0 so ZERO creatures ever teleport before animating!
  const creatureReplay: CreatureReplayState | null = (() => {
    if (!summaryOpen || !view.lastYearSummary) return null;
    const events = view.lastYearSummary.creatureMoveEvents ?? [];
    if (events.length === 0) return null;
    const activeIndex = effectiveSummaryStepIdx - view.lastYearSummary.players.length * 2;
    return { events, activeIndex };
  })();
  const moveSources =
    prompt?.type === 'CHOOSE_MOVE'
      ? [...new Set(prompt.validPairs.map((p) => p.fromId))]
      : [];
  const moveDestinations =
    prompt?.type === 'CHOOSE_MOVE' && moveFromId
      ? prompt.validPairs.filter((p) => p.fromId === moveFromId)
      : [];

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void document.documentElement.requestFullscreen?.();
    }
  };

  const activeTurnPlayer = view.players.find((p) => p.id === (prompt?.playerId ?? view.currentPlayerId)) ?? viewerPlayer;
  const activeClanColor = CLANS[activeTurnPlayer.clanId].color;
  const effectiveSelectedTerritoryId = isViewOnly
    ? engagedPlayerId === activeTurnPlayer.id
      ? engagedTerritoryId
      : null
    : selectedTerritoryId;
  const effectiveHighlightColor = isViewOnly ? activeClanColor : CLANS[viewerPlayer.clanId].color;
  // Never show floating action arrows/beacons/slots/placement ghosts to observing online players!
  const hideActionArrows = isViewOnly;
  const visibleSourceIds = hideActionArrows ? EMPTY_ID_SET : sourceTerritoryIds;
  const visibleDestIds = hideActionArrows ? EMPTY_ID_SET : destTerritoryIds;
  const visibleSlotKeys = hideActionArrows ? EMPTY_ID_SET : highlightSlotRegionKeys;
  const visibleExplorePlacements =
    !hideActionArrows && isMyPrompt && (prompt?.type === 'PLACE_TILE' || prompt?.type === 'SETUP_PLACE_TILE')
      ? prompt.validPlacements
      : null;

  return (
    <div className={`app-shell fullscreen-world${lowGraphics ? ' low-graphics' : ''}`}>
      {errorMsg && <div className="error-toast">{errorMsg}</div>}
      {showGuide && <GuideModal onClose={() => setShowGuide(false)} />}
      {showModels && (
        <Suspense fallback={<div className="modal-backdrop">Loading 3D Viewer…</div>}>
          <ModelViewer3D onClose={() => setShowModels(false)} />
        </Suspense>
      )}

      {/* Full-viewport live 3D world canvas (fills 100vw x 100vh with zero frame!) */}
      {reconnectNotice}
      <div className="world-canvas-layer">
        {boardMode === '3d' ? (
          <Board3DView
            key={lowGraphics ? 'low' : 'full'}
            lowGraphics={lowGraphics}
            state={view}
            sourceTerritoryIds={visibleSourceIds}
            destTerritoryIds={visibleDestIds}
            selectedTerritoryId={effectiveSelectedTerritoryId}
            highlightColor={effectiveHighlightColor}
            highlightSlotRegionKeys={visibleSlotKeys}
            explorePlacements={visibleExplorePlacements}
            exploreRotation={exploreRotation}
            activeCreatureMove={activeCreatureMove}
            creatureReplay={creatureReplay}
            onSelectTerritory={handleBoardTerritoryClick}
            onSelectRotation={(rot) => setExploreRotation(rot)}
            onSelectSlot={(rk) => {
              if (prompt?.type === 'CHOOSE_BUILD' && prompt.validOptions.some((o) => o.regionKey === rk)) {
                setSelectedBuildRegionKey(rk);
              }
            }}
            onSelectPlacement={handleSelectPlacement}
            onSwitchTo2D={() => setBoardMode('2d')}
          />
        ) : (
          <div style={{ position: 'relative', width: '100%', height: '100%' }}>
            {!legacyClient && <button
              className="primary"
              style={{ position: 'absolute', top: 10, right: 12, zIndex: 20 }}
              onClick={() => setBoardMode('3d')}
            >
              Switch to 3D Diorama
            </button>}
            <BoardView
              state={view}
              sourceTerritoryIds={visibleSourceIds}
              destTerritoryIds={visibleDestIds}
              selectedTerritoryId={effectiveSelectedTerritoryId}
              explorePlacements={visibleExplorePlacements}
              exploreRotation={exploreRotation}
              onSelectTerritory={handleBoardTerritoryClick}
              onSelectPlacement={handleSelectPlacement}
            />
          </div>
        )}
      </div>

      {/* Floating translucent HUD layer: zero solid sidebars! */}
      <div className="hud-overlay">
        {/* Compact Top-Left Active Player Panel */}
        <aside className="hud-col left">
          {isViewOnly ? (
            <div
              className="player-corner-card compact opponent-minimal"
              style={{ '--clan-color': activeClanColor } as React.CSSProperties}
            >
              <div className="meta-name" style={{ fontSize: 13.5 }}>
                <span className="clan-dot" style={{ background: activeClanColor }} />
                {connStatus === 'connected' ? `${activeTurnPlayer.name} playing` : 'Match disconnected'}
              </div>
              <div className="meta-clan" style={{ color: CLANS[activeTurnPlayer.clanId].accent }}>
                {CLANS[activeTurnPlayer.clanId].name}
              </div>
            </div>
          ) : (
          <div
            className={`player-corner-card compact ${isViewOnly ? 'view-only' : ''}`}
            style={{ '--clan-color': CLANS[viewerPlayer.clanId].color } as React.CSSProperties}
          >
            <div className="compact-header-row">
              <div>
                <div className="meta-name" style={{ fontSize: 13 }}>
                  <span className="clan-dot" style={{ background: CLANS[viewerPlayer.clanId].color }} />
                  {viewerPlayer.name}
                </div>
                <div className="meta-clan" style={{ color: CLANS[viewerPlayer.clanId].accent }}>
                  {CLANS[viewerPlayer.clanId].name}
                </div>
              </div>
              <div className="corner-deck-badge" title="Cards in Draw Pile and Discard Pile">
                D <b>{view.yourDrawPileCount}</b> · X <b>{view.yourDiscardPile.length}</b>
              </div>
            </div>

            {isViewOnly && (
              <div className="view-only-banner">
                {activePlayerName} playing · View Only
              </div>
            )}

            <div className="corner-res-row compact">
              <span className="res-chip res-food" title="Food"><FoodIcon size={17} /> <b>{viewerPlayer.resources.food}</b></span>
              <span className="res-chip res-wood" title="Wood"><WoodIcon size={17} /> <b>{viewerPlayer.resources.wood}</b></span>
              <span className="res-chip res-stone" title="Stone"><StoneIcon size={17} /> <b>{viewerPlayer.resources.lore}</b></span>
              <span className="res-chip res-fame" title="Fame"><FameIcon size={16} /> <b>{viewerPlayer.fame}</b></span>
              <span className="res-chip res-troops" title={`${viewerPlayer.unitsOnMap} troops on the map · ${viewerPlayer.reserveUnits} warriors in reserve`}><SwordsIcon size={17} color="#b8323c" /> <b>{viewerPlayer.unitsOnMap}</b></span>
            </div>
            <div className="warrior-reserve">{viewerPlayer.reserveUnits} warriors in reserve</div>

            <div className="meta-stone-actions">
              <button
                disabled={!isMyTurn || summaryOpen || viewerPlayer.resources.lore < 1 || view.yourHand.length === 0}
                className={stoneMode === 'replace' ? 'active' : ''}
                title="Spend 1 Stone: set aside 1 card from hand & draw 1"
                onClick={() => setStoneMode((m) => (m === 'replace' ? 'none' : 'replace'))}
              >
                1<StoneIcon size={10} /> Swap
              </button>
              <button
                disabled={!isMyTurn || summaryOpen || viewerPlayer.resources.lore < 2 || view.yourHand.every((c) => c === 'unrest')}
                className={stoneMode === 'cull' ? 'active' : ''}
                title="Spend 2 Stone: permanently remove 1 non-Unrest card and draw 1 replacement"
                onClick={() => setStoneMode((m) => (m === 'cull' ? 'none' : 'cull'))}
              >
                2<StoneIcon size={10} /> Cull
              </button>
              <button
                disabled={!isMyTurn || summaryOpen || viewerPlayer.resources.lore < 3 || !view.yourClanUpgradesLeft?.length}
                onClick={() => { setStoneMode('none'); setShowUpgradePicker(true); }}>
                3<StoneIcon size={10} /> Upgrade
              </button>
            </div>
            {stoneMode !== 'none' && (
              <div className="meta-stone-hint">
                Select a card to {stoneMode}. This ends your turn.
              </div>
            )}

            <button
              className="primary pass-btn"
              disabled={!isMyTurn || summaryOpen}
              onClick={() => {
                setStoneMode('none');
                sendCommand({ type: 'PASS' });
              }}
            >
              Discard All and Pick
            </button>

            {!!view.upcomingAchievements?.length && (
              <details>
                <summary>Year-end achievements</summary>
                <ul>
                  {view.upcomingAchievements.map((id, index) => (
                    <li key={`${id}-${index}`}><b>{CARDS[id]?.name ?? id}</b> {CARDS[id]?.summary}</li>
                  ))}
                </ul>
              </details>
            )}
            {view.scorchedTerritoryId && <div>Scorched Earth · {view.territories[view.scorchedTerritoryId]?.name}</div>}
            {prompt &&
              prompt.type !== 'COMBAT_FOOD' &&
              prompt.type !== 'CHOOSE_DIE_FACE' &&
              prompt.type !== 'CHOOSE_RETREAT' &&
              prompt.type !== 'BATTLE_RESULT' &&
              prompt.type !== 'DRAFT_DEVELOPMENT' && (
              <div className="action-merged-section">
                <div className="action-merged-title">
                  Action: {view.players.find((p) => p.id === prompt.playerId)?.name}
                </div>

                {prompt.type === 'TRADE' && isMyPrompt && <div style={{ display: 'grid', gap: 6 }}>
                  <b>Trade before winter · {offer.length}/3</b>
                  <span>Give three resources in any combination</span>
                  {(['food','wood','lore'] as const).map(k => (
                    <button key={k} disabled={offer.length >= 3 || offer.filter(x => x === k).length >= viewerPlayer.resources[k]}
                      onClick={() => setOffer([...offer,k])}>{k === 'lore' ? 'Stone' : k} · {offer.filter(x => x === k).length} / {viewerPlayer.resources[k]}</button>
                  ))}
                  {offer.length === 3 && (['food','wood','lore'] as const).map(receive => (
                    <button key={receive} onClick={() => { sendCommand({ type: 'TRADE', give: offer, receive }); setOffer([]); }}>
                      Take 1 {receive === 'lore' ? 'Stone' : receive}
                    </button>
                  ))}
                  <button disabled={!offer.length} onClick={() => setOffer([])}>Clear offer</button>
                  <button onClick={() => { setOffer([]); sendCommand({ type: 'SKIP_ACTION' }); }}>Finish trading</button>
                </div>}
                {prompt.type === 'SCORCH' && isMyPrompt && <>
                  <b>{view.scorchedTerritoryId ? 'Move the Scorched Earth token' : 'Place the Scorched Earth token'}</b>
                  <span>Choose a highlighted territory on the board or from this list.</span>
                  {prompt.targets.map(target => <button key={target} onClick={() => sendCommand({ type: 'SCORCH', target })}>{view.territories[target]?.name}</button>)}
                  <button onClick={() => sendCommand({ type: 'SKIP_ACTION' })}>
                    {view.scorchedTerritoryId ? 'Keep current territory' : 'Skip placement'}
                  </button>
                </>}
                {prompt.type === 'RAID' && <>
                  <b>Take one resource from the marked harvest</b>
                  {prompt.targets.map(target => <button key={target} disabled={!isMyPrompt} onClick={() => sendCommand({ type: 'RAID', target })}>{target === 'lore' ? 'Stone' : target}</button>)}
                </>}
                {prompt.type === 'HUNT' && <>
                  <b>Challenge a creature</b>
                  {prompt.targets.map(target => {
                    const c = view.creatures.find(x => x.id === target)!;
                    return <button key={target} disabled={!isMyPrompt} onClick={() => sendCommand({ type: 'HUNT', target })}>{CREATURES[c.kind].name} · {CREATURES[c.kind].strength} STR · {view.territories[c.territoryId]?.name}</button>;
                  })}
                </>}
                {['SCORCH','RAID','HUNT'].includes(prompt.type) && <button disabled={!isMyPrompt} onClick={() => sendCommand({ type: 'SKIP_ACTION' })}>Skip</button>}
                {prompt.type === 'CHOOSE_WILD' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <div style={{ fontSize: 12 }}>Feast (Wild): choose one action:</div>
                    {(
                      [
                        ['explore', 'Explore 1 tile'],
                        ['recruit', 'Recruit 2 units'],
                        ['move', 'Move 1'],
                        ['build', 'Build 1 structure'],
                        ['food', 'Gain +2 Food'],
                      ] as const
                    ).map(([choice, label]) => (
                      <button
                        key={choice}
                        onClick={() => sendCommand({ type: 'CHOOSE_WILD', choice })}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}

                {(prompt.type === 'PLACE_TILE' || prompt.type === 'SETUP_PLACE_TILE') && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                    <div style={{ fontSize: 12 }}>
                      {prompt.type === 'SETUP_PLACE_TILE'
                        ? 'place your starting tile'
                        : prompt.respawn ? 'Place a frontier tile for reinforcements' : 'Choose where and how to place'}
                    </div>
                    {prompt.type === 'SETUP_PLACE_TILE' && (prompt.choices ?? [prompt.tileId]).map(tileId => (
                      <button key={tileId} disabled={!isMyPrompt || tileId === prompt.tileId}
                        onClick={() => sendCommand({ type: 'SELECT_TILE', tileId })}>
                        {tileId === prompt.tileId ? '✓ ' : ''}{TILES[tileId]?.name}
                      </button>
                    ))}
                    <TileMiniPreview tileId={prompt.tileId} rotation={exploreRotation} />
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
                      {ROTATIONS.map((rot, ri) => {
                        const cnt = prompt.validPlacements.filter((vp) => vp.rotation === rot).length;
                        return (
                          <button
                            key={rot}
                            disabled={cnt === 0}
                            className={exploreRotation === rot ? 'primary' : ''}
                            style={{ padding: '6px 0', fontSize: 13, fontWeight: 700 }}
                            onClick={() => setExploreRotation(rot)}
                          >
                            {ri + 1}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {isMyPrompt && viewerPlayer.clanId === 'bear' && ['SETUP_PLACE_UNITS','CHOOSE_RECRUIT','RESPAWN_UNITS'].includes(prompt.type) &&
                  !Object.values(view.territories).some(t => t.warchief[view.youId]) && (
                    <label><input type="checkbox" checked={deployChief} onChange={e => setDeployChief(e.target.checked)} /> Deploy Kaija here</label>
                  )}
                {prompt.type === 'SETUP_PLACE_UNITS' && (
                  <div style={{ fontSize: 12 }}>
                    Setup: deploy your <b>{prompt.amount}</b> starting warriors
                  </div>
                )}

                {prompt.type === 'CHOOSE_RECRUIT' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ fontSize: 12 }}>
                      <b>Recruit</b> ({prompt.amount} left): choose a highlighted territory on the board.
                    </div>
                    <button onClick={() => sendCommand({ type: 'SKIP_ACTION' })}>Done Recruiting</button>
                  </div>
                )}

                {prompt.type === 'CHOOSE_MOVE' && (() => {
                  const maxMoveUnits = moveFromId
                    ? Math.max(1, ...moveDestinations.map((p) => p.maxUnits))
                    : 1;
                  const clampedMoveUnits = Math.max(1, Math.min(maxMoveUnits, moveCount));
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                      <div style={{ fontSize: 12 }}>
                        <b>Move</b> ({prompt.movesLeft} pt{prompt.movesLeft === 1 ? '' : 's'} left)
                        <div style={{ fontSize: 10.5, color: 'var(--muted)', marginTop: 1 }}>
                          Wood border: 1pt · Stone border: 2pts
                        </div>
                      </div>

                      {moveFromId ? (
                        <>
                          <div className="move-stepper">
                            <button
                              className="move-step-btn"
                              disabled={clampedMoveUnits <= 1}
                              onClick={() => setMoveCount(Math.max(1, clampedMoveUnits - 1))}
                              title="Decrease troops"
                            >
                              −
                            </button>
                            <div className="move-count-badge" title="Selected troops to move">
                              <b>{clampedMoveUnits}</b>
                              <small>of {maxMoveUnits}</small>
                            </div>
                            <button
                              className="move-step-btn"
                              disabled={clampedMoveUnits >= maxMoveUnits}
                              onClick={() => setMoveCount(Math.min(maxMoveUnits, clampedMoveUnits + 1))}
                              title="Increase troops"
                            >
                              +
                            </button>
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                            {(view.territories[moveFromId]?.warchief[view.youId] ?? 0) > 0 &&
                              <label><input type="checkbox" checked={includeChief} onChange={e => setIncludeChief(e.target.checked)} /> Include Kaija on friendly or neutral moves</label>}
                            Click a highlighted destination on the board.
                          </div>
                        </>
                      ) : (
                        <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                          Click a highlighted area to move
                        </div>
                      )}
                      <button onClick={() => sendCommand({ type: 'SKIP_ACTION' })}>Skip Move</button>
                    </div>
                  );
                })()}

                {prompt.type === 'CHOOSE_BUILD' && isMyPrompt && (() => {
                  const chosenOpt = selectedBuildRegionKey
                    ? prompt.validOptions.find((o) => o.regionKey === selectedBuildRegionKey)
                    : null;
                  if (!chosenOpt) return (
                    <>
                      <b>Choose a building slot</b>
                      {prompt.validOptions.map((option, index) => (
                        <button key={option.regionKey} onClick={() => setSelectedBuildRegionKey(option.regionKey)}>
                          {view.territories[option.territoryId]?.name ?? 'Territory'} · Slot {index + 1}
                        </button>
                      ))}
                      <button onClick={() => sendCommand({ type: 'SKIP_ACTION' })}>Skip Build</button>
                    </>
                  );
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <div style={{ fontSize: 12 }}>
                          <b>Choose building</b>
                          <div>{view.territories[chosenOpt.territoryId]?.name}</div>
                        </div>
                        {prompt.validOptions.length > 1 && (
                          <button
                            style={{ fontSize: 10, padding: '3px 7px' }}
                            onClick={() => setSelectedBuildRegionKey(null)}
                          >
                            ← Change
                          </button>
                        )}
                      </div>
                      {chosenOpt.buildingIds.map((bid) => {
                        const bdef = BUILDINGS[bid];
                        if (!bdef) return null;
                        return (
                          <button
                            key={`${chosenOpt.regionKey}-${bid}`}
                            style={{ textAlign: 'left', display: 'flex', alignItems: 'center', gap: 8, padding: 6 }}
                            onClick={() => {
                              setSelectedBuildRegionKey(null);
                              sendCommand({
                                type: 'BUILD',
                                territoryId: chosenOpt.territoryId,
                                regionKey: chosenOpt.regionKey,
                                buildingId: bid,
                              });
                            }}
                          >
                            {getModelSprite(bid) && (
                              <img src={getModelSprite(bid)} alt="" style={{ width: 34, height: 34, objectFit: 'contain' }} />
                            )}
                            <div style={{ flex: 1 }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                                <b>{bdef.name}</b>
                                <span className="bld-stat-chip"><WoodIcon size={11} /> {bdef.woodCost}</span>
                              </div>
                              <div className="bld-stat-chips">
                                {bdef.harvestResources?.food ? <span className="bld-stat-chip">+<FoodIcon size={11} />{bdef.harvestResources.food}</span> : null}
                                {bdef.harvestResources?.wood ? <span className="bld-stat-chip">+<WoodIcon size={11} />{bdef.harvestResources.wood}</span> : null}
                                {bdef.harvestResources?.lore ? <span className="bld-stat-chip">+<StoneIcon size={11} />{bdef.harvestResources.lore}</span> : null}
                                {bdef.harvestFame ? <span className="bld-stat-chip">+<FameIcon size={10} />{bdef.harvestFame}</span> : null}
                                {bdef.recruitBonus ? <span className="bld-stat-chip">+⚔{bdef.recruitBonus}</span> : null}
                                {bdef.defenseSkulls ? <span className="bld-stat-chip">+☠ {bdef.defenseSkulls}</span> : null}
                                {bdef.combatDefenseBonus ? <span className="bld-stat-chip">+🛡{bdef.combatDefenseBonus}</span> : null}
                                {bdef.handSizeBonus ? <span className="bld-stat-chip">+🃏{bdef.handSizeBonus}</span> : null}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                      {!!Object.keys(chosenOpt.unavailableBuildings ?? {}).length && (
                        <details>
                          <summary>Why are some buildings unavailable?</summary>
                          <ul>
                            {Object.entries(chosenOpt.unavailableBuildings ?? {}).map(([id, reason]) => (
                              <li key={id}>{BUILDINGS[id]?.name ?? id} · {reason}</li>
                            ))}
                          </ul>
                        </details>
                      )}
                      <button onClick={() => sendCommand({ type: 'SKIP_ACTION' })}>Skip Build</button>
                    </div>
                  );
                })()}

                {prompt.type === 'RESPAWN_UNITS' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <div style={{ fontSize: 12 }}>Place {prompt.amount} consolation units:</div>
                    {prompt.validTerritoryIds.map((tid) => (
                      <button key={tid} onClick={() => sendCommand({ type: 'RESPAWN_UNITS', territoryId: tid, deployChief })}>
                        {view.territories[tid]?.name}
                      </button>
                    ))}
                  </div>
                )}

                {prompt.type === 'CREATURE_TARGET' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <div style={{ fontSize: 12 }}>Creature Phase move tie-break (ignores rough borders):</div>
                    {prompt.validTerritoryIds.map((tid) => (
                      <button key={tid} onClick={() => sendCommand({ type: 'CREATURE_TARGET', territoryId: tid })}>
                        Move → {view.territories[tid]?.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
          )}
        </aside>

        {/* Right floating HUD: Match controls and log */}
        <aside className="hud-col right">
          <div className="hud-right-top-row">
            <span className="hud-year-chip">{view.year === matchLength ? 'Last year' : `Year ${view.year} of ${matchLength}`}</span>
            <button className="hud-icon-btn guide-i-btn" onClick={() => setShowGuide(true)} title="Game Guide & Rules">
              i
            </button>
            {!legacyClient && <button
              type="button"
              className={`hud-log-toggle ${lowGraphics ? 'active' : ''}`}
              aria-pressed={lowGraphics}
              onClick={toggleGraphics}
              title="Use simpler water and turn off scenery and animation effects"
            >
              Low graphics
            </button>}
            {!legacyClient && <AudioToggle />}
            <button
              className={`hud-log-toggle ${showLog ? 'active' : ''}`}
              onClick={() => setShowLog((v) => !v)}
              title="Toggle Log"
              aria-expanded={showLog}
              aria-controls="match-log"
            >
              Log
            </button>
            <button className="hud-icon-btn" onClick={toggleFullscreen} title="Toggle Fullscreen">
              ⛶
            </button>
            <button
              className="hud-icon-btn"
              onClick={() => {
                setOnlineView(null);
                setOnlineLobby(null);
                  forgetLegacyRoom(normalizeWsUrl(serverUrl), onlineLobby?.code);
              }}
              title="Exit to Lobby"
            >
              Exit
            </button>
          </div>

          {showLog && (
            <div className="panel-card log-drawer" id="match-log">
              <h3>
                <span>Log</span>
                <button
                  style={{ fontSize: 10, padding: '2px 7px' }}
                  onClick={() => setShowLog(false)}
                >
                  ×
                </button>
              </h3>
              <div className="log-list" ref={logListRef}>
                {view.log.map((l) => (
                  <div key={l.id} className="log-item">
                    {l.text}
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Dedicated Two-Dice Combat Arena (shows BOTH dice, clash cloud & winner!) */}
      {view.activeBattle && (
        <BattleOverlay
          battle={view.activeBattle}
          state={view}
          prompt={prompt}
          combatFood={combatFood}
          setCombatFood={setCombatFood}
          combatUnits={combatUnits}
          setCombatUnits={setCombatUnits}
          onCommitFood={(food, units) => sendCommand({ type: 'COMBAT_FOOD', food, units })}
          onChooseDie={(choice) => sendCommand({ type: 'CHOOSE_DIE_FACE', choice })}
          onRetreat={(territoryId, count) => sendCommand({ type: 'CHOOSE_RETREAT', territoryId, count })}
          onDismiss={() => sendCommand({ type: 'DISMISS_BATTLE' })}
        />
      )}

      {/* Clan Upgrade Picker Modal (3 Stone -> pick 1 of your 2 exclusive Clan Upgrade cards!) */}
      {showUpgradePicker && (view.yourClanUpgradesLeft?.length ?? 0) > 0 && (
        <div className="market-draft-backdrop" onClick={() => setShowUpgradePicker(false)}>
          <div className="market-draft-panel" role="dialog" aria-modal="true" aria-labelledby="clan-upgrade-title" onClick={(e) => e.stopPropagation()}>
            <div className="upgrade-picker-actions">
              <button type="button" autoFocus onClick={() => setShowUpgradePicker(false)}>Cancel upgrade</button>
            </div>
            <div className="market-draft-head">
              <div className="meta-eyebrow">{CLANS[viewerPlayer.clanId].name.toUpperCase()} · 3 STONE</div>
              <h2 id="clan-upgrade-title">Choose 1 Clan Upgrade Card</h2>
              <p>Spend 3 Stone to add one upgrade to your hand. Your existing cards stay in your hand. This ends your turn.</p>
            </div>
            <div className="market-draft-fan">
              {view.yourClanUpgradesLeft!.map((cid) => {
                const c = CARDS[cid];
                if (!c) return null;
                return (
                  <NordicCard
                    key={cid}
                    card={c}
                    variant="market"
                    onClick={() => {
                      setShowUpgradePicker(false);
                      sendCommand({ type: 'STONE_UPGRADE', cardId: cid });
                    }}
                  />
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Auto-popup Development / Achievement Card Market: can be minimized to bottom-left to inspect map! */}
      {prompt?.type === 'DRAFT_DEVELOPMENT' && isMyPrompt && (
        draftMinimized ? (
          <button
            className="draft-mini-dock"
            onClick={() => setDraftMinimized(false)}
            title="Click to reopen card draft"
          >
            <span className="meta-eyebrow" style={{ margin: 0 }}>
              {prompt.isAchievementYear ? 'ACHIEVEMENT DRAFT' : 'DEVELOPMENT DRAFT'}
            </span>
            <b>Click to pick a card ({view.marketCards.length}) ▲</b>
          </button>
        ) : (
          <div className="market-draft-backdrop">
            <div className="market-draft-panel">
              <div className="market-draft-head">
                <div className="meta-eyebrow">
                  {prompt.isAchievementYear ? `YEAR ${view.year} · ACHIEVEMENT DRAFT` : 'DEVELOPMENT MARKET'}
                </div>
                <h2>Choose 1 Card for the Top of Your Deck</h2>
                <p>Drafted cards are placed directly on top of your draw pile for next Year.</p>
              </div>
              <div className="market-draft-fan">
                {view.marketCards.map((cid, i) => {
                  const c = CARDS[cid];
                  if (!c) return null;
                  return (
                    <NordicCard
                      key={`${cid}-${i}`}
                      card={c}
                      variant="market"
                      onClick={() => {
                        setDraftMinimized(false);
                        sendCommand({ type: 'DRAFT_CARD', cardId: cid });
                      }}
                    />
                  );
                })}
              </div>
              <button
                className="draft-inspect-btn"
                onClick={() => setDraftMinimized(true)}
                title="Minimize to inspect map"
              >
                ▾ Inspect Map
              </button>
            </div>
          </div>
        )
      )}

      {/* Centered Game Over Victory Modal with standings & Play Again -> Clan Draft */}
      {view.phase === 'game_over' && (
        <div className="market-draft-backdrop">
          <div className="game-over-modal">
            <div className="meta-eyebrow">
              {view.winReason === 'domination' ? 'DOMINATION VICTORY' : `END OF YEAR ${view.year}`}
            </div>
            <h2>Final Standings</h2>
            <div className="game-over-list">
              {[...view.players]
                .sort((a, b) => {
                  const territoryCount = (id: string) => Object.values(view.territories).filter(t => t.ownerId === id).length;
                  const buildingCount = (id: string) => view.buildings.filter(x => x.ownerId === id).length;
                  return Number(view.winnerIds.includes(b.id)) - Number(view.winnerIds.includes(a.id)) ||
                    b.fame - a.fame || territoryCount(b.id) - territoryCount(a.id) ||
                    b.unitsOnMap - a.unitsOnMap || buildingCount(b.id) - buildingCount(a.id);
                })
                .map((p, idx) => {
                  const isWinner = view.winnerIds.includes(p.id);
                  const clan = CLANS[p.clanId];
                  return (
                    <div key={p.id} className={`game-over-row ${isWinner ? 'winner' : ''}`}>
                      <div className="go-rank">{isWinner ? '👑' : `#${idx + 1}`}</div>
                      <div className="go-name">
                        <span className="clan-dot" style={{ background: clan.color }} />
                        <b>{p.name}</b>
                        <small>{clan.name}</small>
                      </div>
                      <div className="go-score">
                        <FameIcon size={14} /> <b>{p.fame}</b>
                      </div>
                    </div>
                  );
                })}
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 18 }}>
              <button
                className="primary"
                style={{ padding: '9px 22px', fontSize: 13 }}
                onClick={() => {
                  setDismissedSummaryYear(0);
                  setSelectedTerritoryId(null);
                  setActiveCreatureMove(null);
                  setSummaryStepIdx(0);
                  setOnlineView(null);
                  setOnlineLobby(null);
                  forgetLegacyRoom(normalizeWsUrl(serverUrl), onlineLobby?.code);
                }}
              >
                Play Again
              </button>
            </div>
          </div>
        </div>
      )}

      {summaryOpen && view.lastYearSummary && (
        <YearSummaryModal
          summary={view.lastYearSummary}
          stepIdx={effectiveSummaryStepIdx}
          onStepChange={setSummaryStepIdx}
          onContinue={() => {
            setActiveCreatureMove(null);
            setSummaryStepIdx(0);
            setDismissedSummaryYear(view.lastYearSummary!.year);
          }}
        />
      )}

      {/* Floating bottom hand: HD card art, 40% submerged POV, locked while Year Summary is open! */}
      <footer className={`floating-hand-bar ${summaryOpen ? 'behind-summary' : ''}`}>
        <div className={view.yourHand.length > 0 ? 'tt-hand-zone' : 'tt-hand-zone empty'}>
          <div className="tt-hand-fan">
          {view.yourHand.length === 0 ? (
            <div className="tt-empty-hand">
              {view.phase === 'setup'
                ? 'Place your starting tile & warriors to draw your hand'
                : isMyTurn
                  ? 'No cards left. Use Discard All and Pick to end your year.'
                  : `${activePlayerName} is playing…`}
            </div>
          ) : (
            view.yourHand.map((cid, idx) => {
              const c = CARDS[cid];
              if (!c) return null;
              const isUnrest = cid === 'unrest';
              const stoneSelecting = stoneMode !== 'none' && isMyTurn && !summaryOpen;
              const mid = (view.yourHand.length - 1) / 2;
              const angle = Math.max(-4.4, Math.min(4.4, (idx - mid) * 2.2));
              const lift = Math.min(10, Math.abs(idx - mid) * 5);
              return (
                <NordicCard
                  key={`${cid}-${idx}`}
                  card={c}
                  variant="hand"
                  selected={stoneSelecting}
                  style={legacyClient ? undefined : { transform: `translateY(${lift}px) rotate(${angle}deg)` }}
                  disabled={!isMyTurn || summaryOpen || (isUnrest && (stoneMode === 'none' || stoneMode === 'cull'))}
                  onClick={() => {
                    if (summaryOpen) return;
                    if (stoneMode === 'replace') {
                      sendCommand({ type: 'STONE_REPLACE', cardIndex: idx });
                      setStoneMode('none');
                    } else if (stoneMode === 'cull') {
                      sendCommand({ type: 'STONE_CULL', cardIndex: idx });
                      setStoneMode('none');
                    } else {
                      sendCommand({ type: 'PLAY_CARD', cardIndex: idx });
                    }
                  }}
                />
              );
            })
          )}
          </div>
        </div>
      </footer>
    </div>
  );
}
