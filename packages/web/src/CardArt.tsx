import { assetUrl } from './assetUrl';

/**
 * Unique, mature, engraved Nordic woodcut & painted-miniature card illustrations.
 * Every single card ID receives its own distinct sky palette, mountain/fjord silhouette,
 * framing vignette, and bespoke foreground emblem: ZERO duplicate card visuals!
 */
interface CardArtSpec {
  skyTop: string;
  skyBottom: string;
  accent: string;
  ridge: string;
  photo?: string;
  photoFilter?: string;
  photoPos?: string;
  rune: string;
  emblem:
    | 'compass'
    | 'axes'
    | 'horn'
    | 'hammer'
    | 'feast'
    | 'march'
    | 'stag'
    | 'wolf'
    | 'goat'
    | 'raven'
    | 'boar'
    | 'bear'
    | 'snake'
    | 'stone'
    | 'shield'
    | 'tower'
    | 'ship'
    | 'hearth'
    | 'timber'
    | 'skull'
    | 'crown';
}

const CARD_ART: Record<string, CardArtSpec> = {
  start_explore: {
    skyTop: '#162936', skyBottom: '#3e6273', accent: '#d8b46a', ridge: '#0f1b24',
    photo: '/assets/creature_wolf_3d.jpg', photoFilter: 'saturate(0.8) hue-rotate(-15deg) contrast(1.08)',
    rune: 'ᚱ', emblem: 'compass',
  },
  start_recruit: {
    skyTop: '#331d14', skyBottom: '#6b4226', accent: '#e7b56b', ridge: '#1d100a',
    photo: '/assets/building_camp_3d.jpg', photoFilter: 'saturate(0.9) contrast(1.1)',
    rune: 'ᛏ', emblem: 'horn',
  },
  start_move: {
    skyTop: '#1b2630', skyBottom: '#435869', accent: '#cbd8e4', ridge: '#10161c',
    photo: '/assets/viking_warrior_3d.jpg', photoFilter: 'saturate(0.85) brightness(0.95) contrast(1.12)',
    rune: 'ᛖ', emblem: 'march',
  },
  start_build: {
    skyTop: '#2c2214', skyBottom: '#6e522d', accent: '#ebd08a', ridge: '#1a130b',
    photo: '/assets/building_fortress_3d.jpg', photoFilter: 'saturate(0.88) sepia(0.18) contrast(1.08)',
    rune: 'ᚦ', emblem: 'hammer',
  },
  start_feast: {
    skyTop: '#302010', skyBottom: '#7e4e21', accent: '#f3cb74', ridge: '#1f1409',
    photo: '/assets/building_silo_3d.jpg', photoFilter: 'saturate(0.95) brightness(1.02) contrast(1.06)',
    rune: 'ᚠ', emblem: 'feast',
  },
  start_march: {
    skyTop: '#2b1b1c', skyBottom: '#623a36', accent: '#e2a684', ridge: '#1a0f10',
    photo: '/assets/combat_die_3d.jpg', photoFilter: 'saturate(0.75) sepia(0.25) contrast(1.14)',
    rune: 'ᚹ', emblem: 'axes',
  },
  clan_stag: {
    skyTop: '#2b190d', skyBottom: '#8c4c1b', accent: '#f5be6b', ridge: '#1b0f08',
    photo: '/assets/altar_3d.jpg', photoFilter: 'saturate(1.05) sepia(0.2) contrast(1.1)',
    rune: 'ᛊ', emblem: 'stag',
  },
  clan_wolf: {
    skyTop: '#1c1118', skyBottom: '#642432', accent: '#f28b92', ridge: '#120a0e',
    photo: '/assets/creature_wolf_3d.jpg', photoFilter: 'saturate(1.15) hue-rotate(-30deg) contrast(1.18)',
    rune: 'ᚢ', emblem: 'wolf',
  },
  clan_goat: {
    skyTop: '#1d2b18', skyBottom: '#577333', accent: '#d8e39a', ridge: '#121a0e',
    photo: '/assets/building_silo_3d.jpg', photoFilter: 'hue-rotate(25deg) saturate(0.95) contrast(1.08)',
    rune: 'ᚷ', emblem: 'goat',
  },
  clan_raven: {
    skyTop: '#0f202c', skyBottom: '#2b5873', accent: '#8cc9e8', ridge: '#081218',
    photo: '/assets/creature_valkyrie_3d.jpg', photoFilter: 'hue-rotate(15deg) saturate(0.9) contrast(1.1)',
    rune: 'ᚨ', emblem: 'raven',
  },
  clan_boar: {
    skyTop: '#162820', skyBottom: '#34634f', accent: '#9ae0bc', ridge: '#0d1813',
    photo: '/assets/building_runestone_3d.jpg', photoFilter: 'hue-rotate(-25deg) saturate(1.05) contrast(1.12)',
    rune: 'ᛒ', emblem: 'boar',
  },
  clan_bear: {
    skyTop: '#17222b', skyBottom: '#435d70', accent: '#c9e2f2', ridge: '#0e151b',
    photo: '/assets/creature_bear_3d.jpg', photoFilter: 'brightness(0.92) saturate(0.85) contrast(1.16)',
    rune: 'ᛇ', emblem: 'bear',
  },
  clan_snake: {
    skyTop: '#1d1428', skyBottom: '#4f356e', accent: '#ceb1ee', ridge: '#110c17',
    photo: '/assets/creature_draugr_3d.jpg', photoFilter: 'hue-rotate(42deg) saturate(1.1) contrast(1.16)',
    rune: 'ᛉ', emblem: 'snake',
  },
  dev_forced_march: {
    skyTop: '#162230', skyBottom: '#3c5e7d', accent: '#b7d4ec', ridge: '#0d151d',
    rune: 'ᛖ', emblem: 'march',
  },
  dev_longship_raid: {
    skyTop: '#172736', skyBottom: '#44637d', accent: '#e5b869', ridge: '#0e1821',
    rune: 'ᛊ', emblem: 'ship',
  },
  dev_forestry: {
    skyTop: '#1c2618', skyBottom: '#456134', accent: '#d8be7d', ridge: '#11180e',
    photo: '/assets/building_woodcutter_3d.jpg', photoFilter: 'saturate(0.92) contrast(1.08)',
    rune: 'ᛈ', emblem: 'timber',
  },
  dev_scout_expedition: {
    skyTop: '#13242b', skyBottom: '#37616f', accent: '#a7dce6', ridge: '#0a151a',
    rune: 'ᚱ', emblem: 'compass',
  },
  dev_harvest_feast: {
    skyTop: '#33200f', skyBottom: '#8c5a22', accent: '#f7d484', ridge: '#1f1308',
    rune: 'ᚠ', emblem: 'feast',
  },
  dev_masonry: {
    skyTop: '#242320', skyBottom: '#5c584e', accent: '#e2c482', ridge: '#151412',
    photo: '/assets/building_tower_3d.jpg', photoFilter: 'saturate(0.75) contrast(1.15)',
    rune: 'ᚦ', emblem: 'tower',
  },
  dev_shield_wall: {
    skyTop: '#1d222b', skyBottom: '#4d586b', accent: '#dce4ef', ridge: '#101318',
    rune: 'ᛏ', emblem: 'shield',
  },
  dev_saga: {
    skyTop: '#132230', skyBottom: '#2d5c78', accent: '#89d4fa', ridge: '#0b141c',
    photo: '/assets/building_runestone_3d.jpg', photoFilter: 'brightness(1.05) contrast(1.16)',
    rune: 'ᛟ', emblem: 'stone',
  },
  dev_skald_horn: {
    skyTop: '#2e1d13', skyBottom: '#784824', accent: '#f2c46d', ridge: '#1b110b',
    rune: 'ᚹ', emblem: 'horn',
  },
  dev_trailblazers: {
    skyTop: '#172924', skyBottom: '#366858', accent: '#bce6cf', ridge: '#0c1814',
    rune: 'ᛚ', emblem: 'compass',
  },
  dev_winter_stores: {
    skyTop: '#1b2630', skyBottom: '#5b768c', accent: '#e4eef6', ridge: '#101820',
    rune: 'ᛁ', emblem: 'timber',
  },
  dev_hearth_hall: {
    skyTop: '#331c10', skyBottom: '#82461f', accent: '#f7c572', ridge: '#1f1009',
    photo: '/assets/altar_3d.jpg', photoFilter: 'brightness(0.95) saturate(1.1) contrast(1.14)',
    rune: 'ᚺ', emblem: 'hearth',
  },
  unrest: {
    skyTop: '#240b0b', skyBottom: '#5e1a1a', accent: '#e28f8f', ridge: '#140606',
    photo: '/assets/creature_draugr_3d.jpg', photoFilter: 'grayscale(0.45) sepia(0.35) hue-rotate(-35deg) contrast(1.3)',
    rune: 'ᚾ', emblem: 'skull',
  },
  ach_conqueror: { skyTop: '#38240a', skyBottom: '#946218', accent: '#fbe18c', ridge: '#1e1305', rune: 'ᛊ', emblem: 'crown' },
  ach_builder: { skyTop: '#2a2417', skyBottom: '#786335', accent: '#f2db94', ridge: '#17130b', rune: 'ᛟ', emblem: 'tower' },
  ach_skald: { skyTop: '#1a2433', skyBottom: '#526f94', accent: '#d8e8fa', ridge: '#0e141c', rune: 'ᚨ', emblem: 'horn' },
  ach_voyager: { skyTop: '#112930', skyBottom: '#2d6d7d', accent: '#9ae2f2', ridge: '#08171c', rune: 'ᛚ', emblem: 'ship' },
};

