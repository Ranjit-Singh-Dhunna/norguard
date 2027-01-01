export type Direction = 'N' | 'E' | 'S' | 'W';
export type Rotation = 0 | 90 | 180 | 270;
export type BorderType = 'normal' | 'rough' | 'impassable';
export type ResourceType = 'food' | 'wood' | 'lore';
export type SlotType = 'none' | 'small' | 'small-stone' | 'large';
export type ClanId = 'stag' | 'wolf' | 'goat' | 'raven' | 'boar' | 'bear' | 'snake';
export type CreatureKind = 'wolf' | 'brown_bear' | 'draugr' | 'fallen_valkyrie';
export type Phase =
  | 'setup'
  | 'start_of_year'
  | 'actions'
  | 'harvest'
  | 'winter'
  | 'creatures'
  | 'end_of_year'
  | 'game_over';

export interface ResourceBag {
  food: number;
  wood: number;
  lore: number;
}

export interface GridCoord {
  x: number;
  y: number;
}

export interface TileRegionDef {
  /** Local region ID inside the tile definition (e.g., "A", "B", "C") */
  id: string;
  /** Optional readable region label for buttons/tooltips (e.g., "Bear Den", "Oak Clearing") */
  label?: string;
  /** Which cell within the tile owns this sub-region's anchor/label */
  anchorCell: GridCoord;
  /** Normalized 0..100 anchor within that cell for placing icons/units/slots */
  anchorPos: { x: number; y: number };
  /** Optional safe position inside this region for standing armies (never crosses borders!) */
  armyPos?: { x: number; y: number };
  slot: SlotType;
  den: boolean;
  /** Optional creature den silhouette hint (visual only) */
  denIcon?: 'paw' | 'ruins' | 'valkyrie';
  resources: Partial<ResourceBag>;
  fame?: number;
  terrain: 'meadow' | 'forest' | 'rocks' | 'coast' | 'snow';
  /** Optional hand-crafted SVG polygon path inside tile local 0..100*W, 0..100*H space */
  svgPath?: string;
}

export interface InternalBorderDef {
  fromRegion: string;
  toRegion: string;
  type: BorderType;
  /** Optional hand-crafted SVG path string in tile local coordinates */
  svgPath?: string;
}

export interface CellEdgeDef {
  cell: GridCoord;
  dir: Direction;
  /** Sub-region touching this outer edge */
  regionId: string;
  /** If set, this outer tile edge itself is a closed border rather than an open seam */
  outerBorder?: BorderType;
}

export interface MapTileDef {
  id: string;
  name: string;
  /** Visual/reference tag, e.g. 'starting' | 'standard' | 'den' */
  kind: 'starting' | 'standard' | 'den';
  /** Relative square cells occupied by this tile (supports 1x1 and multi-square polyominoes) */
  cells: GridCoord[];
  regions: TileRegionDef[];
  internalBorders: InternalBorderDef[];
  edges: CellEdgeDef[];
  /** Optional decorative SVG art metadata */
  decorations?: Array<{
    kind: 'trees' | 'rocks' | 'cave' | 'paw' | 'ruin' | 'berries' | 'pond' | 'campfire';
    x: number;
    y: number;
    scale?: number;
  }>;
  /** Verification status in Phase 0 */
  verifiedFromImage?: boolean;
}

export interface PlacedTile {
  tileId: string;
  x: number;
  y: number;
  rotation: Rotation;
}

export interface TerritoryAdjacency {
  territoryId: string;
  border: BorderType;
  /** Concrete region on the destination side of this border, for troop placement. */
  destinationRegionKey?: string;
}

