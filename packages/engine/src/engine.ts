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
    if (tid) b.territoryId = tid;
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

  const players: PlayerState[] = playersInput.map((input) => {
    const clan = CLANS[input.clanId];
    const startingWithClan = [...STARTING_DECK_IDS, `clan_${input.clanId}`];
    const deckShuffle = shuffle(startingWithClan, rngState);
    rngState = deckShuffle.nextState;
    return {
      id: input.id,
      name: input.name,
      clanId: input.clanId,
      resources: { ...clan.startingResources },
      fame: 0,
      reserveUnits: 12, // ample reserve pool for base game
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
  const devDeckSh = shuffle(buildDevelopmentDeck(), rngState);
  rngState = devDeckSh.nextState;
  const achDeckSh = shuffle(buildAchievementDeck(), rngState);
  rngState = achDeckSh.nextState;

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
    creatureDeck: buildCreatureDeck(),
    developmentDeck: devDeckSh.items,
    achievementDeck: achDeckSh.items,
    marketCards: [],
    activeBattle: null,
    pendingPrompt: null,
    activeCardQueue: [],
    setupQueue: config.interactiveSetup ? players.map((p) => p.id) : [],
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
    refreshBoard(state);
    addLog(
      state,
      `Setup begins with 1 center tile (Longship Shore). ${players.length} players take turns placing their starting tile & 3 warriors.`,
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

function promptNextSetupPlayer(state: GameState) {
  if (state.setupQueue.length === 0) {
    beginStartOfYear(state);
    return;
  }
  const pid = state.setupQueue.shift()!;
  state.currentPlayerId = pid;

  // During Setup, deal STRICTLY 1x1 square multi-region tiles (never polyominoes!)
  const orderedIndices = [
    ...state.tileDeck
      .map((id, idx) => ({
        id,
        idx,
        cells: TILES[id]?.cells.length ?? 99,
        regions: TILES[id]?.regions.length ?? 0,
      }))
      .filter((x) => x.cells === 1 && x.regions >= 2)
      .map((x) => x.idx),
    ...state.tileDeck
      .map((id, idx) => ({
        id,
        idx,
        cells: TILES[id]?.cells.length ?? 99,
        regions: TILES[id]?.regions.length ?? 0,
      }))
      .filter((x) => x.cells === 1 && x.regions < 2)
      .map((x) => x.idx),
  ];

  let chosenTileId = 'tile_meadow_split_01';
  let valid: PlacedTile[] = [];
  for (const idx of orderedIndices) {
    const tid = state.tileDeck[idx]!;
    const v = getValidTilePlacements(
      state.placedTiles,
      state.territories,
      tid,
      pid,
      state.regionUnits,
      state.regionWarchief,
      { requirePlayerOpenEdge: false },
    );
    if (v.length > 0) {
      chosenTileId = tid;
      valid = v;
      state.tileDeck.splice(idx, 1);
      break;
    }
  }

  // Final safety fallback using a fresh 1x1 borderless tile if every deck tile is blocked
  if (valid.length === 0) {
    valid = getValidTilePlacements(
      state.placedTiles,
      state.territories,
      'tile_meadow_split_01',
      pid,
      state.regionUnits,
      state.regionWarchief,
      { requirePlayerOpenEdge: false },
    );
    chosenTileId = 'tile_meadow_split_01';
  }
  if (valid.length === 0) {
    valid = getValidTilePlacements(
      state.placedTiles,
      state.territories,
      'tile_stone_ridge_01',
      pid,
      state.regionUnits,
      state.regionWarchief,
      { requirePlayerOpenEdge: false },
    );
    chosenTileId = 'tile_stone_ridge_01';
  }
  if (valid.length === 0) {
    // Allow touching any border edge without illegal combat merge
    const fallbackCandidates: PlacedTile[] = [
      { tileId: 'tile_den_bear_01', x: -1, y: 0, rotation: 0 },
      { tileId: 'tile_den_bear_01', x: 1, y: 0, rotation: 0 },
      { tileId: 'tile_den_bear_01', x: 0, y: 1, rotation: 0 },
      { tileId: 'tile_den_bear_01', x: 0, y: -1, rotation: 0 },
    ];
    valid = fallbackCandidates.filter(
      (c) => !state.placedTiles.some((pt) => pt.x === c.x && pt.y === c.y),
    );
    chosenTileId = 'tile_den_bear_01';
  }

  state.pendingPrompt = {
    type: 'SETUP_PLACE_TILE',
    playerId: pid,
    tileId: chosenTileId,
    validPlacements: valid,
  };
  addLog(state, `${getPlayer(state, pid).name} draws ${TILES[chosenTileId]?.name ?? chosenTileId} for starting setup.`, pid);
}

function spawnCreatureOnDen(state: GameState, denRk: string) {
  if (!state.config.creaturesEnabled || state.creatureDeck.length === 0) return;
  const tid = findTerritoryIdForRegionKey(state.territories, denRk);
  if (!tid) return;
  const t = state.territories[tid];
  if (!t || t.creatureId) return;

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

  // Brown Bear / Draugr / Valkyrie remove 1 player unit if spawning into an occupied territory
  const updatedT = state.territories[findTerritoryIdForRegionKey(state.territories, denRk) ?? tid];
  if (updatedT && def.onEnterRemoveUnits) {
    for (const pid of Object.keys(updatedT.units)) {
      if ((updatedT.units[pid] ?? 0) > 0) {
        const lost = removeUnitsFromTerritory(state, updatedT.id, pid, def.onEnterRemoveUnits);
        if (lost > 0) {
          const pl = getPlayer(state, pid);
          pl.reserveUnits += lost;
          addLog(state, `${def.name} ambushed ${pl.name} on spawn (-${lost} unit).`, pid);
        }
      }
    }
    refreshBoard(state);
  }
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
      addLog(state, `${p.name} draws ${drawCount} cards (+${handBonus} from Longhouse/Menhir).`, p.id);
    }
  }

  // Reveal Development cards equal to number of players (Achievement cards in Final Year 10)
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

function beginHarvest(state: GameState) {
  state.phase = 'harvest';
  addLog(state, `--- Harvest Phase (Year ${state.year}) ---`);

  state.lastYearSummary = {
    year: state.year,
    players: [],
    creaturesMoved: [],
    creatureMoveEvents: [],
  };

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

      const creature = t.creatureId ? state.creatures.find((c) => c.id === t.creatureId) : null;
      const blockedByWolf = creature ? Boolean(CREATURES[creature.kind].blocksHarvest) : false;

      if (t.isClosed) {
        gainedFame += t.closedFame;
        closedFame += t.closedFame;
      }
      gainedFame += t.fame;

      if (!blockedByWolf) {
        gainedFood += t.resources.food;
        gainedWood += t.resources.wood;
        gainedLore += t.resources.lore;
      }

      for (const b of state.buildings) {
        if (b.territoryId !== t.id || b.ownerId !== p.id) continue;
        const bdef = BUILDINGS[b.defId];
        if (!bdef) continue;
        if (!blockedByWolf && bdef.harvestResources) {
          gainedFood += bdef.harvestResources.food ?? 0;
          gainedWood += bdef.harvestResources.wood ?? 0;
          gainedLore += bdef.harvestResources.lore ?? 0;
        }
        if (bdef.harvestFame && (bdef.alwaysHarvestFame || t.isClosed)) {
          gainedFame += bdef.harvestFame;
        }
      }
    }

    // Active Clan Abilities: Goat (+1 Food Harvest), Boar (+1 Stone Harvest)
    if (p.clanId === 'goat') {
      gainedFood += 1;
      clanAbilityNote = 'Goat Ability: +1 Food';
    } else if (p.clanId === 'boar') {
      gainedLore += 1;
      clanAbilityNote = 'Boar Ability: +1 Stone';
    }

    p.resources.food += gainedFood;
    p.resources.wood += gainedWood;
    p.resources.lore += gainedLore;
    p.fame += gainedFame;

    state.lastYearSummary.players.push({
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
    const unitCount = getPlayerUnitsOnMap(state, p.id);
    const rawUpkeep = getWinterUpkeep(unitCount);
    // Bear Clan Ability: -1 Food required in Winter upkeep (min 0)
    const bearSaved = p.clanId === 'bear' && rawUpkeep.food > 0 ? 1 : 0;
    const upkeep = {
      food: Math.max(0, rawUpkeep.food - bearSaved),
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
      if (bearSaved > 0) {
        row.clanAbilityNote = row.clanAbilityNote
          ? `${row.clanAbilityNote} · Bear: -1F Winter`
          : 'Bear Ability: -1F Winter';
      }
    }

    if (shortfall > 0) {
      // Pay as much as possible, then take Unrest card(s) onto top of draw pile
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
  state.creaturePhaseQueue = state.creatures.map((c) => c.id);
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

  const removedUnits: Array<{ playerId: string; count: number }> = [];
  addLog(state, `${def.name} moved into ${updated.name}.`);
  state.lastYearSummary?.creaturesMoved.push(`${def.name} → ${updated.name}`);

  if (def.onEnterRemoveUnits) {
    for (const pid of Object.keys(updated.units)) {
      if ((updated.units[pid] ?? 0) > 0) {
        const lost = removeUnitsFromTerritory(state, updated.id, pid, def.onEnterRemoveUnits);
        if (lost > 0) {
          const pl = getPlayer(state, pid);
          pl.reserveUnits += lost;
          removedUnits.push({ playerId: pid, count: lost });
          addLog(state, `${def.name} struck ${pl.name} (-${lost} unit)!`, pid);
        }
      }
    }
    refreshBoard(state);
  }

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

    if (pool.length === 1) {
      applyCreatureArrival(state, cid, pool[0]!);
      continue;
    }

    // Creature priorities resolve ties automatically in tabletop play; keep
    // the board moving and use a stable map-order tie break when priorities
    // leave multiple legal destinations.
    applyCreatureArrival(state, cid, [...pool].sort((a, b) => a.localeCompare(b))[0]!);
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

  // Safety net: any player with 0 units gets 3 units on a neutral territory
  state.respawnQueue = state.players
    .filter((p) => getPlayerUnitsOnMap(state, p.id) === 0 && p.reserveUnits > 0)
    .map((p) => p.id);

  continueRespawnQueue(state);
}

function continueRespawnQueue(state: GameState) {
  while (state.respawnQueue.length > 0) {
    const pid = state.respawnQueue.shift()!;
    const neutralIds = Object.values(state.territories)
      .filter((t) => !t.ownerId && !t.creatureId)
      .map((t) => t.id);
    if (neutralIds.length === 0) {
      const anyIds = Object.values(state.territories).map((t) => t.id);
      if (anyIds[0]) {
        const pl = getPlayer(state, pid);
        const amount = Math.min(3, pl.reserveUnits);
        const rk = state.territories[anyIds[0]]!.memberRegions[0]!;
        addUnitsToRegion(state, rk, pid, amount);
        pl.reserveUnits -= amount;
        refreshBoard(state);
        addLog(state, `${pl.name} had 0 units and received ${amount} consolation units.`, pid);
      }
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

  checkVictoryOrAdvanceYear(state);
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

function checkVictoryOrAdvanceYear(state: GameState) {
  // 1. Immediate Domination win: 3 closed territories with >= 1 Large Building
  const domWinners = state.players.filter((p) => {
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
    return;
  }

  // 2. End of Final Year (Year 10) -> Fame comparison with official 4-step tie-breaker cascade!
  if (state.year >= state.config.maxYears) {
    const scored = state.players.map((p) => {
      const fame = computeFinalFame(state, p);
      const resourcesTotal = p.resources.food + p.resources.wood + p.resources.lore;
      const territoriesControlled = Object.values(state.territories).filter(
        (t) => t.ownerId === p.id,
      ).length;
      const unitsOnMap = getPlayerUnitsOnMap(state, p.id);
      const buildingsOwned = state.buildings.filter((b) => b.ownerId === p.id).length;
      return {
        player: p,
        fame,
        resourcesTotal,
        territoriesControlled,
        unitsOnMap,
        buildingsOwned,
      };
    });

    const compareScores = (a: (typeof scored)[number], b: (typeof scored)[number]) =>
      b.fame - a.fame ||
      b.resourcesTotal - a.resourcesTotal ||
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
      `Year ${state.config.maxYears} complete! Final standings: ${scored.map((s) => `${s.player.name}: ${s.fame}★ (${s.resourcesTotal}r/${s.territoriesControlled}t/${s.unitsOnMap}u/${s.buildingsOwned}b)`).join(', ')}.`,
    );
    return;
  }

  // 3. Advance to next Year
  state.year += 1;
  beginStartOfYear(state);
}

function getBuildOptions(state: GameState, playerId: string) {
  const player = getPlayer(state, playerId);
  const options: Array<{
    territoryId: string;
    regionKey: string;
    slotType: 'small' | 'small-stone' | 'large';
    buildingIds: string[];
  }> = [];

  for (const t of Object.values(state.territories)) {
    if (t.ownerId !== playerId) continue;
    for (const slot of t.slots) {
      if (slot.buildingId) continue;
      const eligible = BUILDING_LIST.filter((b) => {
        if (player.resources.wood < b.woodCost) return false;
        if (slot.type === 'large') return b.size === 'large';
        // Official rulebook: Carved Stone (triangle) slots allow Carved Stone buildings ONLY!
        if (slot.type === 'small-stone') return b.size === 'small' && Boolean(b.requiresStone);
        return b.size === 'small' && !b.requiresStone;
      }).map((b) => b.id);
      if (eligible.length > 0) {
        options.push({
          territoryId: t.id,
          regionKey: slot.regionKey,
          slotType: slot.type,
          buildingIds: eligible,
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
    if (unitCount <= 0) continue;
    for (const adj of t.adjacent) {
      if (adj.border === 'impassable') continue;
      // Normal borders cost one Move icon; rough borders cost two.
      if ((adj.border === 'rough' ? 2 : 1) > movementPoints) continue;
      pairs.push({
        fromId: t.id,
        toId: adj.territoryId,
        border: adj.border,
        maxUnits: unitCount,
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
      if (player.reserveUnits <= 0 || validTerritoryIds.length === 0) {
        addLog(state, `${player.name} cannot recruit right now.`, playerId);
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

    if (action.type === 'move') {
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
    const defPlayer = getPlayer(state, defenderId);
    // Bear Clan (Kaija, the Armored Bear): +1 Combat Strength when defending with Kaija present!
    const kaijaDefBonus = defPlayer.clanId === 'bear' && defenderWarchief > 0 ? 1 : 0;
    defenderBonus = getDefenseBonus(state, territoryId, defenderId) + kaijaDefBonus;
  }

  const attPlayer = getPlayer(state, attackerId);
  // Wolf Clan Ability: +1 Combat Strength when attacking players or Creatures!
  const wolfBonus = attPlayer.clanId === 'wolf' ? 1 : 0;

  const battle: ActiveBattle = {
    id: `bat_${state.nextEntityId++}`,
    territoryId,
    attackerId,
    defenderId,
    creatureId,
    attackerUnits,
    attackerReinforcementFromId: reinforcementFromId,
    attackerMaxUnits: attackerUnits + (reinforcementFromId ? (state.territories[reinforcementFromId]?.units[attackerId] ?? 0) + (state.territories[reinforcementFromId]?.warchief[attackerId] ?? 0) : 0),
    defenderUnits,
    attackerWarchief,
    defenderWarchief,
    attackerFoodSpent: 0,
    defenderFoodSpent: 0,
    attackerBonus: wolfBonus,
    defenderBonus,
    stage: 'attacker_food',
    log: [
      `Battle triggered! ${attPlayer.name} attacks ${
        defenderId === 'creature'
          ? CREATURES[state.creatures.find((c) => c.id === creatureId)!.kind].name
          : getPlayer(state, defenderId).name
      }${wolfBonus > 0 ? ' (Wolf Ability: +1 STR!)' : ''}.`,
    ],
  };

  state.activeBattle = battle;
  const att = getPlayer(state, attackerId);
  const maxUnits = attackerUnits + (reinforcementFromId ? (state.territories[reinforcementFromId]?.units[attackerId] ?? 0) + (state.territories[reinforcementFromId]?.warchief[attackerId] ?? 0) : 0);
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
  const face = rollCombatDie(state);
  b.defenderDieFace = face;
  if (b.defenderId === 'creature') {
    const cr = state.creatures.find((c) => c.id === b.creatureId);
    const cname = cr ? CREATURES[cr.kind].name : 'Creature';
    b.log.push(`${cname} rolled: ${face.label}.`);
    // Official IRL rule: creatures roll 1 die; hybrid faces resolve aggressively in creature's favor!
    if (face.hybrid) {
      b.defenderDieChoice = b.attackerUnits > 1 ? { axes: 0, skulls: 1 } : { axes: 1, skulls: 0 };
      b.log.push(`${cname} chose ${b.defenderDieChoice.skulls ? '1 Skull (-1 unit)' : '1 Axe (+1 STR)'}.`);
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
      if (newOwnerId) b.ownerId = newOwnerId;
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
    if (nt.creatureId) continue;
    const enemyPresent =
      Object.keys(nt.units).some((pid) => pid !== playerId && (nt.units[pid] ?? 0) > 0) ||
      Object.keys(nt.warchief).some((pid) => pid !== playerId && (nt.warchief[pid] ?? 0) > 0);
    if (!enemyPresent) valid.push(nt.id);
  }
  return valid;
}

function resolveBattleOutcome(state: GameState) {
  const b = state.activeBattle!;
  b.stage = 'casualties';

  const att = getPlayer(state, b.attackerId);
  const attSkulls = b.attackerDieChoice?.skulls ?? 0;
  const attAxes = b.attackerDieChoice?.axes ?? 0;
  const defSkulls = b.defenderDieChoice?.skulls ?? 0;
  const defAxes = b.defenderDieChoice?.axes ?? 0;

  // Apply skull casualties FIRST (official IRL Northgard rules!)
  b.attackerSkullsDealt = attSkulls;
  b.defenderSkullsDealt = defSkulls;
  let attLost = 0;
  let defLost = 0;
  if (defSkulls > 0) {
    attLost = removeUnitsFromTerritory(state, b.territoryId, b.attackerId, defSkulls);
    att.reserveUnits += attLost;
    b.log.push(`${att.name} lost ${attLost} unit(s) to Skull casualties.`);
  }
  if (b.defenderId !== 'creature' && attSkulls > 0) {
    const def = getPlayer(state, b.defenderId);
    defLost = removeUnitsFromTerritory(state, b.territoryId, b.defenderId, attSkulls);
    def.reserveUnits += defLost;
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
  const attackerWins = b.attackerTotal > b.defenderTotal;
  b.winner = attackerWins ? 'attacker' : b.defenderId === 'creature' ? 'creature' : 'defender';

  if (b.defenderId === 'creature' && attackerWins) {
    const crIdx = state.creatures.findIndex((c) => c.id === b.creatureId);
    if (crIdx >= 0) {
      const cr = state.creatures[crIdx]!;
      const cdef = CREATURES[cr.kind];
      state.creatures.splice(crIdx, 1);
      att.fame += cdef.fameReward;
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

  // Loser must retreat surviving units across normal borders only
  const loserId = attackerWins ? (b.defenderId as string) : b.attackerId;
  const surviving =
    (t.units[loserId] ?? 0) + (t.warchief[loserId] ?? 0);
  const retreatOptions = getValidRetreatTerritories(state, b.territoryId, loserId);

  if (attackerWins && b.defenderId !== 'creature') {
    transferBuildingsOwnership(state, b.territoryId, b.attackerId);
    // Snake Clan Ability: +1 Fame when winning an attack against another player!
    if (att.clanId === 'snake') {
      att.fame += 1;
      addLog(state, `${att.name} triggered Snake Ability (+1 Fame for winning an attack)!`, att.id);
    }
  }

  if (retreatOptions.length === 0) {
    const lost = removeUnitsFromTerritory(state, b.territoryId, loserId, surviving);
    getPlayer(state, loserId).reserveUnits += lost;
    refreshBoard(state);
    b.log.push(`${getPlayer(state, loserId).name} had no legal normal-border retreat: lost ${lost} unit(s).`);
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
) {
  const fromT = state.territories[fromId]!;
  const toT = state.territories[toId]!;
  const units = fromT.units[playerId] ?? 0;
  const chiefs = fromT.warchief[playerId] ?? 0;
  removeUnitsFromTerritory(state, fromId, playerId, units + chiefs);
  const destRk = toT.memberRegions[0]!;
  if (units > 0) addUnitsToRegion(state, destRk, playerId, units, false);
  if (chiefs > 0) addUnitsToRegion(state, destRk, playerId, chiefs, true);
  refreshBoard(state);
  addLog(state, `${getPlayer(state, playerId).name} retreated ${units + chiefs} unit(s).`, playerId);
}

function finishBattle(state: GameState) {
  const b = state.activeBattle!;
  b.stage = 'resolved';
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
      case 'SETUP_PLACE_TILE': {
        if (command.type !== 'SETUP_PLACE_TILE') throw new Error('Expected SETUP_PLACE_TILE command.');
        const isLegal = prompt.validPlacements.some(
          (vp) =>
            vp.tileId === command.placement.tileId &&
            vp.x === command.placement.x &&
            vp.y === command.placement.y &&
            vp.rotation === command.placement.rotation,
        );
        if (!isLegal) throw new Error('Illegal starting tile placement.');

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
          const occupied = Object.values(t.units).some((n) => n > 0);
          return !occupied && !t.creatureId;
        });
        // Check all empty territories anywhere, or fallback to neutral/non-enemy territories
        const emptyAnywhere = Object.values(state.territories)
          .filter((t) => !Object.values(t.units).some((n) => n > 0) && !t.creatureId)
          .map((t) => t.id);
        const anySafe =
          emptyOnNewTile.length > 0
            ? emptyOnNewTile
            : emptyAnywhere.length > 0
              ? emptyAnywhere
              : [...tileTerritories];

        if (anySafe.length === 0) {
          promptNextSetupPlayer(state);
          return state;
        }
        state.pendingPrompt = {
          type: 'SETUP_PLACE_UNITS',
          playerId: command.playerId,
          amount: CLANS[getPlayer(state, command.playerId).clanId].startingUnits,
          validTerritoryIds: anySafe,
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
        if (CLANS[pl.clanId].hasWarchief && getPlayerWarchiefCount(state, pl.id) === 0) {
          addUnitsToRegion(state, t.memberRegions[0]!, pl.id, 1, true);
          addLog(state, `${pl.name} deployed Kaija, the Armored Bear!`, pl.id);
        }
        refreshBoard(state);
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

        const placedIdx = state.placedTiles.length;
        const prevClosedCount = Object.values(state.territories).filter((t) => t.isClosed).length;
        const placement: PlacedTile = command.placement;
        state.placedTiles.push(placement);
        refreshBoard(state);
        const newClosedCount = Object.values(state.territories).filter((t) => t.isClosed).length;

        const explorer = getPlayer(state, command.playerId);
        const def = TILES[placement.tileId]!;
        addLog(
          state,
          `${explorer.name} explored ${def.name}.`,
          command.playerId,
        );

        // Raven Clan Ability: +1 Wood on Explore
        if (explorer.clanId === 'raven') {
          explorer.resources.wood += 1;
          addLog(state, `${explorer.name} triggered Raven Ability (+1 Wood)!`, explorer.id);
        }
        // Stag Clan Ability: +1 Fame whenever closing a territory during Explore
        if (explorer.clanId === 'stag' && newClosedCount > prevClosedCount) {
          explorer.fame += 1;
          addLog(state, `${explorer.name} triggered Stag Ability (+1 Fame for closing a territory)!`, explorer.id);
        }

        // Spawn creature if the explored tile contains a Den!
        for (const r of def.regions) {
          if (r.den) {
            spawnCreatureOnDen(state, regionKey(placement.tileId, placedIdx, r.id));
          }
        }

        state.pendingPrompt = null;
        continueActiveCardQueue(state, command.playerId);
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
        const hasCamp = state.buildings.some(
          (b) => b.territoryId === t.id && b.ownerId === player.id && BUILDINGS[b.defId]?.recruitBonus,
        );
        const bonus = hasCamp ? 1 : 0;
        const actual = Math.min(player.reserveUnits, 1 + bonus);
        addUnitsToRegion(state, t.memberRegions[0]!, player.id, actual);
        if (CLANS[player.clanId].hasWarchief && getPlayerWarchiefCount(state, player.id) === 0) {
          addUnitsToRegion(state, t.memberRegions[0]!, player.id, 1, true);
          addLog(state, `${player.name} rallied Kaija back to the battlefield!`, player.id);
        }
        player.reserveUnits -= actual;
        refreshBoard(state);
        addLog(state, `${player.name} recruited ${actual} unit(s)${hasCamp ? ' (Training Camp bonus)' : ''}.`, player.id);

        const left = prompt.amount - 1;
        if (left > 0 && player.reserveUnits > 0) {
          state.pendingPrompt = {
            ...prompt,
            amount: left,
            validTerritoryIds: getPlayerOccupiedTerritoryIds(state, player.id),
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
        const count = Math.max(1, Math.min(pair.maxUnits, command.count));
        const fromT = state.territories[command.fromId]!;
        const toT = state.territories[command.toId]!;
        const targetRk =
          pair.destinationRegionKey && toT.memberRegions.includes(pair.destinationRegionKey)
            ? pair.destinationRegionKey
            : toT.memberRegions[0]!;
        const { units: movedUnits, warchief: movedChiefs } = removeUnitsDetailed(state, fromT.id, command.playerId, count);
        const moved = movedUnits + movedChiefs;
        if (movedUnits > 0) addUnitsToRegion(state, targetRk, command.playerId, movedUnits, false);
        if (movedChiefs > 0) addUnitsToRegion(state, targetRk, command.playerId, movedChiefs, true);
        refreshBoard(state);

        const updatedTo = state.territories[findTerritoryIdForRegionKey(state.territories, targetRk)!]!;
        const enemyPlayer = Object.keys({ ...updatedTo.units, ...updatedTo.warchief }).find(
          (pid) => pid !== command.playerId && ((updatedTo.units[pid] ?? 0) > 0 || (updatedTo.warchief[pid] ?? 0) > 0),
        );
        const creatureId = updatedTo.creatureId;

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
        refreshBoard(state);
        // Immediate feedback + bonus draw if building increases hand size (Longhouse / Menhir)!
        if (bdef.handSizeBonus) {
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

        // Attacker rolls first!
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
        executeRetreat(state, b.territoryId, command.playerId, command.territoryId);
        b.stage = 'resolved';
        state.pendingPrompt = null;
        finishBattle(state);
        return state;
      }

      case 'BATTLE_RESULT': {
        if (command.type !== 'DISMISS_BATTLE') throw new Error('Expected DISMISS_BATTLE command.');
        const attackerId = state.activeBattle?.attackerId ?? command.playerId;
        state.activeBattle = null;
        state.pendingPrompt = null;
        state.currentPlayerId = attackerId;
        continueActiveCardQueue(state, attackerId);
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
        if (CLANS[pl.clanId].hasWarchief && getPlayerWarchiefCount(state, pl.id) === 0) {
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

  // Authentic IRL Northgard Stone (Lore) deck-management actions: free on your turn!
  if (command.type === 'STONE_REPLACE') {
    if (player.resources.lore < 1) throw new Error('Need 1 Stone to replace a card.');
    if (command.cardIndex < 0 || command.cardIndex >= player.hand.length) {
      throw new Error('Invalid card index.');
    }
    const [discarded] = player.hand.splice(command.cardIndex, 1);
    player.discardPile.push(discarded!);
    player.resources.lore -= 1;
    drawCards(state, player, 1);
    addLog(state, `${player.name} spent 1 Stone to replace ${CARDS[discarded!]?.name ?? discarded}.`, player.id);
    return state;
  }

  if (command.type === 'STONE_CULL') {
    if (player.resources.lore < 2) throw new Error('Need 2 Stone to cull a card.');
    if (command.cardIndex < 0 || command.cardIndex >= player.hand.length) {
      throw new Error('Invalid card index.');
    }
    // Official IRL rulebook: Unrest cards CANNOT be culled!
    if (player.hand[command.cardIndex] === 'unrest') {
      throw new Error('Unrest cards cannot be removed from your deck.');
    }
    const [culled] = player.hand.splice(command.cardIndex, 1);
    player.resources.lore -= 2;
    drawCards(state, player, 1);
    addLog(state, `${player.name} spent 2 Stone to permanently cull ${CARDS[culled!]?.name ?? culled}.`, player.id);
    return state;
  }

  if (command.type === 'STONE_UPGRADE') {
    if (player.resources.lore < 3) throw new Error('Need 3 Stone to unlock an upgrade card.');
    const upgrades = player.clanUpgradesLeft ?? [];
    if (upgrades.length > 0) {
      const chosenId =
        command.cardId && upgrades.includes(command.cardId) ? command.cardId : upgrades[0]!;
      const idx = upgrades.indexOf(chosenId);
      upgrades.splice(idx, 1);
      player.clanUpgradesLeft = upgrades;
      player.resources.lore -= 3;
      player.hand.push(chosenId);
      addLog(
        state,
        `${player.name} spent 3 Stone to unlock Clan Upgrade: ${CARDS[chosenId]?.name ?? chosenId}!`,
        player.id,
      );
      return state;
    }
    const upgradeId = state.developmentDeck.shift();
    if (!upgradeId) throw new Error('No upgrade cards left.');
    player.resources.lore -= 3;
    player.hand.push(upgradeId);
    addLog(
      state,
      `${player.name} spent 3 Stone to invoke ${CARDS[upgradeId]?.name ?? upgradeId} directly into hand!`,
      player.id,
    );
    return state;
  }

  if (command.type === 'PLAY_CARD') {
    if (command.cardIndex < 0 || command.cardIndex >= player.hand.length) {
      throw new Error('Invalid card index.');
    }
    const [cardId] = player.hand.splice(command.cardIndex, 1);
    const card = CARDS[cardId!]!;
    player.activeCards.push(cardId!);
    addLog(state, `${player.name} played ${card.name}.`, player.id);

    state.activeCardQueue = [...card.actions];
    continueActiveCardQueue(state, player.id);
    return state;
  }

  if (command.type === 'PASS') {
    player.passed = true;
    player.discardPile.push(...player.hand);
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
      fame: p.fame,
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
    creatureDeckCount: state.creatureDeck.length,
    marketCards: [...state.marketCards],
    activeBattle: state.activeBattle ? clone(state.activeBattle) : null,
    pendingPrompt: state.pendingPrompt ? clone(state.pendingPrompt) : null,
    winnerIds: [...state.winnerIds],
    winReason: state.winReason,
    lastYearSummary: state.lastYearSummary ? clone(state.lastYearSummary) : null,
    log: state.log.slice(-40),
  };
}