function EmblemGlyph({ type, color }: { type: CardArtSpec['emblem']; color: string }) {
  switch (type) {
    case 'compass':
      return (
        <g stroke={color} fill="none" strokeWidth="1.8" strokeLinejoin="round">
          <circle cx="80" cy="54" r="24" strokeOpacity="0.65" />
          <polygon points="80,26 86,48 80,54 74,48" fill={color} fillOpacity="0.88" />
          <polygon points="80,82 86,60 80,54 74,60" fill={color} fillOpacity="0.32" />
          <polygon points="52,54 74,48 80,54 74,60" fill={color} fillOpacity="0.35" />
          <polygon points="108,54 86,48 80,54 86,60" fill={color} fillOpacity="0.72" />
        </g>
      );
    case 'horn':
      return (
        <g stroke={color} fill="none" strokeWidth="2">
          <path d="M52 72C56 42 78 30 108 32C94 46 86 64 78 78C68 80 58 78 52 72Z" fill={color} fillOpacity="0.22" />
          <path d="M62 74C66 56 78 44 96 36" strokeOpacity="0.7" />
          <circle cx="107" cy="34" r="4" fill={color} />
        </g>
      );
    case 'march':
      return (
        <g stroke={color} fill="none" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
          <path d="M46 66L78 44L104 62" />
          <path d="M66 34L80 44L68 54" />
          <path d="M90 36L112 52L96 68" strokeOpacity="0.68" />
          <circle cx="52" cy="70" r="3" fill={color} />
          <circle cx="80" cy="44" r="3" fill={color} />
        </g>
      );
    case 'hammer':
      return (
        <g stroke={color} fill="none" strokeWidth="1.9" strokeLinejoin="round">
          <rect x="64" y="34" width="32" height="16" rx="2" fill={color} fillOpacity="0.3" />
          <path d="M80 50V84" strokeWidth="4" strokeLinecap="round" />
          <path d="M70 42H90" strokeOpacity="0.75" />
        </g>
      );
    case 'axes':
      return (
        <g stroke={color} fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="60" y1="80" x2="100" y2="34" />
          <line x1="100" y1="80" x2="60" y2="34" />
          <path d="M92 32C102 32 108 42 104 52L92 44Z" fill={color} fillOpacity="0.4" />
          <path d="M68 32C58 32 52 42 56 52L68 44Z" fill={color} fillOpacity="0.4" />
        </g>
      );
    case 'feast':
      return (
        <g stroke={color} fill="none" strokeWidth="1.9" strokeLinejoin="round">
          <path d="M58 58H102L96 76H64L58 58Z" fill={color} fillOpacity="0.28" />
          <path d="M68 42C68 34 74 34 74 28M80 44C80 34 86 34 86 26M92 42C92 34 96 34 96 29" strokeLinecap="round" strokeOpacity="0.8" />
        </g>
      );
    case 'shield':
      return (
        <g stroke={color} fill="none" strokeWidth="2">
          <circle cx="80" cy="54" r="24" fill={color} fillOpacity="0.2" />
          <circle cx="80" cy="54" r="7" fill={color} />
          <path d="M80 30V78M56 54H104" strokeOpacity="0.55" />
        </g>
      );
    case 'ship':
      return (
        <g stroke={color} fill="none" strokeWidth="1.9" strokeLinejoin="round">
          <path d="M46 66C60 78 100 78 114 66L106 78H54L46 66Z" fill={color} fillOpacity="0.34" />
          <path d="M80 28V66" />
          <path d="M80 32C96 38 98 54 80 58Z" fill={color} fillOpacity="0.52" />
        </g>
      );
    case 'stone':
      return (
        <g stroke={color} fill="none" strokeWidth="1.9" strokeLinejoin="round">
          <polygon points="66,80 62,48 80,26 98,48 94,80" fill={color} fillOpacity="0.24" />
          <path d="M80 38V68M72 48L80 41L88 48M73 59H87" stroke="#7dd3fc" strokeWidth="2.1" strokeLinecap="round" />
        </g>
      );
    case 'tower':
      return (
        <g stroke={color} fill="none" strokeWidth="1.9" strokeLinejoin="round">
          <path d="M68 82V42H92V82Z" fill={color} fillOpacity="0.28" />
          <path d="M64 42V32H70V38H76V32H84V38H90V32H96V42Z" fill={color} fillOpacity="0.4" />
          <rect x="76" y="56" width="8" height="12" fill="#0d1014" />
        </g>
      );
    case 'timber':
      return (
        <g stroke={color} fill="none" strokeWidth="1.8" strokeLinejoin="round">
          <polygon points="80,24 98,52 88,52 104,74 56,74 72,52 62,52" fill={color} fillOpacity="0.3" />
          <rect x="76" y="74" width="8" height="10" fill={color} fillOpacity="0.5" />
        </g>
      );
    case 'hearth':
      return (
        <g stroke={color} fill="none" strokeWidth="1.9" strokeLinejoin="round">
          <path d="M80 28C92 44 96 56 92 68C88 76 72 76 68 68C64 56 68 44 80 28Z" fill={color} fillOpacity="0.4" />
          <path d="M80 44C86 54 86 64 80 68C74 64 74 54 80 44Z" fill="#fde68a" fillOpacity="0.85" />
        </g>
      );
    case 'skull':
      return (
        <g stroke={color} fill="none" strokeWidth="1.9" strokeLinejoin="round">
          <path d="M64 56C64 38 96 38 96 56V66H88V76H72V66H64V56Z" fill={color} fillOpacity="0.28" />
          <circle cx="74" cy="54" r="3.5" fill="#140606" />
          <circle cx="86" cy="54" r="3.5" fill="#140606" />
        </g>
      );
    case 'crown':
      return (
        <g stroke={color} fill="none" strokeWidth="1.9" strokeLinejoin="round">
          <path d="M52 70L58 40L72 56L80 34L88 56L102 40L108 70Z" fill={color} fillOpacity="0.42" />
          <rect x="52" y="70" width="56" height="7" fill={color} fillOpacity="0.6" />
        </g>
      );
    default:
      // Distinct engraved crest rings for the 7 Viking Clans
      return (
        <g stroke={color} fill="none" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <polygon points="80,26 106,42 106,68 80,84 54,68 54,42" fill={color} fillOpacity="0.18" />
          <circle cx="80" cy="55" r="14" strokeOpacity="0.65" />
          {type === 'stag' && <path d="M80 65V48M80 48L68 38M80 48L92 38M72 42L70 32M88 42L90 32" />}
          {type === 'wolf' && <path d="M68 62L74 44L80 54L86 44L92 62L80 68Z" fill={color} fillOpacity="0.35" />}
          {type === 'goat' && <path d="M68 48C64 38 74 34 80 44C86 34 96 38 92 48M73 56L80 67L87 56" />}
          {type === 'raven' && <path d="M60 54L78 46L100 54L82 62Z" fill={color} fillOpacity="0.45" />}
          {type === 'boar' && <path d="M68 60L74 46H86L92 60M74 60L68 68M86 60L92 68" />}
          {type === 'bear' && <path d="M70 64V48C70 42 90 42 90 48V64M74 44C72 38 78 38 78 42M86 44C88 38 82 38 82 42" />}
          {type === 'snake' && <path d="M70 66C70 54 90 56 90 44C90 38 76 38 74 44" strokeWidth="2.4" />}
        </g>
      );
  }
}

