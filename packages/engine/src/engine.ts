import {
  getWinterUpkeep,
  type ActiveBattle,
  type CardAction,
  type ClanId,
  type CombatDieChoice,
  type ComputedTerritory,
  type DieFace,
  type GameCommand,
  type GameRulesConfig,
  type GameState,
  type PlacedTile,
  type PlayerState,
  type ProjectedGameState,
  type ResourceBag,
} from '@norguard/shared';
import { BUILDINGS, BUILDING_LIST } from './data/buildings.js';
import {
  CARDS,
  CLAN_UPGRADE_CARDS,
  STARTING_DECK_IDS,
  buildAchievementDeck,
  buildDevelopmentDeck,
} from './data/cards.js';
import { CLANS } from './data/clans.js';
import { CREATURES, buildCreatureDeck } from './data/creatures.js';
import { COMBAT_DIE_FACES } from './data/die.js';
import { TILES, buildExploreTileDeck } from './data/tiles.js';
import {
  findTerritoryIdForRegionKey,
  getRegionWorldCenter,
  getValidTilePlacements,
  recomputeTerritories,
  regionKey,
} from './map/territories.js';
import { nextInt, shuffle } from './rng.js';

export interface CreateGamePlayerInput {
  id: string;
  name: string;
  clanId: ClanId;
}

const DEFAULT_CONFIG: GameRulesConfig = {
  combatTieRule: 'defender-wins',
  maxYears: 7,
  creaturesEnabled: true,
  yearOneWinter: true,
  interactiveSetup: false,
};

function clone<T>(value: T): T {
  return structuredClone(value);
}

function addLog(state: GameState, text: string, playerId?: string) {
  state.log.push({
    id: state.nextLogId++,
    year: state.year,
    phase: state.phase,
    text,
    playerId,
  });
}

function getPlayer(state: GameState, playerId: string): PlayerState {
  const p = state.players.find((pl) => pl.id === playerId);
  if (!p) throw new Error(`Player not found: ${playerId}`);
  return p;
}

function getPlayerUnitsOnMap(state: GameState, playerId: string): number {
  let total = 0;
  for (const t of Object.values(state.territories)) {
    total += t.units[playerId] ?? 0;
    total += t.warchief[playerId] ?? 0;
  }
  return total;
}

function getPlayerOccupiedTerritoryIds(state: GameState, playerId: string): string[] {
  return Object.values(state.territories)
    .filter((t) => (t.units[playerId] ?? 0) > 0 || (t.warchief[playerId] ?? 0) > 0)
    .map((t) => t.id);
}

function addUnitsToRegion(
  state: GameState,
  rk: string,
  playerId: string,
  count: number,
  isWarchief = false,
) {
  if (count <= 0) return;
  const map = isWarchief ? state.regionWarchief : state.regionUnits;
  if (!map[rk]) map[rk] = {};
  map[rk]![playerId] = (map[rk]![playerId] ?? 0) + count;
}

function removeUnitsDetailed(
  state: GameState,
  territoryId: string,
  playerId: string,
  count: number,
): { units: number; warchief: number } {
  const t = state.territories[territoryId];
  if (!t || count <= 0) return { units: 0, warchief: 0 };
  let remaining = count;
  let units = 0;
  let warchief = 0;

  // Remove standard warriors first, then warchief if needed
  for (const rk of t.memberRegions) {
    if (remaining <= 0) break;
    const have = state.regionUnits[rk]?.[playerId] ?? 0;
    const take = Math.min(have, remaining);
    if (take > 0) {
      state.regionUnits[rk]![playerId] = have - take;
      if (state.regionUnits[rk]![playerId] === 0) delete state.regionUnits[rk]![playerId];
      remaining -= take;
      units += take;
    }
  }
  for (const rk of t.memberRegions) {
    if (remaining <= 0) break;
    const have = state.regionWarchief[rk]?.[playerId] ?? 0;
    const take = Math.min(have, remaining);
    if (take > 0) {
      state.regionWarchief[rk]![playerId] = have - take;
      if (state.regionWarchief[rk]![playerId] === 0) delete state.regionWarchief[rk]![playerId];
      remaining -= take;
      warchief += take;
    }
  }
  return { units, warchief };
}

function removeUnitsFromTerritory(
  state: GameState,
  territoryId: string,
  playerId: string,
  count: number,
): number {
  const res = removeUnitsDetailed(state, territoryId, playerId, count);
  getPlayer(state, playerId).reserveUnits += res.units;
  return res.units + res.warchief;
}

function getPlayerWarchiefCount(state: GameState, playerId: string): number {
  let total = 0;
  for (const t of Object.values(state.territories)) {
    total += t.warchief[playerId] ?? 0;
  }
  return total;
}

/**
 * Rebuilds the derived Territory graph while remapping buildings & creatures
 * across territory merges using persistent regionKeys.
 */
export function refreshBoard(
  state: GameState,
  creatureRegionHint?: Record<string, string>,
) {
  const creatureAnchors = new Map<string, string>();
  for (const c of state.creatures) {
    const hint = creatureRegionHint?.[c.id];
    if (hint) {
      creatureAnchors.set(c.id, hint);
      continue;
    }
    const prevT = state.territories[c.territoryId];
    if (prevT?.memberRegions[0]) {
      creatureAnchors.set(c.id, prevT.memberRegions[0]);
    }
  }
  const creatureDenAnchors = new Map<string, string>();
  for (const c of state.creatures) {
    const prevDen = state.territories[c.denTerritoryId];
    if (prevDen?.denRegionKey) {
      creatureDenAnchors.set(c.id, prevDen.denRegionKey);
    }
  }

  state.territories = recomputeTerritories(
    state.placedTiles,
    state.regionUnits,
    state.regionWarchief,
    state.buildings,
    state.creatures,
  );

  // Remap buildings to their new merged territory IDs
  for (const b of state.buildings) {
    const tid = findTerritoryIdForRegionKey(state.territories, b.regionKey);
    if (tid) {
      b.territoryId = tid;
      const t = state.territories[tid]!;
      const armies = new Set([...Object.keys(t.units), ...Object.keys(t.warchief)].filter(id => (t.units[id] ?? 0) + (t.warchief[id] ?? 0) > 0));
      if (armies.size <= 1) b.ownerId = armies.values().next().value ?? null;
    }
  }

  // Remap creatures to their new merged territory IDs
  for (const c of state.creatures) {
    const anchor = creatureAnchors.get(c.id);
    if (anchor) {
      const tid = findTerritoryIdForRegionKey(state.territories, anchor);
      if (tid) c.territoryId = tid;
    }
    const denAnchor = creatureDenAnchors.get(c.id);
    if (denAnchor) {
      const dtid = findTerritoryIdForRegionKey(state.territories, denAnchor);
      if (dtid) c.denTerritoryId = dtid;
    }
  }

  // Re-run once so creatureId fields on territories point cleanly after remapping
  state.territories = recomputeTerritories(
    state.placedTiles,
    state.regionUnits,
    state.regionWarchief,
    state.buildings,
    state.creatures,
  );
}

function drawCards(state: GameState, player: PlayerState, count: number) {
  for (let i = 0; i < count; i++) {
    if (player.drawPile.length === 0) {
      if (player.discardPile.length === 0) break;
      const sh = shuffle(player.discardPile, state.rngState);
      state.rngState = sh.nextState;
      player.drawPile = sh.items;
      player.discardPile = [];
    }
    const top = player.drawPile.shift();
    if (top) player.hand.push(top);
  }
}

export function createGame(
  playersInput: CreateGamePlayerInput[],
  seed = 1337,
  configOverride?: Partial<GameRulesConfig>,
): GameState {
  if (playersInput.length < 2 || playersInput.length > 5) {
    throw new Error('Northgard: Uncharted Lands requires 2 to 5 players.');
  }

  const config: GameRulesConfig = { ...DEFAULT_CONFIG, ...configOverride };
  let rngState = seed | 0;

  const players: PlayerState[] = playersInput.map((input, seat) => {
    const startingWithClan = [...STARTING_DECK_IDS, `clan_${input.clanId}`];
    const deckShuffle = shuffle(startingWithClan, rngState);
    rngState = deckShuffle.nextState;
    return {
      id: input.id,
      name: input.name,
      clanId: input.clanId,
      resources: { food: seat < 3 ? 2 : 3, wood: 2, lore: 0 },
      fame: 0,
      reserveUnits: 14,
      drawPile: deckShuffle.items,
      hand: [],
      activeCards: [],
      discardPile: [],
      unrestCount: 0,
      clanUpgradesLeft: [...CLAN_UPGRADE_CARDS[input.clanId]],
      passed: false,
      connected: true,
    };
  });

  const tileDeckSh = shuffle(buildExploreTileDeck(), rngState);
  rngState = tileDeckSh.nextState;
  const developmentDeck: string[] = [];
  const pool = buildDevelopmentDeck();
  for (const tier of ['early', 'advanced'] as const) {
    const years = tier === 'early' ? Math.min(2, config.maxYears - 1) : Math.max(0, config.maxYears - 3);
    const candidates = pool.filter(id => CARDS[id]?.tier === tier);
    if (!candidates.length) throw new Error('Empty development tier.');
    for (let left = years * players.length; left > 0; left -= candidates.length) {
      const batch = shuffle(candidates, rngState);
      rngState = batch.nextState;
      developmentDeck.push(...batch.items.slice(0, left));
    }
  }
  const achDeckSh = shuffle(buildAchievementDeck(), rngState);
  rngState = achDeckSh.nextState;
  const creatureDeckSh = buildCreatureDeck(players.length, rngState);
  rngState = creatureDeckSh.nextState;

  const placedTiles: PlacedTile[] = config.interactiveSetup
    ? [{ tileId: 'tile_start_hub', x: 0, y: 0, rotation: 0 }]
    : [
        { tileId: 'tile_start_hub', x: 0, y: 0, rotation: 0 },
        { tileId: 'tile_den_bear_01', x: 1, y: 0, rotation: 0 },
      ];
  if (!config.interactiveSetup && players.length >= 3) {
    placedTiles.push({ tileId: 'tile_sanctuary_01', x: -1, y: 0, rotation: 0 });
  }
  if (!config.interactiveSetup && players.length >= 4) {
    placedTiles.push({ tileId: 'tile_sanctuary_01', x: 0, y: -1, rotation: 0 });
  }
  if (!config.interactiveSetup && players.length >= 5) {
    placedTiles.push({ tileId: 'tile_sanctuary_01', x: 0, y: 1, rotation: 180 });
  }

  const state: GameState = {
    id: `game_${Math.abs(seed)}`,
    seed,
    rngState,
    config,
    year: 1,
    phase: config.interactiveSetup ? 'setup' : 'start_of_year',
    firstPlayerId: players[0]!.id,
    firstToPassId: null,
    currentPlayerId: players[0]!.id,
    players,
    placedTiles,
    tileDeck: tileDeckSh.items,
    territories: {},
    regionUnits: {},
    regionWarchief: {},
    buildings: [],
    creatures: [],
    creatureDeck: creatureDeckSh.cards,
    creatureDiscardPile: [],
    developmentDeck,
    achievementDeck: achDeckSh.items.slice(0, players.length),
    marketCards: [],
    activeBattle: null,
    pendingPrompt: null,
    activeCardQueue: [],
    setupHands: {},
    setupQueue: config.interactiveSetup ? players.map(p => p.id) : [],
    creaturePhaseQueue: [],
    respawnQueue: [],
    winterQueue: [],
    winnerIds: [],
    winReason: null,
    lastYearSummary: null,
    log: [],
    nextLogId: 1,
    nextEntityId: 1,
  };

  if (config.interactiveSetup) {
    for (const p of players) state.setupHands[p.id] = state.tileDeck.splice(0, 3);
    refreshBoard(state);
    addLog(
      state,
      `Setup begins with 1 center tile (Longship Shore). ${players.length} players establish one outpost each.`,
    );
    promptNextSetupPlayer(state);
    return state;
  }

  // Quick-start mode (used in automated unit tests): seed each player on distinct tiles around Bear Hollow
  const startRegionKeys = [
    regionKey('tile_start_hub', 0, 'A'),
    regionKey('tile_den_bear_01', 1, 'B'),
    regionKey('tile_sanctuary_01', 2, 'A'),
    regionKey('tile_sanctuary_01', 3, 'A'),
    regionKey('tile_sanctuary_01', 4, 'A'),
  ];
  const bearTileDenRk = regionKey('tile_den_bear_01', 1, 'C');

  players.forEach((p, idx) => {
    const startUnits = CLANS[p.clanId].startingUnits;
    addUnitsToRegion(state, startRegionKeys[idx]!, p.id, startUnits);
    p.reserveUnits -= startUnits;
    if (CLANS[p.clanId].hasWarchief) {
      addUnitsToRegion(state, startRegionKeys[idx]!, p.id, 1, true);
    }
  });

  refreshBoard(state);

  // Spawn initial creature on Bear Hollow's Den so players immediately see creatures in play
  if (state.config.creaturesEnabled) {
    spawnCreatureOnDen(state, bearTileDenRk);
  }

  addLog(
    state,
    `Game started with ${players.length} players (${players.map((p) => `${p.name} [${CLANS[p.clanId].name}]`).join(', ')}).`,
  );

  beginStartOfYear(state);
  return state;
}

