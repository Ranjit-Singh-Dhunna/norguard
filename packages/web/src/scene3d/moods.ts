/**
 * Dynamic Nordic time-of-day & seasonal lighting moods that transition smoothly
 * across game phases (Actions -> Harvest -> Winter -> Creatures).
 */
export type AmbientParticleKind = 'pollen' | 'leaves' | 'snow' | 'embers';

export interface SceneMood {
  id: string;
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

export const SCENE_MOODS: Record<string, SceneMood> = {
  // Crisp bright morning-afternoon Nordic fjord (rich, grounded, never blown out!)
  day: {
    id: 'day',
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
    fogNear: 28,
    fogFar: 92,
    waterDeep: 0x1b5c7a,
    waterShallow: 0x48b0be,
    waterFoam: 0xf0f9ff,
    waterGlint: 0xfff3cc,
    auroraOpacity: 0.0,
    exposure: 0.96,
    particleKind: 'pollen',
    particleColor: 0xfff3c4,
  },
  // Lush golden-hour amber sunset during Harvest!
  harvest: {
    id: 'harvest',
    skyTop: 0x2b4e7c,
    skyMid: 0x9b7a8c,
    skyHorizon: 0xf0b575,
    skyBottom: 0xba825e,
    sunColor: 0xffc074,
    sunGlowColor: 0xff9e4a,
    sunIntensity: 1.88,
    sunPos: [18, 9.5, 10],
    hemiSky: 0xf7d2ab,
    hemiGround: 0x453e2c,
    hemiIntensity: 0.74,
    fillColor: 0x6b8cb8,
    fillIntensity: 0.5,
    rimColor: 0xffb162,
    rimIntensity: 0.62,
    fogColor: 0xd0a078,
    fogNear: 24,
    fogFar: 86,
    waterDeep: 0x1b4560,
    waterShallow: 0x488e92,
    waterFoam: 0xfae7cf,
    waterGlint: 0xffcb82,
    auroraOpacity: 0.0,
    exposure: 0.95,
    particleKind: 'leaves',
    particleColor: 0xf59e42,
  },
  // Cool misty Nordic twilight with gentle aurora & drifting snow during Winter!
  winter: {
    id: 'winter',
    skyTop: 0x142c4c,
    skyMid: 0x2f587c,
    skyHorizon: 0x94b9cf,
    skyBottom: 0x4e7994,
    sunColor: 0xc2e0fa,
    sunGlowColor: 0x92cbff,
    sunIntensity: 1.25,
    sunPos: [-10, 14, 12],
    hemiSky: 0x9ec9ed,
    hemiGround: 0x263a4d,
    hemiIntensity: 0.85,
    fillColor: 0x6ba8dc,
    fillIntensity: 0.62,
    rimColor: 0x8cdaf5,
    rimIntensity: 0.55,
    fogColor: 0x769db5,
    fogNear: 22,
    fogFar: 80,
    waterDeep: 0x123850,
    waterShallow: 0x388098,
    waterFoam: 0xdef2fc,
    waterGlint: 0xcfe8fa,
    auroraOpacity: 0.44,
    exposure: 0.96,
    particleKind: 'snow',
    particleColor: 0xf0f9ff,
  },
  // Dramatic Norse dusk with glowing crimson horizon during Creature Phase!
  creatures: {
    id: 'creatures',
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
    fogNear: 22,
    fogFar: 78,
    waterDeep: 0x162b40,
    waterShallow: 0x3a5868,
    waterFoam: 0xf0cec6,
    waterGlint: 0xffad82,
    auroraOpacity: 0.28,
    exposure: 0.95,
    particleKind: 'embers',
    particleColor: 0xff8a4c,
  },
};

export function getMoodForPhase(phase: string, year: number, hasBattle: boolean): SceneMood {
  if (hasBattle) return SCENE_MOODS['harvest']!;
  if (phase === 'harvest') return SCENE_MOODS['harvest']!;
  if (phase === 'winter') return SCENE_MOODS['winter']!;
  if (phase === 'creatures') return SCENE_MOODS['creatures']!;
  if (phase === 'end_of_year' || phase === 'game_over') return SCENE_MOODS['harvest']!;
  // Late-game atmosphere subtly shifts toward cool crisp Year 7 winter dusk
  if (year >= 7 && phase === 'actions') return SCENE_MOODS['winter']!;
  return SCENE_MOODS['day']!;
}
