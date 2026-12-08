import * as THREE from 'three';

// Exact same 440m x 440m Kerala geographical layout, upgraded with high-res PBR maps,
// atmospheric FBM cloud sky dome, sparkling multi-octave ocean shader & rich Kerala architecture
export const WORLD_HALF = 220;
export const WATER_LEVEL = -0.35;

export const ROAD_X_COAST = -122;
export const ROAD_X_WEST = -38;
export const ROAD_X_EAST = 46;
export const ROAD_Z_NORTH = -56;
export const ROAD_Z_MID = 0;
export const ROAD_Z_SOUTH = 56;
export const ROAD_WIDTH = 7.4;

export const MUD_Z_NORTH = -132;
export const MUD_Z_SOUTH = 132;
export const MUD_X_HILLS = 144;
export const MUD_WIDTH = 6.2;

export function shorelineX(z) {
  return -148 + Math.sin(z * 0.018) * 14 + Math.cos(z * 0.009) * 7;
}

export function canalCenterX(z) {
  return Math.sin(z * 0.022) * 17 + Math.cos(z * 0.011) * 6;
}

export function canalHalfWidth(z) {
  const base = 11.5 + Math.sin(z * 0.032 + 0.8) * 2.4;
  const lagoon = z > 105 ? Math.min(12, (z - 105) * 0.16) : 0;
  return base + lagoon;
}

function makeBridgeDef(z, height, extraSpan, isMud = false) {
  const cx = canalCenterX(z);
  const hw = canalHalfWidth(z) + extraSpan;
  return { z, cx, halfSpan: hw, height, halfWidth: (isMud ? MUD_WIDTH : ROAD_WIDTH) * 0.54, isMud };
}

export const BRIDGES = [
  makeBridgeDef(ROAD_Z_MID, 3.1, 6.0, false),
  makeBridgeDef(ROAD_Z_NORTH, 2.4, 5.2, false),
  makeBridgeDef(ROAD_Z_SOUTH, 2.4, 5.2, false),
  makeBridgeDef(MUD_Z_NORTH, 2.2, 5.0, true),
  makeBridgeDef(MUD_Z_SOUTH, 2.5, 5.5, true),
];

export function getBridgeElevation(x, z) {
  for (let i = 0; i < BRIDGES.length; i++) {
    const b = BRIDGES[i];
    if (Math.abs(z - b.z) <= b.halfWidth + 0.6) {
      const dx = Math.abs(x - b.cx);
      if (dx <= b.halfSpan) {
        const t = dx / b.halfSpan;
        return b.height * 0.5 * (1 + Math.cos(t * Math.PI));
      }
    }
  }
  return 0;
}

export function isOnBridge(x, z) {
  for (let i = 0; i < BRIDGES.length; i++) {
    const b = BRIDGES[i];
    if (Math.abs(z - b.z) <= b.halfWidth && Math.abs(x - b.cx) <= b.halfSpan) {
      return true;
    }
  }
  return false;
}

export function getHillHeight(x, z) {
  if (x <= 96) return 0;
  const t = Math.min(1, (x - 96) / 118);
  const smooth = t * t * (3 - 2 * t);
  const undulation = (Math.sin(z * 0.024) * 0.5 + Math.cos(x * 0.031 + z * 0.015) * 0.5) * 3.4 * smooth;
  const vpDist = Math.hypot(x - 154, z + 32);
  const vpFlat = vpDist < 22 ? Math.max(0, 1 - vpDist / 22) : 0;
  const raw = smooth * 14.5 + undulation;
  return raw * (1 - vpFlat * 0.35) + vpFlat * 2.8;
}

export function getTerrainHeight(x, z) {
  const shore = shorelineX(z);
  if (x < shore + 16) {
    const t = Math.max(0, Math.min(1, (x - (shore - 10)) / 26));
    const smooth = t * t * (3 - 2 * t);
    return -2.8 + smooth * 2.8;
  }

  const cx = canalCenterX(z);
  const hw = canalHalfWidth(z);
  const distCanal = Math.abs(x - cx);
  if (distCanal < hw + 5.5) {
    const t = Math.max(0, Math.min(1, (distCanal - (hw - 2.5)) / 8.0));
    const smooth = t * t * (3 - 2 * t);
    return -2.2 + smooth * 2.2;
  }

  if (x > 96) return getHillHeight(x, z);

  if (z < -78 && z > -188 && x > -106 && x < 84 && distCanal > hw + 9) {
    return -0.14;
  }

  return 0;
}

export function getDriveHeight(x, z) {
  const bridgeY = getBridgeElevation(x, z);
  if (bridgeY > 0.01) return bridgeY;
  if (Math.abs(z - 24) < 2.6 && x <= shorelineX(24) + 6 && x >= shorelineX(24) - 24) {
    return 0.85;
  }
  return Math.max(0, getTerrainHeight(x, z));
}

export function isInWater(x, z) {
  if (isOnBridge(x, z)) return false;
  if (Math.abs(z - 24) < 2.4 && x <= shorelineX(24) + 6 && x >= shorelineX(24) - 23) {
    return false;
  }
  if (x < shorelineX(z) + 1.2) return true;
  const cx = canalCenterX(z);
  const hw = canalHalfWidth(z);
  return Math.abs(x - cx) < hw - 0.6;
}

// Organic winding Kerala road splines (Asphalt & Red-Earth Mud Roads with natural twists and turns!)
function sampleSpline2D(pts, stepsPerSeg = 10) {
  const vecs = pts.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(vecs, false, 'centripetal', 0.5);
  const total = Math.max(8, (pts.length - 1) * stepsPerSeg);
  return curve.getPoints(total).map((v) => [v.x, v.z]);
}

const RAW_ROAD_DEFS = [
  {
    type: 'asphalt',
    width: ROAD_WIDTH,
    pts: [
      [-118, -148], [-126, -110], [-114, -68], [-126, -24],
      [-116, 18], [-128, 62], [-114, 104], [-122, 146],
    ],
  },
  {
    type: 'asphalt',
    width: ROAD_WIDTH,
    pts: [
      [-48, -138], [-34, -96], [-44, -56], [-32, -22],
      [-40, 0], [-30, 28], [-44, 58], [-34, 98], [-48, 138],
    ],
  },
  {
    type: 'asphalt',
    width: ROAD_WIDTH,
    pts: [
      [54, -136], [42, -96], [52, -56], [40, -22],
      [48, 0], [38, 28], [52, 58], [42, 98], [56, 136],
    ],
  },
  {
    type: 'asphalt',
    width: ROAD_WIDTH,
    pts: [
      [-122, -4], [-94, 10], [-66, -8], [-40, 0],
      [-12, 0], [24, 0], [48, 0],
    ],
  },
  {
    type: 'asphalt',
    width: ROAD_WIDTH,
    pts: [
      [-44, -56], [-31, -56], [4, -56], [28, -64], [52, -56],
    ],
  },
  {
    type: 'asphalt',
    width: ROAD_WIDTH,
    pts: [
      [-44, 58], [-14, 66], [6, 56], [38, 56], [52, 58],
    ],
  },
  {
    type: 'mud',
    width: MUD_WIDTH,
    pts: [
      [-120, -136], [-86, -122], [-48, -138], [-28, -132],
      [6, -132], [54, -136], [96, -122], [134, -136],
    ],
  },
  {
    type: 'mud',
    width: MUD_WIDTH,
    pts: [
      [-120, 136], [-84, 148], [-48, 138], [-12, 132],
      [34, 132], [56, 136], [98, 146], [138, 132],
    ],
  },
  {
    type: 'mud',
    width: MUD_WIDTH,
    pts: [
      [134, -136], [154, -96], [132, -62], [150, -32],
      [130, 8], [152, 48], [132, 92], [138, 132],
    ],
  },
  {
    type: 'mud',
    width: MUD_WIDTH,
    pts: [
      [48, 0], [76, -12], [104, 14], [130, 8],
    ],
  },
];

export const ROAD_PATHS = RAW_ROAD_DEFS.map((r) => ({
  type: r.type,
  width: r.width,
  sampled: sampleSpline2D(r.pts, 10),
}));

