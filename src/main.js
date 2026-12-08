import * as THREE from 'three';
import { createWorld, getDriveHeight, isInWater } from './world.js';
import { createFoliage } from './foliage.js';
import { createCharacter } from './character.js';
import { createVehicleFleet } from './vehicle.js';
import { createAudioController } from './audio.js';
import { createUIController } from './ui.js';

const canvas = document.getElementById('game-canvas');

// 1. Renderer — High-End Miniature Look & Strict Performance Cap
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.0));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.14;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
} else if ('encoding' in renderer && THREE.sRGBEncoding) {
  renderer.outputEncoding = THREE.sRGBEncoding;
}

// 2. Scene, Fog & Time-of-Day Lighting
const scene = new THREE.Scene();
const eveningFogColor = new THREE.Color(0xf2be8e);
const nightFogColor = new THREE.Color(0x0c1528);
const morningFogColor = new THREE.Color(0xb8d9eb);
const activeFogColor = eveningFogColor.clone();
scene.background = activeFogColor;
scene.fog = new THREE.FogExp2(activeFogColor.getHex(), 0.0019);

const hemiLight = new THREE.HemisphereLight(0xffe0b2, 0x9c5534, 0.95);
scene.add(hemiLight);

// Subtle cool atmospheric bounce fill from the Eastern Ghats sky
const bounceLight = new THREE.DirectionalLight(0x8bb8e8, 0.42);
bounceLight.position.set(60, 28, 40);
scene.add(bounceLight);

// Real-time Procedural PMREM Environment Map for realistic glossy reflections on vehicles & glass
if (THREE.PMREMGenerator) {
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    const envGeo = new THREE.SphereGeometry(20, 16, 12);
    const envMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'varying vec3 vP; void main(){ float h = clamp(vP.y*0.5+0.5,0.0,1.0); vec3 g = vec3(0.45,0.3,0.2); vec3 mid = vec3(1.0,0.72,0.44); vec3 top = vec3(0.24,0.48,0.82); vec3 c = h < 0.5 ? mix(g, mid, h*2.0) : mix(mid, top, (h-0.5)*2.0); gl_FragColor = vec4(c, 1.0); }',
    });
    envScene.add(new THREE.Mesh(envGeo, envMat));
    scene.environment = pmrem.fromScene(envScene, 0.04).texture;
    envGeo.dispose();
    envMat.dispose();
    pmrem.dispose();
  } catch (_e) {}
}

const sunLight = new THREE.DirectionalLight(0xffb86b, 2.35);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.normalBias = 0.03;
sunLight.shadow.bias = -0.0005;
const shadowExtent = 54;
sunLight.shadow.camera.left = -shadowExtent;
sunLight.shadow.camera.right = shadowExtent;
sunLight.shadow.camera.top = shadowExtent;
sunLight.shadow.camera.bottom = -shadowExtent;
sunLight.shadow.camera.near = 5;
sunLight.shadow.camera.far = 145;
scene.add(sunLight);
scene.add(sunLight.target);

// 3. Camera Setup
const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.4, 1150);

// 4. Build World, Instanced Foliage, Playable Kerala Man, Parked Vehicle Fleet & Audio
const world = createWorld(scene);
const foliage = createFoliage(scene, world.colliders);
const character = createCharacter(scene, world.colliders);
const fleet = createVehicleFleet(scene, world.colliders);
const audio = createAudioController();

// Player & Input State
const input = { up: false, down: false, left: false, right: false, drift: false, joyX: 0, joyY: 0 };
let activeVehicle = null;
let nearbyVehicle = null;
let timeOfDay = 'evening';
let headlightsOn = false;
let eveningFactor = 1;
let nightFactor = 0;
let morningFactor = 0;
let isBirdsEye = false;

// Orbit drag & zoom offsets
let orbitYawOffset = 0;
let orbitPitchOffset = 0;
let cameraZoom = 1.0;
let isDragging = false;
let camPointerId = null;
let lastPointerX = 0;
let lastPointerY = 0;

function findNearestVehicle() {
  const px = character.root.position.x;
  const pz = character.root.position.z;
  let best = null;
  let bestDist = Infinity;
  for (let i = 0; i < fleet.vehicles.length; i++) {
    const v = fleet.vehicles[i];
    const d = Math.hypot(px - v.root.position.x, pz - v.root.position.z);
    if (d <= v.radius + 3.6 && d < bestDist) {
      bestDist = d;
      best = v;
    }
  }
  return best;
}

