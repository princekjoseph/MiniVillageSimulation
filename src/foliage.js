import * as THREE from 'three';
import {
  WORLD_HALF,
  shorelineX,
  canalCenterX,
  canalHalfWidth,
  getTerrainHeight,
  isOnRoad,
  isInWater,
} from './world.js';

function mergeGeometriesSimple(geos) {
  let totalVerts = 0;
  const nonIndexed = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  for (let i = 0; i < nonIndexed.length; i++) {
    totalVerts += nonIndexed[i].attributes.position.count;
  }
  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  let offset = 0;
  for (let i = 0; i < nonIndexed.length; i++) {
    const g = nonIndexed[i];
    if (!g.attributes.normal) g.computeVertexNormals();
    positions.set(g.attributes.position.array, offset * 3);
    normals.set(g.attributes.normal.array, offset * 3);
    offset += g.attributes.position.count;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  return merged;
}

function applyWindSway(material, windUniform, strength, heightScale) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniform;
    shader.vertexShader =
      `uniform float uWindTime;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float swayFactor = max(0.0, transformed.y * ${heightScale.toFixed(3)});
        float phase = 0.0;
        #ifdef USE_INSTANCING
          phase = instanceMatrix[3][0] * 0.14 + instanceMatrix[3][2] * 0.11;
        #endif
        float gust = sin(uWindTime * 1.7 + phase) * 0.7 + cos(uWindTime * 0.9 + phase * 1.4) * 0.3;
        transformed.x += gust * swayFactor * swayFactor * ${strength.toFixed(3)};
        transformed.z += cos(uWindTime * 1.3 + phase) * swayFactor * swayFactor * ${(strength * 0.55).toFixed(3)};
        `
      );
  };
}

// Upgraded 9-segment curved coconut palm trunk with realistic tapering
function createCurvedPalmTrunkGeometry() {
  const parts = [];
  const segs = 9;
  const segH = 1.02;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const g = new THREE.CylinderGeometry(0.35 * (1 - t1 * 0.54), 0.35 * (1 - t0 * 0.54), segH + 0.06, 8);
    g.rotateZ(-t0 * 0.25);
    g.translate(Math.pow(t0, 1.7) * 1.55, (i + 0.5) * segH, 0);
    parts.push(g);
  }
  return mergeGeometriesSimple(parts);
}

// Lush 12-frond arched coconut palm crown with drooping tips & coconuts
function createPalmCrownGeometry() {
  const parts = [];
  const topX = 1.55;
  const topY = 9.05;
  const frondCount = 12;
  for (let i = 0; i < frondCount; i++) {
    const angle = (i / frondCount) * Math.PI * 2 + (i % 2) * 0.1;
    const elev = (i % 2 === 0) ? -0.32 : -0.14;
    const inner = new THREE.BoxGeometry(0.52, 0.06, 2.05);
    inner.rotateX(elev);
    inner.translate(0, 0.28, 1.0);
    inner.rotateY(angle);
    inner.translate(topX, topY, 0);
    parts.push(inner);

    const outer = new THREE.BoxGeometry(0.36, 0.05, 2.05);
    outer.rotateX(0.48 + (i % 2) * 0.14);
    outer.translate(0, 0.02, 2.72);
    outer.rotateY(angle);
    outer.translate(topX, topY, 0);
    parts.push(outer);
  }
  for (let c = 0; c < 4; c++) {
    const a = (c / 4) * Math.PI * 2;
    const nut = new THREE.IcosahedronGeometry(0.24, 1);
    nut.translate(topX + Math.cos(a) * 0.34, topY - 0.3, Math.sin(a) * 0.34);
    parts.push(nut);
  }
  return mergeGeometriesSimple(parts);
}

function createHillTreeCanopyGeometry() {
  const parts = [];
  const c1 = new THREE.IcosahedronGeometry(2.2, 2);
  c1.translate(0, 5.2, 0);
  const c2 = new THREE.IcosahedronGeometry(1.6, 1);
  c2.translate(1.15, 4.4, 0.65);
  const c3 = new THREE.IcosahedronGeometry(1.5, 1);
  c3.translate(-1.05, 4.5, -0.55);
  parts.push(c1, c2, c3);
  return mergeGeometriesSimple(parts);
}

