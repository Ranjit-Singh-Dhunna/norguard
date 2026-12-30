import * as THREE from 'three';

/**
 * Ultra-crisp high-DPI lining numeric shield sprites for the 3D board.
 * `depthTest: true` so low-poly clouds naturally pass in front of and hide tile numbers!
 */

const spriteTextureCache = new Map<string, THREE.CanvasTexture>();
const spriteMaterialCache = new Map<string, THREE.SpriteMaterial>();

function getCachedSpriteMaterial(key: string, builder: () => HTMLCanvasElement): THREE.SpriteMaterial {
  const existing = spriteMaterialCache.get(key);
  if (existing) return existing;
  const tex = getCachedTexture(key, builder);
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    alphaTest: 0.2,
    depthTest: true,
    depthWrite: false,
  });
  spriteMaterialCache.set(key, mat);
  return mat;
}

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
 * Circular heraldic shield coin with bold white numeral for Viking warband counts.
 * Uses depthTest: true so drifting clouds naturally occlude numbers from high angles!
 */
export function makeCountShieldSprite(count: number, clanHex: string): THREE.Sprite {
  const key = `shield:${count}:${clanHex}`;
  const mat = getCachedSpriteMaterial(key, () => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = '#0e0b08';
    ctx.beginPath();
    ctx.arc(64, 62, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = clanHex;
    ctx.beginPath();
    ctx.arc(64, 62, 43, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 248, 224, 0.88)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(64, 62, 36, 0, Math.PI * 2);
    ctx.fillStyle = '#171310';
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.ellipse(64, 44, 24, 12, 0, 0, Math.PI * 2);
    ctx.fill();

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

  const sp = new THREE.Sprite(mat);
  sp.scale.set(0.24, 0.24, 1);
  sp.userData.noAO = true;
  sp.renderOrder = 20;
  return sp;
}

/**
 * Clean crimson circular strength medallion for Creatures — NUMBER ONLY (no creature name text!).
 * depthTest: true so drifting clouds naturally hide numbers behind them!
 */
export function makeCreatureBadgeSprite(_shortName: string, strength: number): THREE.Sprite {
  const key = `cr-num:${strength}`;
  const mat = getCachedSpriteMaterial(key, () => {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = '#1d0507';
    ctx.beginPath();
    ctx.arc(64, 62, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#9f1d28';
    ctx.strokeStyle = '#f4c66a';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(64, 62, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.ellipse(64, 44, 24, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    const text = String(strength);
    ctx.font = '900 58px Inter, system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#1b0406';
    ctx.strokeText(text, 64, 65);
    ctx.fillStyle = '#fffaf0';
    ctx.fillText(text, 64, 65);
    return c;
  });

  const sp = new THREE.Sprite(mat);
  sp.scale.set(0.25, 0.25, 1);
  sp.userData.noAO = true;
  sp.renderOrder = 20;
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
  const mat = getCachedSpriteMaterial(key, () => {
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

  const sp = new THREE.Sprite(mat);
  sp.scale.set(scaleX, scaleY, 1);
  sp.userData.noAO = true;
  sp.renderOrder = 20;
  return sp;
}
