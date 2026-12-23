/**
 * Razor-sharp Nordic vector iconography (renders identically across macOS, Windows, Linux & mobile):
 * - Food   = Nordic Cattle Emblem
 * - Wood   = Pine Conifer Emblem
 * - Stone  = Glowing Carved Runestone
 * - Fame   = Sunlit Nordic Star
 * - Axe    = Bearded Viking Battle Axe
 * - Skull  = Engraved Casualty Skull
 * - Shield = Round Nordic Shield
 * - Swords = Crossed Blades (Troops / Clash)
 */
export function FoodIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ verticalAlign: '-2px', flexShrink: 0 }} aria-label="Food">
      <path d="M5 7C3.2 5.4 3 3.2 4.5 2C5.2 4.2 6.8 5.2 8.2 5.6L9.4 7H14.6L15.8 5.6C17.2 5.2 18.8 4.2 19.5 2C21 3.2 20.8 5.4 19 7L17.4 10.5L16.2 17.8C15.9 19.6 14.3 21 12.5 21H11.5C9.7 21 8.1 19.6 7.8 17.8L6.6 10.5L5 7Z" fill="#f59e0b" stroke="#2c1705" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M8.5 14.5C8.5 13.4 9.8 12.8 12 12.8C14.2 12.8 15.5 13.4 15.5 14.5L15 17.6C14.8 18.7 13.7 19.5 12 19.5C10.3 19.5 9.2 18.7 9 17.6L8.5 14.5Z" fill="#fef3c7" />
      <circle cx="9.6" cy="10.2" r="1.1" fill="#291406" />
      <circle cx="14.4" cy="10.2" r="1.1" fill="#291406" />
      <circle cx="10.5" cy="16.2" r="0.85" fill="#78350f" />
      <circle cx="13.5" cy="16.2" r="0.85" fill="#78350f" />
    </svg>
  );
}

export function WoodIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ verticalAlign: '-2px', flexShrink: 0 }} aria-label="Wood">
      <rect x="10.2" y="16" width="3.6" height="6" rx="0.8" fill="#8b5a2b" stroke="#1f1208" strokeWidth="1.2" />
      <path d="M12 2L17.4 9.4H14.5L19.2 15.2H15.6L20 19.2H4L8.4 15.2H4.8L9.5 9.4H6.6L12 2Z" fill="#34d399" stroke="#064e3b" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M12 3.8L14.4 7.5H12V3.8ZM12 9.5L15.6 13.4H12V9.5Z" fill="#a7f3d0" opacity="0.6" />
    </svg>
  );
}

export function StoneIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ verticalAlign: '-2px', flexShrink: 0 }} aria-label="Stone">
      <path d="M7.2 21L5.6 11.4L8.5 4L12 2L15.7 4.2L18.4 11.6L16.8 21H7.2Z" fill="#64748b" stroke="#0f172a" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M12 2L15.7 4.2L18.4 11.6L16.8 21H12V2Z" fill="#334155" opacity="0.58" />
      <path d="M12 6.8V17.2M9.1 10L12 7.4L14.9 10M9.8 13.8H14.2" stroke="#38bdf8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FameIcon({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ verticalAlign: '-2px', flexShrink: 0 }} aria-label="Fame">
      <path d="M12 2.4L15 8.5L21.7 9.5L16.8 14.2L18 20.8L12 17.6L6 20.8L7.2 14.2L2.3 9.5L9 8.5L12 2.4Z" fill="#fbbf24" stroke="#451a03" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M12 4.8L14 9L18.5 9.7L15.2 12.9L12 11.2V4.8Z" fill="#fef3c7" opacity="0.55" />
    </svg>
  );
}

export function AxeIcon({ size = 16, color = '#fbbf24' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ verticalAlign: '-2px', flexShrink: 0 }} aria-label="Axe">
      <path d="M5 20L15.5 9.5" stroke="#cbd5e1" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M12.2 5.4C14.8 3.2 18.2 3.2 20.2 5.2C18.5 7.4 18.2 10.6 20 13.2C17.2 14.2 14 13.4 12 11.2L10.4 9.6C10.2 8 10.8 6.6 12.2 5.4Z" fill={color} stroke="#0f172a" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M13.6 6.2L18.4 11" stroke="#fffbeb" strokeWidth="1" opacity="0.65" strokeLinecap="round" />
    </svg>
  );
}

export function SkullIcon({ size = 16, color = '#f87171' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ verticalAlign: '-2px', flexShrink: 0 }} aria-label="Skull">
      <path d="M12 2.8C7.6 2.8 4.4 6 4.4 10.2C4.4 12.9 5.8 15.2 7.8 16.4V19.2C7.8 20.1 8.5 20.8 9.4 20.8H14.6C15.5 20.8 16.2 20.1 16.2 19.2V16.4C18.2 15.2 19.6 12.9 19.6 10.2C19.6 6 16.4 2.8 12 2.8Z" fill={color} stroke="#1f0808" strokeWidth="1.4" strokeLinejoin="round" />
      <circle cx="9.1" cy="10.8" r="2" fill="#180707" />
      <circle cx="14.9" cy="10.8" r="2" fill="#180707" />
      <path d="M12 13.2L11 15H13L12 13.2Z" fill="#180707" />
      <path d="M10.2 17.8V20.5M12 17.8V20.5M13.8 17.8V20.5" stroke="#180707" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

export function ShieldIcon({ size = 14, color = '#38bdf8' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ verticalAlign: '-2px', flexShrink: 0 }} aria-label="Defense">
      <path d="M12 2.4L4.2 5.4V11.6C4.2 16.4 7.6 20.2 12 21.8C16.4 20.2 19.8 16.4 19.8 11.6V5.4L12 2.4Z" fill={color} stroke="#0f172a" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M12 4.4V19.6" stroke="#f8fafc" strokeWidth="1.4" opacity="0.55" />
    </svg>
  );
}

export function SwordsIcon({ size = 15, color = '#b8323c' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ verticalAlign: '-2px', flexShrink: 0 }} aria-label="Troops">
      {/* Crossed blades with crisp dark steel stroke so they pop sharply on ANY background! */}
      <path d="M19.5 4L9.8 13.7M19.5 4L16.2 4.4L9.8 10.8M19.5 4L19.1 7.3L12.7 13.7" fill="#cbd5e1" stroke="#1e293b" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4.5 4L14.2 13.7M4.5 4L7.8 4.4L14.2 10.8M4.5 4L4.9 7.3L11.3 13.7" fill="#94a3b8" stroke="#1e293b" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      {/* Bold hilts & pommels */}
      <path d="M6.2 17.8L9.8 14.2M17.8 17.8L14.2 14.2" stroke={color} strokeWidth="2.8" strokeLinecap="round" />
      <path d="M4.6 19.4L6.4 17.6M19.4 19.4L17.6 17.6" stroke="#854d0e" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="4.4" cy="19.6" r="1.4" fill="#d97706" stroke="#1e293b" strokeWidth="0.8" />
      <circle cx="19.6" cy="19.6" r="1.4" fill="#d97706" stroke="#1e293b" strokeWidth="0.8" />
    </svg>
  );
}

export function QuickBoltIcon({ size = 11 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ verticalAlign: '-1px', flexShrink: 0 }} aria-label="Quick">
      <path d="M13 2L4 14H11L10 22L20 10H13V2Z" fill="#fde047" stroke="#713f12" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}