function setupPlacements(state: GameState, pid: string, id: string) {
  return getValidTilePlacements(state.placedTiles, state.territories, id, pid, state.regionUnits,
    state.regionWarchief, { requirePlayerOpenEdge: false }).filter(placement => {
      const tiles = [...state.placedTiles, placement];
      const territories = recomputeTerritories(tiles, state.regionUnits, state.regionWarchief, state.buildings, state.creatures);
      const keys = new Set(TILES[id]!.regions.map(r => regionKey(id, tiles.length - 1, r.id)));
      return Object.values(territories).some(t => !t.ownerId && t.memberRegions.some(k => keys.has(k)));
    });
}

function promptNextSetupPlayer(state: GameState) {
  const pid = state.setupQueue.shift();
  if (!pid) {
    const deck = shuffle([...state.tileDeck, ...Object.values(state.setupHands).flat()], state.rngState);
    state.tileDeck = deck.items;
    state.rngState = deck.nextState;
    state.setupHands = {};
    beginStartOfYear(state);
    return;
  }
  state.currentPlayerId = pid;
  const hand = state.setupHands[pid]!;
  const choices = [...new Set(hand)].filter(id => setupPlacements(state, pid, id).length);
  if (!choices.length) {
    const index = state.tileDeck.findIndex(id => setupPlacements(state, pid, id).length);
    if (index < 0) {
      addLog(state, 'No legal outpost site remains.');
      promptNextSetupPlayer(state);
      return;
    }
    const replacement = state.tileDeck.splice(index,1)[0]!;
    choices.push(replacement);
    hand.push(replacement);
  }
  const tileId = choices[0]!;
  state.pendingPrompt = { type: 'SETUP_PLACE_TILE', playerId: pid, tileId, choices,
    validPlacements: setupPlacements(state, pid, tileId) };
}

function spawnCreatureOnDen(state: GameState, denRk: string, activateOnArrival = false) {
  if (!state.config.creaturesEnabled) return;
  const tid = findTerritoryIdForRegionKey(state.territories, denRk);
  if (!tid) return;
  if (state.creatures.some(creature => creature.territoryId === tid)) {
    addLog(state, 'The new den did not spawn a creature because this territory already has one.');
    return;
  }
  if (!state.creatureDeck.length && state.creatureDiscardPile?.length) {
    const deck = shuffle(state.creatureDiscardPile, state.rngState);
    state.rngState = deck.nextState;
    state.creatureDeck = deck.items;
    state.creatureDiscardPile = [];
  }
  if (!state.creatureDeck.length) return;
  const kind = state.creatureDeck.shift()!;
  const def = CREATURES[kind];
  const creatureId = `cr_${state.nextEntityId++}`;
  state.creatures.push({
    id: creatureId,
    kind,
    territoryId: tid,
    denTerritoryId: tid,
    movedThisYear: false,
  });
  refreshBoard(state, { [creatureId]: denRk });
  addLog(state, `A ${def.name} (STR ${def.strength}) spawned at the Den!`);

  if (activateOnArrival) resolveArrival(state, creatureId);
}

function resolveArrival(state: GameState, id: string) {
  const c = state.creatures.find(c => c.id === id)!;
  const t = state.territories[c.territoryId]!;
  if (!t.ownerId) return [];
  const def = CREATURES[c.kind];
  if (!def.sharesTerritory) {
    startBattle(state, t.id, t.ownerId, 'creature', id, undefined, true);
  } else if (def.onEnterRemoveUnits) {
    const player = getPlayer(state, t.ownerId);
    const lost = removeUnitsDetailed(state, t.id, player.id, def.onEnterRemoveUnits);
    player.reserveUnits += lost.units;
    refreshBoard(state);
    addLog(state, `${def.name} struck ${player.name} in ${t.name}.`, player.id);
    return [{ playerId: player.id, count: lost.units + lost.warchief }];
  }
  return [];
}

function getPlayerHandSizeBonus(state: GameState, playerId: string): number {
  let bonus = 0;
  for (const b of state.buildings) {
    if (b.ownerId !== playerId) continue;
    bonus += BUILDINGS[b.defId]?.handSizeBonus ?? 0;
  }
  return bonus;
}

function beginStartOfYear(state: GameState) {
  state.phase = 'start_of_year';
  state.firstToPassId = null;
  state.currentPlayerId = state.firstPlayerId;
  state.activeCardQueue = [];
  state.pendingPrompt = null;

  for (const p of state.players) {
    p.passed = false;
    const handBonus = getPlayerHandSizeBonus(state, p.id);
    const drawCount = 4 + handBonus;
    drawCards(state, p, drawCount);
    if (handBonus > 0) {
      addLog(state, `${p.name} draws ${drawCount} cards (+${handBonus} from buildings).`, p.id);
    }
  }

  // The final market uses the achievements reserved at setup.
  state.marketCards = [];
  const sourceDeck = state.year >= state.config.maxYears ? state.achievementDeck : state.developmentDeck;
  for (let i = 0; i < state.players.length; i++) {
    const next = sourceDeck.shift();
    if (next) state.marketCards.push(next);
  }

  addLog(state, `Year ${state.year} begins! Each player draws 4 cards.`);

  state.phase = 'actions';
  state.currentPlayerId = state.firstPlayerId;
}

function advanceTurnOrEndActions(state: GameState) {
  if (state.players.every((p) => p.passed)) {
    beginHarvest(state);
    return;
  }
  const n = state.players.length;
  const curIdx = state.players.findIndex((p) => p.id === state.currentPlayerId);
  for (let offset = 1; offset <= n; offset++) {
    const cand = state.players[(curIdx + offset) % n]!;
    if (!cand.passed) {
      state.currentPlayerId = cand.id;
      return;
    }
  }
}

function getOrderedPlayersFromFirst(state: GameState): PlayerState[] {
  const startIdx = Math.max(
    0,
    state.players.findIndex((p) => p.id === state.firstPlayerId),
  );
  return state.players.map((_, i) => state.players[(startIdx + i) % state.players.length]!);
}

function hasBear(state: GameState, id: string) {
  return state.creatures.some(c => c.territoryId === id && CREATURES[c.kind].blocksExploreMoveOut);
}

function hostileCreatures(state: GameState, id: string) {
  return state.creatures.filter(c => c.territoryId === id && !CREATURES[c.kind].sharesTerritory);
}

function scorched(state: GameState) {
  const key = state.players.find(p => p.clanId === 'snake')?.scorchedRegionKey;
  return key ? findTerritoryIdForRegionKey(state.territories, key) ?? undefined : undefined;
}

function territoryYield(state: GameState, t: ComputedTerritory) {
  const blocked = state.creatures.some(c => c.territoryId === t.id && CREATURES[c.kind].blocksHarvest);
  const resources = blocked ? { food: 0, wood: 0, lore: 0 } : { ...t.resources };
  for (const b of state.buildings) {
    if (b.territoryId !== t.id) continue;
    const gain = BUILDINGS[b.defId]?.harvestResources;
    for (const key of ['food', 'wood', 'lore'] as const) resources[key] += gain?.[key] ?? 0;
  }
  return { blocked, resources };
}

function beginHarvest(state: GameState) {
  state.phase = 'harvest';
  state.lastYearSummary = { year: state.year, players: [], creaturesMoved: [], creatureMoveEvents: [] };
  addLog(state, `--- Harvest Phase (Year ${state.year}) ---`);
  const snake = state.players.find(p => p.clanId === 'snake');
  const t = state.territories[scorched(state) ?? ''];
  if (snake && t?.ownerId && t.ownerId !== snake.id) {
    const { resources } = territoryYield(state, t);
    const targets = (['food','wood','lore'] as const).filter(k => resources[k] > 0);
    if (targets.length) {
      state.pendingPrompt = { type: 'RAID', playerId: snake.id, targets, ownerId: t.ownerId };
      state.currentPlayerId = snake.id;
      return;
    }
  }
  collectHarvest(state);
}

function collectHarvest(state: GameState, raid?: { ownerId: string; resource: keyof ResourceBag }) {
  for (const p of getOrderedPlayersFromFirst(state)) {
    const beforeFood = p.resources.food;
    const beforeWood = p.resources.wood;
    const beforeLore = p.resources.lore;
    const beforeFame = p.fame;

    let gainedFood = 0;
    let gainedWood = 0;
    let gainedLore = 0;
    let gainedFame = 0;
    let closedFame = 0;
    let clanAbilityNote = '';

    for (const t of Object.values(state.territories)) {
      if (t.ownerId !== p.id) continue;

      const { blocked: blockedByWolf, resources } = territoryYield(state, t);
      if (blockedByWolf) {
        addLog(state, `A Wolf already in ${t.name} blocked its terrain yield and Fame during Harvest.`, p.id);
      }
      gainedFood += resources.food;
      gainedWood += resources.wood;
      gainedLore += resources.lore;
      if (t.isClosed && !blockedByWolf) {
        gainedFame += t.closedFame;
        closedFame += t.closedFame;
      }
      if (!blockedByWolf) gainedFame += t.fame;

      for (const b of state.buildings) {
        if (b.territoryId !== t.id || b.ownerId !== p.id) continue;
        const bdef = BUILDINGS[b.defId];
        if (!bdef) continue;
        if (bdef.harvestFame && (bdef.alwaysHarvestFame || t.isClosed)) {
          gainedFame += bdef.harvestFame;
        }
      }
    }

    if (raid) {
      const delta = p.clanId === 'snake' ? 1 : p.id === raid.ownerId ? -1 : 0;
      if (raid.resource === 'food') gainedFood += delta;
      if (raid.resource === 'wood') gainedWood += delta;
      if (raid.resource === 'lore') gainedLore += delta;
      if (delta) clanAbilityNote = `Scorched Earth: ${delta > 0 ? '+' : ''}${delta} ${raid.resource}`;
    }

    p.resources.food += gainedFood;
    p.resources.wood += gainedWood;
    p.resources.lore += gainedLore;
    p.fame += gainedFame;

    state.lastYearSummary!.players.push({
      playerId: p.id,
      name: p.name,
      clanId: p.clanId,
      harvestFood: gainedFood,
      harvestWood: gainedWood,
      harvestLore: gainedLore,
      harvestFame: gainedFame,
      closedFame,
      clanAbilityNote: clanAbilityNote || undefined,
      beforeFood,
      beforeWood,
      beforeLore,
      beforeFame,
      afterHarvestFood: p.resources.food,
      afterHarvestWood: p.resources.wood,
      afterHarvestLore: p.resources.lore,
      afterHarvestFame: p.fame,
      unitsAtWinter: getPlayerUnitsOnMap(state, p.id),
      upkeepFood: 0,
      upkeepWood: 0,
      paidFood: 0,
      paidWood: 0,
      afterWinterFood: p.resources.food,
      afterWinterWood: p.resources.wood,
      tookUnrest: false,
    });

    addLog(
      state,
      `${p.name} harvested +${gainedFood} Food, +${gainedWood} Wood, +${gainedLore} Stone, +${gainedFame} Fame${clanAbilityNote ? ` (${clanAbilityNote})` : ''}.`,
      p.id,
    );
  }

  // Interactive matches pause for trades. Quick-start simulations skip them.
  state.winterQueue = state.config.interactiveSetup ? getOrderedPlayersFromFirst(state).map(p => p.id) : [];
  offerTrade(state);
}