function toggleVehicleRide() {
  audio.unlock();
  if (activeVehicle) {
    // Exit current vehicle onto left/right clear side
    const vp = activeVehicle.root.position;
    const h = activeVehicle.state.heading;
    const sideOffset = activeVehicle.radius + 1.35;
    let exitX = vp.x + Math.cos(h) * sideOffset;
    let exitZ = vp.z - Math.sin(h) * sideOffset;
    if (isInWater(exitX, exitZ)) {
      exitX = vp.x - Math.cos(h) * sideOffset;
      exitZ = vp.z + Math.sin(h) * sideOffset;
    }
    if (character.root.parent !== scene) {
      scene.add(character.root);
    }
    character.root.position.set(exitX, getDriveHeight(exitX, exitZ), exitZ);
    character.root.rotation.set(0, h, 0);
    character.state.heading = h;
    character.root.visible = true;
    character.setSeatedMode(false, null);

    activeVehicle.setOccupied(false, false);
    orbitYawOffset = 0;
    activeVehicle = null;
  } else {
    const candidate = findNearestVehicle();
    if (candidate) {
      activeVehicle = candidate;
      const useGLB = character.hasGLB();
      activeVehicle.setOccupied(true, useGLB);
      if (useGLB && activeVehicle.seatOffset) {
        activeVehicle.bodyPivot.add(character.root);
        // Position seated GLB hips cleanly on bike/scooter/auto/jeep seat
        const off = activeVehicle.seatOffset;
        character.root.position.set(off.x, off.y - 0.56, off.z);
        character.root.rotation.set(0, 0, 0);
        character.root.visible = true;
        character.setSeatedMode(true, activeVehicle.kind);
      } else {
        character.root.visible = false;
      }
      orbitYawOffset = 0;
      audio.playStartEngine(activeVehicle.kind);
    }
  }
}

const ui = createUIController({
  world,
  input,
  callbacks: {
    onFirstInteraction: () => audio.unlock(),
    onToggleTime: () => {
      audio.unlock();
      return cycleTimeOfDay();
    },
    onToggleLights: () => {
      audio.unlock();
      headlightsOn = !headlightsOn;
      return headlightsOn;
    },
    onToggleCamera: () => {
      audio.unlock();
      isBirdsEye = !isBirdsEye;
      return isBirdsEye;
    },
    onHorn: () => audio.playHorn(activeVehicle ? activeVehicle.kind : 'auto'),
    onToggleAudio: () => {
      audio.unlock();
      return audio.toggleMute();
    },
    onToggleVehicle: () => toggleVehicleRide(),
  },
});

function cycleTimeOfDay() {
  if (timeOfDay === 'evening') timeOfDay = 'night';
  else if (timeOfDay === 'night') timeOfDay = 'morning';
  else timeOfDay = 'evening';
  headlightsOn = timeOfDay === 'night';
  ui.updateLightsButton(headlightsOn);
  return timeOfDay;
}

// Keyboard Listeners
function setKey(code, pressed) {
  if (code === 'KeyW' || code === 'ArrowUp') input.up = pressed;
  if (code === 'KeyS' || code === 'ArrowDown') input.down = pressed;
  if (code === 'KeyA' || code === 'ArrowLeft') input.left = pressed;
  if (code === 'KeyD' || code === 'ArrowRight') input.right = pressed;
  if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') input.drift = pressed;
}

window.addEventListener('keydown', (e) => {
  audio.unlock();
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  setKey(e.code, true);
  if (e.repeat) return;

  if (e.code === 'KeyE' || e.code === 'KeyF') toggleVehicleRide();
  if (e.code === 'KeyH') audio.playHorn(activeVehicle ? activeVehicle.kind : 'auto');
  if (e.code === 'KeyT') {
    ui.updateTimeButton(cycleTimeOfDay());
  }
  if (e.code === 'KeyL') {
    headlightsOn = !headlightsOn;
    ui.updateLightsButton(headlightsOn);
  }
  if (e.code === 'KeyC') {
    isBirdsEye = !isBirdsEye;
    ui.updateCameraButton(isBirdsEye);
  }
  if (e.code === 'KeyM') {
    audio.toggleMute();
  }
});

window.addEventListener('keyup', (e) => setKey(e.code, false));

// Mouse Orbit Drag & Mobile Swipe-to-Look Camera (isolated by pointerId for multi-touch)
canvas.addEventListener('pointerdown', (e) => {
  audio.unlock();
  if (camPointerId !== null) return;
  camPointerId = e.pointerId;
  isDragging = true;
  lastPointerX = e.clientX;
  lastPointerY = e.clientY;
});

