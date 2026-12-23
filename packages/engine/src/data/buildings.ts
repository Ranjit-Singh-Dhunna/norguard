import type { BuildingDef } from '@norguard/shared';

/**
 * Base game buildings.
 * Small Buildings: 1 Wood (small/square slots only).
 * Large Buildings: 3 Wood (large/octagon slots only).
 * Exact card/building count & carved-stone variants pending Phase 0 image verification.
 */
export const BUILDINGS: Record<string, BuildingDef> = {
  food_silo: {
    id: 'food_silo',
    name: 'Food Silo',
    size: 'small',
    woodCost: 1,
    harvestResources: { food: 1 },
    summary: 'Harvest: +1 Food.',
  },
  woodcutters_hut: {
    id: 'woodcutters_hut',
    name: "Woodcutter's Hut",
    size: 'small',
    woodCost: 1,
    harvestResources: { wood: 1 },
    summary: 'Harvest: +1 Wood.',
  },
  training_camp: {
    id: 'training_camp',
    name: 'Training Camp',
    size: 'small',
    woodCost: 1,
    recruitBonus: 1,
    summary: 'Recruit: +1 extra unit when recruiting here.',
  },
  defense_tower: {
    id: 'defense_tower',
    name: 'Defense Tower',
    size: 'small',
    woodCost: 1,
    combatDefenseBonus: 1,
    summary: 'Defense: +1 Combat Strength when defending.',
  },
  runestone: {
    id: 'runestone',
    name: 'Runestone',
    size: 'small',
    requiresStone: true,
    woodCost: 1,
    harvestResources: { lore: 1 },
    summary: 'Carved Stone slot only. Harvest: +1 Stone.',
  },
  longhouse: {
    id: 'longhouse',
    name: 'Longhouse',
    size: 'small',
    woodCost: 1,
    handSizeBonus: 1,
    summary: 'Small Building. Draw +1 extra card every Year (+1 Hand Size).',
  },
  fortress: {
    id: 'fortress',
    name: 'Fortress',
    size: 'large',
    woodCost: 3,
    combatDefenseBonus: 2,
    summary: 'Large Building. Defense: +2 Combat Strength. Counts toward 3-Large-Building win.',
  },
  altar_of_kings: {
    id: 'altar_of_kings',
    name: 'Altar of Kings',
    size: 'large',
    woodCost: 3,
    harvestFame: 3,
    alwaysHarvestFame: true,
    summary: 'Large Building. Harvest: +3 Fame even if territory is open.',
  },
  forge: {
    id: 'forge',
    name: 'Forge',
    size: 'large',
    woodCost: 3,
    combatDefenseBonus: 1,
    harvestResources: { wood: 1 },
    summary: 'Large Building. +1 Defense & Harvest +1 Wood.',
  },
  menhir: {
    id: 'menhir',
    name: 'Menhir',
    size: 'large',
    woodCost: 3,
    handSizeBonus: 1,
    harvestResources: { lore: 1 },
    harvestFame: 1,
    summary: 'Large Building. +1 extra card/Year, Harvest +1 Stone & +1 Fame when closed.',
  },
};

export const BUILDING_LIST: BuildingDef[] = Object.values(BUILDINGS);
