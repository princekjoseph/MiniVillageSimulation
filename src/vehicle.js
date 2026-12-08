import * as THREE from 'three';
import {
  WORLD_HALF,
  getDriveHeight,
  isInWater,
} from './world.js';

function createNumberPlateTexture(text, bg = '#f8d238', fg = '#141414') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 48;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 128, 48);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 122, 42);
  ctx.fillStyle = fg;
  ctx.font = 'bold 22px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 64, 25);
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex && THREE.SRGBColorSpace) {
    tex.colorSpace = THREE.SRGBColorSpace;
  } else if ('encoding' in tex && THREE.sRGBEncoding) {
    tex.encoding = THREE.sRGBEncoding;
  }
  return tex;
}

function createBusBoardTexture(label, bg = '#151822', fg = '#ffcf4d') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 48;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 48);
  ctx.fillStyle = fg;
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 128, 25);
  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex && THREE.SRGBColorSpace) {
    tex.colorSpace = THREE.SRGBColorSpace;
  } else if ('encoding' in tex && THREE.sRGBEncoding) {
    tex.encoding = THREE.sRGBEncoding;
  }
  return tex;
}

// Sculpted beveled ExtrudeGeometry from a 2D side profile (z, y) -> centered along X axis
function extrudeSideProfile(zyPoints, width, bevelSize = 0.06) {
  const shape = new THREE.Shape();
  shape.moveTo(zyPoints[0][0], zyPoints[0][1]);
  for (let i = 1; i < zyPoints.length; i++) {
    shape.lineTo(zyPoints[i][0], zyPoints[i][1]);
  }
  shape.closePath();

  const innerW = Math.max(0.05, width - bevelSize * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: innerW,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize,
    bevelThickness: bevelSize,
  });
  // Center along Z (extrusion axis), then rotate +90deg around Y so profile X maps to +Z (forward)
  geo.translate(0, 0, -innerW * 0.5);
  geo.rotateY(-Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

function createSharedVehicleResources() {
  const mats = {
    blackPaint: new THREE.MeshStandardMaterial({ color: 0x16181e, roughness: 0.16, metalness: 0.48, envMapIntensity: 1.55 }),
    matteBlack: new THREE.MeshStandardMaterial({ color: 0x1d1f24, roughness: 0.72, metalness: 0.15 }),
    yellowPaint: new THREE.MeshStandardMaterial({ color: 0xf8c422, roughness: 0.16, metalness: 0.28, envMapIntensity: 1.45 }),
    ksrtcRed: new THREE.MeshStandardMaterial({ color: 0xc9251e, roughness: 0.18, metalness: 0.32, envMapIntensity: 1.45 }),
    privateGreen: new THREE.MeshStandardMaterial({ color: 0x178a52, roughness: 0.18, metalness: 0.34, envMapIntensity: 1.45 }),
    jeepOlive: new THREE.MeshStandardMaterial({ color: 0x365432, roughness: 0.34, metalness: 0.24, envMapIntensity: 1.25 }),
    pickupBlue: new THREE.MeshStandardMaterial({ color: 0x1f62ab, roughness: 0.18, metalness: 0.38, envMapIntensity: 1.45 }),
    sportRed: new THREE.MeshStandardMaterial({ color: 0xd91c1c, roughness: 0.12, metalness: 0.62, envMapIntensity: 1.7 }),
    scooterTeal: new THREE.MeshStandardMaterial({ color: 0x249688, roughness: 0.16, metalness: 0.38, envMapIntensity: 1.5 }),
    creamWhite: new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.16, metalness: 0.28, envMapIntensity: 1.5 }),
    bulletBlack: new THREE.MeshStandardMaterial({ color: 0x18191f, roughness: 0.12, metalness: 0.7, envMapIntensity: 1.75 }),
    woodCrate: new THREE.MeshStandardMaterial({ color: 0xa66f38, roughness: 0.86 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xeaf0f6, roughness: 0.08, metalness: 0.96, envMapIntensity: 2.0 }),
    alloy: new THREE.MeshStandardMaterial({ color: 0xcfd6de, roughness: 0.2, metalness: 0.86, envMapIntensity: 1.6 }),
    caliperRed: new THREE.MeshStandardMaterial({ color: 0xd92626, roughness: 0.3, metalness: 0.4 }),
    amberLens: new THREE.MeshStandardMaterial({ color: 0xff9b1a, emissive: 0xff7700, emissiveIntensity: 0.55, roughness: 0.2 }),
    glass: new THREE.MeshStandardMaterial({
      color: 0x1e2c3a,
      roughness: 0.06,
      metalness: 0.25,
      transparent: true,
      opacity: 0.68,
      envMapIntensity: 2.0,
    }),
    tire: new THREE.MeshStandardMaterial({ color: 0x191a1d, roughness: 0.88, metalness: 0.05 }),
    seat: new THREE.MeshStandardMaterial({ color: 0x3b2218, roughness: 0.8 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xddb092, roughness: 0.56 }),
    shirt: new THREE.MeshStandardMaterial({ color: 0xe2e4e6, roughness: 0.78 }),
    denim: new THREE.MeshStandardMaterial({ color: 0x43403c, roughness: 0.84 }),
    plateYellow: new THREE.MeshStandardMaterial({ map: createNumberPlateTexture('KL 11'), roughness: 0.45 }),
    plateWhite: new THREE.MeshStandardMaterial({ map: createNumberPlateTexture('KL 11', '#f7f7f7', '#141414'), roughness: 0.45 }),
    plateBus: new THREE.MeshStandardMaterial({ map: createNumberPlateTexture('KL 15', '#f8d238', '#141414'), roughness: 0.45 }),
    ksrtcBoard: new THREE.MeshStandardMaterial({ map: createBusBoardTexture('KOZHIKODE  FAST'), emissive: 0x332200, roughness: 0.3 }),
    privBoard: new THREE.MeshStandardMaterial({ map: createBusBoardTexture('BEYPORE • CITY', '#10261b', '#7cffb2'), emissive: 0x0a2b18, roughness: 0.3 }),
  };

  // Pre-sculpted modern beveled vehicle body geometries (reused across all 16 parked vehicles!)
  const geos = {
    beam: new THREE.ConeGeometry(2.6, 14.0, 14, 1, true).translate(0, -7.0, 0).rotateX(-Math.PI / 2),
    sedanBody: extrudeSideProfile([
      [-2.1, 0.36], [2.12, 0.36], [2.16, 0.62], [1.98, 0.86],
      [1.12, 0.96], [0.68, 1.44], [-0.88, 1.44], [-1.52, 0.96],
      [-2.06, 0.9], [-2.12, 0.64],
    ], 1.84, 0.09),
    jeepBody: extrudeSideProfile([
      [-1.85, 0.48], [1.85, 0.48], [1.86, 1.12], [0.55, 1.18],
      [0.48, 0.95], [-1.75, 0.95], [-1.85, 1.14],
    ], 1.76, 0.07),
    pickupCab: extrudeSideProfile([
      [0.25, 0.42], [1.92, 0.42], [1.94, 0.92], [1.58, 1.02],
      [1.22, 1.66], [0.28, 1.66],
    ], 1.7, 0.07),
    busBody: extrudeSideProfile([
      [-3.85, 0.52], [3.85, 0.52], [3.92, 1.4], [3.72, 2.94],
      [-3.76, 2.94], [-3.88, 2.74],
    ], 2.42, 0.09),
    privBusBody: extrudeSideProfile([
      [-3.45, 0.52], [3.45, 0.52], [3.52, 1.4], [3.32, 2.9],
      [-3.36, 2.9], [-3.48, 2.7],
    ], 2.38, 0.09),
    autoLower: extrudeSideProfile([
      [-1.24, 0.3], [1.34, 0.3], [1.46, 0.58], [1.34, 1.02],
      [0.86, 1.06], [0.64, 0.46], [-0.24, 0.46], [-0.36, 1.02],
      [-1.22, 1.02],
    ], 1.34, 0.05),
    scooterBody: extrudeSideProfile([
      [-0.86, 0.34], [0.76, 0.34], [0.84, 0.92], [0.64, 1.2],
      [0.48, 1.18], [0.46, 0.46], [-0.08, 0.46], [-0.18, 0.96],
      [-0.84, 0.9],
    ], 0.58, 0.06),
    bikeTank: extrudeSideProfile([
      [-0.36, 0.0], [0.38, 0.0], [0.42, 0.16], [0.18, 0.3],
      [-0.24, 0.24],
    ], 0.44, 0.05),
  };

  return { mats, geos };
}

