import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildAlphaGrassTuft, buildFractalBirch, buildFractalPine } from './scene3d/fractalTrees';
import { enhanceGlbPrototype } from './scene3d/modelEnhancer';
import { buildArtisanCampfire } from './scene3d/proceduralProps';

type AssetCategory = 'Buildings' | 'Units & Creatures' | 'Resources' | 'Walls & Dice' | 'Nature & Props';

interface AssetSpec {
  id: string;
  label: string;
  category: AssetCategory;
  kind: 'glb' | 'procedural';
  note?: string;
}

const ASSETS: AssetSpec[] = [
  // Buildings (10)
  { id: 'longhouse', label: 'Longhouse', category: 'Buildings', kind: 'glb', note: 'Small · +1 hand size' },
  { id: 'food_silo', label: 'Food Silo', category: 'Buildings', kind: 'glb', note: 'Small · +1 Food Harvest' },
  { id: 'woodcutters_hut', label: "Woodcutter's Hut", category: 'Buildings', kind: 'glb', note: 'Small · +1 Wood Harvest' },
  { id: 'training_camp', label: 'Training Camp', category: 'Buildings', kind: 'glb', note: 'Small · Recruit bonus' },
  { id: 'defense_tower', label: 'Defense Tower', category: 'Buildings', kind: 'glb', note: 'Small · +1 Defense' },
  { id: 'runestone', label: 'Runestone', category: 'Buildings', kind: 'glb', note: 'Small Stone · Carved Futhark slab' },
  { id: 'fortress', label: 'Fortress', category: 'Buildings', kind: 'glb', note: 'Large · 4-turret stone citadel' },
  { id: 'forge', label: 'Forge', category: 'Buildings', kind: 'glb', note: 'Large · Furnace & horned anvil' },
  { id: 'menhir', label: 'Menhir', category: 'Buildings', kind: 'glb', note: 'Large · Obelisk circle & astrolabe' },
  { id: 'altar_of_kings', label: 'Altar of Kings', category: 'Buildings', kind: 'glb', note: 'Large · Gilded baldachin shrine' },

  // Units & Creatures (6)
  { id: 'viking_warrior', label: 'Viking Warrior', category: 'Units & Creatures', kind: 'glb', note: 'Clan-tinted unit' },
  { id: 'creature_kaija', label: 'Kaija (Bear Warchief)', category: 'Units & Creatures', kind: 'glb', note: 'Bear Clan armored grizzly Warchief (2 STR, +1 defending)' },
  { id: 'creature_wolf', label: 'Wolf', category: 'Units & Creatures', kind: 'glb', note: 'Blocks Harvest' },
  { id: 'creature_brown_bear', label: 'Brown Bear', category: 'Units & Creatures', kind: 'glb', note: 'High STR beast' },
  { id: 'creature_draugr', label: 'Draugr', category: 'Units & Creatures', kind: 'glb', note: 'Undead guardian' },
  { id: 'creature_fallen_valkyrie', label: 'Fallen Valkyrie', category: 'Units & Creatures', kind: 'glb', note: 'STR 7 Boss' },

  // Resources (3)
  { id: 'resource_food', label: 'Resource: Food (Cattle)', category: 'Resources', kind: 'glb' },
  { id: 'resource_wood', label: 'Resource: Wood (Pines)', category: 'Resources', kind: 'glb' },
  { id: 'resource_lore', label: 'Resource: Stone (Rune)', category: 'Resources', kind: 'glb' },

  // Walls & Dice (3)
  { id: 'border_wall_rough', label: 'Fjord Rock Ridge · 1pt', category: 'Walls & Dice', kind: 'glb', note: 'Natural layered coastal granite boulder ridge with scree wedges and moss.' },
  { id: 'border_wall_normal', label: 'Stone Bastion Wall · 2pt', category: 'Walls & Dice', kind: 'glb', note: 'Dressed granite & limestone masonry wall with iron-strapped walnut rail and pyramid-capped bastions.' },
  { id: 'combat_die', label: 'Combat Die', category: 'Walls & Dice', kind: 'glb', note: 'Battle dice roll' },

  // Procedural Nature & Props seen in-game (6)
  { id: 'proc_fractal_pine', label: 'Fractal Spruce Pine', category: 'Nature & Props', kind: 'procedural', note: 'Sculpted 5-tier boughs' },
  { id: 'proc_fractal_pine_snow', label: 'Fractal Snow Pine', category: 'Nature & Props', kind: 'procedural', note: 'Sculpted snow-capped whorls' },
  { id: 'proc_fractal_birch', label: 'Fractal Birch Tree', category: 'Nature & Props', kind: 'procedural', note: 'Curved trunk & puffy crown' },
  { id: 'proc_grass_tuft', label: 'Coastal Grass Tuft', category: 'Nature & Props', kind: 'procedural', note: '3D curved blades & daisies' },
  { id: 'longship', label: 'Viking Longship (Blender)', category: 'Nature & Props', kind: 'glb', note: 'Blender lofted hull, dragon prow & sail' },
  { id: 'cave', label: 'Nordic Cave (Blender)', category: 'Nature & Props', kind: 'glb', note: 'Replaces old cave & stone arch' },
  { id: 'proc_campfire', label: 'Campfire', category: 'Nature & Props', kind: 'procedural', note: 'Tripod, cauldron & 3-tongue flame' },
];

