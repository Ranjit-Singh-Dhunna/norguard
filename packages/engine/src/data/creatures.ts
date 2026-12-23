import type { CreatureDef, CreatureKind } from '@norguard/shared';

/** Base game Creatures module (4 types). Stacked weaker -> stronger inside the Creature deck. */
export const CREATURES: Record<CreatureKind, CreatureDef> = {
  wolf: {
    kind: 'wolf',
    name: 'Wolf',
    tier: 1,
    strength: 2,
    fameReward: 1,
    resourceReward: { food: 1 },
    blocksHarvest: true,
    summary: 'Prevents the occupied territory from producing resources during Harvest.',
  },
  brown_bear: {
    kind: 'brown_bear',
    name: 'Brown Bear',
    tier: 1,
    strength: 3,
    fameReward: 2,
    resourceReward: { food: 1 },
    onEnterRemoveUnits: 1,
    summary: 'When entering or spawning on a player-occupied territory, remove 1 unit.',
  },
  draugr: {
    kind: 'draugr',
    name: 'Draugr',
    tier: 2,
    strength: 4,
    fameReward: 2,
    resourceReward: { lore: 1 },
    onEnterRemoveUnits: 1,
    summary: 'Undead hunter that pursues player units across borders and disrupts control.',
  },
  fallen_valkyrie: {
    kind: 'fallen_valkyrie',
    name: 'Fallen Valkyrie',
    tier: 3,
    strength: 7,
    fameReward: 4,
    resourceReward: { lore: 2 },
    onEnterRemoveUnits: 1,
    summary: 'Hostile myth: never shares territory, triggers combat (STR 7), grants +4 Fame if slain.',
  },
};

/** Default stacked Creature deck: Tier 1 early, Tier 2 mid, Tier 3 late (includes 2 Fallen Valkyries for full 35-tile matches!). */
export function buildCreatureDeck(): CreatureKind[] {
  return [
    'wolf',
    'wolf',
    'wolf',
    'wolf',
    'brown_bear',
    'brown_bear',
    'brown_bear',
    'draugr',
    'draugr',
    'draugr',
    'fallen_valkyrie',
    'fallen_valkyrie',
  ];
}
