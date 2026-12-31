import type { CreatureDef, CreatureKind } from '@norguard/shared';
import { shuffle } from '../rng.js';

/** Base-game creature card rules. Duplicate miniatures remain separate cards in the draw pile. */
export const CREATURES: Record<CreatureKind, CreatureDef> = {
  wolf: {
    kind: 'wolf',
    name: 'Wolf',
    tier: 1,
    strength: 4,
    fameReward: 1,
    blocksHarvest: true,
    sharesTerritory: true,
    movementPriority: ['resources', 'units', 'buildings'],
    summary: 'A territory with this creature produces no territory Fame or resources at Harvest. Buildings still produce.',
  },
  brown_bear: {
    kind: 'brown_bear',
    name: 'Brown Bear',
    tier: 1,
    strength: 6,
    fameReward: 3,
    sharesTerritory: true,
    blocksBuildRecruit: true,
    blocksExploreMoveOut: true,
    movementPriority: ['buildings', 'resources', 'units'],
    summary: 'Players cannot build, recruit, explore, or move units out of its territory.',
  },
  draugr: {
    kind: 'draugr',
    name: 'Draugr',
    tier: 2,
    strength: 5,
    fameReward: 2,
    onEnterRemoveUnits: 1,
    sharesTerritory: true,
    movementPriority: ['units', 'buildings', 'resources'],
    summary: 'Removes one unit when appearing in or moving into a controlled territory.',
  },
  fallen_valkyrie: {
    kind: 'fallen_valkyrie',
    name: 'Fallen Valkyrie',
    tier: 3,
    strength: 7,
    fameReward: 4,
    sharesTerritory: false,
    movementPriority: ['units', 'resources', 'buildings'],
    summary: 'Hostile myth: never shares territory, triggers combat (STR 7), grants +4 Fame if slain.',
  },
};

/** The physical module has nine creature cards, with a low-strength opening stack. */
export function buildCreatureDeck(playerCount: number, seed: number): { cards: CreatureKind[]; nextState: number } {
  const low = [
    'wolf',
    'wolf',
    'wolf',
    'brown_bear',
    'brown_bear',
    'draugr',
    'draugr',
  ] as CreatureKind[];
  const high = ['fallen_valkyrie', 'fallen_valkyrie'] as CreatureKind[];
  const lowShuffled = shuffle(low, seed);
  const topCount = Math.min(playerCount + 1, lowShuffled.items.length);
  const top = lowShuffled.items.slice(0, topCount);
  const bottomShuffled = shuffle(
    [...lowShuffled.items.slice(topCount), ...high],
    lowShuffled.nextState,
  );
  return { cards: [...top, ...bottomShuffled.items], nextState: bottomShuffled.nextState };
}