const loader = new GLTFLoader();
const rawCache = new Map<string, Promise<THREE.Group>>();

const MODEL_REV = '20261224-r30-islands-kaija';
function loadGlbRaw(id: string): Promise<THREE.Group> {
  let p = rawCache.get(id);
  if (!p) {
    p = new Promise((resolve, reject) => {
      loader.load(
        `/models/${id}.glb?v=${MODEL_REV}`,
        (gltf) => {
          const keepOriginal = id === 'menhir' || id === 'altar_of_kings';
          if (!keepOriginal) enhanceGlbPrototype(id, gltf.scene);
          resolve(gltf.scene);
        },
        undefined,
        reject,
      );
    });
    rawCache.set(id, p);
  }
  return p;
}

function buildProceduralAsset(id: string): THREE.Group {
  if (id === 'proc_fractal_pine') return buildFractalPine(11, 0.95, false);
  if (id === 'proc_fractal_pine_snow') return buildFractalPine(27, 0.95, true);
  if (id === 'proc_fractal_birch') return buildFractalBirch(19, 1.15);
  if (id === 'proc_grass_tuft') return buildAlphaGrassTuft(2.6);
  return buildArtisanCampfire();
}

async function buildObjectForAsset(spec: AssetSpec): Promise<THREE.Group> {
  if (spec.kind === 'procedural') return buildProceduralAsset(spec.id);
  const proto = await loadGlbRaw(spec.id);
  return proto.clone(true);
}

function getMeshStats(obj: THREE.Object3D): { meshes: number; tris: number } {
  let meshes = 0;
  let tris = 0;
  obj.traverse((ch) => {
    const m = ch as THREE.Mesh;
    if (m.isMesh && m.geometry) {
      meshes++;
      const idx = m.geometry.index;
      if (idx) tris += idx.count / 3;
      else if (m.geometry.attributes.position) tris += m.geometry.attributes.position.count / 3;
    }
  });
  return { meshes, tris: Math.round(tris) };
}

function fitToUnitStage(obj: THREE.Object3D, targetSize = 1.6) {
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z, 0.01);
  const sc = targetSize / maxDim;
  obj.scale.setScalar(sc);
  obj.position.set(-center.x * sc, -box.min.y * sc, -center.z * sc);
}

interface SnapshotResult {
  dataUrl: string;
  stats: { meshes: number; tris: number };
}