export interface ComputedTerritory {
  id: string;
  /** Human-readable name derived from member tiles/regions */
  name: string;
  /** Members formatted as "tileId:regionId" */
  memberRegions: string[];
  tileIds: string[];
  tileCount: number;
  isClosed: boolean;
  /** Fame earned during Harvest if closed (2 tiles = 1, 3+ tiles = 2, else 0) */
  closedFame: number;
  resources: ResourceBag;
  fame: number;
  slots: Array<{
    regionKey: string;
    type: Exclude<SlotType, 'none'>;
    buildingId: string | null;
  }>;
  hasDen: boolean;
  denRegionKey: string | null;
  adjacent: TerritoryAdjacency[];
  ownerId: string | null;
  units: Record<string, number>;
  warchief: Record<string, number>;
  creatureId: string | null;
  /** Visual centroid in world SVG coords (100px per cell) */
  centroid: { x: number; y: number };
}

export interface BuildingDef {
  id: string;
  name: string;
  size: 'small' | 'large';
  requiresStone?: boolean;
  woodCost: number;
  harvestResources?: Partial<ResourceBag>;
  harvestFame?: number;
  alwaysHarvestFame?: boolean;
  recruitBonus?: number;
  combatDefenseBonus?: number;
  defenseSkulls?: number;
  /** Extra cards drawn at Start of Year (hand size expansion!) */
  handSizeBonus?: number;
  summary: string;
}

export interface PlacedBuilding {
  id: string;
  defId: string;
  ownerId: string | null;
  territoryId: string;
  regionKey: string;
  size: 'small' | 'large';
}

export interface CreatureDef {
  kind: CreatureKind;
  name: string;
  tier: 1 | 2 | 3;
  strength: number;
  fameReward: number;
  resourceReward?: Partial<ResourceBag>;
  blocksHarvest?: boolean;
  onEnterRemoveUnits?: number;
  sharesTerritory: boolean;
  blocksBuildRecruit?: boolean;
  blocksExploreMoveOut?: boolean;
  movementPriority: Array<'units' | 'buildings' | 'resources'>;
  summary: string;
}

export interface CreatureInstance {
  id: string;
  kind: CreatureKind;
  territoryId: string;
  denTerritoryId: string;
  movedThisYear: boolean;
}

export interface CardAction {
  type:
    | 'hunt'
    | 'scorch'
    | 'explore'
    | 'recruit'
    | 'move'
    | 'build'
    | 'feast'
    | 'gain_resource'
    | 'gain_fame'
    | 'combat_bonus'
    | 'wild';
  value?: number;
  resource?: ResourceType;
  /** This specific recruit action may place its unit in a neutral territory. */
  allowNeutralRecruit?: boolean;
  targets?: string[];
  label: string;
}

export interface CardDef {
  id: string;
  name: string;
  deck: 'starting' | 'development' | 'achievement' | 'clan' | 'unrest';
  tier?: 'early' | 'advanced';
  clanId?: ClanId;
  flash?: boolean;
  actions: CardAction[];
  /** Verbatim/near-verbatim printed exception text, when verified from a public card front. */
  printText?: string;
  endGameFame?: number;
  summary: string;
}

export interface ClanDef {
  id: ClanId;
  name: string;
  color: string;
  accent: string;
  badge: string;
  powerSummary: string;
  startingUnits: number;

  hasWarchief?: boolean;
  startingNote?: string;
}

export interface DieFace {
  id: string;
  axes: number;
  skulls: number;
  hybrid?: boolean;
  label: string;
}

export interface CombatDieChoice {
  axes: number;
  skulls: number;
}

export interface ActiveBattle {
  id: string;
  territoryId: string;
  attackerId: string;
  defenderId: string | 'creature';
  creatureId?: string;
  creatureKind?: CreatureKind;
  noRetreatLosses?: number;
  creatureAttacks?: boolean;
  resumePlayerId?: string;
  attackerUnits: number;
  attackerReinforcementFromId?: string;
  attackerMaxUnits?: number;
  defenderUnits: number;
  attackerWarchief: number;
  defenderWarchief: number;
  attackerFoodSpent: number;
  defenderFoodSpent: number;
  attackerBonus: number;
  defenderBonus: number;
  attackerDieFace?: DieFace;
  defenderDieFace?: DieFace;
  attackerDieChoice?: CombatDieChoice;
  defenderDieChoice?: CombatDieChoice;
  attackerTotal?: number;
  defenderTotal?: number;
  attackerSkullsDealt?: number;
  defenderSkullsDealt?: number;
  attackerUnitsLost?: number;
  defenderUnitsLost?: number;
  winner?: 'attacker' | 'defender' | 'creature';
  stage:
    | 'attacker_food'
    | 'defender_food'
    | 'attacker_roll'
    | 'attacker_die_choice'
    | 'defender_roll'
    | 'defender_die_choice'
    | 'casualties'
    | 'retreat'
    | 'resolved';
  log: string[];
}

