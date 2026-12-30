import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { buildLivingEnvironment } from './scene3d/environment';
import { SCENE_MOODS } from './scene3d/moods';
import { createNordicWater, createSkyDome, createVolumetricLightShafts } from './scene3d/shaders';

/**
 * Live cinematic Nordic fjord backdrop for the landing page:
 * Sunlit sea with real-time planar reflections, volumetric sunbeams, selective emissive bloom,
 * fractal conifer islands, sailing Viking longships, drifting clouds & Alpine peaks!
 */
export function LandingBackdrop3D() {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const mood = SCENE_MOODS['day']!;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(mood.fogColor);
    const fog = new THREE.Fog(mood.fogColor, mood.fogNear, mood.fogFar);
    scene.fog = fog;

    const initW = Math.max(host.clientWidth || window.innerWidth, 1);
    const initH = Math.max(host.clientHeight || window.innerHeight, 1);

    const camera = new THREE.PerspectiveCamera(40, initW / initH, 0.1, 320);

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(dpr);
    renderer.setSize(initW, initH);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = mood.exposure;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const composer = new EffectComposer(renderer);
    composer.setPixelRatio(dpr);
    composer.addPass(new RenderPass(scene, camera));
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(initW * 0.5)), Math.max(1, Math.floor(initH * 0.5))),
      0.2,
      0.5,
      1.18,
    );
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());

    const sunPos = new THREE.Vector3(...mood.sunPos);
    const sky = createSkyDome();
    sky.uniforms['uTopColor']!.value = new THREE.Color(mood.skyTop);
    sky.uniforms['uMidColor']!.value = new THREE.Color(mood.skyMid);
    sky.uniforms['uHorizonColor']!.value = new THREE.Color(mood.skyHorizon);
    sky.uniforms['uBottomColor']!.value = new THREE.Color(mood.skyBottom);
    sky.uniforms['uSunColor']!.value = new THREE.Color(mood.sunColor);
    sky.uniforms['uSunGlowColor']!.value = new THREE.Color(mood.sunGlowColor);
    sky.uniforms['uSunDir']!.value = sunPos.clone().normalize();
    scene.add(sky.mesh);

    const hemi = new THREE.HemisphereLight(mood.hemiSky, mood.hemiGround, mood.hemiIntensity);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(mood.sunColor, mood.sunIntensity);
    sun.position.copy(sunPos);
    scene.add(sun);
    const fill = new THREE.DirectionalLight(mood.fillColor, mood.fillIntensity);
    fill.position.set(-14, 9, -10);
    scene.add(fill);

    const water = createNordicWater();
    water.setReflectionSize(initW, initH);
    water.uniforms['uDeepColor']!.value = new THREE.Color(mood.waterDeep);
    water.uniforms['uShallowColor']!.value = new THREE.Color(mood.waterShallow);
    water.uniforms['uFoamColor']!.value = new THREE.Color(mood.waterFoam);
    water.uniforms['uGlintColor']!.value = new THREE.Color(mood.waterGlint);
    water.uniforms['uSkyHorizonColor']!.value = new THREE.Color(mood.skyHorizon);
    water.uniforms['uFogColor']!.value = new THREE.Color(mood.fogColor);
    water.uniforms['uFogNear']!.value = fog.near;
    water.uniforms['uFogFar']!.value = fog.far;
    water.uniforms['uSunDir']!.value = sunPos.clone().normalize();
    water.updateIslandMask([], 2.5);
    scene.add(water.mesh);

    const volumetric = createVolumetricLightShafts();
    scene.add(volumetric.group);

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
      composer.setSize(w, h);
      bloomPass.resolution.set(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
      water.setReflectionSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(host);

    const clock = new THREE.Clock();
    let rafId = 0;
    let frameIdx = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      frameIdx++;
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;

      water.uniforms['uTime']!.value = t;
      sky.uniforms['uTime']!.value = t;
      env.update(t, dt, center, bounds);
      volumetric.update(t, sunPos, center, mood.sunGlowColor, 0.14);

      camera.position.set(
        Math.sin(t * 0.08) * 5.0,
        29.0 + Math.sin(t * 0.14) * 0.8,
        22.5 + Math.cos(t * 0.1) * 2.0,
      );
      camera.lookAt(Math.sin(t * 0.05) * 1.8, 0, 1.5);
      camera.updateMatrixWorld();

      // Update planar reflection every 2nd frame (soft water ripples hide 30fps reflection seamlessly!)
      if (frameIdx % 2 === 1) {
        water.renderPlanarReflection(renderer, scene, camera, 0, [volumetric.group]);
      }

      composer.render();
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      volumetric.dispose();
      water.dispose();
      env.dispose();
      composer.dispose();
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