function pointToSegDistSq(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 0.0001) return (px - ax) * (px - ax) + (pz - az) * (pz - az);
  let t = ((px - ax) * dx + (pz - az) * dz) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx;
  const cz = az + t * dz;
  return (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
}

export function isOnRoad(x, z, margin = 0) {
  for (let i = 0; i < ROAD_PATHS.length; i++) {
    const r = ROAD_PATHS[i];
    const hw = r.width * 0.5 + margin;
    const hwSq = hw * hw;
    const pts = r.sampled;
    for (let j = 0; j < pts.length - 1; j++) {
      if (pointToSegDistSq(x, z, pts[j][0], pts[j][1], pts[j + 1][0], pts[j + 1][1]) <= hwSq) {
        return true;
      }
    }
  }
  return false;
}

function setSRGB(tex) {
  if ('colorSpace' in tex && THREE.SRGBColorSpace) {
    tex.colorSpace = THREE.SRGBColorSpace;
  } else if ('encoding' in tex && THREE.sRGBEncoding) {
    tex.encoding = THREE.sRGBEncoding;
  }
  return tex;
}

// High-resolution 512x512 procedural PBR maps (Diffuse + Bump + Roughness)
export function createProceduralTextures() {
  // 1. Tactile Terrain Detail + Bump Map (512x512)
  const tCan = document.createElement('canvas');
  const tbCan = document.createElement('canvas');
  tCan.width = tbCan.width = 512;
  tCan.height = tbCan.height = 512;
  const tctx = tCan.getContext('2d');
  const tbctx = tbCan.getContext('2d');
  tctx.fillStyle = '#d8d8d8';
  tctx.fillRect(0, 0, 512, 512);
  tbctx.fillStyle = '#808080';
  tbctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const w = 1.5 + Math.random() * 4.5;
    const h = 1.5 + Math.random() * 5.0;
    const v = 188 + ((Math.random() * 62) | 0);
    tctx.fillStyle = `rgb(${v},${v},${v})`;
    tctx.fillRect(x, y, w, h);
    const bv = 95 + ((Math.random() * 110) | 0);
    tbctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    tbctx.fillRect(x, y, w, h);
  }
  const terrainTex = setSRGB(new THREE.CanvasTexture(tCan));
  const terrainBump = new THREE.CanvasTexture(tbCan);
  terrainTex.wrapS = terrainTex.wrapT = terrainBump.wrapS = terrainBump.wrapT = THREE.RepeatWrapping;
  terrainTex.repeat.set(44, 44);
  terrainBump.repeat.set(44, 44);

  // 2. Porous Kerala Laterite Stone Wall + Deep Mortar Bump Map (512x512)
  const lCan = document.createElement('canvas');
  const lbCan = document.createElement('canvas');
  lCan.width = lbCan.width = 512;
  lCan.height = lbCan.height = 512;
  const lctx = lCan.getContext('2d');
  const lbctx = lbCan.getContext('2d');
  lctx.fillStyle = '#6e4736';
  lctx.fillRect(0, 0, 512, 512);
  lbctx.fillStyle = '#252525';
  lbctx.fillRect(0, 0, 512, 512);
  const rows = 8;
  const rowH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * 64;
    for (let c = -1; c < 5; c++) {
      const bx = c * 128 + off;
      const by = r * rowH;
      const red = 135 + ((Math.random() * 38) | 0);
      const grn = 58 + ((Math.random() * 22) | 0);
      const blu = 36 + ((Math.random() * 14) | 0);
      lctx.fillStyle = `rgb(${red},${grn},${blu})`;
      lctx.fillRect(bx + 3, by + 3, 122, rowH - 6);
      lbctx.fillStyle = '#c8c8c8';
      lbctx.fillRect(bx + 4, by + 4, 120, rowH - 8);
      for (let p = 0; p < 55; p++) {
        const px = bx + 6 + Math.random() * 112;
        const py = by + 6 + Math.random() * (rowH - 12);
        const dark = p % 3 !== 0;
        lctx.fillStyle = dark ? 'rgba(42,16,8,0.42)' : 'rgba(215,134,90,0.28)';
        lctx.fillRect(px, py, 3 + Math.random() * 4, 2 + Math.random() * 3);
        lbctx.fillStyle = dark ? '#4a4a4a' : '#e6e6e6';
        lbctx.fillRect(px, py, 3, 3);
      }
    }
  }
  const lateriteTex = setSRGB(new THREE.CanvasTexture(lCan));
  const lateriteBump = new THREE.CanvasTexture(lbCan);
  lateriteTex.wrapS = lateriteTex.wrapT = lateriteBump.wrapS = lateriteBump.wrapT = THREE.RepeatWrapping;
  lateriteTex.repeat.set(2, 1.2);
  lateriteBump.repeat.set(2, 1.2);

  // 3. Weathered Mangalore Terracotta Roof Tiles + Scalloped Bump Map (512x512)
  const rCan = document.createElement('canvas');
  const rbCan = document.createElement('canvas');
  rCan.width = rbCan.width = 512;
  rCan.height = rbCan.height = 512;
  const rctx = rCan.getContext('2d');
  const rbctx = rbCan.getContext('2d');
  rctx.fillStyle = '#9c3a20';
  rctx.fillRect(0, 0, 512, 512);
  rbctx.fillStyle = '#303030';
  rbctx.fillRect(0, 0, 512, 512);
  const tRows = 12;
  const tCols = 10;
  const th = 512 / tRows;
  const tw = 512 / tCols;
  for (let r = 0; r < tRows; r++) {
    for (let c = 0; c < tCols; c++) {
      const x = c * tw;
      const y = r * th;
      const moss = Math.random() < 0.08;
      const red = moss ? 96 : 162 + ((Math.random() * 38) | 0);
      const grn = moss ? 92 : 62 + ((Math.random() * 20) | 0);
      const blu = moss ? 44 : 34 + ((Math.random() * 14) | 0);
      const grad = rctx.createLinearGradient(x, y, x + tw, y);
      grad.addColorStop(0, `rgb(${red - 24},${Math.max(0, grn - 14)},${Math.max(0, blu - 8)})`);
      grad.addColorStop(0.5, `rgb(${red + 18},${grn + 14},${blu + 8})`);
      grad.addColorStop(1, `rgb(${red - 28},${Math.max(0, grn - 16)},${Math.max(0, blu - 10)})`);
      rctx.fillStyle = grad;
      rctx.fillRect(x + 1, y + 1, tw - 2, th - 2);
      rctx.fillStyle = 'rgba(42,12,6,0.45)';
      rctx.fillRect(x, y + th - 5, tw, 5);

      const bgrad = rbctx.createLinearGradient(x, y, x + tw, y);
      bgrad.addColorStop(0, '#505050');
      bgrad.addColorStop(0.5, '#f0f0f0');
      bgrad.addColorStop(1, '#484848');
      rbctx.fillStyle = bgrad;
      rbctx.fillRect(x + 1, y + 2, tw - 2, th - 6);
    }
  }
  const roofTex = setSRGB(new THREE.CanvasTexture(rCan));
  const roofBump = new THREE.CanvasTexture(rbCan);
  roofTex.wrapS = roofTex.wrapT = roofBump.wrapS = roofBump.wrapT = THREE.RepeatWrapping;
  roofTex.repeat.set(3, 2);
  roofBump.repeat.set(3, 2);

  // 4. Realistic Asphalt Road + Roughness Map (subtle worn tire shine & damp patches)
  const aCan = document.createElement('canvas');
  const arCan = document.createElement('canvas');
  aCan.width = arCan.width = 512;
  aCan.height = arCan.height = 512;
  const actx = aCan.getContext('2d');
  const arctx = arCan.getContext('2d');
  actx.fillStyle = '#333539';
  actx.fillRect(0, 0, 512, 512);
  arctx.fillStyle = '#cfcfcf';
  arctx.fillRect(0, 0, 512, 512);
  // Slightly smoother worn tire tracks catch golden sunlight!
  arctx.fillStyle = '#8e8e8e';
  arctx.fillRect(110, 0, 74, 512);
  arctx.fillRect(328, 0, 74, 512);
  for (let i = 0; i < 11000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 38 + ((Math.random() * 38) | 0);
    actx.fillStyle = `rgb(${v},${v},${v + 2})`;
    actx.fillRect(x, y, 2, 2);
  }
  // Dusty terracotta shoulder edges
  actx.fillStyle = 'rgba(155, 108, 66, 0.55)';
  actx.fillRect(0, 0, 22, 512);
  actx.fillRect(490, 0, 22, 512);
  // Crisp white edge lines & worn center yellow dashes
  actx.fillStyle = 'rgba(236, 232, 220, 0.58)';
  actx.fillRect(28, 0, 6, 512);
  actx.fillRect(478, 0, 6, 512);
  actx.fillStyle = 'rgba(248, 220, 130, 0.8)';
  for (let y = 18; y < 512; y += 96) {
    actx.fillRect(250, y, 12, 50);
  }
  const roadTex = setSRGB(new THREE.CanvasTexture(aCan));
  const roadRough = new THREE.CanvasTexture(arCan);
  roadTex.wrapS = roadTex.wrapT = roadRough.wrapS = roadRough.wrapT = THREE.RepeatWrapping;

  // 5. Realistic Kerala Red-Earth Laterite Mud Road + Bump Map (512x512)
  const mCan = document.createElement('canvas');
  const mbCan = document.createElement('canvas');
  mCan.width = mbCan.width = 512;
  mCan.height = mbCan.height = 512;
  const mctx = mCan.getContext('2d');
  const mbctx = mbCan.getContext('2d');
  mctx.fillStyle = '#995732';
  mctx.fillRect(0, 0, 512, 512);
  mbctx.fillStyle = '#969696';
  mbctx.fillRect(0, 0, 512, 512);
  mctx.fillStyle = 'rgba(72, 108, 44, 0.55)';
  mctx.fillRect(0, 0, 34, 512);
  mctx.fillRect(478, 0, 34, 512);
  // Recessed wheel ruts
  mctx.fillStyle = 'rgba(112, 58, 28, 0.52)';
  mctx.fillRect(114, 0, 76, 512);
  mctx.fillRect(322, 0, 76, 512);
  mbctx.fillStyle = '#555555';
  mbctx.fillRect(118, 0, 68, 512);
  mbctx.fillRect(326, 0, 68, 512);
  for (let i = 0; i < 9500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const pick = Math.random();
    mctx.fillStyle = pick < 0.4 ? '#b66e42' : pick < 0.75 ? '#7c4122' : '#cf925d';
    mctx.fillRect(x, y, 2 + Math.random() * 4, 2 + Math.random() * 3);
    mbctx.fillStyle = pick < 0.5 ? '#c6c6c6' : '#585858';
    mbctx.fillRect(x, y, 3, 3);
  }
  const mudTex = setSRGB(new THREE.CanvasTexture(mCan));
  const mudBump = new THREE.CanvasTexture(mbCan);
  mudTex.wrapS = mudTex.wrapT = mudBump.wrapS = mudBump.wrapT = THREE.RepeatWrapping;

  // 6. Chayakada Signboard
  const signCanvas = document.createElement('canvas');
  signCanvas.width = 512;
  signCanvas.height = 128;
  const sctx = signCanvas.getContext('2d');
  sctx.fillStyle = '#184b34';
  sctx.fillRect(0, 0, 512, 128);
  sctx.strokeStyle = '#f6c85f';
  sctx.lineWidth = 8;
  sctx.strokeRect(8, 8, 496, 112);
  sctx.fillStyle = '#ffe596';
  sctx.font = 'bold 42px Georgia, serif';
  sctx.textAlign = 'center';
  sctx.fillText('CHAYAKADA', 256, 62);
  sctx.fillStyle = '#fff5dc';
  sctx.font = 'bold 21px sans-serif';
  sctx.fillText('HOT CHAYA  •  PAZHAMPORI  •  BONDA', 256, 98);
  const signTex = setSRGB(new THREE.CanvasTexture(signCanvas));

  return {
    terrainTex, terrainBump,
    lateriteTex, lateriteBump,
    roofTex, roofBump,
    roadTex, roadRough,
    mudTex, mudBump,
    signTex,
  };
}

