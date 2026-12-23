import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { buildLivingEnvironment } from './scene3d/environment';
import { SCENE_MOODS } from './scene3d/moods';
import { createNordicWater, createSkyDome } from './scene3d/shaders';

/**
 * Live cinematic Nordic fjord backdrop for the landing page:
 * Sunlit sea, sailing Viking longships, drifting clouds, soaring seabirds,
 * 3 hero islands & sculpted Alpine mountains — NO OrbitControls, NO Angle/Move toolbar!
 */
export function LandingBackdrop3D() {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const mood = SCENE_MOODS['day']!;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(mood.fogColor);
    const fog = new THREE.Fog(mood.fogColor, 46, 152);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(
      40,
      Math.max(host.clientWidth, 1) / Math.max(host.clientHeight, 1),
      0.1,
      320,
    );

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(host.clientWidth || window.innerWidth, host.clientHeight || window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const sky = createSkyDome();
    sky.uniforms['uTopColor']!.value = new THREE.Color(mood.skyTop);
    sky.uniforms['uMidColor']!.value = new THREE.Color(mood.skyMid);
    sky.uniforms['uHorizonColor']!.value = new THREE.Color(mood.skyHorizon);
    sky.uniforms['uBottomColor']!.value = new THREE.Color(mood.skyBottom);
    sky.uniforms['uSunColor']!.value = new THREE.Color(mood.sunColor);
    sky.uniforms['uSunGlowColor']!.value = new THREE.Color(mood.sunGlowColor);
    sky.uniforms['uSunDir']!.value = new THREE.Vector3(...mood.sunPos).normalize();
    scene.add(sky.mesh);

    const hemi = new THREE.HemisphereLight(mood.hemiSky, mood.hemiGround, mood.hemiIntensity);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(mood.sunColor, mood.sunIntensity);
    sun.position.set(...mood.sunPos);
    scene.add(sun);
    const fill = new THREE.DirectionalLight(mood.fillColor, mood.fillIntensity);
    fill.position.set(-14, 9, -10);
    scene.add(fill);

    const water = createNordicWater();
    water.uniforms['uDeepColor']!.value = new THREE.Color(mood.waterDeep);
    water.uniforms['uShallowColor']!.value = new THREE.Color(mood.waterShallow);
    water.uniforms['uFoamColor']!.value = new THREE.Color(mood.waterFoam);
    water.uniforms['uGlintColor']!.value = new THREE.Color(mood.waterGlint);
    water.uniforms['uSkyHorizonColor']!.value = new THREE.Color(mood.skyHorizon);
    water.uniforms['uFogColor']!.value = new THREE.Color(mood.fogColor);
    water.uniforms['uFogNear']!.value = fog.near;
    water.uniforms['uFogFar']!.value = fog.far;
    water.uniforms['uSunDir']!.value = new THREE.Vector3(...mood.sunPos).normalize();
    // Clear empty fjord center (no tile mask glow on landing page!)
    water.updateIslandMask([], 2.5);
    scene.add(water.mesh);

    const env = buildLivingEnvironment(scene);
    const center = new THREE.Vector3(0, 0, 0);
    const bounds = { halfX: 2, halfZ: 2, maxRadius: 4 };

    const onResize = () => {
      if (!host) return;
      const w = Math.max(host.clientWidth, 1);
      const h = Math.max(host.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(host);

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;

      water.uniforms['uTime']!.value = t;
      sky.uniforms['uTime']!.value = t;
      env.update(t, dt, center, bounds);

      // High scenic top-down view slightly at an angle framing sea, sailing longships, clouds & islands!
      camera.position.set(
        Math.sin(t * 0.08) * 5.0,
        29.0 + Math.sin(t * 0.14) * 0.8,
        22.5 + Math.cos(t * 0.1) * 2.0,
      );
      camera.lookAt(Math.sin(t * 0.05) * 1.8, 0, 1.5);

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      env.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 0,
        pointerEvents: 'none',
        overflow: 'hidden',
      }}
    />
  );
}