// Realistic articulated seated rider matching our upgraded protagonist
function createSeatedRider(mats) {
  const g = new THREE.Group();
  const thighs = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.22, 0.46), mats.denim);
  thighs.position.set(0, 0.14, 0.16);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.16, 0.52, 12), mats.shirt);
  torso.scale.set(1.12, 1.0, 0.68);
  torso.position.set(0, 0.48, -0.02);
  torso.rotation.x = 0.16;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), mats.skin);
  head.scale.set(0.92, 1.06, 0.98);
  head.position.set(0, 0.88, 0.04);
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.125, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
    mats.bulletBlack
  );
  hair.position.set(0, 0.895, 0.03);
  g.add(thighs, torso, head, hair);
  g.visible = false;
  return g;
}

// Dr. Driving-style multi-spoke alloy wheel with brake rotor & caliper
function makeModernWheel(radius, width, mats) {
  const wg = new THREE.Group();
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, width, 18).rotateZ(Math.PI / 2),
    mats.tire
  );
  tire.castShadow = true;

  const rimR = radius * 0.64;
  const rimOuter = new THREE.Mesh(
    new THREE.CylinderGeometry(rimR, rimR, width + 0.015, 14).rotateZ(Math.PI / 2),
    mats.alloy
  );
  const rotor = new THREE.Mesh(
    new THREE.CylinderGeometry(rimR * 0.72, rimR * 0.72, width + 0.025, 12).rotateZ(Math.PI / 2),
    mats.matteBlack
  );
  wg.add(tire, rimOuter, rotor);

  // 5 modern alloy spokes
  const spokeGeo = new THREE.BoxGeometry(width + 0.032, radius * 0.12, rimR * 1.85);
  for (let i = 0; i < 3; i++) {
    const sp = new THREE.Mesh(spokeGeo, mats.alloy);
    sp.rotation.x = (i / 3) * Math.PI;
    wg.add(sp);
  }
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(radius * 0.16, radius * 0.16, width + 0.04, 10).rotateZ(Math.PI / 2),
    mats.chrome
  );
  wg.add(cap);
  return wg;
}

