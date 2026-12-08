import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  WORLD_HALF,
  getDriveHeight,
  isInWater,
} from './world.js';

export const SPAWN_SPOTS = [
  { name: "Kuttan's Chayakada", x: -28.5, z: -5.5, heading: Math.PI * 0.5 },
  { name: 'Arabian Sea Beach Pier', x: -120, z: 18, heading: Math.PI },
  { name: 'Coastal Lighthouse', x: -128, z: -88, heading: Math.PI * 0.1 },
  { name: 'North Paddy Mud Road', x: -58, z: -134, heading: Math.PI * 0.5 },
  { name: 'Western Ghats Viewpoint', x: 152, z: -26, heading: -Math.PI * 0.5 },
  { name: 'South Lagoon Estate', x: -62, z: 136, heading: Math.PI * 0.5 },
];

function createLatheLimb(radiiPoints, radialSegments = 16) {
  const pts = radiiPoints.map(([r, y]) => new THREE.Vector2(r, y));
  return new THREE.LatheGeometry(pts, radialSegments);
}

// Clean oval human head aligned directly with +Z forward
function createHeadGeometry() {
  const geo = new THREE.SphereGeometry(0.108, 24, 20);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    y *= 1.15;
    x *= 0.9;
    z *= 0.98;

    if (y < 0) {
      const t = Math.min(1, -y / 0.125);
      x *= 1.0 - t * 0.24;
      if (z < 0) z *= 1.0 - t * 0.18;
    }

    if (z > 0.072 && Math.abs(x) < 0.02 && y < 0.015 && y > -0.04) {
      const nx = 1.0 - Math.abs(x) / 0.02;
      const ny = 1.0 - Math.abs(y + 0.013) / 0.028;
      z += Math.max(0, nx * ny) * 0.016;
    }

    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

// Clean-shaven realistic face & neat side-parted dark haircut matching the reference character
// Three.js SphereGeometry: u=0.25 (x=128) is +Z (FRONT), u=0.75 (x=384) is -Z (BACK)
function createReferenceFaceTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');

  // 1. Warm light-medium skin base matching reference
  ctx.fillStyle = '#ddb092';
  ctx.fillRect(0, 0, 512, 256);

  // 2. Neat dark side-parted short haircut on crown, sides & tapered back
  ctx.fillStyle = '#1b1614';
  ctx.fillRect(0, 0, 512, 72);

  const backFade = ctx.createLinearGradient(0, 70, 0, 174);
  backFade.addColorStop(0, '#1b1614');
  backFade.addColorStop(0.65, '#221c18');
  backFade.addColorStop(0.92, 'rgba(34, 28, 24, 0.55)');
  backFade.addColorStop(1, 'rgba(221, 176, 146, 0)');
  ctx.fillStyle = backFade;
  ctx.fillRect(200, 70, 312, 106);
  ctx.fillRect(0, 70, 56, 106);

  // Clean forehead hairline with subtle side part (centered at fx=128)
  ctx.fillStyle = '#ddb092';
  ctx.beginPath();
  ctx.moveTo(64, 88);
  ctx.quadraticCurveTo(106, 70, 152, 74);
  ctx.quadraticCurveTo(176, 78, 192, 88);
  ctx.lineTo(196, 178);
  ctx.lineTo(60, 178);
  ctx.closePath();
  ctx.fill();

  // Neat short sideburns
  ctx.fillStyle = '#1f1916';
  ctx.fillRect(55, 84, 11, 36);
  ctx.fillRect(190, 84, 11, 36);

  // 3. Clean-shaven handsome facial features centered at fx=128, fy=126
  const fx = 128;
  const fy = 126;

  // Soft warm highlight on nose bridge & cheeks
  const glow = ctx.createRadialGradient(fx, fy + 2, 4, fx, fy + 2, 52);
  glow.addColorStop(0, 'rgba(246, 206, 178, 0.38)');
  glow.addColorStop(1, 'rgba(221, 176, 146, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(fx - 56, fy - 46, 112, 106);

  // Eyes & crisp dark eyebrows
  for (let s = -1; s <= 1; s += 2) {
    const ex = fx + s * 20;
    const ey = fy - 2;

    const sock = ctx.createRadialGradient(ex, ey, 2, ex, ey, 11);
    sock.addColorStop(0, 'rgba(138, 92, 68, 0.24)');
    sock.addColorStop(1, 'rgba(138, 92, 68, 0)');
    ctx.fillStyle = sock;
    ctx.beginPath();
    ctx.arc(ex, ey, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f6f4f0';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 6.8, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#251912';
    ctx.beginPath();
    ctx.arc(ex, ey, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex + 1.0, ey - 1.0, 0.95, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#1b1410';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.ellipse(ex, ey - 0.4, 7.2, 3.8, 0, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();

    // Clean straight-arched dark eyebrows matching reference
    ctx.strokeStyle = '#1a1411';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - s * 8.5, ey - 9.5);
    ctx.quadraticCurveTo(ex, ey - 11.8, ex + s * 9, ey - 9.0);
    ctx.stroke();
  }

  // Soft nose shadow
  ctx.fillStyle = 'rgba(155, 104, 78, 0.34)';
  ctx.beginPath();
  ctx.ellipse(fx, fy + 14, 6.2, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Natural clean-shaven mouth & chin shading
  ctx.fillStyle = '#b4745c';
  ctx.beginPath();
  ctx.ellipse(fx, fy + 28, 9.2, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(116, 68, 52, 0.65)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(fx - 9, fy + 28);
  ctx.lineTo(fx + 9, fy + 28);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  if ('colorSpace' in tex && THREE.SRGBColorSpace) {
    tex.colorSpace = THREE.SRGBColorSpace;
  } else if ('encoding' in tex && THREE.sRGBEncoding) {
    tex.encoding = THREE.sRGBEncoding;
  }
  return tex;
}

export function createCharacter(scene, colliders) {
  const root = new THREE.Group();

  // Exact color palette from user's reference character
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xddb092, roughness: 0.56, metalness: 0.02 });
  const headMat = new THREE.MeshStandardMaterial({ map: createReferenceFaceTexture(), roughness: 0.54, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1b1614, roughness: 0.65, metalness: 0.06 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xe2e4e6, roughness: 0.78, metalness: 0.02 });
  const shirtShadeMat = new THREE.MeshStandardMaterial({ color: 0xd0d3d6, roughness: 0.8, metalness: 0.02 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x43403c, roughness: 0.84, metalness: 0.03 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0x302e2c, roughness: 0.45, metalness: 0.14 });
  const buckleMat = new THREE.MeshStandardMaterial({ color: 0x4a4845, roughness: 0.3, metalness: 0.65 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x262524, roughness: 0.46, metalness: 0.12 });

  const bodyGroup = new THREE.Group();
  bodyGroup.scale.set(0.88, 0.86, 0.88);
  root.add(bodyGroup);

  // Tailored Charcoal-Brown Formal Trousers Hips
  const pelvisGeo = createLatheLimb([
    [0.145, 0.0],
    [0.172, 0.08],
    [0.178, 0.16],
    [0.166, 0.22],
  ], 16);
  const pelvis = new THREE.Mesh(pelvisGeo, pantsMat);
  pelvis.scale.set(1.1, 1.0, 0.72);
  pelvis.position.y = 0.82;
  pelvis.castShadow = true;
  bodyGroup.add(pelvis);

  // Dark leather belt & matching rectangular buckle
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.169, 0.171, 0.048, 16), beltMat);
  belt.scale.set(1.1, 1.0, 0.74);
  belt.position.y = 1.02;
  bodyGroup.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.052, 0.022), buckleMat);
  buckle.position.set(0, 1.02, 0.128);
  bodyGroup.add(buckle);

  // Crisp Light-Grey / Off-White Button-Down Dress Shirt Torso
  const torsoGeo = createLatheLimb([
    [0.168, 0.0],
    [0.178, 0.14],
    [0.2, 0.3],
    [0.206, 0.4],
    [0.158, 0.47],
    [0.078, 0.52],
  ], 18);
  const torso = new THREE.Mesh(torsoGeo, shirtMat);
  torso.scale.set(1.14, 1.0, 0.68);
  torso.position.y = 1.02;
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Smooth rounded shoulder-chest yoke
  const upperChest = new THREE.Mesh(new THREE.SphereGeometry(0.194, 18, 14), shirtMat);
  upperChest.scale.set(1.24, 0.58, 0.66);
  upperChest.position.set(0, 1.425, 0);
  upperChest.castShadow = true;
  bodyGroup.add(upperChest);

  // Front center button placket & 5 dress-shirt buttons
  const placket = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.44, 0.015), shirtShadeMat);
  placket.position.set(0, 1.26, 0.136);
  bodyGroup.add(placket);
  for (let b = 0; b < 5; b++) {
    const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.01, 8).rotateX(Math.PI / 2), shirtShadeMat);
    btn.position.set(0, 1.44 - b * 0.085, 0.146);
    bodyGroup.add(btn);
  }

  // Pointed folded dress-shirt collar (open at top revealing neck)
  for (let s = -1; s <= 1; s += 2) {
    const flap = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.072, 0.018), shirtMat);
    flap.position.set(s * 0.044, 1.525, 0.068);
    flap.rotation.y = s * -0.45;
    flap.rotation.z = s * 0.32;
    bodyGroup.add(flap);
  }
  const backCollar = new THREE.Mesh(new THREE.TorusGeometry(0.074, 0.018, 8, 16, Math.PI * 1.25), shirtMat);
  backCollar.rotation.x = Math.PI * 0.5;
  backCollar.rotation.z = Math.PI * 0.88;
  backCollar.position.set(0, 1.555, -0.004);
  bodyGroup.add(backCollar);

  // Articulated Formal Trouser Legs & Dark Dress Shoes
  const thighGeo = createLatheLimb([[0.068, -0.4], [0.08, -0.2], [0.095, 0.0]], 14);
  const calfGeo = createLatheLimb([[0.056, -0.39], [0.068, -0.15], [0.067, 0.0]], 14);
  const kneeJointGeo = new THREE.SphereGeometry(0.066, 10, 10);

  function buildArticulatedLeg(side) {
    const hipPivot = new THREE.Group();
    hipPivot.position.set(side * 0.1, 0.88, 0);

    const thigh = new THREE.Mesh(thighGeo, pantsMat);
    thigh.castShadow = true;
    hipPivot.add(thigh);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.4, 0);
    const knee = new THREE.Mesh(kneeJointGeo, pantsMat);
    const calf = new THREE.Mesh(calfGeo, pantsMat);
    calf.castShadow = true;

    // Sleek dark dress shoes matching reference
    const shoeGroup = new THREE.Group();
    shoeGroup.position.set(0, -0.42, 0.04);
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.102, 0.076, 0.24), shoeMat);
    upper.position.set(0, 0.008, -0.005);
    upper.castShadow = true;
    const toe = new THREE.Mesh(new THREE.SphereGeometry(0.051, 10, 8), shoeMat);
    toe.scale.set(1.0, 0.62, 1.25);
    toe.position.set(0, -0.004, 0.108);
    shoeGroup.add(upper, toe);

    kneePivot.add(knee, calf, shoeGroup);
    hipPivot.add(kneePivot);
    bodyGroup.add(hipPivot);
    return { hipPivot, kneePivot };
  }

  const leftLeg = buildArticulatedLeg(-1);
  const rightLeg = buildArticulatedLeg(1);

  // Articulated Arms with Rolled-Up Shirt Sleeve Cuffs at Elbows & Bare Forearms
  const upperArmGeo = createLatheLimb([[0.062, -0.26], [0.068, -0.13], [0.074, 0.0]], 14);
  const cuffGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.055, 14);
  const forearmGeo = createLatheLimb([[0.036, -0.24], [0.048, -0.1], [0.052, 0.0]], 14);
  const deltoidGeo = new THREE.SphereGeometry(0.074, 12, 10);
  const elbowGeo = new THREE.SphereGeometry(0.05, 10, 8);
  const handGeo = new THREE.SphereGeometry(0.041, 10, 8);

  function buildArticulatedArm(side) {
    const shoulderPivot = new THREE.Group();
    shoulderPivot.position.set(side * 0.205, 1.425, 0);
    shoulderPivot.rotation.z = side * 0.07;

    const deltoid = new THREE.Mesh(deltoidGeo, shirtMat);
    deltoid.scale.set(0.94, 1.02, 0.98);
    const upperArm = new THREE.Mesh(upperArmGeo, shirtMat);
    upperArm.castShadow = true;
    // Rolled-up sleeve cuff fold right above elbow
    const cuff = new THREE.Mesh(cuffGeo, shirtShadeMat);
    cuff.position.set(0, -0.24, 0);
    shoulderPivot.add(deltoid, upperArm, cuff);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, -0.26, 0);
    const elbow = new THREE.Mesh(elbowGeo, skinMat);
    const forearm = new THREE.Mesh(forearmGeo, skinMat);
    forearm.castShadow = true;
    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.scale.set(0.84, 1.22, 0.64);
    hand.position.set(0, -0.265, 0.01);

    elbowPivot.add(elbow, forearm, hand);
    shoulderPivot.add(elbowPivot);
    bodyGroup.add(shoulderPivot);
    return { shoulderPivot, elbowPivot };
  }

  const leftArm = buildArticulatedArm(-1);
  const rightArm = buildArticulatedArm(1);

  // Neck + Reference Head (+Z front) + Neat Side-Parted Hair Volume Cap
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.064, 0.13, 14), skinMat);
  neck.position.set(0, 1.568, 0.005);
  bodyGroup.add(neck);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.708, 0.01);
  bodyGroup.add(headGroup);

  const head = new THREE.Mesh(createHeadGeometry(), headMat);
  head.castShadow = true;
  headGroup.add(head);

  for (let s = -1; s <= 1; s += 2) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.021, 8, 8), skinMat);
    ear.scale.set(0.4, 1.15, 0.8);
    ear.position.set(s * 0.097, -0.006, -0.005);
    headGroup.add(ear);
  }

  // Neat side-parted dark hair crown cap matching reference silhouette
  const hairCrown = new THREE.Mesh(
    new THREE.SphereGeometry(0.114, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.37),
    hairMat
  );
  hairCrown.scale.set(0.92, 1.14, 1.0);
  hairCrown.position.set(0.004, 0.008, -0.004);
  hairCrown.rotation.x = -0.14;
  hairCrown.rotation.z = -0.06;
  hairCrown.castShadow = true;
  headGroup.add(hairCrown);

  // Random scenic spawn on load
  const spawn = SPAWN_SPOTS[(Math.random() * SPAWN_SPOTS.length) | 0];
  root.position.set(spawn.x, getDriveHeight(spawn.x, spawn.z), spawn.z);
  root.rotation.y = spawn.heading;
  scene.add(root);

  // Rigged GLB Avatar Loader + AnimationMixer (supports walk, run, resting idle & seated bike/auto pose)
  let glbModel = null;
  let mixer = null;
  let walkAction = null;
  let runAction = null;
  let activeAction = null;
  let glbBones = {};
  let glbRestPose = [];
  let isSeated = false;
  let isRestPoseApplied = false;

  function getLoader() {
    if (typeof GLTFLoader !== 'undefined') return new GLTFLoader();
    if (typeof THREE !== 'undefined' && THREE.GLTFLoader) return new THREE.GLTFLoader();
    return null;
  }

  function applyLoadedGLTF(gltf) {
    if (glbModel) {
      root.remove(glbModel);
      glbModel = null;
    }
    const model = gltf.scene;
    model.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (obj.material && 'envMapIntensity' in obj.material) {
          obj.material.envMapIntensity = 1.1;
        }
      }
    });

    // Normalize height cleanly to ~1.62m and ground feet at y=0
    const box = new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    box.getSize(size);
    if (size.y > 0.05) {
      const targetScale = 1.62 / size.y;
      model.scale.setScalar(targetScale);
      box.setFromObject(model);
      model.position.y -= box.min.y;
    }

    root.add(model);
    glbModel = model;
    bodyGroup.visible = false;

    // Wire built-in walk & run skeletal animations
    mixer = new THREE.AnimationMixer(model);
    walkAction = null;
    runAction = null;
    activeAction = null;
    const clips = gltf.animations || [];
    for (let i = 0; i < clips.length; i++) {
      const n = (clips[i].name || '').toLowerCase();
      if (n.includes('walk')) walkAction = mixer.clipAction(clips[i]);
      else if (n.includes('run')) runAction = mixer.clipAction(clips[i]);
    }
    if (!walkAction && clips.length > 0) walkAction = mixer.clipAction(clips[0]);
    if (!runAction && clips.length > 1) runAction = mixer.clipAction(clips[1]);
    // Cache key Mixamo skeleton bones for clean resting hands & seated vehicle pose
    glbBones = {};
    glbRestPose = [];
    model.traverse((obj) => {
      if (obj.isBone) {
        glbBones[obj.name] = obj;
        glbRestPose.push({
          bone: obj,
          position: obj.position.clone(),
          quaternion: obj.quaternion.clone(),
          scale: obj.scale.clone(),
        });
      }
    });
    isRestPoseApplied = false;

    if (walkAction) {
      walkAction.play();
      walkAction.time = walkAction.getClip().duration * 0.25;
      walkAction.paused = true;
      activeAction = walkAction;
      mixer.update(0);
    }
  }

  function restoreGLBRestPose() {
    for (let i = 0; i < glbRestPose.length; i++) {
      const pose = glbRestPose[i];
      pose.bone.position.copy(pose.position);
      pose.bone.quaternion.copy(pose.quaternion);
      pose.bone.scale.copy(pose.scale);
    }
  }

  function applyRestingIdlePose() {
    if (!glbModel || isRestPoseApplied) return;
    if (mixer) {
      mixer.stopAllAction();
      mixer.update(0);
    }
    restoreGLBRestPose();
    activeAction = null;
    isRestPoseApplied = true;
  }

  function applySeatedRidingPose(vehicleKind) {
    if (!glbModel) return;
    if (mixer) {
      mixer.stopAllAction();
      mixer.update(0);
    }
    restoreGLBRestPose();
    activeAction = null;
    isRestPoseApplied = false;

    const isTwoWheeler = vehicleKind === 'bullet' || vehicleKind === 'sportbike' || vehicleKind === 'scooter';
    // Bend thighs forward & knees down into a seated riding posture
    if (glbBones.LeftUpLeg) {
      glbBones.LeftUpLeg.rotation.x += isTwoWheeler ? -1.15 : -1.35;
      glbBones.LeftUpLeg.rotation.z += isTwoWheeler ? -0.22 : -0.06;
    }
    if (glbBones.RightUpLeg) {
      glbBones.RightUpLeg.rotation.x += isTwoWheeler ? -1.15 : -1.35;
      glbBones.RightUpLeg.rotation.z += isTwoWheeler ? 0.22 : 0.06;
    }
    if (glbBones.LeftLeg) glbBones.LeftLeg.rotation.x += isTwoWheeler ? 1.25 : 1.35;
    if (glbBones.RightLeg) glbBones.RightLeg.rotation.x += isTwoWheeler ? 1.25 : 1.35;

    // Lean forward and reach to handlebars or the wider steering-wheel grip.
    if (glbBones.Spine) glbBones.Spine.rotation.x += isTwoWheeler ? 0.18 : 0.05;
    const gripSpread = isTwoWheeler ? 0.55 : 0.35;
    const forearmReach = isTwoWheeler ? 0.65 : 0.85;
    if (glbBones.LeftArm) glbBones.LeftArm.rotation.z -= gripSpread;
    if (glbBones.RightArm) glbBones.RightArm.rotation.z += gripSpread;
    if (glbBones.LeftForeArm) glbBones.LeftForeArm.rotation.x += forearmReach;
    if (glbBones.RightForeArm) glbBones.RightForeArm.rotation.x += forearmReach;
  }

  function setSeatedMode(seated, vehicleKind) {
    isSeated = !!seated;
    if (isSeated && glbModel) {
      applySeatedRidingPose(vehicleKind);
    } else if (!isSeated && glbModel) {
      applyRestingIdlePose();
    }
  }

  function hasGLB() {
    return !!glbModel;
  }

  function loadGLBFromUrl(url) {
    const loader = getLoader();
    if (!loader) return;
    loader.load(url, applyLoadedGLTF, undefined, () => {
      // Keep procedural fallback if local file is unavailable (e.g. sandboxed preview)
    });
  }

  function loadGLBFromArrayBuffer(buffer) {
    const loader = getLoader();
    if (!loader) return;
    loader.parse(buffer, '', applyLoadedGLTF, (err) => {
      console.error('GLB parse failed:', err);
    });
  }

  // Automatically load the bundled rigged GLB character when served via Vite / HTTP
  if (typeof window !== 'undefined' && window.location && window.location.protocol.startsWith('http')) {
    loadGLBFromUrl('/models/hoodie-teen-rigged.glb');
  }

  const state = {
    heading: spawn.heading,
    speed: 0,
    walkPhase: 0,
    idlePhase: 0,
    isRunning: false,
    stepTimer: 0,
    spawnName: spawn.name,
  };

  function update(dt, input, cameraYaw, vehicles, onStep) {
    if (isSeated) return;

    const rawFwd = (input.up ? 1 : 0) - (input.down ? 1 : 0) - (input.joyY || 0);
    const rawRight = (input.right ? 1 : 0) - (input.left ? 1 : 0) + (input.joyX || 0);

    const mag = Math.hypot(rawFwd, rawRight);
    const moving = mag > 0.12;
    const clampedMag = Math.min(1, mag);
    const smoothMag = Math.pow(clampedMag, 1.25);
    state.isRunning = moving && (!!input.drift || clampedMag > 0.94);

    const maxWalkSpeed = (state.isRunning ? 11.2 : 6.5) * smoothMag;

    if (moving) {
      const moveForward = rawFwd / mag;
      const moveRight = rawRight / mag;

      const fwdX = Math.sin(cameraYaw);
      const fwdZ = Math.cos(cameraYaw);
      const rightX = -Math.cos(cameraYaw);
      const rightZ = Math.sin(cameraYaw);

      const dirX = fwdX * moveForward + rightX * moveRight;
      const dirZ = fwdZ * moveForward + rightZ * moveRight;

      const targetHeading = Math.atan2(dirX, dirZ);
      let diff = targetHeading - state.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      state.heading += diff * Math.min(1, dt * 6.0);

      state.speed += (maxWalkSpeed - state.speed) * Math.min(1, dt * 6.5);

      let nextX = root.position.x + Math.sin(state.heading) * state.speed * dt;
      let nextZ = root.position.z + Math.cos(state.heading) * state.speed * dt;

      const bound = WORLD_HALF - 4.5;
      nextX = Math.max(-bound, Math.min(bound, nextX));
      nextZ = Math.max(-bound, Math.min(bound, nextZ));

      if (isInWater(nextX, nextZ)) {
        nextX = root.position.x;
        nextZ = root.position.z;
      }

      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        const dx = nextX - c.x;
        const dz = nextZ - c.z;
        const minDist = c.r + 0.65;
        const d2 = dx * dx + dz * dz;
        if (d2 < minDist * minDist && d2 > 0.0001) {
          const d = Math.sqrt(d2);
          nextX = c.x + (dx / d) * minDist;
          nextZ = c.z + (dz / d) * minDist;
        }
      }

      for (let i = 0; i < vehicles.length; i++) {
        const v = vehicles[i];
        const dx = nextX - v.root.position.x;
        const dz = nextZ - v.root.position.z;
        const minDist = v.radius + 0.55;
        const d2 = dx * dx + dz * dz;
        if (d2 < minDist * minDist && d2 > 0.0001) {
          const d = Math.sqrt(d2);
          nextX = v.root.position.x + (dx / d) * minDist;
          nextZ = v.root.position.z + (dz / d) * minDist;
        }
      }

      root.position.set(nextX, getDriveHeight(nextX, nextZ), nextZ);
      root.rotation.y = state.heading;

      const cycleRate = state.isRunning ? 12.2 : 8.6;
      state.walkPhase += dt * cycleRate * Math.max(0.45, smoothMag);
      const s = Math.sin(state.walkPhase);
      const c = Math.cos(state.walkPhase);
      const stride = (state.isRunning ? 0.72 : 0.46) * smoothMag;

      leftLeg.hipPivot.rotation.x = s * stride;
      rightLeg.hipPivot.rotation.x = -s * stride;
      leftLeg.kneePivot.rotation.x = Math.max(0, -c) * (state.isRunning ? 0.95 : 0.5) * smoothMag;
      rightLeg.kneePivot.rotation.x = Math.max(0, c) * (state.isRunning ? 0.95 : 0.5) * smoothMag;

      leftArm.shoulderPivot.rotation.x = -s * stride * 0.76;
      rightArm.shoulderPivot.rotation.x = s * stride * 0.76;
      const elbowBend = state.isRunning ? -0.95 : -0.26;
      leftArm.elbowPivot.rotation.x = elbowBend - Math.max(0, -s) * 0.24;
      rightArm.elbowPivot.rotation.x = elbowBend - Math.max(0, s) * 0.24;

      bodyGroup.position.y = Math.abs(c) * (state.isRunning ? 0.06 : 0.032) * smoothMag;
      torso.rotation.y = s * 0.06 * smoothMag;
      torso.rotation.x = state.isRunning ? 0.1 : 0.03;

      if (mixer) {
        const desired = state.isRunning && runAction ? runAction : walkAction;
        if (desired) {
          isRestPoseApplied = false;
          desired.paused = false;
          desired.timeScale = state.isRunning ? 1.15 : Math.max(0.65, smoothMag * 1.15);
          if (activeAction !== desired) {
            if (activeAction) activeAction.fadeOut(0.18);
            desired.reset().fadeIn(0.18).play();
            activeAction = desired;
          }
        }
        mixer.update(dt);
      }

      state.stepTimer += dt;
      if (state.stepTimer > (state.isRunning ? 0.24 : 0.36)) {
        state.stepTimer = 0;
        if (onStep) onStep();
      }
    } else {
      state.speed *= Math.max(0, 1 - dt * 8);
      state.idlePhase += dt * 1.9;
      const relax = Math.max(0, 1 - dt * 8);
      leftLeg.hipPivot.rotation.x *= relax;
      rightLeg.hipPivot.rotation.x *= relax;
      leftLeg.kneePivot.rotation.x *= relax;
      rightLeg.kneePivot.rotation.x *= relax;
      leftArm.shoulderPivot.rotation.x *= relax;
      rightArm.shoulderPivot.rotation.x *= relax;
      leftArm.elbowPivot.rotation.x += (-0.12 - leftArm.elbowPivot.rotation.x) * Math.min(1, dt * 6);
      rightArm.elbowPivot.rotation.x += (-0.12 - rightArm.elbowPivot.rotation.x) * Math.min(1, dt * 6);
      torso.rotation.y *= relax;
      torso.rotation.x *= relax;
      bodyGroup.position.y = Math.sin(state.idlePhase) * 0.01;
      if (mixer && !isSeated) {
        applyRestingIdlePose();
      }
    }
  }

  return {
    root,
    state,
    update,
    loadGLBFromUrl,
    loadGLBFromArrayBuffer,
    hasGLB,
    setSeatedMode,
  };
}