window.addEventListener('pointermove', (e) => {
  if (!isDragging || e.pointerId !== camPointerId) return;
  const dx = e.clientX - lastPointerX;
  const dy = e.clientY - lastPointerY;
  lastPointerX = e.clientX;
  lastPointerY = e.clientY;
  const sens = activeVehicle ? 0.0052 : 0.0036;
  orbitYawOffset -= dx * sens;
  orbitPitchOffset = Math.max(-0.22, Math.min(0.55, orbitPitchOffset + dy * (sens * 0.72)));
});

function endCamDrag(e) {
  if (e.pointerId === camPointerId) {
    isDragging = false;
    camPointerId = null;
  }
}
window.addEventListener('pointerup', endCamDrag);
window.addEventListener('pointercancel', endCamDrag);

canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    cameraZoom = Math.max(0.65, Math.min(1.85, cameraZoom + e.deltaY * 0.0008));
  },
  { passive: false }
);

// Mobile 2-finger pinch-to-zoom on canvas
let lastPinchDist = 0;
canvas.addEventListener(
  'touchmove',
  (e) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (lastPinchDist > 0) {
        cameraZoom = Math.max(0.65, Math.min(1.85, cameraZoom - (dist - lastPinchDist) * 0.003));
      }
      lastPinchDist = dist;
    }
  },
  { passive: true }
);
canvas.addEventListener('touchend', () => { lastPinchDist = 0; }, { passive: true });

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.0));
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Pre-allocated Scratch Objects (ZERO allocations inside requestAnimationFrame)
const desiredCamPos = new THREE.Vector3();
const initPos = character.root.position;
const initH = character.state.heading;
const currentCamPos = new THREE.Vector3(
  initPos.x - Math.sin(initH) * 6.8,
  initPos.y + 3.6,
  initPos.z - Math.cos(initH) * 6.8
);
const lookTarget = new THREE.Vector3();
const currentLook = new THREE.Vector3(
  initPos.x + Math.sin(initH) * 2.0,
  initPos.y + 1.65,
  initPos.z + Math.cos(initH) * 2.0
);
const sunOffset = new THREE.Vector3();
const sunDir = new THREE.Vector3();

const eveningSunColor = new THREE.Color(0xffb86b);
const nightSunColor = new THREE.Color(0x6d8fd6);
const eveningHemiSky = new THREE.Color(0xffe1b8);
const nightHemiSky = new THREE.Color(0x1f325c);
const eveningHemiGround = new THREE.Color(0xa85838);
const nightHemiGround = new THREE.Color(0x131722);
const morningSunColor = new THREE.Color(0xffd5a1);
const morningHemiSky = new THREE.Color(0xc9e6f4);
const morningHemiGround = new THREE.Color(0x829678);

function blendTimeColor(target, evening, night, morning) {
  target.setRGB(
    evening.r * eveningFactor + night.r * nightFactor + morning.r * morningFactor,
    evening.g * eveningFactor + night.g * nightFactor + morning.g * morningFactor,
    evening.b * eveningFactor + night.b * nightFactor + morning.b * morningFactor
  );
}

let lastTime = performance.now();
let elapsed = 0;