export type PendingPrompt =
  | { type: 'TRADE'; playerId: string }
  | { type: 'SCORCH'; playerId: string; targets: string[] }
  | { type: 'RAID'; playerId: string; targets: ResourceType[]; ownerId: string }
  | { type: 'HUNT'; playerId: string; targets: string[] }
  | {
      type: 'SETUP_PLACE_TILE';
      choices: string[];
      playerId: string;
      tileId: string;
      validPlacements: PlacedTile[];
    }
  | {
      type: 'SETUP_PLACE_UNITS';
      playerId: string;
      amount: number;
      validTerritoryIds: string[];
    }
  | {
      type: 'PLACE_TILE';
      respawn?: boolean;
      playerId: string;
      tileId: string;
      validPlacements: PlacedTile[];
    }
  | {
      type: 'CHOOSE_RECRUIT';
      usedCamps?: string[];
      playerId: string;
      amount: number;
      validTerritoryIds: string[];
    }
  | {
      type: 'CHOOSE_MOVE';
      playerId: string;
      movesLeft: number;
      validPairs: Array<{ fromId: string; toId: string; border: BorderType; maxUnits: number; destinationRegionKey?: string }>;
    }
  | {
      type: 'CHOOSE_BUILD';
      playerId: string;
      validOptions: Array<{
        territoryId: string;
        regionKey: string;
        slotType: Exclude<SlotType, 'none'>;
        buildingIds: string[];
      }>;
    }
  | {
      type: 'COMBAT_FOOD';
      playerId: string;
      battleId: string;
      role: 'attacker' | 'defender';
      maxFood: number;
      maxUnits?: number;
    }
  | {
      type: 'CHOOSE_DIE_FACE';
      playerId: string;
      battleId: string;
      role: 'attacker' | 'defender';
      face: DieFace;
    }
  | {
      type: 'CHOOSE_RETREAT';
      playerId: string;
      battleId: string;
      validTerritoryIds: string[];
      survivingUnits: number;
    }
  | {
      type: 'BATTLE_RESULT';
      playerId: string;
      battleId: string;
    }
  | {
      type: 'DRAFT_DEVELOPMENT';
      playerId: string;
      options: string[];
      isAchievementYear: boolean;
    }
  | {
      type: 'RESPAWN_UNITS';
      playerId: string;
      amount: number;
      validTerritoryIds: string[];
    }
  | {
      type: 'CHOOSE_WILD';
      playerId: string;
      options: Array<'explore' | 'recruit' | 'move' | 'build' | 'food'>;
    }
  | {
      type: 'CREATURE_TARGET';
      playerId: string;
      creatureId: string;
      validTerritoryIds: string[];
    };

export interface PlayerState {
  id: string;
  name: string;
  clanId: ClanId;
  resources: ResourceBag;
  fame: number;
  reserveUnits: number;
  drawPile: string[];
  hand: string[];
  activeCards: string[];
  discardPile: string[];
  unrestCount: number;
  scorchedRegionKey?: string;
  clanUpgradesLeft?: string[];
  passed: boolean;
  connected: boolean;
}

export interface GameRulesConfig {
  /** Official rulebook: 'defender-wins' */
  combatTieRule: 'defender-wins';
  maxYears: number;
  creaturesEnabled: boolean;
  yearOneWinter: boolean;
  /** If true, start with 1 center tile and let each player place their starting tile & army turn-by-turn */
  interactiveSetup: boolean;
}

