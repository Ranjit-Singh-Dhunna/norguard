import type { DieFace } from '@norguard/shared';

/**
 * Custom 6-sided Northgard Combat Die.
 * Exact face distribution marked [NEEDS IMAGE / CHECK] in docs/rules-checklist.md.
 */
export const COMBAT_DIE_FACES: DieFace[] = [
  { id: 'die_0', axes: 0, skulls: 0, label: 'Blank' },
  { id: 'die_1a', axes: 1, skulls: 0, label: '1 Axe' },
  { id: 'die_2a', axes: 2, skulls: 0, label: '2 Axes' },
  { id: 'die_3a', axes: 3, skulls: 0, label: '3 Axes' },
  { id: 'die_1s', axes: 0, skulls: 1, label: '1 Skull' },
  { id: 'die_hybrid', axes: 1, skulls: 1, hybrid: true, label: '1 Axe OR 1 Skull' },
];