function offerTrade(state: GameState) {
  while (state.winterQueue.length) {
    const playerId = state.winterQueue[0]!;
    const p = getPlayer(state, playerId);
    if (p.resources.food + p.resources.wood + p.resources.lore >= 3) {
      state.currentPlayerId = playerId;
      state.pendingPrompt = { type: 'TRADE', playerId };
      return;
    }
    state.winterQueue.shift();
  }
  state.pendingPrompt = null;
  beginWinter(state);
}

function beginWinter(state: GameState) {
  state.phase = 'winter';
  addLog(state, `--- Winter Phase (Year ${state.year}) ---`);

  if (state.year === 1 && !state.config.yearOneWinter) {
    addLog(state, 'Year 1 Winter exempt by game rules.');
    beginCreaturePhase(state);
    return;
  }

  for (const p of getOrderedPlayersFromFirst(state)) {
    const kaijaCount = p.clanId === 'bear' ? getPlayerWarchiefCount(state, p.id) : 0;
    const unitCount = Math.max(0, getPlayerUnitsOnMap(state, p.id) - kaijaCount);
    const rawUpkeep = getWinterUpkeep(unitCount);
    const upkeep = {
      food: rawUpkeep.food,
      wood: rawUpkeep.wood,
    };
    const paidFood = Math.min(p.resources.food, upkeep.food);
    const paidWood = Math.min(p.resources.wood, upkeep.wood);
    p.resources.food -= paidFood;
    p.resources.wood -= paidWood;

    const missingFood = upkeep.food - paidFood;
    const missingWood = upkeep.wood - paidWood;
    const shortfall = missingFood + missingWood;

    const row = state.lastYearSummary?.players.find((r) => r.playerId === p.id);
    if (row) {
      row.unitsAtWinter = unitCount;
      row.upkeepFood = upkeep.food;
      row.upkeepWood = upkeep.wood;
      row.paidFood = paidFood;
      row.paidWood = paidWood;
      row.afterWinterFood = p.resources.food;
      row.afterWinterWood = p.resources.wood;
      row.tookUnrest = shortfall > 0;
    }

    if (shortfall > 0) {
      // Pay as much as possible, then take Unrest card(s) onto top of draw pile
      if (state.players.reduce((sum, pl) => sum + pl.unrestCount, 0) >= 10) {
        if (row) {
          row.tookUnrest = false;
          row.exhaustedUnrest = true;
        }
        p.fame -= 5;
        if (!p.drawPile.length && p.discardPile.length) {
          const deck = shuffle(p.discardPile, state.rngState);
          state.rngState = deck.nextState;
          p.drawPile = deck.items;
          p.discardPile = [];
        }
        const discarded = p.drawPile.shift();
        if (discarded) p.discardPile.push(discarded);
        addLog(state, `${p.name} lost 5 Fame because the Unrest supply ran out.`, p.id);
        continue;
      }
      p.drawPile.unshift('unrest');
      p.unrestCount += 1;
      addLog(
        state,
        `${p.name} (${unitCount} units) needed ${upkeep.food}F/${upkeep.wood}W, paid ${paidFood}F/${paidWood}W -> took 1 Unrest card (-5 Fame)!`,
        p.id,
      );
    } else if (upkeep.food > 0 || upkeep.wood > 0) {
      addLog(
        state,
        `${p.name} (${unitCount} units) paid Winter upkeep: ${upkeep.food} Food${upkeep.wood > 0 ? `, ${upkeep.wood} Wood` : ''}.`,
        p.id,
      );
    } else {
      addLog(state, `${p.name} (${unitCount} units) owes no Winter upkeep.`, p.id);
    }
  }

  beginCreaturePhase(state);
}

function beginCreaturePhase(state: GameState) {
  state.phase = 'creatures';
  for (const c of state.creatures) c.movedThisYear = false;
  state.creaturePhaseQueue = [
    ...state.creatures.filter(c => c.kind !== 'fallen_valkyrie'),
    ...state.creatures.filter(c => c.kind === 'fallen_valkyrie'),
  ].map(c => c.id);
  if (state.config.creaturesEnabled && state.creaturePhaseQueue.length > 0) {
    addLog(state, `--- Creature Phase (Year ${state.year}) ---`);
  }
  continueCreaturePhase(state);
}

function getCreatureValidDestinations(state: GameState, creatureId: string): {
  playerTargets: string[];
  emptyTargets: string[];
} {
  const c = state.creatures.find((x) => x.id === creatureId);
  if (!c) return { playerTargets: [], emptyTargets: [] };
  const curT = state.territories[c.territoryId];
  if (!curT) return { playerTargets: [], emptyTargets: [] };

  const playerTargets: string[] = [];
  const emptyTargets: string[] = [];

  for (const adj of curT.adjacent) {
    // Creatures IGNORE rough borders, only blocked by impassable borders
    if (adj.border === 'impassable') continue;
    const nt = state.territories[adj.territoryId];
    if (!nt) continue;
    // Never move into a territory that already has another creature
    if (nt.creatureId) continue;

    const hasPlayerUnits =
      Object.values(nt.units).some((n) => n > 0) ||
      Object.values(nt.warchief).some((n) => n > 0);
    if (hasPlayerUnits) playerTargets.push(nt.id);
    else emptyTargets.push(nt.id);
  }
  return { playerTargets, emptyTargets };
}

function applyCreatureArrival(state: GameState, creatureId: string, destinationId: string) {
  const c = state.creatures.find((x) => x.id === creatureId);
  if (!c) return;
  const def = CREATURES[c.kind];
  const fromT = state.territories[c.territoryId];
  const fromTerritoryId = c.territoryId;
  const dest = state.territories[destinationId];
  if (!dest) return;

  // Pick the closest pair of member regions across the shared border so the animation
  // hops directly over the wall instead of flying across unrelated closed pockets!
  let fromCentroid = fromT ? { ...fromT.centroid } : { x: 50, y: 50 };
  let toCentroid = { ...dest.centroid };
  if (fromT) {
    let bestDist = Infinity;
    for (const frk of fromT.memberRegions) {
      const fp = getRegionWorldCenter(state.placedTiles, frk);
      if (!fp) continue;
      for (const trk of dest.memberRegions) {
        const tp = getRegionWorldCenter(state.placedTiles, trk);
        if (!tp) continue;
        const d = Math.hypot(tp.x - fp.x, tp.y - fp.y);
        if (d < bestDist) {
          bestDist = d;
          fromCentroid = fp;
          toCentroid = tp;
        }
      }
    }
  }

  const anchorRk = dest.memberRegions[0];
  c.territoryId = destinationId;
  c.movedThisYear = true;
  refreshBoard(state, anchorRk ? { [c.id]: anchorRk } : undefined);

  const updated = state.territories[c.territoryId];
  if (!updated) return;

  const removedUnits = resolveArrival(state, c.id);
  addLog(state, `${def.name} moved into ${updated.name}.`);
  state.lastYearSummary?.creaturesMoved.push(`${def.name} → ${updated.name}`);

  state.lastYearSummary?.creatureMoveEvents?.push({
    creatureId: c.id,
    kind: c.kind,
    fromTerritoryId,
    toTerritoryId: updated.id,
    fromCentroid,
    toCentroid,
    removedUnits,
  });
}

function continueCreaturePhase(state: GameState) {
  if (!state.config.creaturesEnabled) {
    beginEndOfYear(state);
    return;
  }

  while (state.creaturePhaseQueue.length > 0) {
    const cid = state.creaturePhaseQueue.shift()!;
    const c = state.creatures.find((x) => x.id === cid);
    if (!c) continue;
    const { playerTargets, emptyTargets } = getCreatureValidDestinations(state, cid);
    const pool = playerTargets.length > 0 ? playerTargets : emptyTargets;

    if (pool.length === 0) {
      addLog(state, `${CREATURES[c.kind].name} has no legal move and holds position.`);
      state.lastYearSummary?.creaturesMoved.push(`${CREATURES[c.kind].name} held position (no legal move).`);
      continue;
    }

    const ranked = pool.map(id => {
      const t = state.territories[id]!;
      const buildings = state.buildings.filter(b => b.territoryId === id);
      const scores = {
        units: [...Object.values(t.units), ...Object.values(t.warchief)].reduce((a,b) => a+b, 0),
        buildings: buildings.reduce((n,b) => n + (b.size === 'large' ? 3 : 1), 0),
        resources: Object.values(territoryYield(state,t).resources).reduce((a,b) => a+b,0),
      };
      return { id, scores };
    });
    ranked.sort((a,b) => {
      for (const key of CREATURES[c.kind].movementPriority) {
        const diff = b.scores[key] - a.scores[key];
        if (diff) return diff;
      }
      return a.id.localeCompare(b.id);
    });
    applyCreatureArrival(state, cid, ranked[0]!.id);
    if (state.activeBattle) return;
  }

  beginEndOfYear(state);
}

function beginEndOfYear(state: GameState) {
  state.phase = 'end_of_year';
  addLog(state, `--- End of Year ${state.year} ---`);

  // Move all active/hand cards to discard
  for (const p of state.players) {
    p.discardPile.push(...p.activeCards, ...p.hand);
    p.activeCards = [];
    p.hand = [];
  }

  // First-to-pass becomes next Year's First Player
  if (state.firstToPassId) {
    state.firstPlayerId = state.firstToPassId;
  }

  if (checkVictory(state)) return;

  // Safety net: any player with 0 units gets 3 units on a neutral territory
  state.respawnQueue = state.players
    .filter((p) => getPlayerUnitsOnMap(state, p.id) === 0 && p.reserveUnits > 0)
    .map((p) => p.id);

  continueRespawnQueue(state);
}

function placeRespawnFrontier(state: GameState, playerId: string, placement: PlacedTile) {
  state.tileDeck.splice(state.tileDeck.indexOf(placement.tileId), 1);
  const placedIndex = state.placedTiles.length;
  state.placedTiles.push(placement);
  refreshBoard(state);
  for (const region of TILES[placement.tileId]!.regions) {
    if (region.den) spawnCreatureOnDen(state, regionKey(placement.tileId, placedIndex, region.id));
  }
  state.respawnQueue.unshift(playerId);
}