const snapshotCache = new Map<string, SnapshotResult>();
let snapshotQueue: Promise<void> = Promise.resolve();
let sharedSnapRenderer: THREE.WebGLRenderer | null = null;
let sharedSnapScene: THREE.Scene | null = null;
let sharedSnapCamera: THREE.PerspectiveCamera | null = null;
let sharedSnapPivot: THREE.Group | null = null;

function getSharedSnapRig() {
  if (!sharedSnapRenderer) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(480, 400);
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x223240);
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.28;

    const hemi = new THREE.HemisphereLight(0xdff0fa, 0x3b4d3e, 0.92);
    const sun = new THREE.DirectionalLight(0xffefd0, 1.85);
    sun.position.set(3.5, 5.5, 4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const rim = new THREE.DirectionalLight(0x9bd2f5, 0.55);
    rim.position.set(-3, 2.5, -3);
    scene.add(hemi, sun, rim);

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.08, 1.15, 0.14, 28),
      new THREE.MeshStandardMaterial({ color: 0x334857, roughness: 0.88 }),
    );
    pedestal.position.y = -0.07;
    pedestal.receiveShadow = true;
    scene.add(pedestal);

    const pivot = new THREE.Group();
    scene.add(pivot);

    const camera = new THREE.PerspectiveCamera(34, 480 / 400, 0.05, 50);
    camera.position.set(2.45, 2.05, 2.75);
    camera.lookAt(0, 0.65, 0);

    sharedSnapRenderer = renderer;
    sharedSnapScene = scene;
    sharedSnapCamera = camera;
    sharedSnapPivot = pivot;
  }
  return {
    renderer: sharedSnapRenderer!,
    scene: sharedSnapScene!,
    camera: sharedSnapCamera!,
    pivot: sharedSnapPivot!,
  };
}

function renderAssetSnapshot(spec: AssetSpec): Promise<SnapshotResult> {
  const cached = snapshotCache.get(spec.id);
  if (cached) return Promise.resolve(cached);

  return new Promise<SnapshotResult>((resolve, reject) => {
    snapshotQueue = snapshotQueue.then(async () => {
      try {
        const already = snapshotCache.get(spec.id);
        if (already) {
          resolve(already);
          return;
        }
        const obj = await buildObjectForAsset(spec);
        const stats = getMeshStats(obj);
        fitToUnitStage(obj, 1.5);
        obj.traverse((ch) => {
          if ((ch as THREE.Mesh).isMesh) {
            ch.castShadow = true;
            ch.receiveShadow = true;
          }
        });
        const { renderer, scene, camera, pivot } = getSharedSnapRig();
        while (pivot.children.length > 0) pivot.remove(pivot.children[0]!);
        pivot.rotation.y = spec.id === 'longship' ? 0.65 : 0.45;
        pivot.add(obj);
        renderer.render(scene, camera);
        const res: SnapshotResult = { dataUrl: renderer.domElement.toDataURL('image/png'), stats };
        snapshotCache.set(spec.id, res);
        resolve(res);
      } catch (err) {
        reject(err);
      }
    });
  });
}