// Atmospheric Scattering Sky Dome with Animated Golden-Hour FBM Clouds + Sun/Moon Disc (1 draw call!)
function createSkyDome() {
  const skyMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uEvening: { value: 1 },
      uNight: { value: 0 },
      uMorning: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.78, 0.24, -0.35).normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uEvening;
      uniform float uNight;
      uniform float uMorning;
      uniform vec3 uSunDir;
      varying vec3 vDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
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
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.04 + vec2(17.3, 9.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);

        // Day Golden-Hour Kerala sky gradient
        vec3 dayZenith = vec3(0.22, 0.45, 0.78);
        vec3 dayMid = vec3(0.76, 0.65, 0.58);
        vec3 dayHorizon = vec3(0.98, 0.68, 0.42);
        vec3 daySky = mix(dayHorizon, dayMid, smoothstep(0.0, 0.26, h));
        daySky = mix(daySky, dayZenith, smoothstep(0.22, 0.82, h));

        vec3 morningZenith = vec3(0.28, 0.58, 0.84);
        vec3 morningMid = vec3(0.68, 0.82, 0.91);
        vec3 morningHorizon = vec3(0.98, 0.78, 0.61);
        vec3 morningSky = mix(morningHorizon, morningMid, smoothstep(0.0, 0.26, h));
        morningSky = mix(morningSky, morningZenith, smoothstep(0.22, 0.82, h));

        // Starry Night Kerala sky gradient
        vec3 nightZenith = vec3(0.02, 0.04, 0.11);
        vec3 nightHorizon = vec3(0.08, 0.13, 0.24);
        vec3 nightSky = mix(nightHorizon, nightZenith, smoothstep(0.0, 0.65, h));

        vec3 sky = daySky * uEvening + nightSky * uNight + morningSky * uMorning;

        // Sun / Moon disc & Mie atmospheric halo
        vec3 sunDir = normalize(uSunDir);
        float sunAmt = max(dot(d, sunDir), 0.0);
        vec3 sunHaloCol = vec3(1.0, 0.64, 0.28) * uEvening
          + vec3(0.55, 0.72, 1.0) * uNight
          + vec3(1.0, 0.78, 0.52) * uMorning;
        vec3 sunDiscCol = vec3(1.0, 0.94, 0.78) * uEvening
          + vec3(0.88, 0.94, 1.0) * uNight
          + vec3(1.0, 0.96, 0.82) * uMorning;
        sky += sunHaloCol * pow(sunAmt, 8.0) * (0.65 * uEvening + 0.25 * uNight + 0.68 * uMorning);
        sky += sunDiscCol * smoothstep(0.9982, 0.9994, sunAmt) * (1.4 * uEvening + 0.95 * uNight + 1.35 * uMorning);

        // Animated FBM clouds lit with golden sunset rim-light
        if (d.y > 0.03) {
          vec2 uv = d.xz / (d.y + 0.18) * 1.45 + vec2(uTime * 0.012, uTime * 0.005);
          float c = fbm(uv);
          float cloudMask = smoothstep(0.47, 0.74, c) * smoothstep(0.03, 0.22, d.y);
          vec3 cloudLit = vec3(1.0, 0.84, 0.64) * uEvening
            + vec3(0.18, 0.24, 0.36) * uNight
            + vec3(0.84, 0.9, 0.96) * uMorning;
          vec3 cloudShadow = vec3(0.68, 0.52, 0.48) * uEvening
            + vec3(0.08, 0.11, 0.18) * uNight
            + vec3(0.52, 0.62, 0.7) * uMorning;
          float rim = pow(sunAmt, 3.0) * 0.65;
          vec3 cloudCol = mix(cloudShadow, cloudLit, clamp(0.45 + rim + c * 0.35, 0.0, 1.0));
          sky = mix(sky, cloudCol, cloudMask * (0.72 * uEvening + 0.38 * uNight + 0.72 * uMorning));
        }

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });

  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(980, 32, 20), skyMat);
  return { skyMesh, skyMat };
}