function continueRespawnQueue(state: GameState) {
  while (state.respawnQueue.length > 0) {
    const pid = state.respawnQueue.shift()!;
    const neutralIds = Object.values(state.territories)
      .filter((t) => !t.ownerId && !hostileCreatures(state, t.id).length)
      .map((t) => t.id);
    if (neutralIds.length === 0) {
      // Open a legal frontier instead of placing opposing armies together.
      const idx = state.tileDeck.findIndex(id => setupPlacements(state, pid, id).length > 0);
      if (idx < 0) {
        addLog(state, 'No safe site remains. Reinforcements stay in reserve.', pid);
        continue;
      }
      const tileId = state.tileDeck[idx]!;
      const validPlacements = setupPlacements(state, pid, tileId);
      if (state.config.interactiveSetup) {
        state.pendingPrompt = { type: 'PLACE_TILE', respawn: true, playerId: pid, tileId, validPlacements };
        state.currentPlayerId = pid;
        return;
      }
      placeRespawnFrontier(state, pid, validPlacements[0]!);
      continue;
    }
    state.pendingPrompt = {
      type: 'RESPAWN_UNITS',
      playerId: pid,
      amount: Math.min(3, getPlayer(state, pid).reserveUnits),
      validTerritoryIds: neutralIds,
    };
    state.currentPlayerId = pid;
    return;
  }

  state.year++;
  beginStartOfYear(state);
}

export function computeFinalFame(state: GameState, player: PlayerState): number {
  const allCards = [...player.drawPile, ...player.hand, ...player.activeCards, ...player.discardPile];
  let cardFame = 0;
  const unitsOnMap = getPlayerUnitsOnMap(state, player.id);
  const ownedTerrs = Object.values(state.territories).filter(
    (t) => (t.units[player.id] ?? 0) > 0 || (t.warchief[player.id] ?? 0) > 0,
  );
  const closedTerrs = ownedTerrs.filter((t) => t.isClosed);
  const largeBlds = state.buildings.filter((b) => b.ownerId === player.id && b.size === 'large').length;

  for (const cid of allCards) {
    if (cid === 'ach_conqueror') cardFame += unitsOnMap;
    else if (cid === 'ach_builder') cardFame += largeBlds * 3;
    else if (cid === 'ach_skald') cardFame += Math.floor(player.resources.lore / 2);
    else if (cid === 'ach_voyager') cardFame += ownedTerrs.length;
    else if (cid === 'ach_warden') cardFame += Math.floor(player.resources.food / 2);
    else if (cid === 'ach_slayer') cardFame += Math.floor(player.resources.wood / 2);
    else if (cid === 'ach_high_king') cardFame += closedTerrs.length * 3;
    else cardFame += CARDS[cid]?.endGameFame ?? 0;
  }
  // End-game resources score collectively: any three remaining Food, Wood,
  // and/or Lore tokens are worth one Fame. They need not be the same type.
  const resourceFame = Math.floor(
    (player.resources.food + player.resources.wood + player.resources.lore) / 3,
  );
  return player.fame + cardFame + resourceFame;
}

function checkVictory(state: GameState) {
  // The 10-year variant disables domination; it can only end on final Fame.
  const domWinners = state.config.maxYears === 10 ? [] : state.players.filter((p) => {
    const closedWithLarge = Object.values(state.territories).filter((t) => {
      if (!t.isClosed || t.ownerId !== p.id) return false;
      return state.buildings.some(
        (b) => b.territoryId === t.id && b.ownerId === p.id && b.size === 'large',
      );
    });
    return closedWithLarge.length >= 3;
  });

  if (domWinners.length > 0) {
    state.phase = 'game_over';
    state.winnerIds = domWinners.map((p) => p.id);
    state.winReason = 'domination';
    state.pendingPrompt = null;
    addLog(
      state,
      `Domination Victory! ${domWinners.map((p) => p.name).join(' & ')} control 3 closed territories with Large Buildings!`,
    );
    return true;
  }

  // Final-year Fame and its three official tie-breakers.
  if (state.year >= state.config.maxYears) {
    const scored = state.players.map((p) => {
      const fame = computeFinalFame(state, p);
      const territoriesControlled = Object.values(state.territories).filter(
        (t) => t.ownerId === p.id,
      ).length;
      const unitsOnMap = getPlayerUnitsOnMap(state, p.id);
      const buildingsOwned = state.buildings.filter((b) => b.ownerId === p.id).length;
      return {
        player: p,
        fame,
        territoriesControlled,
        unitsOnMap,
        buildingsOwned,
      };
    });

    const compareScores = (a: (typeof scored)[number], b: (typeof scored)[number]) =>
      b.fame - a.fame ||
      b.territoriesControlled - a.territoriesControlled ||
      b.unitsOnMap - a.unitsOnMap ||
      b.buildingsOwned - a.buildingsOwned;

    scored.sort(compareScores);
    const top = scored[0]!;
    const winners = scored
      .filter((s) => compareScores(s, top) === 0)
      .map((s) => s.player.id);

    state.phase = 'game_over';
    state.winnerIds = winners;
    state.winReason = 'fame';
    state.pendingPrompt = null;
    addLog(
      state,
      `Year ${state.config.maxYears} complete! Final standings: ${scored.map((s) => `${s.player.name}: ${s.fame}★ (${s.territoriesControlled}t/${s.unitsOnMap}u/${s.buildingsOwned}b)`).join(', ')}.`,
    );
    return true;
  }

  return false;
}

function getBuildOptions(state: GameState, playerId: string) {
  const player = getPlayer(state, playerId);
  const options: Array<{
    territoryId: string;
    regionKey: string;
    slotType: 'small' | 'small-stone' | 'large';
    buildingIds: string[];
    unavailableBuildings: Record<string, string>;
  }> = [];

  const remaining = new Map(BUILDING_LIST.map(building => [
    building.id,
    (building.size === 'small' ? 2 : 1) * state.players.length,
  ]));
  for (const building of state.buildings) {
    remaining.set(building.defId, (remaining.get(building.defId) ?? 0) - 1);
  }

  for (const t of Object.values(state.territories)) {
    if (t.ownerId !== playerId || hasBear(state, t.id)) continue;
    for (const slot of t.slots) {
      if (slot.buildingId) continue;
      const eligible: string[] = [];
      const unavailableBuildings: Record<string, string> = {};
      for (const building of BUILDING_LIST) {
        if (slot.type === 'large' ? building.size !== 'large' : building.size !== 'small') continue;
        if (building.requiresStone && slot.type !== 'small-stone') continue;
        if (state.buildings.some(existing => existing.defId === building.id && t.memberRegions.includes(existing.regionKey))) {
          unavailableBuildings[building.id] = 'Already built in this territory';
        } else if ((remaining.get(building.id) ?? 0) <= 0) {
          unavailableBuildings[building.id] = 'Shared supply exhausted';
        } else if (player.resources.wood < building.woodCost) {
          unavailableBuildings[building.id] = 'Not enough Wood';
        } else {
          eligible.push(building.id);
        }
      }
      if (eligible.length > 0) {
        options.push({
          territoryId: t.id,
          regionKey: slot.regionKey,
          slotType: slot.type,
          buildingIds: eligible,
          unavailableBuildings,
        });
      }
    }
  }
  return options;
}

function getMovePairs(state: GameState, playerId: string, movementPoints = Number.POSITIVE_INFINITY) {
  const pairs: Array<{
    fromId: string;
    toId: string;
    border: 'normal' | 'rough' | 'impassable';
    maxUnits: number;
    destinationRegionKey?: string;
  }> = [];
  for (const t of Object.values(state.territories)) {
    const unitCount = (t.units[playerId] ?? 0) + (t.warchief[playerId] ?? 0);
    if (unitCount <= 0 || hasBear(state, t.id)) continue;
    for (const adj of t.adjacent) {
      if (adj.border === 'impassable') continue;
      // Normal borders cost one Move icon; rough borders cost two.
      if ((adj.border === 'rough' ? 2 : 1) > movementPoints) continue;
      const owner = state.territories[adj.territoryId]?.ownerId;
      const maxUnits = owner && owner !== playerId ? t.units[playerId] ?? 0 : unitCount;
      if (!maxUnits || hostileCreatures(state, adj.territoryId).length > 1) continue;
      pairs.push({
        fromId: t.id,
        toId: adj.territoryId,
        border: adj.border,
        maxUnits,
        destinationRegionKey: adj.destinationRegionKey,
      });
    }
  }
  return pairs;
}

function continueActiveCardQueue(state: GameState, playerId: string) {
  while (state.activeCardQueue.length > 0) {
    const action: CardAction = state.activeCardQueue.shift()!;
    const player = getPlayer(state, playerId);

    if (action.type === 'gain_resource' && action.resource) {
      const amt = action.value ?? 1;
      player.resources[action.resource] += amt;
      addLog(state, `${player.name} gained +${amt} ${action.resource}.`, playerId);
      continue;
    }

    if (action.type === 'wild') {
      state.pendingPrompt = {
        type: 'CHOOSE_WILD',
        playerId,
        options: ['explore', 'recruit', 'move', 'build', 'food'],
      };
      return;
    }

    if (action.type === 'gain_fame') {
      const amt = action.value ?? 1;
      player.fame += amt;
      addLog(state, `${player.name} gained +${amt} Fame.`, playerId);
      continue;
    }

    if (action.type === 'explore') {
      if (state.tileDeck.length === 0) {
        addLog(state, `Explore failed: the 35-tile map deck is completely exhausted.`, playerId);
        continue;
      }
      // Scan through the entire tile deck so an unplaceable top tile NEVER skips the player's Explore turn!
      let chosenTileId: string | null = null;
      let chosenValid: PlacedTile[] = [];
      for (let i = 0; i < state.tileDeck.length; i++) {
        const candidateId = state.tileDeck[i]!;
        const v = getValidTilePlacements(
          state.placedTiles,
          state.territories,
          candidateId,
          playerId,
          state.regionUnits,
          state.regionWarchief,
          { blockedSources: new Set(state.creatures.filter(c => c.kind === 'brown_bear').map(c => c.territoryId)) },
        );
        if (v.length > 0) {
          chosenTileId = candidateId;
          chosenValid = v;
          state.tileDeck.splice(i, 1);
          break;
        }
      }
      if (!chosenTileId) {
        const hasOpenTerritory = Object.values(state.territories).some(
          (t) =>
            !t.isClosed &&
            ((t.units[playerId] ?? 0) > 0 || (t.warchief[playerId] ?? 0) > 0),
        );
        addLog(
          state,
          hasOpenTerritory
            ? `Explore skipped: ${state.tileDeck.length} tile(s) remain in deck, but none have a legal border-matching placement on your open territories.`
            : `Explore skipped: all territories you occupy are closed (you must occupy an open territory to Explore).`,
          playerId,
        );
        continue;
      }
      state.pendingPrompt = {
        type: 'PLACE_TILE',
        playerId,
        tileId: chosenTileId,
        validPlacements: chosenValid,
      };
      return;
    }

    if (action.type === 'recruit') {
      const amount = action.value ?? 1;
      let validTerritoryIds = getPlayerOccupiedTerritoryIds(state, playerId);
      if (action.allowNeutralRecruit) {
        const neutralTerritories = Object.values(state.territories)
          .filter((t) => t.ownerId === null)
          .map((t) => t.id);
        validTerritoryIds = [...new Set([...validTerritoryIds, ...neutralTerritories])];
      }
      // Core rule: if a player has no units on the map, their Recruit action
      // may start them again in any neutral territory.
      if (validTerritoryIds.length === 0) {
        validTerritoryIds = Object.values(state.territories)
          .filter((t) => t.ownerId === null)
          .map((t) => t.id);
      }
      validTerritoryIds = validTerritoryIds.filter(id => !hasBear(state,id) && !hostileCreatures(state,id).length);
      if (player.reserveUnits <= 0) {
        addLog(state, `${player.name} cannot recruit because no warriors remain in reserve.`, playerId);
        continue;
      }
      if (validTerritoryIds.length === 0) {
        addLog(state, `${player.name} cannot recruit because there is no eligible territory free of Brown Bears and hostile creatures.`, playerId);
        continue;
      }
      state.pendingPrompt = {
        type: 'CHOOSE_RECRUIT',
        playerId,
        amount,
        validTerritoryIds,
      };
      return;
    }

    if (action.type === 'scorch') {
      const markedTerritory = scorched(state);
      const targets = new Set<string>();
      for (const id of getPlayerOccupiedTerritoryIds(state, playerId)) {
        for (const adj of state.territories[id]!.adjacent) {
          if (adj.border !== 'impassable' && adj.territoryId !== markedTerritory &&
              state.territories[adj.territoryId]?.ownerId !== playerId) targets.add(adj.territoryId);
        }
      }
      if (!targets.size) continue;
      state.pendingPrompt = { type: 'SCORCH', playerId, targets: [...targets] };
      return;
    }

    if (action.type === 'hunt') {
      const targets = state.creatures.filter(c => (!action.targets || action.targets.includes(c.id)) && CREATURES[c.kind].sharesTerritory && state.territories[c.territoryId]?.ownerId === playerId).map(c => c.id);
      if (!targets.length) continue;
      state.pendingPrompt = { type: 'HUNT', playerId, targets };
      return;
    }

    if (action.type === 'move') {
      if (state.activeCardQueue[0]?.type !== 'hunt') state.activeCardQueue.unshift({ type: 'hunt', label: 'Challenge creatures' });
      const movesLeft = action.value ?? 1;
      const pairs = getMovePairs(state, playerId, movesLeft);
      if (pairs.length === 0) {
        addLog(state, `${player.name} has no legal moves.`, playerId);
        continue;
      }
      state.pendingPrompt = {
        type: 'CHOOSE_MOVE',
        playerId,
        movesLeft,
        validPairs: pairs,
      };
      return;
    }

    if (action.type === 'build') {
      const opts = getBuildOptions(state, playerId);
      if (opts.length === 0) {
        addLog(state, `${player.name} has no eligible build slots or Wood.`, playerId);
        continue;
      }
      state.pendingPrompt = {
        type: 'CHOOSE_BUILD',
        playerId,
        validOptions: opts,
      };
      return;
    }
  }

  state.pendingPrompt = null;
  const lastPlayedId = getPlayer(state, playerId).activeCards.at(-1);
  const lastCard = lastPlayedId ? CARDS[lastPlayedId] : null;
  // Flash (⚡ Quick) cards let you immediately play another card on the same turn!
  if (lastCard?.flash && getPlayer(state, playerId).hand.some((c) => c !== 'unrest') && !getPlayer(state, playerId).passed) {
    addLog(state, `${getPlayer(state, playerId).name} may play another card (⚡ Quick)!`, playerId);
    state.currentPlayerId = playerId;
    return;
  }
  advanceTurnOrEndActions(state);
}

