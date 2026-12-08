import {
  WORLD_HALF,
  ROAD_X_COAST,
  ROAD_X_WEST,
  ROAD_X_EAST,
  ROAD_Z_NORTH,
  ROAD_Z_MID,
  ROAD_Z_SOUTH,
  MUD_Z_NORTH,
  MUD_Z_SOUTH,
  MUD_X_HILLS,
  BRIDGES,
  ROAD_PATHS,
  shorelineX,
  canalCenterX,
  canalHalfWidth,
} from './world.js';

export function createUIController({ world, input, callbacks }) {
  const speedEl = document.getElementById('speed-value');
  const gearEl = document.getElementById('gear-badge');
  const locationEl = document.getElementById('location-label');
  const perfEl = document.getElementById('perf-pill');

  const btnTime = document.getElementById('btn-time');
  const iconTime = document.getElementById('icon-time');
  const labelTime = document.getElementById('label-time');

  const btnCamera = document.getElementById('btn-camera');
  const labelCamera = document.getElementById('label-camera');

  const btnHorn = document.getElementById('btn-horn');
  const btnLights = document.getElementById('btn-lights');
  const btnLoadGlb = document.getElementById('btn-load-glb');
  const glbFileInput = document.getElementById('glb-file-input');
  const btnAudio = document.getElementById('btn-audio');
  const iconAudio = document.getElementById('icon-audio');

  const interactBtn = document.getElementById('interact-prompt');
  const interactText = document.getElementById('interact-text');

  const joystickZone = document.getElementById('joystick-zone');
  const joystickBase = document.getElementById('joystick-base');
  const joystickKnob = document.getElementById('joystick-knob');
  const mobileDriftBtn = document.getElementById('btn-mobile-drift');

  const minimapCanvas = document.getElementById('minimap-canvas');
  const mctx = minimapCanvas.getContext('2d');

  window.addEventListener(
    'touchstart',
    () => {
      document.body.classList.add('touch-mode');
    },
    { once: true, passive: true }
  );

  const mapSize = minimapCanvas.width;
  const staticMap = document.createElement('canvas');
  staticMap.width = mapSize;
  staticMap.height = mapSize;
  const sctx = staticMap.getContext('2d');

  function toMap(wx, wz) {
    return [
      ((wx + WORLD_HALF) / (WORLD_HALF * 2)) * mapSize,
      ((wz + WORLD_HALF) / (WORLD_HALF * 2)) * mapSize,
    ];
  }

  function renderStaticMinimap() {
    // Base lush green land
    sctx.fillStyle = '#2e5130';
    sctx.fillRect(0, 0, mapSize, mapSize);

    // Eastern Foothills & Mountains strip
    const [hillX] = toMap(100, 0);
    sctx.fillStyle = '#24452b';
    sctx.fillRect(hillX, 0, mapSize - hillX, mapSize);
    const [mtnX] = toMap(185, 0);
    sctx.fillStyle = '#334c54';
    sctx.fillRect(mtnX, 0, mapSize - mtnX, mapSize);

    // Northern Emerald Paddy Fields
    const [px1, py1] = toMap(-102, -184);
    const [px2, py2] = toMap(82, -80);
    sctx.fillStyle = '#4e7d2b';
    sctx.fillRect(px1, py1, px2 - px1, py2 - py1);

    // Golden Beach Sand strip
    sctx.fillStyle = '#c8ab72';
    sctx.beginPath();
    sctx.moveTo(0, 0);
    for (let z = -WORLD_HALF; z <= WORLD_HALF; z += 8) {
      const [mx, my] = toMap(shorelineX(z) + 22, z);
      sctx.lineTo(mx, my);
    }
    sctx.lineTo(0, mapSize);
    sctx.closePath();
    sctx.fill();

    // West Arabian Sea
    sctx.fillStyle = '#12536b';
    sctx.beginPath();
    sctx.moveTo(0, 0);
    for (let z = -WORLD_HALF; z <= WORLD_HALF; z += 8) {
      const [mx, my] = toMap(shorelineX(z), z);
      sctx.lineTo(mx, my);
    }
    sctx.lineTo(0, mapSize);
    sctx.closePath();
    sctx.fill();

    // Central Backwater Canal & Southern Lagoon
    sctx.fillStyle = '#1b6f75';
    sctx.beginPath();
    for (let z = -WORLD_HALF; z <= WORLD_HALF; z += 8) {
      const [mx, my] = toMap(canalCenterX(z) - canalHalfWidth(z), z);
      if (z === -WORLD_HALF) sctx.moveTo(mx, my);
      else sctx.lineTo(mx, my);
    }
    for (let z = WORLD_HALF; z >= -WORLD_HALF; z -= 8) {
      const [mx, my] = toMap(canalCenterX(z) + canalHalfWidth(z), z);
      sctx.lineTo(mx, my);
    }
    sctx.closePath();
    sctx.fill();

    // Draw winding Mud Roads (warm brown) & Asphalt Roads (slate grey) directly from ROAD_PATHS
    sctx.lineCap = 'round';
    sctx.lineJoin = 'round';
    ['mud', 'asphalt'].forEach((kind) => {
      sctx.strokeStyle = kind === 'mud' ? '#a86940' : '#7b7e85';
      sctx.lineWidth = kind === 'mud' ? 3.2 : 3.6;
      sctx.beginPath();
      for (let i = 0; i < ROAD_PATHS.length; i++) {
        const r = ROAD_PATHS[i];
        if (r.type !== kind) continue;
        const pts = r.sampled;
        for (let j = 0; j < pts.length; j++) {
          const [mx, my] = toMap(pts[j][0], pts[j][1]);
          if (j === 0) sctx.moveTo(mx, my);
          else sctx.lineTo(mx, my);
        }
      }
      sctx.stroke();
    });

    // Highlight Bridges
    sctx.strokeStyle = '#e0aa74';
    sctx.lineWidth = 4.2;
    for (let i = 0; i < BRIDGES.length; i++) {
      const b = BRIDGES[i];
      const [bx1, by1] = toMap(b.cx - b.halfSpan, b.z);
      const [bx2, by2] = toMap(b.cx + b.halfSpan, b.z);
      sctx.beginPath();
      sctx.moveTo(bx1, by1);
      sctx.lineTo(bx2, by2);
      sctx.stroke();
    }

    // Kerala houses
    sctx.fillStyle = '#c95c38';
    for (let i = 0; i < world.housesData.length; i++) {
      const h = world.housesData[i];
      const [hx, hy] = toMap(h.x, h.z);
      sctx.fillRect(hx - 2.2, hy - 2.2, 4.4, 4.4);
    }

    // Key Landmarks (Chayakada, Lighthouse, Viewpoint)
    const [cx, cy] = toMap(world.chayakadaPos.x, world.chayakadaPos.z);
    sctx.fillStyle = '#ffae34';
    sctx.beginPath();
    sctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
    sctx.fill();

    if (world.lighthousePos) {
      const [lx, ly] = toMap(world.lighthousePos.x, world.lighthousePos.z);
      sctx.fillStyle = '#ff5247';
      sctx.beginPath();
      sctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
      sctx.fill();
    }
    if (world.viewpointPos) {
      const [vx, vy] = toMap(world.viewpointPos.x, world.viewpointPos.z);
      sctx.fillStyle = '#a4f57f';
      sctx.beginPath();
      sctx.arc(vx, vy, 3.2, 0, Math.PI * 2);
      sctx.fill();
    }
  }
  renderStaticMinimap();

  btnTime.addEventListener('click', () => {
    const isNight = callbacks.onToggleTime();
    updateTimeButton(isNight);
  });

  btnCamera.addEventListener('click', () => {
    const isBirdsEye = callbacks.onToggleCamera();
    updateCameraButton(isBirdsEye);
  });

  btnHorn.addEventListener('click', () => {
    callbacks.onHorn();
  });

  if (btnLights) {
    btnLights.addEventListener('click', () => {
      const on = callbacks.onToggleLights();
      updateLightsButton(on);
    });
  }

  if (btnLoadGlb && glbFileInput) {
    btnLoadGlb.addEventListener('click', () => glbFileInput.click());
    glbFileInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (callbacks.onLoadGLB && reader.result) {
          callbacks.onLoadGLB(reader.result);
          btnLoadGlb.classList.add('active');
        }
      };
      reader.readAsArrayBuffer(file);
    });
  }

  btnAudio.addEventListener('click', () => {
    const isMuted = callbacks.onToggleAudio();
    iconAudio.textContent = isMuted ? '🔇' : '🔊';
    btnAudio.classList.toggle('active', isMuted);
  });

  interactBtn.addEventListener('click', () => {
    callbacks.onToggleVehicle();
  });

  // Mobile Virtual Swipe Joystick
  let joyPointerId = null;
  let joyCenterX = 0;
  let joyCenterY = 0;
  const maxJoyRadius = 42;

  function resetJoystick() {
    joyPointerId = null;
    input.joyX = 0;
    input.joyY = 0;
    joystickBase.classList.remove('active');
    joystickKnob.style.transform = 'translate3d(0px, 0px, 0px)';
  }

  joystickZone.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    callbacks.onFirstInteraction();
    joyPointerId = e.pointerId;
    if (joystickZone.setPointerCapture) {
      try { joystickZone.setPointerCapture(e.pointerId); } catch (_e) {}
    }
    const rect = joystickBase.getBoundingClientRect();
    joyCenterX = rect.left + rect.width * 0.5;
    joyCenterY = rect.top + rect.height * 0.5;
    joystickBase.classList.add('active');
    updateJoystickFromPointer(e.clientX, e.clientY);
  });

  function updateJoystickFromPointer(clientX, clientY) {
    let dx = clientX - joyCenterX;
    let dy = clientY - joyCenterY;
    const dist = Math.hypot(dx, dy);
    if (dist > maxJoyRadius) {
      dx = (dx / dist) * maxJoyRadius;
      dy = (dy / dist) * maxJoyRadius;
    }
    input.joyX = dx / maxJoyRadius;
    input.joyY = dy / maxJoyRadius;
    joystickKnob.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0px)`;
  }

  joystickZone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joyPointerId) return;
    e.preventDefault();
    e.stopPropagation();
    updateJoystickFromPointer(e.clientX, e.clientY);
  });

  joystickZone.addEventListener('pointerup', (e) => {
    if (e.pointerId === joyPointerId) resetJoystick();
  });
  joystickZone.addEventListener('pointercancel', (e) => {
    if (e.pointerId === joyPointerId) resetJoystick();
  });

  if (mobileDriftBtn) {
    const down = (e) => {
      e.preventDefault();
      e.stopPropagation();
      callbacks.onFirstInteraction();
      input.drift = true;
      mobileDriftBtn.classList.add('pressed');
    };
    const up = (e) => {
      e.preventDefault();
      input.drift = false;
      mobileDriftBtn.classList.remove('pressed');
    };
    mobileDriftBtn.addEventListener('pointerdown', down);
    mobileDriftBtn.addEventListener('pointerup', up);
    mobileDriftBtn.addEventListener('pointerleave', up);
    mobileDriftBtn.addEventListener('pointercancel', up);
  }

  function updateTimeButton(isNight) {
    iconTime.textContent = isNight ? '☾' : '☀';
    labelTime.textContent = isNight ? 'Starry Night' : 'Golden Evening';
    btnTime.classList.toggle('active', isNight);
  }

  function updateCameraButton(isBirdsEye) {
    labelCamera.textContent = isBirdsEye ? "Bird's-Eye" : 'Follow';
    btnCamera.classList.toggle('active', isBirdsEye);
  }

  function updateLightsButton(isOn) {
    if (btnLights) btnLights.classList.toggle('active', !!isOn);
  }

  function getZoneLabel(x, z) {
    if (world.lighthousePos && Math.hypot(x - world.lighthousePos.x, z - world.lighthousePos.z) < 28) {
      return 'Arabian Sea Lighthouse';
    }
    if (world.viewpointPos && Math.hypot(x - world.viewpointPos.x, z - world.viewpointPos.z) < 28) {
      return 'Western Ghats Viewpoint';
    }
    if (Math.hypot(x - world.chayakadaPos.x, z - world.chayakadaPos.z) < 16) {
      return "Kuttan's Chayakada";
    }
    if (x < -112) return 'Arabian Sea Coastline';
    if (x > 105) return 'Western Ghats Foothills';
    if (z < -85) return 'North Paddy Mud Track';
    if (z > 85) return 'South Lagoon & Spice Estate';
    if (Math.abs(z) < 9 && Math.abs(x - BRIDGES[0].cx) < BRIDGES[0].halfSpan + 3) {
      return 'Arched Backwater Bridge';
    }
    return 'MiniKerala Upgraded';
  }

  let perfTimer = 0;
  let frameCount = 0;

  function update(dt, { character, vehicles, activeVehicle, nearbyVehicle, renderer }) {
    const targetObj = activeVehicle ? activeVehicle.root : character.root;
    const px = targetObj.position.x;
    const pz = targetObj.position.z;
    const heading = activeVehicle ? activeVehicle.state.heading : character.state.heading;
    const rawSpeed = activeVehicle ? activeVehicle.state.speed : character.state.speed;
    const kmh = Math.round(Math.abs(rawSpeed) * (activeVehicle ? 2.6 : 1.5));

    speedEl.textContent = kmh;

    if (activeVehicle) {
      if (activeVehicle.state.isDrifting) gearEl.textContent = 'DRIFT';
      else if (activeVehicle.state.speed < -0.5) gearEl.textContent = 'R';
      else if (kmh === 0) gearEl.textContent = 'N';
      else gearEl.textContent = 'D';
      locationEl.textContent = `${activeVehicle.name} • ${getZoneLabel(px, pz)}`;

      interactBtn.classList.remove('hidden');
      interactText.textContent = `Exit ${activeVehicle.name}`;
      if (mobileDriftBtn) mobileDriftBtn.textContent = 'DRIFT';
    } else {
      gearEl.textContent = character.state.isRunning ? 'RUN' : 'WALK';
      locationEl.textContent = `On Foot • ${getZoneLabel(px, pz)}`;
      if (mobileDriftBtn) mobileDriftBtn.textContent = 'SPRINT';

      if (nearbyVehicle) {
        interactBtn.classList.remove('hidden');
        interactText.textContent = `Ride ${nearbyVehicle.name}`;
      } else {
        interactBtn.classList.add('hidden');
      }
    }

    mctx.drawImage(staticMap, 0, 0);

    const [bx, by] = toMap(world.vallam.position.x, world.vallam.position.z);
    mctx.fillStyle = '#ffe599';
    mctx.fillRect(bx - 1.5, by - 3, 3, 6);

    for (let i = 0; i < vehicles.length; i++) {
      const v = vehicles[i];
      if (v === activeVehicle) continue;
      const [vx, vy] = toMap(v.root.position.x, v.root.position.z);
      mctx.fillStyle = v.colorHex;
      mctx.strokeStyle = '#141414';
      mctx.lineWidth = 1.0;
      mctx.beginPath();
      mctx.arc(vx, vy, v.kind === 'bus' || v.kind === 'privatebus' ? 3.4 : 2.5, 0, Math.PI * 2);
      mctx.fill();
      mctx.stroke();
    }

    const [mx, my] = toMap(px, pz);
    mctx.save();
    mctx.translate(mx, my);
    mctx.rotate(-heading + Math.PI);
    mctx.fillStyle = activeVehicle ? activeVehicle.colorHex : '#5ef2ff';
    mctx.strokeStyle = '#141210';
    mctx.lineWidth = 1.5;
    mctx.beginPath();
    mctx.moveTo(0, -6.0);
    mctx.lineTo(4.4, 4.8);
    mctx.lineTo(0, 2.4);
    mctx.lineTo(-4.4, 4.8);
    mctx.closePath();
    mctx.fill();
    mctx.stroke();
    mctx.restore();

    frameCount++;
    perfTimer += dt;
    if (perfTimer >= 0.5) {
      const fps = Math.round(frameCount / perfTimer);
      const calls = renderer.info.render.calls;
      perfEl.textContent = `${fps} FPS • ${calls} draws`;
      frameCount = 0;
      perfTimer = 0;
    }
  }

  return {
    update,
    updateTimeButton,
    updateCameraButton,
    updateLightsButton,
  };
}
