import * as THREE from 'three';

/**
 * Custom GLSL Sky Dome Shader:
 * Luminous Dorfromantik/Bad North vertical horizon gradient, glowing HDR sun disc & halo
 * (catching selective bloom softly), and shimmering Norse aurora borealis in Winter/Dusk!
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

        // Glowing stylized HDR sun disc & wide atmospheric scattering halo (blooms delicately!)
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float sunHaloWide = pow(sunDot, 5.0) * 0.28;
        float sunHaloTight = pow(sunDot, 42.0) * 0.62;
        float sunDisc = smoothstep(0.9965, 0.9985, sunDot);
        col += uSunGlowColor * sunHaloWide;
        col += uSunGlowColor * sunHaloTight;
        col = mix(col, uSunColor * 1.95, sunDisc);

        // Subtle shimmering Northern Lights (visible in Winter & Creature dusk!)
        if (uAuroraOpacity > 0.01 && h > 0.06) {
          float wave1 = sin(dir.x * 5.0 + uTime * 0.25 + sin(dir.z * 3.0 - uTime * 0.14));
          float wave2 = sin(dir.z * 4.2 - uTime * 0.19 + cos(dir.x * 2.5 + uTime * 0.12));
          float curtain = smoothstep(0.15, 0.95, wave1 * 0.55 + wave2 * 0.45);
          float heightMask = smoothstep(0.06, 0.24, h) * smoothstep(0.75, 0.3, h);
          float ribbons = 0.5 + 0.5 * sin(dir.x * 16.0 + dir.z * 11.0 + uTime * 0.6);
          vec3 auroraCol = mix(vec3(0.18, 0.98, 0.72), vec3(0.32, 0.72, 1.0), ribbons);
          col += auroraCol * curtain * heightMask * uAuroraOpacity * 0.72;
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
 * Custom GLSL Volumetric Lighting (Crepuscular God-Ray Shafts):
 * Soft additive light beams angled dynamically along the sun vector across the Nordic fjord.
 * Uses smooth grazing-angle fade + animated mist wisps so no hard billboard edges ever show!
 */