function getDefenseBonus(state: GameState, territoryId: string, playerId: string): number {
  let bonus = 0;
  for (const b of state.buildings) {
    if (b.territoryId === territoryId && b.ownerId === playerId) {
      bonus += BUILDINGS[b.defId]?.combatDefenseBonus ?? 0;
    }
  }
  return bonus;
}

function startBattle(
  state: GameState,
  territoryId: string,
  attackerId: string,
  defenderId: string | 'creature',
  creatureId?: string,
  reinforcementFromId?: string,
  creatureAttacks = false,
) {
  const t = state.territories[territoryId]!;
  const attackerUnits = t.units[attackerId] ?? 0;
  const attackerWarchief = t.warchief[attackerId] ?? 0;

  let defenderUnits = 0;
  let defenderWarchief = 0;
  let defenderBonus = 0;

  if (defenderId === 'creature' && creatureId) {
    const cr = state.creatures.find((c) => c.id === creatureId)!;
    defenderBonus = CREATURES[cr.kind].strength;
  } else if (defenderId !== 'creature') {
    defenderUnits = t.units[defenderId] ?? 0;
    defenderWarchief = t.warchief[defenderId] ?? 0;
    defenderBonus = getDefenseBonus(state, territoryId, defenderId);
    if (getPlayer(state, defenderId).clanId === 'snake' && scorched(state) === territoryId) defenderBonus++;
  }

  const attPlayer = getPlayer(state, attackerId);
  const snakeBonus = attPlayer.clanId === 'snake' && scorched(state) === territoryId ? 1 : 0;
  const maxUnits = attackerUnits + (reinforcementFromId ? state.territories[reinforcementFromId]?.units[attackerId] ?? 0 : 0);
  const battle: ActiveBattle = {
    id: `bat_${state.nextEntityId++}`,
    territoryId,
    attackerId,
    defenderId,
    creatureId,
    creatureKind: state.creatures.find(c => c.id === creatureId)?.kind,
    attackerUnits,
    attackerReinforcementFromId: reinforcementFromId,
    attackerMaxUnits: maxUnits,
    creatureAttacks,
    resumePlayerId: state.currentPlayerId,
    defenderUnits,
    attackerWarchief,
    defenderWarchief,
    attackerFoodSpent: 0,
    defenderFoodSpent: 0,
    attackerBonus: snakeBonus + (creatureAttacks ? getDefenseBonus(state, territoryId, attackerId) : 0),
    defenderBonus,
    stage: 'attacker_food',
    log: [
      creatureAttacks ? `Fallen Valkyrie attacks ${attPlayer.name}!` : `Battle triggered! ${attPlayer.name} attacks ${
        defenderId === 'creature'
          ? CREATURES[state.creatures.find((c) => c.id === creatureId)!.kind].name
          : getPlayer(state, defenderId).name
      }.`,
    ],
  };

  state.activeBattle = battle;
  const att = getPlayer(state, attackerId);
  const maxFood = Math.min(att.resources.food, maxUnits + attackerWarchief);
  state.pendingPrompt = {
    type: 'COMBAT_FOOD',
    playerId: attackerId,
    battleId: battle.id,
    role: 'attacker',
    maxFood,
    maxUnits,
  };
  state.currentPlayerId = attackerId;
  addLog(state, battle.log[0]!, attackerId);
}

function rollCombatDie(state: GameState): DieFace {
  const r = nextInt(state.rngState, COMBAT_DIE_FACES.length);
  state.rngState = r.nextState;
  return COMBAT_DIE_FACES[r.value]!;
}

function advanceBattleAfterAttackerChoice(state: GameState) {
  const b = state.activeBattle!;
  const face = b.defenderDieFace ?? rollCombatDie(state);
  b.defenderDieFace = face;
  if (b.defenderId === 'creature') {
    const cr = state.creatures.find((c) => c.id === b.creatureId);
    const cname = cr ? CREATURES[cr.kind].name : 'Creature';
    b.log.push(`${cname} rolled: ${face.label}.`);
    // Creatures always take the axe on a hybrid face.
    if (face.hybrid) {
      b.defenderDieChoice = { axes: 1, skulls: 0 };
      b.log.push(`${cname} chose 1 Axe (+1 STR).`);
    } else {
      b.defenderDieChoice = { axes: face.axes, skulls: face.skulls };
    }
    resolveBattleOutcome(state);
    return;
  }
  const def = getPlayer(state, b.defenderId);
  b.log.push(`${def.name} rolled: ${face.label}.`);
  if (face.hybrid) {
    b.stage = 'defender_die_choice';
    state.pendingPrompt = {
      type: 'CHOOSE_DIE_FACE',
      playerId: b.defenderId,
      battleId: b.id,
      role: 'defender',
      face,
    };
    state.currentPlayerId = b.defenderId;
    return;
  }
  b.defenderDieChoice = { axes: face.axes, skulls: face.skulls };
  resolveBattleOutcome(state);
}

function transferBuildingsOwnership(state: GameState, territoryId: string, newOwnerId: string | null) {
  for (const b of state.buildings) {
    if (b.territoryId === territoryId) {
      b.ownerId = newOwnerId;
    }
  }
}

function getValidRetreatTerritories(
  state: GameState,
  fromTerritoryId: string,
  playerId: string,
): string[] {
  const t = state.territories[fromTerritoryId];
  if (!t) return [];
  const valid: string[] = [];
  for (const adj of t.adjacent) {
    if (adj.border === 'impassable') continue;
    const nt = state.territories[adj.territoryId];
    if (!nt) continue;
    if (hostileCreatures(state, nt.id).length) continue;
    const enemyPresent =
      Object.keys(nt.units).some((pid) => pid !== playerId && (nt.units[pid] ?? 0) > 0) ||
      Object.keys(nt.warchief).some((pid) => pid !== playerId && (nt.warchief[pid] ?? 0) > 0);
    if (!enemyPresent) valid.push(nt.id);
  }
  return [...new Set(valid)];
}