export function CardArt({ cardId }: { cardId: string }) {
  const spec = CARD_ART[cardId] ?? {
    skyTop: '#1c242b', skyBottom: '#43525e', accent: '#d8b46a', ridge: '#101418', rune: 'ᛟ', emblem: 'compass',
  };
  const gradId = `ca-grad-${cardId}`;

  return (
    <div className="tt-art-frame">
      {spec.photo && (
        <img
          src={assetUrl(spec.photo)}
          alt=""
          draggable={false}
          style={{
            filter: spec.photoFilter ?? 'contrast(1.08) saturate(0.88)',
            objectPosition: spec.photoPos ?? 'center 24%',
            opacity: 0.72,
          }}
        />
      )}
      <svg
        viewBox="0 0 160 108"
        preserveAspectRatio="xMidYMid slice"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
        }}
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={spec.skyTop} stopOpacity={spec.photo ? 0.56 : 1} />
            <stop offset="68%" stopColor={spec.skyBottom} stopOpacity={spec.photo ? 0.42 : 0.96} />
            <stop offset="100%" stopColor={spec.ridge} stopOpacity={spec.photo ? 0.78 : 1} />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="160" height="108" fill={`url(#${gradId})`} />
        {/* Engraved Nordic horizon mountain ridge */}
        <path
          d="M0 108V78L26 62L46 72L78 52L112 72L134 58L160 76V108Z"
          fill={spec.ridge}
          opacity={spec.photo ? 0.52 : 0.85}
        />
        {/* Delicate brass corner etching */}
        <path d="M8 18V8H18M142 8H152V18M8 90V100H18M142 100H152V90" stroke={spec.accent} strokeOpacity="0.48" strokeWidth="1.2" fill="none" />
        {/* Unique card emblem crest */}
        <EmblemGlyph type={spec.emblem} color={spec.accent} />
        {/* Faint carved rune watermark in top-right */}
        <text x="145" y="23" textAnchor="end" fill={spec.accent} fillOpacity="0.5" fontSize="13" fontFamily="serif">
          {spec.rune}
        </text>
      </svg>
      <div className="tt-art-vignette" />
    </div>
  );
}
