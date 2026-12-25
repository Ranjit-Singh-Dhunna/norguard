import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { assetUrl } from './assetUrl';

/**
 * Single shared offscreen Three.js WebGL context that loads our real `.glb` 3D models
 * and renders crisp transparent 256x256 isometric RGBA snapshots for the board,
 * Build menu, Hover Inspector, and clan-tinted Viking warrior squads!
 *
 * Uses only ONE WebGL context total (no browser context limits), zero flat .jpg boxes!
 */
const cache = new Map<string, string>();
const listeners = new Set<() => void>();
let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;
let queue: Promise<void> = Promise.resolve();

function ensureRenderer() {
  if (renderer && scene && camera) return { renderer, scene, camera };
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(256, 256);
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;

  scene = new THREE.Scene();
  const hemi = new THREE.HemisphereLight(0xfff5e0, 0x2a3b48, 1.5);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffe1b0, 2.2);
  key.position.set(3.5, 5.5, 4);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x7dd3fc, 1.15);
  rim.position.set(-4, 2.5, -3.5);
  scene.add(rim);

  camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  camera.position.set(2.35, 1.95, 2.55);
  camera.lookAt(0, 0.5, 0);

  return { renderer, scene, camera };
}

function renderGlbToDataUrl(modelId: string, tintHex?: string): Promise<string | null> {
  const key = tintHex ? `${modelId}:${tintHex}` : modelId;
  const hit = cache.get(key);
  if (hit) return Promise.resolve(hit);

  const job = queue.then(
    () =>
      new Promise<string | null>((resolve) => {
        const loader = new GLTFLoader();
        loader.load(
          assetUrl(`/models/${modelId}.glb?v=20261224-r30-islands-kaija`),
          (gltf) => {
            try {
              const ctx = ensureRenderer();
              const root = gltf.scene;

              if (tintHex) {
                const tint = new THREE.Color(tintHex);
                let meshIdx = 0;
                root.traverse((obj) => {
                  if ((obj as THREE.Mesh).isMesh) {
                    const m = obj as THREE.Mesh;
                    const mat = (m.material as THREE.MeshStandardMaterial).clone();
                    // Re-tint clan tunic/cloak/shield via material name OR legacy hexes while preserving skin/steel/gold!
                    const hex = mat.color.getHex();
                    if (mat.name === 'clan_tint' || hex === 0x9a3412 || hex === 0x7c2d12 || hex === 0x56693d || (modelId === 'viking_warrior' && meshIdx === 2)) {
                      mat.color.copy(tint);
                    }
                    m.material = mat;
                    meshIdx++;
                  }
                });
              }

              const box = new THREE.Box3().setFromObject(root);
              const size = box.getSize(new THREE.Vector3());
              const center = box.getCenter(new THREE.Vector3());
              const maxDim = Math.max(size.x, size.y, size.z, 0.01);
              const scale = 1.62 / maxDim;
              root.scale.setScalar(scale);
              root.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
              // Slight dynamic showcase angle
              root.rotation.y = modelId.startsWith('creature_') ? 0.35 : -0.35;

              ctx.scene.add(root);
              ctx.camera.lookAt(0, (size.y * scale) * 0.44, 0);
              ctx.renderer.render(ctx.scene, ctx.camera);
              const url = ctx.renderer.domElement.toDataURL('image/png');
              ctx.scene.remove(root);

              cache.set(key, url);
              listeners.forEach((fn) => fn());
              resolve(url);
            } catch {
              resolve(null);
            }
          },
          undefined,
          () => resolve(null),
        );
      }),
  );

  queue = job.then(() => undefined);
  return job;
}

const ALL_CORE_MODELS = [
  'food_silo',
  'woodcutters_hut',
  'training_camp',
  'defense_tower',
  'runestone',
  'longhouse',
  'fortress',
  'altar_of_kings',
  'forge',
  'menhir',
  'creature_wolf',
  'creature_brown_bear',
  'creature_draugr',
  'creature_fallen_valkyrie',
  'viking_warrior',
  'resource_food',
  'resource_wood',
  'resource_lore',
  'combat_die',
];

let primed = false;

export function primeAllModelSprites(clanColors: string[]) {
  if (primed) return;
  primed = true;
  for (const id of ALL_CORE_MODELS) {
    void renderGlbToDataUrl(id);
  }
  for (const color of clanColors) {
    void renderGlbToDataUrl('viking_warrior', color);
  }
}

export function getModelSprite(modelId: string, tintHex?: string): string | undefined {
  const key = tintHex ? `${modelId}:${tintHex}` : modelId;
  const cached = cache.get(key);
  if (!cached) {
    void renderGlbToDataUrl(modelId, tintHex);
  }
  return cached;
}

export function useModelSprites(clanColors: string[]): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    primeAllModelSprites(clanColors);
    const bump = () => setTick((t) => t + 1);
    listeners.add(bump);
    return () => {
      listeners.delete(bump);
    };
  }, [clanColors.join(',')]);
  return tick;
}
