import * as THREE from 'three';

/**
 * Custom GLSL Sky Dome Shader:
 * Luminous Dorfromantik/Bad North vertical horizon gradient, glowing sun disc & halo,
 * and subtle Norse aurora borealis shimmer during Winter / Creature phases!
 */
export function createSkyDome(): {
  mesh: THREE.Mesh;
  uniforms: Record<string, THREE.IUniform>;
} {
  const uniforms: Record<string, THREE.IUniform> = {
    uTopColor: { value: new THREE.Color(0x2c6fa8) },
    uMidColor: { value: new THREE.Color(0x6ba7cf) },
    uHorizonColor: { value: new THREE.Color(0xdfeef5) },
    uBottomColor: { value: new THREE.Color(0x89c2d8) },
    uSunColor: { value: new THREE.Color(0xfff4d4) },
    uSunGlowColor: { value: new THREE.Color(0xffdf99) },
    uSunDir: { value: new THREE.Vector3(14, 16, 11).normalize() },
    uTime: { value: 0 },
    uAuroraOpacity: { value: 0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uBottomColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunGlowColor;
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform float uAuroraOpacity;
      varying vec3 vWorldDir;

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = dir.y;

        // Smooth 3-stop Nordic sky gradient with bright luminous horizon band
        vec3 col;
        if (h >= 0.0) {
          float t1 = smoothstep(0.0, 0.28, h);
          float t2 = smoothstep(0.22, 0.85, h);
          col = mix(uHorizonColor, uMidColor, t1);
          col = mix(col, uTopColor, t2);
        } else {
          float tb = smoothstep(0.0, -0.35, h);
          col = mix(uHorizonColor, uBottomColor, tb);
        }

        // Warm soft horizon mist band
        float horizonGlow = exp(-abs(h) * 8.0) * 0.22;
        col = mix(col, uHorizonColor * 1.08, horizonGlow);

        // Glowing stylized sun disc & wide atmospheric scattering halo
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float sunHaloWide = pow(sunDot, 5.0) * 0.28;
        float sunHaloTight = pow(sunDot, 42.0) * 0.55;
        float sunDisc = smoothstep(0.9965, 0.9985, sunDot);
        col += uSunGlowColor * sunHaloWide;
        col += uSunGlowColor * sunHaloTight;
        col = mix(col, uSunColor * 1.6, sunDisc);

        // Subtle shimmering Northern Lights (visible in Winter & Creature dusk!)
        if (uAuroraOpacity > 0.01 && h > 0.06) {
          float wave1 = sin(dir.x * 5.0 + uTime * 0.25 + sin(dir.z * 3.0 - uTime * 0.14));
          float wave2 = sin(dir.z * 4.2 - uTime * 0.19 + cos(dir.x * 2.5 + uTime * 0.12));
          float curtain = smoothstep(0.15, 0.95, wave1 * 0.55 + wave2 * 0.45);
          float heightMask = smoothstep(0.06, 0.24, h) * smoothstep(0.75, 0.3, h);
          float ribbons = 0.5 + 0.5 * sin(dir.x * 16.0 + dir.z * 11.0 + uTime * 0.6);
          vec3 auroraCol = mix(vec3(0.18, 0.95, 0.68), vec3(0.32, 0.68, 1.0), ribbons);
          col += auroraCol * curtain * heightMask * uAuroraOpacity * 0.58;
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(210, 40, 24), mat);
  mesh.renderOrder = -10;
  return { mesh, uniforms };
}

/**
 * Custom GLSL Stylized Nordic Fjord Water Shader:
 * - Multi-octave gentle Gerstner-style rolling waves (pure GPU — zero CPU overhead!)
 * - Real-time island proximity mask texture -> bright aquamarine shallows & animated white shoreline foam around EVERY tile!
 * - Stylized caustic shimmer, crisp sunlit specular sparkles & Fresnel sky reflection
 * - Smooth atmospheric distance fog matching the sky dome horizon
 */
export function createNordicWater(): {
  mesh: THREE.Mesh;
  uniforms: Record<string, THREE.IUniform>;
  updateIslandMask: (
    placedCoords: Array<{ x: number; y: number; w: number; h: number }>,
    cellSize: number,
  ) => void;
} {
  // World-space SDF/proximity canvas centered around the playable archipelago
  const MASK_RES = 256;
  const MASK_MIN = -20;
  const MASK_MAX = 40;
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = MASK_RES;
  maskCanvas.height = MASK_RES;
  const maskCtx = maskCanvas.getContext('2d')!;
  maskCtx.fillStyle = '#000000';
  maskCtx.fillRect(0, 0, MASK_RES, MASK_RES);

  const maskTex = new THREE.CanvasTexture(maskCanvas);
  maskTex.flipY = false; // CRITICAL: match canvas top-down Y directly to world Z so foam never mirrors into open sea!
  maskTex.minFilter = THREE.LinearFilter;
  maskTex.magFilter = THREE.LinearFilter;
  maskTex.wrapS = maskTex.wrapT = THREE.ClampToEdgeWrapping;

  const updateIslandMask = (
    placedCoords: Array<{ x: number; y: number; w: number; h: number }>,
    cellSize: number,
  ) => {
    maskCtx.clearRect(0, 0, MASK_RES, MASK_RES);
    maskCtx.fillStyle = '#000000';
    maskCtx.fillRect(0, 0, MASK_RES, MASK_RES);

    const worldToPx = (wx: number, wz: number) => ({
      px: ((wx - MASK_MIN) / (MASK_MAX - MASK_MIN)) * MASK_RES,
      py: ((wz - MASK_MIN) / (MASK_MAX - MASK_MIN)) * MASK_RES,
    });
    const scale = MASK_RES / (MASK_MAX - MASK_MIN);

    // Cross-browser soft SDF-like coastal halo (NO reliance on ctx.filter — works identically on Safari, Chrome, Firefox, Windows, Mac, Linux!)
    const steps = 14;
    for (let s = steps; s >= 0; s--) {
      const t = s / steps; // 1 = widest shallow glow, 0 = tight island shoreline
      const expand = t * 1.15;
      const alpha = s === 0 ? 1.0 : Math.pow(1 - t, 1.75) * 0.28 + 0.03;
      maskCtx.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
      for (const c of placedCoords) {
        const tl = worldToPx(c.x * cellSize - expand, c.y * cellSize - expand);
        const pw = (c.w * cellSize + expand * 2) * scale;
        const ph = (c.h * cellSize + expand * 2) * scale;
        const rad = Math.max(2, (0.24 + expand * 0.72) * scale);
        maskCtx.beginPath();
        maskCtx.roundRect(tl.px, tl.py, pw, ph, rad);
        maskCtx.fill();
      }
    }
    maskTex.needsUpdate = true;
  };

  const uniforms: Record<string, THREE.IUniform> = {
    uTime: { value: 0 },
    uDeepColor: { value: new THREE.Color(0x1b5c7a) },
    uShallowColor: { value: new THREE.Color(0x4db6c2) },
    uFoamColor: { value: new THREE.Color(0xf4fbff) },
    uGlintColor: { value: new THREE.Color(0xfff6d6) },
    uSkyHorizonColor: { value: new THREE.Color(0xdfeef5) },
    uFogColor: { value: new THREE.Color(0xc2dde9) },
    uFogNear: { value: 28 },
    uFogFar: { value: 92 },
    uSunDir: { value: new THREE.Vector3(14, 16, 11).normalize() },
    uIslandMask: { value: maskTex },
    uMaskMin: { value: MASK_MIN },
    uMaskMax: { value: MASK_MAX },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vWaveHeight;
      varying vec3 vApproxNormal;

      float waveFunc(vec2 p, float t) {
        float w = 0.0;
        w += sin(p.x * 0.42 + t * 1.1) * 0.045;
        w += cos(p.y * 0.36 + t * 0.85) * 0.036;
        w += sin((p.x + p.y) * 0.72 - t * 1.45) * 0.022;
        w += cos((p.x * 0.9 - p.y * 0.65) + t * 1.9) * 0.012;
        return w;
      }

      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float h = waveFunc(wp.xz, uTime);
        float eps = 0.25;
        float hx = waveFunc(wp.xz + vec2(eps, 0.0), uTime);
        float hz = waveFunc(wp.xz + vec2(0.0, eps), uTime);
        vApproxNormal = normalize(vec3(h - hx, eps * 0.85, h - hz));
        wp.y += h;
        vWorldPos = wp.xyz;
        vWaveHeight = h;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uFoamColor;
      uniform vec3 uGlintColor;
      uniform vec3 uSkyHorizonColor;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform vec3 uSunDir;
      uniform sampler2D uIslandMask;
      uniform float uMaskMin;
      uniform float uMaskMax;

      varying vec3 vWorldPos;
      varying float vWaveHeight;
      varying vec3 vApproxNormal;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        vec2 p = vWorldPos.xz;
        vec2 uv = (p - uMaskMin) / (uMaskMax - uMaskMin);
        float inBounds = step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
        float prox = texture2D(uIslandMask, clamp(uv, 0.0, 1.0)).r * inBounds;

        // Animated organic surface ripple normal perturbation (crisp stylized Bad North water!)
        float n1 = noise(p * 1.15 + vec2(uTime * 0.22, -uTime * 0.16));
        float n2 = noise(p * 2.1 - vec2(uTime * 0.18, uTime * 0.24));
        float ripples = n1 * 0.6 + n2 * 0.4;
        vec3 N = normalize(vApproxNormal + vec3((n1 - 0.5) * 0.18, 0.0, (n2 - 0.5) * 0.18));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        // Rich deep fjord blue -> soft calm turquoise shallows around islands (never blinding!)
        float shallowMask = smoothstep(0.08, 0.72, prox);
        vec3 waterCol = mix(uDeepColor, uShallowColor, shallowMask * 0.72);

        // Delicate caustics shimmer in the shallow coastal shelf
        float caustic = smoothstep(0.58, 0.82, sin(p.x * 2.8 + uTime * 1.1 + n1 * 4.0) * cos(p.y * 2.6 - uTime * 0.9 + n2 * 3.5) * 0.5 + 0.5);
        waterCol = mix(waterCol, uShallowColor * 1.08, caustic * shallowMask * 0.18);

        // Subtle wave crest brightening
        float crest = smoothstep(0.02, 0.095, vWaveHeight + (ripples - 0.5) * 0.04);
        waterCol = mix(waterCol, waterCol * 1.12 + vec3(0.02, 0.04, 0.06), crest * 0.42);

        // Restored rich open-ocean wavelets (classic Bad North / Wind Waker charm!)
        float glintNoise = noise(p * 0.9 + vec2(uTime * 0.3, uTime * 0.12));
        float wavelet = smoothstep(0.76, 0.84, glintNoise * (0.65 + crest * 0.7));
        waterCol = mix(waterCol, uFoamColor, wavelet * 0.14 * (1.0 - prox * 0.5));

        // Fresnel sky reflection on glancing angles
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
        waterCol = mix(waterCol, uSkyHorizonColor * 0.88, fresnel * 0.38);

        // Soft sunlit sparkles on waves
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 96.0);
        float specSparkle = smoothstep(0.32, 0.68, spec) * (0.7 + 0.3 * n2);
        waterCol += uGlintColor * specSparkle * 0.45;

        // Delicate calm sea-mist shoreline foam rings (never white glare!)
        float foamEdge = prox + (n1 - 0.5) * 0.09 + (n2 - 0.5) * 0.04;
        float mainFoam = smoothstep(0.76, 0.88, foamEdge);
        float pulseWave = sin(foamEdge * 28.0 - uTime * 2.2 + n1 * 2.5);
        float secondaryRing = smoothstep(0.78, 0.95, pulseWave) * smoothstep(0.24, 0.65, prox) * (1.0 - smoothstep(0.72, 0.86, prox));
        float totalFoam = clamp(mainFoam * 0.24 + secondaryRing * 0.12, 0.0, 0.28);
        waterCol = mix(waterCol, uFoamColor, totalFoam);

        // Distance atmospheric fog seamlessly fading ocean into horizon
        float dist = length(vWorldPos - cameraPosition);
        float fogFactor = smoothstep(uFogNear, uFogFar, dist);
        waterCol = mix(waterCol, uFogColor, fogFactor);

        // Prevent water & foam from ever crossing into blinding bloom HDR values!
        waterCol = min(waterCol, vec3(0.86));

        gl_FragColor = vec4(waterCol, 1.0);
      }
    `,
  });

  const geo = new THREE.PlaneGeometry(380, 380, 128, 128);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(10, 0, 10);
  mesh.receiveShadow = false;
  return { mesh, uniforms, updateIslandMask };
}