function buildModernAutoRickshaw(bodyPivot, root, res, headlightMat, taillightMat, steerPivots, spinWheels) {
  const { mats, geos } = res;

  // Sculpted beveled lower black body with real side doorway cutouts
  const lower = new THREE.Mesh(geos.autoLower, mats.blackPaint);
  lower.castShadow = true;
  lower.receiveShadow = true;
  bodyPivot.add(lower);

  // Iconic Kerala glossy yellow waist trim & rear upper cabin
  const yellowBand = new THREE.Mesh(new THREE.BoxGeometry(1.37, 0.18, 0.92), mats.yellowPaint);
  yellowBand.position.set(0, 1.04, -0.78);
  bodyPivot.add(yellowBand);

  const rearBack = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.64, 0.12), mats.yellowPaint);
  rearBack.position.set(0, 1.38, -1.19);
  rearBack.castShadow = true;
  bodyPivot.add(rearBack);

  for (let s = -1; s <= 1; s += 2) {
    const sideUpper = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.58, 0.68), mats.yellowPaint);
    sideUpper.position.set(s * 0.63, 1.35, -0.88);
    bodyPivot.add(sideUpper);
  }

  // Yellow dash hood & sloped windshield with rubber frame & wiper
  const dash = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.18, 0.44), mats.yellowPaint);
  dash.position.set(0, 1.04, 1.08);
  bodyPivot.add(dash);

  const wsFrame = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.62, 0.07), mats.matteBlack);
  wsFrame.position.set(0, 1.38, 0.98);
  wsFrame.rotation.x = -0.22;
  bodyPivot.add(wsFrame);

  const wsGlass = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.5, 0.09), mats.glass);
  wsGlass.position.set(0, 1.38, 0.98);
  wsGlass.rotation.x = -0.22;
  bodyPivot.add(wsGlass);

  // Clean FLAT yellow canopy roof with black rain-gutter trim (no bump!)
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.13, 2.12), mats.yellowPaint);
  roof.position.set(0, 1.74, -0.15);
  roof.castShadow = true;
  bodyPivot.add(roof);

  const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(1.37, 0.04, 2.15), mats.matteBlack);
  roofTrim.position.set(0, 1.66, -0.15);
  bodyPivot.add(roofTrim);

  // Slender pillars + mirrors
  const strutGeo = new THREE.CylinderGeometry(0.026, 0.026, 0.7, 8);
  [[-0.56, 1.38, 0.88, 0.22], [0.56, 1.38, 0.88, 0.22], [-0.63, 1.38, -0.22, 0], [0.63, 1.38, -0.22, 0]].forEach(([x, y, z, rx]) => {
    const st = new THREE.Mesh(strutGeo, mats.matteBlack);
    st.position.set(x, y, z);
    st.rotation.x = -rx;
    bodyPivot.add(st);
  });
  for (let s = -1; s <= 1; s += 2) {
    const mir = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.05), mats.matteBlack);
    mir.position.set(s * 0.66, 1.36, 0.96);
    bodyPivot.add(mir);
    const ind = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.06), mats.amberLens);
    ind.position.set(s * 0.42, 0.82, 1.41);
    bodyPivot.add(ind);
  }

  // Chrome bumper, round headlamp bezel, front mudguard & handlebars
  const bumper = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 1.24, 10).rotateZ(Math.PI / 2), mats.chrome);
  bumper.position.set(0, 0.42, 1.48);
  bodyPivot.add(bumper);

  const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.08, 14).rotateX(Math.PI / 2), mats.chrome);
  bezel.position.set(0, 0.8, 1.43);
  bodyPivot.add(bezel);
  const headLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.1, 14).rotateX(Math.PI / 2), headlightMat);
  headLamp.position.set(0, 0.8, 1.45);
  bodyPivot.add(headLamp);

  const fender = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.52), mats.yellowPaint);
  fender.position.set(0, 0.5, 1.35);
  bodyPivot.add(fender);

  const hb = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.66, 8).rotateZ(Math.PI / 2), mats.chrome);
  hb.position.set(0, 1.06, 0.72);
  bodyPivot.add(hb);

  // Seats, rear plate, tail lights & spare wheel
  const passSeat = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.34, 0.48), mats.seat);
  passSeat.position.set(0, 0.72, -0.78);
  bodyPivot.add(passSeat);

  const spare = makeModernWheel(0.24, 0.16, mats);
  spare.rotation.y = Math.PI / 2;
  spare.position.set(0, 0.82, -1.33);
  bodyPivot.add(spare);

  const rearPlate = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.18, 0.04), mats.plateYellow);
  rearPlate.position.set(0, 0.48, -1.3);
  bodyPivot.add(rearPlate);

  for (let s = -1; s <= 1; s += 2) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.11, 0.07), taillightMat);
    tail.position.set(s * 0.48, 0.64, -1.28);
    bodyPivot.add(tail);
  }

  const riderMesh = createSeatedRider(mats);
  riderMesh.position.set(0, 0.6, 0.25);
  bodyPivot.add(riderMesh);

  const fPivot = new THREE.Group();
  fPivot.position.set(0, 0.28, 1.3);
  const fw = makeModernWheel(0.28, 0.18, mats);
  fPivot.add(fw);
  root.add(fPivot);
  steerPivots.push(fPivot);
  spinWheels.push(fw);

  const rl = makeModernWheel(0.28, 0.18, mats);
  rl.position.set(-0.62, 0.28, -0.82);
  const rr = makeModernWheel(0.28, 0.18, mats);
  rr.position.set(0.62, 0.28, -0.82);
  root.add(rl, rr);
  spinWheels.push(rl, rr);

  return { riderMesh, headlightY: 0.8, headlightZ: 1.54 };
}