// Upgraded Multi-Octave Sparkling Arabian Sea & Backwater Shader with Shore Foam
function createWaterMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.78, 0.24, -0.35).normalize() },
      uSunColor: { value: new THREE.Color(0xffbd6b) },
      uDeepColor: { value: new THREE.Color(0x07344a) },
      uShallowColor: { value: new THREE.Color(0x1f877d) },
      uSkyColor: { value: new THREE.Color(0xf7b886) },
      uFogColor: { value: new THREE.Color(0xebae7c) },
      uFogDensity: { value: 0.0019 },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vWave;
      void main() {
        vec3 pos = position;
        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        float seaBoost = smoothstep(-112.0, -175.0, worldPos.x);
        float amp = mix(0.85, 2.5, seaBoost);

        float w1 = sin(worldPos.z * 0.13 + worldPos.x * 0.09 + uTime * 1.45) * 0.14 * amp;
        float w2 = cos(worldPos.x * 0.21 - uTime * 1.18 + worldPos.z * 0.11) * 0.10 * amp;
        float w3 = sin((worldPos.x - worldPos.z) * 0.36 + uTime * 2.15) * 0.05 * amp;
        float h = w1 + w2 + w3;
        pos.y += h;
        vWave = h;

        float dx = 0.09 * cos(worldPos.z * 0.13 + worldPos.x * 0.09 + uTime * 1.45) * 0.14 * amp
                   - 0.21 * sin(worldPos.x * 0.21 - uTime * 1.18 + worldPos.z * 0.11) * 0.10 * amp;
        float dz = 0.13 * cos(worldPos.z * 0.13 + worldPos.x * 0.09 + uTime * 1.45) * 0.14 * amp
                   - 0.11 * sin(worldPos.x * 0.21 - uTime * 1.18 + worldPos.z * 0.11) * 0.10 * amp;
        vNormal = normalize(vec3(-dx * 1.9, 1.0, -dz * 1.9));

        vec4 finalWorld = modelMatrix * vec4(pos, 1.0);
        vWorldPos = finalWorld.xyz;
        gl_Position = projectionMatrix * viewMatrix * finalWorld;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uSkyColor;
      uniform vec3 uFogColor;
      uniform float uFogDensity;
      varying vec3 vWorldPos;
      varying vec3 vNormal;
      varying float vWave;

      void main() {
        // High-frequency procedural capillary micro-ripples for crisp sun glitter
        float r1 = sin(vWorldPos.x * 1.7 + uTime * 2.4) * cos(vWorldPos.z * 1.9 - uTime * 1.9);
        float r2 = sin((vWorldPos.x + vWorldPos.z) * 2.8 - uTime * 3.1);
        vec3 rippleN = vec3(r1 * 0.08 + r2 * 0.05, 1.0, r2 * 0.08 - r1 * 0.05);
        vec3 N = normalize(vNormal + rippleN * 0.42);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 L = normalize(uSunDir);
        vec3 H = normalize(L + V);

        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
        float seaMix = smoothstep(-115.0, -240.0, vWorldPos.x);
        float crest = smoothstep(-0.22, 0.34, vWave);
        vec3 shallow = mix(uShallowColor, uDeepColor * 1.25, seaMix * 0.72);
        vec3 base = mix(uDeepColor, shallow, 0.32 + crest * 0.48);
        vec3 color = mix(base, uSkyColor, clamp(fresnel * 0.78, 0.0, 0.88));

        // Animated shoreline surf foam along the Arabian Sea beach
        float shoreX = -148.0 + sin(vWorldPos.z * 0.018) * 14.0 + cos(vWorldPos.z * 0.009) * 7.0;
        float distShore = abs(vWorldPos.x - shoreX);
        float foamWave = sin(distShore * 0.9 - uTime * 2.4 + r1 * 1.6);
        float shoreFoam = exp(-pow(distShore * 0.14, 2.0)) * smoothstep(0.15, 0.75, foamWave);
        color = mix(color, vec3(0.95, 0.93, 0.88), shoreFoam * 0.65);

        // Sparkling golden sun / silver moon path across the water
        float tightSpec = pow(max(dot(N, H), 0.0), 140.0);
        float broadSpec = pow(max(dot(N, H), 0.0), 16.0) * 0.34;
        color += uSunColor * (tightSpec * 2.2 + broadSpec);

        float dist = length(cameraPosition - vWorldPos);
        float fogFactor = 1.0 - exp(-pow(dist * uFogDensity, 2.0));
        color = mix(color, uFogColor, clamp(fogFactor, 0.0, 1.0));
        gl_FragColor = vec4(color, 0.96);
      }
    `,
    transparent: true,
  });
}

function buildInfiniteMountains(scene) {
  const segX = 56;
  const segZ = 104;
  const width = 620;
  const depth = 1900;
  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cLow = new THREE.Color(0x2f5a34);
  const cMid = new THREE.Color(0x234742);
  const cPeak = new THREE.Color(0x4c6876);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const lz = pos.getZ(i);
    const t = Math.max(0, (lx + width * 0.5) / width);
    const ridge1 = Math.abs(Math.sin(lz * 0.011 + lx * 0.009)) * 78;
    const ridge2 = Math.abs(Math.cos(lz * 0.023 - lx * 0.015)) * 38;
    const ridge3 = Math.sin(lz * 0.048 + lx * 0.035) * 12;
    const y = Math.pow(t, 1.12) * (40 + ridge1 + ridge2 + ridge3) + 6 * t;
    pos.setY(i, y - 1.5);

    const hNorm = Math.min(1, y / 128);
    if (hNorm < 0.5) tmp.copy(cLow).lerp(cMid, hNorm * 2);
    else tmp.copy(cMid).lerp(cPeak, (hNorm - 0.5) * 2);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.0,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(WORLD_HALF + width * 0.5 - 16, 0, 0);
  scene.add(mesh);
}

function buildCurvedRoadRibbon(points, width, baseMat, baseTex, extraTex, yBias = 0.06, isBump = false) {
  const halfW = width * 0.5;
  const positions = [];
  const uvs = [];
  const indices = [];

  const runs = [];
  let currentRun = [];
  for (let i = 0; i < points.length; i++) {
    const [x, z] = points[i];
    const onBr = isOnBridge(x, z) && getBridgeElevation(x, z) > 0.18;
    if (onBr) {
      if (currentRun.length >= 2) runs.push(currentRun);
      currentRun = [];
    } else {
      currentRun.push([x, z]);
    }
  }
  if (currentRun.length >= 2) runs.push(currentRun);

  let vertCursor = 0;
  for (let r = 0; r < runs.length; r++) {
    const run = runs[r];
    let dist = 0;
    for (let i = 0; i < run.length; i++) {
      const [x, z] = run[i];
      if (i > 0) dist += Math.hypot(x - run[i - 1][0], z - run[i - 1][1]);

      const prev = run[Math.max(0, i - 1)];
      const next = run[Math.min(run.length - 1, i + 1)];
      let tx = next[0] - prev[0];
      let tz = next[1] - prev[1];
      const tLen = Math.hypot(tx, tz) || 1;
      tx /= tLen;
      tz /= tLen;
      const nx = -tz;
      const nz = tx;

      const lx = x - nx * halfW;
      const lz = z - nz * halfW;
      const rx = x + nx * halfW;
      const rz = z + nz * halfW;

      const ly = Math.max(0, getTerrainHeight(lx, lz)) + yBias;
      const ry = Math.max(0, getTerrainHeight(rx, rz)) + yBias;

      positions.push(lx, ly, lz, rx, ry, rz);
      const vCoord = dist / 8.5;
      uvs.push(0, vCoord, 1, vCoord);

      if (i > 0) {
        const a = vertCursor - 2;
        const b = vertCursor - 1;
        const c = vertCursor;
        const d = vertCursor + 1;
        indices.push(a, b, c, b, d, c);
      }
      vertCursor += 2;
    }
  }

  if (indices.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = baseMat.clone();
  mat.map = baseTex;
  if (extraTex) {
    if (isBump) mat.bumpMap = extraTex;
    else mat.roughnessMap = extraTex;
  }
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

function buildArchedBridge(bridge, mats, baseTex) {
  const group = new THREE.Group();
  const segments = 22;
  const span = bridge.halfSpan * 2;
  const segLen = span / segments;
  const width = bridge.halfWidth * 2;

  const deckGeo = new THREE.PlaneGeometry(span, width, segments, 1);
  deckGeo.rotateX(-Math.PI / 2);
  const pos = deckGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const t = Math.abs(lx) / bridge.halfSpan;
    pos.setY(i, bridge.height * 0.5 * (1 + Math.cos(Math.min(1, t) * Math.PI)) + 0.07);
  }
  deckGeo.computeVertexNormals();

  const bridgeMat = (bridge.isMud ? mats.mud : mats.road).clone();
  bridgeMat.map = baseTex.clone();
  bridgeMat.map.needsUpdate = true;
  bridgeMat.map.repeat.set(1, span / 8);
  bridgeMat.map.rotation = Math.PI / 2;
  bridgeMat.map.center.set(0.5, 0.5);

  const deck = new THREE.Mesh(deckGeo, bridgeMat);
  deck.position.set(bridge.cx, 0, bridge.z);
  deck.receiveShadow = true;
  deck.castShadow = true;
  group.add(deck);

  const wallBoxGeo = new THREE.BoxGeometry(segLen + 0.12, 0.82, 0.4);
  const pillarGeo = new THREE.BoxGeometry(0.5, 1.12, 0.5);
  const railMat = bridge.isMud ? mats.wood : mats.laterite;

  for (let side = -1; side <= 1; side += 2) {
    const zPos = bridge.z + side * (bridge.halfWidth - 0.15);
    for (let s = 0; s < segments; s++) {
      const lx = -bridge.halfSpan + (s + 0.5) * segLen;
      const t = Math.abs(lx) / bridge.halfSpan;
      const y = bridge.height * 0.5 * (1 + Math.cos(Math.min(1, t) * Math.PI));
      const t2 = Math.min(1, Math.abs(lx + 0.4) / bridge.halfSpan);
      const y2 = bridge.height * 0.5 * (1 + Math.cos(t2 * Math.PI));
      const slope = Math.atan2(y2 - y, 0.4);

      const wall = new THREE.Mesh(wallBoxGeo, railMat);
      wall.position.set(bridge.cx + lx, y + 0.24, zPos);
      wall.rotation.z = slope;
      wall.castShadow = true;
      wall.receiveShadow = true;
      group.add(wall);

      if (s % 4 === 0 || s === segments - 1) {
        const post = new THREE.Mesh(pillarGeo, bridge.isMud ? mats.wood : mats.whitewash);
        post.position.set(bridge.cx + lx, y + 0.44, zPos);
        post.castShadow = true;
        group.add(post);
      }
    }
  }

  const pierGeo = new THREE.BoxGeometry(1.35, 4.2, width - 0.4);
  for (let p = -1; p <= 1; p += 2) {
    const pier = new THREE.Mesh(pierGeo, mats.laterite);
    pier.position.set(bridge.cx + p * (bridge.halfSpan * 0.46), -0.6, bridge.z);
    pier.castShadow = true;
    group.add(pier);
  }
  return group;
}

function buildKeralaHouse(cfg, sharedGeos, mats) {
  const g = new THREE.Group();
  const { w, d, h } = cfg;
  const baseY = Math.max(0, getTerrainHeight(cfg.x, cfg.z));

  // Laterite stone plinth + front entry steps
  const plinth = new THREE.Mesh(sharedGeos.box, mats.laterite);
  plinth.scale.set(w + 0.8, 0.88, d + 1.8);
  plinth.position.set(0, 0.22, 0.55);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  g.add(plinth);

  const step = new THREE.Mesh(sharedGeos.box, mats.laterite);
  step.scale.set(2.4, 0.34, 0.9);
  step.position.set(0, 0.17, d * 0.5 + 1.65);
  step.receiveShadow = true;
  g.add(step);

  // Main body + decorative wood cornice band
  const body = new THREE.Mesh(sharedGeos.box, cfg.lateriteBody ? mats.laterite : mats.whitewash);
  body.scale.set(w, h, d);
  body.position.set(0, 0.65 + h * 0.5, -0.2);
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const eaves = new THREE.Mesh(sharedGeos.box, mats.wood);
  eaves.scale.set(w + 1.4, 0.16, d + 2.4);
  eaves.position.set(0, 0.65 + h + 0.02, 0.25);
  eaves.castShadow = true;
  g.add(eaves);

  // Sloped Mangalore terracotta roof with bump-mapped tiles
  const roofRadius = Math.max(w, d + 1.8) * 0.86;
  const roof = new THREE.Mesh(sharedGeos.roofCone, mats.roof);
  roof.scale.set(roofRadius * 0.96, h * 0.76, roofRadius * (d / w) * 0.99);
  roof.position.set(0, 0.65 + h + h * 0.36, 0.25);
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);

  // Turned teakwood sit-out pillars + wooden railing
  for (let i = 0; i < 4; i++) {
    const px = -w * 0.44 + (i / 3) * w * 0.88;
    const pillar = new THREE.Mesh(sharedGeos.cylinder, mats.wood);
    pillar.scale.set(0.14, h * 0.84, 0.14);
    pillar.position.set(px, 0.65 + h * 0.42, d * 0.5 + 0.95);
    pillar.castShadow = true;
    g.add(pillar);
  }

  const door = new THREE.Mesh(sharedGeos.box, mats.wood);
  door.scale.set(1.2, 2.1, 0.16);
  door.position.set(0, 1.7, d * 0.5 - 0.18);
  g.add(door);

  // Framed windows with warm interior glow at night
  const winOffsets = [
    [-w * 0.29, 2.0, d * 0.5 - 0.16, 0],
    [w * 0.29, 2.0, d * 0.5 - 0.16, 0],
    [-w * 0.5 - 0.02, 2.0, -0.2, Math.PI / 2],
    [w * 0.5 + 0.02, 2.0, -0.2, Math.PI / 2],
  ];
  for (let i = 0; i < winOffsets.length; i++) {
    const [wx, wy, wz, ry] = winOffsets[i];
    const frame = new THREE.Mesh(sharedGeos.box, mats.wood);
    frame.scale.set(1.22, 1.22, 0.08);
    frame.position.set(wx, wy, wz);
    frame.rotation.y = ry;
    g.add(frame);

    const win = new THREE.Mesh(sharedGeos.box, mats.windowGlow);
    win.scale.set(1.02, 1.02, 0.12);
    win.position.set(wx, wy, wz);
    win.rotation.y = ry;
    g.add(win);
  }

  g.position.set(cfg.x, baseY, cfg.z);
  g.rotation.y = cfg.rot;
  return g;
}

function buildChayakada(x, z, rot, sharedGeos, mats) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(sharedGeos.box, mats.laterite);
  base.scale.set(7.8, 0.48, 5.6);
  base.position.set(0, 0.24, 0);
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const backWall = new THREE.Mesh(sharedGeos.box, mats.whitewash);
  backWall.scale.set(7.2, 3.1, 0.35);
  backWall.position.set(0, 1.98, -2.35);
  backWall.castShadow = true;
  g.add(backWall);

  for (let s = -1; s <= 1; s += 2) {
    const sideWall = new THREE.Mesh(sharedGeos.box, mats.laterite);
    sideWall.scale.set(0.35, 3.1, 3.2);
    sideWall.position.set(s * 3.45, 1.98, -0.9);
    sideWall.castShadow = true;
    g.add(sideWall);
    const post = new THREE.Mesh(sharedGeos.cylinder, mats.wood);
    post.scale.set(0.14, 3.2, 0.14);
    post.position.set(s * 3.4, 2.0, 2.2);
    post.castShadow = true;
    g.add(post);
    const lantern = new THREE.Mesh(sharedGeos.sphere, mats.lanternGlow);
    lantern.scale.set(0.28, 0.36, 0.28);
    lantern.position.set(s * 2.2, 2.78, 2.05);
    g.add(lantern);
  }

  const counter = new THREE.Mesh(sharedGeos.box, mats.wood);
  counter.scale.set(5.4, 1.15, 0.9);
  counter.position.set(0, 1.0, 1.25);
  counter.castShadow = true;
  g.add(counter);

  const roof = new THREE.Mesh(sharedGeos.box, mats.roof);
  roof.scale.set(8.8, 0.3, 7.0);
  roof.position.set(0, 3.78, 0.15);
  roof.rotation.x = 0.22;
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);

  const sign = new THREE.Mesh(sharedGeos.box, mats.sign);
  sign.scale.set(5.2, 1.18, 0.14);
  sign.position.set(0, 3.62, 2.78);
  g.add(sign);

  const bench = new THREE.Mesh(sharedGeos.box, mats.wood);
  bench.scale.set(3.4, 0.52, 0.64);
  bench.position.set(0, 0.26, 3.6);
  bench.castShadow = true;
  g.add(bench);

  const shopLight = new THREE.PointLight(0xffaa44, 1.8, 22, 1.7);
  shopLight.position.set(0, 2.7, 2.2);
  g.add(shopLight);

  g.position.set(x, 0, z);
  g.rotation.y = rot;
  return { group: g, light: shopLight };
}

function buildLighthouse(x, z, sharedGeos, mats) {
  const g = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: 0xc93026, roughness: 0.54 });
  for (let i = 0; i < 5; i++) {
    const rBot = 2.8 - i * 0.26;
    const rTop = 2.8 - (i + 1) * 0.26;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, 3.2, 16), i % 2 === 0 ? mats.whitewash : redMat);
    seg.position.y = 1.6 + i * 3.2;
    seg.castShadow = true;
    g.add(seg);
  }
  const gallery = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 1.75, 0.5, 16), mats.poleMetal);
  gallery.position.y = 16.2;
  g.add(gallery);
  const beacon = new THREE.Mesh(sharedGeos.sphere, mats.lanternGlow);
  beacon.scale.set(1.08, 1.28, 1.08);
  beacon.position.y = 17.6;
  g.add(beacon);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.65, 1.65, 14), redMat);
  cap.position.y = 19.3;
  g.add(cap);
  g.position.set(x, Math.max(0, getTerrainHeight(x, z)), z);
  return g;
}

function buildWoodenPier(z, sharedGeos, mats) {
  const g = new THREE.Group();
  const sx = shorelineX(z);
  const len = 30;
  const deck = new THREE.Mesh(sharedGeos.box, mats.wood);
  deck.scale.set(len, 0.24, 4.6);
  deck.position.set(sx - len * 0.5 + 6, 0.74, z);
  deck.castShadow = true;
  deck.receiveShadow = true;
  g.add(deck);
  for (let px = sx + 4; px >= sx - 22; px -= 5.2) {
    for (let s = -1; s <= 1; s += 2) {
      const post = new THREE.Mesh(sharedGeos.cylinder, mats.boatWood);
      post.scale.set(0.18, 3.2, 0.18);
      post.position.set(px, -0.3, z + s * 2.0);
      g.add(post);
    }
  }
  return g;
}

function buildHilltopViewpoint(x, z, sharedGeos, mats) {
  const g = new THREE.Group();
  const y = getTerrainHeight(x, z);
  const deck = new THREE.Mesh(sharedGeos.box, mats.laterite);
  deck.scale.set(10.5, 0.65, 10.5);
  deck.position.y = 0.25;
  deck.receiveShadow = true;
  g.add(deck);

  for (let a = -1; a <= 1; a += 2) {
    for (let b = -1; b <= 1; b += 2) {
      const post = new THREE.Mesh(sharedGeos.cylinder, mats.wood);
      post.scale.set(0.16, 3.4, 0.16);
      post.position.set(a * 3.8, 2.0, b * 3.8);
      post.castShadow = true;
      g.add(post);
    }
  }
  const roof = new THREE.Mesh(sharedGeos.roofCone, mats.roof);
  roof.scale.set(7.4, 2.9, 7.4);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 4.95;
  roof.castShadow = true;
  g.add(roof);
  g.position.set(x, y, z);
  return g;
}

function buildVallam(sharedGeos, mats) {
  const boat = new THREE.Group();
  const hull = new THREE.Mesh(sharedGeos.box, mats.boatWood);
  hull.scale.set(2.0, 0.65, 8.2);
  hull.position.y = 0.18;
  hull.castShadow = true;
  boat.add(hull);
  for (let s = -1; s <= 1; s += 2) {
    const tip = new THREE.Mesh(sharedGeos.roofCone, mats.boatWood);
    tip.scale.set(1.05, 2.3, 1.05);
    tip.rotation.x = s * (Math.PI * 0.42);
    tip.position.set(0, 0.58, s * 4.5);
    boat.add(tip);
  }
  const canopyGeo = new THREE.CylinderGeometry(1.18, 1.18, 3.8, 12, 1, true, 0, Math.PI);
  canopyGeo.rotateZ(Math.PI / 2);
  canopyGeo.rotateY(Math.PI / 2);
  const canopy = new THREE.Mesh(canopyGeo, mats.thatch);
  canopy.position.set(0, 0.45, -0.3);
  boat.add(canopy);
  const bowLantern = new THREE.Mesh(sharedGeos.sphere, mats.lanternGlow);
  bowLantern.scale.set(0.18, 0.24, 0.18);
  bowLantern.position.set(0, 1.15, 3.6);
  boat.add(bowLantern);
  return boat;
}

export function createWorld(scene) {
  const textures = createProceduralTextures();

  const mats = {
    terrain: new THREE.MeshStandardMaterial({
      map: textures.terrainTex,
      bumpMap: textures.terrainBump,
      bumpScale: 0.22,
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.0,
    }),
    laterite: new THREE.MeshStandardMaterial({
      map: textures.lateriteTex,
      bumpMap: textures.lateriteBump,
      bumpScale: 0.18,
      roughness: 0.86,
      metalness: 0.04,
    }),
    whitewash: new THREE.MeshStandardMaterial({ color: 0xf7f0e2, roughness: 0.82, metalness: 0.02 }),
    roof: new THREE.MeshStandardMaterial({
      map: textures.roofTex,
      bumpMap: textures.roofBump,
      bumpScale: 0.22,
      roughness: 0.66,
      metalness: 0.06,
    }),
    road: new THREE.MeshStandardMaterial({
      map: textures.roadTex,
      roughnessMap: textures.roadRough,
      roughness: 0.82,
      metalness: 0.08,
    }),
    mud: new THREE.MeshStandardMaterial({
      map: textures.mudTex,
      bumpMap: textures.mudBump,
      bumpScale: 0.24,
      roughness: 0.92,
      metalness: 0.02,
    }),
    wood: new THREE.MeshStandardMaterial({ color: 0x57331c, roughness: 0.72, metalness: 0.05 }),
    boatWood: new THREE.MeshStandardMaterial({ color: 0x361f11, roughness: 0.68, metalness: 0.06 }),
    thatch: new THREE.MeshStandardMaterial({ color: 0xc29855, roughness: 0.94, side: THREE.DoubleSide }),
    sign: new THREE.MeshStandardMaterial({ map: textures.signTex, roughness: 0.5, metalness: 0.08 }),
    windowGlow: new THREE.MeshStandardMaterial({
      color: 0x2b3b4a,
      emissive: 0xffb142,
      emissiveIntensity: 0.25,
      roughness: 0.14,
      metalness: 0.35,
    }),
    lanternGlow: new THREE.MeshStandardMaterial({
      color: 0xffe4a0,
      emissive: 0xff9d2e,
      emissiveIntensity: 1.5,
      roughness: 0.18,
    }),
    poleMetal: new THREE.MeshStandardMaterial({ color: 0x565b62, roughness: 0.52, metalness: 0.6 }),
    stone: new THREE.MeshStandardMaterial({ color: 0xd8cfc0, roughness: 0.88 }),
  };

  const sharedGeos = {
    box: new THREE.BoxGeometry(1, 1, 1),
    cylinder: new THREE.CylinderGeometry(1, 1, 1, 10),
    sphere: new THREE.SphereGeometry(1, 10, 10),
    roofCone: new THREE.ConeGeometry(1, 1, 4),
  };

  // 0. Atmospheric Sky Dome with Animated Sunset Clouds & Sun/Moon Disc
  const { skyMesh, skyMat } = createSkyDome();
  scene.add(skyMesh);

  // 1. High-Detail Multi-Biome Vertex-Colored Terrain (172x172 segments, bump-mapped)
  const terrainGeo = new THREE.PlaneGeometry(WORLD_HALF * 2, WORLD_HALF * 2, 172, 172);
  terrainGeo.rotateX(-Math.PI / 2);
  const tPos = terrainGeo.attributes.position;
  const tColors = new Float32Array(tPos.count * 3);

  const colGrass = new THREE.Color(0x4d7e34);
  const colSand = new THREE.Color(0xe4c687);
  const colWetSand = new THREE.Color(0xb6955d);
  const colPaddy = new THREE.Color(0x78b034);
  const colHill = new THREE.Color(0x446d30);
  const colHillEarth = new THREE.Color(0x885b38);
  const colCanal = new THREE.Color(0x45583a);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const z = tPos.getZ(i);
    const y = getTerrainHeight(x, z);
    tPos.setY(i, y);

    const shore = shorelineX(z);
    const cx = canalCenterX(z);
    const hw = canalHalfWidth(z);

    if (x < shore + 32) {
      const sandBlend = Math.max(0, Math.min(1, (shore + 32 - x) / 24));
      tmpCol.copy(colGrass).lerp(colSand, sandBlend);
      if (x < shore + 8) {
        const wet = Math.max(0, Math.min(1, (shore + 8 - x) / 10));
        tmpCol.lerp(colWetSand, wet * 0.72);
      }
    } else if (Math.abs(x - cx) < hw + 5) {
      tmpCol.copy(colCanal);
    } else if (x > 96) {
      const hBlend = Math.min(1, y / 13);
      tmpCol.copy(colHill).lerp(colHillEarth, hBlend * 0.34);
    } else if (z < -78 && z > -188 && x > -106 && x < 84) {
      tmpCol.copy(colPaddy);
    } else {
      tmpCol.copy(colGrass);
    }
    tColors[i * 3] = tmpCol.r;
    tColors[i * 3 + 1] = tmpCol.g;
    tColors[i * 3 + 2] = tmpCol.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(tColors, 3));
  terrainGeo.computeVertexNormals();

  const terrain = new THREE.Mesh(terrainGeo, mats.terrain);
  terrain.receiveShadow = true;
  scene.add(terrain);

  // 2. Infinite Arabian Sea + Backwater Canal (Multi-octave sparkling water shader)
  const waterMat = createWaterMaterial();
  const waterGeo = new THREE.PlaneGeometry(2400, 2400, 124, 124);
  waterGeo.rotateX(-Math.PI / 2);
  const water = new THREE.Mesh(waterGeo, waterMat);
  water.position.set(-550, WATER_LEVEL, 0);
  scene.add(water);

  // 3. Infinite Western Ghats Mountain Range on the East Horizon
  buildInfiniteMountains(scene);

  // 4. Organic Winding Asphalt & Laterite Mud Road Ribbons + Arched Bridges
  for (let i = 0; i < ROAD_PATHS.length; i++) {
    const r = ROAD_PATHS[i];
    const isMud = r.type === 'mud';
    const mesh = buildCurvedRoadRibbon(
      r.sampled,
      r.width,
      isMud ? mats.mud : mats.road,
      isMud ? textures.mudTex : textures.roadTex,
      isMud ? textures.mudBump : textures.roadRough,
      isMud ? 0.055 : 0.07,
      isMud
    );
    if (mesh) scene.add(mesh);
  }
  for (let i = 0; i < BRIDGES.length; i++) {
    const b = BRIDGES[i];
    scene.add(buildArchedBridge(b, mats, b.isMud ? textures.mudTex : textures.roadTex));
  }

  // 5. Traditional Kerala Houses across the MiniVillage Simulation world
  const housesData = [
    { x: -55, z: -26, w: 9.2, d: 6.4, h: 3.4, rot: Math.PI * 0.5, lateriteBody: false },
    { x: -56, z: 22, w: 8.6, d: 6.0, h: 3.2, rot: Math.PI * 0.5, lateriteBody: true },
    { x: -23, z: 24, w: 8.0, d: 5.8, h: 3.1, rot: -Math.PI * 0.5, lateriteBody: false },
    { x: 64, z: -24, w: 9.4, d: 6.6, h: 3.4, rot: -Math.PI * 0.5, lateriteBody: false },
    { x: 64, z: 24, w: 8.8, d: 6.0, h: 3.3, rot: -Math.PI * 0.5, lateriteBody: true },
    { x: 30, z: -26, w: 7.8, d: 5.6, h: 3.0, rot: Math.PI * 0.5, lateriteBody: false },
    { x: -106, z: -48, w: 8.4, d: 5.8, h: 3.1, rot: -Math.PI * 0.5, lateriteBody: false },
    { x: -106, z: 54, w: 8.8, d: 6.2, h: 3.2, rot: -Math.PI * 0.5, lateriteBody: true },
    { x: -64, z: -154, w: 9.2, d: 6.4, h: 3.4, rot: 0, lateriteBody: false },
    { x: 74, z: -152, w: 9.0, d: 6.2, h: 3.3, rot: 0, lateriteBody: true },
    { x: -66, z: 154, w: 9.4, d: 6.4, h: 3.4, rot: Math.PI, lateriteBody: false },
    { x: 86, z: 152, w: 9.0, d: 6.2, h: 3.3, rot: Math.PI, lateriteBody: true },
    { x: 164, z: 44, w: 9.2, d: 6.4, h: 3.4, rot: -Math.PI * 0.5, lateriteBody: false },
    { x: 164, z: -96, w: 8.6, d: 6.0, h: 3.2, rot: -Math.PI * 0.5, lateriteBody: true },
  ];

  const colliders = [];
  for (let i = 0; i < housesData.length; i++) {
    const h = housesData[i];
    scene.add(buildKeralaHouse(h, sharedGeos, mats));
    colliders.push({ x: h.x, z: h.z, r: Math.max(h.w, h.d) * 0.62, type: 'house' });
  }

  // 6. Landmarks
  const chayakadaPos = { x: -23, z: -13.5, rot: 0.08 };
  const chayakada = buildChayakada(chayakadaPos.x, chayakadaPos.z, chayakadaPos.rot, sharedGeos, mats);
  scene.add(chayakada.group);
  colliders.push({ x: chayakadaPos.x, z: chayakadaPos.z, r: 4.8, type: 'chayakada' });

  const lighthousePos = { x: -138, z: -102 };
  scene.add(buildLighthouse(lighthousePos.x, lighthousePos.z, sharedGeos, mats));
  colliders.push({ x: lighthousePos.x, z: lighthousePos.z, r: 3.6, type: 'lighthouse' });

  scene.add(buildWoodenPier(24, sharedGeos, mats));

  const viewpointPos = { x: 162, z: -32 };
  scene.add(buildHilltopViewpoint(viewpointPos.x, viewpointPos.z, sharedGeos, mats));
  colliders.push({ x: viewpointPos.x, z: viewpointPos.z, r: 5.2, type: 'viewpoint' });

  // 7. Floating Vallam
  const vallam = buildVallam(sharedGeos, mats);
  scene.add(vallam);

  // 8. Instanced Electric Poles, Streetlamps & Sagging Power Lines following curved roads
  const poleCoords = [];
  const wireRuns = [];
  [0, 1, 2].forEach((rIdx) => {
    const pts = ROAD_PATHS[rIdx].sampled;
    const run = [];
    const step = rIdx === 0 ? 9 : 7;
    for (let i = 2; i < pts.length - 2; i += step) {
      const [x, z] = pts[i];
      const [nxp, nzp] = pts[i + 1];
      let dx = nxp - x, dz = nzp - z;
      const d = Math.hypot(dx, dz) || 1;
      dx /= d; dz /= d;
      const side = rIdx === 1 ? -1 : 1;
      const px = x + (-dz) * side * 5.2;
      const pz = z + dx * side * 5.2;
      if (!isInWater(px, pz) && !isOnRoad(px, pz, 0.5)) {
        poleCoords.push([px, pz]);
        run.push([px, pz]);
      }
    }
    wireRuns.push(run);
  });
  const poleInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.16, 7.2, 8), mats.poleMetal, poleCoords.length);
  poleInst.castShadow = true;
  const bulbInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.24, 8, 8), mats.lanternGlow, poleCoords.length);

  const dummy = new THREE.Object3D();
  for (let i = 0; i < poleCoords.length; i++) {
    const [px, pz] = poleCoords[i];
    const py = Math.max(0, getTerrainHeight(px, pz));
    dummy.position.set(px, py + 3.6, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poleInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(px + (px < 0 ? 0.75 : -0.75), py + 6.7, pz);
    dummy.updateMatrix();
    bulbInst.setMatrixAt(i, dummy.matrix);
  }
  poleInst.instanceMatrix.needsUpdate = true;
  bulbInst.instanceMatrix.needsUpdate = true;
  scene.add(poleInst);
  scene.add(bulbInst);

  const wirePoints = [];
  function addSaggingWire(x1, z1, x2, z2, yTop, sag) {
    const steps = 8;
    for (let s = 0; s < steps; s++) {
      const t0 = s / steps;
      const t1 = (s + 1) / steps;
      wirePoints.push(
        x1 + (x2 - x1) * t0, yTop - Math.sin(t0 * Math.PI) * sag, z1 + (z2 - z1) * t0,
        x1 + (x2 - x1) * t1, yTop - Math.sin(t1 * Math.PI) * sag, z1 + (z2 - z1) * t1
      );
    }
  }
  for (let r = 0; r < wireRuns.length; r++) {
    const run = wireRuns[r];
    for (let i = 0; i < run.length - 1; i++) {
      addSaggingWire(run[i][0], run[i][1], run[i + 1][0], run[i + 1][1], 6.85, 0.72);
    }
  }
  const wireGeo = new THREE.BufferGeometry();
  wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wirePoints, 3));
  scene.add(new THREE.LineSegments(wireGeo, new THREE.LineBasicMaterial({ color: 0x222226 })));

  // 9. Instanced Boundary Stones
  const stoneCoords = [];
  for (let z = -124; z <= 124; z += 14) {
    if (Math.abs(z) > 6) {
      stoneCoords.push([ROAD_X_COAST - 4.3, z]);
      if (Math.abs(z) <= 52) {
        stoneCoords.push([ROAD_X_WEST + 4.3, z]);
        stoneCoords.push([ROAD_X_EAST - 4.3, z]);
      }
    }
  }
  const stoneInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.32, 0.56, 0.24), mats.stone, stoneCoords.length);
  for (let i = 0; i < stoneCoords.length; i++) {
    const [sx, sz] = stoneCoords[i];
    dummy.position.set(sx, Math.max(0, getTerrainHeight(sx, sz)) + 0.28, sz);
    dummy.updateMatrix();
    stoneInst.setMatrixAt(i, dummy.matrix);
  }
  stoneInst.instanceMatrix.needsUpdate = true;
  scene.add(stoneInst);

  // 10. Night Point Lights
  const nightLights = [chayakada.light];
  const lampPositions = [
    [BRIDGES[0].cx, 4.6, 4.2],
    [lighthousePos.x, 18.5, lighthousePos.z],
    [viewpointPos.x, getTerrainHeight(viewpointPos.x, viewpointPos.z) + 3.6, viewpointPos.z],
  ];
  for (let i = 0; i < lampPositions.length; i++) {
    const [lx, ly, lz] = lampPositions[i];
    const pl = new THREE.PointLight(0xffb85c, 0.2, 36, 1.6);
    pl.position.set(lx, ly, lz);
    scene.add(pl);
    nightLights.push(pl);
  }

  // 11. Starry Night Sky Dome Stars
  const starCount = 650;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.44;
    const r = 680;
    starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPositions[i * 3 + 1] = r * Math.cos(phi) + 25;
    starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xfff3d6,
    size: 3.2,
    transparent: true,
    opacity: 0,
    fog: false,
    depthWrite: false,
  });
  scene.add(new THREE.Points(starGeo, starMat));

  // 12. Atmospheric Golden Dust Motes / Glowing Kerala Night Fireflies (1 draw call!)
  const moteCount = 260;
  const motePositions = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const mx = -135 + Math.random() * 310;
    const mz = (Math.random() - 0.5) * 340;
    const my = Math.max(0, getTerrainHeight(mx, mz)) + 0.8 + Math.random() * 4.5;
    motePositions[i * 3] = mx;
    motePositions[i * 3 + 1] = my;
    motePositions[i * 3 + 2] = mz;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xffe49c,
    size: 0.42,
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  scene.add(motes);

  // Scratch colors (zero per-frame allocations)
  const eveningSunWater = new THREE.Color(0xffbd6b);
  const nightSunWater = new THREE.Color(0x9ab8ff);
  const eveningDeep = new THREE.Color(0x07344a);
  const nightDeep = new THREE.Color(0x04111d);
  const eveningShallow = new THREE.Color(0x1f877d);
  const nightShallow = new THREE.Color(0x0d2d40);
  const eveningSky = new THREE.Color(0xf7b886);
  const nightSky = new THREE.Color(0x142444);
  const morningSunWater = new THREE.Color(0xffd7a8);
  const morningDeep = new THREE.Color(0x0a3b50);
  const morningShallow = new THREE.Color(0x288e87);
  const morningSky = new THREE.Color(0xb9dcec);
  const eveningMote = new THREE.Color(0xffe49c);
  const nightFirefly = new THREE.Color(0xc8ff68);

  function blendTimeColor(target, evening, night, morning, eveningFactor, nightFactor, morningFactor) {
    target.setRGB(
      evening.r * eveningFactor + night.r * nightFactor + morning.r * morningFactor,
      evening.g * eveningFactor + night.g * nightFactor + morning.g * morningFactor,
      evening.b * eveningFactor + night.b * nightFactor + morning.b * morningFactor
    );
  }

  let boatZ = -35;

  function update(elapsed, dt, eveningFactor, nightFactor, morningFactor, sunDir, fogColor) {
    skyMat.uniforms.uTime.value = elapsed;
    skyMat.uniforms.uEvening.value = eveningFactor;
    skyMat.uniforms.uNight.value = nightFactor;
    skyMat.uniforms.uMorning.value = morningFactor;
    skyMat.uniforms.uSunDir.value.copy(sunDir);

    waterMat.uniforms.uTime.value = elapsed;
    waterMat.uniforms.uSunDir.value.copy(sunDir);
    blendTimeColor(waterMat.uniforms.uSunColor.value, eveningSunWater, nightSunWater, morningSunWater, eveningFactor, nightFactor, morningFactor);
    blendTimeColor(waterMat.uniforms.uDeepColor.value, eveningDeep, nightDeep, morningDeep, eveningFactor, nightFactor, morningFactor);
    blendTimeColor(waterMat.uniforms.uShallowColor.value, eveningShallow, nightShallow, morningShallow, eveningFactor, nightFactor, morningFactor);
    blendTimeColor(waterMat.uniforms.uSkyColor.value, eveningSky, nightSky, morningSky, eveningFactor, nightFactor, morningFactor);
    waterMat.uniforms.uFogColor.value.copy(fogColor);

    boatZ += dt * 2.4;
    if (boatZ > 195) boatZ = -195;
    const bx = canalCenterX(boatZ);
    const nextBx = canalCenterX(boatZ + 1.2);
    vallam.position.set(bx, WATER_LEVEL + Math.sin(elapsed * 1.9 + boatZ * 0.2) * 0.08, boatZ);
    vallam.rotation.y = Math.atan2(nextBx - bx, 1.2);
    vallam.rotation.z = Math.sin(elapsed * 1.5) * 0.045;
    vallam.rotation.x = Math.cos(elapsed * 1.2) * 0.025;

    mats.windowGlow.emissiveIntensity = 0.22 + nightFactor * 1.8;
    mats.lanternGlow.emissiveIntensity = 0.9 + nightFactor * 2.1;
    chayakada.light.intensity = 1.2 + nightFactor * 3.0;
    for (let i = 1; i < nightLights.length; i++) {
      nightLights[i].intensity = nightFactor * 3.0;
    }
    starMat.opacity = Math.max(0, (nightFactor - 0.18) * 1.25);

    // Gentle floating dust motes / blinking Kerala fireflies
    motes.position.y = Math.sin(elapsed * 0.9) * 0.35;
    moteMat.color.copy(eveningMote).lerp(nightFirefly, nightFactor);
    moteMat.opacity = 0.35 + nightFactor * (0.45 + Math.sin(elapsed * 4.2) * 0.2);
    moteMat.size = 0.36 + nightFactor * 0.26;
  }

  return {
    colliders,
    housesData,
    chayakadaPos,
    lighthousePos,
    viewpointPos,
    vallam,
    update,
  };
}
