import * as THREE from 'three';

function createStripedSailTexture(stripeHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const stripes = 6;
  const sw = c.width / stripes;
  for (let s = 0; s < stripes; s++) {
    ctx.fillStyle = s % 2 === 0 ? '#f0e7d4' : stripeHex;
    ctx.fillRect(s * sw, 0, sw + 1, c.height);
  }
  // Subtle woven linen cloth grain & seam lines
  ctx.fillStyle = 'rgba(40, 24, 12, 0.06)';
  for (let y = 0; y < 256; y += 6) ctx.fillRect(0, y, 256, 2);
  ctx.strokeStyle = 'rgba(60, 42, 24, 0.25)';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 248, 248);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Artisan Sculpted Viking Longship:
 * - Curved tapered clinker hull (ExtrudeGeometry boat silhouette + beveled keel + plank benches)
 * - Sweeping TubeGeometry dragon-head prow + curled spiral stern tail + dorsal spines
 * - Bank of 8 wooden rowing oars + carved steering rudder
 * - Painted wooden round shields with metallic bronze rims & bosses
 * - Rigged mast, yardarm, angled rope shrouds & billowing striped linen sail!
 */
export function buildArtisanLongship(sailColor = '#b43c2f'): { ship: THREE.Group; sail: THREE.Mesh } {
  const ship = new THREE.Group();
  const hullDark = new THREE.MeshStandardMaterial({ color: 0x5c361c, roughness: 0.86, flatShading: true });
  const hullMid = new THREE.MeshStandardMaterial({ color: 0x7c4d2a, roughness: 0.82, flatShading: true });
  const trimGold = new THREE.MeshStandardMaterial({ color: 0xd9a841, roughness: 0.34, metalness: 0.78 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xb89d72, roughness: 0.92 });
  const mastMat = new THREE.MeshStandardMaterial({ color: 0x4a2c16, roughness: 0.88 });

  // Tapered boat silhouette via ExtrudeGeometry (pointed bow + stern, wide amidships!)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, 0.92);
  hullShape.quadraticCurveTo(0.32, 0.52, 0.3, 0);
  hullShape.quadraticCurveTo(0.31, -0.52, 0, -0.9);
  hullShape.quadraticCurveTo(-0.31, -0.52, -0.3, 0);
  hullShape.quadraticCurveTo(-0.32, 0.52, 0, 0.92);

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.03,
    bevelSegments: 2,
    curveSegments: 10,
  });
  hullGeo.rotateX(Math.PI / 2);
  const hp = hullGeo.attributes.position!;
  // Taper lower strakes inward so hull flares like a real clinker-built Viking vessel!
  for (let i = 0; i < hp.count; i++) {
    const y = hp.getY(i);
    if (y < -0.1) {
      const t = Math.min(1, (-y - 0.1) / 0.18);
      hp.setX(i, hp.getX(i) * (1 - t * 0.38));
    }
  }
  hullGeo.computeVertexNormals();
  const hull = new THREE.Mesh(hullGeo, hullDark);
  hull.position.y = 0.24;
  hull.castShadow = true;
  hull.receiveShadow = true;
  ship.add(hull);

  // Recessed wooden plank deck + cross rowing benches (thwarts)
  const deckGeo = new THREE.ExtrudeGeometry(hullShape, { depth: 0.03, bevelEnabled: false });
  deckGeo.rotateX(Math.PI / 2);
  const deck = new THREE.Mesh(deckGeo, hullMid);
  deck.scale.set(0.84, 1, 0.88);
  deck.position.y = 0.235;
  deck.receiveShadow = true;
  ship.add(deck);

  for (let b = -3; b <= 3; b++) {
    const w = b === 0 ? 0.5 : 0.46 - Math.abs(b) * 0.055;
    const bench = new THREE.Mesh(new THREE.BoxGeometry(w, 0.025, 0.075), hullMid);
    bench.position.set(0, 0.255, b * 0.19);
    ship.add(bench);
  }

  // Sweeping dragon-head prow (bow at +Z!)
  const prowCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.16, 0.72),
    new THREE.Vector3(0, 0.36, 0.96),
    new THREE.Vector3(0, 0.62, 1.02),
    new THREE.Vector3(0, 0.76, 1.12),
  ]);
  const prow = new THREE.Mesh(new THREE.TubeGeometry(prowCurve, 14, 0.052, 7, false), hullMid);
  prow.castShadow = true;
  ship.add(prow);
  // Sculpted dragon snout & golden dorsal horn crest
  const snout = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.18, 6), trimGold);
  snout.rotation.x = Math.PI * 0.46;
  snout.position.set(0, 0.77, 1.2);
  ship.add(snout);
  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.12, 5), trimGold);
  crest.rotation.x = -0.5;
  crest.position.set(0, 0.82, 1.08);
  ship.add(crest);

  // Curled spiral stern dragon tail (-Z)
  const sternCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.16, -0.7),
    new THREE.Vector3(0, 0.38, -0.94),
    new THREE.Vector3(0, 0.6, -0.96),
    new THREE.Vector3(0, 0.68, -0.82),
    new THREE.Vector3(0, 0.56, -0.78),
  ]);
  const stern = new THREE.Mesh(new THREE.TubeGeometry(sternCurve, 16, 0.044, 7, false), hullMid);
  stern.castShadow = true;
  ship.add(stern);

  // 8 Painted shields with bronze bosses + wooden rowing oars along both gunwales
  const shieldM1 = new THREE.MeshStandardMaterial({ color: sailColor, roughness: 0.55 });
  const shieldM2 = new THREE.MeshStandardMaterial({ color: 0xe6c16c, roughness: 0.48 });
  const bossM = new THREE.MeshStandardMaterial({ color: 0x9aa4ad, roughness: 0.3, metalness: 0.85 });
  for (let s = 0; s < 4; s++) {
    const z = -0.36 + s * 0.24;
    for (const side of [-1, 1]) {
      const sh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.092, 0.092, 0.026, 12),
        (s + (side > 0 ? 1 : 0)) % 2 === 0 ? shieldM1 : shieldM2,
      );
      sh.rotation.z = Math.PI / 2;
      sh.position.set(side * 0.325, 0.22, z);
      ship.add(sh);
      const boss = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 5), bossM);
      boss.position.set(side * 0.34, 0.22, z);
      ship.add(boss);

      // Angled wooden oar extending into the fjord
      const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.62, 5), mastMat);
      oar.position.set(side * 0.46, 0.09, z);
      oar.rotation.z = side * 1.15;
      ship.add(oar);
    }
  }

  // Carved side steering rudder (starboard aft)
  const rudder = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.42, 0.14), hullMid);
  rudder.position.set(0.28, 0.14, -0.58);
  rudder.rotation.x = 0.22;
  ship.add(rudder);

  // Mast, yardarm, rope shrouds & billowing striped sail
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.038, 1.24, 8), mastMat);
  mast.position.y = 0.72;
  mast.castShadow = true;
  ship.add(mast);
  const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.02, 7), mastMat);
  yard.rotation.z = Math.PI / 2;
  yard.position.set(0, 1.14, 0.03);
  ship.add(yard);

  // Diagonal rigging ropes from masthead to bow & stern
  for (const [rx, rz] of [[0, 0.88], [0, -0.86], [-0.28, -0.05], [0.28, -0.05]]) {
    const rCurve = new THREE.LineCurve3(new THREE.Vector3(0, 1.28, 0), new THREE.Vector3(rx!, 0.28, rz!));
    ship.add(new THREE.Mesh(new THREE.TubeGeometry(rCurve, 2, 0.006, 4, false), ropeMat));
  }

  const sailGeo = new THREE.PlaneGeometry(0.92, 0.78, 8, 8);
  const sp = sailGeo.attributes.position!;
  for (let v = 0; v < sp.count; v++) {
    const vx = sp.getX(v);
    const vy = sp.getY(v);
    const bulge = Math.cos((vx / 0.46) * 1.12) * Math.cos((vy / 0.39) * 1.06) * 0.22;
    sp.setZ(v, bulge);
  }
  sailGeo.computeVertexNormals();
  const sail = new THREE.Mesh(
    sailGeo,
    new THREE.MeshStandardMaterial({
      map: createStripedSailTexture(sailColor),
      side: THREE.DoubleSide,
      roughness: 0.8,
    }),
  );
  sail.position.set(0, 0.76, 0.08);
  sail.castShadow = true;
  ship.add(sail);

  // Pennant flag fluttering atop masthead
  const pennant = new THREE.Mesh(
    new THREE.ConeGeometry(0.045, 0.24, 3),
    new THREE.MeshStandardMaterial({ color: sailColor, roughness: 0.7 }),
  );
  pennant.rotation.x = -Math.PI / 2;
  pennant.position.set(0, 1.34, -0.12);
  ship.add(pennant);

  return { ship, sail };
}