export function createVolumetricLightShafts(): {
  group: THREE.Group;
  update: (t: number, sunPos: THREE.Vector3, boardCenter: THREE.Vector3, colorHex: number, strength: number) => void;
  dispose: () => void;
} {
  const group = new THREE.Group();
  group.name = 'norguard-volumetric-rays';

  const uniforms: Record<string, THREE.IUniform> = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color(0xffe6b0) },
    uStrength: { value: 0.16 },
  };

  const rayMat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uStrength;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;

      void main() {
        // Soft tapered bell profile horizontally & smooth top/bottom + waterline atmospheric fade
        float across = sin(vUv.x * 3.14159265);
        float beamProfile = pow(max(across, 0.0), 2.4);
        float vertFade = smoothstep(0.0, 0.34, vUv.y) * smoothstep(1.0, 0.28, vUv.y);
        // Subtle drifting atmospheric dust / fjord mist streaks inside the light shaft
        float streaks = 0.72 + 0.28 * sin(vUv.x * 14.0 + uTime * 0.16 + sin(vUv.y * 4.5 - uTime * 0.09));
        // Fade cleanly when viewed edge-on so flat planes never cut a hard line across the sea!
        float facing = pow(abs(dot(normalize(vNormalW), normalize(vViewDir))), 1.25);
        float alpha = beamProfile * vertFade * streaks * facing * uStrength;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `,
  });

  const geo = new THREE.PlaneGeometry(1, 1, 1, 1);
  const specs: Array<{ ox: number; oz: number; w: number; h: number; phase: number }> = [
    { ox: -12, oz: -10, w: 9.5, h: 36, phase: 0.0 },
    { ox: -3, oz: -4, w: 12.0, h: 40, phase: 1.4 },
    { ox: 8, oz: -8, w: 10.5, h: 38, phase: 2.6 },
    { ox: 15, oz: 5, w: 8.5, h: 34, phase: 3.9 },
    { ox: -10, oz: 9, w: 9.0, h: 32, phase: 5.1 },
  ];

  const shafts: Array<{ mesh: THREE.Mesh; ox: number; oz: number; w: number; h: number; phase: number }> = [];
  for (const s of specs) {
    const mesh = new THREE.Mesh(geo, rayMat);
    mesh.scale.set(s.w, s.h, 1);
    mesh.renderOrder = 3;
    group.add(mesh);
    shafts.push({ mesh, ...s });
  }

  const tmpDir = new THREE.Vector3();
  const upVec = new THREE.Vector3(0, 1, 0);
  const tmpQuat = new THREE.Quaternion();
  const tmpColor = new THREE.Color();

  const update = (t: number, sunPos: THREE.Vector3, boardCenter: THREE.Vector3, colorHex: number, strength: number) => {
    uniforms['uTime']!.value = t;
    tmpColor.setHex(colorHex);
    (uniforms['uColor']!.value as THREE.Color).lerp(tmpColor, 0.06);
    uniforms['uStrength']!.value += (strength - (uniforms['uStrength']!.value as number)) * 0.06;

    // Align every crepuscular shaft strictly parallel to the sun vector!
    tmpDir.copy(sunPos).normalize();
    tmpQuat.setFromUnitVectors(upVec, tmpDir);

    for (const sh of shafts) {
      const sway = Math.sin(t * 0.16 + sh.phase) * 0.7;
      sh.mesh.position.set(
        boardCenter.x + sh.ox + sway + tmpDir.x * 7.5,
        sh.h * 0.28 + 1.5,
        boardCenter.z + sh.oz + tmpDir.z * 7.5,
      );
      sh.mesh.quaternion.copy(tmpQuat);
      // Slight radial spin so intersecting volumetric shafts read nicely from any orbit angle
      sh.mesh.rotateY(sh.phase * 0.6);
    }
  };

  const dispose = () => {
    geo.dispose();
    rayMat.dispose();
    group.parent?.remove(group);
  };

  return { group, update, dispose };
}

/**
 * Custom GLSL Stylized Nordic Fjord Water Shader with REAL-TIME PLANAR REFLECTION:
 * - Multi-octave gentle Gerstner-style rolling waves (pure GPU)
 * - Real-time island proximity mask -> calm turquoise shallows & sea-mist shoreline foam
 * - Slight yet unmistakably noticeable wave-perturbed Planar Reflection of mountains,
 *   hero islands, Viking longships, glowing beacons & floating game tiles!
 * - Stylized caustic shimmer, crisp sunlit specular sparkles & Fresnel sky reflection
 * - Clamped well below bloom HDR threshold (`min(waterCol, vec3(0.86))`) so water never glares!
 */
export function createNordicWater(): {
  mesh: THREE.Mesh;
  uniforms: Record<string, THREE.IUniform>;
  updateIslandMask: (
    placedCoords: Array<{ x: number; y: number; w: number; h: number }>,
    cellSize: number,
  ) => void;
  renderPlanarReflection: (
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    waterY: number,
    hideDuringPass?: THREE.Object3D[],
  ) => void;
  setReflectionSize: (width: number, height: number) => void;
  dispose: () => void;
} {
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
  maskTex.flipY = false; // CRITICAL: match canvas top-down Y directly to world Z!
  maskTex.minFilter = THREE.LinearFilter;
  maskTex.magFilter = THREE.LinearFilter;
  maskTex.wrapS = maskTex.wrapT = THREE.ClampToEdgeWrapping;

  // Half-resolution real-time planar reflection target (fast, soft, painterly!)
  const reflectRT = new THREE.WebGLRenderTarget(512, 512, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    type: THREE.HalfFloatType,
  });
  const virtualCamera = new THREE.PerspectiveCamera();
  const textureMatrix = new THREE.Matrix4();
  const reflectNormal = new THREE.Vector3(0, 1, 0);
  const reflectOrigin = new THREE.Vector3(0, 0, 0);
  const cameraWorldPos = new THREE.Vector3();
  const rotationMatrix = new THREE.Matrix4();
  const lookAtPos = new THREE.Vector3();
  const viewVec = new THREE.Vector3();
  const targetVec = new THREE.Vector3();
  const reflectorPlane = new THREE.Plane();
  const clipPlane = new THREE.Vector4();
  const qVec = new THREE.Vector4();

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

    const steps = 14;
    for (let s = steps; s >= 0; s--) {
      const t = s / steps;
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
    uReflectionMap: { value: reflectRT.texture },
    uTextureMatrix: { value: textureMatrix },
    uReflectStrength: { value: 0.13 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform mat4 uTextureMatrix;
      varying vec3 vWorldPos;
      varying float vWaveHeight;
      varying vec3 vApproxNormal;
      varying vec4 vReflectUv;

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
        vReflectUv = uTextureMatrix * vec4(wp.x, wp.y, wp.z, 1.0);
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
      uniform sampler2D uReflectionMap;
      uniform float uReflectStrength;

      varying vec3 vWorldPos;
      varying float vWaveHeight;
      varying vec3 vApproxNormal;
      varying vec4 vReflectUv;

      vec2 hash22(vec2 p) {
        p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
        return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
      }

      // Smooth quintic gradient noise (preserves exact previous water look with ZERO square grid artifacts!)
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
        float a = dot(hash22(i + vec2(0.0, 0.0)), f - vec2(0.0, 0.0));
        float b = dot(hash22(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
        float c = dot(hash22(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
        float d = dot(hash22(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
        return 0.5 + 0.5 * mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      void main() {
        vec2 p = vWorldPos.xz;
        vec2 uv = (p - uMaskMin) / (uMaskMax - uMaskMin);
        float edgeX = smoothstep(0.0, 0.06, uv.x) * smoothstep(1.0, 0.94, uv.x);
        float edgeY = smoothstep(0.0, 0.06, uv.y) * smoothstep(1.0, 0.94, uv.y);
        float prox = texture2D(uIslandMask, clamp(uv, 0.0, 1.0)).r * edgeX * edgeY;

        // Exact lively previous water look — rotated smooth gradient noise eliminates blocky reflection!
        const mat2 rotA = mat2(0.84, -0.54, 0.54, 0.84);
        float n1 = noise(p * 1.05 + vec2(uTime * 0.22, -uTime * 0.16));
        float n2 = noise(rotA * p * 1.95 - vec2(uTime * 0.18, uTime * 0.24));
        float ripples = n1 * 0.6 + n2 * 0.4;
        vec3 N = normalize(vApproxNormal + vec3((n1 - 0.5) * 0.16, 0.0, (n2 - 0.5) * 0.16));
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);

        // Rich deep fjord blue -> soft calm turquoise shallows around islands (exact previous palette!)
        float shallowMask = smoothstep(0.08, 0.72, prox);
        vec3 waterCol = mix(uDeepColor, uShallowColor, shallowMask * 0.72);

        // Crisp delicate caustics shimmer in the shallow coastal shelf
        float caustic = smoothstep(0.58, 0.82, sin(p.x * 2.8 + uTime * 1.1 + n1 * 4.0) * cos(p.y * 2.6 - uTime * 0.9 + n2 * 3.5) * 0.5 + 0.5);
        waterCol = mix(waterCol, uShallowColor * 1.08, caustic * shallowMask * 0.18);

        // Subtle wave crest brightening
        float crest = smoothstep(0.02, 0.095, vWaveHeight + (ripples - 0.5) * 0.04);
        waterCol = mix(waterCol, waterCol * 1.12 + vec3(0.02, 0.04, 0.06), crest * 0.42);

        // Classic open-ocean wavelets (smooth non-blocky!)
        float glintNoise = noise(rotA * p * 0.92 + vec2(uTime * 0.3, uTime * 0.12));
        float wavelet = smoothstep(0.75, 0.88, glintNoise * (0.68 + crest * 0.65));
        waterCol = mix(waterCol, uFoamColor, wavelet * 0.14 * (1.0 - prox * 0.5));

        // Softly blurred planar reflection (fixes blocky/square sun & scene reflections!)
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.8);
        vec2 rUv = vReflectUv.xy / max(vReflectUv.w, 0.0001);
        vec2 distort = (N.xz + vec2(n1 - 0.5, n2 - 0.5) * 0.18) * 0.026;
        vec2 sampleUv = clamp(rUv + distort, 0.005, 0.995);
        float b = 0.0028;
        vec3 reflCol = (
          texture2D(uReflectionMap, sampleUv).rgb * 0.4 +
          texture2D(uReflectionMap, clamp(sampleUv + vec2(b, 0.0), 0.005, 0.995)).rgb * 0.15 +
          texture2D(uReflectionMap, clamp(sampleUv - vec2(b, 0.0), 0.005, 0.995)).rgb * 0.15 +
          texture2D(uReflectionMap, clamp(sampleUv + vec2(0.0, b), 0.005, 0.995)).rgb * 0.15 +
          texture2D(uReflectionMap, clamp(sampleUv - vec2(0.0, b), 0.005, 0.995)).rgb * 0.15
        );
        reflCol = min(reflCol, vec3(0.9));
        float dist = length(vWorldPos - cameraPosition);
        float uvSafe = smoothstep(0.01, 0.07, rUv.x) * smoothstep(0.99, 0.93, rUv.x)
                     * smoothstep(0.01, 0.07, rUv.y) * smoothstep(0.99, 0.93, rUv.y);
        float reflectMix = clamp((0.04 + fresnel * 0.14) * (uReflectStrength / 0.13), 0.0, 0.16) * uvSafe;
        waterCol = mix(waterCol, reflCol, reflectMix * (1.0 - prox * 0.25));

        // Soft sky horizon Fresnel lift on grazing angles
        waterCol = mix(waterCol, uSkyHorizonColor * 0.88, fresnel * 0.18);

        // Smooth circular sunlit shimmer on waves (NO square specular patches!)
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 72.0);
        float specSparkle = smoothstep(0.18, 0.72, spec) * (0.72 + 0.28 * n2);
        waterCol += uGlintColor * specSparkle * 0.36;

        // Exact delicate calm sea-mist shoreline foam rings (never white glare!)
        float foamEdge = prox + (n1 - 0.5) * 0.09 + (n2 - 0.5) * 0.04;
        float mainFoam = smoothstep(0.76, 0.88, foamEdge);
        float pulseWave = sin(foamEdge * 28.0 - uTime * 2.2 + n1 * 2.5);
        float secondaryRing = smoothstep(0.78, 0.95, pulseWave) * smoothstep(0.24, 0.65, prox) * (1.0 - smoothstep(0.72, 0.86, prox));
        float totalFoam = clamp(mainFoam * 0.24 + secondaryRing * 0.12, 0.0, 0.28);
        waterCol = mix(waterCol, uFoamColor, totalFoam);

        // Distance atmospheric fog seamlessly fading ocean into horizon
        float fogFactor = smoothstep(uFogNear, uFogFar, dist);
        waterCol = mix(waterCol, uFogColor, fogFactor);

        // Prevent water & foam from ever crossing into blinding bloom HDR values!
        waterCol = min(waterCol, vec3(0.86));

        gl_FragColor = vec4(waterCol, 1.0);
      }
    `,
  });

  // High-density ocean mesh so wave curves stay silky smooth across wide zoomed-out vistas!
  const geo = new THREE.PlaneGeometry(420, 420, 148, 148);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(10, 0, 10);
  mesh.receiveShadow = false;
  mesh.name = 'nordic-ocean';

  const setReflectionSize = (width: number, height: number) => {
    const rw = Math.max(256, Math.min(1024, Math.floor(width * 0.5)));
    const rh = Math.max(256, Math.min(1024, Math.floor(height * 0.5)));
    if (reflectRT.width !== rw || reflectRT.height !== rh) {
      reflectRT.setSize(rw, rh);
    }
  };

  /** Renders mirrored world into `reflectRT` using an oblique near clip plane at `y = waterY` */
  const renderPlanarReflection = (
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    waterY: number,
    hideDuringPass: THREE.Object3D[] = [],
  ) => {
    cameraWorldPos.setFromMatrixPosition(camera.matrixWorld);
    if (cameraWorldPos.y <= waterY + 0.05) return;

    reflectOrigin.set(cameraWorldPos.x, waterY, cameraWorldPos.z);
    viewVec.subVectors(reflectOrigin, cameraWorldPos);
    viewVec.reflect(reflectNormal).negate().add(reflectOrigin);

    rotationMatrix.extractRotation(camera.matrixWorld);
    lookAtPos.set(0, 0, -1).applyMatrix4(rotationMatrix).add(cameraWorldPos);
    targetVec.subVectors(reflectOrigin, lookAtPos);
    targetVec.reflect(reflectNormal).negate().add(reflectOrigin);

    virtualCamera.position.copy(viewVec);
    virtualCamera.up.set(0, 1, 0).applyMatrix4(rotationMatrix).reflect(reflectNormal);
    virtualCamera.lookAt(targetVec);
    virtualCamera.near = camera.near;
    virtualCamera.far = camera.far;
    virtualCamera.fov = camera.fov;
    virtualCamera.aspect = camera.aspect;
    virtualCamera.updateMatrixWorld();
    virtualCamera.projectionMatrix.copy(camera.projectionMatrix);

    // Build clip-space texture projection matrix directly from world space
    textureMatrix.set(
      0.5, 0.0, 0.0, 0.5,
      0.0, 0.5, 0.0, 0.5,
      0.0, 0.0, 0.5, 0.5,
      0.0, 0.0, 0.0, 1.0,
    );
    textureMatrix.multiply(virtualCamera.projectionMatrix);
    textureMatrix.multiply(virtualCamera.matrixWorldInverse);

    // Oblique near-plane clipping (Lengyel) so geometry submerged below waterY never bleeds into reflection!
    // Push oblique near-plane slightly below waterY so shoreline reflections never clip diagonally
    reflectorPlane.setFromNormalAndCoplanarPoint(reflectNormal, new THREE.Vector3(reflectOrigin.x, waterY - 0.02, reflectOrigin.z));
    reflectorPlane.applyMatrix4(virtualCamera.matrixWorldInverse);
    clipPlane.set(
      reflectorPlane.normal.x,
      reflectorPlane.normal.y,
      reflectorPlane.normal.z,
      reflectorPlane.constant,
    );
    const proj = virtualCamera.projectionMatrix;
    qVec.x = (Math.sign(clipPlane.x) + proj.elements[8]!) / proj.elements[0]!;
    qVec.y = (Math.sign(clipPlane.y) + proj.elements[9]!) / proj.elements[5]!;
    qVec.z = -1.0;
    qVec.w = (1.0 + proj.elements[10]!) / proj.elements[14]!;
    clipPlane.multiplyScalar(2.0 / clipPlane.dot(qVec));
    proj.elements[2] = clipPlane.x;
    proj.elements[6] = clipPlane.y;
    proj.elements[10] = clipPlane.z + 1.0;
    proj.elements[14] = clipPlane.w;

    const prevVis = mesh.visible;
    const savedVis = hideDuringPass.map((o) => o.visible);
    mesh.visible = false;
    hideDuringPass.forEach((o) => (o.visible = false));

    const prevTarget = renderer.getRenderTarget();
    const prevXr = renderer.xr.enabled;
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    renderer.xr.enabled = false;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(reflectRT);
    renderer.state.buffers.depth.setMask(true);
    renderer.clear();
    renderer.render(scene, virtualCamera);
    renderer.setRenderTarget(prevTarget);
    renderer.xr.enabled = prevXr;
    renderer.shadowMap.autoUpdate = prevShadowAuto;

    mesh.visible = prevVis;
    hideDuringPass.forEach((o, i) => (o.visible = savedVis[i]!));
  };

  const dispose = () => {
    reflectRT.dispose();
    maskTex.dispose();
    geo.dispose();
    mat.dispose();
  };

  return { mesh, uniforms, updateIslandMask, renderPlanarReflection, setReflectionSize, dispose };
}