function AssetCardViewport({
  spec,
  onStats,
}: {
  spec: AssetSpec;
  onStats?: (stats: { meshes: number; tris: number }) => void;
}) {
  const [dataUrl, setDataUrl] = useState<string | null>(() => snapshotCache.get(spec.id)?.dataUrl ?? null);

  useEffect(() => {
    let alive = true;
    renderAssetSnapshot(spec)
      .then((res) => {
        if (!alive) return;
        setDataUrl(res.dataUrl);
        onStats?.(res.stats);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [spec.id]);

  if (!dataUrl) {
    return (
      <div
        style={{
          width: '100%',
          height: 200,
          background: '#223240',
          display: 'grid',
          placeItems: 'center',
          color: '#7c96a8',
          fontSize: 12,
        }}
      >
        Rendering…
      </div>
    );
  }
  return <img src={dataUrl} alt={spec.label} style={{ width: '100%', height: 200, objectFit: 'cover', display: 'block' }} />;
}

function AssetInspectorModal({
  spec,
  flagged,
  onToggleFlag,
  onClose,
}: {
  spec: AssetSpec;
  flagged: boolean;
  onToggleFlag: () => void;
  onClose: () => void;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [wireframe, setWireframe] = useState(false);
  const [autoSpin, setAutoSpin] = useState(true);
  const [stats, setStats] = useState<{ meshes: number; tris: number } | null>(null);
  const modelRef = useRef<THREE.Group | null>(null);
  const autoSpinRef = useRef(autoSpin);
  autoSpinRef.current = autoSpin;

  useEffect(() => {
    const m = modelRef.current;
    if (!m) return;
    m.traverse((ch) => {
      const mesh = ch as THREE.Mesh;
      if (mesh.isMesh && mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((mat) => {
          if ('wireframe' in mat) (mat as THREE.MeshStandardMaterial).wireframe = wireframe;
        });
      }
    });
  }, [wireframe]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;

    const w = host.clientWidth || 720;
    const h = host.clientHeight || 480;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a2833);

    const camera = new THREE.PerspectiveCamera(34, w / h, 0.05, 80);
    camera.position.set(3.2, 2.5, 3.6);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.target.set(0, 0.8, 0);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.28;

    const hemi = new THREE.HemisphereLight(0xdff0fa, 0x3b4d3e, 0.9);
    const sun = new THREE.DirectionalLight(0xffefd0, 1.9);
    sun.position.set(5, 7, 5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const rim = new THREE.DirectionalLight(0x9bd2f5, 0.6);
    rim.position.set(-4, 3, -4);
    scene.add(hemi, sun, rim);

    const grid = new THREE.GridHelper(6, 12, 0x456072, 0x2c3f4d);
    scene.add(grid);

    const pivot = new THREE.Group();
    scene.add(pivot);

    buildObjectForAsset(spec).then((obj) => {
      if (disposed) return;
      setStats(getMeshStats(obj));
      fitToUnitStage(obj, 2.0);
      obj.traverse((ch) => {
        if ((ch as THREE.Mesh).isMesh) {
          ch.castShadow = true;
          ch.receiveShadow = true;
        }
      });
      modelRef.current = obj;
      pivot.add(obj);
    });

    const onResize = () => {
      if (!host) return;
      const nw = Math.max(host.clientWidth, 1);
      const nh = Math.max(host.clientHeight, 1);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(host);

    let raf = 0;
    const clock = new THREE.Clock();
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(clock.getDelta(), 0.05);
      if (autoSpinRef.current) pivot.rotation.y += dt * 0.45;
      controls.update();
      renderer.render(scene, camera);
    };
    loop();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, [spec.id]);

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        background: 'rgba(10,16,22,0.78)',
        display: 'grid',
        placeItems: 'center',
        padding: 20,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(900px, 96vw)',
          background: '#1e2c38',
          border: '1.5px solid #41586b',
          borderRadius: 16,
          overflow: 'hidden',
          boxShadow: '0 24px 64px rgba(0,0,0,0.5)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            borderBottom: '1px solid #304554',
          }}
        >
          <div>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 18, fontWeight: 700 }}>{spec.label}</div>
            <div style={{ fontSize: 12, color: '#9ab0bf' }}>
              {spec.kind === 'glb' ? `/models/${spec.id}.glb` : 'Procedural Three.js asset'} · {spec.category}
              {stats ? ` · ${stats.meshes} meshes · ${stats.tris.toLocaleString()} tris` : ''}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button onClick={() => setAutoSpin((v) => !v)} style={btnStyle(autoSpin)}>
              {autoSpin ? 'Pause Spin' : 'Spin'}
            </button>
            <button onClick={() => setWireframe((v) => !v)} style={btnStyle(wireframe)}>
              Wireframe
            </button>
            <button onClick={onToggleFlag} style={btnStyle(flagged, '#b43c2f')}>
              {flagged ? '✓ Marked Rework' : 'Mark Rework'}
            </button>
            <button onClick={onClose} style={btnStyle(false)}>
              Close
            </button>
          </div>
        </div>
        <div ref={hostRef} style={{ width: '100%', height: 'min(62vh, 520px)' }} />
      </div>
    </div>
  );
}

