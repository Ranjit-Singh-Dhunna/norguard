import type { ClanDef, ClanId } from '@norguard/shared';

/** Base game clan powers. */
export const CLANS: Record<ClanId, ClanDef> = {
  stag: {
    id: 'stag',
    name: 'Clan of the Stag',
    color: '#f59e0b',
    accent: '#fef3c7',
    badge: 'ST',
    powerSummary: 'Gain 1 Fame per controlled territory closed by exploring or conquered in battle.',
    startingUnits: 3,
  },
  wolf: {
    id: 'wolf',
    name: 'Clan of the Wolf',
    color: '#dc2626',
    accent: '#fecaca',
    badge: 'WF',
    powerSummary: 'Gain 1 Food when you win combat as the attacker.',
    startingUnits: 3,
  },
  goat: {
    id: 'goat',
    name: 'Clan of the Goat',
    color: '#16a34a',
    accent: '#bbf7d0',
    badge: 'GT',
    powerSummary: 'Gain 1 Food when you build a small building, or 2 Food for a large building.',
    startingUnits: 3,
  },
  raven: {
    id: 'raven',
    name: 'Clan of the Raven',
    color: '#2563eb',
    accent: '#bfdbfe',
    badge: 'RV',
    powerSummary: 'When Explore closes one or more of your territories, collect their resource yields immediately.',
    startingUnits: 3,
  },
  boar: {
    id: 'boar',
    name: 'Clan of the Boar',
    color: '#9333ea',
    accent: '#e9d5ff',
    badge: 'BR',
    powerSummary: 'Gain 1 Stone when Explore closes no territories.',
    startingUnits: 3,
  },
  bear: {
    id: 'bear',
    name: 'Clan of the Bear',
    color: '#06b6d4',
    accent: '#cffafe',
    badge: 'BE',
    powerSummary: 'Kaija is worth 2 combat points, cannot enter enemy territories, and is excluded from Winter upkeep.',
    startingUnits: 3,
    hasWarchief: true,
    startingNote: 'Kaija, the Armored Bear, joins your starting force.',
  },
  snake: {
    id: 'snake',
    name: 'Clan of the Snake',
    color: '#ec4899',
    accent: '#fbcfe8',
    badge: 'SN',
    powerSummary: 'Place the Scorched Earth token before clan actions. Gain 1 combat point there; in Harvest, steal 1 resource from an enemy there.',
    startingUnits: 3,
  },
};

export const CLAN_LIST: ClanDef[] = Object.values(CLANS);