function createVehicleInstance(spec, res, scene) {
  const { mats, geos } = res;
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff8dc,
    emissive: 0xffe8a3,
    emissiveIntensity: 0.4,
    roughness: 0.1,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x991414,
    emissive: 0xff2211,
    emissiveIntensity: 0.25,
    roughness: 0.18,
  });
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xfff0b8,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const spinWheels = [];
  const steerPivots = [];
  let riderMesh = null;
  let headlightY = 0.92;
  let headlightZ = 1.8;

  if (spec.kind === 'auto') {
    const out = buildModernAutoRickshaw(bodyPivot, root, res, headlightMat, taillightMat, steerPivots, spinWheels);
    riderMesh = out.riderMesh;
    headlightY = out.headlightY;
    headlightZ = out.headlightZ;
  } else if (spec.kind === 'car') {
    // Dr. Driving-level Modern Sculpted Sedan (beveled ExtrudeGeometry!)
    const body = new THREE.Mesh(geos.sedanBody, mats.creamWhite);
    body.castShadow = true;
    body.receiveShadow = true;
    bodyPivot.add(body);

    // Tinted wrap-around modern greenhouse windows
    const frontWS = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.56, 0.06), mats.glass);
    frontWS.position.set(0, 1.2, 0.92);
    frontWS.rotation.x = -0.72;
    const rearWS = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.58, 0.06), mats.glass);
    rearWS.position.set(0, 1.18, -1.2);
    rearWS.rotation.x = 0.74;
    const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.42, 1.66), mats.glass);
    sideGlass.position.set(0, 1.18, -0.14);
    bodyPivot.add(frontWS, rearWS, sideGlass);

    // Recessed honeycomb front grille + chrome accent strip
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.28, 0.08), mats.matteBlack);
    grille.position.set(0, 0.62, 2.15);
    const grilleChrome = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.05, 0.09), mats.chrome);
    grilleChrome.position.set(0, 0.72, 2.16);
    bodyPivot.add(grille, grilleChrome);

    // Side mirrors, door trim & twin chrome exhausts
    for (let s = -1; s <= 1; s += 2) {
      const mir = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.12), mats.creamWhite);
      mir.position.set(s * 1.0, 1.04, 0.62);
      bodyPivot.add(mir);
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.08), headlightMat);
      hl.position.set(s * 0.66, 0.74, 2.13);
      bodyPivot.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.08), taillightMat);
      tl.position.set(s * 0.64, 0.78, -2.11);
      bodyPivot.add(tl);
      const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.2, 8).rotateX(Math.PI / 2), mats.chrome);
      ex.position.set(s * 0.56, 0.36, -2.12);
      bodyPivot.add(ex);
    }

    // Modern full-width LED tail strip & plate
    const tailBar = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.05, 0.06), taillightMat);
    tailBar.position.set(0, 0.78, -2.12);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.2, 0.04), mats.plateWhite);
    plate.position.set(0, 0.54, -2.13);
    bodyPivot.add(tailBar, plate);

    const wPos = [[-0.92, 0.35, 1.32, true], [0.92, 0.35, 1.32, true], [-0.92, 0.35, -1.32, false], [0.92, 0.35, -1.32, false]];
    wPos.forEach(([wx, wy, wz, steers]) => {
      const w = makeModernWheel(0.35, 0.24, mats);
      if (steers) {
        const pv = new THREE.Group();
        pv.position.set(wx, wy, wz);
        pv.add(w);
        root.add(pv);
        steerPivots.push(pv);
      } else {
        w.position.set(wx, wy, wz);
        root.add(w);
      }
      spinWheels.push(w);
    });
    headlightY = 0.74;
    headlightZ = 2.22;
  } else if (spec.kind === 'jeep') {
    // Modern Thar-style Sculpted 4x4 Jeep
    const body = new THREE.Mesh(geos.jeepBody, mats.jeepOlive);
    body.castShadow = true;
    body.receiveShadow = true;
    bodyPivot.add(body);

    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.52, 0.08), mats.matteBlack);
    grille.position.set(0, 0.88, 1.88);
    bodyPivot.add(grille);

    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.18, 0.22), mats.matteBlack);
    bumperF.position.set(0, 0.54, 1.94);
    bodyPivot.add(bumperF);

    const wsFrame = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.66, 0.08), mats.jeepOlive);
    wsFrame.position.set(0, 1.48, 0.52);
    wsFrame.rotation.x = -0.16;
    const wsGlass = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 0.1), mats.glass);
    wsGlass.position.set(0, 1.48, 0.52);
    wsGlass.rotation.x = -0.16;
    bodyPivot.add(wsFrame, wsGlass);

    // Tubular black roll-cage & side steps
    for (let s = -1; s <= 1; s += 2) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.86, 8), mats.matteBlack);
      post.position.set(s * 0.78, 1.54, -1.55);
      const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 2.08, 8).rotateX(Math.PI / 2), mats.matteBlack);
      topBar.position.set(s * 0.78, 1.94, -0.52);
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 1.45), mats.matteBlack);
      step.position.set(s * 0.96, 0.44, -0.05);
      const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.09, 14).rotateX(Math.PI / 2), headlightMat);
      hl.position.set(s * 0.58, 0.96, 1.9);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.08), taillightMat);
      tl.position.set(s * 0.7, 0.88, -1.89);
      bodyPivot.add(post, topBar, step, hl, tl);
    }

    const spare = makeModernWheel(0.42, 0.26, mats);
    spare.rotation.y = Math.PI / 2;
    spare.position.set(0, 1.0, -2.02);
    bodyPivot.add(spare);

    riderMesh = createSeatedRider(mats);
    riderMesh.position.set(-0.34, 0.96, -0.15);
    bodyPivot.add(riderMesh);

    const wPos = [[-0.96, 0.42, 1.24, true], [0.96, 0.42, 1.24, true], [-0.96, 0.42, -1.22, false], [0.96, 0.42, -1.22, false]];
    wPos.forEach(([wx, wy, wz, steers]) => {
      const w = makeModernWheel(0.42, 0.28, mats);
      if (steers) {
        const pv = new THREE.Group();
        pv.position.set(wx, wy, wz);
        pv.add(w);
        root.add(pv);
        steerPivots.push(pv);
      } else {
        w.position.set(wx, wy, wz);
        root.add(w);
      }
      spinWheels.push(w);
    });
    headlightY = 0.96;
    headlightZ = 1.98;
  } else if (spec.kind === 'pickup') {
    // Modern Sculpted Pickup Truck with Cargo Bed
    const cab = new THREE.Mesh(geos.pickupCab, mats.creamWhite);
    cab.castShadow = true;
    cab.receiveShadow = true;
    bodyPivot.add(cab);

    const cabBand = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.26, 1.56), mats.pickupBlue);
    cabBand.position.set(0, 0.72, 1.12);
    bodyPivot.add(cabBand);

    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.76, 0.64, 2.24), mats.pickupBlue);
    bed.position.set(0, 0.84, -0.92);
    bed.castShadow = true;
    bed.receiveShadow = true;
    bodyPivot.add(bed);

    const ws = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.58, 0.07), mats.glass);
    ws.position.set(0, 1.34, 1.44);
    ws.rotation.x = -0.45;
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.3, 0.08), mats.matteBlack);
    grille.position.set(0, 0.72, 1.96);
    bodyPivot.add(ws, grille);

    const crate1 = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.62, 0.72), mats.woodCrate);
    crate1.position.set(-0.36, 1.24, -0.75);
    crate1.castShadow = true;
    const crate2 = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 0.72), mats.woodCrate);
    crate2.position.set(0.38, 1.21, -1.15);
    crate2.castShadow = true;
    bodyPivot.add(crate1, crate2);

    for (let s = -1; s <= 1; s += 2) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.15, 0.08), headlightMat);
      hl.position.set(s * 0.62, 0.78, 1.95);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.08), taillightMat);
      tl.position.set(s * 0.68, 0.74, -2.06);
      bodyPivot.add(hl, tl);
    }

    const wPos = [[-0.88, 0.36, 1.18, true], [0.88, 0.36, 1.18, true], [-0.88, 0.36, -1.26, false], [0.88, 0.36, -1.26, false]];
    wPos.forEach(([wx, wy, wz, steers]) => {
      const w = makeModernWheel(0.36, 0.24, mats);
      if (steers) {
        const pv = new THREE.Group();
        pv.position.set(wx, wy, wz);
        pv.add(w);
        root.add(pv);
        steerPivots.push(pv);
      } else {
        w.position.set(wx, wy, wz);
        root.add(w);
      }
      spinWheels.push(w);
    });
    headlightY = 0.78;
    headlightZ = 2.02;
  } else if (spec.kind === 'bus' || spec.kind === 'privatebus') {
    const isPriv = spec.kind === 'privatebus';
    const primaryMat = isPriv ? mats.privateGreen : mats.ksrtcRed;
    const stripeMat = isPriv ? mats.creamWhite : mats.yellowPaint;
    const halfLen = isPriv ? 3.45 : 3.85;

    const body = new THREE.Mesh(isPriv ? geos.privBusBody : geos.busBody, primaryMat);
    body.castShadow = true;
    body.receiveShadow = true;
    bodyPivot.add(body);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.32, halfLen * 2 - 0.1), stripeMat);
    stripe.position.set(0, 1.48, 0);
    bodyPivot.add(stripe);

    // Panoramic tinted side windows & sloped front windshield
    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.82, halfLen * 2 - 0.8), mats.glass);
    sideWin.position.set(0, 2.22, 0.05);
    const frontWin = new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.94, 0.08), mats.glass);
    frontWin.position.set(0, 2.12, halfLen - 0.02);
    frontWin.rotation.x = -0.1;
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.28, 0.06), isPriv ? mats.privBoard : mats.ksrtcBoard);
    board.position.set(0, 2.74, halfLen - 0.1);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.24, 0.05), mats.plateBus);
    plate.position.set(0, 0.76, -halfLen - 0.04);
    bodyPivot.add(sideWin, frontWin, board, plate);

    for (let s = -1; s <= 1; s += 2) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.08), headlightMat);
      hl.position.set(s * 0.84, 0.94, halfLen + 0.04);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.08), taillightMat);
      tl.position.set(s * 0.92, 0.98, -halfLen - 0.04);
      const mir = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.08), mats.matteBlack);
      mir.position.set(s * 1.36, 2.12, halfLen + 0.08);
      bodyPivot.add(hl, tl, mir);
    }

    const axleZ = halfLen - 1.4;
    [[-1.16, 0.48, axleZ, true], [1.16, 0.48, axleZ, true], [-1.16, 0.48, -axleZ, false], [1.16, 0.48, -axleZ, false]].forEach(([wx, wy, wz, steers]) => {
      const w = makeModernWheel(0.48, 0.3, mats);
      if (steers) {
        const pv = new THREE.Group();
        pv.position.set(wx, wy, wz);
        pv.add(w);
        root.add(pv);
        steerPivots.push(pv);
      } else {
        w.position.set(wx, wy, wz);
        root.add(w);
      }
      spinWheels.push(w);
    });
    headlightY = 0.96;
    headlightZ = halfLen + 0.14;
  } else if (spec.kind === 'bullet' || spec.kind === 'sportbike') {
    const isSport = spec.kind === 'sportbike';
    const bodyMat = isSport ? mats.sportRed : mats.bulletBlack;
    const accentMat = isSport ? mats.creamWhite : mats.yellowPaint;

    const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.72), mats.alloy);
    engineBlock.position.set(0, 0.56, 0.02);
    engineBlock.castShadow = true;
    const tank = new THREE.Mesh(geos.bikeTank, bodyMat);
    tank.position.set(0, 0.86, 0.22);
    tank.castShadow = true;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.56), accentMat);
    stripe.position.set(0, 1.0, 0.22);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.14, 0.84), mats.seat);
    seat.position.set(0, 0.9, -0.44);
    const tailCowl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.42), bodyMat);
    tailCowl.position.set(0, 0.92, -0.82);
    tailCowl.rotation.x = 0.18;
    const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.072, 1.32, 10).rotateX(Math.PI / 2), mats.chrome);
    exhaust.position.set(0.24, 0.46, -0.44);
    bodyPivot.add(engineBlock, tank, stripe, seat, tailCowl, exhaust);

    for (let s = -1; s <= 1; s += 2) {
      const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.9, 8), mats.chrome);
      fork.rotation.x = 0.34;
      fork.position.set(s * 0.11, 0.82, 0.82);
      bodyPivot.add(fork);
    }
    const hb = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.88, 8).rotateZ(Math.PI / 2), mats.chrome);
    hb.position.set(0, 1.2, 0.66);
    const headLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.14, 14).rotateX(Math.PI / 2), headlightMat);
    headLamp.position.set(0, 1.08, 0.94);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.08), taillightMat);
    tail.position.set(0, 0.92, -1.04);
    bodyPivot.add(hb, headLamp, tail);

    riderMesh = createSeatedRider(mats);
    riderMesh.position.set(0, 0.82, -0.25);
    bodyPivot.add(riderMesh);

    const fPivot = new THREE.Group();
    fPivot.position.set(0, 0.36, 0.98);
    const fw = makeModernWheel(0.36, 0.14, mats);
    fPivot.add(fw);
    root.add(fPivot);
    steerPivots.push(fPivot);
    spinWheels.push(fw);

    const rw = makeModernWheel(0.36, 0.16, mats);
    rw.position.set(0, 0.36, -0.84);
    root.add(rw);
    spinWheels.push(rw);
    headlightY = 1.08;
    headlightZ = 1.05;
  } else if (spec.kind === 'scooter') {
    const body = new THREE.Mesh(geos.scooterBody, mats.scooterTeal);
    body.castShadow = true;
    body.receiveShadow = true;
    bodyPivot.add(body);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.15, 0.82), mats.seat);
    seat.position.set(0, 0.98, -0.34);
    const hb = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.1, 0.16), mats.scooterTeal);
    hb.position.set(0, 1.24, 0.56);
    const headLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.1, 12).rotateX(Math.PI / 2), headlightMat);
    headLamp.position.set(0, 1.24, 0.68);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.08), taillightMat);
    tail.position.set(0, 0.78, -0.9);
    bodyPivot.add(seat, hb, headLamp, tail);

    riderMesh = createSeatedRider(mats);
    riderMesh.position.set(0, 0.9, -0.22);
    bodyPivot.add(riderMesh);

    const fPivot = new THREE.Group();
    fPivot.position.set(0, 0.28, 0.76);
    const fw = makeModernWheel(0.28, 0.14, mats);
    fPivot.add(fw);
    root.add(fPivot);
    steerPivots.push(fPivot);
    spinWheels.push(fw);

    const rw = makeModernWheel(0.28, 0.14, mats);
    rw.position.set(0, 0.28, -0.66);
    root.add(rw);
    spinWheels.push(rw);
    headlightY = 1.22;
    headlightZ = 0.78;
  }

  const headlightBeam = new THREE.Mesh(geos.beam, beamMat);
  headlightBeam.position.set(0, headlightY, headlightZ);
  headlightBeam.rotation.x = 0.08;
  bodyPivot.add(headlightBeam);

  root.position.set(spec.x, getDriveHeight(spec.x, spec.z), spec.z);
  root.rotation.y = spec.rot;
  scene.add(root);

  const state = {
    speed: 0,
    heading: spec.rot,
    steerAngle: 0,
    velX: 0,
    velZ: 0,
    roll: 0,
    pitch: 0,
    driftVisualYaw: 0,
    wheelSpin: 0,
    isBraking: false,
    isDrifting: false,
  };

  function setOccupied(occupied, useExternalGLB = false) {
    if (riderMesh) riderMesh.visible = occupied && !useExternalGLB;
  }

  const coastDecel = spec.maxSpeed / 2.4;

  function update(dt, input, nightFactor, occupied, colliders, allVehicles, headlightsOn) {
    const rawAccel = (input.up ? 1 : 0) - (input.down ? 1 : 0) - (input.joyY || 0);
    const rawSteer = (input.left ? 1 : 0) - (input.right ? 1 : 0) - (input.joyX || 0);
    const accelInput = occupied ? Math.max(-1, Math.min(1, rawAccel)) : 0;
    const steerInput = occupied ? Math.max(-1, Math.min(1, rawSteer)) : 0;
    const handbrake = occupied && !!input.drift;

    let targetPitch = 0;
    state.isBraking = false;

    if (accelInput > 0.08) {
      if (state.speed < 0) {
        state.speed += spec.brakeRate * dt;
        state.isBraking = true;
      } else {
        state.speed += spec.accelRate * accelInput * dt;
        targetPitch = -0.04;
      }
    } else if (accelInput < -0.08) {
      if (state.speed > 0.5) {
        state.speed -= spec.brakeRate * Math.abs(accelInput) * dt;
        state.isBraking = true;
        targetPitch = 0.055;
      } else {
        state.speed -= spec.accelRate * 0.65 * Math.abs(accelInput) * dt;
        targetPitch = 0.025;
      }
    } else {
      const drag = occupied ? (handbrake ? coastDecel * 1.9 : coastDecel) : coastDecel * 1.6;
      if (Math.abs(state.speed) <= drag * dt) state.speed = 0;
      else state.speed -= Math.sign(state.speed) * drag * dt;
    }

    const driftingNow = handbrake && Math.abs(state.speed) > 4.2;
    state.isDrifting = driftingNow && Math.abs(steerInput) > 0.08;

    if (driftingNow) {
      const scrub = accelInput > 0.08 ? 0.28 : 1.15;
      state.speed *= Math.max(0, 1 - scrub * dt);
      if (accelInput <= 0.08) state.isBraking = true;
    }

    state.speed = Math.max(spec.maxReverse, Math.min(spec.maxSpeed, state.speed));

    const speedRatio = Math.min(1, Math.abs(state.speed) / 5.5);
    const turnDir = state.speed >= -0.05 ? 1 : -1;
    const driftBoost = state.isDrifting ? 1.85 : 1.0;

    state.heading += steerInput * spec.turnRate * driftBoost * speedRatio * turnDir * dt;

    const targetSteer = steerInput * (state.isDrifting ? 0.62 : 0.48);
    state.steerAngle += (targetSteer - state.steerAngle) * Math.min(1, dt * 12);
    for (let i = 0; i < steerPivots.length; i++) steerPivots[i].rotation.y = state.steerAngle;

    const fwdX = Math.sin(state.heading);
    const fwdZ = Math.cos(state.heading);
    const grip = state.isDrifting ? 1.05 : 8.5;
    state.velX += (fwdX * state.speed - state.velX) * Math.min(1, grip * dt);
    state.velZ += (fwdZ * state.speed - state.velZ) * Math.min(1, grip * dt);

    if (Math.abs(state.velX) > 0.01 || Math.abs(state.velZ) > 0.01) {
      let nextX = root.position.x + state.velX * dt;
      let nextZ = root.position.z + state.velZ * dt;

      const bound = WORLD_HALF - 5.5;
      if (nextX < -bound) { nextX = -bound; state.velX *= -0.3; state.speed *= 0.4; }
      if (nextX > bound) { nextX = bound; state.velX *= -0.3; state.speed *= 0.4; }
      if (nextZ < -bound) { nextZ = -bound; state.velZ *= -0.3; state.speed *= 0.4; }
      if (nextZ > bound) { nextZ = bound; state.velZ *= -0.3; state.speed *= 0.4; }

      if (isInWater(nextX, nextZ)) {
        nextX = root.position.x;
        nextZ = root.position.z;
        state.speed *= -0.25;
        state.velX *= -0.25;
        state.velZ *= -0.25;
      }

      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        const dx = nextX - c.x;
        const dz = nextZ - c.z;
        const minDist = c.r + spec.radius;
        const d2 = dx * dx + dz * dz;
        if (d2 < minDist * minDist && d2 > 0.0001) {
          const d = Math.sqrt(d2);
          nextX = c.x + (dx / d) * minDist;
          nextZ = c.z + (dz / d) * minDist;
          state.speed *= 0.45;
          state.velX *= 0.45;
          state.velZ *= 0.45;
        }
      }

      for (let i = 0; i < allVehicles.length; i++) {
        const other = allVehicles[i];
        if (other.root === root) continue;
        const dx = nextX - other.root.position.x;
        const dz = nextZ - other.root.position.z;
        const minDist = spec.radius + other.radius;
        const d2 = dx * dx + dz * dz;
        if (d2 < minDist * minDist && d2 > 0.0001) {
          const d = Math.sqrt(d2);
          nextX = other.root.position.x + (dx / d) * minDist;
          nextZ = other.root.position.z + (dz / d) * minDist;
          state.speed *= 0.35;
          state.velX *= 0.35;
          state.velZ *= 0.35;
        }
      }

      const groundY = getDriveHeight(nextX, nextZ);
      const aheadY = getDriveHeight(nextX + fwdX * 1.4, nextZ + fwdZ * 1.4);
      const behindY = getDriveHeight(nextX - fwdX * 1.4, nextZ - fwdZ * 1.4);
      const slopePitch = -Math.atan2(aheadY - behindY, 2.8);

      root.position.set(nextX, groundY, nextZ);
      root.rotation.y = state.heading;
      root.rotation.x += (slopePitch - root.rotation.x) * Math.min(1, dt * 10);
    }

    // Positive Y heading turns toward +X, so the inward bank uses negative Z rotation.
    const rollSign = -1;
    const rollAmp = spec.isTwoWheeler ? 0.34 : (handbrake ? 0.18 : 0.12);
    const targetRoll = rollSign * steerInput * Math.min(1, Math.abs(state.speed) / 14) * rollAmp * turnDir;
    state.roll += (targetRoll - state.roll) * Math.min(1, dt * 9);
    state.pitch += (targetPitch - state.pitch) * Math.min(1, dt * 8);
    const targetDriftYaw = state.isDrifting ? steerInput * 0.34 * turnDir : 0;
    state.driftVisualYaw += (targetDriftYaw - state.driftVisualYaw) * Math.min(1, dt * 7);
    bodyPivot.rotation.z = state.roll;
    bodyPivot.rotation.x = state.pitch;
    bodyPivot.rotation.y = state.driftVisualYaw;

    state.wheelSpin += (state.speed * dt) / spec.wheelRadius;
    for (let i = 0; i < spinWheels.length; i++) spinWheels[i].rotation.x = state.wheelSpin;

    const lightsLit = occupied && !!headlightsOn;
    beamMat.opacity = lightsLit ? 0.16 + nightFactor * 0.24 : 0;
    headlightMat.emissiveIntensity = lightsLit ? 2.2 + nightFactor * 1.2 : 0.08;
    taillightMat.emissiveIntensity = occupied
      ? (state.isBraking ? 3.2 : lightsLit ? 1.15 : 0.18)
      : 0.12 + nightFactor * 0.25;
  }

  return {
    id: spec.id,
    name: spec.name,
    kind: spec.kind,
    colorHex: spec.colorHex,
    radius: spec.radius,
    camDist: spec.camDist,
    camHeight: spec.camHeight,
    root,
    bodyPivot,
    seatOffset: riderMesh ? riderMesh.position.clone() : null,
    state,
    setOccupied,
    update,
  };
}