function animate(now) {
  requestAnimationFrame(animate);

  const dt = Math.min(0.05, (now - lastTime) * 0.001);
  lastTime = now;
  elapsed += dt;

  // 1. Smooth transition between Golden Evening, Starry Night, and Morning
  const timeBlend = Math.min(1, dt * 2.6);
  eveningFactor += ((timeOfDay === 'evening' ? 1 : 0) - eveningFactor) * timeBlend;
  nightFactor += ((timeOfDay === 'night' ? 1 : 0) - nightFactor) * timeBlend;
  morningFactor += ((timeOfDay === 'morning' ? 1 : 0) - morningFactor) * timeBlend;

  blendTimeColor(activeFogColor, eveningFogColor, nightFogColor, morningFogColor);
  scene.background.copy(activeFogColor);
  scene.fog.color.copy(activeFogColor);
  scene.fog.density = 0.0019 * eveningFactor + 0.0027 * nightFactor + 0.00165 * morningFactor;

  blendTimeColor(sunLight.color, eveningSunColor, nightSunColor, morningSunColor);
  sunLight.intensity = 2.35 * eveningFactor + 0.63 * nightFactor + 2.15 * morningFactor;
  blendTimeColor(hemiLight.color, eveningHemiSky, nightHemiSky, morningHemiSky);
  blendTimeColor(hemiLight.groundColor, eveningHemiGround, nightHemiGround, morningHemiGround);
  hemiLight.intensity = 0.95 * eveningFactor + 0.37 * nightFactor + 1.05 * morningFactor;
  bounceLight.intensity = 0.42 * eveningFactor + 0.14 * nightFactor + 0.5 * morningFactor;

  // 2. Update Character (if on foot) & All Parked/Driven Vehicles
  if (!activeVehicle) {
    const camFwdAngle = Math.atan2(
      currentLook.x - currentCamPos.x,
      currentLook.z - currentCamPos.z
    );
    character.update(dt, input, camFwdAngle, fleet.vehicles, () => audio.playFootstep());
    nearbyVehicle = findNearestVehicle();
    audio.updateEngine(0, null);
  } else {
    nearbyVehicle = null;
    audio.updateEngine(Math.abs(activeVehicle.state.speed), activeVehicle.kind, activeVehicle.state.isDrifting);
  }

  fleet.updateAll(dt, input, nightFactor, activeVehicle, headlightsOn);

  const focusPos = activeVehicle ? activeVehicle.root.position : character.root.position;

  // Keep tight 1024x1024 shadow frustum centered on active player/vehicle
  sunOffset.set(
    -64 * eveningFactor - 40 * nightFactor + 64 * morningFactor,
    26 * eveningFactor + 48 * nightFactor + 18 * morningFactor,
    -32
  );
  sunLight.position.copy(focusPos).add(sunOffset);
  sunLight.target.position.copy(focusPos);
  sunLight.target.updateMatrixWorld();
  sunDir.copy(sunOffset).normalize();

  world.update(elapsed, dt, eveningFactor, nightFactor, morningFactor, sunDir, activeFogColor);
  foliage.update(elapsed);

  // 3. Spring-Damped Behind-the-Back Third-Person / Bird's-Eye Camera
  const movingNow = activeVehicle
    ? Math.abs(activeVehicle.state.speed) > 2.5
    : character.state.speed > 0.5;
  if (!isDragging && movingNow && !isBirdsEye) {
    orbitYawOffset *= Math.max(0, 1 - dt * 2.0);
    orbitPitchOffset *= Math.max(0, 1 - dt * 1.4);
  }

  if (isBirdsEye) {
    const dist = 46 * cameraZoom;
    const angle = orbitYawOffset + 0.65;
    desiredCamPos.set(
      focusPos.x + Math.sin(angle) * dist * 0.68,
      focusPos.y + 38 * cameraZoom,
      focusPos.z + Math.cos(angle) * dist * 0.68
    );
    lookTarget.set(focusPos.x, focusPos.y + 0.5, focusPos.z);
  } else if (activeVehicle) {
    const yaw = activeVehicle.state.heading + orbitYawOffset;
    const dist = activeVehicle.camDist * cameraZoom;
    const height = (activeVehicle.camHeight + orbitPitchOffset * 10.0) * cameraZoom;
    desiredCamPos.set(
      focusPos.x - Math.sin(yaw) * dist,
      focusPos.y + height,
      focusPos.z - Math.cos(yaw) * dist
    );
    lookTarget.set(
      focusPos.x + Math.sin(activeVehicle.state.heading) * 2.2,
      focusPos.y + 1.5,
      focusPos.z + Math.cos(activeVehicle.state.heading) * 2.2
    );
  } else {
    const yaw = character.state.heading + orbitYawOffset;
    const dist = 6.8 * cameraZoom;
    const height = (3.6 + orbitPitchOffset * 5.5) * cameraZoom;
    desiredCamPos.set(
      focusPos.x - Math.sin(yaw) * dist,
      focusPos.y + height,
      focusPos.z - Math.cos(yaw) * dist
    );
    lookTarget.set(
      focusPos.x + Math.sin(character.state.heading) * 2.0,
      focusPos.y + 1.65,
      focusPos.z + Math.cos(character.state.heading) * 2.0
    );
  }

  const damp = 1 - Math.exp((activeVehicle ? -6.2 : -4.4) * dt);
  currentCamPos.lerp(desiredCamPos, damp);
  currentLook.lerp(lookTarget, damp * 1.3);
  camera.position.copy(currentCamPos);
  camera.lookAt(currentLook);

  // 4. Render & Update HUD
  renderer.render(scene, camera);
  ui.update(dt, {
    character,
    vehicles: fleet.vehicles,
    activeVehicle,
    nearbyVehicle,
    renderer,
  });
}

requestAnimationFrame(animate);
