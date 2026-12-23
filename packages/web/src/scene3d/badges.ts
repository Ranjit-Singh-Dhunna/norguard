import * as THREE from 'three';

/**
 * Ultra-crisp high-DPI lining numeric shield & pill sprites for the 3D board.
 * Uses bold tabular sans-serif lining numerals (900 weight) with thick dark outlines
 * so friends can read every army count, creature STR, and resource amount effortlessly
 * from any camera distance or zoom level!
 */

const spriteTextureCache = new Map<string, THREE.CanvasTexture>();

function getCachedTexture(key: string, builder: () => HTMLCanvasElement): THREE.CanvasTexture {
  const existing = spriteTextureCache.get(key);
  if (existing) return existing;
  const canvas = builder();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  spriteTextureCache.set(key, tex);
  return tex;
}

/**
 * Circular heraldic shield coin with HUGE bold white numeral for Viking warband counts.
 */
export function makeCountShieldSprite(count: number, clanHex: string): THREE.Sprite {
  const key = `shield:${count}:${clanHex}`;
  const tex = getCachedTexture(key, () => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;

    // Soft drop shadow halo for separation against green/snow/bright tiles
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 5;

    // Outer dark ink rim
    ctx.fillStyle = '#0e0b08';
    ctx.beginPath();
    ctx.arc(64, 62, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Clan-colored enameled outer ring
    ctx.fillStyle = clanHex;
    ctx.beginPath();
    ctx.arc(64, 62, 43, 0, Math.PI * 2);
    ctx.fill();

    // Crisp bright ivory inner rim
    ctx.strokeStyle = 'rgba(255, 248, 224, 0.88)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(64, 62, 36, 0, Math.PI * 2);
    ctx.fillStyle = '#171310';
    ctx.fill();
    ctx.stroke();

    // Subtle specular top gloss arc
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.ellipse(64, 44, 24, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // HUGE crisp bold lining numeral
    const label = String(count);
    ctx.font = `900 ${label.length >= 2 ? 50 : 60}px Inter, system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#000000';
    ctx.strokeText(label, 64, 65);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, 64, 65);
    return c;
  });

  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.renderOrder = 25;
  sp.scale.set(0.36, 0.36, 1);
  return sp;
}

/**
 * High-contrast color-coded circular resource count coin (Food / Wood / Stone).
 */
export function makeResourceBadgeSprite(
  kind: 'food' | 'wood' | 'lore',
  count: number,
): THREE.Sprite {
  const palette: Record<'food' | 'wood' | 'lore', { ring: string; bg: string; fg: string }> = {
    food: { ring: '#f59e0b', bg: '#431f0d', fg: '#fff4d6' },
    wood: { ring: '#4ade80', bg: '#15341b', fg: '#ecfdf5' },
    lore: { ring: '#60a5fa', bg: '#102944', fg: '#eff6ff' },
  };
  const pal = palette[kind];
  const key = `res:${kind}:${count}`;
  const tex = getCachedTexture(key, () => {
    const c = document.createElement('canvas');
    c.width = 112;
    c.height = 112;
    const ctx = c.getContext('2d')!;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.68)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = '#0e0b08';
    ctx.beginPath();
    ctx.arc(56, 54, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = pal.bg;
    ctx.strokeStyle = pal.ring;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(56, 54, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const text = String(count);
    ctx.font = '900 50px Inter, system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#000000';
    ctx.strokeText(text, 56, 57);
    ctx.fillStyle = pal.fg;
    ctx.fillText(text, 56, 57);
    return c;
  });

  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.renderOrder = 22;
  sp.scale.set(0.28, 0.28, 1);
  return sp;
}

/**
 * Menacing crimson heraldic badge showing creature short name + HUGE bold STR number!
 */
export function makeCreatureBadgeSprite(shortName: string, strength: number): THREE.Sprite {
  const key = `cr:${shortName}:${strength}`;
  const tex = getCachedTexture(key, () => {
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 96;
    const ctx = c.getContext('2d')!;

    // Outer pill body
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = '#2d0808';
    ctx.strokeStyle = '#f87171';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(10, 14, 298, 68, 34);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Creature name on the left
    ctx.font = '800 30px Inter, system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fee2e2';
    ctx.fillText(shortName.toUpperCase(), 32, 49);

    // Bold crimson circular STR shield on the right!
    ctx.fillStyle = '#991b1b';
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(266, 48, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.font = '900 42px Inter, system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#1f0404';
    ctx.strokeText(String(strength), 266, 50);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(strength), 266, 50);
    return c;
  });

  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.renderOrder = 26;
  sp.scale.set(0.96, 0.29, 1);
  return sp;
}

/**
 * Upgraded crisp high-DPI floating pill badge (rotation labels, territory closed banners, etc.)
 */
export function makeCrispPillSprite(
  text: string,
  bg: string,
  fg: string,
  border: string,
  scaleX = 0.92,
  scaleY = 0.24,
): THREE.Sprite {
  const key = `pill:${text}:${bg}:${fg}:${border}`;
  const tex = getCachedTexture(key, () => {
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 84;
    const ctx = c.getContext('2d')!;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.6)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = bg;
    ctx.strokeStyle = border;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(10, 10, 300, 64, 32);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.font = '800 34px Inter, system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.strokeText(text, 160, 44);
    ctx.fillStyle = fg;
    ctx.fillText(text, 160, 44);
    return c;
  });

  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  const sp = new THREE.Sprite(mat);
  sp.renderOrder = 24;
  sp.scale.set(scaleX, scaleY, 1);
  return sp;
}