function btnStyle(active: boolean, activeBg = '#2b6f82'): React.CSSProperties {
  return {
    padding: '6px 12px',
    borderRadius: 8,
    border: '1px solid rgba(255,255,255,0.2)',
    background: active ? activeBg : '#283948',
    color: '#f1ece1',
    fontSize: 12,
    fontWeight: 700,
    cursor: 'pointer',
  };
}

function AssetGalleryApp() {
  const categories: Array<'All' | AssetCategory> = ['All', 'Buildings', 'Units & Creatures', 'Resources', 'Walls & Dice', 'Nature & Props'];
  const [cat, setCat] = useState<'All' | AssetCategory>('All');
  const [selected, setSelected] = useState<AssetSpec | null>(null);
  const [reworkIds, setReworkIds] = useState<Set<string>>(() => new Set());
  const [copied, setCopied] = useState(false);

  const visible = useMemo(
    () => (cat === 'All' ? ASSETS : ASSETS.filter((a) => a.category === cat)),
    [cat],
  );

  const toggleFlag = (id: string) => {
    setReworkIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const copyReworkList = async () => {
    const names = ASSETS.filter((a) => reworkIds.has(a.id)).map((a) => `- ${a.label} (${a.id})`);
    const text = names.length > 0 ? `Rework these 3D assets:\n${names.join('\n')}` : 'No assets marked for rework.';
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div style={{ minHeight: '100vh', padding: '20px 24px 48px', maxWidth: 1400, margin: '0 auto' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 18 }}>
        <div>
          <h1 style={{ margin: 0, fontFamily: "'Space Grotesk', sans-serif", fontSize: 26 }}>
            Norguard 3D Asset Gallery ({ASSETS.length} assets)
          </h1>
          <div style={{ fontSize: 13, color: '#9ab0bf', marginTop: 2 }}>
            Click any asset to orbit, zoom & toggle wireframe. Mark the ones you want reworked.
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button onClick={copyReworkList} style={btnStyle(reworkIds.size > 0, '#c27a14')}>
            {copied ? '✓ Copied!' : `Copy Rework List (${reworkIds.size})`}
          </button>
        </div>
      </header>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
        {categories.map((c) => (
          <button key={c} onClick={() => setCat(c)} style={btnStyle(cat === c)}>
            {c}
          </button>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(235px, 1fr))', gap: 14 }}>
        {visible.map((spec) => {
          const flagged = reworkIds.has(spec.id);
          return (
            <div
              key={spec.id}
              style={{
                background: '#1e2c38',
                border: flagged ? '2px solid #d95a49' : '1px solid #304554',
                borderRadius: 14,
                overflow: 'hidden',
                cursor: 'pointer',
              }}
              onClick={() => setSelected(spec)}
            >
              <AssetCardViewport spec={spec} />
              <div style={{ padding: '10px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 13.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {spec.label}
                  </div>
                  <div style={{ fontSize: 11, color: '#9ab0bf' }}>
                    {spec.note ?? spec.id}
                  </div>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleFlag(spec.id);
                  }}
                  style={btnStyle(flagged, '#b43c2f')}
                  title="Flag for rework"
                >
                  {flagged ? 'Rework ✓' : 'Rework'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {selected && (
        <AssetInspectorModal
          spec={selected}
          flagged={reworkIds.has(selected.id)}
          onToggleFlag={() => toggleFlag(selected.id)}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<AssetGalleryApp />);
