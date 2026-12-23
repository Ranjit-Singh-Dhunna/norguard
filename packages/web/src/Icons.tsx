/**
 * Crisp engraved inline SVG resource icons matching the Nordic tabletop palette:
 * - Food  = Nordic Cattle Head (replaces apple/tree)
 * - Wood  = Fruitless Nordic Pine Conifer (replaces logs)
 * - Stone = Carved Glowing Runestone (replaces scroll/lore)
 */
export function FoodIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ verticalAlign: '-2px', flexShrink: 0 }} aria-label="Food">
      <path d="M5 7C3.2 5.4 3 3.2 4.5 2C5.2 4.2 6.8 5.2 8.2 5.6L9.4 7H14.6L15.8 5.6C17.2 5.2 18.8 4.2 19.5 2C21 3.2 20.8 5.4 19 7L17.4 10.5L16.2 17.8C15.9 19.6 14.3 21 12.5 21H11.5C9.7 21 8.1 19.6 7.8 17.8L6.6 10.5L5 7Z" fill="#c97b42" stroke="#3c2210" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M8.5 14.5C8.5 13.4 9.8 12.8 12 12.8C14.2 12.8 15.5 13.4 15.5 14.5L15 17.6C14.8 18.7 13.7 19.5 12 19.5C10.3 19.5 9.2 18.7 9 17.6L8.5 14.5Z" fill="#f0d5be" />
      <circle cx="9.6" cy="10.2" r="1" fill="#2a1608" />
      <circle cx="14.4" cy="10.2" r="1" fill="#2a1608" />
      <circle cx="10.5" cy="16.2" r="0.8" fill="#5e3a24" />
      <circle cx="13.5" cy="16.2" r="0.8" fill="#5e3a24" />
    </svg>
  );
}

export function WoodIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ verticalAlign: '-2px', flexShrink: 0 }} aria-label="Wood">
      <rect x="10.3" y="16" width="3.4" height="6" rx="0.6" fill="#7c4a26" stroke="#331d0e" strokeWidth="1.2" />
      <path d="M12 2L17.2 9.4H14.4L19 15.2H15.6L19.8 19.2H4.2L8.4 15.2H5L9.6 9.4H6.8L12 2Z" fill="#3a7536" stroke="#183316" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M12 3.8L14.2 7.5H12V3.8ZM12 9.5L15.4 13.4H12V9.5Z" fill="#5ba14e" opacity="0.55" />
    </svg>
  );
}

export function StoneIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ verticalAlign: '-2px', flexShrink: 0 }} aria-label="Stone">
      <path d="M7.2 21L5.8 11.4L8.5 4.2L12 2.2L15.6 4.4L18.2 11.6L16.8 21H7.2Z" fill="#6f8091" stroke="#1f2933" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M12 2.2L15.6 4.4L18.2 11.6L16.8 21H12V2.2Z" fill="#4b5a69" opacity="0.55" />
      <path d="M12 7V17M9.2 10L12 7.6L14.8 10M9.8 13.6H14.2" stroke="#7dd3fc" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function FameIcon({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={{ verticalAlign: '-2px', flexShrink: 0 }} aria-label="Fame">
      <path d="M12 2.6L14.9 8.6L21.5 9.5L16.7 14.1L17.9 20.6L12 17.5L6.1 20.6L7.3 14.1L2.5 9.5L9.1 8.6L12 2.6Z" fill="#e5b84b" stroke="#4f3910" strokeWidth="1.3" strokeLinejoin="round" />
    </svg>
  );
}