/**
 * Rich Sculpted Campfire:
 * Mossy boulder fire ring, crossed bark firewood logs, glowing ember coals,
 * wooden cooking tripod with hanging iron cauldron & layered 3-tongue HDR flame!
 */
export function buildArtisanCampfire(): THREE.Group {
  const g = new THREE.Group();
  const stoneM = new THREE.MeshStandardMaterial({ color: 0x626b70, roughness: 0.92, flatShading: true });
  const logM = new THREE.MeshStandardMaterial({ color: 0x4e321b, roughness: 0.92, flatShading: true });
  const ironM = new THREE.MeshStandardMaterial({ color: 0x262d33, roughness: 0.42, metalness: 0.78 });

  // Ring of 8 organically varied hearth cobbles
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const r = 0.22 + (i % 2) * 0.025;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.068 + (i % 3) * 0.014, 0), stoneM);
    rock.scale.set(1.25, 0.68, 1.0);
    rock.position.set(Math.cos(a) * r, 0.04, Math.sin(a) * r);
    rock.rotation.y = a;
    rock.castShadow = true;
    rock.receiveShadow = true;
    g.add(rock);
  }

  // Hot glowing charcoal ember bed
  const embers = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.19, 0.045, 10),
    new THREE.MeshStandardMaterial({ color: 0x3b1b0c, emissive: 0xd93800, emissiveIntensity: 1.5, roughness: 0.9 }),
  );
  embers.position.y = 0.025;
  g.add(embers);

  // Crossed split firewood logs stacked in teepee arrangement
  for (let l = 0; l < 4; l++) {
    const a = (l / 4) * Math.PI * 2 + 0.35;
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.036, 0.32, 7), logM);
    log.position.set(Math.cos(a) * 0.09, 0.075, Math.sin(a) * 0.09);
    log.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9);
    log.castShadow = true;
    g.add(log);
  }

  // Wooden cooking tripod & suspended cast-iron cauldron
  for (let p = 0; p < 3; p++) {
    const a = (p / 3) * Math.PI * 2 + 0.5;
    const poleCurve = new THREE.LineCurve3(
      new THREE.Vector3(Math.cos(a) * 0.27, 0.0, Math.sin(a) * 0.27),
      new THREE.Vector3(0, 0.52, 0),
    );
    const pole = new THREE.Mesh(new THREE.TubeGeometry(poleCurve, 2, 0.014, 5, false), logM);
    pole.castShadow = true;
    g.add(pole);
  }
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.14, 4), ironM);
  chain.position.y = 0.43;
  g.add(chain);
  const pot = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 8, 0, Math.PI * 2, 0.4, Math.PI - 0.4), ironM);
  pot.position.y = 0.31;
  pot.scale.set(1.05, 0.9, 1.05);
  pot.castShadow = true;
  g.add(pot);
  const soup = new THREE.Mesh(
    new THREE.CircleGeometry(0.068, 10),
    new THREE.MeshStandardMaterial({ color: 0xc97d28, emissive: 0x7c3208, emissiveIntensity: 0.45, roughness: 0.2 }),
  );
  soup.rotation.x = -Math.PI / 2;
  soup.position.y = 0.36;
  g.add(soup);

  // Layered 3-tongue stylized flickering HDR flame!
  const outerFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.095, 0.22, 7),
    new THREE.MeshStandardMaterial({ color: 0xff8a2b, emissive: 0xff4500, emissiveIntensity: 2.2, toneMapped: false }),
  );
  outerFlame.position.y = 0.14;
  outerFlame.userData.flicker = true;
  g.add(outerFlame);

  const midFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.065, 0.18, 6),
    new THREE.MeshStandardMaterial({ color: 0xffc845, emissive: 0xff8c00, emissiveIntensity: 2.6, toneMapped: false }),
  );
  midFlame.position.set(0.02, 0.13, -0.01);
  midFlame.rotation.z = -0.14;
  midFlame.userData.flicker = true;
  g.add(midFlame);

  const coreFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.038, 0.11, 5),
    new THREE.MeshStandardMaterial({ color: 0xfff6c2, emissive: 0xffcf40, emissiveIntensity: 3.1, toneMapped: false }),
  );
  coreFlame.position.y = 0.1;
  coreFlame.userData.flicker = true;
  g.add(coreFlame);

  return g;
}