function resolveBattleOutcome(state: GameState) {
  const b = state.activeBattle!;
  b.stage = 'casualties';

  const att = getPlayer(state, b.attackerId);
  const attSkulls = b.defenderId === 'creature' ? 0 : b.attackerDieChoice?.skulls ?? 0;
  const attAxes = b.attackerDieChoice?.axes ?? 0;
  const towers = state.buildings.reduce((n, building) =>
    building.territoryId === b.territoryId && building.ownerId === b.defenderId
      ? n + (BUILDINGS[building.defId]?.defenseSkulls ?? 0) : n, 0);
  const defSkulls = (b.defenderDieChoice?.skulls ?? 0) + towers;
  const defAxes = b.defenderDieChoice?.axes ?? 0;

  // Apply skull casualties FIRST (official IRL Northgard rules!)
  b.attackerSkullsDealt = attSkulls;
  b.defenderSkullsDealt = defSkulls;
  let attLost = 0;
  let defLost = 0;
  if (defSkulls > 0) {
    attLost = removeUnitsFromTerritory(state, b.territoryId, b.attackerId, defSkulls);
    b.log.push(`${att.name} lost ${attLost} unit(s) to Skull casualties.`);
  }
  if (b.defenderId !== 'creature' && attSkulls > 0) {
    const def = getPlayer(state, b.defenderId);
    defLost = removeUnitsFromTerritory(state, b.territoryId, b.defenderId, attSkulls);
    b.log.push(`${def.name} lost ${defLost} unit(s) to Skull casualties.`);
  }
  b.attackerUnitsLost = attLost;
  b.defenderUnitsLost = defLost;

  refreshBoard(state);
  const t = state.territories[b.territoryId]!;
  const attAliveUnits = t.units[b.attackerId] ?? 0;
  const attAliveChiefs = t.warchief[b.attackerId] ?? 0;
  const attAlive = attAliveUnits + attAliveChiefs;
  const defAliveUnits = b.defenderId === 'creature' ? 0 : (t.units[b.defenderId] ?? 0);
  const defAliveChiefs = b.defenderId === 'creature' ? 0 : (t.warchief[b.defenderId] ?? 0);
  const defAlive = b.defenderId === 'creature' ? 1 : defAliveUnits + defAliveChiefs;

  // Official IRL Northgard combat: surviving units count AFTER Skull casualties!
  b.attackerTotal =
    attAliveUnits + attAliveChiefs * 2 + b.attackerFoodSpent + b.attackerBonus + attAxes;
  b.defenderTotal =
    defAliveUnits + defAliveChiefs * 2 + b.defenderFoodSpent + b.defenderBonus + defAxes;

  b.log.push(`Totals: Attacker ${b.attackerTotal} vs Defender ${b.defenderTotal}.`);
  const defName =
    b.defenderId === 'creature'
      ? CREATURES[state.creatures.find((c) => c.id === b.creatureId)!.kind].name
      : getPlayer(state, b.defenderId).name;
  addLog(
    state,
    `Battle roll: ${att.name} (${b.attackerDieFace?.label ?? '-'}) = ${b.attackerTotal} vs ${defName} (${b.defenderDieFace?.label ?? 'fixed'}) = ${b.defenderTotal}${b.attackerTotal === b.defenderTotal ? ': TIE goes to defender!' : ''}.`,
  );

  // Check immediate casualty wipes first
  if (attAlive === 0 && defAlive === 0) {
    // Both wiped: no army remains; buildings and creatures stay
    b.winner = 'defender'; // Official rule: tie goes to defender
    b.stage = 'resolved';
    b.log.push('All units fell in battle: territory now has no army (buildings remain).');
    addLog(state, b.log[b.log.length - 1]!);
    finishBattle(state);
    return;
  }

  if (attAlive === 0) {
    b.winner = b.defenderId === 'creature' ? 'creature' : 'defender';
    b.stage = 'resolved';
    addLog(state, `${att.name} lost all attacking units!`);
    finishBattle(state);
    return;
  }

  if (b.defenderId !== 'creature' && defAlive === 0) {
    b.winner = 'attacker';
    transferBuildingsOwnership(state, b.territoryId, b.attackerId);
    b.stage = 'resolved';
    addLog(state, `${att.name} cleared the defending army and captured the territory!`, att.id);
    finishBattle(state);
    return;
  }

  // Official rulebook: TIES GO TO THE DEFENDER!
  const attackerWins = b.attackerTotal > b.defenderTotal || (b.creatureAttacks === true && b.attackerTotal === b.defenderTotal);
  b.winner = attackerWins ? 'attacker' : b.defenderId === 'creature' ? 'creature' : 'defender';

  if (b.defenderId === 'creature' && attackerWins) {
    const crIdx = state.creatures.findIndex((c) => c.id === b.creatureId);
    if (crIdx >= 0) {
      const cr = state.creatures[crIdx]!;
      const cdef = CREATURES[cr.kind];
      state.creatures.splice(crIdx, 1);
      (state.creatureDiscardPile ??= []).push(cr.kind);
      b.creatureFameAwarded = cdef.fameReward;
      att.fame += b.creatureFameAwarded;
      if (cdef.resourceReward) {
        att.resources.food += cdef.resourceReward.food ?? 0;
        att.resources.wood += cdef.resourceReward.wood ?? 0;
        att.resources.lore += cdef.resourceReward.lore ?? 0;
      }
      refreshBoard(state);
      addLog(state, `${att.name} slew the ${cdef.name}! (+${cdef.fameReward} Fame)`, att.id);
    }
    b.stage = 'resolved';
    finishBattle(state);
    return;
  }

  if (b.defenderId === 'creature' && !hostileCreatures(state,t.id).length) {
    finishBattle(state);
    return;
  }

  const loserId = attackerWins ? (b.defenderId as string) : b.attackerId;
  const surviving =
    (t.units[loserId] ?? 0) + (t.warchief[loserId] ?? 0);
  const retreatOptions = getValidRetreatTerritories(state, b.territoryId, loserId);

  if (attackerWins && b.defenderId !== 'creature') {
    transferBuildingsOwnership(state, b.territoryId, b.attackerId);
  }

  if (retreatOptions.length === 0) {
    const lost = removeUnitsFromTerritory(state, b.territoryId, loserId, surviving);
    refreshBoard(state);
    b.noRetreatLosses = lost;
    b.log.push(`${getPlayer(state, loserId).name} had no legal retreat: lost ${lost} unit(s).`);
    addLog(state, b.log[b.log.length - 1]!, loserId);
    b.stage = 'resolved';
    finishBattle(state);
    return;
  }

  if (retreatOptions.length === 1) {
    executeRetreat(state, b.territoryId, loserId, retreatOptions[0]!);
    b.stage = 'resolved';
    finishBattle(state);
    return;
  }

  b.stage = 'retreat';
  state.pendingPrompt = {
    type: 'CHOOSE_RETREAT',
    playerId: loserId,
    battleId: b.id,
    validTerritoryIds: retreatOptions,
    survivingUnits: surviving,
  };
  state.currentPlayerId = loserId;
}

function executeRetreat(
  state: GameState,
  fromId: string,
  playerId: string,
  toId: string,
  count = Infinity,
) {
  const toT = state.territories[toId]!;
  const { units, warchief: chiefs } = removeUnitsDetailed(state, fromId, playerId, count);
  const destRk = toT.memberRegions[0]!;
  if (units > 0) addUnitsToRegion(state, destRk, playerId, units, false);
  if (chiefs > 0) addUnitsToRegion(state, destRk, playerId, chiefs, true);
  refreshBoard(state);
  const message = `${getPlayer(state, playerId).name} retreated ${units + chiefs} unit(s) to ${toT.name}.`;
  state.activeBattle?.log.push(message);
  addLog(state, message, playerId);
}

function finishBattle(state: GameState) {
  const b = state.activeBattle!;
  b.stage = 'resolved';
  if (b.winner === 'attacker' && !b.creatureAttacks) {
    const player = getPlayer(state, b.attackerId);
    if (player.clanId === 'wolf') player.resources.food++;
    if (player.clanId === 'stag' && b.defenderId !== 'creature') player.fame++;
  }
  // Keep battle visible with both dice, clash cloud & winner banner until acknowledged!
  state.pendingPrompt = {
    type: 'BATTLE_RESULT',
    playerId: b.attackerId,
    battleId: b.id,
  };
  state.currentPlayerId = b.attackerId;
}