export function createVehicleFleet(scene, colliders) {
  const res = createSharedVehicleResources();

  const specs = [
    { id: 'auto', kind: 'auto', name: 'Auto-Rickshaw (KL-11)', colorHex: '#ffd23f', x: -23, z: -3.5, rot: Math.PI * 0.5, radius: 1.32, wheelRadius: 0.28, maxSpeed: 24, maxReverse: -9.0, accelRate: 8.8, brakeRate: 24, turnRate: 2.5, camDist: 11.2, camHeight: 5.6, isTwoWheeler: false },
    { id: 'bullet', kind: 'bullet', name: 'Royal Bullet (KL-11)', colorHex: '#d6d8df', x: -44, z: -22, rot: Math.PI * 0.12, radius: 0.95, wheelRadius: 0.36, maxSpeed: 31, maxReverse: -6.0, accelRate: 11.2, brakeRate: 26, turnRate: 2.65, camDist: 10.2, camHeight: 5.0, isTwoWheeler: true },
    { id: 'scooter', kind: 'scooter', name: 'Kerala Scooter (KL-11)', colorHex: '#48d1bc', x: -44, z: 22, rot: Math.PI * 0.85, radius: 0.85, wheelRadius: 0.28, maxSpeed: 22, maxReverse: -5.5, accelRate: 8.4, brakeRate: 24, turnRate: 2.85, camDist: 9.8, camHeight: 4.8, isTwoWheeler: true },
    { id: 'car', kind: 'car', name: 'Classic Sedan (KL-11)', colorHex: '#f5efe0', x: 52, z: -18, rot: Math.PI, radius: 1.8, wheelRadius: 0.35, maxSpeed: 28, maxReverse: -10.0, accelRate: 9.8, brakeRate: 26, turnRate: 2.2, camDist: 13.5, camHeight: 6.4, isTwoWheeler: false },
    { id: 'bus', kind: 'bus', name: 'KSRTC Fast Bus (KL-15)', colorHex: '#e04338', x: 46, z: 28, rot: Math.PI, radius: 2.6, wheelRadius: 0.48, maxSpeed: 22, maxReverse: -8.0, accelRate: 6.2, brakeRate: 20, turnRate: 1.65, camDist: 18.0, camHeight: 8.2, isTwoWheeler: false },
    { id: 'jeep', kind: 'jeep', name: 'Kerala Off-Road Jeep (KL-11)', colorHex: '#639a58', x: -32, z: -50, rot: Math.PI * 0.5, radius: 1.7, wheelRadius: 0.42, maxSpeed: 27, maxReverse: -9.5, accelRate: 9.5, brakeRate: 25, turnRate: 2.35, camDist: 13.0, camHeight: 6.2, isTwoWheeler: false },
    { id: 'pickup', kind: 'pickup', name: 'Mini Goods Pickup (KL-11)', colorHex: '#4f9cf0', x: -32, z: 50, rot: Math.PI * 0.5, radius: 1.75, wheelRadius: 0.36, maxSpeed: 25, maxReverse: -8.5, accelRate: 8.0, brakeRate: 23, turnRate: 2.15, camDist: 13.2, camHeight: 6.2, isTwoWheeler: false },
    { id: 'sportbike', kind: 'sportbike', name: 'Red Street Bike (KL-11)', colorHex: '#ff4d4d', x: 40, z: -50, rot: -Math.PI * 0.5, radius: 0.95, wheelRadius: 0.36, maxSpeed: 33, maxReverse: -6.0, accelRate: 12.2, brakeRate: 28, turnRate: 2.75, camDist: 10.2, camHeight: 5.0, isTwoWheeler: true },
    { id: 'privatebus', kind: 'privatebus', name: 'Kerala Private Bus (KL-11)', colorHex: '#2cc974', x: 36, z: 62, rot: -Math.PI * 0.5, radius: 2.4, wheelRadius: 0.48, maxSpeed: 24, maxReverse: -8.0, accelRate: 6.8, brakeRate: 21, turnRate: 1.75, camDist: 17.2, camHeight: 7.8, isTwoWheeler: false },
    { id: 'beach-auto', kind: 'auto', name: 'Beach Auto (KL-11)', colorHex: '#ffd23f', x: -116, z: 24, rot: Math.PI, radius: 1.32, wheelRadius: 0.28, maxSpeed: 24, maxReverse: -9.0, accelRate: 8.8, brakeRate: 24, turnRate: 2.5, camDist: 11.2, camHeight: 5.6, isTwoWheeler: false },
    { id: 'lighthouse-bullet', kind: 'bullet', name: 'Coastal Bullet (KL-11)', colorHex: '#d6d8df', x: -126, z: -94, rot: Math.PI * 0.2, radius: 0.95, wheelRadius: 0.36, maxSpeed: 31, maxReverse: -6.0, accelRate: 11.2, brakeRate: 26, turnRate: 2.65, camDist: 10.2, camHeight: 5.0, isTwoWheeler: true },
    { id: 'paddy-pickup', kind: 'pickup', name: 'Paddy Field Pickup (KL-11)', colorHex: '#4f9cf0', x: -54, z: -136, rot: Math.PI * 0.5, radius: 1.75, wheelRadius: 0.36, maxSpeed: 25, maxReverse: -8.5, accelRate: 8.0, brakeRate: 23, turnRate: 2.15, camDist: 13.2, camHeight: 6.2, isTwoWheeler: false },
    { id: 'hill-jeep', kind: 'jeep', name: 'Foothill Safari Jeep (KL-11)', colorHex: '#639a58', x: 150, z: -32, rot: -Math.PI * 0.5, radius: 1.7, wheelRadius: 0.42, maxSpeed: 27, maxReverse: -9.5, accelRate: 9.5, brakeRate: 25, turnRate: 2.35, camDist: 13.0, camHeight: 6.2, isTwoWheeler: false },
    { id: 'hill-sportbike', kind: 'sportbike', name: 'Ghats Street Bike (KL-11)', colorHex: '#ff4d4d', x: 140, z: 68, rot: Math.PI, radius: 0.95, wheelRadius: 0.36, maxSpeed: 33, maxReverse: -6.0, accelRate: 12.2, brakeRate: 28, turnRate: 2.75, camDist: 10.2, camHeight: 5.0, isTwoWheeler: true },
    { id: 'south-car', kind: 'car', name: 'Estate Sedan (KL-11)', colorHex: '#f5efe0', x: -66, z: 138, rot: Math.PI * 0.5, radius: 1.8, wheelRadius: 0.35, maxSpeed: 28, maxReverse: -10.0, accelRate: 9.8, brakeRate: 26, turnRate: 2.2, camDist: 13.5, camHeight: 6.4, isTwoWheeler: false },
    { id: 'coast-bus', kind: 'bus', name: 'Coastal KSRTC Bus (KL-15)', colorHex: '#e04338', x: -116, z: -36, rot: 0, radius: 2.6, wheelRadius: 0.48, maxSpeed: 22, maxReverse: -8.0, accelRate: 6.2, brakeRate: 20, turnRate: 1.65, camDist: 18.0, camHeight: 8.2, isTwoWheeler: false },
  ];

  const activeHeadSpot = new THREE.SpotLight(0xffe9b0, 0.5, 42, Math.PI * 0.26, 0.55, 1.5);
  const spotTarget = new THREE.Object3D();
  scene.add(activeHeadSpot);
  scene.add(spotTarget);
  activeHeadSpot.target = spotTarget;

  const vehicles = specs.map((s) => createVehicleInstance(s, res, scene));

  function updateAll(dt, input, nightFactor, activeVehicle, headlightsOn) {
    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      v.update(dt, input, nightFactor, v === activeVehicle, colliders, vehicles, headlightsOn);
    }

    if (activeVehicle && headlightsOn) {
      const vp = activeVehicle.root.position;
      const h = activeVehicle.state.heading;
      const fx = Math.sin(h);
      const fz = Math.cos(h);
      activeHeadSpot.position.set(vp.x + fx * 1.6, vp.y + 1.15, vp.z + fz * 1.6);
      spotTarget.position.set(vp.x + fx * 16, vp.y + 0.15, vp.z + fz * 16);
      spotTarget.updateMatrixWorld();
      activeHeadSpot.intensity = 2.2 + nightFactor * 4.2;
    } else {
      activeHeadSpot.intensity = 0;
    }
  }

  return {
    vehicles,
    updateAll,
  };
}
