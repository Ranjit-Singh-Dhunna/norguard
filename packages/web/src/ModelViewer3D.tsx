import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { assetUrl } from './assetUrl';

interface ModelEntry {
  id: string;
  glb: string;
  gltf: string;
  glbBytes: number;
}

export default function ModelViewer3D({ onClose }: { onClose: () => void }) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [models, setModels] = useState<ModelEntry[]>([]);
  const [selectedId, setSelectedId] = useState<string>('viking_warrior');
  const [autoRotate, setAutoRotate] = useState(true);
  const [status, setStatus] = useState<string>('Loading model…');

  useEffect(() => {
    fetch(assetUrl('/models/manifest.json'))
      .then((r) => r.json())
      .then((data: ModelEntry[]) => setModels(data))
      .catch(() => setStatus('Failed to load manifest.json'));
  }, []);

  useEffect(() => {
    const host = mountRef.current;
    if (!host) return;

    const width = host.clientWidth || 420;
    const height = host.clientHeight || 340;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x13191d);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    camera.position.set(2.1, 1.85, 2.45);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 0.6, 0);
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 2.4;
    controls.minDistance = 1.1;
    controls.maxDistance = 6.5;

    const hemi = new THREE.HemisphereLight(0xfff4df, 0x263442, 1.35);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffdca8, 2.1);
    key.position.set(3.5, 5.2, 4.2);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x60a5fa, 1.1);
    rim.position.set(-4, 2.2, -3.5);
    scene.add(rim);

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(1.5, 32),
      new THREE.MeshStandardMaterial({ color: 0x1d262b, roughness: 0.92, metalness: 0.05 }),
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    const grid = new THREE.GridHelper(3.2, 8, 0x33414c, 0x202a31);
    grid.position.y = 0.002;
    scene.add(grid);

    let disposed = false;
    let rafId = 0;

    setStatus(`Loading ${selectedId}.glb…`);
    const loader = new GLTFLoader();
    loader.load(
      assetUrl(`/models/${selectedId}.glb`),
      (gltf) => {
        if (disposed) return;
        const activeModel = gltf.scene;
        const box = new THREE.Box3().setFromObject(activeModel);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z, 0.01);
        const scale = 1.48 / maxDim;
        activeModel.scale.setScalar(scale);
        activeModel.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
        scene.add(activeModel);
        controls.target.set(0, (size.y * scale) * 0.45, 0);
        setStatus(`Loaded ${selectedId}.glb · Drag to orbit, scroll to zoom`);
      },
      undefined,
      () => {
        if (!disposed) setStatus(`Failed to load ${selectedId}.glb`);
      },
    );

    const animate = () => {
      if (disposed) return;
      rafId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      controls.dispose();
      renderer.dispose();
    };
  }, [selectedId, autoRotate]);

  const activeEntry = models.find((m) => m.id === selectedId);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="model-modal" onClick={(e) => e.stopPropagation()}>
        <div className="model-modal-head">
          <div>
            <h2 style={{ margin: 0, fontSize: 18 }}>3D Asset Library (.glb / .gltf)</h2>
            <div style={{ fontSize: 12, color: 'var(--muted)' }}>
              {models.length} valid glTF 2.0 miniatures exported via Three.js · FBX batch script:{' '}
              <code>scripts/convert-glb-to-fbx.py</code> (requires Blender)
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button onClick={() => setAutoRotate((v) => !v)}>
              {autoRotate ? 'Pause Spin' : 'Auto Spin'}
            </button>
            <button onClick={onClose}>Close</button>
          </div>
        </div>

        <div className="model-modal-body">
          <div className="model-list">
            {models.map((m) => (
              <button
                key={m.id}
                className={selectedId === m.id ? 'primary' : ''}
                style={{ textAlign: 'left', fontSize: 12, padding: '6px 9px' }}
                onClick={() => setSelectedId(m.id)}
              >
                {m.id.replace(/_/g, ' ')}
              </button>
            ))}
          </div>

          <div className="model-stage-wrap">
            <div ref={mountRef} className="model-stage" />
            <div className="model-stage-foot">
              <span style={{ fontSize: 12, color: 'var(--muted)' }}>{status}</span>
              {activeEntry && (
                <div style={{ display: 'flex', gap: 6 }}>
                  <a className="dl-btn" href={activeEntry.glb} download>
                    Download .GLB ({Math.round(activeEntry.glbBytes / 1024)} KB)
                  </a>
                  <a className="dl-btn" href={activeEntry.gltf} download>
                    Download .GLTF
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