/** Pure state transition: validates & executes a player command on a cloned GameState. */
export function dispatchCommand(currentState: GameState, command: GameCommand): GameState {
  const state = clone(currentState);

  if (state.phase === 'game_over') {
    throw new Error('Game is already over.');
  }

  const prompt = state.pendingPrompt;

  if (prompt) {
    if (command.playerId !== prompt.playerId) {
      throw new Error(`Waiting for ${prompt.playerId} (${prompt.type}).`);
    }

    switch (prompt.type) {
      case 'TRADE': {
        if (command.type === 'SKIP_ACTION') state.winterQueue.shift();
        else {
          if (command.type !== 'TRADE' || !Array.isArray(command.give) || command.give.length !== 3 ||
              ![...command.give, command.receive].every(k => ['food','wood','lore'].includes(k))) throw new Error('Invalid trade.');
          const p = getPlayer(state, command.playerId);
          for (const k of command.give) {
            if (p.resources[k] < 1) throw new Error('Insufficient resources.');
            p.resources[k]--;
          }
          p.resources[command.receive]++;
          const row = state.lastYearSummary?.players.find(r => r.playerId === p.id);
          if (row) {
            row.afterHarvestFood = p.resources.food;
            row.afterHarvestWood = p.resources.wood;
            row.afterHarvestLore = p.resources.lore;
          }
          addLog(state, `${p.name} traded three resources for one ${command.receive}.`, p.id);
        }
        offerTrade(state);
        return state;
      }
      case 'RAID': {
        state.pendingPrompt = null;
        if (command.type === 'SKIP_ACTION') collectHarvest(state);
        else if (command.type === 'RAID' && prompt.targets.includes(command.target)) {
          collectHarvest(state, { ownerId: prompt.ownerId, resource: command.target });
        } else throw new Error('Invalid harvest choice.');
        return state;
      }
      case 'HUNT':
      case 'SCORCH': {
        state.pendingPrompt = null;
        if (command.type !== 'SKIP_ACTION') {
          if (command.type !== prompt.type || !prompt.targets.includes(command.target)) throw new Error('Invalid target.');
          if (command.type === 'HUNT') {
            const c = state.creatures.find(c => c.id === command.target)!;
            const targets = prompt.targets.filter(id => state.creatures.find(x => x.id === id)?.territoryId !== c.territoryId);
            if (targets.length) state.activeCardQueue.unshift({ type: 'hunt', label: 'Challenge creatures', targets });
            startBattle(state, c.territoryId, command.playerId, 'creature', c.id);
            return state;
          }
          const t = state.territories[command.target]!;
          getPlayer(state, command.playerId).scorchedRegionKey = t.memberRegions[0];
          addLog(state, `Scorched Earth marked ${t.name}.`, command.playerId);
        }
        continueActiveCardQueue(state, command.playerId);
        return state;
      }
      case 'SETUP_PLACE_TILE': {
        if (command.type === 'SELECT_TILE') {
          if (!prompt.choices.includes(command.tileId)) throw new Error('Tile not offered.');
          prompt.tileId = command.tileId;
          prompt.validPlacements = setupPlacements(state, command.playerId, command.tileId);
          return state;
        }
        if (command.type !== 'SETUP_PLACE_TILE') throw new Error('Expected SETUP_PLACE_TILE command.');
        const isLegal = prompt.validPlacements.some(
          (vp) =>
            vp.tileId === command.placement.tileId &&
            vp.x === command.placement.x &&
            vp.y === command.placement.y &&
            vp.rotation === command.placement.rotation,
        );
        if (!isLegal) throw new Error('Illegal starting tile placement.');
        const hand = state.setupHands[command.playerId]!;
        hand.splice(hand.indexOf(prompt.tileId), 1);

        const placedIdx = state.placedTiles.length;
        const placement: PlacedTile = command.placement;
        state.placedTiles.push(placement);
        refreshBoard(state);

        const def = TILES[placement.tileId]!;
        addLog(
          state,
          `${getPlayer(state, command.playerId).name} placed starting tile ${def.name} at (${placement.x}, ${placement.y}).`,
          command.playerId,
        );

        // Spawn creature if this starting tile has a Den
        for (const r of def.regions) {
          if (r.den) {
            spawnCreatureOnDen(state, regionKey(placement.tileId, placedIdx, r.id));
          }
        }

        // Player chooses which EMPTY territory on their newly placed tile holds their 3 starting warriors!
        const tileTerritories = new Set<string>();
        for (const r of def.regions) {
          const tid = findTerritoryIdForRegionKey(
            state.territories,
            regionKey(placement.tileId, placedIdx, r.id),
          );
          if (tid) tileTerritories.add(tid);
        }
        const emptyOnNewTile = [...tileTerritories].filter((tid) => {
          const t = state.territories[tid];
          if (!t) return false;
          const occupied = Boolean(t.ownerId);
          return !occupied;
        });
        if (!emptyOnNewTile.length) throw new Error('No empty territory on this tile.');
        state.pendingPrompt = {
          type: 'SETUP_PLACE_UNITS',
          playerId: command.playerId,
          amount: CLANS[getPlayer(state, command.playerId).clanId].startingUnits,
          validTerritoryIds: emptyOnNewTile,
        };
        return state;
      }

      case 'SETUP_PLACE_UNITS': {
        if (command.type !== 'SETUP_PLACE_UNITS') throw new Error('Expected SETUP_PLACE_UNITS command.');
        if (!prompt.validTerritoryIds.includes(command.territoryId)) {
          throw new Error('Invalid starting army territory.');
        }
        const pl = getPlayer(state, command.playerId);
        const t = state.territories[command.territoryId]!;
        addUnitsToRegion(state, t.memberRegions[0]!, pl.id, prompt.amount);
        if (command.deployChief !== false && CLANS[pl.clanId].hasWarchief && getPlayerWarchiefCount(state, pl.id) === 0) {
          addUnitsToRegion(state, t.memberRegions[0]!, pl.id, 1, true);
          addLog(state, `${pl.name} deployed Kaija, the Armored Bear!`, pl.id);
        }
        refreshBoard(state);
        pl.reserveUnits -= prompt.amount;
        addLog(state, `${pl.name} deployed ${prompt.amount} starting warriors in ${t.name}.`, pl.id);
        state.pendingPrompt = null;
        promptNextSetupPlayer(state);
        return state;
      }

      case 'PLACE_TILE': {
        if (command.type !== 'PLACE_TILE') throw new Error('Expected PLACE_TILE command.');
        const isLegal = prompt.validPlacements.some(
          (vp) =>
            vp.tileId === command.placement.tileId &&
            vp.x === command.placement.x &&
            vp.y === command.placement.y &&
            vp.rotation === command.placement.rotation,
        );
        if (!isLegal) throw new Error('Illegal tile placement.');
        if (prompt.respawn) {
          state.pendingPrompt = null;
          placeRespawnFrontier(state, command.playerId, command.placement);
          continueRespawnQueue(state);
          return state;
        }

        const placedIdx = state.placedTiles.length;
        const placement: PlacedTile = command.placement;
        state.placedTiles.push(placement);
        refreshBoard(state);
        const explorer = getPlayer(state, command.playerId);
        const def = TILES[placement.tileId]!;
        addLog(state, `${explorer.name} explored ${def.name}.`, explorer.id);
        const keys = new Set(def.regions.map(r => regionKey(placement.tileId, placedIdx, r.id)));
        const closed = Object.values(state.territories).filter(t => t.isClosed && t.memberRegions.some(k => keys.has(k)));
        if (!closed.length && explorer.clanId === 'boar') explorer.resources.lore++;
        for (const t of closed.filter(t => t.ownerId === explorer.id)) {
          if (explorer.clanId === 'stag') explorer.fame++;
          if (explorer.clanId === 'raven') {
            const { resources } = territoryYield(state, t);
            for (const key of ['food','wood','lore'] as const) explorer.resources[key] += resources[key];
          }
        }

        state.pendingPrompt = null;
        // Explore spawns activate their printed arrival effect immediately.
        for (const r of def.regions) {
          if (r.den) {
            spawnCreatureOnDen(state, regionKey(placement.tileId, placedIdx, r.id), true);
          }
        }

        if (!state.activeBattle) continueActiveCardQueue(state, command.playerId);
        return state;
      }

      case 'CHOOSE_RECRUIT': {
        if (command.type === 'SKIP_ACTION') {
          state.pendingPrompt = null;
          continueActiveCardQueue(state, command.playerId);
          return state;
        }
        if (command.type !== 'RECRUIT') throw new Error('Expected RECRUIT command.');
        if (!prompt.validTerritoryIds.includes(command.territoryId)) {
          throw new Error('Invalid recruit territory.');
        }
        const player = getPlayer(state, command.playerId);
        const t = state.territories[command.territoryId]!;
        const camps = state.buildings.filter(b => b.territoryId === t.id && b.ownerId === player.id &&
          BUILDINGS[b.defId]?.recruitBonus && !prompt.usedCamps?.includes(b.id));
        const bonus = camps.length;
        const actual = Math.min(player.reserveUnits, 1 + bonus);
        addUnitsToRegion(state, t.memberRegions[0]!, player.id, actual);
        if (command.deployChief !== false && CLANS[player.clanId].hasWarchief && getPlayerWarchiefCount(state, player.id) === 0) {
          addUnitsToRegion(state, t.memberRegions[0]!, player.id, 1, true);
          addLog(state, `${player.name} rallied Kaija back to the battlefield!`, player.id);
        }
        player.reserveUnits -= actual;
        refreshBoard(state);
        addLog(state, `${player.name} recruited ${actual} unit(s)${bonus ? ' (Training Camp bonus)' : ''}.`, player.id);

        const left = prompt.amount - 1;
        if (left > 0 && player.reserveUnits > 0) {
          state.pendingPrompt = {
            ...prompt,
            amount: left,
            usedCamps: [...(prompt.usedCamps ?? []), ...camps.map(b => b.id)],
            validTerritoryIds: prompt.validTerritoryIds,
          };
          return state;
        }
        state.pendingPrompt = null;
        continueActiveCardQueue(state, player.id);
        return state;
      }

      case 'CHOOSE_MOVE': {
        if (command.type === 'SKIP_ACTION') {
          state.pendingPrompt = null;
          continueActiveCardQueue(state, command.playerId);
          return state;
        }
        if (command.type !== 'MOVE') throw new Error('Expected MOVE command.');
        const pair = prompt.validPairs.find(
          (p) => p.fromId === command.fromId && p.toId === command.toId,
        );
        if (!pair) throw new Error('Invalid move pair.');
        if (!Number.isInteger(command.count) || command.count < 1) throw new Error('Invalid army size.');
        const requestedCount = Math.min(pair.maxUnits, command.count);
        const fromT = state.territories[command.fromId]!;
        const toT = state.territories[command.toId]!;
        const targetRk =
          pair.destinationRegionKey && toT.memberRegions.includes(pair.destinationRegionKey)
            ? pair.destinationRegionKey
            : toT.memberRegions[0]!;
        const chief = command.includeChief && (fromT.warchief[command.playerId] ?? 0) > 0 ? 1 : 0;
        if (chief && (hostileCreatures(state, toT.id).length ||
            Object.keys({ ...toT.units, ...toT.warchief }).some(id => id !== command.playerId &&
              ((toT.units[id] ?? 0) > 0 || (toT.warchief[id] ?? 0) > 0)))) {
          throw new Error('Kaija cannot invade.');
        }
        const count = Math.min(requestedCount, (fromT.units[command.playerId] ?? 0) + chief);
        if (count < 1) throw new Error('Select Include Kaija to move her without warriors.');
        if (chief) {
          const key = fromT.memberRegions.find(k => state.regionWarchief[k]?.[command.playerId])!;
          delete state.regionWarchief[key]![command.playerId];
        }
        const removed = removeUnitsDetailed(state, fromT.id, command.playerId, count - chief);
        const movedUnits = removed.units;
        const movedChiefs = removed.warchief + chief;
        const moved = movedUnits + movedChiefs;
        if (movedUnits > 0) addUnitsToRegion(state, targetRk, command.playerId, movedUnits, false);
        if (movedChiefs > 0) addUnitsToRegion(state, targetRk, command.playerId, movedChiefs, true);
        refreshBoard(state);

        const updatedTo = state.territories[findTerritoryIdForRegionKey(state.territories, targetRk)!]!;
        const enemyPlayer = Object.keys({ ...updatedTo.units, ...updatedTo.warchief }).find(
          (pid) => pid !== command.playerId && ((updatedTo.units[pid] ?? 0) > 0 || (updatedTo.warchief[pid] ?? 0) > 0),
        );
        const creatureId = hostileCreatures(state,updatedTo.id)[0]?.id;

        addLog(state, `${getPlayer(state, command.playerId).name} moved ${moved} unit(s).`, command.playerId);

        const movementCost = pair.border === 'rough' ? 2 : 1;
        if (prompt.movesLeft - movementCost > 0) {
          state.activeCardQueue.unshift({
            type: 'move',
            value: prompt.movesLeft - movementCost,
            label: `Move ${prompt.movesLeft - movementCost}`,
          });
        }
        state.pendingPrompt = null;

        if (enemyPlayer) {
          startBattle(state, updatedTo.id, command.playerId, enemyPlayer, undefined, fromT.id);
          return state;
        }
        if (creatureId) {
          startBattle(state, updatedTo.id, command.playerId, 'creature', creatureId, fromT.id);
          return state;
        }

        continueActiveCardQueue(state, command.playerId);
        return state;
      }

      case 'CHOOSE_BUILD': {
        if (command.type === 'SKIP_ACTION') {
          state.pendingPrompt = null;
          continueActiveCardQueue(state, command.playerId);
          return state;
        }
        if (command.type !== 'BUILD') throw new Error('Expected BUILD command.');
        const opt = prompt.validOptions.find(
          (o) =>
            o.territoryId === command.territoryId &&
            o.regionKey === command.regionKey &&
            o.buildingIds.includes(command.buildingId),
        );
        if (!opt) throw new Error('Invalid building option.');
        const bdef = BUILDINGS[command.buildingId]!;
        const player = getPlayer(state, command.playerId);
        if (player.resources.wood < bdef.woodCost) throw new Error('Not enough Wood.');
        player.resources.wood -= bdef.woodCost;
        state.buildings.push({
          id: `bld_${state.nextEntityId++}`,
          defId: bdef.id,
          ownerId: player.id,
          territoryId: opt.territoryId,
          regionKey: opt.regionKey,
          size: bdef.size,
        });
        if (player.clanId === 'goat') {
          const food = bdef.size === 'large' ? 2 : 1;
          player.resources.food += food;
          addLog(state, `${player.name} triggered Goat Ability (+${food} Food for building).`, player.id);
        }
        refreshBoard(state);
        // Immediate feedback + bonus draw if building increases hand size (Longhouse / Menhir)!
        if (bdef.handSizeBonus && bdef.id !== 'forge') {
          drawCards(state, player, bdef.handSizeBonus);
          addLog(
            state,
            `${player.name} built ${bdef.name} (-${bdef.woodCost} Wood) and immediately drew +${bdef.handSizeBonus} card!`,
            player.id,
          );
        } else {
          addLog(state, `${player.name} built ${bdef.name} (-${bdef.woodCost} Wood).`, player.id);
        }

        state.pendingPrompt = null;
        continueActiveCardQueue(state, player.id);
        return state;
      }

      case 'COMBAT_FOOD': {
        if (command.type !== 'COMBAT_FOOD') throw new Error('Expected COMBAT_FOOD command.');
        if (!Number.isInteger(command.food) || (command.units !== undefined && !Number.isInteger(command.units))) throw new Error('Invalid combat commitment.');
        const b = state.activeBattle!;
        const pl = getPlayer(state, command.playerId);
        if (prompt.role === 'attacker' && b.attackerReinforcementFromId) {
          const targetUnits = Math.max(b.attackerUnits, Math.min(b.attackerMaxUnits ?? b.attackerUnits, Math.floor(command.units ?? b.attackerUnits)));
          const extra = targetUnits - b.attackerUnits;
          if (extra > 0) {
            const reinforcements = removeUnitsDetailed(state, b.attackerReinforcementFromId, command.playerId, extra);
            const battleRegion = state.territories[b.territoryId]!.memberRegions[0]!;
            if (reinforcements.units > 0) addUnitsToRegion(state, battleRegion, command.playerId, reinforcements.units, false);
            if (reinforcements.warchief > 0) addUnitsToRegion(state, battleRegion, command.playerId, reinforcements.warchief, true);
            b.attackerUnits += extra;
            refreshBoard(state);
          }
        }
        const maxLegalFood = Math.min(pl.resources.food, prompt.role === 'attacker' ? b.attackerUnits + b.attackerWarchief : b.defenderUnits + b.defenderWarchief);
        const food = Math.max(0, Math.min(maxLegalFood, command.food));
        pl.resources.food -= food;

        if (prompt.role === 'attacker') {
          b.attackerFoodSpent = food;
          b.log.push(`${pl.name} spent ${food} Food for +${food} Strength.`);
          if (b.defenderId !== 'creature') {
            const def = getPlayer(state, b.defenderId);
            const maxDefFood = Math.min(def.resources.food, b.defenderUnits + b.defenderWarchief);
            b.stage = 'defender_food';
            state.pendingPrompt = {
              type: 'COMBAT_FOOD',
              playerId: b.defenderId,
              battleId: b.id,
              role: 'defender',
              maxFood: maxDefFood,
            };
            state.currentPlayerId = b.defenderId;
            return state;
          }
        } else {
          b.defenderFoodSpent = food;
          b.log.push(`${pl.name} spent ${food} Food for +${food} Strength.`);
        }

        if (b.creatureAttacks) b.defenderDieFace = rollCombatDie(state);
        const face = rollCombatDie(state);
        b.attackerDieFace = face;
        const att = getPlayer(state, b.attackerId);
        b.log.push(`${att.name} rolled: ${face.label}.`);
        if (face.hybrid) {
          b.stage = 'attacker_die_choice';
          state.pendingPrompt = {
            type: 'CHOOSE_DIE_FACE',
            playerId: b.attackerId,
            battleId: b.id,
            role: 'attacker',
            face,
          };
          state.currentPlayerId = b.attackerId;
          return state;
        }
        b.attackerDieChoice = { axes: face.axes, skulls: face.skulls };
        advanceBattleAfterAttackerChoice(state);
        return state;
      }

      case 'CHOOSE_DIE_FACE': {
        if (command.type !== 'CHOOSE_DIE_FACE') throw new Error('Expected CHOOSE_DIE_FACE command.');
        const b = state.activeBattle!;
        const choice: CombatDieChoice =
          command.choice.axes > 0 ? { axes: 1, skulls: 0 } : { axes: 0, skulls: 1 };
        const pl = getPlayer(state, command.playerId);
        b.log.push(`${pl.name} chose ${choice.axes ? '1 Axe (+1 STR)' : '1 Skull (-1 enemy unit)'}.`);
        if (prompt.role === 'attacker') {
          b.attackerDieChoice = choice;
          advanceBattleAfterAttackerChoice(state);
        } else {
          b.defenderDieChoice = choice;
          resolveBattleOutcome(state);
        }
        return state;
      }

      case 'CHOOSE_RETREAT': {
        if (command.type !== 'CHOOSE_RETREAT') throw new Error('Expected CHOOSE_RETREAT command.');
        if (!prompt.validTerritoryIds.includes(command.territoryId)) {
          throw new Error('Illegal retreat territory.');
        }
        const b = state.activeBattle!;
        const count = command.count ?? prompt.survivingUnits;
        if (!Number.isInteger(count) || count < 1 || count > prompt.survivingUnits) throw new Error('Invalid retreat count.');
        executeRetreat(state, b.territoryId, command.playerId, command.territoryId, count);
        prompt.survivingUnits -= count;
        if (prompt.survivingUnits) return state;
        b.stage = 'resolved';
        state.pendingPrompt = null;
        finishBattle(state);
        return state;
      }

      case 'BATTLE_RESULT': {
        if (command.type !== 'DISMISS_BATTLE') throw new Error('Expected DISMISS_BATTLE command.');
        const attackerId = state.activeBattle?.resumePlayerId ?? command.playerId;
        state.activeBattle = null;
        state.pendingPrompt = null;
        state.currentPlayerId = attackerId;
        if (state.phase === 'creatures') continueCreaturePhase(state);
        else continueActiveCardQueue(state, attackerId);
        return state;
      }

      case 'DRAFT_DEVELOPMENT': {
        if (command.type !== 'DRAFT_CARD') throw new Error('Expected DRAFT_CARD command.');
        const idx = state.marketCards.indexOf(command.cardId);
        if (idx < 0) throw new Error('Card not available in market.');
        const [drafted] = state.marketCards.splice(idx, 1);
        const pl = getPlayer(state, command.playerId);
        // Official rulebook: drafted card goes directly ON TOP of draw pile!
        pl.drawPile.unshift(drafted!);
        addLog(state, `${pl.name} drafted ${CARDS[drafted!]?.name ?? drafted} on top of deck.`, pl.id);
        state.pendingPrompt = null;
        advanceTurnOrEndActions(state);
        return state;
      }

      case 'RESPAWN_UNITS': {
        if (command.type !== 'RESPAWN_UNITS') throw new Error('Expected RESPAWN_UNITS command.');
        if (!prompt.validTerritoryIds.includes(command.territoryId)) {
          throw new Error('Invalid respawn territory.');
        }
        const pl = getPlayer(state, command.playerId);
        const t = state.territories[command.territoryId]!;
        addUnitsToRegion(state, t.memberRegions[0]!, pl.id, prompt.amount);
        if (command.deployChief !== false && CLANS[pl.clanId].hasWarchief && getPlayerWarchiefCount(state, pl.id) === 0) {
          addUnitsToRegion(state, t.memberRegions[0]!, pl.id, 1, true);
          addLog(state, `${pl.name} deployed Kaija, the Armored Bear!`, pl.id);
        }
        pl.reserveUnits -= prompt.amount;
        refreshBoard(state);
        addLog(state, `${pl.name} placed ${prompt.amount} consolation units on a neutral territory.`, pl.id);
        state.pendingPrompt = null;
        continueRespawnQueue(state);
        return state;
      }

      case 'CHOOSE_WILD': {
        if (command.type !== 'CHOOSE_WILD') throw new Error('Expected CHOOSE_WILD command.');
        if (!prompt.options.includes(command.choice)) throw new Error('Invalid wild choice.');
        const mapChoice: Record<typeof command.choice, CardAction> = {
          explore: { type: 'explore', value: 1, label: 'Explore 1' },
          recruit: { type: 'recruit', value: 2, label: 'Recruit 2' },
          move: { type: 'move', value: 1, label: 'Move 1' },
          build: { type: 'build', value: 1, label: 'Build 1' },
          food: { type: 'gain_resource', resource: 'food', value: 2, label: '+2 Food' },
        };
        addLog(
          state,
          `${getPlayer(state, command.playerId).name} used Feast (Wild) as ${mapChoice[command.choice].label}.`,
          command.playerId,
        );
        state.activeCardQueue.unshift(mapChoice[command.choice]);
        state.pendingPrompt = null;
        continueActiveCardQueue(state, command.playerId);
        return state;
      }

      case 'CREATURE_TARGET': {
        if (command.type !== 'CREATURE_TARGET') throw new Error('Expected CREATURE_TARGET command.');
        if (!prompt.validTerritoryIds.includes(command.territoryId)) {
          throw new Error('Invalid creature destination.');
        }
        state.pendingPrompt = null;
        applyCreatureArrival(state, prompt.creatureId, command.territoryId);
        continueCreaturePhase(state);
        return state;
      }
    }
  }

  // Main Actions phase turn commands
  if (state.phase !== 'actions') {
    throw new Error(`Cannot execute ${command.type} in phase ${state.phase}.`);
  }
  if (command.playerId !== state.currentPlayerId) {
    throw new Error(`Not ${command.playerId}'s turn.`);
  }

  const player = getPlayer(state, command.playerId);
  if (player.passed) throw new Error('Player already passed this Year.');

  if (command.type === 'STONE_UPGRADE') {
    if (player.resources.lore < 3) throw new Error('Not enough Stone.');
    const upgrades = player.clanUpgradesLeft ?? [];
    const position = upgrades.indexOf(command.cardId);
    if (position < 0) throw new Error('Unavailable upgrade.');
    player.resources.lore -= 3;
    const [upgrade] = upgrades.splice(position, 1);
    player.hand.push(upgrade!);
    addLog(state, `${player.name} acquired ${CARDS[upgrade!]?.name ?? upgrade} for 3 Stone.`, player.id);
    advanceTurnOrEndActions(state);
    return state;
  }

  if (command.type === 'STONE_REPLACE' || command.type === 'STONE_CULL') {
    const index = command.cardIndex;
    const card = player.hand[index];
    if (!Number.isInteger(index) || !card) throw new Error('Invalid card index.');
    const remove = command.type === 'STONE_CULL';
    const cost = remove ? 2 : 1;
    if (player.resources.lore < cost) throw new Error('Not enough Stone.');
    if (remove && card === 'unrest') throw new Error('Unrest cannot be removed.');
    if (player.drawPile.length + player.discardPile.length < 1) throw new Error('No card available to draw.');
    player.hand.splice(index, 1);
    if (!remove) player.activeCards.push(card);
    player.resources.lore -= cost;
    drawCards(state, player, 1);
    addLog(state, `${player.name} ${remove ? 'removed' : 'set aside'} ${CARDS[card]?.name ?? card} for ${cost} Stone.`, player.id);
    advanceTurnOrEndActions(state);
    return state;
  }

  if (command.type === 'PLAY_CARD') {
    if (player.hand[command.cardIndex] === 'unrest') throw new Error('Unrest cannot be played.');
    if (!Number.isInteger(command.cardIndex) || command.cardIndex < 0 || command.cardIndex >= player.hand.length) {
      throw new Error('Invalid card index.');
    }
    const [cardId] = player.hand.splice(command.cardIndex, 1);
    const card = CARDS[cardId!]!;
    player.activeCards.push(cardId!);
    addLog(state, `${player.name} played ${card.name}.`, player.id);

    state.activeCardQueue = [...card.actions];
    if (player.clanId === 'snake' && card.deck === 'clan') {
      state.activeCardQueue.unshift({ type: 'scorch', label: 'Scorched Earth' });
      if (card.id === 'clan_snake') state.activeCardQueue.push({ type: 'scorch', label: 'Scorched Earth' });
    }
    continueActiveCardQueue(state, player.id);
    return state;
  }

  if (command.type === 'PASS') {
    player.passed = true;
    player.discardPile.push(...player.activeCards, ...player.hand);
    player.activeCards = [];
    player.hand = [];

    if (!state.firstToPassId) {
      state.firstToPassId = player.id;
      addLog(state, `${player.name} passed first and claimed the First Player token for next Year!`, player.id);
    } else {
      addLog(state, `${player.name} passed.`, player.id);
    }

    if (state.marketCards.length > 0) {
      state.pendingPrompt = {
        type: 'DRAFT_DEVELOPMENT',
        playerId: player.id,
        options: [...state.marketCards],
        isAchievementYear: state.year >= state.config.maxYears,
      };
      return state;
    }

    advanceTurnOrEndActions(state);
    return state;
  }

  throw new Error(`Unsupported command ${command.type} without pending prompt.`);
}