function createBananaPlantGeometry() {
  const parts = [];
  const stem = new THREE.CylinderGeometry(0.14, 0.22, 1.9, 8);
  stem.translate(0, 0.95, 0);
  parts.push(stem);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.2;
    const leaf = new THREE.BoxGeometry(0.7, 0.045, 2.05);
    leaf.rotateX(0.3 + (i % 2) * 0.18);
    leaf.translate(0, 1.85 + (i % 2) * 0.26, 1.0);
    leaf.rotateY(a);
    parts.push(leaf);
  }
  return mergeGeometriesSimple(parts);
}

function createGrassTuftGeometry() {
  const parts = [];
  for (let i = 0; i < 4; i++) {
    const blade = new THREE.ConeGeometry(0.16, 0.72, 3);
    blade.rotateZ((i - 1.5) * 0.2);
    blade.rotateY(i * 1.55);
    blade.translate(0, 0.34, 0);
    parts.push(blade);
  }
  return mergeGeometriesSimple(parts);
}

function mulberry32(seed) {
  let a = seed;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createFoliage(scene, colliders) {
  const rand = mulberry32(20261205);
  const windUniform = { value: 0 };

  function isClear(x, z, pad) {
    if (Math.abs(x) > WORLD_HALF - 8 || Math.abs(z) > WORLD_HALF - 8) return false;
    if (isOnRoad(x, z, pad)) return false;
    if (isInWater(x, z)) return false;
    if (z < -86 && z > -182 && x > -96 && x < 76 && Math.abs(x - canalCenterX(z)) > canalHalfWidth(z) + 12) {
      return false;
    }
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (Math.hypot(x - c.x, z - c.z) < c.r + pad) return false;
    }
    return true;
  }

  // 1. Curved Coconut Palms (2 InstancedMesh draw calls)
  const palmTransforms = [];
  for (let z = -196; z <= 196; z += 7.2) {
    const sx = shorelineX(z);
    if (rand() < 0.82) {
      const px = sx + 8.5 + rand() * 8.5;
      const pz = z + (rand() - 0.5) * 3.5;
      if (isClear(px, pz, 2.0)) {
        palmTransforms.push({ x: px, z: pz, rotY: Math.PI + (rand() - 0.5) * 0.65, scale: 0.85 + rand() * 0.44 });
      }
    }
  }
  for (let z = -196; z <= 196; z += 6.2) {
    const cx = canalCenterX(z);
    const hw = canalHalfWidth(z);
    for (let side = -1; side <= 1; side += 2) {
      if (rand() < 0.72) {
        const px = cx + side * (hw + 2.6 + rand() * 4.2);
        const pz = z + (rand() - 0.5) * 3.0;
        if (isClear(px, pz, 1.8)) {
          const rotY = side > 0 ? Math.PI + (rand() - 0.5) * 0.7 : (rand() - 0.5) * 0.7;
          palmTransforms.push({ x: px, z: pz, rotY, scale: 0.82 + rand() * 0.42 });
        }
      }
    }
  }
  let attempts = 0;
  while (palmTransforms.length < 340 && attempts < 2000) {
    attempts++;
    const px = -125 + rand() * 235;
    const pz = (rand() - 0.5) * (WORLD_HALF * 1.85);
    if (isClear(px, pz, 3.0)) {
      palmTransforms.push({ x: px, z: pz, rotY: rand() * Math.PI * 2, scale: 0.78 + rand() * 0.48 });
    }
  }

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x765c44, roughness: 0.9 });
  const crownMat = new THREE.MeshStandardMaterial({ color: 0x35742e, roughness: 0.64, metalness: 0.03 });
  applyWindSway(trunkMat, windUniform, 0.34, 0.11);
  applyWindSway(crownMat, windUniform, 0.38, 0.11);

  const trunkInst = new THREE.InstancedMesh(createCurvedPalmTrunkGeometry(), trunkMat, palmTransforms.length);
  const crownInst = new THREE.InstancedMesh(createPalmCrownGeometry(), crownMat, palmTransforms.length);
  trunkInst.castShadow = true;
  crownInst.castShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < palmTransforms.length; i++) {
    const p = palmTransforms[i];
    const py = Math.max(0, getTerrainHeight(p.x, p.z));
    dummy.position.set(p.x, py - 0.08, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.set(p.scale, p.scale, p.scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(i, dummy.matrix);
    crownInst.setMatrixAt(i, dummy.matrix);
    color.setHSL(0.28 + (rand() - 0.5) * 0.05, 0.48, 0.3 + rand() * 0.09);
    crownInst.setColorAt(i, color);
  }
  trunkInst.instanceMatrix.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;
  if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
  scene.add(trunkInst);
  scene.add(crownInst);

  // 2. Eastern Western Ghats Foothill Forest Trees
  const hillTrees = [];
  attempts = 0;
  while (hillTrees.length < 155 && attempts < 1300) {
    attempts++;
    const hx = 104 + rand() * 108;
    const hz = (rand() - 0.5) * (WORLD_HALF * 1.85);
    if (isClear(hx, hz, 3.6)) {
      hillTrees.push({ x: hx, z: hz, rotY: rand() * Math.PI * 2, s: 0.78 + rand() * 0.68 });
    }
  }
  const hillTrunkGeo = new THREE.CylinderGeometry(0.26, 0.42, 4.4, 8).translate(0, 2.2, 0);
  const hillCanopyMat = new THREE.MeshStandardMaterial({ color: 0x2b622f, roughness: 0.78 });
  const hillTrunkInst = new THREE.InstancedMesh(hillTrunkGeo, trunkMat, hillTrees.length);
  const hillCanopyInst = new THREE.InstancedMesh(createHillTreeCanopyGeometry(), hillCanopyMat, hillTrees.length);
  hillCanopyInst.castShadow = true;

  for (let i = 0; i < hillTrees.length; i++) {
    const t = hillTrees[i];
    const ty = getTerrainHeight(t.x, t.z);
    dummy.position.set(t.x, ty - 0.15, t.z);
    dummy.rotation.set(0, t.rotY, 0);
    dummy.scale.set(t.s, t.s, t.s);
    dummy.updateMatrix();
    hillTrunkInst.setMatrixAt(i, dummy.matrix);
    hillCanopyInst.setMatrixAt(i, dummy.matrix);
    color.setHSL(0.32 + (rand() - 0.5) * 0.06, 0.44, 0.24 + rand() * 0.09);
    hillCanopyInst.setColorAt(i, color);
  }
  hillTrunkInst.instanceMatrix.needsUpdate = true;
  hillCanopyInst.instanceMatrix.needsUpdate = true;
  if (hillCanopyInst.instanceColor) hillCanopyInst.instanceColor.needsUpdate = true;
  scene.add(hillTrunkInst);
  scene.add(hillCanopyInst);

  // 3. Swaying Emerald Paddy Field Stalks in the North (1 InstancedMesh draw call!)
  const paddyCoords = [];
  for (let i = 0; i < 420; i++) {
    const px = -92 + rand() * 165;
    const pz = -178 + rand() * 88;
    if (!isOnRoad(px, pz, 2.2) && !isInWater(px, pz) && Math.abs(px - canalCenterX(pz)) > canalHalfWidth(pz) + 10) {
      paddyCoords.push({ x: px, z: pz, rotY: rand() * Math.PI * 2, s: 0.9 + rand() * 0.6 });
    }
  }
  const paddyMat = new THREE.MeshStandardMaterial({ color: 0x8cc638, roughness: 0.72 });
  applyWindSway(paddyMat, windUniform, 0.24, 0.9);
  const paddyInst = new THREE.InstancedMesh(createGrassTuftGeometry(), paddyMat, paddyCoords.length);
  for (let i = 0; i < paddyCoords.length; i++) {
    const p = paddyCoords[i];
    dummy.position.set(p.x, getTerrainHeight(p.x, p.z), p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.set(p.s * 1.4, p.s * 1.35, p.s * 1.4);
    dummy.updateMatrix();
    paddyInst.setMatrixAt(i, dummy.matrix);
  }
  paddyInst.instanceMatrix.needsUpdate = true;
  scene.add(paddyInst);

  // 4. Coastal Granite Boulders along Lighthouse Headland & Beach (1 InstancedMesh draw call!)
  const rockCoords = [];
  for (let i = 0; i < 48; i++) {
    const rz = -175 + rand() * 340;
    const rx = shorelineX(rz) + 1.5 + rand() * 10;
    if (!isOnRoad(rx, rz, 3.0)) {
      rockCoords.push({ x: rx, z: rz, rx: rand() * 2, ry: rand() * 3, sx: 0.8 + rand() * 1.6, sy: 0.5 + rand() * 0.9, sz: 0.8 + rand() * 1.5 });
    }
  }
  const rockGeo = new THREE.DodecahedronGeometry(1.0, 1);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x67645e, roughness: 0.88, metalness: 0.06, flatShading: true });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCoords.length);
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;
  for (let i = 0; i < rockCoords.length; i++) {
    const r = rockCoords[i];
    dummy.position.set(r.x, getTerrainHeight(r.x, r.z) + r.sy * 0.35, r.z);
    dummy.rotation.set(r.rx, r.ry, 0);
    dummy.scale.set(r.sx, r.sy, r.sz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(i, dummy.matrix);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  scene.add(rockInst);

  // 5. Banana Plants
  const bananaCoords = [];
  attempts = 0;
  while (bananaCoords.length < 150 && attempts < 1200) {
    attempts++;
    const bx = -105 + rand() * 225;
    const bz = (rand() - 0.5) * (WORLD_HALF * 1.8);
    if (isClear(bx, bz, 2.2)) {
      bananaCoords.push({ x: bx, z: bz, rotY: rand() * Math.PI * 2, s: 0.8 + rand() * 0.45 });
    }
  }
  const bananaMat = new THREE.MeshStandardMaterial({ color: 0x569630, roughness: 0.62 });
  applyWindSway(bananaMat, windUniform, 0.16, 0.35);
  const bananaInst = new THREE.InstancedMesh(createBananaPlantGeometry(), bananaMat, bananaCoords.length);
  for (let i = 0; i < bananaCoords.length; i++) {
    const b = bananaCoords[i];
    dummy.position.set(b.x, Math.max(0, getTerrainHeight(b.x, b.z)), b.z);
    dummy.rotation.set(0, b.rotY, 0);
    dummy.scale.set(b.s, b.s, b.s);
    dummy.updateMatrix();
    bananaInst.setMatrixAt(i, dummy.matrix);
  }
  bananaInst.instanceMatrix.needsUpdate = true;
  scene.add(bananaInst);

  // 6. Lush Grass Tufts
  const grassCoords = [];
  attempts = 0;
  while (grassCoords.length < 480 && attempts < 1900) {
    attempts++;
    const gx = -115 + rand() * 315;
    const gz = (rand() - 0.5) * (WORLD_HALF * 1.85);
    if (isClear(gx, gz, 1.0)) {
      grassCoords.push({ x: gx, z: gz, rotY: rand() * Math.PI * 2, s: 0.7 + rand() * 0.7 });
    }
  }
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x467e2d, roughness: 0.88 });
  const grassInst = new THREE.InstancedMesh(createGrassTuftGeometry(), grassMat, grassCoords.length);
  for (let i = 0; i < grassCoords.length; i++) {
    const g = grassCoords[i];
    dummy.position.set(g.x, Math.max(0, getTerrainHeight(g.x, g.z)), g.z);
    dummy.rotation.set(0, g.rotY, 0);
    dummy.scale.set(g.s, g.s, g.s);
    dummy.updateMatrix();
    grassInst.setMatrixAt(i, dummy.matrix);
  }
  grassInst.instanceMatrix.needsUpdate = true;
  scene.add(grassInst);

  function update(elapsed) {
    windUniform.value = elapsed;
  }

  return { update };
}
