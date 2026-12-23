/**
 * 4 Distinct Selectable Nordic Sceneries + Phase Atmosphere Presets.
 * Players can switch sceneries live from the button next to Year in the top-right!
 */
export type AmbientParticleKind = 'pollen' | 'leaves' | 'snow' | 'embers';
export type SceneryId = 'fjord' | 'sunset' | 'aurora' | 'dawn';

export interface SceneMood {
  id: string;
  label: string;
  skyTop: number;
  skyMid: number;
  skyHorizon: number;
  skyBottom: number;
  sunColor: number;
  sunGlowColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  fillColor: number;
  fillIntensity: number;
  rimColor: number;
  rimIntensity: number;
  fogColor: number;
  fogNear: number;
  fogFar: number;
  waterDeep: number;
  waterShallow: number;
  waterFoam: number;
  waterGlint: number;
  auroraOpacity: number;
  exposure: number;
  particleKind: AmbientParticleKind;
  particleColor: number;
}

export const SCENERY_ORDER: SceneryId[] = ['fjord', 'sunset', 'aurora', 'dawn'];

export const SCENE_MOODS: Record<string, SceneMood> = {
  // 1. Fjord — Crisp sunlit Nordic morning (Dorfromantik / Bad North)
  day: {
    id: 'fjord',
    label: 'Fjord',
    skyTop: 0x2c6fa8,
    skyMid: 0x6ba7cf,
    skyHorizon: 0xd7e8f2,
    skyBottom: 0x89c2d8,
    sunColor: 0xffecc4,
    sunGlowColor: 0xffd98a,
    sunIntensity: 1.72,
    sunPos: [14, 16, 11],
    hemiSky: 0xd4eaf7,
    hemiGround: 0x435e4c,
    hemiIntensity: 0.82,
    fillColor: 0x7cbde8,
    fillIntensity: 0.52,
    rimColor: 0xffdfa8,
    rimIntensity: 0.45,
    fogColor: 0xb9d6e5,
    fogNear: 46,
    fogFar: 148,
    waterDeep: 0x1b5c7a,
    waterShallow: 0x48b0be,
    waterFoam: 0xb7d5e0,
    waterGlint: 0xffecc0,
    auroraOpacity: 0.0,
    exposure: 0.96,
    particleKind: 'pollen',
    particleColor: 0xfff3c4,
  },
  // 2. Sunset — Warm amber golden hour with copper fjord reflections & falling leaves
  harvest: {
    id: 'sunset',
    label: 'Sunset',
    skyTop: 0x2b4e7c,
    skyMid: 0x9b7a8c,
    skyHorizon: 0xf0b575,
    skyBottom: 0xba825e,
    sunColor: 0xffc074,
    sunGlowColor: 0xff9e4a,
    sunIntensity: 1.88,
    sunPos: [20, 9.5, 11],
    hemiSky: 0xf7d2ab,
    hemiGround: 0x453e2c,
    hemiIntensity: 0.74,
    fillColor: 0x6b8cb8,
    fillIntensity: 0.5,
    rimColor: 0xffb162,
    rimIntensity: 0.62,
    fogColor: 0xc9a07b,
    fogNear: 42,
    fogFar: 140,
    waterDeep: 0x1b4560,
    waterShallow: 0x488e92,
    waterFoam: 0xd6bfa4,
    waterGlint: 0xffcb82,
    auroraOpacity: 0.0,
    exposure: 0.95,
    particleKind: 'leaves',
    particleColor: 0xf59e42,
  },
  // 3. Aurora — Cool Nordic twilight with shimmering emerald Northern Lights & gentle snow
  winter: {
    id: 'aurora',
    label: 'Aurora',
    skyTop: 0x122742,
    skyMid: 0x264c6e,
    skyHorizon: 0x86aec4,
    skyBottom: 0x406a82,
    sunColor: 0xc2e0fa,
    sunGlowColor: 0x82c4ff,
    sunIntensity: 1.32,
    sunPos: [-12, 14, 14],
    hemiSky: 0x9ec9ed,
    hemiGround: 0x263a4d,
    hemiIntensity: 0.85,
    fillColor: 0x6ba8dc,
    fillIntensity: 0.62,
    rimColor: 0x76e0d2,
    rimIntensity: 0.6,
    fogColor: 0x6c92ab,
    fogNear: 40,
    fogFar: 138,
    waterDeep: 0x123850,
    waterShallow: 0x388098,
    waterFoam: 0x9ec4d4,
    waterGlint: 0xcfe8fa,
    auroraOpacity: 0.58,
    exposure: 0.98,
    particleKind: 'snow',
    particleColor: 0xf0f9ff,
  },
  // 4. Dawn — Serene pastel lavender & peach sunrise across glassy silver-teal water
  dawn: {
    id: 'dawn',
    label: 'Dawn',
    skyTop: 0x4a5d8e,
    skyMid: 0x9d93b3,
    skyHorizon: 0xf0d2cb,
    skyBottom: 0x9fb8c7,
    sunColor: 0xffe4d2,
    sunGlowColor: 0xf5b8b8,
    sunIntensity: 1.64,
    sunPos: [-18, 10.5, -14],
    hemiSky: 0xeee2ea,
    hemiGround: 0x44585c,
    hemiIntensity: 0.8,
    fillColor: 0xa6b8dc,
    fillIntensity: 0.56,
    rimColor: 0xf8c6c2,
    rimIntensity: 0.55,
    fogColor: 0xcac6cf,
    fogNear: 44,
    fogFar: 146,
    waterDeep: 0x2b536b,
    waterShallow: 0x5ea5ad,
    waterFoam: 0xc9bcc0,
    waterGlint: 0xffe6db,
    auroraOpacity: 0.08,
    exposure: 0.97,
    particleKind: 'pollen',
    particleColor: 0xffe8e0,
  },
  // Dramatic Norse dusk for Creature Phase when using dynamic mood
  creatures: {
    id: 'creatures',
    label: 'Dusk',
    skyTop: 0x1a1e38,
    skyMid: 0x523650,
    skyHorizon: 0xc96b59,
    skyBottom: 0x6b3a3a,
    sunColor: 0xff9d73,
    sunGlowColor: 0xf05a42,
    sunIntensity: 1.38,
    sunPos: [-14, 8, -10],
    hemiSky: 0xb88996,
    hemiGround: 0x282128,
    hemiIntensity: 0.72,
    fillColor: 0x6f7fb0,
    fillIntensity: 0.54,
    rimColor: 0xff7a59,
    rimIntensity: 0.64,
    fogColor: 0x63414c,
    fogNear: 40,
    fogFar: 138,
    waterDeep: 0x162b40,
    waterShallow: 0x3a5868,
    waterFoam: 0xbda19b,
    waterGlint: 0xffad82,
    auroraOpacity: 0.28,
    exposure: 0.95,
    particleKind: 'embers',
    particleColor: 0xff8a4c,
  },
};

export function getMoodByScenery(scenery: SceneryId): SceneMood {
  if (scenery === 'sunset') return SCENE_MOODS['harvest']!;
  if (scenery === 'aurora') return SCENE_MOODS['winter']!;
  if (scenery === 'dawn') return SCENE_MOODS['dawn']!;
  return SCENE_MOODS['day']!;
}

export function getMoodForPhase(
  phase: string,
  year: number,
  hasBattle: boolean,
  _scenery: SceneryId = 'fjord',
): SceneMood {
  if (hasBattle || phase === 'harvest' || phase === 'end_of_year' || phase === 'game_over') {
    return SCENE_MOODS['harvest']!;
  }
  if (phase === 'winter' || (year >= 10 && phase === 'actions')) return SCENE_MOODS['winter']!;
  if (phase === 'creatures') return SCENE_MOODS['creatures']!;
  return SCENE_MOODS['day']!;
}