export interface GameLogEntry {
  id: number;
  year: number;
  phase: Phase;
  text: string;
  playerId?: string;
}

export interface YearSummaryPlayerRow {
  playerId: string;
  name: string;
  clanId: ClanId;
  harvestFood: number;
  harvestWood: number;
  harvestLore: number;
  harvestFame: number;
  closedFame: number;
  clanAbilityNote?: string;
  beforeFood: number;
  beforeWood: number;
  beforeLore: number;
  beforeFame: number;
  afterHarvestFood: number;
  afterHarvestWood: number;
  afterHarvestLore: number;
  afterHarvestFame: number;
  unitsAtWinter: number;
  upkeepFood: number;
  upkeepWood: number;
  paidFood: number;
  paidWood: number;
  afterWinterFood: number;
  afterWinterWood: number;
  tookUnrest: boolean;
  exhaustedUnrest?: boolean;
}

export interface CreatureMoveEvent {
  creatureId: string;
  kind: CreatureKind;
  fromTerritoryId: string;
  toTerritoryId: string;
  fromCentroid: { x: number; y: number };
  toCentroid: { x: number; y: number };
  removedUnits: Array<{ playerId: string; count: number }>;
}

export interface YearSummary {
  year: number;
  players: YearSummaryPlayerRow[];
  creaturesMoved: string[];
  creatureMoveEvents?: CreatureMoveEvent[];
}

export interface GameState {
  id: string;
  seed: number;
  rngState: number;
  config: GameRulesConfig;
  year: number;
  phase: Phase;
  firstPlayerId: string;
  firstToPassId: string | null;
  currentPlayerId: string;
  players: PlayerState[];
  placedTiles: PlacedTile[];
  tileDeck: string[];
  territories: Record<string, ComputedTerritory>;
  /** Persistent state keyed by regionKey ("tileId:regionId") so territory merges never lose units/buildings */
  regionUnits: Record<string, Record<string, number>>;
  regionWarchief: Record<string, Record<string, number>>;
  buildings: PlacedBuilding[];
  creatures: CreatureInstance[];
  creatureDeck: CreatureKind[];
  creatureDiscardPile: CreatureKind[];
  developmentDeck: string[];
  achievementDeck: string[];
  marketCards: string[];
  activeBattle: ActiveBattle | null;
  pendingPrompt: PendingPrompt | null;
  /** Remaining actions inside a played card */
  activeCardQueue: CardAction[];
  /** Turn/setup/end-of-year queues */
  setupQueue: string[];
  setupHands: Record<string, string[]>;
  creaturePhaseQueue: string[];
  respawnQueue: string[];
  winterQueue: string[];
  winnerIds: string[];
  winReason: 'domination' | 'fame' | null;
  lastYearSummary: YearSummary | null;
  log: GameLogEntry[];
  nextLogId: number;
  nextEntityId: number;
}

/** What a single player is legally allowed to see (hides opponents' hands & draw piles) */
export interface PlayerSummaryView {
  id: string;
  name: string;
  clanId: ClanId;
  resources: ResourceBag;
  fame: number;
  reserveUnits: number;
  handCount: number;
  drawPileCount: number;
  discardPileCount: number;
  activeCards: string[];
  unrestCount: number;
  clanUpgradesLeft?: string[];
  passed: boolean;
  connected: boolean;
  unitsOnMap: number;
}