/** Projects hidden state safely so no browser receives opponents' hands or draw piles. */
export function projectStateForPlayer(state: GameState, viewerId: string): ProjectedGameState {
  const viewer = state.players.find((p) => p.id === viewerId) ?? state.players[0]!;
  return {
    id: state.id,
    year: state.year,
    phase: state.phase,
    firstPlayerId: state.firstPlayerId,
    firstToPassId: state.firstToPassId,
    currentPlayerId: state.currentPlayerId,
    maxYears: state.config.maxYears,
    youId: viewer.id,
    yourHand: [...viewer.hand],
    yourDrawPileCount: viewer.drawPile.length,
    yourDiscardPile: [...viewer.discardPile],
    yourClanUpgradesLeft: [...(viewer.clanUpgradesLeft ?? [])],
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      clanId: p.clanId,
      resources: { ...p.resources },
      fame: state.winReason === 'fame' ? computeFinalFame(state, p) : p.fame,
      reserveUnits: p.reserveUnits,
      handCount: p.hand.length,
      drawPileCount: p.drawPile.length,
      discardPileCount: p.discardPile.length,
      activeCards: [...p.activeCards],
      unrestCount: p.unrestCount,
      passed: p.passed,
      connected: p.connected,
      unitsOnMap: getPlayerUnitsOnMap(state, p.id),
    })),
    placedTiles: clone(state.placedTiles),
    tileDeckCount: state.tileDeck.length,
    territories: clone(state.territories),
    regionUnits: clone(state.regionUnits),
    regionWarchief: clone(state.regionWarchief),
    buildings: clone(state.buildings),
    creatures: clone(state.creatures),
    scorchedTerritoryId: scorched(state),
    creatureDeckCount: state.creatureDeck.length,
    marketCards: [...state.marketCards],
    upcomingAchievements: [...state.achievementDeck],
    activeBattle: state.activeBattle ? clone(state.activeBattle) : null,
    pendingPrompt: state.pendingPrompt ? clone(state.pendingPrompt) : null,
    winnerIds: [...state.winnerIds],
    winReason: state.winReason,
    lastYearSummary: state.lastYearSummary ? clone(state.lastYearSummary) : null,
    log: state.log.slice(-40),
  };
}