export interface ProjectedGameState {
  maxYears: number;
  id: string;
  year: number;
  phase: Phase;
  firstPlayerId: string;
  firstToPassId: string | null;
  currentPlayerId: string;
  youId: string;
  yourHand: string[];
  yourDrawPileCount: number;
  yourDiscardPile: string[];
  yourClanUpgradesLeft?: string[];
  players: PlayerSummaryView[];
  placedTiles: PlacedTile[];
  tileDeckCount: number;
  territories: Record<string, ComputedTerritory>;
  regionUnits: Record<string, Record<string, number>>;
  regionWarchief: Record<string, Record<string, number>>;
  buildings: PlacedBuilding[];
  creatures: CreatureInstance[];
  scorchedTerritoryId?: string;
  creatureDeckCount: number;
  marketCards: string[];
  upcomingAchievements?: string[];
  activeBattle: ActiveBattle | null;
  pendingPrompt: PendingPrompt | null;
  winnerIds: string[];
  winReason: 'domination' | 'fame' | null;
  lastYearSummary: YearSummary | null;
  log: GameLogEntry[];
}

export type GameCommand =
  | { type: 'TRADE'; playerId: string; give: ResourceType[]; receive: ResourceType }
  | { type: 'SELECT_TILE'; playerId: string; tileId: string }
  | { type: 'REST_CARD'; playerId: string; cardIndex: number }
  | { type: 'SCORCH' | 'HUNT'; playerId: string; target: string }
  | { type: 'RAID'; playerId: string; target: ResourceType }
  | { type: 'SETUP_PLACE_TILE'; playerId: string; placement: PlacedTile }
  | { type: 'SETUP_PLACE_UNITS'; playerId: string; territoryId: string; deployChief?: boolean }
  | { type: 'PLAY_CARD'; playerId: string; cardIndex: number }
  | { type: 'PASS'; playerId: string }
  | { type: 'DRAFT_CARD'; playerId: string; cardId: string }
  | { type: 'PLACE_TILE'; playerId: string; placement: PlacedTile }
  | { type: 'RECRUIT'; playerId: string; territoryId: string; deployChief?: boolean }
  | { type: 'MOVE'; playerId: string; fromId: string; toId: string; count: number; includeChief?: boolean }
  | { type: 'SKIP_ACTION'; playerId: string }
  | { type: 'BUILD'; playerId: string; territoryId: string; regionKey: string; buildingId: string }
  | { type: 'COMBAT_FOOD'; playerId: string; food: number; units?: number }
  | { type: 'ROLL_DIE'; playerId: string }
  | { type: 'CHOOSE_DIE_FACE'; playerId: string; choice: CombatDieChoice }
  | { type: 'CHOOSE_RETREAT'; playerId: string; territoryId: string; count?: number }
  | { type: 'DISMISS_BATTLE'; playerId: string }
  | { type: 'RESPAWN_UNITS'; playerId: string; territoryId: string; deployChief?: boolean }
  | { type: 'CHOOSE_WILD'; playerId: string; choice: 'explore' | 'recruit' | 'move' | 'build' | 'food' }
  | { type: 'STONE_REPLACE'; playerId: string; cardIndex: number }
  | { type: 'STONE_CULL'; playerId: string; cardIndex: number }
  | { type: 'STONE_UPGRADE'; playerId: string; cardId: string; cardIndex: number; remove?: boolean }
  | { type: 'CREATURE_TARGET'; playerId: string; territoryId: string };

export const WINTER_UPKEEP_TABLE: Array<{
  minUnits: number;
  maxUnits: number;
  food: number;
  wood: number;
}> = [
  { minUnits: 0, maxUnits: 3, food: 0, wood: 0 },
  { minUnits: 4, maxUnits: 6, food: 1, wood: 0 },
  { minUnits: 7, maxUnits: 9, food: 2, wood: 0 },
  { minUnits: 10, maxUnits: 12, food: 3, wood: 1 },
  { minUnits: 13, maxUnits: Infinity, food: 4, wood: 2 },
];

export function getWinterUpkeep(unitCount: number): { food: number; wood: number } {
  const row = WINTER_UPKEEP_TABLE.find((r) => unitCount >= r.minUnits && unitCount <= r.maxUnits);
  return row ? { food: row.food, wood: row.wood } : { food: 4, wood: 2 };
}

export function getClosedTerritoryFame(tileCount: number): number {
  if (tileCount < 2) return 0;
  return tileCount === 2 ? 1 : 2;
}
