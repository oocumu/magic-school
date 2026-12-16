/* ════════════════════════════════════════════════════════════
   노크턴 성 탐험 (Three.js) — 하나로 이어진 성 지도
   - 바닥/벽은 1칸짜리 격자(타일)로 만든다. 걸을 수 있는 칸 = 바닥, 그 둘레 = 벽.
   - 문 앞에 가까이 가면 방 이름·인원·집중 수가 뜨고, E 키(또는 버튼)로 들어간다.
   - 문 목록과 인원은 GET /api/castle 에서 10초마다 새로 받는다.
   - 숨겨진 비밀을 찾으면 POST /api/castle/secrets/{key} 로 기록한다.
   - M 키: 성 지도, 왼쪽 아래: 둥근 작은 지도.
   - 모습: 석회암 마름돌 벽, 뾰족 아치 천장과 갈빗대, 다발 기둥, 달빛 스테인드글라스,
     쇠 샹들리에·횃불·화로. 조명은 내 근처 8개만 켜서 가볍게 그린다.
   ════════════════════════════════════════════════════════════ */
import * as THREE from 'three';
import { buildWizard } from './wizard.js';

const C = window.CASTLE || {};
const ME = C.me || { id: 0, nickname: '나', houseColor: '#9c6d22', look: {} };
const container = document.getElementById('castle-stage');
const PIXEL = 2.6;               // 클수록 도트가 굵어진다 (화면을 1/2.6 크기로 그린 뒤 키운다)
const WALL_H = 4.6;              // 벽 높이 (여기서 아치 천장이 시작된다)
const SPEED = 4.0;               // 걷는 속도 (칸/초)
const AV = 0.8;                  // 성 안에서 내 마법사 크기 (작을수록 복도·천장이 넓고 높게 느껴진다)
const PLAYER_R = 0.2;            // 발 디딤 반지름 (충돌 판정)
const $ = (id) => document.getElementById(id);

// ═════════════════ 1. 성 설계도 (격자) ═════════════════
const walk = new Set();          // 걸을 수 있는 칸 "x,z"
const blocked = new Set();       // 바닥은 있지만 가구로 막힌 칸
const areas = [];                // 이름 붙은 구역 (지도 라벨, 지금 위치 표시)
const key = (x, z) => x + ',' + z;
const isFloor = (x, z) => walk.has(key(x, z));
function area(name, x0, z0, x1, z1, opts = {}) {
  for (let x = x0; x < x1; x++) for (let z = z0; z < z1; z++) walk.add(key(x, z));
  if (name) areas.push({ name, x0, z0, x1, z1, ...opts });
}
function circleArea(name, cx, cz, r) {
  for (let x = Math.floor(cx - r); x <= cx + r; x++) for (let z = Math.floor(cz - r); z <= cz + r; z++) {
    if (Math.hypot(x + 0.5 - cx, z + 0.5 - cz) < r) walk.add(key(x, z));
  }
  areas.push({ name, x0: cx - r, z0: cz - r, x1: cx + r, z1: cz + r, round: true, cx, cz, r });
}
const block = (x, z) => blocked.add(key(x, z));

/* 문 자리(slot): 벽 칸 (wx, wz) + 문이 바라보는 방향 (dx, dz = 복도 쪽) */
const TX = 19.5, TZ = 13.5;   // 천문탑 가운데
const slots = { HALL: null, LIBRARY: null, LOUNGE: {}, ROOM: [], TOWER: [], SECRET: {} };
const LIB = { x0: 77, x1: 93, z0: 21, z1: 32 };   // 도서관 회랑 (대계단 복도 동쪽 끝에서 이어지는 넓은 회랑)

function buildLayout(roomDoorCount) {
  // 현관 홀 → 중앙 복도 → 가로 대복도
  area('현관 홀', 30, 50, 47, 64, { floor: 'hall' });
  area('중앙 복도', 34, 30, 43, 50, { carpet: true });
  area('대계단 복도', 1, 23, 77, 30, { carpet: 'h' });
  area('', 21, 30, 24, 32);                                  // 대계단 탑으로 들어가는 짧은 통로
  areas.push({ name: '대계단 탑', x0: TW.x0, z0: TW.z0, x1: TW.x1, z1: TW.z1, tower: true });
  slots.HALL = { wx: 37, wz: 22, dx: 0, dz: 1, wide: 3 };
  // 도서관 회랑 → 북쪽 벽 큰 두짝문 = 노크턴 대도서관
  area('도서관 회랑', LIB.x0, LIB.z0, LIB.x1, LIB.z1, { carpet: 'h' });
  slots.LIBRARY = { wx: 84, wz: LIB.z0 - 1, dx: 0, dz: 1, wide: 3 };
  // 서쪽 복도: 별빛·달빛 휴게실
  area('서쪽 복도', 1, 30, 8, 60);
  slots.LOUNGE.STAR = { wx: 0, wz: 36, dx: 1, dz: 0 };
  slots.LOUNGE.MOON = { wx: 0, wz: 46, dx: 1, dz: 0 };
  // 화장실 (서쪽 복도 옆, 걸어 들어갈 수 있는 작은 방)
  area('', 8, 55, 9, 57);
  area('화장실', 9, 51, 17, 60, { floor: 'tile' });
  slots.SECRET.CHAMBER = { wx: 17, wz: 55, dx: -1, dz: 0, hidden: true };
  // 동쪽 복도: 새벽·숲빛 휴게실
  area('동쪽 복도', 70, 30, 77, 60);
  slots.LOUNGE.DAWN = { wx: 77, wz: 36, dx: -1, dz: 0 };
  slots.LOUNGE.FOREST = { wx: 77, wz: 46, dx: -1, dz: 0 };
  // 교실 복도: 마법사들이 만든 방 (방 수만큼 북쪽으로 길어진다)
  const pairs = Math.max(4, Math.ceil(roomDoorCount / 2));
  const top = 23 - (pairs * 4 + 3);
  area('교실 복도', 53, top, 60, 23, { carpet: true });
  for (let i = 0; i < pairs; i++) {
    const z = 19 - i * 4;
    slots.ROOM.push({ wx: 52, wz: z, dx: 1, dz: 0 }, { wx: 60, wz: z, dx: -1, dz: 0 });
  }
  // 천문탑 1층 (둥근 방) + 연결 통로
  area('', 18, 19, 21, 23);
  circleArea('천문탑', TX, TZ, 6.6);
  for (let x = 18; x <= 20; x++) for (let z = 12; z <= 14; z++) block(x, z);   // 가운데 나선 계단 (관측탑으로 올라가는 길)
  block(21, 15);                                                              // 계단 앞 놋쇠 안내판
  // 탑 둘레 벽에 문 자리: 가운데서 바깥으로 걸어가다 처음 만나는 벽 칸
  for (const deg of [-90, -135, -45, 180, 0, 145, 35]) {
    const a = deg * Math.PI / 180;
    let wx = 0, wz = 0;
    for (let r = 3; r < 10; r += 0.2) {
      wx = Math.floor(TX + Math.cos(a) * r); wz = Math.floor(TZ + Math.sin(a) * r);
      if (!isFloor(wx, wz)) break;
    }
    // 바닥과 맞닿은 쪽(가운데 쪽) 방향
    let best = null;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!isFloor(wx + dx, wz + dz)) continue;
      const d = Math.hypot(wx + dx + 0.5 - TX, wz + dz + 0.5 - TZ);
      if (!best || d < best.d) best = { dx, dz, d };
    }
    if (best) slots.TOWER.push({ wx, wz, dx: best.dx, dz: best.dz });
  }
  // 7층 복도 (막다른 복도 + 빈 벽 = 필요의 방)
  area('7층 복도', 28, 5, 34, 21, { floor: 'dark' });      // 남쪽 끝 아치문으로만 대계단 탑과 이어진다
  slots.SECRET.REQUIREMENT = { wx: 27, wz: 12, dx: 1, dz: 0, hidden: true };

  // 가구로 막힌 칸
  for (let x = 10; x <= 15; x++) block(x, 51);          // 화장실 칸막이
  for (let x = 10; x <= 14; x++) block(x, 59);          // 세면대
  block(76, 53); block(76, 41); block(76, 33);           // 동쪽 복도 갑옷
  block(1, 40); block(1, 52);                            // 서쪽 복도 갑옷
  block(31, 52); block(45, 52); block(31, 61); block(45, 61); // 현관 홀 기둥
  // 도서관 회랑: 독서대 두 개 + 지구본 (가운데 길은 비워 둔다)
  block(80, 29); block(80, 30); block(89, 29); block(89, 30); block(91, 23);
  buildOutdoorLayout();                                  // 안뜰 · 물약 교실 · 금지된 숲
}

/* 벽 칸 = 바닥이 아닌데 바닥 옆(8방향)에 있는 칸 */
function wallTiles() {
  const out = new Map();
  for (const k of walk) {
    if (forestTiles.has(k)) continue;                   // 숲에는 벽이 없다
    const [x, z] = k.split(',').map(Number);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const nk = key(x + dx, z + dz);
      if (!walk.has(nk) && !inTower(x + dx + 0.5, z + dz + 0.5)) out.set(nk, [x + dx, z + dz]);
    }
  }
  return out;
}
function areaAt(x, z) {
  for (const a of areas) {
    if (a.round) { if (Math.hypot(x - a.cx, z - a.cz) < a.r) return a; }
    else if (x >= a.x0 && x < a.x1 && z >= a.z0 && z < a.z1) return a;
  }
  return null;
}
/** (x, z)에 설 수 있나.
 *  - 탑 안에서는 몸 가운데가 어떤 계단참/계단 위에 있는지로 정한다 (가운데 기준 하나만).
 *  - 계단이 도는 동안에는 계단 ↔ 계단참 사이를 건너갈 수 없다 (허공으로 떨어지지 않게).
 *  - loose: 지금 자리가 이미 애매하면(가장자리에 걸침) 가운데만 보고 움직이게 해 준다 → 끼지 않는다. */
function canStand(x, z, loose = false) {
  if (inTower(x, z)) {
    const c = towerSurface(x, z, me.y);
    if (!c) return false;
    const cur = me.surf;
    if (c.f !== cur && ((c.f && c.f.swinging) || (cur && cur.swinging))) return false;
  }
  if (loose) {
    if (inTower(x, z)) return true;
    const k = key(Math.floor(x), Math.floor(z));
    return walk.has(k) && !blocked.has(k) && me.y <= 0.5;
  }
  return footOk(x, z, me.y);
}
/** 발 네 귀퉁이가 모두 바닥(또는 높이 y의 계단참·계단) 위인가 */
function footOk(x, z, y) {
  const r = PLAYER_R;
  for (const [ox, oz] of [[-r, -r], [r, -r], [-r, r], [r, r], [0, 0]]) {
    const sx = x + ox, sz = z + oz;
    if (inTower(sx, sz)) { if (!towerSurface(sx, sz, y)) return false; continue; }
    const k = key(Math.floor(sx), Math.floor(sz));
    if (!walk.has(k) || blocked.has(k) || y > 0.5) return false;
  }
  return true;
}
/** 디딜 곳이 사라졌을 때(계단이 돌아가 버림 등): 가장 가까운 '확실히 설 수 있는' 자리로 옮긴다 */
function rescueMe() {
  const ys = [me.y, ...LANDINGS.map(l => l.y).sort((a, b) => Math.abs(a - me.y) - Math.abs(b - me.y))];
  for (const y of ys) {
    for (let rr = 0; rr <= 5; rr += 0.15) {
      const n = rr === 0 ? 1 : Math.ceil(rr * 10);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, x = me.x + Math.cos(a) * rr, z = me.z + Math.sin(a) * rr;
        if (!footOk(x, z, y)) continue;
        const s = inTower(x, z) ? towerSurface(x, z, y) : { y: 0, f: null };
        if (!s || (s.f && s.f.swinging)) continue;       // 도는 계단 위로는 옮기지 않는다
        me.x = x; me.z = z; me.y = s.y; me.surf = s.f; me.safe = { x, z, y: s.y };
        return true;
      }
    }
  }
  return false;
}

// 현관 홀의 계단·석상·화로 자리 (걸을 수 없는 칸)
function extraBlocks() {
  for (let z = 53; z <= 60; z++) { block(30, z); block(46, z); }   // 양옆 큰 계단
  block(33, 50); block(44, 50);                                     // 석상
  block(35, 62); block(41, 62);                                     // 정문 옆 화로
}

// ═════════════════ 2. 렌더러 · 장면 ═════════════════
let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: false }); }
catch (e) { $('castle-fallback').style.display = 'grid'; $('castle-loading')?.remove(); throw e; }
renderer.setPixelRatio(1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
container.prepend(renderer.domElement);
const canvas = renderer.domElement;
const scene = new THREE.Scene();
const FOG = 0x140d09;
scene.background = new THREE.Color(0x0a0706);
scene.fog = new THREE.Fog(FOG, 9, 34);
const camera = new THREE.PerspectiveCamera(56, 16 / 10, 0.1, 140);
// 낮은 어깨 너머 시점이 기본. 휠로 멀리 빼면 위에서 내려다보는 지도 시점이 된다.
const CAM_R0 = 7.0;              // 기본 카메라 거리 (작아진 마법사 기준)
const orbit = { theta: 0, phi: 1.28, radius: CAM_R0, tRadius: CAM_R0, min: 3.0, max: 22 };

scene.add(new THREE.AmbientLight(0xe8dcc8, 0.26));
scene.add(new THREE.HemisphereLight(0x7d8cc0, 0x2a1c12, 0.34));
const lumos = new THREE.PointLight(0xffdcb8, 6, 8, 1.6);   // 내 지팡이 불빛 (나를 따라다님)
scene.add(lumos);

/* 불빛 자리(촛대·화로·창문)는 많지만, 실제 조명은 내 근처 몇 개만 켠다 (빠르게 그리려고) */
const lightSpots = [];
const lightPool = [];
for (let i = 0; i < 8; i++) { const l = new THREE.PointLight(0xffb070, 0, 10, 1.7); scene.add(l); lightPool.push(l); }
function lightSpot(x, y, z, color, intensity, dist = 10, flicker = 0.15) { lightSpots.push({ x, y, z, color: new THREE.Color(color), intensity, dist, flicker, phase: x * 1.3 + z * 0.7 }); }
let poolTick = 1;
function updateLights(t, dt, cx, cz) {
  if ((poolTick += dt) > 0.25) {
    poolTick = 0;
    lightSpots.forEach(s => { s.d = (s.x - cx) ** 2 + (s.z - cz) ** 2; });
    const near = lightSpots.slice().sort((a, b) => a.d - b.d).slice(0, lightPool.length);
    lightPool.forEach((l, i) => { l.userData.spot = near[i] || null; });
  }
  for (const l of lightPool) {
    const s = l.userData.spot;
    if (!s) { l.intensity = 0; continue; }
    l.position.set(s.x, s.y, s.z); l.color.copy(s.color); l.distance = s.dist;
    l.intensity = s.intensity * (1 - s.flicker + s.flicker * (Math.sin(t * 9 + s.phase) * 0.5 + 0.5) * (0.8 + 0.4 * Math.sin(t * 23 + s.phase * 2)));
  }
}

const matCache = new Map();
function mat(color, opts = {}) {
  const k = color + JSON.stringify(opts);
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshLambertMaterial({ color, ...opts }));
  return matCache.get(k);
}
const unlit = (color, opts = {}) => new THREE.MeshBasicMaterial({ color, fog: true, ...opts });
function box(w, h, d, color, x, y, z, parent = scene, opts) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof color === 'object' ? color : mat(color, opts));
  m.position.set(x, y, z); parent.add(m); return m;
}
function canvasTex(w, h, draw, rep) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapLinearFilter; t.colorSpace = THREE.SRGBColorSpace;
  if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  return t;
}
function rand(seed) { let s = (seed * 48271 + 12345) % 2147483647 || 1; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; r(); r(); return r; }
const V3 = THREE.Vector3;
const _q = new THREE.Quaternion(), _e = new THREE.Euler();
/** 위치·회전(y)·크기로 행렬 만들기 */
function M(x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0, rz = 0) {
  _e.set(rx, ry, rz); _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(new V3(x, y, z), _q.clone(), new V3(sx, sy, sz));
}
/** 여러 도형을 하나로 합친다 (그리는 횟수를 줄이려고). list: [geometry, matrix] */
function mergeGeos(list) {
  const parts = list.map(([g, m]) => {
    const x = g.index ? g.toNonIndexed() : g.clone();
    if (m) x.applyMatrix4(m);
    if (!x.attributes.uv) x.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(x.attributes.position.count * 2), 2));
    if (!x.attributes.normal) x.computeVertexNormals();
    return x;
  });
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const size = parts[0].attributes[name].itemSize;
    const arr = new Float32Array(parts.reduce((n, p) => n + p.attributes[name].count * size, 0));
    let o = 0;
    for (const p of parts) { arr.set(p.attributes[name].array, o); o += p.attributes[name].array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  return out;
}
function instanced(geo, material, matrices) {
  const im = new THREE.InstancedMesh(geo, material, Math.max(1, matrices.length));
  im.count = matrices.length;
  matrices.forEach((m, i) => im.setMatrixAt(i, m));
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(im);
  return im;
}

// ── 도트 텍스처 (손으로 찍은 픽셀 느낌) ──
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
function shadeHex(hex, amt) { const c = new THREE.Color(hex); c.offsetHSL(0, 0, amt); return '#' + c.getHexString(); }
/* 석회암 마름돌 벽 (64×64 = 가로 2칸 × 세로 2칸) */
const ashlarTex = canvasTex(64, 64, (g) => {
  g.fillStyle = '#4e4236'; g.fillRect(0, 0, 64, 64);
  const r = rand(21), pal = ['#a59c8a', '#9b927f', '#ada492', '#928a78', '#a89e8a', '#8e8573', '#b1a894'];
  const rows = [0, 16, 32, 48, 64];
  for (let ri = 0; ri < 4; ri++) {
    const y0 = rows[ri], h = rows[ri + 1] - y0 - 1;
    let x = ri % 2 ? -12 : -2;
    while (x < 64) {
      const w = 24 + Math.floor(r() * 16), c = pick(r, pal);
      for (const ox of [0, 64, -64]) {
        const bx = x + ox;
        g.fillStyle = c; g.fillRect(bx + 1, y0 + 1, w - 1, h);
        g.fillStyle = shadeHex(c, 0.06); g.fillRect(bx + 1, y0 + 1, w - 1, 1); g.fillRect(bx + 1, y0 + 1, 1, h);
        g.fillStyle = shadeHex(c, -0.08); g.fillRect(bx + 1, y0 + h, w - 1, 1); g.fillRect(bx + w - 1, y0 + 1, 1, h);
      }
      for (let i = 0; i < 6; i++) { g.fillStyle = r() > 0.5 ? shadeHex(c, -0.05) : shadeHex(c, 0.04); g.fillRect((x + 2 + Math.floor(r() * (w - 3)) + 64) % 64, y0 + 2 + Math.floor(r() * (h - 2)), 1 + Math.floor(r() * 2), 1); }
      if (r() < 0.3) { g.fillStyle = '#5e5040'; g.fillRect((x + 3 + Math.floor(r() * (w - 6)) + 64) % 64, y0 + h - 1, 2, 1); }
      x += w;
    }
  }
}, true);
/* 큰 판석 바닥 (64×64 = 2칸×2칸) */
function flagTex(seed, pal, joint) {
  return canvasTex(64, 64, (g) => {
    g.fillStyle = joint; g.fillRect(0, 0, 64, 64);
    const r = rand(seed);
    const slabs = [[0, 0, 26, 20], [26, 0, 38, 20], [0, 20, 18, 24], [18, 20, 24, 24], [42, 20, 22, 24], [0, 44, 34, 20], [34, 44, 30, 20]];
    for (const [x, y, w, h] of slabs) {
      const c = pick(r, pal);
      g.fillStyle = c; g.fillRect(x + 1, y + 1, w - 2, h - 2);
      g.fillStyle = shadeHex(c, 0.05); g.fillRect(x + 1, y + 1, w - 2, 1);
      g.fillStyle = shadeHex(c, -0.06); g.fillRect(x + 1, y + h - 2, w - 2, 1);
      for (let i = 0; i < 10; i++) { g.fillStyle = r() > 0.5 ? shadeHex(c, -0.04) : shadeHex(c, 0.035); g.fillRect(x + 2 + Math.floor(r() * (w - 4)), y + 2 + Math.floor(r() * (h - 4)), 2, 1); }
      if (r() < 0.35) { g.fillStyle = shadeHex(c, -0.12); let cx = x + 3 + Math.floor(r() * (w - 6)), cy = y + 2; for (let i = 0; i < h - 4; i++) { g.fillRect(cx, cy + i, 1, 1); if (r() < 0.4) cx += r() < 0.5 ? -1 : 1; } }
    }
  }, true);
}
const floorTex = {
  stone: flagTex(5, ['#7a7062', '#837969', '#71685b', '#887e6d', '#6c6357'], '#352e27'),
  dark: flagTex(9, ['#5e5a62', '#67626a', '#57535c', '#6b6670'], '#2a262c'),
  hall: canvasTex(64, 64, (g) => {          // 현관 홀: 마름모 대리석
    g.fillStyle = '#8e7f69'; g.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y += 16) for (let x = 0; x < 64; x += 16) {
      const dark = ((x + y) / 16) % 2 === 0;
      g.fillStyle = dark ? '#5e564c' : '#8c8270'; g.fillRect(x + 1, y + 1, 14, 14);
      g.fillStyle = dark ? '#685f54' : '#978d7a'; g.fillRect(x + 1, y + 1, 14, 1);
    }
    g.fillStyle = '#c9a03a'; for (let y = 0; y < 64; y += 16) for (let x = 0; x < 64; x += 16) g.fillRect(x, y, 2, 2);
  }, true),
  tile: canvasTex(64, 64, (g) => {          // 화장실: 초록·흰 작은 타일
    g.fillStyle = '#3c4a44'; g.fillRect(0, 0, 64, 64);
    for (let y = 0; y < 64; y += 8) for (let x = 0; x < 64; x += 8) {
      const c = ((x + y) / 8) % 2 ? '#c8cbbf' : '#4f7466';
      g.fillStyle = c; g.fillRect(x + 1, y + 1, 7, 7); g.fillStyle = shadeHex(c, 0.06); g.fillRect(x + 1, y + 1, 7, 1);
    }
  }, true),
};
/* 붉은 융단 (금색 테두리 + 마름모 무늬) */
const runnerTex = canvasTex(32, 32, (g) => {
  g.fillStyle = '#6e1a1e'; g.fillRect(0, 0, 32, 32);
  g.fillStyle = '#b98a2e'; g.fillRect(0, 0, 3, 32); g.fillRect(29, 0, 3, 32);
  g.fillStyle = '#3a0c10'; g.fillRect(3, 0, 1, 32); g.fillRect(28, 0, 1, 32);
  g.fillStyle = '#8a2a2c'; for (let i = 0; i < 8; i++) { g.fillRect(16 - i, 8 + i, i * 2, 1); g.fillRect(16 - i, 23 - i, i * 2, 1); }
  g.fillStyle = '#c9a03a'; g.fillRect(15, 15, 2, 2); g.fillRect(15, 0, 2, 2); g.fillRect(15, 30, 2, 2);
  g.fillStyle = '#5a1418'; for (let y = 0; y < 32; y += 4) { g.fillRect(6, y, 1, 1); g.fillRect(25, y + 2, 1, 1); }
}, true);
/* 장미 무늬 장식 판 (벽의 뾰족 아치 안쪽) */
const traceryTex = canvasTex(32, 64, (g) => {
  g.fillStyle = '#5c4f40'; g.fillRect(0, 0, 32, 64);
  g.fillStyle = '#6a5c4b'; for (let y = 0; y < 64; y += 8) g.fillRect(0, y, 32, 1);
  g.strokeStyle = '#8a7a62'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(16, 2); g.lineTo(16, 62); g.stroke();
  g.beginPath(); g.arc(16, 18, 9, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(11, 18, 3, 0, Math.PI * 2); g.arc(21, 18, 3, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.moveTo(4, 62); g.lineTo(4, 34); g.quadraticCurveTo(4, 28, 10, 26); g.moveTo(28, 62); g.lineTo(28, 34); g.quadraticCurveTo(28, 28, 22, 26); g.stroke();
  g.fillStyle = '#3e3428'; g.fillRect(6, 36, 8, 24); g.fillRect(18, 36, 8, 24);
}, false);
/* 달빛 스테인드글라스 창 */
const glassTex = canvasTex(32, 80, (g) => {
  const grd = g.createLinearGradient(0, 0, 0, 80); grd.addColorStop(0, '#9fb8ff'); grd.addColorStop(0.5, '#5a6fc0'); grd.addColorStop(1, '#2c3470');
  g.fillStyle = grd; g.fillRect(0, 0, 32, 80);
  const r = rand(4), pal = ['#7f9cf0', '#c9b3ff', '#4a5aa8', '#e8d48a', '#8fd0e0', '#6a4aa0'];
  for (let y = 0; y < 80; y += 6) for (let x = 0; x < 32; x += 6) { if (r() < 0.45) { g.fillStyle = pick(r, pal); g.globalAlpha = 0.55; g.fillRect(x + 1, y + 1, 5, 5); g.globalAlpha = 1; } }
  g.fillStyle = '#141018';
  g.fillRect(15, 0, 2, 80); for (let y = 0; y < 80; y += 12) g.fillRect(0, y, 32, 1);
  g.beginPath(); g.arc(16, 16, 8, 0, Math.PI * 2); g.lineWidth = 2; g.strokeStyle = '#141018'; g.stroke();
  g.fillStyle = '#ffe9a8'; g.fillRect(15, 15, 2, 2);
}, false);
/* 빛줄기 (위는 밝고 아래로 사라짐) */
const shaftTex = canvasTex(8, 64, (g) => {
  const grd = g.createLinearGradient(0, 0, 0, 64); grd.addColorStop(0, 'rgba(255,255,255,.9)'); grd.addColorStop(0.7, 'rgba(255,255,255,.35)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 8, 64);
  g.clearRect(0, 0, 1, 64); g.clearRect(7, 0, 1, 64);
}, false);
const poolTex = canvasTex(32, 32, (g) => {
  const grd = g.createRadialGradient(16, 16, 1, 16, 16, 16); grd.addColorStop(0, 'rgba(255,255,255,.8)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 32, 32);
}, false);
/* 참나무 문짝 */
const oakTex = canvasTex(32, 32, (g) => {
  const pal = ['#3e2817', '#46301c', '#38230f', '#4a3320'];
  for (let i = 0; i < 4; i++) { g.fillStyle = pal[i]; g.fillRect(i * 8, 0, 8, 32); g.fillStyle = '#24170c'; g.fillRect(i * 8, 0, 1, 32); g.fillStyle = shadeHex(pal[i], 0.04); g.fillRect(i * 8 + 3, 4 + i * 5, 1, 6); }
}, true);

// 자주 쓰는 재질
const M_STONE = new THREE.MeshLambertMaterial({ map: ashlarTex, color: 0xe6ddd0 });
const M_TRIM = new THREE.MeshLambertMaterial({ color: 0xb2a690 });      // 기둥·몰딩 (밝은 석회암)
const M_TRIM_D = new THREE.MeshLambertMaterial({ color: 0x847a68 });
const M_IRON = new THREE.MeshLambertMaterial({ color: 0x2c2724 });
const M_GOLD = new THREE.MeshLambertMaterial({ color: 0xb8862e, emissive: 0x2a1a04 });
const M_CANDLE = new THREE.MeshLambertMaterial({ color: 0xf1e2c0, emissive: 0x3a2a10 });
const M_FLAME = new THREE.MeshBasicMaterial({ color: 0xffb04a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
const M_FLAME_CORE = new THREE.MeshBasicMaterial({ color: 0xffd890 });
const M_STATUE = new THREE.MeshLambertMaterial({ color: 0xb3a68e });

// ── 뾰족 아치 모양 ──
/** 아래 왼쪽(-w/2,0) → 위로 → 꼭대기 → 아래 오른쪽(w/2,0) 점 목록 */
function pointedPts(w, sh, rise, n = 8) {
  const hw = w / 2, apex = archApex(w), pts = [new THREE.Vector2(-hw, 0), new THREE.Vector2(-hw, sh)];
  for (let i = 1; i <= n; i++) { const x = -hw + hw * i / n; pts.push(new THREE.Vector2(x, sh + archY(x, w) * rise / apex)); }
  for (let i = n - 1; i >= 0; i--) { const x = hw - hw * i / n; pts.push(new THREE.Vector2(x, sh + archY(x, w) * rise / apex)); }
  pts.push(new THREE.Vector2(hw, 0));
  return pts;
}
/** 너비 w인 뾰족 아치의 높이 (가운데 0, 양끝 = 0) */
function archY(x, w) {
  const R = w * 0.8, c = R - w / 2;
  return Math.sqrt(Math.max(0, R * R - (c + Math.abs(x)) ** 2));
}
function archApex(w) { const R = w * 0.8, c = R - w / 2; return Math.sqrt(R * R - c * c); }
function pointedShape(w, sh, rise) { return new THREE.Shape(pointedPts(w, sh, rise)); }
/** 아치 테두리 (U자 다각형): 바깥 w, 두께 t */
function archFrameGeo(w, sh, rise, t, depth) {
  const outer = pointedPts(w, sh, rise), inner = pointedPts(w - t * 2, sh, rise - t * 0.6).reverse();
  const shape = new THREE.Shape([...outer, ...inner]);
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 });
}
function normalizeUV(geo) {
  geo.computeBoundingBox();
  const b = geo.boundingBox, uv = geo.attributes.uv, p = geo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) - b.min.x) / (b.max.x - b.min.x), (p.getY(i) - b.min.y) / (b.max.y - b.min.y));
  return geo;
}

// ═════════════════ 3. 성 짓기 ═════════════════
const walls = { mesh: null, list: [], index: new Map() };   // 벽 칸 인스턴스
const wallAttach = new Map();   // 벽 칸 → 그 벽에 붙은 장식들 (벽을 낮출 때 같이 숨김)
function attach(wallKey, im, idx, m) {
  if (!wallAttach.has(wallKey)) wallAttach.set(wallKey, []);
  wallAttach.get(wallKey).push({ im, idx, m });
}
const doors = [];             // 화면 위의 문들 {slot, data, mesh, tag, ...}
const clickables = [];        // 클릭하면 반응하는 소품 (초상화, 세면대)
const torchFlames = [];
const animated = [];
const triggers = [];          // 가까이 가면 발동하는 비밀
const occluders = [];         // 카메라와 나 사이에 오면 숨기는 큰 소품
const vaultGroup = new THREE.Group(); scene.add(vaultGroup);   // 천장 (위에서 내려다볼 땐 숨김)
let built = false;

function buildFloor() {
  const groups = {};
  for (const k of walk) {
    const [x, z] = k.split(',').map(Number);
    const a = areaAt(x + 0.5, z + 0.5);
    const f = floorTex[a?.floor] ? a.floor : 'stone';
    (groups[f] = groups[f] || []).push([x, z]);
  }
  for (const [name, list] of Object.entries(groups)) {
    const pos = [], uv = [], nor = [], col = [];
    const r = rand(list.length);
    for (const [x, z] of list) {
      const quad = [[x, z], [x, z + 1], [x + 1, z], [x + 1, z], [x, z + 1], [x + 1, z + 1]];
      const tint = 0.9 + r() * 0.12;
      for (const [px, pz] of quad) { pos.push(px, 0, pz); uv.push(px / 2, -pz / 2); nor.push(0, 1, 0); col.push(tint, tint, tint * 0.98); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: floorTex[name], vertexColors: true }));
    m.userData.floor = true;
    scene.add(m);
  }
  // 붉은 융단 (중앙 복도, 대복도, 교실 복도)
  for (const a of areas) {
    if (!a.carpet) continue;
    const horizontal = a.carpet === 'h';
    const len = horizontal ? a.x1 - a.x0 - 2 : a.z1 - a.z0, wid = 1.7;
    const tex = runnerTex.clone(); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1, len / 1.7); tex.needsUpdate = true;
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(wid, len).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: tex }));
    if (horizontal) rug.rotation.y = Math.PI / 2;
    rug.position.set((a.x0 + a.x1) / 2, 0.02, (a.z0 + a.z1) / 2); scene.add(rug);
  }
}

function buildWalls(doorTiles) {
  const tiles = [...wallTiles().entries()].filter(([k]) => !doorTiles.has(k));
  const geo = new THREE.BoxGeometry(1, WALL_H, 1).translate(0, WALL_H / 2, 0);
  // 텍스처 1장 = 가로 2칸, 세로 2칸 (늘어나지 않게)
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.5, uv.getY(i) * (WALL_H / 2));
  const im = new THREE.InstancedMesh(geo, M_STONE, tiles.length);
  const m4 = new THREE.Matrix4(), col = new THREE.Color(), r = rand(77);
  tiles.forEach(([k, [x, z]], i) => {
    m4.makeTranslation(x + 0.5, 0, z + 0.5); im.setMatrixAt(i, m4);
    col.setHSL(0.08, 0.1, 0.86 + r() * 0.14); im.setColorAt(i, col);
    walls.list.push({ x: x + 0.5, z: z + 0.5, k, low: false, hidden: false });
    walls.index.set(k, i);
  });
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  walls.mesh = im;
  scene.add(im);
  buildMoulding(tiles);
}
/* 벽 아랫단(굽돌)과 윗단(처마 몰딩): 복도 쪽 면마다 */
function wallFaces() {
  const out = [];
  for (const [k, [x, z]] of wallTiles()) {
    if (!walls.index.has(k)) continue;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (isFloor(x + dx, z + dz)) out.push({ wx: x, wz: z, dx, dz, k });
  }
  return out;
}
function buildMoulding() {
  const faces = wallFaces();
  const plinth = new THREE.BoxGeometry(1.02, 0.42, 0.14), cornice = mergeGeos([
    [new THREE.BoxGeometry(1.02, 0.16, 0.22), M(0, 0, 0.04)], [new THREE.BoxGeometry(1.02, 0.1, 0.12), M(0, -0.13, 0)]]);
  const pm = [], cm = [];
  faces.forEach(f => {
    const fx = f.wx + 0.5 + f.dx * 0.55, fz = f.wz + 0.5 + f.dz * 0.55, ry = Math.atan2(f.dx, f.dz);
    pm.push(M(fx, 0.21, fz, ry)); cm.push(M(fx, WALL_H - 0.12, fz, ry));
  });
  const pi = instanced(plinth, M_TRIM_D, pm), ci = instanced(cornice, M_TRIM, cm);
  faces.forEach((f, i) => { attach(f.k, pi, i, pm[i]); attach(f.k, ci, i, cm[i]); });
}
/* 카메라와 나 사이에 있는 벽은 낮게 눌러서 안이 보이게 한다 (잘라 보기) */
const _m4 = new THREE.Matrix4(), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
function cutaway(px, pz) {
  if (!walls.mesh) return;
  const cx = camera.position.x - px, cz = camera.position.z - pz, D = Math.hypot(cx, cz) || 1;
  const ux = cx / D, uz = cz / D;
  const high = THREE.MathUtils.clamp((camera.position.y - me.y - WALL_H) / 5, 0, 1);   // 0 = 낮은 시점, 1 = 내려다보기
  const reach = D + 1.2 + high * 6, wide = 0.75 + high * 6;
  const dirty = new Set();
  walls.list.forEach((w, i) => {
    if (w.hidden) return;
    const dx = w.x - px, dz = w.z - pz;
    const along = dx * ux + dz * uz, side = Math.abs(dx * uz - dz * ux);
    const camD = Math.hypot(w.x - camera.position.x, w.z - camera.position.z);
    const low = (along > 0.45 && along < reach && side < wide + along * (0.32 + high * 0.3)) || (high > 0.05 && camD < 2.2 && along > 0);
    if (low !== w.low) {
      w.low = low;
      _m4.makeScale(1, low ? 0.07 : 1, 1).setPosition(w.x, 0, w.z);
      walls.mesh.setMatrixAt(i, _m4); dirty.add(walls.mesh);
      for (const a of wallAttach.get(w.k) || []) { a.im.setMatrixAt(a.idx, low ? ZERO : a.m); dirty.add(a.im); }
    }
  });
  for (const im of dirty) im.instanceMatrix.needsUpdate = true;
  for (const o of occluders) {
    const dx = o.position.x - px, dz = o.position.z - pz;
    const along = dx * ux + dz * uz, side = Math.abs(dx * uz - dz * ux);
    const nearCam = Math.hypot(o.position.x - camera.position.x, o.position.z - camera.position.z) < 1.7;
    o.visible = !nearCam && !(along > 0.45 && along < reach && side < wide + 0.6 + along * (0.22 + high * 0.3));
  }
  vaultGroup.visible = camera.position.y - me.y < WALL_H + 0.6;
}
function hideWall(wx, wz) {
  const k = key(wx, wz), i = walls.index.get(k);
  if (i === undefined) return;
  walls.list[i].hidden = true;
  walls.mesh.setMatrixAt(i, ZERO); walls.mesh.instanceMatrix.needsUpdate = true;
  for (const a of wallAttach.get(k) || []) { a.im.setMatrixAt(a.idx, ZERO); a.im.instanceMatrix.needsUpdate = true; a.m = ZERO; }
}

/* 벽에 붙는 소품: 벽 칸 (wx,wz)의 복도 쪽 면 위치 */
function wallFace(s, out = 0.5) { return { x: s.wx + 0.5 + s.dx * out, z: s.wz + 0.5 + s.dz * out, rot: Math.atan2(s.dx, s.dz) }; }

// ── 불꽃 (흔들리는 작은 불) ──
function flame(parent, x, y, z, size = 1) {
  const g = new THREE.Group();
  const outer = new THREE.Mesh(new THREE.ConeGeometry(0.09 * size, 0.32 * size, 5), M_FLAME);
  const core = new THREE.Mesh(new THREE.ConeGeometry(0.045 * size, 0.18 * size, 4), M_FLAME_CORE);
  outer.position.y = 0.16 * size; core.position.y = 0.1 * size;
  g.add(outer, core); g.position.set(x, y, z); parent.add(g);
  torchFlames.push({ flame: g, core, phase: x * 1.7 + z + y });
  return g;
}
/* 벽 횃불 (쇠 받침 + 불꽃 + 조명 자리) */
function sconce(x, z, rot, y = 2.3) {
  const g = new THREE.Group();
  box(0.1, 0.34, 0.06, M_IRON, 0, 0, 0.03, g);
  box(0.06, 0.06, 0.3, M_IRON, 0, 0.12, 0.17, g);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.06, 0.14, 6), M_IRON); cup.position.set(0, 0.22, 0.3); g.add(cup);
  flame(g, 0, 0.28, 0.3, 1.3);
  g.position.set(x, y, z); g.rotation.y = rot; scene.add(g); occluders.push(g);
  const fx = x + Math.sin(rot) * 0.5, fz = z + Math.cos(rot) * 0.5;
  lightSpot(fx, y + 0.5, fz, 0xffaa66, 5.5, 7.5, 0.25);
  return g;
}
function banner(x, z, rot, color, emblem = 0xd9a441, y = 2.4, h = 2.2) {
  const g = new THREE.Group();
  box(1.1, 0.07, 0.07, M_IRON, 0, h / 2 + 0.1, 0.05, g);
  for (const sx of [-0.56, 0.56]) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.06, 5, 4), M_GOLD); k.position.set(sx, h / 2 + 0.1, 0.05); g.add(k); }
  const shape = new THREE.Shape([new THREE.Vector2(-0.42, h / 2), new THREE.Vector2(0.42, h / 2), new THREE.Vector2(0.42, -h / 2 + 0.3), new THREE.Vector2(0, -h / 2), new THREE.Vector2(-0.42, -h / 2 + 0.3)]);
  const cloth = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat(color, { side: THREE.DoubleSide }));
  cloth.position.z = 0.04; g.add(cloth);
  const trim = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.42, h / 2), new THREE.Vector2(0.42, h / 2), new THREE.Vector2(0.42, h / 2 - 0.08), new THREE.Vector2(-0.42, h / 2 - 0.08)])), M_GOLD);
  trim.position.z = 0.045; g.add(trim);
  const em = new THREE.Mesh(new THREE.CircleGeometry(0.2, 6), mat(emblem)); em.position.set(0, 0.25, 0.05); g.add(em);
  const em2 = new THREE.Mesh(new THREE.CircleGeometry(0.12, 4), mat(new THREE.Color(color).multiplyScalar(0.6).getHex())); em2.position.set(0, 0.25, 0.055); g.add(em2);
  g.position.set(x, y, z); g.rotation.y = rot; scene.add(g); occluders.push(g);
  return g;
}
function armour(x, z, rot) {
  const g = new THREE.Group(), steel = mat(0xa7adb5, { emissive: 0x111418 }), dark = mat(0x5f646c);
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.2, 8), M_TRIM_D); ped.position.y = 0.1; g.add(ped);
  box(0.15, 0.72, 0.17, dark, -0.12, 0.56, 0, g); box(0.15, 0.72, 0.17, dark, 0.12, 0.56, 0, g);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.2, 0.62, 7), steel); torso.position.y = 1.22; g.add(torso);
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.2, 7), dark); skirt.position.y = 0.88; g.add(skirt);
  for (const sx of [-1, 1]) {
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.15, 6, 4), steel); sh.position.set(sx * 0.33, 1.48, 0); g.add(sh);
    box(0.12, 0.52, 0.12, dark, sx * 0.36, 1.15, 0, g);
  }
  const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.36, 7), steel); helm.position.y = 1.72; g.add(helm);
  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 4), mat(0x7a1f22)); crest.position.y = 1.98; g.add(crest);
  box(0.22, 0.04, 0.04, 0x111111, 0, 1.74, 0.16, g);
  box(0.05, 1.9, 0.05, M_IRON, 0.46, 1.0, 0.12, g);
  const blade = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.3, 4), steel); blade.position.set(0.46, 2.08, 0.12); g.add(blade);
  g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g);
  occluders.push(g);
  return g;
}
const portraitFaces = ['#e8c39a', '#d9a97a', '#f0d2b0', '#c48a5c'];
function portrait(x, z, rot, color, sleepy = false, y = 2.15) {
  const g = new THREE.Group();
  const frame = mergeGeos([[new THREE.BoxGeometry(1.12, 0.12, 0.1), M(0, 0.68, 0)], [new THREE.BoxGeometry(1.12, 0.12, 0.1), M(0, -0.68, 0)],
    [new THREE.BoxGeometry(0.12, 1.48, 0.1), M(-0.5, 0, 0)], [new THREE.BoxGeometry(0.12, 1.48, 0.1), M(0.5, 0, 0)],
    [new THREE.BoxGeometry(0.2, 0.16, 0.12), M(0, 0.78, 0)]]);
  g.add(new THREE.Mesh(frame, M_GOLD));
  const seed = Math.floor(Math.abs(x * 13 + z * 7));
  const canvasMat = new THREE.MeshLambertMaterial({ map: canvasTex(24, 32, (c) => {
    const grd = c.createLinearGradient(0, 0, 0, 32); grd.addColorStop(0, shadeHex(color, 0.08)); grd.addColorStop(1, shadeHex(color, -0.08));
    c.fillStyle = grd; c.fillRect(0, 0, 24, 32);
    c.fillStyle = '#2a1d14'; c.fillRect(6, 6, 12, 6);                       // 머리카락
    c.fillStyle = portraitFaces[seed % 4]; c.fillRect(8, 9, 8, 8);           // 얼굴
    c.fillStyle = '#1a120c'; if (sleepy) { c.fillRect(9, 12, 2, 1); c.fillRect(13, 12, 2, 1); } else { c.fillRect(10, 12, 1, 1); c.fillRect(13, 12, 1, 1); }
    c.fillStyle = '#7a3a2a'; c.fillRect(11, 15, 2, 1);
    c.fillStyle = ['#3a2a5c', '#5c2a2a', '#2a4a3a', '#2a3a5a'][seed % 4]; c.fillRect(4, 18, 16, 14);   // 옷
    c.fillStyle = '#d9a441'; c.fillRect(11, 19, 2, 2);
    if (seed % 3 === 0) { c.fillStyle = '#1a120c'; c.fillRect(5, 3, 14, 3); c.fillRect(8, 0, 8, 4); }   // 모자
  }) });
  const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 1.24), canvasMat);
  pic.position.z = 0.03; g.add(pic);
  g.position.set(x, y, z); g.rotation.y = rot; scene.add(g); occluders.push(g);
  return g;
}
function candleCloud(cx, cz, w, d, n, y = 3.6) {
  const geo = new THREE.CylinderGeometry(0.045, 0.05, 0.3, 5), flameGeo = new THREE.ConeGeometry(0.04, 0.12, 4);
  const body = new THREE.InstancedMesh(geo, M_CANDLE, n);
  const fl = new THREE.InstancedMesh(flameGeo, M_FLAME_CORE, n);
  const r = rand(n + cx), pts = [];
  for (let i = 0; i < n; i++) pts.push({ x: cx + (r() - 0.5) * w, z: cz + (r() - 0.5) * d, y: y + r() * 1.2, p: r() * 6 });
  scene.add(body, fl);
  const m = new THREE.Matrix4();
  animated.push((t) => {
    pts.forEach((c, i) => {
      const yy = c.y + Math.sin(t * 0.9 + c.p) * 0.12;
      m.makeTranslation(c.x, yy, c.z); body.setMatrixAt(i, m);
      m.makeTranslation(c.x, yy + 0.2, c.z); fl.setMatrixAt(i, m);
    });
    body.instanceMatrix.needsUpdate = fl.instanceMatrix.needsUpdate = true;
  });
}

// ── 고딕 장식 부품 (한 번 만들어 여러 군데에 복사) ──
/* 다발 기둥: 가운데 굵은 기둥 + 양옆 가는 기둥 + 받침 + 기둥머리 */
function columnGeo(h) {
  return mergeGeos([
    [new THREE.CylinderGeometry(0.17, 0.17, h - 0.7, 8), M(0, h / 2, 0)],
    [new THREE.CylinderGeometry(0.09, 0.09, h - 0.7, 6), M(-0.2, h / 2, -0.04)],
    [new THREE.CylinderGeometry(0.09, 0.09, h - 0.7, 6), M(0.2, h / 2, -0.04)],
    [new THREE.BoxGeometry(0.66, 0.26, 0.44), M(0, 0.13, -0.04)],
    [new THREE.CylinderGeometry(0.3, 0.34, 0.14, 8), M(0, 0.33, 0)],
    [new THREE.CylinderGeometry(0.36, 0.2, 0.26, 8), M(0, h - 0.35, 0)],
    [new THREE.BoxGeometry(0.76, 0.12, 0.5), M(0, h - 0.16, -0.04)],
  ]);
}
const COL_GEO = columnGeo(WALL_H);
/* 벽의 뾰족 아치 장식 판 */
const PANEL_FRAME = archFrameGeo(1.5, 1.9, 0.75, 0.14, 0.1);
const PANEL_BACK = normalizeUV(new THREE.ShapeGeometry(pointedShape(1.26, 1.9, 0.62)));
const M_PANEL = new THREE.MeshLambertMaterial({ map: traceryTex });
/* 창문 */
const WIN_FRAME = archFrameGeo(1.25, 2.1, 0.7, 0.16, 0.16);
const WIN_GLASS = normalizeUV(new THREE.ShapeGeometry(pointedShape(0.95, 2.1, 0.55)));
const M_GLASS = new THREE.MeshBasicMaterial({ map: glassTex, color: 0xcfd8ff, fog: true });
/* 석상: 두건 쓴 마법사 (돌) */
function statueGeo() {
  const robe = new THREE.LatheGeometry([new THREE.Vector2(0.001, 0), new THREE.Vector2(0.36, 0), new THREE.Vector2(0.3, 0.5), new THREE.Vector2(0.24, 1.1), new THREE.Vector2(0.2, 1.45), new THREE.Vector2(0.001, 1.5)], 8);
  return mergeGeos([
    [new THREE.BoxGeometry(0.9, 0.9, 0.9), M(0, 0.45, 0)],
    [new THREE.BoxGeometry(1.02, 0.14, 1.02), M(0, 0.9, 0)],
    [new THREE.BoxGeometry(1.02, 0.12, 1.02), M(0, 0.06, 0)],
    [robe, M(0, 0.97, 0)],
    [new THREE.SphereGeometry(0.16, 7, 5), M(0, 2.55, 0.02)],
    [new THREE.ConeGeometry(0.22, 0.5, 7), M(0, 2.72, -0.02)],
    [new THREE.CylinderGeometry(0.035, 0.035, 2.1, 5), M(0.32, 2.0, 0.12)],
    [new THREE.OctahedronGeometry(0.11, 0), M(0.32, 3.1, 0.12)],
    [new THREE.BoxGeometry(0.5, 0.12, 0.18), M(0.1, 1.9, 0.2, 0, 1, 1, 1, 0, -0.3)],
  ]);
}
const STATUE_GEO = statueGeo();
function statue(x, z, rot) {
  const m = new THREE.Mesh(STATUE_GEO, M_STATUE);
  m.position.set(x, 0, z); m.rotation.y = rot; scene.add(m); occluders.push(m);
  return m;
}
/* 돌 화로 (큰 불) */
function brazier(x, z, scale = 1) {
  const g = new THREE.Group();
  const bowl = new THREE.LatheGeometry([new THREE.Vector2(0.001, 0), new THREE.Vector2(0.28, 0), new THREE.Vector2(0.18, 0.12), new THREE.Vector2(0.14, 0.7),
    new THREE.Vector2(0.3, 0.8), new THREE.Vector2(0.55, 1.0), new THREE.Vector2(0.6, 1.18), new THREE.Vector2(0.5, 1.2), new THREE.Vector2(0.001, 1.1)], 8);
  g.add(new THREE.Mesh(bowl, M_TRIM));
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; box(0.14, 0.2, 0.14, M_TRIM_D, Math.sin(a) * 0.56, 1.1, Math.cos(a) * 0.56, g); }
  const coals = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.08, 8), new THREE.MeshBasicMaterial({ color: 0xff5a1a })); coals.position.y = 1.18; g.add(coals);
  for (const [fx, fz, s] of [[0, 0, 2.3], [0.18, 0.1, 1.6], [-0.16, 0.12, 1.5], [0.05, -0.18, 1.7]]) flame(g, fx, 1.18, fz, s);
  g.scale.setScalar(scale);
  g.position.set(x, 0, z); scene.add(g); occluders.push(g);
  lightSpot(x, 2.2 * scale, z, 0xff9a50, 11, 10, 0.3);
  return g;
}
/* 쇠 샹들리에 */
const CHAND_IRON = mergeGeos([
  [new THREE.TorusGeometry(0.62, 0.035, 4, 14), M(0, 0, 0, 0, 1, 1, 1, Math.PI / 2)],
  [new THREE.TorusGeometry(0.32, 0.03, 4, 10), M(0, 0.35, 0, 0, 1, 1, 1, Math.PI / 2)],
  [new THREE.CylinderGeometry(0.03, 0.03, 0.6, 4), M(0, 0.25, 0)],
  [new THREE.BoxGeometry(0.03, 2.4, 0.03), M(0, 1.6, 0)],
  ...[0, 1, 2, 3].map(i => [new THREE.BoxGeometry(0.03, 0.55, 0.03), M(Math.sin(i * Math.PI / 2) * 0.32, 0.12, Math.cos(i * Math.PI / 2) * 0.32, 0, 1, 1, 1, 0.9 * Math.cos(i * Math.PI / 2), -0.9 * Math.sin(i * Math.PI / 2))]),
]);
const CHAND_CANDLES = mergeGeos([...Array(8)].map((_, i) => [new THREE.CylinderGeometry(0.035, 0.04, 0.2, 5), M(Math.sin(i * Math.PI / 4) * 0.62, 0.1, Math.cos(i * Math.PI / 4) * 0.62)]));
const CHAND_FLAMES = mergeGeos([...Array(8)].map((_, i) => [new THREE.ConeGeometry(0.05, 0.16, 4), M(Math.sin(i * Math.PI / 4) * 0.62, 0.28, Math.cos(i * Math.PI / 4) * 0.62)]));
const chandList = [];
function chandelier(x, y, z) { chandList.push(M(x, y, z)); lightSpot(x, y - 0.2, z, 0xffbe80, 8, 9, 0.12); }

/* 복도의 뾰족 아치 천장 (둥근 돌 껍질 + 갈빗대) */
const ribList = new Map();    // 너비 → 행렬 목록
function vaultShell(W, L, rise) {
  const n = 14, pos = [], uv = [], apex = archApex(W);
  const ys = [...Array(n + 1)].map((_, i) => { const x = -W / 2 + W * i / n; return [x, WALL_H + archY(x, W) * rise / apex]; });
  let arc = 0; const us = [0];
  for (let i = 1; i <= n; i++) { arc += Math.hypot(ys[i][0] - ys[i - 1][0], ys[i][1] - ys[i - 1][1]); us.push(arc); }
  for (let i = 0; i < n; i++) {
    const [x0, y0] = ys[i], [x1, y1] = ys[i + 1];
    const quad = [[x0, y0, 0, us[i], 0], [x1, y1, 0, us[i + 1], 0], [x0, y0, L, us[i], L], [x1, y1, 0, us[i + 1], 0], [x1, y1, L, us[i + 1], L], [x0, y0, L, us[i], L]];
    for (const [x, y, z, u, v] of quad) { pos.push(x, y, z); uv.push(u / 2, v / 2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  return geo;
}
function ribGeo(W, rise) {
  const apex = archApex(W), pts = [];
  for (let i = 0; i <= 16; i++) { const x = -W / 2 + W * i / 16; pts.push(new V3(x, WALL_H - 0.05 + archY(x, W) * rise / apex - 0.06, 0)); }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.09, 4, false);
}
const M_VAULT = new THREE.MeshLambertMaterial({ map: ashlarTex, color: 0xb8a890, side: THREE.DoubleSide });
const M_STONE_D = new THREE.MeshLambertMaterial({ map: ashlarTex, color: 0xb0a490, side: THREE.DoubleSide });
const roseTex = canvasTex(48, 48, (g) => {
  g.fillStyle = '#141018'; g.fillRect(0, 0, 48, 48);
  const pal = ['#5a6fc0', '#9fb8ff', '#c9b3ff', '#e8d48a', '#7a3a8a', '#4a8ab0'];
  for (let ring = 3; ring >= 0; ring--) {
    const n = 6 + ring * 4;
    for (let i = 0; i < n; i++) {
      g.fillStyle = pal[(i + ring) % pal.length];
      g.beginPath(); g.moveTo(24, 24); g.arc(24, 24, 6 + ring * 5.5, i * Math.PI * 2 / n + 0.04, (i + 1) * Math.PI * 2 / n - 0.04); g.closePath(); g.fill();
    }
  }
  g.fillStyle = '#ffe9a8'; g.beginPath(); g.arc(24, 24, 3, 0, Math.PI * 2); g.fill();
});
const M_ROSE = new THREE.MeshBasicMaterial({ map: roseTex, fog: true });
/** 복도 하나에 천장과 갈빗대, 기둥 자리를 만든다. along: 'x' | 'z' */
function vaultCorridor(a, along, bay, start, rise, opts) {
  const W = along === 'z' ? a.x1 - a.x0 : a.z1 - a.z0;
  const L = along === 'z' ? a.z1 - a.z0 : a.x1 - a.x0;
  const cx = (a.x0 + a.x1) / 2, cz = (a.z0 + a.z1) / 2;
  const shell = new THREE.Mesh(vaultShell(W + 0.02, L, rise), M_VAULT);
  if (along === 'z') shell.position.set(cx, 0, a.z0);
  else { shell.rotation.y = Math.PI / 2; shell.position.set(a.x0, 0, cz); }
  vaultGroup.add(shell);
  // 꼭대기 용마루 갈빗대
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, L), M_TRIM);
  ridge.position.set(cx, WALL_H + rise - 0.1, cz); if (along === 'x') ridge.rotation.y = Math.PI / 2;
  vaultGroup.add(ridge);
  // 복도 양 끝의 아치 벽 (천장과 벽 사이 빈틈 메우기)
  const tymp = new THREE.ShapeGeometry(new THREE.Shape(pointedPts(W + 0.02, 0, rise).slice(1, -1)));
  { const uv = tymp.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.5, uv.getY(i) * 0.5); }
  for (const [end, flip] of [[0, 1], [L, -1]]) {
    const t = new THREE.Mesh(tymp, M_STONE_D);
    if (along === 'z') { t.position.set(cx, WALL_H - 0.01, a.z0 + end); t.rotation.y = flip > 0 ? 0 : Math.PI; }
    else { t.position.set(a.x0 + end, WALL_H - 0.01, cz); t.rotation.y = flip > 0 ? Math.PI / 2 : -Math.PI / 2; }
    vaultGroup.add(t);
    if (opts && opts.rose) {
      const rose = new THREE.Mesh(new THREE.CircleGeometry(Math.min(rise * 0.42, W * 0.12), 16), M_ROSE);
      rose.position.copy(t.position); rose.position.y += rise * 0.45; rose.rotation.copy(t.rotation);
      rose.translateZ(0.03); vaultGroup.add(rose);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(Math.min(rise * 0.42, W * 0.12), 0.1, 4, 16), M_TRIM);
      ring.position.copy(rose.position); ring.rotation.copy(rose.rotation); vaultGroup.add(ring);
      lightSpot(rose.position.x, rose.position.y - 1, rose.position.z, 0x8fa0e8, 6, 12, 0.02);
    }
  }
  if (!ribList.has(W + '|' + rise)) ribList.set(W + '|' + rise, { geo: ribGeo(W, rise), list: [] });
  const ribs = ribList.get(W + '|' + rise);
  const pos = [];
  const a0 = along === 'z' ? a.z0 : a.x0, a1 = along === 'z' ? a.z1 : a.x1;
  for (let p = start; p <= a1 + 0.01; p += bay) {
    if (p < a0 - 0.01) continue;
    pos.push(p);
    ribs.list.push(along === 'z' ? M(cx, 0, p) : M(p, 0, cz, Math.PI / 2));
    const boss = along === 'z' ? M(cx, WALL_H + rise - 0.14, p) : M(p, WALL_H + rise - 0.14, cz);
    bossList.push(boss);
  }
  return { W, L, pos };
}
const bossList = [];

/* 복도 장식: 기둥·장식 판·창문·샹들리에·횃불 (벽 칸을 확인하며 놓는다) */
const reserved = [];           // 다른 장식이 이미 쓰는 벽 자리 {x0,z0,x1,z1}
const reserve = (x0, z0, x1, z1) => reserved.push({ x0, z0, x1, z1 });
const isReserved = (x, z) => reserved.some(r => x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1);
function solidWall(wx, wz) { const k = key(wx, wz); return walls.index.has(k) && !doorTileSet.has(k); }
function nearDoorTile(wx, wz, r) {
  for (const k of doorTileSet) { const [x, z] = k.split(',').map(Number); if (Math.abs(x - wx) <= r && Math.abs(z - wz) <= r) return true; }
  return false;
}
function nearBlocked(x, z, r) {
  for (const k of blocked) { const [bx, bz] = k.split(',').map(Number); if (Math.abs(bx + 0.5 - x) < r && Math.abs(bz + 0.5 - z) < r) return true; }
  return false;
}
function isOuter(wx, wz, dx, dz) {
  for (let i = 1; i <= 4; i++) if (isFloor(wx - dx * i, wz - dz * i)) return false;
  return true;
}
const colMats = [], panelMats = [], winMats = [], shaftQuads = [];
function decorateCorridor(a, along, opts) {
  const { pos } = vaultCorridor(a, along, opts.bay, opts.start, opts.rise);
  // 양쪽 벽: 'z' 복도면 서쪽(x0-1)·동쪽(x1) 벽, 'x' 복도면 북쪽(z0-1)·남쪽(z1) 벽
  const sides = along === 'z'
    ? [{ fixed: a.x0 - 1, dx: 1, dz: 0 }, { fixed: a.x1, dx: -1, dz: 0 }]
    : [{ fixed: a.z0 - 1, dx: 0, dz: 1 }, { fixed: a.z1, dx: 0, dz: -1 }];
  const tileAt = (s, p) => along === 'z' ? [s.fixed, Math.floor(p)] : [Math.floor(p), s.fixed];
  const facePos = (s, p, out) => along === 'z' ? [s.fixed + 0.5 + s.dx * out, p] : [p, s.fixed + 0.5 + s.dz * out];
  pos.forEach((p, i) => {
    for (const s of sides) {
      const [w1x, w1z] = tileAt(s, p - 0.3), [w2x, w2z] = tileAt(s, p + 0.3);
      if (!solidWall(w1x, w1z) || !solidWall(w2x, w2z) || nearDoorTile(w1x, w1z, 1)) continue;
      const [fx, fz] = facePos(s, p, 0.62);
      if (isReserved(fx, fz) || nearBlocked(fx, fz, 0.9)) continue;
      const m = M(fx, 0, fz, Math.atan2(s.dx, s.dz));
      colMats.push(m); attachLater.push([key(w1x, w1z), 'col', colMats.length - 1, m]);
      if (i % 2 === 0 && !opts.noSconce) {
        const [sx, sz] = facePos(s, p, 0.8);
        sconce(sx, sz, Math.atan2(s.dx, s.dz), 2.5);
      }
    }
    // 칸 가운데 (다음 기둥까지)
    if (i === pos.length - 1) return;
    const mid = (p + pos[i + 1]) / 2;
    if (i % 2 === 1 || opts.everyChandelier) chandelier(along === 'z' ? (a.x0 + a.x1) / 2 : mid, WALL_H + opts.rise - 2.1, along === 'z' ? mid : (a.z0 + a.z1) / 2);
    for (const s of sides) {
      const [w1x, w1z] = tileAt(s, mid - 0.6), [w2x, w2z] = tileAt(s, mid + 0.6), [w3x, w3z] = tileAt(s, mid);
      if (!solidWall(w1x, w1z) || !solidWall(w2x, w2z) || !solidWall(w3x, w3z) || nearDoorTile(w3x, w3z, 1)) continue;
      const [fx, fz] = facePos(s, mid, 0.5);
      if (isReserved(fx, fz)) continue;
      const rot = Math.atan2(s.dx, s.dz);
      const choice = opts.pick ? opts.pick(i, s, isOuter(w3x, w3z, s.dx, s.dz)) : (isOuter(w3x, w3z, s.dx, s.dz) ? 'window' : 'panel');
      if (choice === 'window') {
        const m = M(fx + s.dx * 0.01, 1.25, fz + s.dz * 0.01, rot);
        winMats.push(m); attachLater.push([key(w3x, w3z), 'win', winMats.length - 1, m]);
        shaftQuads.push({ x: fx, z: fz, dx: s.dx, dz: s.dz, along });
      } else if (choice === 'panel' || choice === 'statue') {
        const m = M(fx + s.dx * 0.01, 0.5, fz + s.dz * 0.01, rot);
        panelMats.push(m); attachLater.push([key(w3x, w3z), 'panel', panelMats.length - 1, m]);
        if (choice === 'statue') { const [sx, sz] = facePos(s, mid, 1.15); statue(sx, sz, rot); }
      } else if (choice === 'banner') {
        const h = opts.bannerColor ? opts.bannerColor(i) : 0x5a1a1e;
        banner(fx + s.dx * 0.05, fz + s.dz * 0.05, rot, h, 0xd9a441, 2.5, 2.4);
      }
    }
  });
}
const attachLater = [];
function finishKits() {
  const colIm = instanced(COL_GEO, M_TRIM, colMats);
  const pf = instanced(PANEL_FRAME, M_TRIM, panelMats), pb = instanced(PANEL_BACK, M_PANEL, panelMats.map(m => m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.02))));
  const wf = instanced(WIN_FRAME, M_TRIM, winMats), wg = instanced(WIN_GLASS, M_GLASS, winMats.map(m => m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.03))));
  for (const [k, kind, i, m] of attachLater) {
    if (kind === 'col') attach(k, colIm, i, m);
    if (kind === 'panel') { attach(k, pf, i, m); attach(k, pb, i, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.02))); }
    if (kind === 'win') { attach(k, wf, i, m); attach(k, wg, i, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.03))); }
  }
  for (const { geo, list } of ribList.values()) { const im = instanced(geo, M_TRIM, list); scene.remove(im); vaultGroup.add(im); }
  const bosses = instanced(new THREE.DodecahedronGeometry(0.17, 0), M_GOLD, bossList); scene.remove(bosses); vaultGroup.add(bosses);
  instanced(CHAND_IRON, M_IRON, chandList); instanced(CHAND_CANDLES, M_CANDLE, chandList);
  const cf = instanced(CHAND_FLAMES, M_FLAME_CORE, chandList);
  // 달빛 줄기 (창문 → 바닥)
  if (shaftQuads.length) {
    const pos = [], uv = [], pools = [];
    for (const q of shaftQuads) {
      const ix = q.dx, iz = q.dz;           // 안쪽 방향
      const px = q.along === 'z' ? 0 : 0.45, pz = q.along === 'z' ? 0.45 : 0;    // 창 너비 방향
      const top = [[q.x - px, 3.4, q.z - pz], [q.x + px, 3.4, q.z + pz]];
      const bot = [[q.x - px + ix * 2.6 + px * 0.6, 0.02, q.z - pz + iz * 2.6 + pz * 0.6], [q.x + px + ix * 2.6 + px * 0.6, 0.02, q.z + pz + iz * 2.6 + pz * 0.6]];
      const quad = [[top[0], 0, 0], [top[1], 1, 0], [bot[0], 0, 1], [top[1], 1, 0], [bot[1], 1, 1], [bot[0], 0, 1]];
      for (const [p, u, v] of quad) { pos.push(...p); uv.push(u, 1 - v); }
      pools.push(M(q.x + ix * 2.3, 0.025, q.z + iz * 2.3));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const shafts = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: shaftTex, color: 0x6f86d8, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true }));
    scene.add(shafts);
    instanced(new THREE.PlaneGeometry(1.6, 2.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: poolTex, color: 0x5a6cb0, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }), pools);
    animated.push((t) => { shafts.material.opacity = 0.18 + Math.sin(t * 0.7) * 0.04; });
  }
  // 샹들리에 불꽃 깜빡임
  animated.push((t) => { M_FLAME_CORE.color.setHSL(0.13, 1, 0.82 + Math.sin(t * 11) * 0.04); });
}

/* 현관 홀: 큰 다발 기둥, 양옆 계단과 위층 난간, 석상, 화로, 큰 천장 */
function buildEntranceHall() {
  const big = columnGeo(WALL_H + 2.6);
  const ms = [[31, 52], [45, 52], [31, 61], [45, 61]].map(([x, z]) => M(x + 0.5, 0, z + 0.5, 0, 1.5, 1, 1.5));
  for (const m of ms) { const c = new THREE.Mesh(big, M_TRIM); c.applyMatrix4(m); scene.add(c); occluders.push(c); }
  // 큰 뾰족 아치 천장 (동서로 긴 방향)
  const hallArea = areas.find(a => a.name === '현관 홀');
  vaultCorridor(hallArea, 'x', 3.4, hallArea.x0 + 1.7, 3.0, { rose: true });
  // 양옆 돌계단 (남 → 북으로 올라감) + 돌 난간
  const hs = { stone: [], rail: [], runner: [] };
  for (const sx of [30.5, 46.5]) {
    const inner = sx < 38 ? 0.45 : -0.45;
    for (let i = 0; i < 16; i++) {
      const z = 60.75 - i * 0.48, h = 0.21 * (i + 1);
      hs.stone.push([new THREE.BoxGeometry(1.0, h, 0.5), M(sx, h / 2, z)]);
      hs.stone.push([new THREE.BoxGeometry(1.04, 0.05, 0.06), M(sx, h - 0.02, z + 0.25)]);
      hs.runner.push([new THREE.BoxGeometry(0.6, 0.03, 0.5), M(sx, h + 0.012, z)]);
      hs.rail.push([BALUSTER, M(sx + inner, h + 0.28, z)]);
    }
    const len = Math.hypot(16 * 0.48, 16 * 0.21), slope = Math.atan2(16 * 0.21, 16 * 0.48);
    hs.rail.push([new THREE.BoxGeometry(0.15, 0.09, len), M(sx + inner, 1.68 + 0.92 - 0.1, 57.15, 0, 1, 1, 1, slope)]);
    hs.rail.push([NEWEL, M(sx + inner, 0, 61.0)]);
  }
  // 위층 회랑 (북쪽 벽을 따라): 돌판 + 받침 몰딩 + 돌 난간
  for (const [x0, x1] of [[30, 34], [43, 47]]) {
    const l = { x0, x1, z0: 50, z1: 51.5, y: 3.66 };
    landingSlab(hs, l, [[x0, 51.5, x1, 51.5, 0, 1]]);
    railLine(hs, x0 + (x0 < 38 ? 1.1 : 0.2), 51.38, x1 - (x1 > 38 ? 1.1 : 0.2), 51.38, l.y);
  }
  scene.add(new THREE.Mesh(mergeGeos(hs.stone), M_STEP));
  scene.add(new THREE.Mesh(mergeGeos(hs.rail), M_RAIL));
  scene.add(new THREE.Mesh(mergeGeos(hs.runner), M_RUNNER));
  // 천장: 칸마다 대각선 갈빗대 (돌 궁륭으로 보이게)
  {
    const W = hallArea.z1 - hallArea.z0, zc = (hallArea.z0 + hallArea.z1) / 2, apex = archApex(W), rise = 3.0, list = [];
    for (let xa = hallArea.x0 + 1.7; xa + 3.4 <= hallArea.x1 + 0.01; xa += 3.4) {
      for (const dir of [1, -1]) {
        const pts = [];
        for (let i = 0; i <= 16; i++) {
          const sN = i / 16, x = xa + 3.4 * sN, z = dir > 0 ? hallArea.z0 + W * sN : hallArea.z1 - W * sN;
          pts.push(new V3(x, WALL_H - 0.1 + archY(z - zc, W) * rise / apex - 0.05, z));
        }
        list.push([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.08, 4, false), null]);
      }
    }
    vaultGroup.add(new THREE.Mesh(mergeGeos(list), M_TRIM));
  }
  // 따뜻한 빛 웅덩이 (바닥)
  const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, color: 0xffa860, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false });
  instanced(new THREE.PlaneGeometry(5.5, 5.5).rotateX(-Math.PI / 2), poolMat, [M(38.5, 0.03, 57), M(35.5, 0.03, 61.8, 0, 0.6), M(41.5, 0.03, 61.8, 0, 0.6), M(33, 0.03, 55.5, 0, 0.7), M(44, 0.03, 55.5, 0, 0.7)]);
  // 석상 (회랑 아래), 정문 옆 화로
  statue(32.5, 50.6, 0); statue(45.5, 50.6, 0);
  brazier(35.5, 62.5, 1.1); brazier(41.5, 62.5, 1.1);
  // 홀 벽 횃불
  for (const z of [54.5, 58.5]) { sconce(30.0 + 0.05, z, Math.PI / 2, 2.6); sconce(47.0 - 0.05, z, -Math.PI / 2, 2.6); }
  chandelier(38.5, WALL_H + 3.0 - 2.4, 57);
  lightSpot(38.5, 4.5, 57, 0xffc080, 12, 15, 0.08);
  lightSpot(33, 3.2, 56, 0xffb070, 8.5, 10, 0.1); lightSpot(44, 3.2, 56, 0xffb070, 8.5, 10, 0.1);
  lightSpot(38.5, 6.4, 53, 0xffc890, 7, 9, 0.05); lightSpot(38.5, 6.4, 61, 0xffc890, 7, 9, 0.05);   // 천장 궁륭을 비추는 빛
}

function buildDecor() {
  buildEntranceHall();
  // 큰 정문 (남쪽, 장식용)
  const gate = buildArchDoor(3.6, 3.0, 1.3, 0xc8b8a8, true);
  gate.group.position.set(38.5, 0, 63.9); gate.group.rotation.y = Math.PI; scene.add(gate.group); occluders.push(gate.group);
  if (gate.leaves) gate.leaves.forEach((l, i) => { l.rotation.y = i ? -1.35 : 1.35; });   // 안뜰로 열려 있다
  candleCloud(38.5, 57, 14, 11, 40, 4.6);
  candleCloud(39, 26.5, 72, 5, 60, 3.6);
  buildGrandStair();          // 움직이는 계단이 있는 대계단 탑 (MOVING_STAIR 비밀은 계단을 타면 찾는다)
  // 중앙 복도: 초상화들 (하나는 졸고 있다)
  const pcolors = ['#2a3a5a', '#4a2a2a', '#2a4a3a', '#4a3a2a'];
  for (let i = 0; i < 4; i++) {
    const z = 33 + i * 4.5;
    portrait(34.0 + 0.06, z, Math.PI / 2, pcolors[i]);
    if (i !== 0) portrait(43.0 - 0.06, z + 2, -Math.PI / 2, pcolors[(i + 2) % 4]);
  }
  reserve(33.5, 30, 43.5, 50);   // 중앙 복도 가운데 칸 장식은 초상화로
  const sleepy = portrait(43.0 - 0.06, 35, -Math.PI / 2, '#3a2a5c', true);
  const zzz = document.createElement('div'); zzz.className = 'cw-me-tag cw-zzz'; zzz.textContent = 'Zzz…';
  container.appendChild(zzz);
  clickables.push({ obj: sleepy, key: 'PORTRAIT', tag: zzz, pos: new THREE.Vector3(42.9, 3.0, 35), msg: '"흠냐… 누가 날 깨우는 거냐…"', hint: '살펴보기' });
  // 서쪽/동쪽 복도 갑옷, 동쪽 갑옷 뒤엔 검은 고양이
  armour(1.5, 40.5, Math.PI / 2); armour(1.5, 52.5, Math.PI / 2);
  armour(76.5, 53.5, -Math.PI / 2); armour(76.5, 41.5, -Math.PI / 2); armour(76.5, 33.5, -Math.PI / 2);
  const cat = new THREE.Group(), fur = mat(0x141214);
  box(0.4, 0.22, 0.2, fur, 0, 0.18, 0, cat); box(0.2, 0.2, 0.2, fur, 0.24, 0.32, 0, cat);
  box(0.05, 0.08, 0.05, fur, 0.2, 0.46, -0.06, cat); box(0.05, 0.08, 0.05, fur, 0.2, 0.46, 0.06, cat);
  box(0.04, 0.04, 0.02, new THREE.MeshBasicMaterial({ color: 0xffe066 }), 0.35, 0.34, -0.05, cat); box(0.04, 0.04, 0.02, new THREE.MeshBasicMaterial({ color: 0xffe066 }), 0.35, 0.34, 0.05, cat);
  const tail = box(0.05, 0.3, 0.05, fur, -0.22, 0.35, 0, cat);
  cat.position.set(76.5, 0, 52.4); cat.rotation.y = Math.PI; scene.add(cat);
  animated.push((t) => { tail.rotation.z = Math.sin(t * 3) * 0.4; });
  triggers.push({ key: 'BLACK_CAT', x: 76.5, z: 52.4, r: 0.9, on: () => { cat.position.y = 0; animated.push((t) => { cat.position.y = Math.abs(Math.sin(t * 6)) * 0.15; }); } });
  // 화장실: 칸막이, 세면대, 거울, 유령
  const stall = mat(0x2c4640), brass = mat(0xb8913a);
  for (let x = 10; x <= 15; x++) {
    box(0.06, 2.0, 1.0, stall, x, 1.05, 51.5);
    box(0.88, 1.75, 0.06, mat(0x355650), x + 0.5, 1.0, 51.98);
    box(0.06, 0.06, 0.04, brass, x + 0.8, 1.0, 52.02);
  }
  box(0.06, 2.0, 1.0, stall, 16, 1.05, 51.5);
  box(6.2, 0.1, 0.1, brass, 13, 2.08, 51.98);
  for (let x = 10; x <= 14; x++) {
    const sk = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0.06, 0), new THREE.Vector2(0.1, 0.55), new THREE.Vector2(0.32, 0.72), new THREE.Vector2(0.34, 0.86), new THREE.Vector2(0.26, 0.84), new THREE.Vector2(0.001, 0.74)], 8), mat(0xe2ddd0));
    sk.position.set(x + 0.5, 0, 59.45); scene.add(sk);
    box(0.06, 0.22, 0.06, brass, x + 0.5, 0.98, 59.75); box(0.06, 0.06, 0.2, brass, x + 0.5, 1.07, 59.66);
  }
  const mirror = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.3), new THREE.MeshLambertMaterial({ color: 0x8aa4b4, emissive: 0x1a2a34 }));
  mirror.position.set(12.5, 2.05, 59.94); mirror.rotation.y = Math.PI; scene.add(mirror); occluders.push(mirror);
  box(5.2, 0.12, 0.08, brass, 12.5, 2.76, 59.94); box(5.2, 0.12, 0.08, brass, 12.5, 1.36, 59.94);
  lightSpot(12.5, 3.2, 55.5, 0x9fc8e8, 8, 10, 0.05);
  // 뱀 무늬 세면대 (x=12): 초록 눈이 아주 작게 빛난다
  const snake = box(0.16, 0.05, 0.04, new THREE.MeshBasicMaterial({ color: 0x3fbf6a }), 12.5, 0.66, 59.13);
  animated.push((t) => { snake.material.color.setHSL(0.38, 0.6, 0.3 + Math.abs(Math.sin(t * 1.3)) * 0.15); });
  const sink = { obj: snake, key: 'CHAMBER', taps: 0, pos: new THREE.Vector3(12.5, 1.3, 59.2), big: true, hint: '살펴보기' };
  clickables.push(sink);
  sinkHitbox = box(0.9, 1.0, 0.7, new THREE.MeshBasicMaterial({ visible: false }), 12.5, 0.5, 59.5);
  sinkHitbox.userData.clickRef = sink;
  const ghost = new THREE.Group();
  const gm = new THREE.MeshLambertMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0, emissive: 0x4a6a8a, depthWrite: false });
  const gbody = new THREE.Mesh(new THREE.LatheGeometry([new THREE.Vector2(0.001, 0), new THREE.Vector2(0.3, 0.05), new THREE.Vector2(0.24, 0.6), new THREE.Vector2(0.2, 0.9), new THREE.Vector2(0.001, 1.0)], 7), gm);
  gbody.position.y = 0.5; ghost.add(gbody);
  const ghead = new THREE.Mesh(new THREE.SphereGeometry(0.2, 7, 5), gm); ghead.position.y = 1.6; ghost.add(ghead);
  box(0.06, 0.06, 0.02, 0x1a1a2a, -0.08, 1.63, 0.19, ghost); box(0.06, 0.06, 0.02, 0x1a1a2a, 0.08, 1.63, 0.19, ghost);
  ghost.position.set(15.5, 0, 51.5); scene.add(ghost);
  let ghostOn = 0;
  animated.push((t, dt) => {
    gm.opacity += ((ghostOn ? 0.6 : 0) - gm.opacity) * Math.min(1, dt * 3);
    ghost.position.y = 0.3 + Math.sin(t * 2) * 0.12;
  });
  triggers.push({ key: 'TOILET_GHOST', x: 15.5, z: 53, r: 1.1, on: () => { ghostOn = 1; } });
  // 천문탑: 나선 계단(관측탑 입구) + 별 지도 바닥 + 둘레 기둥
  buildSpiralStair();
  const starFloor = new THREE.Mesh(new THREE.CircleGeometry(5.4, 32).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: canvasTex(96, 96, (g) => {
    g.fillStyle = '#1b1f3c'; g.fillRect(0, 0, 96, 96);
    const r = rand(42); for (let i = 0; i < 120; i++) { g.fillStyle = r() > 0.8 ? '#ffd66b' : '#c8c8ff'; g.fillRect(Math.floor(r() * 96), Math.floor(r() * 96), 1, 1); }
    g.strokeStyle = '#d9a441'; g.lineWidth = 2; g.beginPath(); g.arc(48, 48, 45, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 1; g.beginPath(); g.arc(48, 48, 32, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; g.beginPath(); g.moveTo(48 + Math.cos(a) * 32, 48 + Math.sin(a) * 32); g.lineTo(48 + Math.cos(a) * 45, 48 + Math.sin(a) * 45); g.stroke(); }
  }), emissive: 0x0a0c1e }));
  starFloor.position.set(TX, 0.03, TZ); scene.add(starFloor);
  const tcols = [];
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + 0.26; tcols.push(M(TX + Math.cos(a) * 6.75, 0, TZ + Math.sin(a) * 6.75, -a - Math.PI / 2)); }
  const tci = instanced(COL_GEO, M_TRIM, tcols);
  tcols.forEach((m, i) => {
    const p = new V3().setFromMatrixPosition(m);
    let best = null, bd = 9;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const k = key(Math.floor(p.x) + dx, Math.floor(p.z) + dz); if (walls.index.has(k)) { const d = Math.abs(dx) + Math.abs(dz); if (d < bd) { bd = d; best = k; } } }
    if (best) attach(best, tci, i, m);
  });
  lightSpot(TX, 3.6, TZ, 0x9fb4ff, 12, 11, 0.05);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; sconce(TX + Math.cos(a) * 6.55, TZ + Math.sin(a) * 6.55, Math.atan2(-Math.cos(a), -Math.sin(a)), 2.6); }
  // 7층 복도: 춤추는 마법사 태피스트리 (빈 벽 맞은편)
  const tap = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.0), new THREE.MeshLambertMaterial({ map: canvasTex(24, 20, (g) => {
    g.fillStyle = '#5a2a3a'; g.fillRect(0, 0, 24, 20); g.fillStyle = '#d9a441'; g.fillRect(0, 0, 24, 1); g.fillRect(0, 19, 24, 1);
    for (let i = 0; i < 3; i++) { g.fillStyle = '#e8c39a'; g.fillRect(4 + i * 7, 6, 2, 2); g.fillStyle = '#3a3a6a'; g.fillRect(3 + i * 7, 8, 4, 6); g.fillStyle = '#d9a441'; g.fillRect(2 + i * 7, 9, 1, 1); g.fillRect(7 + i * 7, 9, 1, 1); }
    g.fillStyle = '#8a3a4a'; for (let x = 0; x < 24; x += 3) g.fillRect(x, 17, 2, 1);
  }) }));
  tap.position.set(33.94, 2.2, 12.5); tap.rotation.y = -Math.PI / 2; scene.add(tap);
  const rod = box(0.06, 0.06, 2.7, M_IRON, 33.92, 3.25, 12.5);
  reserve(33.5, 10, 34.5, 15);     // 태피스트리 자리
  reserve(27.5, 9.5, 28.5, 15.5); // 필요의 방 빈 벽은 비워 둔다
  // 큰 방 쪽 따뜻한 빛
  lightSpot(38.5, 3.4, 25, 0xffb070, 10, 14, 0.05);
  lightSpot(56.5, 3.4, 11, 0xffb070, 8, 14, 0.05);
  buildOutdoors();             // 안뜰 · 물약 교실 · 금지된 숲 (v8)
}
function decorateAllCorridors() {
  const A = (n) => areas.find(a => a.name === n);
  const houses = ['STAR', 'MOON', 'DAWN', 'FOREST'];
  const hc = (i) => new THREE.Color(C.houseColors?.[houses[i % 4]] || '#7a1f22').multiplyScalar(0.5).getHex();
  decorateCorridor(A('대계단 복도'), 'x', { bay: 3, start: 1.5, rise: 2.6,
    pick: (i, s, outer) => (s.dz === 1 ? (i % 3 === 1 ? 'banner' : outer ? 'window' : 'panel') : (outer ? (i % 4 === 2 ? 'statue' : 'window') : 'panel')),
    bannerColor: (i) => hc(Math.floor(i / 3)) });
  decorateCorridor(A('중앙 복도'), 'z', { bay: 3.3, start: 30.1, rise: 2.8 });
  decorateCorridor(A('도서관 회랑'), 'x', { bay: 3.2, start: 77.6, rise: 3.2, everyChandelier: true,
    pick: (i, s, outer) => (s.dz === 1 ? 'panel' : (outer ? 'window' : 'panel')) });
  decorateCorridor(A('서쪽 복도'), 'z', { bay: 3, start: 30, rise: 2.5, pick: (i, s, outer) => outer ? 'window' : (i % 3 === 0 ? 'statue' : 'panel') });
  decorateCorridor(A('동쪽 복도'), 'z', { bay: 3, start: 30, rise: 2.5, pick: (i, s, outer) => outer ? 'window' : (i % 3 === 1 ? 'statue' : 'panel') });
  const cr = A('교실 복도');
  decorateCorridor(cr, 'z', { bay: 4, start: 21.5 - 4 * Math.floor((21.5 - cr.z0) / 4), rise: 2.3 });
  decorateCorridor(A('7층 복도'), 'z', { bay: 3, start: 5.5, rise: 2.1, pick: (i, s, outer) => outer ? 'window' : 'panel' });
}
let sinkHitbox = null;

// ── 문 ──
const doorTileSet = new Set();
function doorKindLabel(d) {
  if (d.kind === 'STAIRS') return '🔭 천문탑 나선 계단';
  return d.kind === 'HALL' ? '🏰 대연회장 문' : d.kind === 'LIBRARY' ? '📚 대도서관 문' : d.kind === 'LOUNGE' ? '🛋️ 기숙사 휴게실' : d.kind === 'SECRET' ? '✨ 숨겨진 문' : d.theme === 'OBSERVATORY' ? '🔭 천문탑 계단' : '🚪 자습실 문';
}
/** 뾰족 아치 문: 돌 문틀 + 참나무 문짝 (경첩 축으로 열림) */
function buildArchDoor(w, sh, rise, leafTint = 0xffffff, double = false) {
  const g = new THREE.Group();
  const frame = new THREE.Mesh(archFrameGeo(w + 0.6, sh, rise + 0.3, 0.32, 0.36), M_TRIM);
  frame.position.z = -0.18; g.add(frame);
  // 문 위 벽 메우기 (돌)
  const fill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, WALL_H - sh, 0.5), M_STONE);
  fill.position.set(0, sh + (WALL_H - sh) / 2, -0.45); g.add(fill);
  const leafMat = new THREE.MeshLambertMaterial({ map: oakTex, color: leafTint });
  const leaves = [];
  const parts = double ? [[-w / 2, w / 2, 1], [w / 2, w / 2, -1]] : [[-w / 2, w, 1]];
  for (const [hx, lw, dir] of parts) {
    const pivot = new THREE.Group(); pivot.position.set(hx, 0, 0); g.add(pivot);
    const pts = pointedPts(w, sh, rise).filter(p => dir > 0 ? (double ? p.x <= 0.0001 : true) : p.x >= -0.0001);
    if (double) pts.push(new THREE.Vector2(0, 0));
    const shape = new THREE.Shape(pts);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: false });
    const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.0, uv.getY(i) * 0.5);
    geo.translate(-hx, 0, 0);
    const leaf = new THREE.Mesh(geo, leafMat); pivot.add(leaf);
    // 쇠띠와 손잡이
    for (const y of [0.55, sh - 0.3]) { const strap = box(lw * 0.9, 0.08, 0.04, M_IRON, dir * lw * 0.45, y, 0.12, pivot); }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.02, 4, 8), M_GOLD); ring.position.set(dir * lw * 0.82, sh * 0.48, 0.14); pivot.add(ring);
    leaves.push(pivot);
  }
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.1), new THREE.MeshBasicMaterial({ color: 0xffc35a }));
  glow.position.set(0, 0.05, 0.12); g.add(glow);
  return { group: g, leaf: leaves[0], leaves, glow };
}

/* ── 천문탑 가운데 나선 계단: 문 대신 이 계단을 누르면 관측탑으로 올라간다 ── */
const spiral = { group: null, hoverMats: [] };
const SP_N = 24, SP_STEP = 0.4, SP_RISE = 0.23, SP_R = 1.45;
const spAngle = (i) => -Math.PI / 2 + i * SP_STEP;            // 첫 계단은 남쪽(입구 쪽)을 본다
function buildSpiralStair() {
  const g = new THREE.Group(); g.position.set(TX, 0, TZ); scene.add(g);
  const top = SP_N * SP_RISE + 0.3;
  const M_SP = new THREE.MeshLambertMaterial({ map: ashlarTex, color: 0xe6dac4 });
  const M_SP_D = new THREE.MeshLambertMaterial({ map: ashlarTex, color: 0xbcae95 });
  const M_BRASS = new THREE.MeshLambertMaterial({ color: 0xc9953a, emissive: 0x2a1a04 });
  spiral.hoverMats = [M_SP, M_BRASS];
  // 가운데 기둥 (받침 + 몸통 + 머리)
  const core = mergeGeos([
    [new THREE.CylinderGeometry(0.42, 0.5, 0.35, 10), M(0, 0.175, 0)],
    [new THREE.CylinderGeometry(0.3, 0.33, top + 0.6, 10), M(0, (top + 0.6) / 2, 0)],
    [new THREE.CylinderGeometry(0.44, 0.32, 0.3, 10), M(0, top + 0.6, 0)],
  ]);
  g.add(new THREE.Mesh(core, M_SP_D));
  // 부채꼴 디딤판 + 앞코
  const steps = [], noses = [], posts = [];
  for (let i = 0; i < SP_N; i++) {
    const a = spAngle(i), y = 0.12 + i * SP_RISE;
    steps.push([new THREE.CylinderGeometry(SP_R, SP_R, 0.16, 6, 1, false, 0, SP_STEP * 1.18), M(0, y, 0, a - SP_STEP * 0.59 + Math.PI / 2)]);
    noses.push([new THREE.BoxGeometry(SP_R - 0.3, 0.06, 0.07), M(Math.cos(a) * (SP_R / 2 + 0.15), y + 0.09, -Math.sin(a) * (SP_R / 2 + 0.15), a)]);
    posts.push([new THREE.CylinderGeometry(0.035, 0.035, 0.85, 4), M(Math.cos(a) * (SP_R - 0.06), y + 0.5, -Math.sin(a) * (SP_R - 0.06))]);
  }
  g.add(new THREE.Mesh(mergeGeos(steps), M_SP));
  g.add(new THREE.Mesh(mergeGeos(noses), M_SP_D));
  g.add(new THREE.Mesh(mergeGeos(posts), M_IRON));
  // 놋쇠 손잡이 + 아래쪽 돌 띠 (나선)
  class Helix extends THREE.Curve {
    constructor(r, y0) { super(); this.r = r; this.y0 = y0; }
    getPoint(u, out = new V3()) { const i = u * (SP_N - 1), a = spAngle(i); return out.set(Math.cos(a) * this.r, this.y0 + i * SP_RISE, -Math.sin(a) * this.r); }
  }
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new Helix(SP_R - 0.06, 1.0), 96, 0.05, 5), M_BRASS));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new Helix(SP_R - 0.12, -0.05), 96, 0.1, 4), M_SP_D));
  // 계단 기둥 위 촛불 세 개
  for (const i of [3, 10, 17]) {
    const a = spAngle(i), y = 0.12 + i * SP_RISE + 0.95;
    const cx = Math.cos(a) * (SP_R - 0.06), cz = -Math.sin(a) * (SP_R - 0.06);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.05, 0.08, 6), M_BRASS); cup.position.set(cx, y, cz); g.add(cup);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.16, 5), M_CANDLE); c.position.set(cx, y + 0.1, cz); g.add(c);
    flame(g, cx, y + 0.18, cz, 0.9);
    lightSpot(TX + cx, y + 0.3, TZ + cz, 0xffb874, 4, 5, 0.25);
  }
  // 꼭대기: 돌 고리 + 별이 보이는 구멍 + 내려오는 별빛
  const ringY = top + 0.9;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.2, 5, 16), M_SP_D); ring.rotation.x = Math.PI / 2; ring.position.y = ringY; g.add(ring);
  const skyTex = canvasTex(48, 48, (c) => {
    c.fillStyle = '#070a1c'; c.fillRect(0, 0, 48, 48);
    const r = rand(7); for (let i = 0; i < 70; i++) { c.fillStyle = r() > 0.85 ? '#ffe7a0' : r() > 0.5 ? '#c8d4ff' : '#6f7cc0'; c.fillRect(Math.floor(r() * 48), Math.floor(r() * 48), 1, 1); }
    c.fillStyle = 'rgba(140,150,255,.18)'; for (let i = 0; i < 48; i++) c.fillRect(i, Math.floor(20 + Math.sin(i / 7) * 6), 1, 3);
  });
  const hole = new THREE.Mesh(new THREE.CircleGeometry(1.62, 16), new THREE.MeshBasicMaterial({ map: skyTex, fog: false }));
  hole.rotation.x = Math.PI / 2; hole.position.y = ringY + 0.02; g.add(hole);
  const beamMat = new THREE.MeshBasicMaterial({ map: shaftTex, color: 0x8fa6ff, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.95, ringY, 12, 1, true), beamMat); beam.position.y = ringY / 2; g.add(beam);
  lightSpot(TX, ringY - 0.5, TZ, 0x9fb4ff, 7, 8, 0.06);
  lightSpot(TX + 0.4, 1.9, TZ + 2.0, 0xffc488, 5, 6, 0.12);     // 계단 앞 따뜻한 빛
  // 반짝이며 내려오는 별가루
  const n = 46, pos = new Float32Array(n * 3), r = rand(19);
  for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, d = 0.3 + r() * 1.5; pos[i * 3] = Math.cos(a) * d; pos[i * 3 + 1] = r() * ringY; pos[i * 3 + 2] = Math.sin(a) * d; }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const sparks = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdfe6ff, size: 0.07, transparent: true, opacity: 0.85, depthWrite: false }));
  g.add(sparks);
  animated.push((t, dt) => {
    const a = sg.attributes.position;
    for (let i = 0; i < n; i++) { let y = a.getY(i) - dt * (0.25 + (i % 5) * 0.06); if (y < 0) y += ringY; a.setY(i, y); }
    a.needsUpdate = true;
    beamMat.opacity = 0.28 + Math.sin(t * 0.8) * 0.05;
  });
  // 계단 앞 놋쇠 안내판
  const plaqueTex = canvasTex(48, 24, (c) => {
    c.fillStyle = '#3a2410'; c.fillRect(0, 0, 48, 24); c.fillStyle = '#c9953a'; c.fillRect(1, 1, 46, 22); c.fillStyle = '#7a5418'; c.fillRect(3, 3, 42, 18);
    c.fillStyle = '#f3dc9a'; c.font = 'bold 8px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('✦ 관측탑 ✦', 24, 9); c.fillText('↑ 위로', 24, 17);
  });
  const ped = new THREE.Group(); ped.position.set(21.5, 0, 18.6); ped.rotation.y = -0.5; scene.add(ped);
  ped.add(new THREE.Mesh(mergeGeos([[new THREE.BoxGeometry(0.5, 0.12, 0.4), M(0, 0.06, 0)], [new THREE.BoxGeometry(0.16, 0.85, 0.16), M(0, 0.5, 0)]]), M_SP_D));
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.38, 0.05), [M_BRASS, M_BRASS, M_BRASS, M_BRASS, new THREE.MeshLambertMaterial({ map: plaqueTex, emissive: 0x1a1006 }), M_BRASS]);
  plaque.position.set(0, 1.02, 0); plaque.rotation.x = -0.5; ped.add(plaque);
  occluders.push(g);
  spiral.group = g; spiral.ped = ped;
}
/* 문 위 방패 문장 (기숙사 휴게실·대연회장) */
function crestPlate(emoji, color) {
  const tex = canvasTex(32, 36, (g) => {
    g.fillStyle = '#1c140f'; g.beginPath(); g.moveTo(2, 2); g.lineTo(30, 2); g.lineTo(30, 20); g.quadraticCurveTo(30, 30, 16, 35); g.quadraticCurveTo(2, 30, 2, 20); g.closePath(); g.fill();
    g.fillStyle = color; g.beginPath(); g.moveTo(4, 4); g.lineTo(28, 4); g.lineTo(28, 20); g.quadraticCurveTo(28, 28, 16, 32); g.quadraticCurveTo(4, 28, 4, 20); g.closePath(); g.fill();
    g.fillStyle = '#d9a441'; g.fillRect(4, 4, 24, 2);
    g.font = '16px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(emoji, 16, 18);
  }, false);
  tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false;
  return new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.8), new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.5, emissive: 0x1a1208 }));
}
function buildDoorMesh(slot, color, wide = 1, tall = 2.5, crest = null) {
  const w = wide === 1 ? 1.0 : wide * 0.95;
  const d = buildArchDoor(w, tall * 0.78, tall * 0.34, color, wide > 1);
  const f = wallFace(slot, 0.42);
  d.group.position.set(f.x + (wide - 1) / 2 * (slot.dz !== 0 ? 1 : 0), 0, f.z);
  d.group.rotation.y = f.rot;
  if (crest) { const c = crestPlate(crest.emoji, crest.color); c.position.set(0, tall * 0.78 + tall * 0.34 + 0.75, 0.0); d.group.add(c); }
  scene.add(d.group);
  return d;
}
let obsRooms = [];
function placeDoors(data) {
  const roomDoors = data.doors.filter(d => d.kind === 'ROOM' && d.theme !== 'OBSERVATORY');
  obsRooms = data.doors.filter(d => d.kind === 'ROOM' && d.theme === 'OBSERVATORY');   // 관측탑 방들은 나선 계단 하나로 올라간다
  const assign = [];
  for (const d of data.doors) {
    if (d.kind === 'HALL') assign.push([slots.HALL, d]);
    else if (d.kind === 'LIBRARY' && slots.LIBRARY) assign.push([slots.LIBRARY, d]);
    else if (d.kind === 'LOUNGE' && slots.LOUNGE[d.house]) assign.push([slots.LOUNGE[d.house], d]);
  }
  roomDoors.forEach((d, i) => slots.ROOM[i] && assign.push([slots.ROOM[i], d]));
  // 숨겨진 방: 찾았으면 문, 못 찾았으면 그냥 벽
  for (const s of ['CHAMBER', 'REQUIREMENT']) {
    const d = data.doors.find(x => x.kind === 'SECRET' && x.theme === (s === 'CHAMBER' ? 'SECRET_CHAMBER' : 'REQUIREMENT'));
    if (d) assign.push([slots.SECRET[s], d]);
  }
  for (const [slot] of assign) {
    doorTileSet.add(key(slot.wx, slot.wz));
    if (slot.wide) for (let i = 1; i < slot.wide; i++) doorTileSet.add(key(slot.wx + i, slot.wz));
  }
  // 빈 교실 문 자리는 장식 문(잠긴 빈 교실)
  return assign;
}
function makeDoor(slot, d) {
  const hc = d.houseColor || (d.kind === 'HALL' ? '#d9a441' : d.kind === 'LIBRARY' ? '#6fbf8a' : d.kind === 'SECRET' ? '#3fbf6a' : '#9c6d22');
  const tint = d.kind === 'HALL' ? 0xd8c0a0 : d.kind === 'LIBRARY' ? 0xc8b48c : d.kind === 'LOUNGE' ? new THREE.Color(hc).lerp(new THREE.Color(0xffffff), 0.45).getHex() : d.kind === 'SECRET' ? 0x8ab89a : 0xffffff;
  const crest = d.kind === 'LOUNGE' ? { emoji: ({ STAR: '⭐', MOON: '🌙', DAWN: '🌅', FOREST: '🌿' }[d.house] || '✦'), color: new THREE.Color(hc).multiplyScalar(0.55).getStyle() }
    : d.kind === 'HALL' ? { emoji: '🏰', color: '#5a1a1e' } : d.kind === 'LIBRARY' ? { emoji: '📖', color: '#1f3a2c' } : d.kind === 'SECRET' ? { emoji: d.theme === 'SECRET_CHAMBER' ? '🐍' : '🚪', color: '#1e3a2a' } : null;
  const tall = d.kind === 'HALL' || d.kind === 'LIBRARY' ? 3.4 : 2.6;
  const m = buildDoorMesh(slot, tint, slot.wide || 1, tall, crest);
  const f = wallFace(slot, 0.5);
  if (d.kind === 'LOUNGE') {
    for (const side of [-1, 1]) {
      const ox = slot.dz !== 0 ? side * 1.25 : 0, oz = slot.dx !== 0 ? side * 1.25 : 0;
      banner(f.x + ox + slot.dx * 0.02, f.z + oz + slot.dz * 0.02, f.rot, new THREE.Color(hc).multiplyScalar(0.5).getHex(), new THREE.Color(hc).getHex(), 2.3, 2.6);
    }
    lightSpot(f.x + slot.dx * 1.2, 2.6, f.z + slot.dz * 1.2, new THREE.Color(hc).lerp(new THREE.Color(0xffb070), 0.6).getHex(), 6, 7, 0.1);
  }
  if (d.kind === 'HALL') {
    for (const side of [-1, 1]) brazier(f.x + 1 + side * 2.6, f.z + 0.9, 0.95);
  }
  if (d.kind === 'LIBRARY') libraryFacade(slot, f);
  const tag = document.createElement('div');
  tag.className = 'cw-door-tag';
  tag.style.setProperty('--hc', hc);
  container.appendChild(tag);
  const front = { x: slot.wx + 0.5 + slot.dx * 1.2 + (slot.wide > 1 ? 1 : 0), z: slot.wz + 0.5 + slot.dz * 1.2 };
  const door = { slot, data: d, mesh: m, tag, front, top: new THREE.Vector3(m.group.position.x + slot.dx * 0.3, tall + 1.65, m.group.position.z + slot.dz * 0.3) };
  door.hoverMats = [...new Set(m.leaves.flatMap(l => l.children.filter(c => c.material && c.material.map === oakTex).map(c => c.material)))];
  tag.addEventListener('click', () => onDoorClick(door));
  doors.push(door);
  setDoorTag(door);
  return door;
}

/* ── 노크턴 대도서관 정문 꾸미기 (v9) ──
   두짝문 양옆: 유리 진열창 너머로 사서 책상이 보인다 (그림을 그려 넣은 유리판),
   문 위 간판, 회랑 독서대 두 개, 큰 지구본. */
const libDeskTex = canvasTex(48, 72, (g) => {
  // 안쪽 벽 (어두운 참나무 책장)
  g.fillStyle = '#2a1a10'; g.fillRect(0, 0, 48, 72);
  const r = rand(404), spines = ['#7a1f22', '#1f4a3a', '#2a3a6a', '#8a6a2a', '#5a2a5a', '#3a5a2a', '#9a4a2a', '#c9b27a'];
  for (let shelf = 0; shelf < 4; shelf++) {
    const y = 6 + shelf * 11;
    g.fillStyle = '#4a2e1a'; g.fillRect(2, y + 9, 44, 2);
    for (let x = 3; x < 45;) { const w = 1 + Math.floor(r() * 3), h = 6 + Math.floor(r() * 3); g.fillStyle = pick(r, spines); g.fillRect(x, y + 9 - h, w, h); x += w + (r() < 0.15 ? 1 : 0); }
  }
  // 사서 책상 + 초록 갓 램프 + 쌓인 책 + 깃펜
  g.fillStyle = '#5a3a20'; g.fillRect(4, 52, 40, 5); g.fillStyle = '#3a2414'; g.fillRect(6, 57, 36, 15);
  g.fillStyle = '#6a4a2a'; g.fillRect(4, 52, 40, 1);
  g.fillStyle = '#2a6a3a'; g.fillRect(29, 44, 9, 3); g.fillStyle = '#c9a03a'; g.fillRect(33, 47, 1, 5); g.fillRect(31, 51, 5, 1);
  g.fillStyle = 'rgba(255,230,150,.35)'; g.fillRect(26, 47, 15, 5);
  g.fillStyle = '#7a1f22'; g.fillRect(8, 48, 10, 2); g.fillStyle = '#1f4a3a'; g.fillRect(9, 46, 8, 2); g.fillStyle = '#c9b27a'; g.fillRect(10, 44, 6, 2);
  g.fillStyle = '#f3e6c8'; g.fillRect(19, 50, 7, 2); g.fillStyle = '#e8e0d0'; g.fillRect(24, 44, 1, 6);
  // 사서 부엉이 (작은 안경)
  g.fillStyle = '#6a4a30'; g.fillRect(19, 38, 8, 10); g.fillStyle = '#8a6a48'; g.fillRect(20, 40, 6, 7);
  g.fillStyle = '#f3e6c8'; g.fillRect(20, 39, 2, 2); g.fillRect(24, 39, 2, 2); g.fillStyle = '#1c140f'; g.fillRect(21, 40, 1, 1); g.fillRect(25, 40, 1, 1);
  g.fillStyle = '#c9a03a'; g.fillRect(22, 41, 2, 1); g.fillRect(19, 38, 1, 1); g.fillRect(26, 38, 1, 1);
  // 유리 반사
  g.fillStyle = 'rgba(200,220,255,.12)'; for (let i = 0; i < 72; i += 3) g.fillRect(Math.max(0, 30 - i * 0.6), i, 3, 2);
}, false);
const libSignTex = canvasTex(96, 20, (g) => {
  g.fillStyle = '#1f3a2c'; g.fillRect(0, 0, 96, 20); g.fillStyle = '#c9a03a'; g.fillRect(0, 0, 96, 2); g.fillRect(0, 18, 96, 2);
  g.font = 'bold 11px Galmuri11, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f3e6c8';
  g.fillText('📚 노크턴 대도서관', 48, 11);
}, false);
function libraryFacade(slot, f) {
  const cx = f.x + 1;                                   // 두짝문 가운데
  const rot = f.rot;
  for (const side of [-1, 1]) {
    const x = cx + side * 4.5, z = f.z;
    reserve(x - 1.3, z - 1.3, x + 1.3, z + 1.3);
    const g = new THREE.Group();
    // 뾰족 아치 돌 틀
    const arch = new THREE.Shape();
    arch.moveTo(-0.85, 0); arch.lineTo(-0.85, 1.9); arch.quadraticCurveTo(-0.85, 2.7, 0, 3.05); arch.quadraticCurveTo(0.85, 2.7, 0.85, 1.9); arch.lineTo(0.85, 0); arch.lineTo(-0.85, 0);
    const hole = new THREE.Path();
    hole.moveTo(-0.66, 0.15); hole.lineTo(-0.66, 1.88); hole.quadraticCurveTo(-0.66, 2.55, 0, 2.84); hole.quadraticCurveTo(0.66, 2.55, 0.66, 1.88); hole.lineTo(0.66, 0.15); hole.lineTo(-0.66, 0.15);
    arch.holes.push(hole);
    const frame = new THREE.Mesh(new THREE.ExtrudeGeometry(arch, { depth: 0.16, bevelEnabled: false }), M_TRIM);
    g.add(frame);
    // 유리판 (사서 책상 그림)
    const glassShape = new THREE.Shape();
    glassShape.moveTo(-0.66, 0.15); glassShape.lineTo(-0.66, 1.88); glassShape.quadraticCurveTo(-0.66, 2.55, 0, 2.84); glassShape.quadraticCurveTo(0.66, 2.55, 0.66, 1.88); glassShape.lineTo(0.66, 0.15);
    const gg = new THREE.ShapeGeometry(glassShape);
    const pos = gg.attributes.position, uv = gg.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + 0.66) / 1.32, (pos.getY(i) - 0.15) / 2.69);
    const glass = new THREE.Mesh(gg, new THREE.MeshBasicMaterial({ map: libDeskTex, color: 0xffe8c0, fog: true }));
    glass.position.z = 0.05; g.add(glass);
    // 납 창살
    for (const mx of [-0.22, 0.22]) box(0.04, 2.5, 0.03, M_IRON, mx, 1.45, 0.12, g);
    box(1.3, 0.04, 0.03, M_IRON, 0, 1.2, 0.12, g);
    // 창턱 + 화분 대신 작은 책 더미
    box(1.9, 0.12, 0.36, M_TRIM, 0, 0.0, 0.16, g);
    g.position.set(x, 0.55, z - (slot.dz || 0) * 0.02); g.rotation.y = rot; scene.add(g);
    lightSpot(x + Math.sin(rot) * 1.0, 1.8, z + Math.cos(rot) * 1.0, 0xbfe8b0, 4.5, 6, 0.08);   // 램프 불빛이 유리 밖으로 번짐
    // 초록 갓 벽등
    sconce(x + side * 1.4, z + 0.05, rot, 2.5);
  }
  // 문 위 간판
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.66), new THREE.MeshLambertMaterial({ map: libSignTex, emissive: 0x1a1208 }));
  sign.position.set(cx, 4.95, f.z + 0.12); sign.rotation.y = rot; scene.add(sign);
  // 회랑 독서대 2개 (펼친 책)
  for (const lx of [80.5, 89.5]) {
    const lg = new THREE.Group();
    box(0.5, 0.12, 0.5, M_TRIM_D, 0, 0.06, 0, lg);
    box(0.16, 1.0, 0.16, oakMat(), 0, 0.6, 0, lg);
    const top = box(0.9, 0.08, 0.62, oakMat(), 0, 1.15, 0, lg); top.rotation.x = -0.35;
    const book = box(0.78, 0.05, 0.5, mat(0xf3e6c8), 0, 1.22, 0.02, lg); book.rotation.x = -0.35;
    box(0.04, 0.06, 0.52, mat(0x7a1f22), 0, 1.24, 0.02, lg).rotation.x = -0.35;
    lg.position.set(lx, 0, 30.0); lg.rotation.y = Math.PI; scene.add(lg); occluders.push(lg);
    lightSpot(lx, 2.0, 29.2, 0xffd08a, 3.5, 5, 0.15);
  }
  // 큰 지구본 (천천히 돈다)
  const gb = new THREE.Group();
  box(0.4, 0.1, 0.4, M_TRIM_D, 0, 0.05, 0, gb);
  box(0.1, 0.9, 0.1, M_GOLD, 0, 0.5, 0, gb);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.035, 4, 20), M_GOLD); ring.position.y = 1.5; ring.rotation.y = Math.PI / 2; gb.add(ring);
  const globeTex = canvasTex(32, 16, (g) => {
    g.fillStyle = '#2a4a6a'; g.fillRect(0, 0, 32, 16);
    const r = rand(77); g.fillStyle = '#c9b27a';
    for (let i = 0; i < 14; i++) g.fillRect(Math.floor(r() * 30), 3 + Math.floor(r() * 10), 2 + Math.floor(r() * 4), 1 + Math.floor(r() * 3));
  }, true);
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 8), new THREE.MeshLambertMaterial({ map: globeTex }));
  globe.position.y = 1.5; gb.add(globe);
  gb.position.set(91.5, 0, 23.5); scene.add(gb); occluders.push(gb);
  animated.push((t) => { globe.rotation.y = t * 0.25; });
}
let _oakMat = null;
function oakMat() { return _oakMat || (_oakMat = new THREE.MeshLambertMaterial({ map: oakTex, color: 0x9a7650 })); }

/* 나선 계단을 '문'처럼 다룬다 (가까이 가면 안내, 클릭/E로 올라가기) */
function stairsData(list) {
  const open = list.filter(x => !x.locked);
  return {
    kind: 'STAIRS', theme: 'OBSERVATORY', themeLabel: list.length > 1 ? `관측탑 ${list.length}곳` : (list[0]?.themeLabel || '별 관측탑'),
    roomId: (open[0] || list[0])?.roomId ?? null,
    name: list.length === 1 ? list[0].name : list.length ? '천문탑 꼭대기 관측실' : '천문탑 꼭대기',
    occupancy: list.reduce((n, x) => n + (x.occupancy || 0), 0), focusing: list.reduce((n, x) => n + (x.focusing || 0), 0),
    capacity: list.length === 1 ? list[0].capacity : null, visibility: list.length === 1 ? list[0].visibility : 'PUBLIC', mine: list.length === 1 && list[0].mine,
    locked: open.length === 0, lockReason: list.length ? (list[0].lockReason || '잠겨 있어요') : '아직 열린 관측탑이 없어요',
  };
}
function makeStairsDoor(list) {
  const tag = document.createElement('div');
  tag.className = 'cw-door-tag stairs'; tag.style.setProperty('--hc', '#8fa6ff');
  container.appendChild(tag);
  tag.addEventListener('click', () => onDoorClick(door));
  const door = { stairs: true, list, slot: { wx: 19, wz: 17, dx: 0, dz: 1 }, data: stairsData(list), mesh: { group: spiral.group, leaves: [] },
    hoverMats: spiral.hoverMats, tag, front: { x: TX, z: TZ + 2.4 }, top: new THREE.Vector3(TX, 3.5, TZ + 1.4) };
  doors.push(door);
  setDoorTag(door);
  return door;
}
function setDoorTag(door) {
  const d = door.data;
  const crest = d.kind === 'LOUNGE' ? ({ STAR: '⭐', MOON: '🌙', DAWN: '🌅', FOREST: '🌿' }[d.house] || '') + ' ' : '';
  door.tag.innerHTML = `${d.locked ? '🔒 ' : ''}${door.stairs ? '🔭 ' : crest}${esc(d.name.replace(/^\p{Extended_Pictographic}\s*/u, ''))}<span class="n">🧙${d.occupancy}</span>`;
  door.tag.classList.toggle('locked', !!d.locked);
}
function decorateEmptyRoomSlots(used) {
  const usedSet = new Set(used.map(s => key(s.wx, s.wz)));
  for (const s of slots.ROOM) {
    if (usedSet.has(key(s.wx, s.wz))) continue;
    // 빈 교실 자리에는 초상화
    const f = wallFace(s, 0.53);
    portrait(f.x, f.z, f.rot, ['#2a3a5a', '#4a2a2a', '#2a4a3a'][(s.wz + s.wx) % 3]);
    reserve(f.x - 0.7, f.z - 0.7, f.x + 0.7, f.z + 0.7);
  }
}

// ── 먼지 (반짝이는 입자) ──
function dust(bx0, bz0, bx1, bz1) {
  const n = 260, pos = new Float32Array(n * 3), r = rand(11);
  for (let i = 0; i < n; i++) { pos[i * 3] = bx0 + r() * (bx1 - bx0); pos[i * 3 + 1] = r() * 4; pos[i * 3 + 2] = bz0 + r() * (bz1 - bz0); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffe2a8, size: 0.06, transparent: true, opacity: 0.55 }));
  scene.add(p);
  animated.push((t) => { p.position.y = Math.sin(t * 0.3) * 0.2; });
}

// ═════════════════ 3-1. 대계단 탑 (움직이는 계단) ═════════════════
/* 대계단 복도에서 남쪽으로 들어가는 높은 돌 탑.
   아래·위로 층층이 계단참이 보이고, 가운데 두 계단(A, B)이 천천히 돌아 다른 계단참에 붙는다.
   - A: 1층(북쪽 계단참, 높이 0) → 서쪽/동쪽 중간 계단참(높이 2.6)
   - B: 꼭대기 계단참(남쪽, 높이 5.2) → 서쪽/동쪽 중간 계단참
   꼭대기 계단참의 아치문을 지나면 7층 복도로 올라간다. */
const TW = { x0: 14, x1: 31, z0: 32, z1: 48, cx: 22.5, bottom: -16, top: 22 };
const inTower = (x, z) => x >= TW.x0 && x < TW.x1 && z >= TW.z0 && z < TW.z1;
const LANDINGS = [            // 걸을 수 있는 계단참
  { x0: 14, x1: 31, z0: 32, z1: 35.5, y: 0 },      // 1층 (복도에서 들어오는 곳)
  { x0: 14, x1: 18, z0: 36.5, z1: 43.5, y: 2.6 },  // 서쪽 중간
  { x0: 27, x1: 31, z0: 36.5, z1: 43.5, y: 2.6 },  // 동쪽 중간
  { x0: 14, x1: 31, z0: 44.5, z1: 48, y: 5.2 },    // 꼭대기 (7층으로 가는 아치문)
];
const FL_DX = 5.0, FL_DZ = 2.7, FL_L = Math.hypot(FL_DX, FL_DZ), FL_HW = 0.85, FL_H = Math.atan2(FL_DX, FL_DZ);
const FL_A = 0.3, FL_B = FL_L - 0.75;          // 계단 경사 구간 (양끝은 계단참과 같은 높이의 평평한 디딤판)
const flightY = (f, u) => f.y0 + (f.y1 - f.y0) * THREE.MathUtils.clamp((u - FL_A) / (FL_B - FL_A), 0, 1);
const STAIR_DOCK = 7, STAIR_SWING = 3.2, STAIR_P = 2 * (STAIR_DOCK + STAIR_SWING);
const flights = [
  { name: 'A', px: TW.cx, pz: 35.5, y0: 0, y1: 2.6, hW: -FL_H, hE: FL_H, offset: 0 },
  { name: 'B', px: TW.cx, pz: 44.5, y0: 5.2, y1: 2.6, hW: -(Math.PI - FL_H), hE: -(Math.PI + FL_H), offset: 3.5 },
];
flights.forEach(f => { f.h = f.hW; f.swinging = false; });
let stairT = 0;
const towerDeco = [];          // 장식용 위층 계단참 (카메라가 그 밑에서 멈추도록)
function decoClearance(x, z, y) {
  let best = 99;
  for (const l of towerDeco) if (l.y - 0.45 > y && x > l.x0 - 1 && x < l.x1 + 1 && z > l.z0 - 1 && z < l.z1 + 1) best = Math.min(best, l.y - 0.45 - 0.5 - y);
  return best;
}
const smooth = (s) => s * s * (3 - 2 * s);
function flightHeading(f, t) {
  const tau = (((t - f.offset) % STAIR_P) + STAIR_P) % STAIR_P;
  if (tau < STAIR_DOCK) return f.hW;
  if (tau < STAIR_DOCK + STAIR_SWING) return f.hW + (f.hE - f.hW) * smooth((tau - STAIR_DOCK) / STAIR_SWING);
  if (tau < 2 * STAIR_DOCK + STAIR_SWING) return f.hE;
  return f.hE + (f.hW - f.hE) * smooth((tau - 2 * STAIR_DOCK - STAIR_SWING) / STAIR_SWING);
}
function flightLocal(f, x, z) {
  const dx = x - f.px, dz = z - f.pz, s = Math.sin(f.h), c = Math.cos(f.h);
  return { u: dx * s + dz * c, v: dx * c - dz * s };
}
/** (x,z)에서 발 디딜 곳: 지금 높이(refY)와 가까운 계단참이나 계단. 없으면 null (낭떠러지) */
function towerSurface(x, z, refY) {
  for (const l of LANDINGS) if (x >= l.x0 && x <= l.x1 && z >= l.z0 && z <= l.z1 && Math.abs(l.y - refY) < 0.6) return { y: l.y, f: null };
  let best = null;
  for (const f of flights) {
    const { u, v } = flightLocal(f, x, z);
    if (u < -0.3 || u > FL_L + 0.5 || Math.abs(v) > FL_HW) continue;
    const y = flightY(f, u);
    if (Math.abs(y - refY) < 0.6 && (!best || Math.abs(y - refY) < Math.abs(best.y - refY))) best = { y, f };
  }
  return best;
}

// ── 탑 재료와 부품 ──
const M_TOWER = new THREE.MeshLambertMaterial({ map: ashlarTex, color: 0xd9ccb6 });
const M_STEP = new THREE.MeshLambertMaterial({ map: ashlarTex, color: 0xcdbfa6 });
const M_RAIL = new THREE.MeshLambertMaterial({ color: 0xa8987e });
const M_RUNNER = new THREE.MeshLambertMaterial({ map: runnerTex, color: 0xffffff });
const BALUSTER = new THREE.LatheGeometry([new THREE.Vector2(0.001, 0), new THREE.Vector2(0.075, 0), new THREE.Vector2(0.075, 0.06), new THREE.Vector2(0.04, 0.12),
  new THREE.Vector2(0.075, 0.3), new THREE.Vector2(0.035, 0.5), new THREE.Vector2(0.06, 0.56), new THREE.Vector2(0.06, 0.62), new THREE.Vector2(0.001, 0.62)], 6);
const NEWEL = mergeGeos([
  [new THREE.BoxGeometry(0.26, 1.0, 0.26), M(0, 0.5, 0)], [new THREE.BoxGeometry(0.32, 0.1, 0.32), M(0, 1.02, 0)],
  [new THREE.BoxGeometry(0.32, 0.12, 0.32), M(0, 0.06, 0)], [new THREE.SphereGeometry(0.13, 7, 5), M(0, 1.2, 0)],
  [new THREE.ConeGeometry(0.05, 0.16, 5), M(0, 1.38, 0)]]);
/** 계단 한 줄 (돌 계단 + 아래 받침 + 양쪽 난간 + 융단). 축(0,0,0)에서 +z 방향으로 뻗는다. 높이는 y0 → y1 */
function flightGeos(y0, y1, L = FL_L) {
  const a = FL_A, b = FL_B, N = 13, t = (b - a) / N, dy = (y1 - y0) / N, ady = Math.abs(dy);
  const ry = (u) => y0 + (y1 - y0) * THREE.MathUtils.clamp((u - a) / (b - a), 0, 1);
  const stone = [], rail = [], runner = [];
  for (let i = 0; i < N; i++) {
    const um = a + (i + 0.5) * t, top = y0 + dy * (i + 0.5) + ady / 2;
    stone.push([new THREE.BoxGeometry(1.7, 0.24, t + 0.03), M(0, top - 0.12, um)]);
    stone.push([new THREE.BoxGeometry(1.74, 0.05, 0.06), M(0, top - 0.02, um + t / 2 * (dy > 0 ? -1 : 1))]);   // 계단 코
    runner.push([new THREE.BoxGeometry(1.0, 0.03, t + 0.035), M(0, top + 0.012, um)]);
  }
  // 양끝 디딤판 (계단참과 높이가 같다)
  for (const [u0, u1, y] of [[-0.15, a, y0], [b, L + 0.15, y1]]) {
    stone.push([new THREE.BoxGeometry(1.7, 0.3, u1 - u0), M(0, y - 0.15, (u0 + u1) / 2)]);
    runner.push([new THREE.BoxGeometry(1.0, 0.03, u1 - u0), M(0, y + 0.012, (u0 + u1) / 2)]);
    for (const sx of [-0.92, 0.92]) stone.push([new THREE.BoxGeometry(0.17, 0.62, u1 - u0 + 0.05), M(sx, y - 0.12, (u0 + u1) / 2)]);
  }
  const slope = Math.atan2(y1 - y0, b - a), len = Math.hypot(b - a, y1 - y0), mid = (y0 + y1) / 2, um = (a + b) / 2;
  stone.push([new THREE.BoxGeometry(1.6, 0.3, len), M(0, mid - 0.45, um, 0, 1, 1, 1, -slope)]);
  for (const sx of [-0.92, 0.92]) {
    stone.push([new THREE.BoxGeometry(0.17, 0.7, len + 0.1), M(sx, mid - 0.12, um, 0, 1, 1, 1, -slope)]);
    stone.push([new THREE.BoxGeometry(0.21, 0.07, len + 0.1), M(sx, mid + 0.25, um, 0, 1, 1, 1, -slope)]);
    rail.push([new THREE.BoxGeometry(0.16, 0.09, len), M(sx, mid + 0.92, um, 0, 1, 1, 1, -slope)]);
    for (const [u0, u1, y] of [[0.12, a, y0], [b, L - 0.12, y1]]) if (u1 - u0 > 0.1) rail.push([new THREE.BoxGeometry(0.16, 0.09, u1 - u0 + 0.1), M(sx, y + 0.92, (u0 + u1) / 2)]);
    for (let u = 0.45; u < L - 0.3; u += 0.36) rail.push([BALUSTER, M(sx, ry(u) + 0.28, u)]);
    rail.push([NEWEL, M(sx, y0, 0.12)], [NEWEL, M(sx, y1, L - 0.12)]);
  }
  // 축 아래 돌 원통 (여기를 중심으로 돈다) + 끝 아래 늘어진 장식
  stone.push([new THREE.CylinderGeometry(0.62, 0.48, 0.9, 10), M(0, y0 - 0.75, 0)]);
  stone.push([new THREE.CylinderGeometry(0.3, 0.62, 0.2, 10), M(0, y0 - 1.3, 0)]);
  stone.push([new THREE.ConeGeometry(0.36, 1.1, 8), M(0, y1 - 1.05, L - 0.2, 0, 1, 1, 1, Math.PI)]);
  stone.push([new THREE.SphereGeometry(0.12, 6, 4), M(0, y1 - 1.7, L - 0.2)]);
  return { stone, rail, runner };
}
/** 난간 한 줄: (x0,z0)→(x1,z1), 바닥 높이 y. gaps: 끊을 구간 [a,b] (선 위 거리) */
function railLine(list, x0, z0, x1, z1, y, gaps = []) {
  const len = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / len, uz = (z1 - z0) / len, ry = Math.atan2(ux, uz);
  const segs = []; let s = 0;
  for (const [a, b] of gaps.slice().sort((p, q) => p[0] - q[0])) { if (a > s) segs.push([s, a]); s = Math.max(s, b); }
  if (s < len) segs.push([s, len]);
  for (const [a, b] of segs) {
    if (b - a < 0.3) continue;
    const m = (a + b) / 2;
    list.rail.push([new THREE.BoxGeometry(0.17, 0.1, b - a), M(x0 + ux * m, y + 0.92, z0 + uz * m, ry)]);
    list.stone.push([new THREE.BoxGeometry(0.2, 0.12, b - a), M(x0 + ux * m, y + 0.06, z0 + uz * m, ry)]);
    for (let d = a + 0.3; d < b - 0.2; d += 0.34) list.rail.push([BALUSTER, M(x0 + ux * d, y + 0.28, z0 + uz * d)]);
    list.rail.push([NEWEL, M(x0 + ux * (a + 0.13), y, z0 + uz * (a + 0.13))], [NEWEL, M(x0 + ux * (b - 0.13), y, z0 + uz * (b - 0.13))]);
  }
}
/** 계단참 (돌판 + 앞 몰딩 + 벽 쪽 받침돌) */
function landingSlab(list, l, edges) {
  const w = l.x1 - l.x0, d = l.z1 - l.z0, cx = (l.x0 + l.x1) / 2, cz = (l.z0 + l.z1) / 2;
  list.stone.push([new THREE.BoxGeometry(w, 0.5, d), M(cx, l.y - 0.25, cz)]);
  for (const e of edges) {
    const len = Math.hypot(e[2] - e[0], e[3] - e[1]), mx = (e[0] + e[2]) / 2, mz = (e[1] + e[3]) / 2, ry = Math.atan2(e[2] - e[0], e[3] - e[1]);
    const ox = Math.cos(ry) * 0 + (e[4] || 0), oz = (e[5] || 0);
    list.stone.push([new THREE.BoxGeometry(0.2, 0.18, len + 0.1), M(mx + ox * 0.08, l.y - 0.1, mz + oz * 0.08, ry)]);
    list.stone.push([new THREE.BoxGeometry(0.14, 0.12, len + 0.06), M(mx + ox * 0.06, l.y - 0.45, mz + oz * 0.06, ry)]);
    // 아래 받침돌 (계단참 앞 가장자리 밑 장식)
    for (let s = 0.6; s < len - 0.3; s += 1.4) {
      const px = e[0] + (e[2] - e[0]) * s / len, pz = e[1] + (e[3] - e[1]) * s / len;
      list.stone.push([new THREE.ConeGeometry(0.16, 0.5, 4), M(px - ox * 0.1, l.y - 0.75, pz - oz * 0.1, Math.PI / 4, 1, 1, 1, Math.PI)]);
    }
  }
}

// ── 초상화 (금테 액자, 탑 벽을 빽빽하게) ──
const PORTRAIT_KINDS = 8;
function drawPortrait(g, k, blink, frame = 0) {
  const W = 20, H = 26;
  const bgs = ['#2a3a5a', '#4a2424', '#24402e', '#4a3a22', '#3a2a50', '#2c2c38', '#3a4a5a', '#3d2a1e'];
  const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, shadeHex(bgs[k], 0.1)); grd.addColorStop(1, shadeHex(bgs[k], -0.1));
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  if (k === 6) {                                   // 풍경화: 산과 성, 가끔 작은 사람이 지나간다
    g.fillStyle = '#6a7fa8'; g.fillRect(0, 0, W, 12); g.fillStyle = '#f3e6c8'; g.fillRect(14, 3, 2, 2);
    g.fillStyle = '#3a4a3a'; g.beginPath(); g.moveTo(0, 15); g.lineTo(6, 8); g.lineTo(11, 14); g.lineTo(15, 9); g.lineTo(20, 15); g.lineTo(20, 26); g.lineTo(0, 26); g.fill();
    g.fillStyle = '#2a3a2a'; g.fillRect(0, 17, W, 9);
    g.fillStyle = '#8a7a6a'; g.fillRect(12, 10, 3, 5); g.fillRect(12, 8, 1, 2); g.fillRect(14, 8, 1, 2);
    const px = (frame % 28) - 4; if (px >= 0 && px < W) { g.fillStyle = '#7a1f22'; g.fillRect(px, 19, 1, 2); g.fillStyle = '#e8c39a'; g.fillRect(px, 18, 1, 1); }
    return;
  }
  if (k === 7) {                                   // 부엉이
    g.fillStyle = '#5a4030'; g.fillRect(5, 8, 10, 13); g.fillStyle = '#8a6a4a'; g.fillRect(7, 12, 6, 8);
    g.fillStyle = blink ? '#5a4030' : '#ffd66b'; g.fillRect(6, 9, 3, 3); g.fillRect(11, 9, 3, 3);
    if (!blink) { g.fillStyle = '#1a120c'; g.fillRect(7, 10, 1, 1); g.fillRect(12, 10, 1, 1); }
    g.fillStyle = '#d9a441'; g.fillRect(9, 12, 2, 1); g.fillStyle = '#3a2a1a'; g.fillRect(3, 21, 14, 2);
    return;
  }
  const skins = ['#e8c39a', '#d9a97a', '#f0d2b0', '#c48a5c', '#e0b08a', '#f0d2b0'];
  const robes = ['#3a2a5c', '#5c2a2a', '#2a4a3a', '#2a3a5a', '#6a5a2a', '#4a2a4a'];
  const hairs = ['#2a1d14', '#7a4a20', '#c9c0b0', '#1a120c', '#a05a2a', '#d8d0c0'];
  g.fillStyle = robes[k]; g.fillRect(3, 16, 14, 10);                       // 옷
  g.fillStyle = '#d9a441'; g.fillRect(9, 17, 2, 2);                         // 브로치
  g.fillStyle = shadeHex(robes[k], 0.12); g.fillRect(3, 16, 2, 10); g.fillRect(15, 16, 2, 10);
  g.fillStyle = hairs[k]; g.fillRect(5, 4, 10, 6);                          // 머리카락
  if (k === 2 || k === 5) g.fillRect(6, 13, 8, 4);                          // 수염
  g.fillStyle = skins[k]; g.fillRect(6, 6, 8, 8);                           // 얼굴
  g.fillStyle = hairs[k]; g.fillRect(6, 6, 8, 1);
  g.fillStyle = '#1a120c';
  if (blink) { g.fillRect(7, 9, 2, 1); g.fillRect(11, 9, 2, 1); } else { g.fillRect(8, 9, 1, 1); g.fillRect(11, 9, 1, 1); }
  g.fillStyle = '#7a3a2a'; g.fillRect(9, 12, 2, 1);
  if (k === 0 || k === 3) { g.fillStyle = '#1a120c'; g.fillRect(4, 3, 12, 2); g.fillRect(7, 0, 6, 3); g.fillStyle = '#d9a441'; g.fillRect(7, 2, 6, 1); }   // 모자
  if (k === 4) { g.fillStyle = '#d9a441'; g.fillRect(6, 3, 8, 1); g.fillRect(6, 2, 1, 1); g.fillRect(9, 1, 2, 2); g.fillRect(13, 2, 1, 1); }                  // 왕관
}
function portraitTex(k, blink, frame) { return canvasTex(20, 26, (g) => drawPortrait(g, k, blink, frame)); }

// ── 탑 짓기 ──
const towerGroup = new THREE.Group(); scene.add(towerGroup);   // 탑 안쪽 전부 (멀리 있을 땐 통째로 숨겨서 빠르게)
function buildGrandStair() {
  const statics = { stone: [], rail: [], runner: [] };
  const before = new Set(scene.children);
  // 1) 벽 4면 (안쪽을 향한 판, 바깥에서는 보이지 않음 → 복도에서 탑 안이 막히지 않음)
  const H0 = TW.bottom, H1 = TW.top;
  const wallGeo = (lx0, lx1, holes) => {
    const s = new THREE.Shape([new THREE.Vector2(lx0, H0), new THREE.Vector2(lx1, H0), new THREE.Vector2(lx1, H1), new THREE.Vector2(lx0, H1)]);
    for (const h of holes) s.holes.push(new THREE.Path(pointedPts(h.w, h.sh, h.rise).map(p => new THREE.Vector2(p.x + h.cx, p.y + h.y))));
    const g = new THREE.ShapeGeometry(s, 2);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.5, uv.getY(i) * 0.5);
    return g;
  };
  const mk = (geo, x, z, ry) => { const m = new THREE.Mesh(geo, M_TOWER); m.position.set(x, 0, z); m.rotation.y = ry; scene.add(m); return m; };
  mk(wallGeo(TW.x0, TW.x1, [{ cx: TW.cx, w: 3, sh: 2.4, rise: 1.0, y: 0 }]), 0, TW.z0, 0);                      // 북 (복도 쪽 입구)
  mk(wallGeo(-TW.x1, -TW.x0, [{ cx: -TW.cx, w: 2.2, sh: 2.3, rise: 0.9, y: 5.2 }]), 0, TW.z1, Math.PI);        // 남 (7층 아치문)
  mk(wallGeo(-TW.z1, -TW.z0, []), TW.x0, 0, Math.PI / 2);                                                       // 서
  mk(wallGeo(TW.z0, TW.z1, []), TW.x1, 0, -Math.PI / 2);                                                         // 동
  // 바닥 (아주 깊은 곳) 과 꼭대기 천장
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(TW.x1 - TW.x0, TW.z1 - TW.z0).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: floorTex.stone || floorTex.hall, color: 0x6a5a4a }));
  floor.position.set((TW.x0 + TW.x1) / 2, H0, (TW.z0 + TW.z1) / 2); scene.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(TW.x1 - TW.x0, TW.z1 - TW.z0).rotateX(Math.PI / 2), M_VAULT);
  ceil.position.set((TW.x0 + TW.x1) / 2, H1, (TW.z0 + TW.z1) / 2); scene.add(ceil);
  // 꼭대기 장미 창 (스테인드글라스) + 내려오는 빛기둥
  const rose = new THREE.Mesh(new THREE.CircleGeometry(4.6, 24).rotateX(Math.PI / 2), M_ROSE);
  rose.position.set(TW.cx, H1 - 0.05, 40); scene.add(rose);
  const roseRing = new THREE.Mesh(new THREE.TorusGeometry(4.7, 0.25, 4, 24).rotateX(Math.PI / 2), M_TRIM); roseRing.position.copy(rose.position); scene.add(roseRing);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 5.2, H1 - 1, 16, 1, true), new THREE.MeshBasicMaterial({ map: shaftTex, color: 0x7f90d8, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true }));
  beam.position.set(TW.cx, (H1 + 1) / 2, 40); scene.add(beam);
  animated.push((t) => { beam.material.opacity = 0.08 + Math.sin(t * 0.5) * 0.025; });

  // 2) 층마다 처마 띠 + 벽기둥
  const bands = [], pils = [];
  for (let y = H0 + 3.2; y < H1; y += 3.2) {
    for (const [x0, z0, x1, z1, ox, oz] of [[TW.x0, TW.z0, TW.x1, TW.z0, 0, 1], [TW.x0, TW.z1, TW.x1, TW.z1, 0, -1], [TW.x0, TW.z0, TW.x0, TW.z1, 1, 0], [TW.x1, TW.z0, TW.x1, TW.z1, -1, 0]]) {
      const len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(x1 - x0, z1 - z0);
      bands.push([new THREE.BoxGeometry(0.34, 0.22, len), M((x0 + x1) / 2 + ox * 0.17, y + 0.1, (z0 + z1) / 2 + oz * 0.17, ry)]);
      bands.push([new THREE.BoxGeometry(0.22, 0.12, len), M((x0 + x1) / 2 + ox * 0.11, y - 0.07, (z0 + z1) / 2 + oz * 0.11, ry)]);
    }
  }
  for (const [x, z] of [[TW.x0 + 0.2, TW.z0 + 0.2], [TW.x1 - 0.2, TW.z0 + 0.2], [TW.x0 + 0.2, TW.z1 - 0.2], [TW.x1 - 0.2, TW.z1 - 0.2]]) {
    pils.push([new THREE.BoxGeometry(0.6, H1 - H0, 0.6), M(x, (H0 + H1) / 2, z)]);
    pils.push([new THREE.CylinderGeometry(0.12, 0.12, H1 - H0, 6), M(x + (x < TW.cx ? 0.32 : -0.32), (H0 + H1) / 2, z + (z < 40 ? 0.32 : -0.32))]);
  }
  for (const z of [36, 44]) for (const x of [TW.x0 + 0.12, TW.x1 - 0.12]) pils.push([new THREE.BoxGeometry(0.24, H1 - H0, 0.5), M(x, (H0 + H1) / 2, z)]);
  scene.add(new THREE.Mesh(mergeGeos([...bands, ...pils]), M_TRIM));

  // 3) 걸을 수 있는 계단참과 난간
  const gap = (c) => [c - 0.98, c + 0.98];
  const [G, W, E, T] = LANDINGS;
  landingSlab(statics, G, [[G.x0, G.z1, G.x1, G.z1, 0, 1]]);
  railLine(statics, G.x0 + 0.3, G.z1 - 0.12, G.x1 - 0.3, G.z1 - 0.12, 0, [gap(TW.cx - G.x0 - 0.3)]);
  landingSlab(statics, W, [[W.x1, W.z0, W.x1, W.z1, 1, 0], [W.x0, W.z0, W.x1, W.z0, 0, -1], [W.x0, W.z1, W.x1, W.z1, 0, 1]]);
  railLine(statics, W.x1 - 0.12, W.z0 + 0.12, W.x1 - 0.12, W.z1 - 0.12, W.y, [gap(38.2 - W.z0 - 0.12), gap(41.8 - W.z0 - 0.12)]);
  railLine(statics, W.x0 + 0.3, W.z0 + 0.12, W.x1 - 0.12, W.z0 + 0.12, W.y); railLine(statics, W.x0 + 0.3, W.z1 - 0.12, W.x1 - 0.12, W.z1 - 0.12, W.y);
  landingSlab(statics, E, [[E.x0, E.z0, E.x0, E.z1, -1, 0], [E.x0, E.z0, E.x1, E.z0, 0, -1], [E.x0, E.z1, E.x1, E.z1, 0, 1]]);
  railLine(statics, E.x0 + 0.12, E.z0 + 0.12, E.x0 + 0.12, E.z1 - 0.12, E.y, [gap(38.2 - E.z0 - 0.12), gap(41.8 - E.z0 - 0.12)]);
  railLine(statics, E.x0 + 0.12, E.z0 + 0.12, E.x1 - 0.3, E.z0 + 0.12, E.y); railLine(statics, E.x0 + 0.12, E.z1 - 0.12, E.x1 - 0.3, E.z1 - 0.12, E.y);
  landingSlab(statics, T, [[T.x0, T.z0, T.x1, T.z0, 0, -1]]);
  railLine(statics, T.x0 + 0.3, T.z0 + 0.12, T.x1 - 0.3, T.z0 + 0.12, T.y, [gap(TW.cx - T.x0 - 0.3)]);
  // 계단참 위 융단
  for (const l of [G, T]) { const rug = new THREE.Mesh(new THREE.PlaneGeometry(1.7, l.z1 - l.z0 - 0.3).rotateX(-Math.PI / 2), M_RUNNER); rug.position.set(TW.cx, l.y + 0.015, (l.z0 + l.z1) / 2); scene.add(rug); }

  // 4) 장식용 위·아래 층 (걸을 수는 없고, 탑이 아주 높고 깊어 보이게)
  const deco = [];
  const NS = (y, north) => ({ x0: 14, x1: 31, z0: north ? 32 : 44.5, z1: north ? 35.5 : 48, y });
  const WE = (y, west) => ({ x0: west ? 14 : 27, x1: west ? 18 : 31, z0: 36.5, z1: 43.5, y });
  const levelsUp = [[9.6, 'WE'], [12.8, 'NS'], [16, 'WE'], [19.2, 'NS']], levelsDown = [[-3.2, 'WE'], [-6.4, 'NS'], [-9.6, 'WE'], [-12.8, 'NS']];
  for (const [y, kind] of [...levelsUp, ...levelsDown]) {
    if (kind === 'NS') for (const north of [true, false]) {
      const l = NS(y, north); deco.push(l);
      landingSlab(statics, l, [north ? [l.x0, l.z1, l.x1, l.z1, 0, 1] : [l.x0, l.z0, l.x1, l.z0, 0, -1]]);
      railLine(statics, l.x0 + 0.3, north ? l.z1 - 0.12 : l.z0 + 0.12, l.x1 - 0.3, north ? l.z1 - 0.12 : l.z0 + 0.12, y, [gap(TW.cx - l.x0 - 0.3)]);
    } else for (const west of [true, false]) {
      const l = WE(y, west); deco.push(l);
      const ex = west ? l.x1 : l.x0;
      landingSlab(statics, l, [[ex, l.z0, ex, l.z1, west ? 1 : -1, 0], [l.x0, l.z0, l.x1, l.z0, 0, -1], [l.x0, l.z1, l.x1, l.z1, 0, 1]]);
      railLine(statics, ex + (west ? -0.12 : 0.12), l.z0 + 0.12, ex + (west ? -0.12 : 0.12), l.z1 - 0.12, y, [gap(38.2 - l.z0 - 0.12), gap(41.8 - l.z0 - 0.12)]);
    }
  }
  // 고정된 계단들 (북/남 계단참 → 서/동 계단참). [북쪽에서?, 서쪽으로?, 시작 높이, 끝 높이]
  const fixed = [[true, true, 12.8, 9.6], [false, false, 12.8, 9.6], [true, false, 12.8, 16], [false, true, 12.8, 16], [true, true, 19.2, 16], [false, false, 19.2, 16],
    [true, true, -6.4, -3.2], [false, false, -6.4, -3.2], [true, false, -6.4, -9.6], [false, true, -6.4, -9.6], [true, true, -12.8, -9.6], [false, false, -12.8, -9.6]];
  for (const [north, west, ya, yb] of fixed) {
    const px = TW.cx, pz = north ? 35.5 : 44.5;
    const h = north ? (west ? -FL_H : FL_H) : (west ? -(Math.PI - FL_H) : Math.PI - FL_H);
    const g = flightGeos(ya, yb), m = M(px, 0, pz, h);
    for (const k of ['stone', 'rail', 'runner']) for (const [geo, mm] of g[k]) statics[k].push([geo, m.clone().multiply(mm)]);
  }
  // 하나는 허공에 멈춘 채 기울어 있다 (어디로 갈지 고민 중인 계단)
  { const g = flightGeos(16, 18.6), m = M(TW.cx, 0, 35.5, 0.35); for (const k of ['stone', 'rail', 'runner']) for (const [geo, mm] of g[k]) statics[k].push([geo, m.clone().multiply(mm)]); }
  scene.add(new THREE.Mesh(mergeGeos(statics.stone), M_STEP));
  scene.add(new THREE.Mesh(mergeGeos(statics.rail), M_RAIL));
  scene.add(new THREE.Mesh(mergeGeos(statics.runner), M_RUNNER));

  // 5) 움직이는 계단 A, B
  for (const f of flights) {
    const g = flightGeos(f.y0, f.y1), grp = new THREE.Group();
    grp.add(new THREE.Mesh(mergeGeos(g.stone), M_STEP), new THREE.Mesh(mergeGeos(g.rail), M_RAIL), new THREE.Mesh(mergeGeos(g.runner), M_RUNNER));
    grp.position.set(f.px, 0, f.pz); grp.rotation.y = f.h; scene.add(grp);
    f.group = grp;
    // 돌 갈리는 먼지
    const n = 48, pos = new Float32Array(n * 3), vel = new Float32Array(n * 3), life = new Float32Array(n);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xd8c8a8, size: 0.09, transparent: true, opacity: 0.7, depthWrite: false }));
    scene.add(pts);
    f.dust = { geo, pos, vel, life, n, next: 0 };
  }

  // 6) 초상화로 가득한 벽
  towerDeco.push(...deco);
  const occupied = [...LANDINGS, ...deco];
  const framesP = [], framesL = [], pics = [...Array(PORTRAIT_KINDS)].map(() => []);
  const r = rand(2026);
  const walls4 = [
    { a0: TW.x0 + 0.8, a1: TW.x1 - 0.8, pos: (a, y, o) => [a, y, TW.z0 + o], ry: 0, hole: (a, y) => (Math.abs(a - TW.cx) < 2.2 && y < 4.2), side: 'N' },
    { a0: TW.x0 + 0.8, a1: TW.x1 - 0.8, pos: (a, y, o) => [a, y, TW.z1 - o], ry: Math.PI, hole: (a, y) => (Math.abs(a - TW.cx) < 1.9 && y > 4.6 && y < 9.4), side: 'S' },
    { a0: TW.z0 + 0.8, a1: TW.z1 - 0.8, pos: (a, y, o) => [TW.x0 + o, y, a], ry: Math.PI / 2, hole: () => false, side: 'W' },
    { a0: TW.z0 + 0.8, a1: TW.z1 - 0.8, pos: (a, y, o) => [TW.x1 - o, y, a], ry: -Math.PI / 2, hole: () => false, side: 'E' },
  ];
  const touches = (w, a, y, hw, hh) => occupied.some(l => {
    const onWall = w.side === 'N' ? l.z0 <= TW.z0 + 0.01 : w.side === 'S' ? l.z1 >= TW.z1 - 0.01 : w.side === 'W' ? l.x0 <= TW.x0 + 0.01 : l.x1 >= TW.x1 - 0.01;
    if (!onWall) return false;
    const la0 = (w.side === 'N' || w.side === 'S') ? l.x0 : l.z0, la1 = (w.side === 'N' || w.side === 'S') ? l.x1 : l.z1;
    if (a + hw < la0 || a - hw > la1) return false;
    return y + hh > l.y - 1.0 && y - hh < l.y + 1.25;      // 계단참 판·난간과 겹치면 건너뜀
  });
  const living = [];
  for (const w of walls4) {
    for (let y0 = H0 + 3.2; y0 < H1 - 0.5; y0 += 3.2) {
      let a = w.a0 + r() * 0.6;
      while (a < w.a1) {
        const kind = Math.floor(r() * PORTRAIT_KINDS), land = kind >= 6;
        const s = 0.75 + r() * 0.55, hw = (land ? 0.75 : 0.55) * s, hh = (land ? 0.55 : 0.72) * s;
        const y = y0 + 1.55 + (r() - 0.5) * 0.5;
        if (a + hw > w.a1) break;
        if (!w.hole(a, y) && !touches(w, a, y, hw, hh)) {
          const [x, yy, z] = w.pos(a, y, 0.07);
          const m = M(x, yy, z, w.ry, s);
          (land ? framesL : framesP).push(m);
          pics[kind].push(M(x, yy, z, w.ry, s).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.035)));
        }
        a += hw * 2 + 0.25 + r() * 0.5;
      }
    }
  }
  const frameGeo = (w, h) => mergeGeos([[new THREE.BoxGeometry(w + 0.2, 0.12, 0.09), M(0, h / 2 + 0.04, 0)], [new THREE.BoxGeometry(w + 0.2, 0.12, 0.09), M(0, -h / 2 - 0.04, 0)],
    [new THREE.BoxGeometry(0.12, h + 0.2, 0.09), M(-w / 2 - 0.04, 0, 0)], [new THREE.BoxGeometry(0.12, h + 0.2, 0.09), M(w / 2 + 0.04, 0, 0)],
    [new THREE.BoxGeometry(0.22, 0.14, 0.12), M(0, h / 2 + 0.12, 0)], [new THREE.BoxGeometry(w + 0.04, 0.04, 0.05), M(0, -h / 2 + 0.02, 0.01)]]);
  instanced(frameGeo(1.0, 1.32), M_GOLD, framesP);
  instanced(frameGeo(1.4, 1.0), M_GOLD, framesL);
  const picMats = [];
  for (let k = 0; k < PORTRAIT_KINDS; k++) {
    if (!pics[k].length) continue;
    const land = k >= 6;
    const open = portraitTex(k, false, 0), shut = portraitTex(k, true, 0);
    const mtl = new THREE.MeshLambertMaterial({ map: open, emissive: 0x18100a });
    instanced(new THREE.PlaneGeometry(land ? 1.4 : 1.0, land ? 1.0 : 1.32), mtl, pics[k]);
    picMats.push({ k, mtl, open, shut, next: 2 + r() * 5, until: 0 });
  }
  // 초상화 속 사람들이 가끔 눈을 깜빡이고, 풍경화 속 작은 사람이 걸어간다
  const land = picMats.find(p => p.k === 6);
  let landFrame = 0, landTick = 0;
  const landCanvas = land ? land.open.image : null;
  animated.push((t, dt) => {
    for (const p of picMats) {
      if (p.k === 6) continue;
      if (t > p.next) { p.mtl.map = p.shut; p.until = t + 0.16; p.next = t + 2.5 + Math.random() * 5; }
      else if (p.until && t > p.until) { p.mtl.map = p.open; p.until = 0; }
    }
    if (landCanvas && (landTick += dt) > 0.35) {
      landTick = 0; landFrame++;
      drawPortrait(landCanvas.getContext('2d'), 6, false, landFrame); land.open.needsUpdate = true;
    }
  });

  // 7) 불빛: 큰 샹들리에 (사슬로 매달림), 계단참 촛대
  const chand = new THREE.Group();
  const big = new THREE.Mesh(CHAND_IRON, M_IRON); big.scale.setScalar(2.4); chand.add(big);
  const candles = new THREE.Mesh(CHAND_CANDLES, M_CANDLE); candles.scale.setScalar(2.4); chand.add(candles);
  const fl = new THREE.Mesh(CHAND_FLAMES, M_FLAME_CORE); fl.scale.setScalar(2.4); chand.add(fl);
  const ring2 = new THREE.Mesh(CHAND_CANDLES, M_CANDLE); ring2.scale.setScalar(1.4); ring2.position.y = 0.85; chand.add(ring2);
  const fl2 = new THREE.Mesh(CHAND_FLAMES, M_FLAME_CORE); fl2.scale.setScalar(1.4); fl2.position.y = 0.85; chand.add(fl2);
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, H1 - 10.5, 4), M_IRON); chain.position.y = (H1 - 10.5) / 2 + 2.2; chand.add(chain);
  const glowS = new THREE.Mesh(new THREE.SphereGeometry(1.6, 10, 6), new THREE.MeshBasicMaterial({ color: 0xffb060, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false }));
  glowS.position.y = 0.2; chand.add(glowS);
  chand.position.set(TW.cx, 9.6, 40); scene.add(chand);
  animated.push((t) => { chand.rotation.y = Math.sin(t * 0.25) * 0.08; glowS.material.opacity = 0.1 + Math.sin(t * 7) * 0.015; });
  lightSpot(TW.cx, 8.6, 40, 0xffbe7a, 16, 20, 0.08);
  for (const [x, z, rot, y] of [[TW.x0 + 0.05, 33.6, Math.PI / 2, 2.3], [TW.x1 - 0.05, 33.6, -Math.PI / 2, 2.3], [TW.x0 + 0.05, 40, Math.PI / 2, 4.9], [TW.x1 - 0.05, 40, -Math.PI / 2, 4.9],
    [TW.x0 + 0.05, 46.2, Math.PI / 2, 7.5], [TW.x1 - 0.05, 46.2, -Math.PI / 2, 7.5]]) sconce(x, z, rot, y);
  // 깊은 아래쪽은 희미한 촛불 몇 개만
  candleCloud(TW.cx, 40, 9, 7, 26, -4);
  candleCloud(TW.cx, 40, 10, 8, 30, 12);

  for (const o of [...scene.children]) if (!before.has(o) && o !== towerGroup) towerGroup.add(o);
  animated.push(() => {
    const dx = Math.max(TW.x0 - me.x, 0, me.x - TW.x1), dz = Math.max(TW.z0 - me.z, 0, me.z - TW.z1);
    towerGroup.visible = Math.hypot(dx, dz) < 9;
  });
  // 8) 입구 아치 (대계단 복도 쪽) + 7층 아치문
  const arch = new THREE.Mesh(archFrameGeo(3.6, 2.4, 1.25, 0.32, 0.5), M_TRIM); arch.position.set(TW.cx, 0, 30.0); scene.add(arch);
  const archIn = new THREE.Mesh(archFrameGeo(3.4, 2.4, 1.15, 0.26, 0.3), M_TRIM); archIn.position.set(TW.cx, 0, TW.z0 - 0.05); scene.add(archIn);
  const signTex = canvasTex(64, 16, (g) => {
    g.fillStyle = '#2a1d14'; g.fillRect(0, 0, 64, 16); g.fillStyle = '#d9a441'; g.fillRect(0, 0, 64, 1); g.fillRect(0, 15, 64, 1);
    g.font = '10px Galmuri11, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f3e6c8'; g.fillText('대계단 탑', 32, 8.5);
  });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.4), new THREE.MeshLambertMaterial({ map: signTex, emissive: 0x1a1208 }));
  sign.position.set(TW.cx, 3.95, 29.92); sign.rotation.y = Math.PI; scene.add(sign);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.9, 2.0), M_STONE); lintel.position.set(TW.cx, 4.15, 31.0); scene.add(lintel);
  lightSpot(TW.cx, 3.2, 31, 0xffb070, 6, 8, 0.15);
  // 7층 아치문 (꼭대기 계단참 남쪽 벽) — 안쪽이 따뜻하게 빛나는 계단
  const topArch = new THREE.Mesh(archFrameGeo(2.8, 2.3, 1.1, 0.3, 0.4), M_TRIM); topArch.position.set(TW.cx, 5.2, TW.z1 + 0.2); topArch.rotation.y = Math.PI; scene.add(topArch);
  const portalGlow = new THREE.Mesh(new THREE.ShapeGeometry(pointedShape(2.2, 2.3, 0.9)), new THREE.MeshBasicMaterial({ color: 0xffb35a, transparent: true, opacity: 0.55, fog: true }));
  portalGlow.position.set(TW.cx, 5.2, TW.z1 + 0.6); portalGlow.rotation.y = Math.PI; scene.add(portalGlow);
  for (let i = 0; i < 5; i++) box(2.1, 0.2, 0.4, M_STEP, TW.cx, 5.2 + 0.1 + i * 0.2, TW.z1 + 0.25 + i * 0.07);
  animated.push((t) => { portalGlow.material.opacity = 0.42 + Math.sin(t * 1.6) * 0.1; });
  lightSpot(TW.cx, 6.8, TW.z1 - 0.8, 0xffb35a, 7, 8, 0.1);
  const topSign = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.4), new THREE.MeshLambertMaterial({ map: canvasTex(64, 16, (g) => {
    g.fillStyle = '#2a1d14'; g.fillRect(0, 0, 64, 16); g.fillStyle = '#d9a441'; g.fillRect(0, 0, 64, 1); g.fillRect(0, 15, 64, 1);
    g.font = '10px Galmuri11, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f3e6c8'; g.fillText('↑ 7층', 32, 8.5);
  }), emissive: 0x1a1208 }));
  topSign.position.set(TW.cx, 5.2 + 3.75, TW.z1 - 0.06); topSign.rotation.y = Math.PI; scene.add(topSign);

  // 9) 7층 복도 남쪽 끝: 대계단 탑으로 내려가는 아치문
  const sev = new THREE.Mesh(archFrameGeo(2.6, 2.3, 1.0, 0.3, 0.4), M_TRIM); sev.position.set(31, 0, 21.0); sev.rotation.y = Math.PI; scene.add(sev);
  const sevGlow = new THREE.Mesh(new THREE.ShapeGeometry(pointedShape(2.0, 2.3, 0.8)), new THREE.MeshBasicMaterial({ color: 0xffb35a, transparent: true, opacity: 0.5, fog: true }));
  sevGlow.position.set(31, 0, 20.97); sevGlow.rotation.y = Math.PI; scene.add(sevGlow);
  animated.push((t) => { sevGlow.material.opacity = 0.4 + Math.sin(t * 1.6 + 1) * 0.1; });
  lightSpot(31, 2.6, 19.8, 0xffb35a, 6, 8, 0.1);
  reserve(28, 19.5, 34, 21.5);
}

/* 매 프레임: 계단 돌리기, 타고 있으면 같이 돌기, 먼지 */
function updateStairs(t, dt) {
  stairT += dt;
  for (const f of flights) {
    const nh = flightHeading(f, stairT), d = nh - f.h;
    f.swinging = Math.abs(d) > 1e-6;
    f.h = nh;
    if (f.group) f.group.rotation.y = nh;
    if (me.surf === f && f.swinging) {
      const dx = me.x - f.px, dz = me.z - f.pz, c = Math.cos(d), s = Math.sin(d);
      me.x = f.px + dx * c + dz * s; me.z = f.pz - dx * s + dz * c;
      me.facing += d;
    }
    // 먼지: 도는 동안 축과 끝에서 돌가루가 떨어진다
    const D = f.dust; if (!D) continue;
    if (f.swinging && (D.next -= dt) < 0) {
      D.next = 0.03;
      for (let j = 0; j < 2; j++) {
        const i = Math.floor(Math.random() * D.n), atEnd = Math.random() < 0.5;
        const ex = atEnd ? f.px + Math.sin(nh) * FL_L : f.px, ez = atEnd ? f.pz + Math.cos(nh) * FL_L : f.pz, ey = atEnd ? f.y1 - 0.5 : f.y0 - 0.4;
        D.pos[i * 3] = ex + (Math.random() - 0.5) * 0.8; D.pos[i * 3 + 1] = ey; D.pos[i * 3 + 2] = ez + (Math.random() - 0.5) * 0.8;
        D.vel[i * 3] = (Math.random() - 0.5) * 0.6; D.vel[i * 3 + 1] = -0.3 - Math.random() * 0.6; D.vel[i * 3 + 2] = (Math.random() - 0.5) * 0.6; D.life[i] = 2.2;
      }
    }
    for (let i = 0; i < D.n; i++) {
      if (D.life[i] <= 0) { D.pos[i * 3 + 1] = -999; continue; }
      D.life[i] -= dt; D.vel[i * 3 + 1] -= dt * 0.8;
      D.pos[i * 3] += D.vel[i * 3] * dt; D.pos[i * 3 + 1] += D.vel[i * 3 + 1] * dt; D.pos[i * 3 + 2] += D.vel[i * 3 + 2] * dt;
    }
    D.geo.attributes.position.needsUpdate = true;
  }
  if (me.surf && me.surf.swinging && !found.has('MOVING_STAIR') && built) {
    toast('계단이 움직여요! 난간을 꽉 잡아요 ✨');
    discover('MOVING_STAIR');
  }
}

/* 꼭대기 아치문 ↔ 7층 복도 (화면이 잠깐 어두워졌다가 도착) */
let porting = false;
const fadeEl = document.createElement('div'); fadeEl.className = 'cw-fade'; container.appendChild(fadeEl);
function portalTo(x, z, y, facing, theta, msg) {
  if (porting) return;
  porting = true; keys.clear(); me.target = null;
  fadeEl.classList.add('on');
  setTimeout(() => {
    me.x = x; me.z = z; me.y = y; me.surf = null; me.safe = null; me.facing = facing;
    inputTheta = orbit.theta; camSnapped = false;      // 카메라 방향은 그대로 (자유 시점)
    setTimeout(() => { fadeEl.classList.remove('on'); porting = false; if (msg) toast(msg); }, 120);
  }, 420);
}
function checkPortals() {
  if (porting) return;
  if (me.y > 4.8 && me.z > TW.z1 - 0.62 && Math.abs(me.x - TW.cx) < 1.0) portalTo(31, 19.6, 0, Math.PI, 0, '빙글빙글 계단을 올라 7층에 도착했어요');
  else if (me.y < 0.5 && me.z > 20.38 && me.z < 21 && Math.abs(me.x - 31) < 1.0) portalTo(TW.cx + 1.2, 46.4, 5.2, -Math.PI / 2, Math.PI / 2, '대계단 탑 꼭대기예요');
}

// ═════════════════ 3-B. 안뜰 · 금지된 숲 · 물약 교실 · 상점 (재료 채집 → 물약 → 판매) ═════════════════
/* 채집 장소 id 는 "종류#번호" (예: FOREST_MUSHROOM#3). 서버(/api/alchemy/gather)가 무엇이 나올지와 다시 자라는 시간을 정한다.
   가마솥·상점·채집은 alchemy.js 의 window.Alchemy 로 부른다 (없어도 성은 그대로 동작). */
const forestTiles = new Set();               // 숲 바닥 칸 (둘레에 벽을 세우지 않는다)
const FO = { x0: 4, x1: 74, z0: 92, z1: 138, cx: 39, cz: 115, rx: 32, rz: 22 };
const COURT = { x0: 25, x1: 52, z0: 67, z1: 89, cx: 38.5, cz: 78 };
const POTION = { x0: 10, x1: 22, z0: 70, z1: 86 };
const spots = [];                            // 채집 장소 {id, type, label, pos, vis, glow, until, hit}
const stations = [];                         // 가마솥·상점 {kind, pos, label, hit}
const pathTiles = new Set();
const POND = { x: 24.5, z: 122.5, r: 3.4 };
const SPOT_LABEL = {
  COURTYARD_HERB: ['약초밭'],
  COURTYARD_FOUNTAIN: ['분수 샘물'],
  FOREST_MUSHROOM: ['버섯 무리'],
  FOREST_MOONFLOWER: ['달빛꽃 덤불'],
  FOREST_FIREFLY: ['반딧불이 무리'],
  FOREST_ROOT: ['오래된 나무뿌리'],
};
const SPOT_COLOR = { COURTYARD_HERB: '#7fb35a', COURTYARD_FOUNTAIN: '#6fb4ff', FOREST_MUSHROOM: '#4fe0c8', FOREST_MOONFLOWER: '#e8ecff', FOREST_FIREFLY: '#f4e36a', FOREST_ROOT: '#b07ae0' };
const alchemyOpen = () => !!(window.Alchemy && window.Alchemy.isOpen && window.Alchemy.isOpen());

function distToSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1;
  const u = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L));
  return Math.hypot(px - ax - dx * u, pz - az - dz * u);
}
const FOREST_PATH = [[38.5, 92], [38.5, 98], [34, 104], [30, 110], [31, 116.5], [36, 120], [44, 124], [52, 120], [58, 112], [54, 104], [46, 100], [40, 97.5]];
function pathDist(x, z) {
  let d = 99;
  for (let i = 0; i < FOREST_PATH.length - 1; i++) d = Math.min(d, distToSeg(x, z, ...FOREST_PATH[i], ...FOREST_PATH[i + 1]));
  return d;
}

/* 설계도: 정문 → 안뜰(회랑) → 쇠 대문 → 금지된 숲, 안뜰 서쪽 → 물약 교실 */
function buildOutdoorLayout() {
  area('', 37, 64, 40, 67);                                              // 현관 홀 정문 아래 통로
  area('안뜰', COURT.x0, COURT.z0, COURT.x1, COURT.z1, { floor: 'court', outdoor: true });
  area('', 22, 77, 25, 79);                                              // 안뜰 서쪽 회랑 → 물약 교실
  area('물약 교실', POTION.x0, POTION.z0, POTION.x1, POTION.z1, { floor: 'dark' });
  area('', 37, 89, 40, 92);                                              // 쇠 대문
  // 숲: 둥글고 울퉁불퉁한 모양 (가장자리는 나무가 빽빽해서 벽 없이도 막힌다)
  const cand = new Set();
  for (let x = FO.x0; x < FO.x1; x++) for (let z = FO.z0; z < FO.z1; z++) {
    const nx = (x + 0.5 - FO.cx) / FO.rx, nz = (z + 0.5 - FO.cz) / FO.rz;
    const n = Math.sin(x * 0.31) * 0.5 + Math.sin(z * 0.27 + 1.3) * 0.5 + Math.sin((x + z) * 0.17) * 0.4;
    if (nx * nx + nz * nz < 1 + 0.13 * n || (x >= 36 && x <= 40 && z < 98)) cand.add(key(x, z));
  }
  // 입구에서 이어진 칸만 남긴다
  const q = [key(38, 92)], seen = new Set(q);
  while (q.length) {
    const k = q.pop(); const [x, z] = k.split(',').map(Number);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nk = key(x + dx, z + dz); if (cand.has(nk) && !seen.has(nk)) { seen.add(nk); q.push(nk); } }
  }
  for (const k of seen) { walk.add(k); forestTiles.add(k); }
  areas.push({ name: '금지된 숲', x0: FO.x0, z0: FO.z0, x1: FO.x1, z1: FO.z1, outdoor: true, forest: true, floor: 'forest' });
  for (const k of forestTiles) { const [x, z] = k.split(',').map(Number); if (pathDist(x + 0.5, z + 0.5) < 1.15) pathTiles.add(k); }
  // 연못 (물이라 못 들어간다)
  for (const k of forestTiles) { const [x, z] = k.split(',').map(Number); if (Math.hypot(x + 0.5 - POND.x, z + 0.5 - POND.z) < POND.r) blocked.add(k); }
  // 안뜰: 분수, 약초밭, 회랑 기둥, 큰 나무, 상점
  for (let x = 36; x <= 40; x++) for (let z = 76; z <= 80; z++) if (Math.hypot(x + 0.5 - COURT.cx, z + 0.5 - COURT.cz) < 2.45) block(x, z);
  for (const b of HERB_BEDS) for (let x = Math.floor(b.x - b.w / 2 + 0.01); x < b.x + b.w / 2; x++) block(x, Math.floor(b.z));
  for (const c of arcadeColumns()) block(Math.floor(c.x), Math.floor(c.z));
  block(46, 72); block(47, 72); block(46, 71); block(47, 71);                                         // 오래된 나무
  for (let z = 72; z <= 75; z++) { block(50, z); block(51, z); }                                     // 부엉이 잡화점
  // 물약 교실: 작업대, 가마솥, 선반
  for (let x = 14; x <= 17; x++) for (let z = 74; z <= 75; z++) block(x, z);
  for (let z = 79; z <= 82; z++) block(18, z);      // 가마솥 옆 재료 탁자
  for (let x = 15; x <= 16; x++) for (let z = 80; z <= 81; z++) block(x, z);
  block(20, 72); block(20, 83); block(20, 78);
  for (let z = 71; z <= 84; z++) block(10, z);
}
const HERB_BEDS = [
  { x: 32.6, z: 72.5, w: 4 }, { x: 44.4, z: 74.5, w: 3 },
  { x: 32.6, z: 83.5, w: 4 }, { x: 44.4, z: 83.5, w: 4 },
];
function arcadeColumns() {
  const out = [];
  for (let x = 27.5; x <= 49.6; x += 3.15) { out.push({ x, z: 69.5, side: 'n' }); out.push({ x, z: 86.5, side: 's' }); }
  for (let z = 72.65; z <= 83.5; z += 3.15) { out.push({ x: 27.5, z, side: 'w' }); out.push({ x: 49.5, z, side: 'e' }); }
  return out.filter(c => !(c.side === 'w' && Math.abs(c.z - 78) < 1.2) && !(c.side === 's' && Math.abs(c.x - 38.5) < 1.6));
}

// ── 바깥 텍스처 ──
floorTex.court = flagTex(13, ['#8a8574', '#938d7b', '#7e7a6a', '#8d8a78', '#75735f'], '#2c3424');
floorTex.forest = canvasTex(64, 64, (g) => {
  g.fillStyle = '#1c2616'; g.fillRect(0, 0, 64, 64);
  const r = rand(91), pal = ['#243220', '#18200f', '#2e2a1a', '#3a2e1c', '#263a1e', '#1e2c18'];
  for (let i = 0; i < 520; i++) { g.fillStyle = pick(r, pal); g.fillRect(Math.floor(r() * 64), Math.floor(r() * 64), 1 + Math.floor(r() * 2), 1); }
  for (let i = 0; i < 26; i++) { const x = Math.floor(r() * 62), y = Math.floor(r() * 62); g.fillStyle = r() > 0.5 ? '#5a3a1e' : '#6e4a22'; g.fillRect(x, y, 2, 1); g.fillRect(x + 1, y + 1, 1, 1); }
  for (let i = 0; i < 18; i++) { const x = Math.floor(r() * 62), y = Math.floor(r() * 60); g.fillStyle = '#3c5a2c'; g.fillRect(x, y, 1, 3); g.fillRect(x + 1, y + 1, 1, 2); }
}, true);
const dirtTex = canvasTex(32, 32, (g) => {
  g.fillStyle = '#3e3022'; g.fillRect(0, 0, 32, 32);
  const r = rand(17);
  for (let i = 0; i < 160; i++) { g.fillStyle = pick(r, ['#4a3a28', '#33281c', '#55432e', '#2c2218']); g.fillRect(Math.floor(r() * 32), Math.floor(r() * 32), 1, 1); }
  for (let i = 0; i < 10; i++) { g.fillStyle = '#7a6a56'; g.fillRect(Math.floor(r() * 31), Math.floor(r() * 31), 2, 1); }
}, true);
const grassTex = canvasTex(32, 32, (g) => {
  g.fillStyle = '#26401f'; g.fillRect(0, 0, 32, 32);
  const r = rand(29);
  for (let i = 0; i < 240; i++) { g.fillStyle = pick(r, ['#2f4c25', '#1f361a', '#38582c', '#2a4422']); const x = Math.floor(r() * 32), y = Math.floor(r() * 31); g.fillRect(x, y, 1, 2); }
  for (let i = 0; i < 6; i++) { g.fillStyle = pick(r, ['#c9b8f0', '#f0e6c0', '#e8a0b8']); g.fillRect(Math.floor(r() * 32), Math.floor(r() * 32), 1, 1); }
}, true);
const roofTex = canvasTex(32, 32, (g) => {
  g.fillStyle = '#2a2a33'; g.fillRect(0, 0, 32, 32);
  for (let y = 0; y < 32; y += 4) for (let x = (y / 4) % 2 ? -3 : 0; x < 32; x += 6) {
    g.fillStyle = ((x + y) % 12) ? '#3a3a46' : '#33333e'; g.fillRect(x + 1, y + 1, 5, 3);
    g.fillStyle = '#1c1c24'; g.fillRect(x + 1, y + 3, 5, 1);
  }
}, true);
const ivyTex = canvasTex(32, 48, (g) => {
  const r = rand(55);
  for (let i = 0; i < 260; i++) {
    const x = Math.floor(r() * 32), y = Math.floor(Math.pow(r(), 0.7) * 48);
    if (Math.abs(x - 16) > 15 - y * 0.18) continue;
    g.fillStyle = pick(r, ['#2c4a22', '#36592a', '#1f3618', '#41662f']); g.fillRect(x, y, 2, 2);
  }
  g.fillStyle = '#3a2a1c'; for (let y = 0; y < 44; y++) g.fillRect(16 + Math.round(Math.sin(y * 0.4) * 2), y, 1, 1);
}, false);
function textTex(lines, w, h, bg, fg, border) {
  return canvasTex(w, h, (g) => {
    g.fillStyle = border; g.fillRect(0, 0, w, h); g.fillStyle = bg; g.fillRect(2, 2, w - 4, h - 4);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach(([txt, size, y]) => { g.font = `bold ${size}px Galmuri11, monospace`; g.fillText(txt, w / 2, y); });
  }, false);
}

// ── 색 있는 도형 합치기 (풀·버섯 같은 작은 소품을 한 번에 그리려고) ──
const M_VC = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const M_VC_GLOW = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true });
function mergeColored(list) {
  const pos = [], nor = [], col = [], c = new THREE.Color();
  for (const [geo, m, hex] of list) {
    const g2 = geo.index ? geo.toNonIndexed() : geo.clone();
    if (m) g2.applyMatrix4(m);
    g2.computeVertexNormals();
    c.set(hex);
    const p = g2.attributes.position.array, n = g2.attributes.normal.array;
    for (let i = 0; i < p.length; i++) { pos.push(p[i]); nor.push(n[i]); }
    for (let i = 0; i < p.length / 3; i++) col.push(c.r, c.g, c.b);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}
const BOX = new THREE.BoxGeometry(1, 1, 1);

// ── 채집 장소 모양 ──
function plantParts(type, variant, r) {
  const solid = [], glow = [];
  const S = (geo, m, hex) => solid.push([geo, m, hex]), G = (geo, m, hex) => glow.push([geo, m, hex]);
  if (type === 'COURTYARD_HERB') {
    if (variant === 0) {          // 라벤더: 가는 줄기 + 보라 이삭
      for (let i = 0; i < 11; i++) {
        const a = r() * 6.28, d = r() * 0.38, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.32 + r() * 0.22;
        S(BOX, M(x, h / 2, z, 0, 0.03, h, 0.03, (r() - 0.5) * 0.3, (r() - 0.5) * 0.3), '#5d7a46');
        S(BOX, M(x, h + 0.08, z, 0, 0.07, 0.18, 0.07), pick(r, ['#8a6ad0', '#9b7ae0', '#7458b8']));
      }
      for (let i = 0; i < 6; i++) S(BOX, M((r() - 0.5) * 0.5, 0.06, (r() - 0.5) * 0.5, r() * 3, 0.16, 0.05, 0.05), '#7a9a5e');
    } else if (variant === 1) {   // 박하: 둥글게 모인 밝은 잎
      for (let i = 0; i < 16; i++) {
        const a = r() * 6.28, d = 0.08 + r() * 0.3, h = 0.06 + r() * 0.3;
        S(BOX, M(Math.cos(a) * d, h, Math.sin(a) * d, a, 0.17, 0.04, 0.12, (r() - 0.5) * 0.6), pick(r, ['#6fbf5a', '#82d06a', '#5aa84a']));
      }
    } else {                      // 쐐기풀: 키 크고 짙은 톱니잎
      for (let i = 0; i < 6; i++) {
        const x = (r() - 0.5) * 0.5, z = (r() - 0.5) * 0.5, h = 0.5 + r() * 0.25;
        S(BOX, M(x, h / 2, z, 0, 0.035, h, 0.035), '#3f5a2e');
        for (let j = 0; j < 4; j++) S(BOX, M(x, 0.15 + j * 0.13, z, j * 1.7 + r(), 0.2, 0.03, 0.08), j % 2 ? '#2f4a24' : '#3a5a2c');
      }
    }
  } else if (type === 'FOREST_MUSHROOM') {
    for (let i = 0; i < 7; i++) {
      const a = r() * 6.28, d = r() * 0.45, x = Math.cos(a) * d, z = Math.sin(a) * d, h = 0.1 + r() * 0.28, s = 0.08 + r() * 0.12;
      S(new THREE.CylinderGeometry(s * 0.35, s * 0.45, h, 5), M(x, h / 2, z), '#d8d0bc');
      G(new THREE.CylinderGeometry(s * 0.25, s * 1.15, s * 0.7, 6), M(x, h + s * 0.3, z), pick(r, ['#3fe0c8', '#5ae8d8', '#2ec8b8']));
      G(BOX, M(x + s * 0.4, h + s * 0.5, z, 0, 0.03, 0.03, 0.03), '#e8fff8');
    }
    for (let i = 0; i < 4; i++) S(BOX, M((r() - 0.5) * 0.7, 0.04, (r() - 0.5) * 0.7, r() * 3, 0.3, 0.08, 0.12), '#3a2c1e');
  } else if (type === 'FOREST_MOONFLOWER') {
    for (let i = 0; i < 3; i++) {
      const x = (r() - 0.5) * 0.5, z = (r() - 0.5) * 0.5, h = 0.35 + r() * 0.25;
      S(BOX, M(x, h / 2, z, 0, 0.03, h, 0.03), '#3c6a4a');
      S(BOX, M(x + 0.08, h * 0.4, z, 0.5, 0.18, 0.03, 0.07), '#4a7a56');
      for (let p = 0; p < 5; p++) { const a = p * 1.2566; G(BOX, M(x + Math.cos(a) * 0.09, h + 0.03, z + Math.sin(a) * 0.09, -a, 0.13, 0.025, 0.07, 0, 0.35), '#dfe8ff'); }
      G(BOX, M(x, h + 0.06, z, 0, 0.05, 0.05, 0.05), '#fff2a0');
    }
  } else if (type === 'FOREST_FIREFLY') {           // 반딧불이가 모여 사는 키 작은 덤불
    for (let i = 0; i < 9; i++) S(new THREE.IcosahedronGeometry(0.18 + r() * 0.12, 0), M((r() - 0.5) * 0.6, 0.15 + r() * 0.2, (r() - 0.5) * 0.6), pick(r, ['#1f3a1c', '#264a22', '#1a3018']));
  } else if (type === 'FOREST_ROOT') {              // 흙더미에서 비틀린 뿌리 + 보라 빛
    S(new THREE.IcosahedronGeometry(0.42, 0), M(0, 0.05, 0, 0, 1, 0.35, 1), '#2e2416');
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + r() * 0.4; S(BOX, M(Math.cos(a) * 0.32, 0.1, Math.sin(a) * 0.32, -a, 0.42, 0.07, 0.08, 0, 0.25), '#5a3e24'); }
    for (let i = 0; i < 4; i++) S(BOX, M((r() - 0.5) * 0.2, 0.3 + i * 0.05, (r() - 0.5) * 0.2, r() * 3, 0.22, 0.03, 0.08, (r() - 0.5)), '#4a7a3a');
    G(BOX, M(0, 0.12, 0, 0, 0.5, 0.02, 0.5), '#6a3ab0');
  }
  return { solid, glow };
}
function addSpot(type, idx, x, z, variant = 0, opts = {}) {
  const r = rand(idx * 31 + type.length * 7 + 3);
  const vis = new THREE.Group(); vis.position.set(x, 0, z); scene.add(vis);
  let glowMesh = null;
  if (type !== 'COURTYARD_FOUNTAIN') {
    const { solid, glow } = plantParts(type, variant, r);
    if (solid.length) vis.add(new THREE.Mesh(mergeColored(solid), M_VC));
    if (glow.length) { glowMesh = new THREE.Mesh(mergeColored(glow), M_VC_GLOW); vis.add(glowMesh); }
  }
  let flies = null;
  if (type === 'FOREST_FIREFLY') {
    const n = 16, pos = new Float32Array(n * 3);
    flies = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)),
      new THREE.PointsMaterial({ color: 0xf4f07a, size: 2.2, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    flies.userData.seed = r() * 10; vis.add(flies);
  }
  const hit = new THREE.Mesh(new THREE.BoxGeometry(opts.hw || 1.0, opts.hh || 0.9, opts.hd || 1.0), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.set(x, (opts.hh || 0.9) / 2 + (opts.hy || 0), z); scene.add(hit);
  const labels = SPOT_LABEL[type];
  const s = { id: `${type}#${idx}`, type, label: labels[variant % labels.length], pos: new V3(x, opts.py ?? 0.5, z), vis, glow: glowMesh, flies, hit, until: 0, grow: 1, range: opts.range || 1.7 };
  hit.userData.spotRef = s;
  spots.push(s);
  if (type.startsWith('FOREST_') && type !== 'FOREST_FIREFLY') lightSpot(x, 0.8, z, type === 'FOREST_ROOT' ? 0x9a5ae0 : type === 'FOREST_MOONFLOWER' ? 0xb8c8ff : 0x3fe0c8, 2.2, 4.5, 0.05);
  return s;
}
function addStation(kind, x, z, label, hw, hh, hd, range = 2.4) {
  const hit = new THREE.Mesh(new THREE.BoxGeometry(hw, hh, hd), new THREE.MeshBasicMaterial({ visible: false }));
  hit.position.set(x, hh / 2, z); scene.add(hit);
  const st = { kind, label, pos: new V3(x, 1.4, z), hit, range };
  hit.userData.stationRef = st;
  stations.push(st);
  return st;
}

// ── 밤하늘 (별·달) : 카메라를 따라다니는 큰 공 ──
const sky = new THREE.Group(); scene.add(sky);
const moonLight = new THREE.DirectionalLight(0x9fb4ff, 0); moonLight.position.set(-30, 60, -40); scene.add(moonLight); scene.add(moonLight.target);
const hemiOut = new THREE.HemisphereLight(0x5a6ea8, 0x1a2414, 0); scene.add(hemiOut);
let outF = 0, forestF = 0;
function buildSky() {
  const r = rand(7);
  for (const [n, size, color] of [[520, 1.6, 0xc8d0ff], [140, 2.6, 0xfff0c8]]) {
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const az = r() * Math.PI * 2, el = Math.asin(0.12 + r() * 0.88);
      pos[i * 3] = Math.cos(el) * Math.cos(az) * 100; pos[i * 3 + 1] = Math.sin(el) * 100; pos[i * 3 + 2] = Math.cos(el) * Math.sin(az) * 100;
    }
    const pts = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(pos, 3)),
      new THREE.PointsMaterial({ color, size, sizeAttenuation: false, fog: false, depthWrite: false, transparent: true }));
    pts.renderOrder = -10; sky.add(pts);
    animated.push((t) => { pts.material.opacity = (0.45 + 0.55 * outF) * (size > 2 ? 0.75 + Math.sin(t * 1.7) * 0.25 : 0.85 + Math.sin(t * 2.3 + 1) * 0.15); });
  }
  // 은하수 띠
  const band = new THREE.Mesh(new THREE.PlaneGeometry(220, 26), new THREE.MeshBasicMaterial({ map: canvasTex(64, 16, (g) => {
    const grd = g.createLinearGradient(0, 0, 0, 16); grd.addColorStop(0, 'rgba(120,130,220,0)'); grd.addColorStop(0.5, 'rgba(150,150,230,.28)'); grd.addColorStop(1, 'rgba(120,130,220,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 16);
    const rr = rand(3); for (let i = 0; i < 90; i++) { g.fillStyle = 'rgba(230,230,255,.5)'; g.fillRect(Math.floor(rr() * 64), 4 + Math.floor(rr() * 8), 1, 1); }
  }), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  band.position.set(0, 70, 0); band.rotation.set(-Math.PI / 2 + 0.5, 0.4, 0.9); band.renderOrder = -9; sky.add(band);
  // 달 + 달무리
  const moonTex = canvasTex(32, 32, (g) => {
    g.fillStyle = '#f4ecd0'; g.beginPath(); g.arc(16, 16, 14, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ddd2b0'; for (const [x, y, rr] of [[11, 12, 3], [20, 19, 4], [18, 9, 2], [10, 21, 2]]) { g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.fill(); }
  });
  const moon = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshBasicMaterial({ map: moonTex, transparent: true, fog: false, depthWrite: false }));
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ map: poolTex, color: 0x8fa0e0, transparent: true, opacity: 0.5, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  const mdir = new V3(-0.35, 0.62, -0.7).normalize().multiplyScalar(92);
  moon.position.copy(mdir); halo.position.copy(mdir).multiplyScalar(1.01);
  moon.renderOrder = -8; halo.renderOrder = -9;
  sky.add(halo); sky.add(moon);
  animated.push(() => { moon.lookAt(camera.position); halo.lookAt(camera.position); halo.material.opacity = 0.2 + outF * 0.35; moon.material.opacity = 0.35 + outF * 0.65; });
}

// ── 안뜰 ──
function buildCourtyard() {
  const C2 = COURT;
  // 정문 활짝 열기 (현관 홀 남쪽 큰 문)
  // 잔디밭 4칸 (+ 낮은 생울타리), 십자 판석길은 바닥 그대로
  const lawnMat = new THREE.MeshLambertMaterial({ map: grassTex });
  const lawns = [[28.6, 70.6, 37.3, 76.7], [39.7, 70.6, 48.4, 76.7], [28.6, 79.3, 37.3, 85.4], [39.7, 79.3, 48.4, 85.4]];
  const hedge = [], curb = [];
  for (const [x0, z0, x1, z1] of lawns) {
    const w = x1 - x0, d = z1 - z0;
    const t = grassTex.clone(); t.needsUpdate = true; t.repeat.set(w / 2, d / 2); t.wrapS = t.wrapT = THREE.RepeatWrapping;
    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: t }));
    lawn.position.set((x0 + x1) / 2, 0.035, (z0 + z1) / 2); scene.add(lawn);
    curb.push([new THREE.BoxGeometry(w + 0.2, 0.1, 0.12), M((x0 + x1) / 2, 0.05, z0)], [new THREE.BoxGeometry(w + 0.2, 0.1, 0.12), M((x0 + x1) / 2, 0.05, z1)],
      [new THREE.BoxGeometry(0.12, 0.1, d), M(x0, 0.05, (z0 + z1) / 2)], [new THREE.BoxGeometry(0.12, 0.1, d), M(x1, 0.05, (z0 + z1) / 2)]);
    // 바깥쪽(회랑 쪽) 두 변에만 생울타리 (안쪽은 열어 둔다)
    const outerX = x0 < 38 ? x0 : x1, outerZ = z0 < 78 ? z0 : z1;
    for (let x = x0 + 0.4; x < x1 - 0.3; x += 0.62) hedge.push([new THREE.BoxGeometry(0.62, 0.42 + Math.sin(x * 3) * 0.04, 0.42), M(x + 0.3, 0.24, outerZ), '#22401e']);
    for (let z = z0 + 0.4; z < z1 - 0.3; z += 0.62) hedge.push([new THREE.BoxGeometry(0.42, 0.42 + Math.sin(z * 3) * 0.04, 0.62), M(outerX, 0.24, z + 0.3), '#264a22']);
  }
  scene.add(new THREE.Mesh(mergeGeos(curb), M_TRIM_D));
  scene.add(new THREE.Mesh(mergeColored(hedge.map(([g, m]) => [g, m, '#24431f'])), M_VC));
  // 약초밭 (돌 테두리 화단 + 흙) 과 채집 장소
  let herbIdx = 0;
  const bedParts = [], soil = [];
  for (const b of HERB_BEDS) {
    bedParts.push([new THREE.BoxGeometry(b.w, 0.34, 0.95), M(b.x, 0.17, b.z)]);
    soil.push([new THREE.BoxGeometry(b.w - 0.18, 0.04, 0.78), M(b.x, 0.35, b.z), '#3a2a1c']);
    const n = b.w >= 4 ? 2 : 2;
    for (let i = 0; i < n; i++) {
      const x = b.x - b.w / 2 + (i + 0.5) * (b.w / n);
      const s = addSpot('COURTYARD_HERB', herbIdx, x, b.z, herbIdx % 3, { hy: 0.3, hh: 0.8, py: 0.9 });
      s.vis.position.y = 0.36;
      herbIdx++;
    }
  }
  scene.add(new THREE.Mesh(mergeGeos(bedParts), M_TRIM_D));
  scene.add(new THREE.Mesh(mergeColored(soil), M_VC));
  // 분수 (3단, 물이 흘러내림)
  const fx = C2.cx, fz = C2.cz, fp = [];
  fp.push([new THREE.CylinderGeometry(2.3, 2.4, 0.55, 12), M(fx, 0.27, fz)]);
  fp.push([new THREE.CylinderGeometry(0.45, 0.6, 1.5, 8), M(fx, 1.0, fz)]);
  fp.push([new THREE.CylinderGeometry(1.15, 0.55, 0.3, 10), M(fx, 1.75, fz)]);
  fp.push([new THREE.CylinderGeometry(0.22, 0.3, 0.9, 6), M(fx, 2.3, fz)]);
  fp.push([new THREE.CylinderGeometry(0.55, 0.28, 0.2, 8), M(fx, 2.8, fz)]);
  fp.push([new THREE.ConeGeometry(0.16, 0.45, 6), M(fx, 3.15, fz)]);
  const fountain = new THREE.Group(); scene.add(fountain);
  fountain.add(new THREE.Mesh(mergeGeos(fp), M_TRIM));
  const waterTex = canvasTex(32, 32, (g) => {
    g.fillStyle = '#2a5a8a'; g.fillRect(0, 0, 32, 32);
    const r = rand(5); for (let i = 0; i < 60; i++) { g.fillStyle = pick(r, ['#3a78b0', '#4a90c8', '#22507c', '#8ac0f0']); g.fillRect(Math.floor(r() * 32), Math.floor(r() * 32), 2 + Math.floor(r() * 3), 1); }
  }, true);
  const wmat = new THREE.MeshBasicMaterial({ map: waterTex, color: 0x9fc8ff, fog: true });
  const pool = new THREE.Mesh(new THREE.CircleGeometry(2.12, 14).rotateX(-Math.PI / 2), wmat); pool.position.set(fx, 0.5, fz); fountain.add(pool);
  const bowl = new THREE.Mesh(new THREE.CircleGeometry(1.0, 10).rotateX(-Math.PI / 2), wmat); bowl.position.set(fx, 1.91, fz); fountain.add(bowl);
  const fall = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 2.0, 1.4, 12, 1, true), new THREE.MeshBasicMaterial({ map: shaftTex, color: 0x9fd0ff, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  fall.position.set(fx, 1.2, fz); fountain.add(fall);
  // 카메라가 분수 안으로 들어가면 분수를 숨긴다 (돌 테두리가 화면을 가리지 않게)
  animated.push(() => { fountain.visible = Math.hypot(camera.position.x - fx, camera.position.z - fz) > 3.7; });
  // 물방울
  const dn = 70, dpos = new Float32Array(dn * 3), dv = [];
  for (let i = 0; i < dn; i++) dv.push({ a: Math.random() * 6.28, t: Math.random() });
  const drops = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(dpos, 3)), new THREE.PointsMaterial({ color: 0xcfe8ff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.8 }));
  scene.add(drops);
  animated.push((t, dt) => {
    waterTex.offset.x = t * 0.05; waterTex.offset.y = Math.sin(t * 0.6) * 0.04;
    fall.material.opacity = 0.26 + Math.sin(t * 5) * 0.06;
    const a = drops.geometry.attributes.position;
    for (let i = 0; i < dn; i++) {
      const d = dv[i]; d.t += dt * 0.9; if (d.t > 1) { d.t = 0; d.a = Math.random() * 6.28; }
      const top = d.t < 0.5, u = top ? d.t * 2 : (d.t - 0.5) * 2;
      const rr = top ? 0.2 + u * 0.4 : 1.05 + u * 0.9, y = top ? 3.0 + Math.sin(u * Math.PI) * 0.35 - u * 1.0 : 1.95 - u * 1.4;
      a.setXYZ(i, fx + Math.cos(d.a) * rr, y, fz + Math.sin(d.a) * rr);
    }
    a.needsUpdate = true;
  });
  lightSpot(fx, 1.6, fz, 0x7ab8ff, 6, 8, 0.08);
  addSpot('COURTYARD_FOUNTAIN', 0, fx, fz + 2.35, 0, { hw: 1.6, hh: 0.7, hd: 0.6, py: 0.9, range: 1.9 });
  addSpot('COURTYARD_FOUNTAIN', 1, fx, fz - 2.35, 0, { hw: 1.6, hh: 0.7, hd: 0.6, py: 0.9, range: 1.9 });
  // 회랑: 다발 기둥 + 뾰족 아치 + 기와 지붕
  const cols = arcadeColumns(), colH = 3.1;
  const cgeo = columnGeo(colH), cm = [];
  for (const c of cols) cm.push(M(c.x, 0, c.z, 0, 0.75, 1, 0.75));
  instanced(cgeo, M_TRIM, cm);
  const arch = archFrameGeo(2.7, 2.35, 0.75, 0.2, 0.34), am = [];
  for (let x = 27.5; x < 49.5; x += 3.15) { if (Math.abs(x + 1.575 - 38.5) > 1.6) am.push(M(x + 1.575, 0, 86.5, Math.PI)); am.push(M(x + 1.575, 0, 69.5, 0)); }
  for (let z = 69.5; z < 86.5; z += 3.15) { if (Math.abs(z + 1.575 - 78) > 1.3) am.push(M(27.5, 0, z + 1.575, -Math.PI / 2)); am.push(M(49.5, 0, z + 1.575, Math.PI / 2)); }
  instanced(arch, M_TRIM, am);
  // 아치 위 벽띠 (기둥 머리 위를 잇는 돌)
  const beam = [];
  beam.push([new THREE.BoxGeometry(22.3, 0.6, 0.36), M(38.5, colH + 0.28, 69.5)], [new THREE.BoxGeometry(22.3, 0.6, 0.36), M(38.5, colH + 0.28, 86.5)]);
  beam.push([new THREE.BoxGeometry(0.36, 0.6, 17.3), M(27.5, colH + 0.28, 78)], [new THREE.BoxGeometry(0.36, 0.6, 17.3), M(49.5, colH + 0.28, 78)]);
  scene.add(new THREE.Mesh(mergeGeos(beam), M_STONE));
  const roofMat = new THREE.MeshLambertMaterial({ map: roofTex, side: THREE.DoubleSide });
  const mkRoof = (cx, cz, w, d, ry) => {
    const t = roofTex.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(w / 1.5, 2);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 2.9), new THREE.MeshLambertMaterial({ map: t, side: THREE.DoubleSide }));
    m.position.set(cx, colH + 1.15, cz); m.rotation.order = 'YXZ'; m.rotation.y = ry; m.rotation.x = -Math.PI / 2 + 0.42;
    vaultGroup.add(m);
  };
  mkRoof(38.5, 68.2, 26.6, 0, Math.PI); mkRoof(38.5, 87.8, 26.6, 0, 0);
  mkRoof(26.2, 78, 21.8, 0, Math.PI / 2); mkRoof(50.8, 78, 21.8, 0, -Math.PI / 2);
  void roofMat;
  // 오래된 나무 (안뜰 북동쪽): 굵은 줄기 + 층층 잎
  {
    const tx = 47, tz = 72, tp = [], tl = [];
    tp.push([new THREE.CylinderGeometry(0.42, 0.65, 3.4, 7), M(tx, 1.7, tz), '#4a3622']);
    for (let i = 0; i < 5; i++) { const a = i * 1.26; tp.push([BOX, M(tx + Math.cos(a) * 0.6, 0.14, tz + Math.sin(a) * 0.6, -a, 0.9, 0.22, 0.24), '#3e2c1a']); }
    tp.push([BOX, M(tx - 0.5, 3.1, tz, 0, 1.4, 0.24, 0.24, 0, 0.6), '#4a3622'], [BOX, M(tx + 0.5, 3.3, tz + 0.2, 0.4, 1.3, 0.22, 0.22, 0, -0.5), '#4a3622']);
    const r = rand(12);
    for (let i = 0; i < 9; i++) tl.push([new THREE.IcosahedronGeometry(1.1 + r() * 0.5, 0), M(tx + (r() - 0.5) * 3, 3.8 + r() * 1.6, tz + (r() - 0.5) * 3), pick(r, ['#2c4a24', '#355a2a', '#244020', '#3e6430'])]);
    // 줄기와 잎을 한 묶음으로: 카메라와 나 사이에 오면 통째로 숨긴다
    const tree = new THREE.Group(); tree.position.set(tx, 0, tz);
    const trunk = new THREE.Mesh(mergeColored(tp), M_VC), leaves = new THREE.Mesh(mergeColored(tl), M_VC);
    trunk.position.set(-tx, 0, -tz); leaves.position.set(-tx, 0, -tz);
    tree.add(trunk, leaves); scene.add(tree); occluders.push(tree);
  }
  // 긴 의자 + 가로등
  const bench = [];
  for (const [x, z, ry] of [[36.2, 73.5, Math.PI / 2], [40.8, 73.5, -Math.PI / 2], [36.2, 82.5, Math.PI / 2], [40.8, 82.5, -Math.PI / 2]]) {
    bench.push([new THREE.BoxGeometry(1.6, 0.08, 0.45), M(x, 0.45, z, ry), '#6a4a2a'], [new THREE.BoxGeometry(1.6, 0.4, 0.06), M(x + Math.sin(ry) * -0.2, 0.68, z + Math.cos(ry) * -0.2, ry), '#5a3e22']);
    for (const s of [-0.65, 0.65]) bench.push([new THREE.BoxGeometry(0.08, 0.45, 0.4), M(x + Math.cos(ry) * s, 0.22, z - Math.sin(ry) * s, ry), '#2c2724']);
  }
  scene.add(new THREE.Mesh(mergeColored(bench), M_VC));
  for (const [x, z] of [[36.6, 76.0], [40.4, 76.0], [36.6, 80.0], [40.4, 80.0], [38.5, 68.6], [38.5, 87.6], [26.4, 78], [50.6, 78]]) lamppost(x, z);
  // 담쟁이
  const ivyM = new THREE.MeshLambertMaterial({ map: ivyTex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide });
  const ivy = [], r2 = rand(66);
  for (let i = 0; i < 14; i++) {
    const side = i % 4, u = 0.1 + r2() * 0.8, h = 2.2 + r2() * 2;
    let x, z, ry;
    if (side === 0) { x = C2.x0 + u * (C2.x1 - C2.x0); z = C2.z0 - 0.02 + 0.03; ry = 0; }
    else if (side === 1) { x = C2.x0 + u * (C2.x1 - C2.x0); z = C2.z1 - 0.03; ry = Math.PI; }
    else if (side === 2) { x = C2.x0 + 0.03; z = C2.z0 + u * (C2.z1 - C2.z0); ry = Math.PI / 2; }
    else { x = C2.x1 - 0.03; z = C2.z0 + u * (C2.z1 - C2.z0); ry = -Math.PI / 2; }
    if (Math.abs(x - 38.5) < 2.5 || Math.abs(z - 78) < 2 || (x > 49 && z > 71 && z < 77)) continue;
    ivy.push(M(x, 4.6 - h / 2, z, ry, 1.3, h / 2.0, 1));
  }
  instanced(new THREE.PlaneGeometry(1, 2), ivyM, ivy);
  // 성 탑 실루엣 (안뜰과 숲에서 올려다보이는 탑과 불 켜진 창)
  const towerRoofM = new THREE.MeshLambertMaterial({ color: 0x2a2a36 });
  for (const [x, z, h, w] of [[28.4, 65.6, 13, 2.4], [48.6, 65.6, 14, 2.4], [24.0, 89.4, 8, 2.2], [53.0, 89.4, 8, 2.2], [23.6, 66.4, 10, 2.4], [53.4, 66.4, 11, 2.4]]) {
    const towerP = [], roofP = [], winP = [];
    towerP.push([new THREE.BoxGeometry(w, h, w * 0.9), M(0, h / 2, 0)]);
    roofP.push([new THREE.ConeGeometry(w * 0.82, h * 0.42, 4), M(0, h + h * 0.21, 0, Math.PI / 4)]);
    for (let y = 6; y < h - 1; y += 2.6) winP.push([new THREE.PlaneGeometry(0.34, 0.7), M(0, y, (z < 70 ? 1 : -1) * (w * 0.45 + 0.01), z < 70 ? 0 : Math.PI), '#ffcf7a']);
    const tg = new THREE.Group(); tg.position.set(x, 0, z);
    tg.add(new THREE.Mesh(mergeGeos(towerP), M_STONE_D), new THREE.Mesh(mergeGeos(roofP), towerRoofM), new THREE.Mesh(mergeColored(winP), M_VC_GLOW));
    scene.add(tg); occluders.push(tg);
  }
  // 쇠 대문 (숲으로) + 경고 팻말
  {
    const g = [], iron = [];
    for (const sx of [36.4, 40.6]) { g.push([new THREE.BoxGeometry(0.8, 3.6, 0.8), M(sx, 1.8, 89.5)], [new THREE.BoxGeometry(1.0, 0.25, 1.0), M(sx, 3.7, 89.5)], [new THREE.ConeGeometry(0.42, 0.7, 4), M(sx, 4.15, 89.5, Math.PI / 4)]); }
    scene.add(new THREE.Mesh(mergeGeos(g), M_TRIM));
    for (const [hx, dir] of [[37.0, 1], [40.0, -1]]) {            // 문짝 두 개가 바깥(숲 쪽)으로 열려 있다
      const leaf = [];
      for (let i = 0; i <= 6; i++) leaf.push([new THREE.BoxGeometry(0.05, 2.6 + Math.sin(i / 6 * Math.PI) * 0.4, 0.05), M(i * 0.25, 1.3 + Math.sin(i / 6 * Math.PI) * 0.2, 0)]);
      leaf.push([new THREE.BoxGeometry(1.55, 0.07, 0.06), M(0.75, 0.4, 0)], [new THREE.BoxGeometry(1.55, 0.07, 0.06), M(0.75, 2.1, 0)]);
      for (let i = 0; i <= 6; i++) leaf.push([new THREE.ConeGeometry(0.06, 0.2, 4), M(i * 0.25, 2.75 + Math.sin(i / 6 * Math.PI) * 0.4, 0)]);
      const lm = new THREE.Mesh(mergeGeos(leaf), M_IRON);
      const pv = new THREE.Group(); pv.position.set(hx, 0, 89.6); pv.rotation.y = dir > 0 ? -1.15 : Math.PI + 1.15; pv.add(lm); scene.add(pv);
      iron.push(pv);
    }
    const arch2 = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.06, 4, 16, Math.PI), M_IRON); arch2.position.set(38.5, 2.9, 89.5); scene.add(arch2);
    const signTex = textTex([['⚠ 금지된 숲', 13, 13], ['해 진 뒤 출입 주의', 9, 31]], 96, 44, '#d8c8a0', '#4a1a14', '#3a2a1c');
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.6), new THREE.MeshLambertMaterial({ map: signTex }));
    sign.position.set(41.7, 1.35, 88.35); sign.rotation.y = 0; scene.add(sign);
    box(0.08, 1.2, 0.08, mat(0x3a2a1c), 41.7, 0.6, 88.3);
    const sign2 = sign.clone(); sign2.rotation.y = Math.PI; sign2.position.set(41.7, 1.35, 88.25); scene.add(sign2);
    lightSpot(36.4, 3.2, 89.0, 0xffb060, 4, 6, 0.15); lightSpot(40.6, 3.2, 89.0, 0xffb060, 4, 6, 0.15);
    flame(scene, 36.4, 4.6, 89.5, 0.8); flame(scene, 40.6, 4.6, 89.5, 0.8);
  }
  // 물약 교실 입구 (서쪽 회랑): 아치 + 팻말
  {
    const sTex = textTex([['⚗ 물약 교실', 12, 14]], 96, 28, '#2a3a2a', '#c8f0b0', '#141c14');
    const s = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.44), new THREE.MeshBasicMaterial({ map: sTex, fog: true }));
    s.position.set(24.98, 3.0, 78); s.rotation.y = Math.PI / 2; scene.add(s);
    lightSpot(25.6, 2.6, 78, 0x8fe08a, 3, 5, 0.2);
  }
  buildShop();
}
function lamppost(x, z) {
  const p = [[new THREE.CylinderGeometry(0.06, 0.09, 2.4, 6), M(x, 1.2, z)], [new THREE.BoxGeometry(0.34, 0.06, 0.34), M(x, 2.42, z)], [new THREE.ConeGeometry(0.28, 0.3, 4), M(x, 2.92, z, Math.PI / 4)]];
  const lp = new THREE.Group(); lp.position.set(x, 0, z);
  const post = new THREE.Mesh(mergeGeos(p), M_IRON); post.position.set(-x, 0, -z);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.38, 0.26), new THREE.MeshBasicMaterial({ color: 0xffd38a, fog: true }));
  glass.position.set(0, 2.64, 0);
  lp.add(post, glass); scene.add(lp); occluders.push(lp);
  lightSpot(x, 2.7, z, 0xffbe70, 5, 7, 0.1);
}
/* 부엉이 잡화점: 줄무늬 차양, 카운터, 병 선반, 부엉이 주인 */
function buildShop() {
  const sx = 50.9, sz = 74, p = [];
  p.push([new THREE.BoxGeometry(1.0, 1.0, 3.6), M(sx - 0.3, 0.5, sz), '#5a3a20'], [new THREE.BoxGeometry(1.15, 0.08, 3.75), M(sx - 0.3, 1.04, sz), '#7a5230']);
  for (const dz of [-1.75, 1.75]) p.push([new THREE.BoxGeometry(0.12, 2.6, 0.12), M(sx - 0.75, 1.3, sz + dz), '#4a3018']);
  for (let i = 0; i < 3; i++) p.push([new THREE.BoxGeometry(0.4, 0.06, 3.4), M(sx + 0.7, 1.4 + i * 0.55, sz), '#5a3a20']);
  const r = rand(44);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 9; j++) {
    const h = 0.18 + r() * 0.12;
    p.push([new THREE.CylinderGeometry(0.06, 0.07, h, 5), M(sx + 0.7, 1.43 + i * 0.55 + h / 2, sz - 1.5 + j * 0.37), pick(r, ['#c04a5a', '#4a8ac0', '#6ac07a', '#c0a04a', '#9a6ad0'])]);
  }
  for (let i = 0; i < 4; i++) p.push([new THREE.BoxGeometry(0.34, 0.26, 0.34), M(sx - 0.25, 1.21, sz - 1.3 + i * 0.8, r()), pick(r, ['#8a6a3a', '#6a4a2a'])]);
  scene.add(new THREE.Mesh(mergeColored(p), M_VC));
  const awnTex = canvasTex(16, 8, (g) => { for (let i = 0; i < 16; i += 2) { g.fillStyle = (i / 2) % 2 ? '#e8dcc0' : '#7a1f22'; g.fillRect(i, 0, 2, 8); } g.fillStyle = '#c9a03a'; g.fillRect(0, 7, 16, 1); });
  const awn = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 4.0), new THREE.MeshLambertMaterial({ map: awnTex, side: THREE.DoubleSide }));
  awn.position.set(sx - 0.5, 2.75, sz); awn.rotation.order = 'YXZ'; awn.rotation.y = -Math.PI / 2; awn.rotation.x = -Math.PI / 2 + 0.35; scene.add(awn);
  const signTex = textTex([['🦉 부엉이 잡화점', 11, 14]], 112, 28, '#3a2a1c', '#f0cd7a', '#1c140f');
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.48), new THREE.MeshBasicMaterial({ map: signTex, fog: true }));
  sign.position.set(sx - 1.0, 3.3, sz); sign.rotation.y = -Math.PI / 2; scene.add(sign);
  // 부엉이 주인 (카운터 위)
  const owl = new THREE.Group(), feather = mat(0x7a5a3a), belly = mat(0xc8ac80);
  box(0.42, 0.5, 0.36, feather, 0, 0.25, 0, owl); box(0.3, 0.32, 0.04, belly, 0, 0.22, 0.18, owl);
  box(0.46, 0.34, 0.4, feather, 0, 0.66, 0, owl);
  box(0.06, 0.12, 0.06, feather, -0.16, 0.88, 0, owl); box(0.06, 0.12, 0.06, feather, 0.16, 0.88, 0, owl);
  const eyeM = new THREE.MeshBasicMaterial({ color: 0xffd040 });
  const e1 = box(0.12, 0.12, 0.03, eyeM, -0.1, 0.7, 0.21, owl), e2 = box(0.12, 0.12, 0.03, eyeM, 0.1, 0.7, 0.21, owl);
  box(0.05, 0.05, 0.03, 0x1c140f, -0.1, 0.7, 0.23, owl); box(0.05, 0.05, 0.03, 0x1c140f, 0.1, 0.7, 0.23, owl);
  box(0.06, 0.08, 0.05, mat(0xd9a441), 0, 0.6, 0.22, owl);
  owl.position.set(sx - 0.3, 1.08, sz - 0.2); owl.rotation.y = -Math.PI / 2; scene.add(owl);
  animated.push((t) => { const blink = (t % 4.3) < 0.13; e1.scale.y = e2.scale.y = blink ? 0.15 : 1; owl.rotation.y = -Math.PI / 2 + Math.sin(t * 0.5) * 0.25; });
  lightSpot(sx - 0.6, 2.4, sz, 0xffc070, 6, 7, 0.08);
  lamppost(49.6, 71.9);
  addStation('shop', sx - 0.3, sz, '부엉이 잡화점', 1.4, 2.0, 3.8, 2.6);
}

// ── 물약 교실 ──
function buildPotionClass() {
  const A = areas.find(a => a.name === '물약 교실');
  decorateCorridor(A, 'z', { bay: 4, start: 70, rise: 2.4, pick: () => 'panel' });
  const p = [], r = rand(81);
  // 서쪽 벽 선반 + 단지
  for (let i = 0; i < 4; i++) p.push([new THREE.BoxGeometry(0.5, 0.07, 13.4), M(10.45, 0.7 + i * 0.75, 78), '#4a3220']);
  for (const z of [71.2, 78, 84.8]) p.push([new THREE.BoxGeometry(0.5, 3.1, 0.1), M(10.45, 1.55, z), '#3e2a1a']);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 22; j++) {
    if (r() < 0.2) continue;
    const h = 0.16 + r() * 0.22, w = 0.08 + r() * 0.06;
    p.push([new THREE.CylinderGeometry(w, w * 1.1, h, 5), M(10.45, 0.74 + i * 0.75 + h / 2, 71.6 + j * 0.6), pick(r, ['#5a8a4a', '#7a3a5a', '#3a5a8a', '#8a7a3a', '#5a3a7a', '#2a6a6a', '#8a4a2a'])]);
  }
  // 긴 작업대 + 막자사발 + 펼친 책
  p.push([new THREE.BoxGeometry(4.2, 0.12, 1.9), M(16, 0.95, 75), '#6a4a2a']);
  for (const [dx, dz] of [[-1.9, -0.8], [1.9, -0.8], [-1.9, 0.8], [1.9, 0.8]]) p.push([new THREE.BoxGeometry(0.14, 0.9, 0.14), M(16 + dx, 0.45, 75 + dz), '#4a3018']);
  p.push([new THREE.CylinderGeometry(0.22, 0.15, 0.18, 7), M(14.8, 1.1, 74.6), '#8a8478'], [new THREE.BoxGeometry(0.04, 0.3, 0.04), M(14.9, 1.25, 74.6, 0, 1, 1, 1, 0, 0.5), '#5a4a3a']);
  p.push([new THREE.BoxGeometry(0.7, 0.04, 0.5), M(16.4, 1.03, 75.2, 0.2), '#e8dcc0'], [new THREE.BoxGeometry(0.04, 0.05, 0.5), M(16.4, 1.04, 75.2, 0.2), '#6a1a1a']);
  for (let i = 0; i < 6; i++) { const h = 0.2 + r() * 0.15; p.push([new THREE.CylinderGeometry(0.06, 0.08, h, 5), M(15.4 + i * 0.4, 1.01 + h / 2, 75.6), pick(r, ['#c04a5a', '#4ac08a', '#9a6ad0', '#c0a04a'])]); }
  // 천장에 매단 약초 다발
  for (let i = 0; i < 12; i++) {
    const x = 12 + r() * 9, z = 71 + r() * 14, y = 3.8 + r() * 0.5;
    p.push([new THREE.BoxGeometry(0.02, 0.8, 0.02), M(x, y + 0.6, z), '#3a2a1c']);
    for (let j = 0; j < 5; j++) p.push([BOX, M(x + (r() - 0.5) * 0.15, y - j * 0.08, z + (r() - 0.5) * 0.15, r() * 3, 0.08, 0.3, 0.05), pick(r, ['#5a7a3a', '#7a6a3a', '#4a6a4a', '#8a5a7a'])]);
  }
  scene.add(new THREE.Mesh(mergeColored(p), M_VC));
  // 가마솥들: 작은 것 3개 + 큰 것 하나 (초록 김이 오른다)
  const pots = [[20.5, 72.5, 0.55], [20.5, 83.5, 0.55], [20.5, 78.5, 0.5], [16, 81, 1.0]];
  const potGeo = new THREE.LatheGeometry([new THREE.Vector2(0.001, 0), new THREE.Vector2(0.6, 0.05), new THREE.Vector2(0.9, 0.35), new THREE.Vector2(0.95, 0.7), new THREE.Vector2(0.82, 1.0), new THREE.Vector2(0.9, 1.06), new THREE.Vector2(0.78, 1.02)], 10);
  const potMat = new THREE.MeshLambertMaterial({ color: 0x1e1c1e }), brewMat = new THREE.MeshBasicMaterial({ color: 0x5aff7a, fog: true });
  const steam = [];
  for (const [x, z, s] of pots) {
    const pot = new THREE.Mesh(potGeo, potMat); pot.scale.setScalar(s); pot.position.set(x, 0.22 * s, z); scene.add(pot);
    const liquid = new THREE.Mesh(new THREE.CircleGeometry(0.8 * s, 10).rotateX(-Math.PI / 2), brewMat); liquid.position.set(x, (0.22 + 0.92) * s, z); scene.add(liquid);
    for (let i = 0; i < 3; i++) { const a = i * 2.1; box(0.18 * s, 0.25 * s, 0.18 * s, M_IRON, x + Math.cos(a) * 0.62 * s, 0.12 * s, z + Math.sin(a) * 0.62 * s); }
    const fl = flame(scene, x, 0.06, z, s * 1.4);
    if (s > 0.8) bigPot = { liquid, fire: fl };
    lightSpot(x, 1.4 * s + 0.4, z, 0x6aff8a, s > 0.8 ? 7 : 3.5, s > 0.8 ? 8 : 5, 0.25);
    steam.push({ x, z, s, y0: 1.2 * s });
  }
  // 김 (초록 거품 입자)
  const sn = 90, spos = new Float32Array(sn * 3), sv = [];
  for (let i = 0; i < sn; i++) sv.push({ p: steam[i % steam.length], t: Math.random(), a: Math.random() * 6.28 });
  const steamPts = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(spos, 3)), new THREE.PointsMaterial({ color: 0x9aff9a, size: 3, sizeAttenuation: false, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(steamPts);
  animated.push((t, dt) => {
    const a = steamPts.geometry.attributes.position;
    for (let i = 0; i < sn; i++) { const v = sv[i]; v.t += dt * (0.35 + (i % 5) * 0.06); if (v.t > 1) { v.t = 0; v.a = Math.random() * 6.28; } a.setXYZ(i, v.p.x + Math.cos(v.a + v.t * 3) * 0.3 * v.p.s, v.p.y0 + v.t * 1.6, v.p.z + Math.sin(v.a + v.t * 3) * 0.3 * v.p.s); }
    a.needsUpdate = true;
    brewMat.color.setHSL(0.36 + Math.sin(t * 1.3) * 0.02, 1, 0.55 + Math.sin(t * 4) * 0.05);
  });
  // 창문 대신 둥근 초록 등불
  for (const z of [72, 78, 84]) sconce(21.95, z, -Math.PI / 2, 2.6);
  addStation('cauldron', 16, 81, '큰 가마솥', 2.2, 1.6, 2.2, 2.5);
  buildBrewProps();             // 재료 탁자·국자·불 (직접 끓이기)
}

// ── 금지된 숲 ──
const trees = [];                        // {x, z, parts:[{im, idx, m}], hidden}
const treeGrid = new Map();              // "gx,gz" → [tree]
function buildForest() {
  // 숲 바깥 땅 (나무 사이로 검은 빈 곳이 보이지 않게)
  const ground = floorTex.forest.clone(); ground.needsUpdate = true; ground.wrapS = ground.wrapT = THREE.RepeatWrapping; ground.repeat.set(45, 30);
  const gm = new THREE.Mesh(new THREE.PlaneGeometry(90, 60).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: ground, color: 0xb0b0b0 }));
  gm.position.set(39, -0.02, 116); scene.add(gm);
  // 흙길
  {
    const pos = [], uv = [];
    for (const k of pathTiles) {
      const [x, z] = k.split(',').map(Number);
      for (const [px, pz] of [[x, z], [x, z + 1], [x + 1, z], [x + 1, z], [x, z + 1], [x + 1, z + 1]]) { pos.push(px, 0.012, pz); uv.push(px / 2, pz / 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    scene.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: dirtTex })));
  }
  // 채집 장소 (흩어져 있어서 숲을 돌아다녀야 한다)
  const want = {
    FOREST_MUSHROOM: [[33, 101], [46, 106], [27, 113.5], [52.5, 116.5], [40.5, 128.5], [17.5, 118]],
    FOREST_MOONFLOWER: [[28.6, 119.4], [20.5, 118.6], [25.5, 127.2], [50.5, 110.5]],
    FOREST_FIREFLY: [[36.5, 112.5], [57.5, 118.5], [43.5, 96.5], [31, 128]],
    FOREST_ROOT: [[62, 125], [13, 110.5], [48.5, 132]],
  };
  const taken = [];
  const okTile = (x, z) => { const k = key(x, z); return forestTiles.has(k) && !blocked.has(k) && !pathTiles.has(k) && !taken.some(t => Math.hypot(t[0] - x, t[1] - z) < 2.5); };
  for (const [type, list] of Object.entries(want)) {
    list.forEach(([wx, wz], i) => {
      let best = null;
      for (let rr = 0; rr < 8 && !best; rr++) for (let dx = -rr; dx <= rr && !best; dx++) for (let dz = -rr; dz <= rr; dz++) {
        const x = Math.floor(wx) + dx, z = Math.floor(wz) + dz;
        if (okTile(x, z)) { best = [x, z]; break; }
      }
      if (!best) return;
      taken.push(best); blocked.add(key(best[0], best[1]));
      addSpot(type, i, best[0] + 0.5, best[1] + 0.5, 0, { py: type === 'FOREST_FIREFLY' ? 1.0 : 0.6 });
    });
  }
  // 나무: 둘레는 빽빽하게(바깥 3겹), 안쪽은 듬성듬성
  const r = rand(2024), cand = [];
  const nearSpot = (x, z) => taken.some(t => Math.hypot(t[0] + 0.5 - x, t[1] + 0.5 - z) < 2.3);
  for (const k of forestTiles) {
    const [x, z] = k.split(',').map(Number);
    if (blocked.has(k) || z < 97 || pathDist(x + 0.5, z + 0.5) < 1.9 || nearSpot(x + 0.5, z + 0.5) || Math.hypot(x + 0.5 - POND.x, z + 0.5 - POND.z) < POND.r + 1.4) continue;
    if (r() < 0.11) { cand.push([x + 0.3 + r() * 0.4, z + 0.3 + r() * 0.4, 1]); blocked.add(k); }
  }
  const ring = new Map();
  for (const k of forestTiles) {
    const [x, z] = k.split(',').map(Number);
    for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) {
      const nk = key(x + dx, z + dz);
      if (walk.has(nk) || z + dz < 92) continue;
      const d = Math.max(Math.abs(dx), Math.abs(dz));
      if (!ring.has(nk) || ring.get(nk) > d) ring.set(nk, d);
    }
  }
  for (const [k, d] of ring) {
    if (r() > (d === 1 ? 0.9 : d === 2 ? 0.55 : 0.35)) continue;
    const [x, z] = k.split(',').map(Number);
    cand.push([x + 0.2 + r() * 0.6, z + 0.2 + r() * 0.6, 1.1 + r() * 0.35]);
  }
  // 두 종류: 뾰족한 전나무(층층 원뿔) / 둥근 활엽수
  const pineTrunk = new THREE.CylinderGeometry(0.14, 0.24, 2.0, 6).translate(0, 1.0, 0);
  const cone = [new THREE.ConeGeometry(1.35, 1.8, 7).translate(0, 2.0, 0), new THREE.ConeGeometry(1.05, 1.6, 7).translate(0, 2.95, 0), new THREE.ConeGeometry(0.7, 1.4, 7).translate(0, 3.8, 0)];
  const oakTrunk = new THREE.CylinderGeometry(0.2, 0.32, 2.4, 6).translate(0, 1.2, 0);
  const blob = new THREE.IcosahedronGeometry(1.25, 0);
  const lists = { pt: [], c0: [], c1: [], c2: [], ot: [], ob: [] }, cols = { c0: [], c1: [], c2: [], ob: [] };
  const greens = ['#1d3a22', '#22432a', '#183020', '#2a4a2c', '#1a3424'];
  const plan = [];
  for (const [x, z, s] of cand) {
    const ry = r() * 6.28, sc = s * (0.85 + r() * 0.4), pine = r() < 0.62;
    const t = { x, z, parts: [], hidden: false };
    if (pine) {
      plan.push([t, 'pt', M(x, 0, z, ry, sc, sc * (1 + r() * 0.3), sc)]);
      const hy = 1 + r() * 0.3;
      for (const c of ['c0', 'c1', 'c2']) plan.push([t, c, M(x, 0, z, ry, sc, sc * hy, sc), pick(r, greens)]);
    } else {
      plan.push([t, 'ot', M(x, 0, z, ry, sc)]);
      for (let i = 0; i < 3; i++) plan.push([t, 'ob', M(x + (r() - 0.5) * 1.1 * sc, (2.7 + r() * 0.9) * sc, z + (r() - 0.5) * 1.1 * sc, r() * 3, sc * (0.8 + r() * 0.4)), pick(r, greens)]);
    }
    trees.push(t);
    const gk = Math.floor(x / 4) + ',' + Math.floor(z / 4);
    if (!treeGrid.has(gk)) treeGrid.set(gk, []);
    treeGrid.get(gk).push(t);
  }
  for (const [t, kind, m, col] of plan) { t.parts.push({ kind, idx: lists[kind].length, m }); lists[kind].push(m); if (col) cols[kind].push(col); }
  const barkM = new THREE.MeshLambertMaterial({ color: 0x3a2a1c, flatShading: true });
  const leafM = new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true });
  const ims = {
    pt: instanced(pineTrunk, barkM, lists.pt), c0: instanced(cone[0], leafM, lists.c0), c1: instanced(cone[1], leafM, lists.c1), c2: instanced(cone[2], leafM, lists.c2),
    ot: instanced(oakTrunk, barkM, lists.ot), ob: instanced(blob, leafM, lists.ob),
  };
  const c = new THREE.Color();
  for (const k of ['c0', 'c1', 'c2', 'ob']) { cols[k].forEach((hex, i) => { c.set(hex); if (k === 'c2') c.offsetHSL(0, 0, 0.03); ims[k].setColorAt(i, c); }); if (ims[k].instanceColor) ims[k].instanceColor.needsUpdate = true; }
  for (const t of trees) for (const p of t.parts) p.im = ims[p.kind];
  // 덤불·고사리·바위·작은 버섯 (장식)
  const fern = [], rock = [], shroom = [];
  for (const k of forestTiles) {
    const [x, z] = k.split(',').map(Number);
    if (pathTiles.has(k) || blocked.has(k)) continue;
    const u = r();
    if (u < 0.16) fern.push([new THREE.ConeGeometry(0.35 + r() * 0.2, 0.5 + r() * 0.3, 5), M(x + r(), 0.25, z + r(), r() * 3, 1, 1, 1, (r() - 0.5) * 0.3), pick(r, ['#2a4a26', '#33582c', '#22401f'])]);
    else if (u < 0.2) rock.push([new THREE.DodecahedronGeometry(0.22 + r() * 0.3, 0), M(x + r(), 0.08, z + r(), r() * 3, 1, 0.6, 1), pick(r, ['#5a5a58', '#4a4a4c', '#62605a'])]);
    else if (u < 0.235) { const sx = x + r(), sz = z + r(); shroom.push([new THREE.CylinderGeometry(0.03, 0.04, 0.12, 4), M(sx, 0.06, sz), '#d8d0bc'], [new THREE.ConeGeometry(0.1, 0.08, 6), M(sx, 0.15, sz), pick(r, ['#a83a2a', '#c86a3a', '#8a5a3a'])]); }
  }
  for (const [k] of ring) { if (r() < 0.3) { const [x, z] = k.split(',').map(Number); fern.push([new THREE.ConeGeometry(0.5, 0.7, 5), M(x + r(), 0.35, z + r(), r() * 3), pick(r, ['#1e381c', '#244222'])]); } }
  scene.add(new THREE.Mesh(mergeColored(fern), M_VC));
  scene.add(new THREE.Mesh(mergeColored(rock), M_VC));
  scene.add(new THREE.Mesh(mergeColored(shroom), M_VC));
  // 쓰러진 통나무
  const logs = [];
  for (const [x, z, ry] of [[44.5, 113.5, 0.4], [21, 106.5, -0.7], [58.5, 128, 1.2]]) { if (blocked.has(key(Math.floor(x), Math.floor(z)))) continue; logs.push([new THREE.CylinderGeometry(0.32, 0.36, 3.2, 7), M(x, 0.3, z, ry, 1, 1, 1, 0, Math.PI / 2), '#4a3420']); block(Math.floor(x), Math.floor(z)); }
  if (logs.length) scene.add(new THREE.Mesh(mergeColored(logs), M_VC));
  // 연못 (달이 비친다) + 둘레 돌 + 갈대
  {
    const pondTex = canvasTex(32, 32, (g) => { g.fillStyle = '#0c1a24'; g.fillRect(0, 0, 32, 32); const rr = rand(8); for (let i = 0; i < 40; i++) { g.fillStyle = pick(rr, ['#16303e', '#1e3a4a', '#0a141c']); g.fillRect(Math.floor(rr() * 32), Math.floor(rr() * 32), 3, 1); } }, true);
    const pond = new THREE.Mesh(new THREE.CircleGeometry(POND.r, 18).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: pondTex, emissive: 0x081420 }));
    pond.position.set(POND.x, 0.03, POND.z); scene.add(pond);
    const refl = new THREE.Mesh(new THREE.CircleGeometry(0.7, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xdfe6ff, transparent: true, opacity: 0.55, fog: true }));
    refl.position.set(POND.x - 0.8, 0.04, POND.z - 0.6); scene.add(refl);
    animated.push((t) => { pondTex.offset.x = t * 0.02; refl.scale.x = 1 + Math.sin(t * 1.5) * 0.08; });
    const rim = [];
    for (let i = 0; i < 22; i++) { const a = i / 22 * 6.28 + r() * 0.2; rim.push([new THREE.DodecahedronGeometry(0.25 + r() * 0.15, 0), M(POND.x + Math.cos(a) * (POND.r + 0.1), 0.08, POND.z + Math.sin(a) * (POND.r + 0.1), r() * 3, 1, 0.6, 1), pick(r, ['#5a5a58', '#4e4e4a'])]); }
    for (let i = 0; i < 14; i++) { const a = r() * 6.28, d = POND.r - 0.4 + r() * 0.5; rim.push([BOX, M(POND.x + Math.cos(a) * d, 0.45, POND.z + Math.sin(a) * d, 0, 0.04, 0.9 + r() * 0.4, 0.04, (r() - 0.5) * 0.3), '#4a6a2e']); }
    scene.add(new THREE.Mesh(mergeColored(rim), M_VC));
  }
  // 달빛 기둥 (빈터에 내려오는 푸른 빛)
  const shaftM = new THREE.MeshBasicMaterial({ map: shaftTex, color: 0x8fa8ff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true });
  const sm = [], pm = [];
  for (const [x, z] of [[50.5, 110.5], [26, 120.5], [36.5, 112.5], [45, 125]]) {
    for (const ry of [0, Math.PI / 2]) sm.push(M(x, 6, z, ry, 1, 1, 1, 0, 0.12));
    pm.push(M(x + 0.7, 0.03, z));
  }
  const shafts = instanced(new THREE.PlaneGeometry(2.2, 12), shaftM, sm);
  instanced(new THREE.PlaneGeometry(3.4, 3.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: poolTex, color: 0x6a80c8, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false }), pm);
  animated.push((t) => { shaftM.opacity = 0.16 + Math.sin(t * 0.6) * 0.05; });
  void shafts;
  // 떠다니는 반딧불이 (숲 전체)
  const fn = 240, fpos = new Float32Array(fn * 3), fseed = [];
  const fl = [...forestTiles];
  for (let i = 0; i < fn; i++) { const [x, z] = fl[Math.floor(r() * fl.length)].split(',').map(Number); fseed.push([x + r(), z + r(), r() * 10, 0.4 + r() * 1.6]); }
  const ffly = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(fpos, 3)), new THREE.PointsMaterial({ color: 0xd8f070, size: 2, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(ffly);
  animated.push((t) => {
    if (forestF < 0.02 && outF < 0.5) return;
    const a = ffly.geometry.attributes.position;
    for (let i = 0; i < fn; i++) { const [x, z, s, h] = fseed[i]; a.setXYZ(i, x + Math.sin(t * 0.4 + s) * 0.9, h + Math.sin(t * 0.9 + s * 2) * 0.3, z + Math.cos(t * 0.33 + s) * 0.9); }
    a.needsUpdate = true; ffly.material.opacity = 0.6 + Math.sin(t * 3) * 0.3;
  });
  // 어둠 속에서 반짝이는 눈 (가까이 가면 사라진다)
  const eyeM = new THREE.MeshBasicMaterial({ color: 0xffe066, fog: false, transparent: true });
  const eyes = [];
  for (const [k, d] of ring) {
    if (d !== 2 || r() > 0.04 || eyes.length >= 7) continue;
    const [x, z] = k.split(',').map(Number);
    const g = new THREE.Group();
    box(0.07, 0.05, 0.02, eyeM, -0.09, 0, 0, g); box(0.07, 0.05, 0.02, eyeM, 0.09, 0, 0, g);
    g.position.set(x + 0.5, 0.75 + r() * 0.5, z + 0.5); scene.add(g);
    eyes.push({ g, ph: r() * 10 });
  }
  animated.push((t) => {
    for (const e of eyes) {
      e.g.lookAt(me.x, e.g.position.y, me.z);
      const near = Math.hypot(e.g.position.x - me.x, e.g.position.z - me.z) < 6;
      const blink = Math.sin(t * 0.7 + e.ph) > 0.92 || ((t + e.ph) % 5) < 0.12;
      e.g.visible = !near && !blink && forestF > 0.3;
    }
  });
}
/* 카메라와 나 사이에 있는 나무는 잠깐 숨긴다 (숲에서 앞이 가리지 않게) */
let treeTick = 0;
const hiddenTrees = new Set();
function updateTreeOcclusion(dt) {
  if (forestF < 0.01 && !hiddenTrees.size) return;
  if ((treeTick += dt) < 0.08) return;
  treeTick = 0;
  const px = me.x, pz = me.z, cx = camera.position.x - px, cz = camera.position.z - pz, D = Math.hypot(cx, cz) || 1, ux = cx / D, uz = cz / D;
  const want = new Set();
  const g0x = Math.floor((px - 12) / 4), g1x = Math.floor((px + 12) / 4), g0z = Math.floor((pz - 12) / 4), g1z = Math.floor((pz + 12) / 4);
  for (let gx = g0x; gx <= g1x; gx++) for (let gz = g0z; gz <= g1z; gz++) {
    for (const t of treeGrid.get(gx + ',' + gz) || []) {
      const dx = t.x - px, dz = t.z - pz, along = dx * ux + dz * uz, side = Math.abs(dx * uz - dz * ux);
      const camD = Math.hypot(t.x - camera.position.x, t.z - camera.position.z);
      if ((along > 0.3 && along < D + 1.5 && side < 1.5 + along * 0.15) || camD < 1.8) want.add(t);
    }
  }
  const dirty = new Set();
  for (const t of hiddenTrees) if (!want.has(t)) { for (const p of t.parts) { p.im.setMatrixAt(p.idx, p.m); dirty.add(p.im); } hiddenTrees.delete(t); }
  for (const t of want) if (!hiddenTrees.has(t)) { for (const p of t.parts) { p.im.setMatrixAt(p.idx, ZERO); dirty.add(p.im); } hiddenTrees.add(t); }
  for (const im of dirty) im.instanceMatrix.needsUpdate = true;
}

/* 안/밖에 따라 안개·하늘·달빛을 바꾼다 */
const FOG_IN = new THREE.Color(FOG), FOG_OUT = new THREE.Color(0x10182a), FOG_FOREST = new THREE.Color(0x0c1817);
const BG_IN = new THREE.Color(0x0a0706);
function updateOutdoor(t, dt) {
  const a = areaAt(me.x, me.z);
  if (a) { updateOutdoor.to = a.outdoor ? 1 : 0; updateOutdoor.tf = a.forest ? 1 : 0; }
  const k = 1 - Math.exp(-dt * 2.2);
  outF += ((updateOutdoor.to || 0) - outF) * k;
  forestF += ((updateOutdoor.tf || 0) - forestF) * k;
  const fc = FOG_IN.clone().lerp(FOG_OUT, outF).lerp(FOG_FOREST, forestF);
  scene.fog.color.copy(fc);
  scene.fog.near = THREE.MathUtils.lerp(THREE.MathUtils.lerp(9, 16, outF), 4, forestF);
  scene.fog.far = THREE.MathUtils.lerp(THREE.MathUtils.lerp(34, 56, outF), 27, forestF);
  scene.background.copy(BG_IN).lerp(fc, Math.max(outF * 0.0, forestF));
  moonLight.intensity = outF * (0.75 - forestF * 0.3);
  moonLight.position.set(me.x - 30, 60, me.z - 40); moonLight.target.position.set(me.x, 0, me.z);
  hemiOut.intensity = outF * (0.55 + forestF * 0.25);
  sky.position.copy(camera.position);
  sky.visible = outF > 0.02 || camera.position.y - me.y > WALL_H + 1;
}

// ── 채집·가마솥·상점 다루기 ──
let gathering = false;
const pops = [];
function spotLeft(s) { return Math.max(0, Math.ceil((s.until - Date.now()) / 1000)); }
function syncCooldowns() {
  if (!window.Alchemy || !window.Alchemy.cooldown) return;
  const now = Date.now();
  for (const s of spots) { const c = window.Alchemy.cooldown(s.id); if (typeof c === 'number') s.until = c > 0 ? now + c * 1000 : 0; }
}
function nearestInteract() {
  let best = null, bd = 99;
  for (const s of spots) { const d = Math.hypot(s.pos.x - me.x, s.pos.z - me.z); if (d < s.range && d < bd) { bd = d; best = { spot: s }; } }
  for (const st of stations) { const d = Math.hypot(st.pos.x - me.x, st.pos.z - me.z); if (d < st.range && d < bd) { bd = d; best = { station: st }; } }
  return best;
}
function interactNear() {
  if (me.y > 0.5) return false;
  const n = nearestInteract();
  if (!n) return false;
  if (n.spot) gatherSpot(n.spot); else useStation(n.station);
  return true;
}
function useStation(st) {
  if (brew || game) return;
  keys.clear(); me.target = null; clearTrip();
  me.facing = Math.atan2(st.pos.x - me.x, st.pos.z - me.z);
  if (st.kind === 'bottle') { me.bendT = 0.0001; st.pickup(); return; }
  if (!window.Alchemy) { toast(st.kind === 'shop' ? '부엉이가 아직 가게 문을 여는 중이에요 🦉' : '가마솥이 아직 데워지는 중이에요'); return; }
  if (st.kind === 'shop') window.Alchemy.openShop(); else window.Alchemy.openBrew();
}
async function gatherSpot(s, direct) {
  if (gathering || porting || game || brew) return;
  const left = spotLeft(s);
  if (left > 0) { toast(`${s.label}: 아직 자라는 중이에요 · ${left}초`); return; }
  if (!direct && startGatherGame(s)) return;          // 먼저 손놀림 (성공하면 direct 로 다시 불린다)
  gathering = true; keys.clear(); me.target = null; clearTrip();
  me.facing = Math.atan2(s.pos.x - me.x, s.pos.z - me.z);
  me.bendT = 0.0001;
  try {
    let res;
    if (window.Alchemy && window.Alchemy.gather) res = await window.Alchemy.gather(s.id);
    else { res = { item: { emoji: '🌿', label: s.label }, qty: 1, cooldownSec: 45 }; toast(`${s.label} 을(를) 모았어요 (연습)`); }
    s.until = Date.now() + ((window.Alchemy?.cooldown?.(s.id)) || res?.cooldownSec || 45) * 1000;
    popItem(s, `${res?.item?.emoji || '✨'} +${res?.qty || 1}${res?.rare ? ' ✨' : ''}`);
    shimmerAt(s.pos, SPOT_COLOR[s.type]);
  } catch (e) {
    const c = window.Alchemy?.cooldown?.(s.id);
    if (c) s.until = Date.now() + c * 1000;
  } finally { setTimeout(() => { gathering = false; }, 450); }
}
function popItem(s, text) {
  const el = document.createElement('div'); el.className = 'cw-gain'; el.textContent = text;
  container.appendChild(el);
  pops.push({ el, pos: s.pos.clone(), t: 0 });
}
function shimmerAt(at, color) {
  const n = 26, pos = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) { pos[i * 3] = at.x; pos[i * 3 + 1] = 0.5; pos[i * 3 + 2] = at.z; vel.push([(Math.random() - 0.5) * 1.6, 1 + Math.random() * 2.2, (Math.random() - 0.5) * 1.6]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: new THREE.Color(color), size: 2.4, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(p);
  let life = 1.1;
  const fn = (t, dt) => {
    life -= dt; if (life <= 0) { scene.remove(p); g.dispose(); animated.splice(animated.indexOf(fn), 1); return; }
    const a = g.attributes.position;
    for (let i = 0; i < n; i++) { vel[i][1] -= dt * 2.5; a.setXYZ(i, a.getX(i) + vel[i][0] * dt, a.getY(i) + vel[i][1] * dt, a.getZ(i) + vel[i][2] * dt); }
    a.needsUpdate = true; p.material.opacity = life / 1.1;
  };
  animated.push(fn);
}
/* 채집 장소·가마솥·상점을 누르면: 가까우면 바로, 멀면 걸어가서 */
function approachPoint(pos, range) {
  let best = null, bd = 1e9;
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2;
    for (const rr of [range * 0.55, range * 0.75, range * 0.9]) {
      const x = pos.x + Math.cos(a) * rr, z = pos.z + Math.sin(a) * rr;
      if (!canStand(x, z)) continue;
      const d = Math.hypot(x - me.x, z - me.z);
      if (d < bd) { bd = d; best = { x, z }; }
    }
  }
  return best;
}
function walkThen(pos, range, then) {
  if (me.script || porting) return;
  const d = Math.hypot(pos.x - me.x, pos.z - me.z);
  if (d < range && me.y < 0.5) { then(); return; }
  const ap = approachPoint(pos, range);
  if (!ap) { toast('조금 더 가까이 가 볼까요?'); return; }
  clearTrip();
  const faceIn = Math.atan2(pos.x - ap.x, pos.z - ap.z);
  const path = (inTower(me.x, me.z) || me.y > 0.5) ? null : findPath(me.x, me.z, ap.x, ap.z);
  if (path && path.cells <= 40) { me.path = path.points; me.target = me.path.shift(); me.enterAfter = { then, faceIn }; return; }
  me.target = null;
  portalTo(ap.x, ap.z, 0, faceIn, orbit.theta, null);
  setTimeout(then, 640);
}
function onSpotClick(s) { walkThen(s.pos, s.range, () => gatherSpot(s)); }
function onStationClick(st) { walkThen(st.pos, st.range, () => useStation(st)); }
function pickInteract(clientX, clientY) {
  const objs = spots.map(s => s.hit).concat(stations.map(s => s.hit));
  const hit = ray.intersectObjects(objs, false)[0];
  if (!hit) return null;
  const s = hit.object.userData.spotRef, st = hit.object.userData.stationRef;
  return s ? { kind: 'spot', spot: s, dist: hit.distance } : st ? { kind: 'station', station: st, dist: hit.distance } : null;
}
function interactPrompt() {
  const n = nearestInteract();
  if (!n || me.y > 0.5 || brew || game) return null;
  if (n.station) {
    const st = n.station, target = st.pos.clone(); target.y += 1.1;
    if (st.kind === 'bottle') return { target, html: `<kbd>E</kbd><span>집기 · ${esc(st.label)}</span><i class="or">또는 클릭</i>` };
    return { target, html: st.kind === 'shop' ? `<kbd>E</kbd><span>상점 열기 · 🦉 부엉이 잡화점</span><i class="or">또는 클릭</i>` : `<kbd>E</kbd><span>⚗️ 물약 끓이기</span><i class="or">또는 클릭</i>` };
  }
  const s = n.spot, target = s.pos.clone(); target.y += 0.75;
  const left = spotLeft(s);
  if (!left && s.type === 'FOREST_MOONFLOWER' && !moonState(s).lit) return { target, html: `<kbd>🌙</kbd><span>달빛을 기다리는 중 ${moonState(s).wait}초 · ${esc(s.label)}</span>` };
  return { target, html: left > 0 ? `<kbd>⏳</kbd><span>자라는 중 ${left}초 · ${esc(s.label)}</span>` : `<kbd>E</kbd><span>채집하기 · ${esc(s.label)}</span><i class="or">또는 클릭</i>` };
}
function updateSpots(t, dt) {
  const now = Date.now();
  for (const s of spots) {
    const ready = now >= s.until;
    const want = ready ? 1 : 0.32;
    s.grow += (want - s.grow) * Math.min(1, dt * (ready ? 1.5 : 6));
    if (s.type !== 'COURTYARD_FOUNTAIN') s.vis.scale.set(0.55 + s.grow * 0.45, s.grow, 0.55 + s.grow * 0.45);
    if (s.glow) s.glow.visible = s.grow > 0.6;
    if (s.flies) {
      const a = s.flies.geometry.attributes.position, sd = s.flies.userData.seed, n = a.count, on = ready ? 1 : 0.15;
      for (let i = 0; i < n; i++) a.setXYZ(i, Math.sin(t * 0.9 + i * 1.7 + sd) * 0.55, 0.5 + Math.sin(t * 1.3 + i * 2.3) * 0.35 + (i % 4) * 0.12, Math.cos(t * 0.7 + i * 1.1 + sd) * 0.55);
      a.needsUpdate = true; s.flies.material.opacity = on * (0.6 + Math.sin(t * 4 + sd) * 0.35);
    }
  }
  // 허리 숙여 줍기
  if (me.bendT && me.w) {
    me.bendT += dt;
    const u = Math.min(1, me.bendT / 0.6);
    me.w.group.rotation.order = 'YXZ';
    me.w.group.rotation.x = Math.sin(u * Math.PI) * 0.45;
    if (u >= 1) { me.bendT = 0; me.w.group.rotation.x = 0; }
  }
  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i]; p.t += dt;
    const v = p.pos.clone(); v.y += 0.8 + p.t * 0.9;
    project(v, p.el, 99);
    p.el.style.opacity = String(Math.max(0, 1 - Math.max(0, p.t - 0.9) / 0.6));
    if (p.t > 1.5) { p.el.remove(); pops.splice(i, 1); }
  }
}
function drawAlchemyMarks(g, X, Z, s, opts) {
  const now = Date.now();
  for (const sp of spots) {
    g.fillStyle = now >= sp.until ? SPOT_COLOR[sp.type] : 'rgba(120,110,90,.6)';
    const r = opts.mini ? 2 : Math.max(2, s * 0.45);
    g.beginPath(); g.arc(X(sp.pos.x), Z(sp.pos.z), r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#1c140f'; g.lineWidth = 1; g.stroke();
  }
  for (const st of stations) {
    if (st.kind === 'bottle') continue;
    const x = X(st.pos.x), z = Z(st.pos.z);
    if (opts.mini) { g.fillStyle = st.kind === 'shop' ? '#d9a441' : '#5aff7a'; g.fillRect(x - 3, z - 3, 6, 6); g.strokeStyle = '#1c140f'; g.strokeRect(x - 3, z - 3, 6, 6); }
    else { g.font = `${Math.max(12, s * 1.6)}px sans-serif`; g.textAlign = 'center'; g.fillText(st.kind === 'shop' ? '🦉' : '⚗️', x, z + s * 0.5); }
  }
}
function buildOutdoors() {
  // 현관 홀 정문을 열어 둔다 (안뜰로 나가는 길)
  buildSky();
  buildCourtyard();
  buildPotionClass();
  buildForest();
  if (window.Alchemy) {
    try { window.Alchemy.onChange(syncCooldowns); } catch (e) { }
    try { window.Alchemy.onBeginBrew && window.Alchemy.onBeginBrew(enterBrew); } catch (e) { }
    Promise.resolve(window.Alchemy.ready).then(syncCooldowns).catch(() => {});
  }
}

// ═════════════════ 직접 해 보는 채집 · 가마솥 (손으로 하는 물약 만들기) ═════════════════
// 가마솥: 조합서를 고르면 카메라가 솥 앞으로 다가가고, 재료 넣기·불 세기·국자 젓기를 직접 한다.
// 채집: 장소마다 짧은 손놀림(꾹 누르기·톡톡·잡기·줄다리기)을 성공해야 서버에 채집을 요청한다.
const CAUL = new V3(16, 1.14, 81);                       // 큰 가마솥 물약 표면 가운데
const BREW_STAND = { x: 13.75, z: 81.4 };                // 끓이는 동안 내가 서 있는 자리
const BREW_CAM = new V3(16.9, 3.9, 85.8), BREW_LOOK = new V3(17.75, 0.85, 80.9);
let bigPot = null;                                       // buildPotionClass 가 채움 {liquid, fire}
let brew = null;                                         // 끓이는 중일 때만
const brewCam = { k: 0, look: new V3() };
const potBottles = [];                                   // 탁자 위에서 반짝이는 완성 물약
let brewFx = null;
let eHeld = false;
const HEAT_SCALE = [0, 0.75, 1.15, 1.7];

function buildBrewProps() {
  const p = [];
  // 가마솥 옆 재료 탁자
  p.push([new THREE.BoxGeometry(0.95, 0.1, 3.4), M(18.55, 0.9, 81.1), '#5a3c22']);
  for (const [dx, dz] of [[-0.38, -1.55], [0.38, -1.55], [-0.38, 1.55], [0.38, 1.55]]) p.push([new THREE.BoxGeometry(0.1, 0.85, 0.1), M(18.55 + dx, 0.43, 81.1 + dz), '#3e2814']);
  p.push([new THREE.BoxGeometry(0.97, 0.05, 0.06), M(18.55, 0.97, 79.42), '#7a5a32'], [new THREE.BoxGeometry(0.97, 0.05, 0.06), M(18.55, 0.97, 82.78), '#7a5a32']);
  scene.add(new THREE.Mesh(mergeColored(p), M_VC));
  // 국자
  const ladle = new THREE.Group();
  const wood = new THREE.MeshLambertMaterial({ color: 0x8a5a30 });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.7, 5), wood);
  handle.rotation.z = -0.45; handle.position.set(Math.sin(0.45) * 0.8, Math.cos(0.45) * 0.8, 0);
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 4), wood); bowl.position.y = -0.02;
  ladle.add(handle, bowl); ladle.position.set(CAUL.x + 0.45, CAUL.y, CAUL.z); scene.add(ladle);
  // 불 (세기에 따라 커지는 불꽃 다섯 개)
  const fire = new THREE.Group(); fire.position.set(CAUL.x, 0.04, CAUL.z); scene.add(fire);
  const fireMat = new THREE.MeshBasicMaterial({ color: 0xff8a3a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const flames = [];
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2, f = new THREE.Group();
    const o = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.5, 5), fireMat); o.position.y = 0.25;
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.26, 4), M_FLAME_CORE); c.position.y = 0.13;
    f.add(o, c); f.position.set(Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42); fire.add(f); flames.push(f);
  }
  fire.visible = false;
  // 끓는 물약 (원래 솥 위에 살짝 겹쳐 그린다)
  const liqMat = new THREE.MeshBasicMaterial({ color: 0x7fc4e8, fog: true });
  const liquid = new THREE.Mesh(new THREE.CircleGeometry(0.8, 14).rotateX(-Math.PI / 2), liqMat);
  liquid.position.set(CAUL.x, CAUL.y + 0.01, CAUL.z); liquid.visible = false; scene.add(liquid);
  const pts = (n, color, size, blend = true) => {
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const m = new THREE.Points(g, new THREE.PointsMaterial({ color, size, sizeAttenuation: false, transparent: true, depthWrite: false, blending: blend ? THREE.AdditiveBlending : THREE.NormalBlending }));
    m.visible = false; m.frustumCulled = false; scene.add(m); return m;
  };
  const bubbles = pts(36, 0xffffff, 3.2), swirl = pts(40, 0xdff6ff, 2.4), smoke = pts(46, 0x6a6460, 6, false);
  smoke.material.opacity = 0.7;
  brewFx = { ladle, fire, flames, liquid, liqMat, bubbles, swirl, smoke, bub: [], sw: [], sm: [], color: new THREE.Color(0x7fc4e8), ladleA: 0, stirV: 0, foam: 0 };
  for (let i = 0; i < 36; i++) brewFx.bub.push({ t: Math.random(), a: Math.random() * 6.28, r: Math.random() * 0.65 });
  for (let i = 0; i < 40; i++) brewFx.sw.push({ a: Math.random() * 6.28, r: 0.15 + Math.random() * 0.6 });
  for (let i = 0; i < 46; i++) brewFx.sm.push({ t: Math.random(), a: Math.random() * 6.28 });
}

// ── 재료 단지 (탁자 위) + 화면 위 이름표 ──
function jarSlot(i) { return new V3(18.3 + (i % 2) * 0.5, 1.12, 79.75 + Math.floor(i / 2) * 0.56 + (i % 2) * 0.14); }
function rebuildJars() {
  if (!brew) return;
  for (const j of brew.jars) { scene.remove(j.mesh); j.el.remove(); }
  brew.jars = [];
  const tray = window.Alchemy.trayList();
  tray.slice(0, 10).forEach((t, i) => {
    const g = new THREE.Group(), at = jarSlot(i);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.36, 8), new THREE.MeshLambertMaterial({ color: 0xcfe6e0, transparent: true, opacity: 0.35, depthWrite: false }));
    const fill = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.26, 8), new THREE.MeshLambertMaterial({ color: new THREE.Color(t.info.color), emissive: new THREE.Color(t.info.color).multiplyScalar(0.35) }));
    fill.position.y = -0.04; fill.scale.y = t.qty > 0 ? Math.min(1, 0.35 + t.qty * 0.13) : 0.05;
    const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.08, 6), new THREE.MeshLambertMaterial({ color: 0x9a6a3a })); cork.position.y = 0.22;
    g.add(glass, fill, cork); g.position.copy(at); scene.add(g);
    glass.userData.jarKey = fill.userData.jarKey = cork.userData.jarKey = t.key;
    const el = document.createElement('button');
    el.type = 'button'; el.className = 'cw-jar' + (t.qty > 0 ? '' : ' empty') + (brew.sel === i ? ' kb' : '');
    el.innerHTML = `<kbd>${(i + 1) % 10}</kbd>${t.info.emoji}<b>${t.qty}</b>`;
    el.title = `${t.info.label} · 클릭하거나 솥으로 끌어다 놓기`;
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); jarGrab(t.key, e); });
    container.appendChild(el);
    brew.jars.push({ key: t.key, mesh: g, el, pos: at, qty: t.qty });
  });
}
function jarGrab(key, e) {
  if (!brew || brew.pouring) return;
  const info = (window.Alchemy.state.items.find(i => i.key === key) || {});
  const ghost = document.createElement('div'); ghost.className = 'cw-jarghost'; ghost.textContent = info.emoji || '?';
  container.appendChild(ghost);
  brew.grab = { key, x: e.clientX, y: e.clientY, moved: false, ghost };
  moveGhost(e.clientX, e.clientY);
}
function moveGhost(cx, cy) {
  const r = container.getBoundingClientRect();
  brew.grab.ghost.style.left = (cx - r.left) + 'px'; brew.grab.ghost.style.top = (cy - r.top) + 'px';
}
function caulScreen() {
  const r = container.getBoundingClientRect();
  _v.copy(CAUL).project(camera);
  const cx = r.left + (_v.x + 1) / 2 * r.width, cy = r.top + (1 - _v.y) / 2 * r.height;
  _v.copy(CAUL).setX(CAUL.x + 0.8).project(camera);
  const ex = r.left + (_v.x + 1) / 2 * r.width;
  return { x: cx, y: cy, rad: Math.max(40, Math.abs(ex - cx)) };
}

// ── 들어가기 / 나오기 ──
function enterBrew(key) {
  if (brew || porting || me.script) return;
  const sess = window.Alchemy.beginBrew(key);
  if (!sess) return;
  if (!brewFx) buildBrewProps();
  keys.clear(); camKeys.clear(); me.target = null; clearTrip(); clearTarget();
  me.x = BREW_STAND.x; me.z = BREW_STAND.z; me.facing = Math.atan2(CAUL.x - me.x, CAUL.z - me.z);
  brew = { s: sess, jars: [], sel: -1, grab: null, stir: null, acc: 0, keyDir: 0, pouring: false, chunks: [] };
  brewFx.color.set('#7fc4e8'); brewFx.foam = 0;
  brewFx.liquid.visible = true; brewFx.fire.visible = true; brewFx.bubbles.visible = brewFx.swirl.visible = true;
  if (bigPot) { bigPot.liquid.visible = false; bigPot.fire.visible = false; }
  container.parentElement.classList.add('brewing');
  sess.on(onBrewEvent);
  rebuildJars();
  toast('조합서를 보며 차례대로! 재료는 단지를 누르거나 솥으로 끌어다 놓아요');
}
function exitBrew(msg) {
  if (!brew) return;
  for (const j of brew.jars) { scene.remove(j.mesh); j.el.remove(); }
  for (const c of brew.chunks) scene.remove(c.m);
  if (brew.grab) brew.grab.ghost.remove();
  brew = null;
  window.Alchemy.endBrew();
  container.parentElement.classList.remove('brewing');
  brewFx.fire.visible = false; brewFx.liquid.visible = false; brewFx.bubbles.visible = brewFx.swirl.visible = brewFx.smoke.visible = false;
  brewFx.ladle.position.set(CAUL.x + 0.45, CAUL.y, CAUL.z); brewFx.ladle.rotation.set(0, 0, 0);
  if (bigPot) { bigPot.liquid.visible = true; bigPot.fire.visible = true; }
  if (msg) toast(msg);
}
function onBrewEvent(type, d) {
  if (!brew) return;
  if (type === 'add') {
    const j = brew.jars.find(x => x.key === d.item);
    const from = j ? j.pos.clone().setY(j.pos.y + 0.3) : CAUL.clone().setY(2);
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), new THREE.MeshBasicMaterial({ color: new THREE.Color(d.color || '#ffffff') }));
    m.position.copy(from); scene.add(m);
    brew.chunks.push({ m, from, t: 0, color: d.color });
    const jj = brew.jars.find(x => x.key === d.item);
    if (jj) { jj.qty = window.Alchemy.brewSession?.avail[d.item] ?? jj.qty - 1; jj.el.querySelector('b').textContent = jj.qty; jj.el.classList.toggle('empty', jj.qty <= 0); jj.mesh.children[1].scale.y = jj.qty > 0 ? Math.min(1, 0.35 + jj.qty * 0.13) : 0.05; }
  } else if (type === 'mistake') {
    toast(`앗, ${d.why} (품질 -${d.amount})`, true);
    container.classList.remove('shake'); void container.offsetWidth; container.classList.add('shake');
  } else if (type === 'step') {
    burstAt(CAUL.clone().setY(CAUL.y + 0.1), '#f0cd7a', 14, 1.2);
  } else if (type === 'complete') {
    burstAt(CAUL.clone().setY(CAUL.y + 0.1), '#fff2b0', 40, 2.2);
    toast('✨ 다 끓었어요! [E] 또는 "병에 담기"로 병에 담아요');
  } else if (type === 'ruin') {
    toast(`🫠 ${d.why} [E] 로 솥을 비워요`, true);
    brewFx.foam = 1;
    container.classList.remove('shake'); void container.offsetWidth; container.classList.add('shake');
  } else if (type === 'ui') {
    if (d.act === 'quit') leaveBrew();
    else if (d.act === 'pour') pourBrew();
  }
}
function leaveBrew() {
  if (!brew || brew.pouring) return;
  const s = brew.s;
  if (s.done || s.ruined) { pourBrew(); return; }
  exitBrew('불을 끄고 그만뒀어요. 재료는 그대로 가방에 있어요');
}
async function pourBrew() {
  if (!brew || brew.pouring) return;
  const s = brew.s;
  if (!(s.done || s.ruined)) return;
  brew.pouring = true;
  s.setHeat?.(0);
  let res;
  try { res = await s.finish(); } catch (e) { brew.pouring = false; exitBrew(); return; }
  if (!res || !brew) return;
  // 병 자리: 탁자 끝 두 칸, 다 차 있으면 가장 오래된 병을 자동으로 챙긴다
  const slots = [new V3(18.35, 1.12, 82.35), new V3(18.75, 1.12, 82.35)];
  let at = slots.find(p => !potBottles.some(b => b.pos.distanceTo(p) < 0.1));
  if (!at) { potBottles[0].pickup(true); at = slots.find(p => !potBottles.some(b => b.pos.distanceTo(p) < 0.1)) || slots[0]; }
  const bottle = makeBottle(at, res, s.recipe);
  // 국자로 떠서 마법처럼 흘려 담기
  const t0 = performance.now(), dur = 1500;
  const stream = streamFx(s.ruined ? '#4f4b2e' : s.recipe.color);
  const step = () => {
    const u = Math.min(1, (performance.now() - t0) / dur);
    stream.update(u, CAUL.clone().setY(CAUL.y + 0.2), at.clone().setY(at.y + 0.35));
    bottle.fill.scale.y = Math.max(0.02, u);
    brewFx.liquid.position.y = CAUL.y + 0.01 - u * 0.2;
    if (u < 1) { requestAnimationFrame(step); return; }
    stream.dispose();
    brewFx.liquid.position.y = CAUL.y + 0.01;
    bottle.ready();
    const g = res.grade;
    toast(g === '실패' ? `${res.potion.emoji} ${res.potion.label}… 탁자 위 병을 집어 가요` : `${res.potion.emoji} ${res.potion.label} ×${res.qty} (${g}, ${res.quality}점)! 탁자 위 병을 집어 가요`, g === '실패');
    exitBrew();
  };
  requestAnimationFrame(step);
}
function makeBottle(at, res, recipe) {
  const g = new THREE.Group(); g.position.copy(at); scene.add(g);
  const color = new THREE.Color(res.grade === '실패' ? '#5a5a3c' : recipe.color);
  const glass = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshLambertMaterial({ color: 0xdff2f0, transparent: true, opacity: 0.35, depthWrite: false }));
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.16, 6), glass.material); neck.position.y = 0.2;
  const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.06, 6), new THREE.MeshLambertMaterial({ color: 0x9a6a3a })); cork.position.y = 0.3; cork.visible = false;
  const fill = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.26, 8), new THREE.MeshBasicMaterial({ color }));
  fill.geometry.translate(0, 0.13, 0); fill.position.y = -0.13; fill.scale.y = 0.02;
  g.add(fill, glass, neck, cork);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 6), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  g.add(halo);
  const label = `${res.potion.emoji} ${res.potion.label}`;
  const st = { kind: 'bottle', label, pos: new V3(at.x, 1.4, at.z), hit: null, range: 2.6, res, mesh: g, fill };
  st.ready = () => {
    cork.visible = true;
    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.6, 0.45), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.set(at.x, at.y + 0.1, at.z); scene.add(hit); hit.userData.stationRef = st; st.hit = hit;
    stations.push(st); potBottles.push(st);
    const fn = (t) => { halo.material.opacity = 0.18 + Math.sin(t * 3.2) * 0.08; g.position.y = at.y + Math.sin(t * 2) * 0.015; };
    st.anim = fn; animated.push(fn);
  };
  st.pickup = (quiet) => {
    scene.remove(g); if (st.hit) scene.remove(st.hit);
    const i = stations.indexOf(st); if (i >= 0) stations.splice(i, 1);
    const k = potBottles.indexOf(st); if (k >= 0) potBottles.splice(k, 1);
    const a = animated.indexOf(st.anim); if (a >= 0) animated.splice(a, 1);
    if (kbTarget && kbTarget.ref === st) clearTarget();
    if (!quiet) {
      popItem({ pos: st.pos.clone().setY(0.6) }, `${res.potion.emoji} +${res.qty}`);
      burstAt(at, '#' + color.getHexString(), 22, 1.4);
      toast(`🎒 ${res.potion.label} ×${res.qty} 을(를) 가방에 넣었어요`);
    }
  };
  return st;
}
function streamFx(color) {
  const n = 36, geo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: new THREE.Color(color), size: 4, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.frustumCulled = false; scene.add(pts);
  const mid = new V3();
  return {
    update(u, a, b) {
      mid.copy(a).lerp(b, 0.5); mid.y += 1.1;
      const arr = geo.attributes.position;
      for (let i = 0; i < n; i++) {
        let k = (i / n + u * 2.2) % 1;
        if (k > u * 1.6 + 0.05) k = 0;               // 처음엔 솥에서 조금씩 올라온다
        const q = 1 - k;
        arr.setXYZ(i, q * q * a.x + 2 * q * k * mid.x + k * k * b.x, q * q * a.y + 2 * q * k * mid.y + k * k * b.y, q * q * a.z + 2 * q * k * mid.z + k * k * b.z);
      }
      arr.needsUpdate = true; pts.material.opacity = u > 0.9 ? (1 - u) * 10 : 1;
    },
    dispose() { scene.remove(pts); geo.dispose(); },
  };
}
function burstAt(at, color, n = 20, power = 1.6) {
  const pos = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) { pos[i * 3] = at.x; pos[i * 3 + 1] = at.y; pos[i * 3 + 2] = at.z; vel.push([(Math.random() - 0.5) * power, 0.6 + Math.random() * power, (Math.random() - 0.5) * power]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: new THREE.Color(color), size: 3, sizeAttenuation: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  p.frustumCulled = false; scene.add(p);
  let life = 0.9;
  const fn = (t, dt) => {
    life -= dt; if (life <= 0) { scene.remove(p); g.dispose(); animated.splice(animated.indexOf(fn), 1); return; }
    const a = g.attributes.position;
    for (let i = 0; i < n; i++) { vel[i][1] -= dt * 3.5; a.setXYZ(i, a.getX(i) + vel[i][0] * dt, a.getY(i) + vel[i][1] * dt, a.getZ(i) + vel[i][2] * dt); }
    a.needsUpdate = true; p.material.opacity = life / 0.9;
  };
  animated.push(fn);
}

// ── 입력 ──
function brewKeyDown(e, k) {
  const s = brew.s;
  if (k === 'escape') { leaveBrew(); return true; }
  if (k === 'e' || k === 'enter' || k === ' ') {
    if (k === 'enter' && e.target.closest && e.target.closest('button, a')) return false;
    if (s.done || s.ruined) pourBrew();
    else if (brew.sel >= 0 && brew.jars[brew.sel]) s.add(brew.jars[brew.sel].key);
    return true;
  }
  if (k === 'tab') {
    const n = brew.jars.length;
    if (n) { brew.sel = ((brew.sel < 0 ? (e.shiftKey ? 0 : -1) : brew.sel) + (e.shiftKey ? n - 1 : 1)) % n; brew.jars.forEach((j, i) => j.el.classList.toggle('kb', i === brew.sel)); }
    return true;
  }
  if (/^[0-9]$/.test(k)) { const i = (+k + 9) % 10, j = brew.jars[i]; if (j) s.add(j.key); return true; }
  if (k === 'arrowup' || k === 'arrowdown') { s.setHeat(s.heat + (k === 'arrowup' ? 1 : -1)); return true; }
  if (k === 'arrowleft' || k === 'q') { brew.keyDir = -1; return true; }
  if (k === 'arrowright' || k === 'r') { brew.keyDir = 1; return true; }
  if (k === 'h' || k === '?') return false;
  return true;                                     // 걷기·지도 등은 끓이는 동안 잠깐 멈춤
}
function brewPointerDown(e) {
  if (!brew) return false;
  if (brew.pouring) return true;
  // 단지를 직접 눌렀나?
  const rect = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(brew.jars.map(j => j.mesh), true)[0];
  if (hit && hit.object.userData.jarKey) { jarGrab(hit.object.userData.jarKey, e); return true; }
  const c = caulScreen();
  brew.stir = { last: Math.atan2(e.clientY - c.y, e.clientX - c.x) };
  return true;
}
function brewPointerMove(e) {
  if (!brew) return false;
  if (brew.grab) {
    if (Math.hypot(e.clientX - brew.grab.x, e.clientY - brew.grab.y) > 6) brew.grab.moved = true;
    moveGhost(e.clientX, e.clientY);
    const c = caulScreen();
    brew.grab.ghost.classList.toggle('over', Math.hypot(e.clientX - c.x, e.clientY - c.y) < c.rad * 1.3);
    return true;
  }
  if (brew.pouring || brew.s.done || brew.s.ruined) return true;
  const c = caulScreen(), d = Math.hypot(e.clientX - c.x, e.clientY - c.y);
  const held = brew.stir || (e.target === canvas && d < c.rad * 1.6 && d > c.rad * 0.12);   // 버튼 없이 솥 위에서 원을 그려도 된다
  if (!held) return true;
  const a = Math.atan2(e.clientY - c.y, e.clientX - c.x);
  if (!brew.stir) brew.stir = { last: a, hover: true };
  if (d < 8) return true;
  let da = a - brew.stir.last; brew.stir.last = a;
  if (da > Math.PI) da -= Math.PI * 2; else if (da < -Math.PI) da += Math.PI * 2;
  stirBy(da);
  if (brew.stir.hover && !(d < c.rad * 1.6)) brew.stir = null;
  return true;
}
function brewPointerUp(e) {
  if (!brew) return false;
  if (brew.grab) {
    const g = brew.grab; brew.grab = null; g.ghost.remove();
    const c = caulScreen();
    if (!g.moved || Math.hypot(e.clientX - c.x, e.clientY - c.y) < c.rad * 1.3) brew.s.add(g.key);
    return true;
  }
  if (brew.stir && !brew.stir.hover) brew.stir = null;
  return true;
}
function stirBy(da) {
  const fx = brewFx;
  fx.ladleA += da; fx.stirV += da;
  brew.acc += da;
  // 방향을 바꾸면 반대쪽으로 쌓인 회전은 버린다
  if (Math.sign(da) !== Math.sign(brew.acc) && Math.abs(brew.acc) > 0.4) brew.acc = da;
  while (brew.acc >= Math.PI * 2) { brew.acc -= Math.PI * 2; brew.s.stir('CW'); }
  while (brew.acc <= -Math.PI * 2) { brew.acc += Math.PI * 2; brew.s.stir('CCW'); }
}

// ── 매 프레임 ──
function updateBrew(dt, t) {
  brewCam.k += ((brew ? 1 : 0) - brewCam.k) * Math.min(1, dt * 3.2);
  if (!brewFx) return;
  for (let i = potBottles.length - 1; i >= 0; i--) { /* 병은 animated 에서 반짝인다 */ }
  if (!brew) { if (brewCam.k < 0.002) brewCam.k = 0; return; }
  const s = brew.s, fx = brewFx;
  s.tick(dt);
  if (brew.keyDir && !s.done && !s.ruined && !brew.pouring) stirBy(brew.keyDir * Math.PI * 2 * dt / 0.9);
  // 내 마법사는 솥 앞에 가만히
  me.target = null; me.x = BREW_STAND.x; me.z = BREW_STAND.z; me.facing = Math.atan2(CAUL.x - me.x, CAUL.z - me.z);
  // 물약 색·거품
  fx.color.lerp(new THREE.Color(s.color), Math.min(1, dt * 2.5));
  const smoky = s.mood === 'smoke' || s.ruined;
  fx.liqMat.color.copy(fx.color).offsetHSL(0, 0, Math.sin(t * 5) * 0.03 + (smoky ? -0.12 : 0));
  fx.foam += ((s.overT > 2.5 || s.ruined ? 1 : 0) - fx.foam) * Math.min(1, dt * 2);
  fx.liquid.scale.setScalar(1 + fx.foam * 0.18);
  if (!brew.pouring) fx.liquid.position.y = CAUL.y + 0.01 + fx.foam * 0.06 + Math.sin(t * 7) * 0.004 * s.heat;
  // 불
  const hs = HEAT_SCALE[s.heat];
  fx.fire.visible = hs > 0;
  fx.flames.forEach((f, i) => { const k = hs * (0.85 + Math.abs(Math.sin(t * 9 + i * 1.9)) * 0.3); f.scale.set(1 + hs * 0.2, k, 1 + hs * 0.2); });
  // 거품 (불이 셀수록 빠르고 많이)
  const ba = fx.bubbles.geometry.attributes.position, sp = [0, 0.35, 0.8, 1.5][s.heat];
  for (let i = 0; i < fx.bub.length; i++) {
    const b = fx.bub[i];
    b.t += dt * sp * (0.6 + (i % 4) * 0.2);
    if (b.t > 1) { b.t = 0; b.a = Math.random() * 6.28; b.r = Math.random() * 0.65; }
    const on = i < [0, 10, 22, 36][s.heat];
    ba.setXYZ(i, CAUL.x + Math.cos(b.a) * b.r, on ? CAUL.y + 0.03 + b.t * (0.18 + s.heat * 0.1) : -50, CAUL.z + Math.sin(b.a) * b.r);
  }
  ba.needsUpdate = true; fx.bubbles.material.color.copy(fx.color).lerp(new THREE.Color(0xffffff), 0.6);
  // 국자 + 소용돌이
  const lr = 0.42;
  fx.ladle.position.set(CAUL.x + Math.cos(fx.ladleA) * lr, CAUL.y, CAUL.z + Math.sin(fx.ladleA) * lr);
  fx.ladle.rotation.y = -fx.ladleA;
  fx.stirV *= Math.exp(-dt * 3);
  const sa = fx.swirl.geometry.attributes.position, spin = THREE.MathUtils.clamp(fx.stirV * 6, -12, 12);
  for (let i = 0; i < fx.sw.length; i++) { const w = fx.sw[i]; w.a += spin * dt * (1.2 - w.r); sa.setXYZ(i, CAUL.x + Math.cos(w.a) * w.r, CAUL.y + 0.03, CAUL.z + Math.sin(w.a) * w.r); }
  sa.needsUpdate = true; fx.swirl.material.opacity = Math.min(0.9, Math.abs(fx.stirV) * 1.5);
  // 끓어 넘칠 때 연기
  fx.smoke.visible = smoky || fx.foam > 0.05;
  if (fx.smoke.visible) {
    const ma = fx.smoke.geometry.attributes.position;
    for (let i = 0; i < fx.sm.length; i++) { const m = fx.sm[i]; m.t += dt * 0.45; if (m.t > 1) { m.t = 0; m.a = Math.random() * 6.28; } ma.setXYZ(i, CAUL.x + Math.cos(m.a + m.t * 2) * (0.3 + m.t * 0.6), CAUL.y + m.t * 2.6, CAUL.z + Math.sin(m.a + m.t * 2) * (0.3 + m.t * 0.6)); }
    ma.needsUpdate = true;
  }
  // 날아가는 재료 조각
  for (let i = brew.chunks.length - 1; i >= 0; i--) {
    const c = brew.chunks[i]; c.t += dt / 0.45;
    const u = Math.min(1, c.t);
    c.m.position.lerpVectors(c.from, CAUL, u); c.m.position.y += Math.sin(u * Math.PI) * 0.8; c.m.rotation.x += dt * 8; c.m.rotation.z += dt * 6;
    if (u >= 1) { scene.remove(c.m); brew.chunks.splice(i, 1); burstAt(CAUL.clone().setY(CAUL.y + 0.05), c.color || '#ffffff', 18, 1.3); burstAt(CAUL.clone().setY(CAUL.y + 0.05), '#dff6ff', 10, 1.0); }
  }
  brew.jars.forEach((j, i) => { const v = j.pos.clone(); v.y += i % 2 ? 0.62 : 0.4; project(v, j.el, 99); });
}
function brewBlendCamera() {
  if (brewCam.k <= 0.001) return;
  const e = brewCam.k * brewCam.k * (3 - 2 * brewCam.k);
  camera.position.lerp(BREW_CAM, e);
  brewCam.look.copy(_look).lerp(BREW_LOOK, e);
  camera.lookAt(brewCam.look);
  camera.updateMatrixWorld();        // 이번 프레임 화면 위 이름표(단지)가 새 시점을 쓰게
}

// ═════════ 채집 손놀림 ═════════
let game = null;
const guEl = document.createElement('div'); guEl.className = 'cw-gatherui'; guEl.hidden = true; container.appendChild(guEl);
const moonShafts = new Map();                // spot → 달빛 기둥
function moonState(s) {
  const per = 32, on = 17, ph = (Date.now() / 1000 + (parseInt(s.id.split('#')[1], 10) || 0) * 9.7) % per;
  return ph < on ? { lit: true, left: Math.ceil(on - ph) } : { lit: false, wait: Math.ceil(per - ph) };
}
const GAME_TIP = {
  COURTYARD_HERB: '꾹 눌러 뽑기 · <kbd>E</kbd> 길게 또는 마우스 누르고 있기',
  COURTYARD_FOUNTAIN: '플라스크를 담갔어요 · 가득 찰 때까지 기다려요',
  FOREST_MUSHROOM: '버섯 갓을 하나씩 톡톡 · 클릭 또는 <kbd>E</kbd>',
  FOREST_MOONFLOWER: '달빛이 비치는 동안 살며시 · <kbd>E</kbd> 길게',
  FOREST_FIREFLY: '그물로 반딧불이 3마리 잡기 · 클릭 또는 <kbd>E</kbd>',
  FOREST_ROOT: '맨드레이크 줄다리기 · 보라 칸에서 <kbd>E</kbd> / 클릭 ×3',
};
function startGatherGame(s) {
  if (game) return true;
  if (s.type === 'FOREST_MOONFLOWER') {
    const m = moonState(s);
    if (!m.lit) { toast(`🌙 달빛이 비칠 때만 꽃이 열려요 · ${m.wait}초 뒤`); return true; }
  }
  keys.clear(); me.target = null; clearTrip(); clearTarget();
  me.facing = Math.atan2(s.pos.x - me.x, s.pos.z - me.z);
  const color = SPOT_COLOR[s.type];
  game = { s, type: s.type, t: 0, p: 0, hits: 0, hold: eHeld, mouse: false, targets: [], color, zone: 0, mark: 0, dir: 1, speed: 0.8 };
  guEl.hidden = false; guEl.style.setProperty('--c', color);
  let w = '';
  if (s.type === 'COURTYARD_HERB' || s.type === 'FOREST_MOONFLOWER') w = '<div class="gu-ring"></div>';
  else if (s.type === 'COURTYARD_FOUNTAIN') { w = '<div class="gu-bar"><b></b></div>'; me.bendT = 0.0001; }
  else if (s.type === 'FOREST_ROOT') { w = '<div class="gu-tug"><i class="z"></i><i class="m"></i></div><div class="gu-pips"><i></i><i></i><i></i></div>'; newZone(); }
  else w = '<div class="gu-pips"><i></i><i></i><i></i></div>';
  guEl.innerHTML = `<div class="gu-tip">${GAME_TIP[s.type] || ''} · <kbd>Esc</kbd> 그만</div>${w}`;
  if (s.type === 'FOREST_MUSHROOM' || s.type === 'FOREST_FIREFLY') {
    for (let i = 0; i < 3; i++) {
      const b = document.createElement('button'); b.type = 'button';
      b.className = 'cw-gtarget' + (s.type === 'FOREST_FIREFLY' ? ' net' : '');
      b.textContent = s.type === 'FOREST_FIREFLY' ? '✨' : '🍄';
      b.style.setProperty('--c', color);
      b.setAttribute('aria-label', s.type === 'FOREST_FIREFLY' ? '반딧불이 잡기' : '버섯 갓 따기');
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); tapTarget(i); });
      container.appendChild(b);
      game.targets.push({ el: b, done: false, seed: Math.random() * 6.28, ang: i / 3 * Math.PI * 2 + 0.4 });
    }
    markKbTarget();
  }
  return true;
}
function newZone() { game.zone = 0.15 + Math.random() * 0.6; game.zw = 0.22 - game.hits * 0.03; const z = guEl.querySelector('.gu-tug .z'); if (z) { z.style.left = game.zone * 100 + '%'; z.style.width = game.zw * 100 + '%'; } }
function setPips(n) { guEl.querySelectorAll('.gu-pips i').forEach((p, i) => p.classList.toggle('on', i < n)); }
function markKbTarget() { const i = game.targets.findIndex(x => !x.done); game.targets.forEach((x, j) => x.el.classList.toggle('kb', j === i)); }
function tapTarget(i) {
  if (!game) return;
  const tg = game.targets[i];
  if (!tg || tg.done) return;
  tg.done = true; tg.el.classList.add('pop');
  setTimeout(() => tg.el.remove(), 320);
  game.hits++; setPips(game.hits);
  const s = game.s;
  burstAt(s.pos.clone().setY(game.type === 'FOREST_FIREFLY' ? 1.2 : 0.5), game.color, 12, 1.1);
  if (game.type === 'FOREST_MUSHROOM') { s.bounce = 1; me.bendT = 0.0001; }
  markKbTarget();
  if (game.hits >= 3) winGame();
}
function tugPress() {
  const g = game;
  if (g.mark >= g.zone && g.mark <= g.zone + g.zw) {
    g.hits++; setPips(g.hits); g.s.tug = 1;
    burstAt(g.s.pos.clone().setY(0.4), '#b07ae0', 10, 1);
    if (g.hits >= 3) { winGame(); return; }
    g.speed += 0.2; newZone();
  } else {
    // 꺄악! 뿌리가 비명을 지르며 땅속으로 쏙
    g.hits = 0; setPips(0); g.speed = 0.8; newZone(); g.s.wriggle = 1;
    const b = document.createElement('div'); b.className = 'cw-scream'; b.textContent = '꺄아아아악!!';
    container.appendChild(b); project(g.s.pos.clone().setY(2.3), b, 99); setTimeout(() => b.remove(), 750);
    container.classList.remove('shake'); void container.offsetWidth; container.classList.add('shake');
  }
}
function endGame() {
  if (!game) return;
  for (const tg of game.targets) tg.el.remove();
  if (game.s.vis) { game.s.vis.rotation.set(0, 0, 0); game.s.vis.position.y = 0; }
  game = null; guEl.hidden = true; guEl.innerHTML = '';
}
function winGame() {
  const s = game.s;
  endGame();
  gatherSpot(s, true);
}
function cancelGame(msg) { endGame(); if (msg) toast(msg); }
function gameKeyDown(e, k) {
  const g = game;
  if (k === 'escape') { cancelGame('채집을 그만뒀어요'); return true; }
  if (k === 'e' || k === 'enter' || k === ' ') {
    if (k === 'enter' && e.target.closest && e.target.closest('button, a')) return false;
    if (g.type === 'FOREST_ROOT') { if (!e.repeat) tugPress(); }
    else if (g.type === 'FOREST_MUSHROOM' || g.type === 'FOREST_FIREFLY') { if (!e.repeat) tapTarget(g.targets.findIndex(x => !x.done)); }
    else g.hold = true;
    return true;
  }
  if (k === 'h' || k === '?') return false;
  return ['w', 'a', 's', 'd', 'tab', 'm'].includes(k) || k.startsWith('arrow') ? true : false;
}
function gamePointerDown(e) {
  if (!game) return false;
  if (game.type === 'FOREST_ROOT') tugPress();
  else game.mouse = true;
  return true;
}
function updateGame(dt, t) {
  // 달빛꽃: 달빛 기둥이 비칠 때만 피어 있다
  for (const s of spots) {
    if (s.type === 'FOREST_MOONFLOWER') {
      let sh = moonShafts.get(s);
      if (!sh) {
        sh = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.0, 9, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0xbfd4ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: true }));
        sh.position.set(s.pos.x, 4.5, s.pos.z); scene.add(sh); moonShafts.set(s, sh); sh.userData.k = 0;
      }
      const m = moonState(s);
      sh.userData.k += ((m.lit ? 1 : 0) - sh.userData.k) * Math.min(1, dt * 1.5);
      sh.material.opacity = sh.userData.k * (0.16 + Math.sin(t * 1.7) * 0.03) * Math.max(0.35, forestF);
      sh.visible = sh.userData.k > 0.02;
      s.vis.scale.y *= 0.7 + sh.userData.k * 0.3;
      if (s.glow) s.glow.visible = s.glow.visible && sh.userData.k > 0.5;
    }
    if (s.bounce) { s.bounce = Math.max(0, s.bounce - dt * 4); s.vis.scale.y *= 1 - Math.sin(s.bounce * Math.PI) * 0.25; }
    if (s.wriggle) { s.wriggle = Math.max(0, s.wriggle - dt * 1.6); s.vis.rotation.z = Math.sin(t * 50) * 0.25 * s.wriggle; s.vis.position.y = -0.15 * s.wriggle; }
  }
  if (!game) return;
  const g = game, s = g.s;
  g.t += dt;
  if (Math.hypot(s.pos.x - me.x, s.pos.z - me.z) > s.range + 2.5) { cancelGame(); return; }
  project(s.pos.clone().setY(3.05), guEl, 99);          // 내 이름표보다 위에
  if (g.type === 'COURTYARD_HERB' || g.type === 'FOREST_MOONFLOWER') {
    if (g.type === 'FOREST_MOONFLOWER' && !moonState(s).lit) { cancelGame('🌙 달빛이 사라져서 꽃이 닫혔어요'); return; }
    const holding = g.hold || g.mouse;
    const need = g.type === 'FOREST_MOONFLOWER' ? 1.0 : 1.2;
    g.p = holding ? g.p + dt / need : Math.max(0, g.p - dt * 0.8);
    s.vis.rotation.z = holding ? Math.sin(t * 38) * 0.09 * (0.4 + g.p) : s.vis.rotation.z * 0.8;
    if (holding && !me.bendT) me.bendT = 0.0001;
    guEl.querySelector('.gu-ring')?.style.setProperty('--p', Math.min(1, g.p).toFixed(3));
    if (g.p >= 1) winGame();
  } else if (g.type === 'COURTYARD_FOUNTAIN') {
    g.p += dt / 1.6;
    guEl.querySelector('.gu-bar')?.style.setProperty('--p', Math.min(1, g.p).toFixed(3));
    if ((g.bub = (g.bub || 0) + dt) > 0.28) { g.bub = 0; burstAt(s.pos.clone().setY(0.7), '#bfe4ff', 6, 0.6); }
    if (g.p >= 1) winGame();
  } else if (g.type === 'FOREST_ROOT') {
    g.mark += g.dir * g.speed * dt;
    if (g.mark > 1) { g.mark = 1; g.dir = -1; } else if (g.mark < 0) { g.mark = 0; g.dir = 1; }
    const m = guEl.querySelector('.gu-tug .m'); if (m) m.style.left = g.mark * 100 + '%';
    if (s.tug) { s.tug = Math.max(0, s.tug - dt * 3); }
    if (!s.wriggle) { s.vis.position.y = g.hits * 0.06 + (s.tug || 0) * 0.05; s.vis.rotation.z = Math.sin(t * 20) * 0.04; }
  } else {
    // 버섯 갓 / 반딧불이: 화면 위 목표를 장소 둘레에 띄운다
    g.targets.forEach((tg, i) => {
      if (tg.done) return;
      const fly = g.type === 'FOREST_FIREFLY';
      const a = tg.ang + (fly ? t * (0.6 + i * 0.25) : 0);
      const r = fly ? 0.75 + Math.sin(t * 1.3 + tg.seed) * 0.25 : 0.45;
      const y = fly ? 1.0 + Math.sin(t * 2.1 + tg.seed) * 0.35 : 0.45 + i * 0.06;
      project(new V3(s.pos.x + Math.cos(a) * r, y, s.pos.z + Math.sin(a) * r), tg.el, 99);
    });
    if (g.type === 'FOREST_FIREFLY' && g.t > 20) cancelGame('반딧불이가 날아가 버렸어요');
  }
}

function miniKeyDown(e) {
  const k = e.key.toLowerCase();
  if ((k === 'e' || k === 'enter' || k === ' ') && !e.repeat) eHeld = true;
  let r = false;
  if (brew) r = brewKeyDown(e, k); else if (game) r = gameKeyDown(e, k);
  if (r) e.preventDefault();
  return r;
}
function miniKeyUp(e) {
  const k = e.key.toLowerCase();
  if (k === 'e' || k === 'enter' || k === ' ') { eHeld = false; if (game) game.hold = false; }
  if (brew && ['arrowleft', 'arrowright', 'q', 'r'].includes(k)) brew.keyDir = 0;
}


// ═════════════════ 4. 나 (마법사) ═════════════════
const me = { x: 38.5, z: 55.2, y: 0, facing: Math.PI, moving: false, target: null, w: null, surf: null, safe: null };
function lookOf(m) { const l = { ...(m && m.look) }; if (!l.robeColor) l.robeColor = m?.houseColor || '#3b3f6b'; return l; }
const meTag = document.createElement('div'); meTag.className = 'cw-me-tag'; meTag.textContent = (ME.nickname || '나') + ' ★';
container.appendChild(meTag);

const keys = new Set();
const camKeys = new Set();     // 화살표·Q/R: 마우스 없이 시점 돌리기
let inputTheta = 0;            // 키를 누른 순간의 카메라 방향 (카메라가 돌아도 걷는 방향은 그대로)
window.addEventListener('keydown', (e) => {
  if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
  if (alchemyOpen()) { keys.clear(); camKeys.clear(); return; }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (miniKeyDown(e)) return;                 // 가마솥 앞·채집 손놀림 중에는 그쪽 조작이 먼저
  const k = e.key.toLowerCase();
  if (['w', 'a', 's', 'd'].includes(k)) { if (!keys.has(k)) inputTheta = orbit.theta; keys.add(k); me.target = null; clearTrip(); e.preventDefault(); }
  if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'q', 'r'].includes(k)) { camKeys.add(k); e.preventDefault(); }
  if (k === '=' || k === '+') { zoomStep(-1.2); e.preventDefault(); }       // 가까이
  if (k === '-' || k === '_') { zoomStep(1.2); e.preventDefault(); }        // 멀리
  if (k === 'home' || k === 'c') { resetCamera(); e.preventDefault(); }
  if (k === 'tab') { e.preventDefault(); cycleTarget(e.shiftKey ? -1 : 1); return; }
  if (k === 'e' || k === 'enter') {
    if (k === 'enter' && e.target.closest && e.target.closest('button, a')) return;   // 포커스된 버튼은 버튼대로
    e.preventDefault();
    if (!activateTarget() && !interactNear()) enterNearDoor();
  }
  if (k === 'h' || k === '?') { toggleHelp(); e.preventDefault(); }
  if (k === 'm') toggleMap();
  if (k === 'escape') { closeWin('cw-map'); closeWin('cw-secret'); clearTarget(); closeHelp(); }
});
window.addEventListener('keyup', (e) => { miniKeyUp(e); const k = e.key.toLowerCase(); keys.delete(k); camKeys.delete(k); inputTheta = orbit.theta; });
window.addEventListener('blur', () => camKeys.clear());
window.addEventListener('blur', () => keys.clear());

function updateMe(dt, t) {
  if (me.script) {
    me.script(dt, t);
    me.w.group.position.set(me.x, me.y, me.z);
    me.w.setFacing(me.facing);
    me.w.setPose('walk', t);
    lumos.position.set(me.x, me.y + 2.6 * AV + 0.6, me.z);
    return;
  }
  let ix = 0, iz = 0;
  if (keys.has('w')) iz -= 1;
  if (keys.has('s')) iz += 1;
  if (keys.has('a')) ix -= 1;
  if (keys.has('d')) ix += 1;
  let mx = 0, mz = 0;
  if (ix || iz) {
    // 카메라가 보는 방향 기준으로 돌린다
    const s = Math.sin(orbit.theta), c = Math.cos(orbit.theta);   // 자유 시점: 지금 카메라 방향 기준
    mx = ix * c + iz * s; mz = -ix * s + iz * c;
  } else if (me.target) {
    const dx = me.target.x - me.x, dz = me.target.z - me.z, d = Math.hypot(dx, dz);
    const last = !me.path || !me.path.length;
    if (d < (last ? 0.1 : 0.3)) {
      me.target = last ? null : me.path.shift();
      if (!me.target && me.enterAfter) { const ea = me.enterAfter; me.enterAfter = null; me.facing = ea.faceIn; ea.then(); }
    } else { mx = dx; mz = dz; }
  }
  const len = Math.hypot(mx, mz);
  me.moving = len > 0;
  if (len > 0) {
    mx /= len; mz /= len;
    const step = SPEED * dt;
    const nx = me.x + mx * step, nz = me.z + mz * step;
    const loose = !canStand(me.x, me.z);        // 지금 자리가 가장자리에 걸쳐 있으면 가운데만 보고 움직인다 (끼임 방지)
    let moved = false;
    if (canStand(nx, nz, loose)) { me.x = nx; me.z = nz; moved = true; }
    else if (canStand(nx, me.z, loose)) { me.x = nx; moved = true; }      // 벽을 따라 미끄러지기
    else if (canStand(me.x, nz, loose)) { me.z = nz; moved = true; }
    if (!moved) {
      me.target = null; me.moving = false;
      if (me.enterAfter) { const ea = me.enterAfter; clearTrip(); if (nearDoor) ea.then(); }    // 막혔어도 문 바로 앞이면 들어간다
      else me.path = null;
    }
    const want = Math.atan2(mx, mz);
    let diff = want - me.facing; while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2;
    me.facing += diff * Math.min(1, dt * 12);
  }
  // 발 디딘 높이 (탑 안에서는 계단참·계단 높이, 밖은 0). 디딜 곳이 없으면 마지막 안전한 자리로
  if (inTower(me.x, me.z)) {
    const s = towerSurface(me.x, me.z, me.y);
    if (s) { me.y = s.y; me.surf = s.f; if (footOk(me.x, me.z, me.y) && !(s.f && s.f.swinging)) me.safe = { x: me.x, z: me.z, y: me.y }; }
    else rescueMe();                 // 발밑이 사라졌다 → 가장 가까운 안전한 자리로
  } else { me.y = 0; me.surf = null; me.safe = { x: me.x, z: me.z, y: 0 }; }
  me.w.group.position.set(me.x, me.y, me.z);
  me.w.setFacing(me.facing);
  me.w.setPose(me.moving ? 'walk' : 'stand', t);
  lumos.position.set(me.x, me.y + 2.6 * AV + 0.6, me.z);
}

/* ── 마우스 없이도: 키보드 시점 · 확대 · 되돌리기 ── */
function updateCamKeys(dt) {
  if (!camKeys.size || alchemyOpen()) return;
  const yaw = (camKeys.has('arrowleft') || camKeys.has('q') ? 1 : 0) - (camKeys.has('arrowright') || camKeys.has('r') ? 1 : 0);
  const pitch = (camKeys.has('arrowup') ? 1 : 0) - (camKeys.has('arrowdown') ? 1 : 0);
  orbit.theta += yaw * dt * 2.0;
  orbit.phi = Math.max(0.55, Math.min(1.42, orbit.phi + pitch * dt * 0.9));
}
function zoomStep(delta) {          // delta > 0 : 멀리
  orbit.tRadius = Math.max(orbit.min, Math.min(orbit.max, orbit.tRadius + delta * (orbit.tRadius < CAM_R0 + 1 && delta < 0 ? 0.5 : 1)));
  // 멀리 빼면 위에서 내려다보는 각도로, 가까이 오면 어깨 너머 각도로
  orbit.phi = THREE.MathUtils.clamp(1.28 - (orbit.tRadius - CAM_R0) * 0.05, 0.6, 1.32);
}
function resetCamera() {
  orbit.theta = me.facing + Math.PI;         // 내 등 뒤에서
  orbit.tRadius = CAM_R0; orbit.phi = 1.28;
  toast('시점을 되돌렸어요');
}

/* ── Tab 으로 가까운 문·채집 장소·가마솥·상점·소품 고르기 → E/Enter 로 실행 ── */
let kbTarget = null;
const kbRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.8, 20),
  new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthTest: false }));
kbRing.rotation.x = -Math.PI / 2; kbRing.renderOrder = 6; kbRing.visible = false; scene.add(kbRing);
const kbTag = document.createElement('div'); kbTag.className = 'cw-kbtarget'; kbTag.hidden = true; container.appendChild(kbTag);
function lineClear(x0, z0, x1, z1) {
  const d = Math.hypot(x1 - x0, z1 - z0), n = Math.floor((d - 1.6) / 0.5);
  for (let i = 1; i <= n; i++) {
    const t = (i * 0.5) / d, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
    if (!isFloor(Math.floor(x), Math.floor(z)) && !inTower(x, z)) return false;
  }
  return true;
}
function targetCandidates() {
  const out = [];
  const add = (kind, ref, pos, label, maxD) => {
    const d = Math.hypot(pos.x - me.x, pos.z - me.z);
    if (d <= maxD && lineClear(me.x, me.z, pos.x, pos.z)) out.push({ kind, ref, pos, label, d });
  };
  const inT = inTower(me.x, me.z) || me.y > 0.5;
  if (!inT) for (const d of doors) if (!d.mesh.group || d.mesh.group.visible !== false) add('door', d, d.front, (d.stairs ? '🔭 ' : '🚪 ') + d.data.name, 14);
  if (!inT) for (const s of spots) add('spot', s, s.pos, '🌿 ' + s.label, 12);
  if (!inT) for (const st of stations) add('station', st, st.pos, st.kind === 'shop' ? '🦉 부엉이 잡화점' : st.kind === 'bottle' ? '🧪 ' + st.label : '⚗️ 가마솥', 14);
  for (const c of clickables) if (c.hint && Math.abs((c.pos.y || 0) - me.y) < 4) add('prop', c, c.pos, '🔍 ' + c.hint, 8);
  for (const p of portalHits) if (Math.abs(p.mesh.position.y - 1.3 - me.y) < 1.5) add('portal', p, p.pos, p.pos.z > 30 ? '↗ 7층 복도로' : '↗ 탑 꼭대기로', 10);
  const fx = -Math.sin(orbit.theta), fz = -Math.cos(orbit.theta);    // 화면 앞쪽을 먼저
  for (const c of out) { const dx = c.pos.x - me.x, dz = c.pos.z - me.z, l = Math.hypot(dx, dz) || 1; c.score = c.d + (1 - (dx * fx + dz * fz) / l) * 4; }
  return out.sort((a, b) => a.score - b.score);
}
function setTarget(c) {
  if (kbTarget && kbTarget.kind === 'door') setGlow(kbTarget.ref, false);
  kbTarget = c;
  if (c && c.kind === 'door' && !c.ref.data.locked) setGlow(c.ref, true);
  kbRing.visible = !!c; kbTag.hidden = !c;
  if (c) {
    const locked = c.kind === 'door' && c.ref.data.locked;
    kbTag.innerHTML = `<b>▼</b><span>${esc(c.label)}</span>${locked ? '<i>🔒</i>' : '<kbd>E</kbd>'}`;
  }
}
function clearTarget() { if (kbTarget) setTarget(null); }
function cycleTarget(dir) {
  const list = targetCandidates();
  if (!list.length) { clearTarget(); toast('가까이에 고를 수 있는 것이 없어요'); return; }
  const idx = kbTarget ? list.findIndex(c => c.ref === kbTarget.ref) : -1;
  const next = idx < 0 ? (dir > 0 ? 0 : list.length - 1) : (idx + dir + list.length) % list.length;
  setTarget(list[next]);
}
function activateTarget() {
  if (!kbTarget || me.script || porting) return false;
  const c = kbTarget;
  if (c.kind === 'door') onDoorClick(c.ref);
  else if (c.kind === 'spot') onSpotClick(c.ref);
  else if (c.kind === 'station') onStationClick(c.ref);
  else if (c.kind === 'prop') walkThen(c.ref.pos, 2.6, () => clickProp(c.ref));
  else if (c.kind === 'portal') walkThen(c.ref.pos, 2.4, () => c.ref.go());
  return true;
}
function updateKbTarget(t) {
  if (!kbTarget) return;
  const p = kbTarget.pos;
  if (Math.hypot(p.x - me.x, p.z - me.z) > 18 || (kbTarget.kind === 'door' && kbTarget.ref.mesh.group && kbTarget.ref.mesh.group.visible === false)) { clearTarget(); return; }
  const y = kbTarget.kind === 'prop' ? Math.max(me.y, (p.y || 0) - 1.2) : me.y;
  kbRing.position.set(p.x, y + 0.06, p.z);
  const s = 1 + Math.sin(t * 5) * 0.08; kbRing.scale.set(s, s, s);
  const tp = kbTarget.kind === 'door' && kbTarget.ref.top ? kbTarget.ref.top.clone().setY(kbTarget.ref.top.y + 0.35) : new THREE.Vector3(p.x, y + 2.2, p.z);
  project(tp, kbTag, 99);
}
/* 문 클릭 판정을 넉넉하게 (보이지 않는 큰 상자) */
function enlargeDoorHits() {
  const inv = new THREE.MeshBasicMaterial({ visible: false });
  for (const d of doors) {
    if (d.stairs || !d.mesh.group || !d.slot) continue;
    const w = 2.8 + ((d.slot.wide || 1) > 1 ? 2 : 0);
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 3.4, 1.6), inv);
    const gp = d.mesh.group.position;
    m.position.set(gp.x + (d.slot.dx || 0) * 0.5, 1.6, gp.z + (d.slot.dz || 0) * 0.5);
    m.rotation.y = Math.atan2(d.slot.dx || 0, d.slot.dz || 0);
    scene.add(m); m.updateMatrixWorld(true); d.mesh.group.attach(m);
  }
}

/* ── 도움말 (H 또는 ?) + 처음 한 번 안내 ── */
const helpWin = document.createElement('div');
helpWin.className = 'cw-window cw-help-win'; helpWin.hidden = true;
helpWin.innerHTML = `<header class="cw-title"><span>⌨️ 조작 도움말</span><button type="button" class="cw-x" aria-label="닫기">✕</button></header>
<div class="cw-body"><table class="cw-keys">
<tr><th colspan="2">걷기 · 시점</th></tr>
<tr><td><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></td><td>걷기 (지금 보는 방향 기준)</td></tr>
<tr><td><kbd>←</kbd><kbd>→</kbd> / <kbd>Q</kbd><kbd>R</kbd></td><td>시점 돌리기</td></tr>
<tr><td><kbd>↑</kbd><kbd>↓</kbd></td><td>시점 높이</td></tr>
<tr><td><kbd>+</kbd><kbd>−</kbd></td><td>가까이 / 멀리</td></tr>
<tr><td><kbd>C</kbd> / <kbd>Home</kbd></td><td>시점 되돌리기 (내 등 뒤)</td></tr>
<tr><th colspan="2">상호작용</th></tr>
<tr><td><kbd>Tab</kbd> / <kbd>Shift</kbd>+<kbd>Tab</kbd></td><td>가까운 문·채집 장소·가마솥·상점 고르기</td></tr>
<tr><td><kbd>E</kbd> / <kbd>Enter</kbd></td><td>고른 것 실행 (걸어가서 들어가기·채집·열기)</td></tr>
<tr><td><kbd>M</kbd> · <kbd>B</kbd></td><td>성 지도 · 가방</td></tr>
<tr><td><kbd>Esc</kbd></td><td>선택 해제 · 창 닫기</td></tr>
<tr><th colspan="2">트랙패드</th></tr>
<tr><td>두 손가락 위아래</td><td>가까이 / 멀리 (핀치도 돼요)</td></tr>
<tr><td>두 손가락 좌우</td><td>시점 돌리기</td></tr>
<tr><td>누른 채 끌기 · 탭</td><td>시점 돌리기 · 그곳으로 걷기/문 열기</td></tr>
</table></div>`;
container.appendChild(helpWin);
helpWin.querySelector('.cw-x').addEventListener('click', () => closeHelp());
$('cw-help-btn')?.addEventListener('click', (e) => { toggleHelp(); e.currentTarget.blur(); });
function toggleHelp() { helpWin.hidden = !helpWin.hidden; }
function closeHelp() { helpWin.hidden = true; }
(function firstHint() {
  try {
    if (localStorage.getItem('nocturne-laptop-hint')) return;
    localStorage.setItem('nocturne-laptop-hint', '1');
  } catch (e) { return; }
  const el = document.createElement('div'); el.className = 'cw-laptop-hint';
  el.innerHTML = '💻 노트북이라면: <kbd>←</kbd><kbd>→</kbd> 시점 · <kbd>Tab</kbd> 선택 · <kbd>E</kbd> 상호작용 <span>(<kbd>H</kbd> 도움말)</span><button type="button" aria-label="닫기">✕</button>';
  container.appendChild(el);
  el.querySelector('button').addEventListener('click', () => el.remove());
  setTimeout(() => el.classList.add('out'), 9000); setTimeout(() => el.remove(), 9800);
})();

// ═════════════════ 5. 카메라 · 입력 ═════════════════
const camTarget = new THREE.Vector3(), _look = new THREE.Vector3();
let camSnapped = false, camClip = 99;
function placeCamera(dt) {
  // 자유 시점: 카메라 방향(theta)과 각도(phi)는 사용자가 끌어서만 바뀐다. 여기서는 따라가기 + 벽 앞에서 당기기만.
  const ty = me.y + 1.45 * AV;
  if (!camSnapped) { camTarget.set(me.x, ty, me.z); camSnapped = true; }
  const k = 1 - Math.exp(-dt * 9);
  camTarget.x += (me.x - camTarget.x) * k; camTarget.z += (me.z - camTarget.z) * k; camTarget.y += (ty - camTarget.y) * Math.min(1, k * 1.2);
  orbit.radius += (orbit.tRadius - orbit.radius) * (1 - Math.exp(-dt * 12));
  let r = orbit.radius;
  const meInTower = inTower(me.x, me.z);
  const lowCam = meInTower || camTarget.y - me.y + r * Math.cos(orbit.phi) < WALL_H + 0.3;
  if (lowCam) {
    // 카메라와 나 사이에 벽이 있으면 벽 앞까지만 (각도는 그대로, 거리만 줄인다)
    const sx = Math.sin(orbit.theta), sz = Math.cos(orbit.theta), Dh = r * Math.sin(orbit.phi);
    let hit = Dh;
    for (let d = 0.3; d < Dh + 0.4; d += 0.1) { const hx = camTarget.x + sx * d, hz = camTarget.z + sz * d; if (meInTower ? !inTower(hx, hz) : (!isFloor(Math.floor(hx), Math.floor(hz)) && !inTower(hx, hz))) { hit = d; break; } }
    let want = Math.min(r, Math.max(1.0, (hit - 0.35) / Math.max(0.2, Math.sin(orbit.phi))));
    if (meInTower) want = Math.min(want, Math.max(2.2, decoClearance(camTarget.x, camTarget.z, camTarget.y) / Math.max(0.2, Math.cos(orbit.phi))));
    camClip = want < camClip ? want : camClip + (want - camClip) * (1 - Math.exp(-dt * 4));
    r = Math.min(r, camClip);
  } else camClip = r;
  const phi = orbit.phi;
  camera.position.set(camTarget.x + r * Math.sin(phi) * Math.sin(orbit.theta),
    camTarget.y + r * Math.cos(phi),
    camTarget.z + r * Math.sin(phi) * Math.cos(orbit.theta));
  const fade = r < 1.7 ? 0.45 : 1;          // 아주 가까우면 내 캐릭터를 반투명하게
  if (me.w && me.w.fade !== fade) { me.w.fade = fade; me.w.meshes.forEach(m => { m.material.opacity = fade; m.material.depthWrite = fade === 1; }); }
  // 낮은 시점에선 내 앞쪽을 보게 해서 복도 끝(아치 천장)이 화면에 들어오게
  const high = THREE.MathUtils.clamp((camera.position.y - me.y - WALL_H) / 5, 0, 1);
  const side = 0.35 * (1 - high);          // 어깨 너머로 살짝 비켜서
  camera.position.x += Math.cos(orbit.theta) * side; camera.position.z -= Math.sin(orbit.theta) * side;
  const fx = camTarget.x - camera.position.x, fz = camTarget.z - camera.position.z, fl = Math.hypot(fx, fz) || 1;
  const ahead = 2.2 * (1 - high);
  _look.set(camTarget.x + fx / fl * ahead + Math.cos(orbit.theta) * side, camTarget.y + 0.45 * (1 - high), camTarget.z + fz / fl * ahead - Math.sin(orbit.theta) * side);
  camera.lookAt(_look);
  brewBlendCamera();                 // 가마솥 앞에 서면 솥 가까이로 (나오면 원래 자유 시점)
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
let drag = null;
canvas.addEventListener('pointerdown', (e) => { if (brewPointerDown(e) || gamePointerDown(e)) return; drag = { x: e.clientX, y: e.clientY, theta: orbit.theta, phi: orbit.phi, moved: false }; });
const hoverPt = { x: 0, y: 0, on: false, dirty: false };
canvas.addEventListener('pointermove', (e) => { hoverPt.x = e.clientX; hoverPt.y = e.clientY; hoverPt.on = true; hoverPt.dirty = true; });
canvas.addEventListener('pointerleave', () => { hoverPt.on = false; hoverPt.dirty = true; });
window.addEventListener('pointermove', (e) => {
  if (brew && brewPointerMove(e)) return;
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.hypot(dx, dy) > 6) { drag.moved = true; container.classList.add('dragging'); canvas.style.cursor = 'var(--cur-grab)'; }
  if (drag.moved) {
    orbit.theta = drag.theta - dx * 0.006;
    orbit.phi = Math.max(0.55, Math.min(1.42, drag.phi - dy * 0.004));
  }
});
/* 화면의 한 점 아래에 무엇이 있나: 소품 / 문(나선 계단 포함) / 층 이동 아치 */
function pickAt(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const objs = clickables.map(c => c.obj).concat(sinkHitbox ? [sinkHitbox] : []);
  const hit = ray.intersectObjects(objs, true)[0];
  let best = null;
  if (hit) {
    let o = hit.object, ref = null;
    while (o && !ref) { ref = o.userData.clickRef || clickables.find(c => c.obj === o); o = o.parent; }
    if (ref) best = { kind: 'prop', ref, dist: hit.distance };
  }
  const visibleDoors = doors.filter(d => d.mesh.group && d.mesh.group.visible !== false);
  const doorHit = ray.intersectObjects(visibleDoors.map(d => d.mesh.group), true)[0];
  if (doorHit && (!best || doorHit.distance < best.dist)) {
    const d = visibleDoors.find(x => { let o = doorHit.object; while (o) { if (o === x.mesh.group) return true; o = o.parent; } return false; });
    if (d) best = { kind: 'door', door: d, dist: doorHit.distance };
  }
  const ph = ray.intersectObjects(portalHits.map(p => p.mesh), false)[0];
  if (ph && (!best || ph.distance < best.dist)) best = { kind: 'portal', portal: portalHits.find(p => p.mesh === ph.object), dist: ph.distance };
  const ip = pickInteract();
  if (ip && (!best || ip.dist < best.dist)) best = ip;
  return best;
}
window.addEventListener('pointerup', (e) => {
  if (game) game.mouse = false;
  if (brewPointerUp(e)) return;
  if (!drag) return;
  const wasDrag = drag.moved; drag = null; container.classList.remove('dragging'); hoverPt.dirty = true;
  if (wasDrag || e.target !== canvas) return;
  if (me.script || alchemyOpen()) return;
  clearTarget();
  const pick = pickAt(e.clientX, e.clientY);
  if (pick && pick.kind === 'spot') { onSpotClick(pick.spot); return; }
  if (pick && pick.kind === 'station') { onStationClick(pick.station); return; }
  if (pick && pick.kind === 'prop') { clickProp(pick.ref); return; }
  if (pick && pick.kind === 'door') { onDoorClick(pick.door); return; }
  if (pick && pick.kind === 'portal') { pick.portal.go(); return; }
  const p = new THREE.Vector3();
  floorPlane.constant = -me.y;
  if (ray.ray.intersectPlane(floorPlane, p) && (inTower(p.x, p.z) ? towerSurface(p.x, p.z, me.y) : (me.y < 0.5 && isFloor(Math.floor(p.x), Math.floor(p.z))))) { clearTrip(); me.target = { x: p.x, z: p.z }; }
});
/* 마우스를 올린 문은 은은하게 빛나고, 커서 모양이 바뀐다 */
let hovered = null, hoverTick = 0;
function setGlow(door, on) {
  for (const m of door.hoverMats || []) {
    if (m.userData.baseEm === undefined) m.userData.baseEm = m.emissive.getHex();
    m.emissive.setHex(on ? 0x5a3610 : m.userData.baseEm);
  }
}
function updateHover() {
  if (drag && drag.moved) return;
  hoverTick = (hoverTick + 1) % 4;
  if (!hoverPt.dirty && !(hoverPt.on && (me.moving || porting) && hoverTick === 0)) return;
  hoverPt.dirty = false;
  const pick = hoverPt.on && !me.script ? pickAt(hoverPt.x, hoverPt.y) : null;
  const door = pick && pick.kind === 'door' ? pick.door : null;
  if (door !== hovered) {
    if (hovered) setGlow(hovered, false);
    if (door && !door.data.locked) setGlow(door, true);
    hovered = door;
  }
  canvas.style.cursor = !pick ? '' : (door && door.data.locked) ? 'var(--cur-locked)' : 'var(--cur-pointer)';
}

/* 층 이동 아치 (탑 꼭대기 ↔ 7층): 누르면 바로 건너간다 */
const portalHits = [];
function buildPortalHits() {
  const inv = new THREE.MeshBasicMaterial({ visible: false });
  const mk = (x, y, z, w, h, d, go) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), inv); m.position.set(x, y, z); scene.add(m); portalHits.push({ mesh: m, go, pos: { x, z } }); };
  mk(TW.cx, 5.2 + 1.3, TW.z1 - 0.3, 2.2, 2.6, 0.6, () => { clearTrip(); portalTo(31, 19.6, 0, Math.PI, 0, '빙글빙글 계단을 올라 7층에 도착했어요'); });
  mk(31, 1.3, 20.95, 2.2, 2.6, 0.5, () => { clearTrip(); portalTo(TW.cx + 1.2, 46.4, 5.2, -Math.PI / 2, Math.PI / 2, '대계단 탑 꼭대기예요'); });
}
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  // 마우스 휠·트랙패드 모두: 값의 단위를 맞추고, 한 번에 너무 많이 움직이지 않게
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 300 : 1;
  const dx = e.deltaX * unit, dy = e.deltaY * unit;
  if (e.ctrlKey) { zoomStep(THREE.MathUtils.clamp(dy * 0.05, -1.5, 1.5)); return; }    // 트랙패드 핀치(=ctrl+휠)
  if (Math.abs(dx) > Math.abs(dy) * 1.2) { orbit.theta -= THREE.MathUtils.clamp(dx, -80, 80) * 0.004; return; }   // 두 손가락 좌우 = 시점
  zoomStep(THREE.MathUtils.clamp(dy * 0.012, -1.6, 1.6));
}, { passive: false });

function clickProp(ref) {
  const dist = Math.hypot(ref.pos.x - me.x, ref.pos.z - me.z);
  if (dist > 3.2) { toast('조금 더 가까이 가 볼까요?'); me.target = { x: ref.pos.x - (ref.key === 'CHAMBER' ? 0 : 1.2), z: ref.pos.z - (ref.key === 'CHAMBER' ? 1.3 : 0) }; return; }
  if (ref.key === 'PORTRAIT') { if (ref.tag) ref.tag.textContent = ref.msg; discover('PORTRAIT'); return; }
  if (ref.key === 'CHAMBER') {
    ref.taps = (ref.taps || 0) + 1;
    if (ref.taps === 1) { toast('세면대에 작은 뱀 무늬가 새겨져 있어요… 🐍'); return; }
    revealSecretDoor('CHAMBER');
  }
}

// ═════════════════ 6. 비밀 ═════════════════
let state = { doors: [], secrets: [], totalSecrets: 6 };
const found = new Set();
async function discover(k) {
  if (found.has(k)) return null;
  found.add(k);
  try {
    const f = await api('POST', `/api/castle/secrets/${k}`);
    if (f && f.firstTime) showSecret(f);
    refreshSecretUi(f);
    return f;
  } catch (e) { found.delete(k); toast(e.message, true); return null; }
}
function showSecret(f) {
  $('cw-secret-emoji').textContent = f.emoji;
  $('cw-secret-label').textContent = f.label;
  $('cw-secret-hint').textContent = f.hint + (f.roomId ? ' 숨겨진 방의 문이 열렸어요!' : '');
  $('cw-secret').hidden = false;
}
function refreshSecretUi(newOne) {
  if (newOne && !state.secrets.find(s => s.key === newOne.key)) state.secrets.push(newOne);
  $('cw-secret-count').textContent = state.secrets.length;
  $('cw-secret-total').textContent = state.totalSecrets;
}
async function revealSecretDoor(k) {
  const f = await discover(k);
  // 이미 문이 있으면 끝
  if (doors.find(d => d.data.kind === 'SECRET' && (k === 'CHAMBER' ? d.data.theme === 'SECRET_CHAMBER' : d.data.theme === 'REQUIREMENT'))) return;
  const data = await api('GET', '/api/castle').catch(() => null);
  if (!data) return;
  const d = data.doors.find(x => x.kind === 'SECRET' && x.theme === (k === 'CHAMBER' ? 'SECRET_CHAMBER' : 'REQUIREMENT'));
  if (!d) return;
  const slot = slots.SECRET[k];
  hideWall(slot.wx, slot.wz);
  const door = makeDoor(slot, d);
  shimmer(door.mesh.group.position);
  if (!f || !f.firstTime) toast(`${d.name} 문이 나타났어요 ✨`);
}
function shimmer(at) {
  const n = 60, pos = new Float32Array(n * 3), vel = [];
  for (let i = 0; i < n; i++) { pos[i * 3] = at.x; pos[i * 3 + 1] = 1.2; pos[i * 3 + 2] = at.z; vel.push([(Math.random() - 0.5) * 3, Math.random() * 3, (Math.random() - 0.5) * 3]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffe28a, size: 0.14, transparent: true }));
  scene.add(p);
  let life = 1.6;
  const fn = (t, dt) => {
    life -= dt; if (life <= 0) { scene.remove(p); g.dispose(); animated.splice(animated.indexOf(fn), 1); return; }
    const a = g.attributes.position;
    for (let i = 0; i < n; i++) { vel[i][1] -= dt * 2; a.setXYZ(i, a.getX(i) + vel[i][0] * dt, a.getY(i) + vel[i][1] * dt, a.getZ(i) + vel[i][2] * dt); }
    a.needsUpdate = true; p.material.opacity = life / 1.6;
  };
  animated.push(fn);
}
/* 필요의 방: 7층 빈 벽 앞(z=12.5 선)을 세 번 지나가면 문이 생긴다 */
const req = { side: null, crossings: 0, last: 0 };
function checkRequirement() {
  if (found.has('REQUIREMENT')) return;
  if (me.x < 28 || me.x > 34 || me.z < 8 || me.z > 17) { req.side = null; return; }
  const side = me.z < 12.5 ? -1 : 1;
  if (req.side !== null && side !== req.side) {
    const now = performance.now();
    if (now - req.last > 30000) req.crossings = 0;     // 30초 안에 세 번
    req.crossings++; req.last = now;
    if (req.crossings === 2) toast('벽이 살짝… 일렁이는 것 같아요?');
    if (req.crossings >= 3) revealSecretDoor('REQUIREMENT');
  }
  req.side = side;
}
function checkTriggers() {
  for (const tr of triggers) {
    if (tr.done) continue;
    if (Math.hypot(tr.x - me.x, tr.z - me.z) < tr.r) {
      tr.done = true; tr.on();
      if (!found.has(tr.key)) discover(tr.key);
    }
  }
}

// ═════════════════ 7. 문 앞 안내 · 지도 ═════════════════
let nearDoor = null, dismissed = null;
const prompt = $('cw-prompt');
function updateNearDoor() {
  let best = null, bd = 2.0;
  for (const d of doors) {
    const dist = Math.hypot(d.front.x - me.x, d.front.z - me.z);
    if (dist < bd) { bd = dist; best = d; }
  }
  if (best !== nearDoor) {
    nearDoor = best;
    if (dismissed && dismissed !== best) dismissed = null;
    if (best && focusDoor && focusDoor !== best) focusDoor = null;
    renderDoorWin();
  }
  if (focusDoor && !nearDoor && Math.hypot(focusDoor.front.x - me.x, focusDoor.front.z - me.z) > 14) { focusDoor = null; renderDoorWin(); }
  for (const d of doors) d.tag.classList.toggle('near', d === nearDoor);
}
let focusDoor = null;           // 잠긴 문을 눌렀을 때 멀리서도 안내 창을 띄운다
const popDoor = () => focusDoor || (nearDoor && dismissed !== nearDoor ? nearDoor : null);
function renderDoorWin() {
  const win = $('cw-door'), door = popDoor();
  if (!door) { win.hidden = true; return; }
  const d = door.data;
  win.hidden = false;
  win.classList.toggle('locked', !!d.locked);
  $('cw-door-kind').textContent = doorKindLabel(d);
  $('cw-door-name').textContent = d.name;
  $('cw-door-theme').textContent = d.themeLabel + (d.visibility === 'PRIVATE' ? ' · 🔒 비공개' : '') + (d.mine ? ' · 내가 만든 방' : '');
  $('cw-door-count').textContent = `${d.occupancy}명`;
  $('cw-door-focus').textContent = `${d.focusing}명`;
  $('cw-door-cap').textContent = d.capacity ? `${d.capacity}명` : '-';
  $('cw-door-lock').hidden = !d.locked;
  $('cw-door-lock').textContent = '🔒 ' + (d.lockReason || '');
  const btn = $('cw-door-enter');
  btn.disabled = !!d.locked;
  btn.innerHTML = (door.stairs ? '올라가기' : '들어가기') + ' <kbd>E</kbd>';
  // 관측탑이 여러 곳이면 골라서 올라간다
  const pick = $('cw-door-pick');
  const many = door.stairs && door.list.length > 1;
  pick.hidden = !many; btn.hidden = many;
  if (many) {
    const sig = door.list.map(x => `${x.roomId}:${x.occupancy}:${x.focusing}:${x.locked}`).join('|');
    if (pick.dataset.sig !== sig) {
      pick.dataset.sig = sig;
      pick.innerHTML = door.list.map(x => `<li class="${x.locked ? 'locked' : ''}"><span class="nm">${x.locked ? '🔒 ' : '🔭 '}${esc(x.name)}</span><span class="ct">🧙${x.occupancy} · 집중 ${x.focusing}</span>`
        + `<button type="button" class="cw-btn small" data-room="${x.roomId}" ${x.locked ? 'disabled' : ''}>올라가기</button></li>`).join('');
      pick.querySelectorAll('button[data-room]').forEach(b2 => b2.addEventListener('click', () => goEnter(door, Number(b2.dataset.room))));
    }
  }
}
function shakeDoorWin() { const w = $('cw-door'); w.classList.remove('shake'); void w.offsetWidth; w.classList.add('shake'); }
function onDoorClick(door) {
  if (me.script || porting) return;
  if (door.data.locked) {
    focusDoor = door; dismissed = null; renderDoorWin(); shakeDoorWin();
    toast(door.data.lockReason || '잠겨 있어요', true);
    return;
  }
  if (door.stairs && door.list.filter(x => !x.locked).length > 1) { focusDoor = door; dismissed = null; renderDoorWin(); goTo(door); return; }
  goEnter(door);
}
function enterNearDoor() {
  const door = popDoor() || nearDoor;
  if (!door) return;
  if (door.data.locked) { toast(door.data.lockReason || '잠겨 있어요', true); shakeDoorWin(); return; }
  goEnter(door);
}
/* 문까지 길 찾기 (바닥 칸 위 너비 우선 탐색 → 직선으로 갈 수 있는 곳은 건너뛴다) */
function findPath(sx, sz, tx, tz) {
  const start = key(Math.floor(sx), Math.floor(sz)), goal = key(Math.floor(tx), Math.floor(tz));
  const ok = (k) => walk.has(k) && !blocked.has(k);
  if (!walk.has(start) || !ok(goal)) return null;
  const prev = new Map([[start, null]]), q = [start];
  let n = 0;
  while (q.length && n++ < 8000) {
    const k = q.shift();
    if (k === goal) break;
    const [x, z] = k.split(',').map(Number);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nk = key(x + dx, z + dz);
      if (prev.has(nk) || !ok(nk)) continue;
      if (dx && dz && (!ok(key(x + dx, z)) || !ok(key(x, z + dz)))) continue;   // 모서리 자르지 않기
      prev.set(nk, k); q.push(nk);
    }
  }
  if (!prev.has(goal)) return null;
  const cells = [];
  for (let k = goal; k; k = prev.get(k)) { const [x, z] = k.split(',').map(Number); cells.unshift({ x: x + 0.5, z: z + 0.5 }); }
  cells[cells.length - 1] = { x: tx, z: tz };
  // 직선으로 갈 수 있으면 중간 칸 생략
  const clear = (a2, b2) => { const L = Math.hypot(b2.x - a2.x, b2.z - a2.z), st = Math.ceil(L / 0.25); for (let i = 1; i <= st; i++) { const u = i / st; if (!canStand(a2.x + (b2.x - a2.x) * u, a2.z + (b2.z - a2.z) * u)) return false; } return true; };
  const out = []; let cur = { x: sx, z: sz }, i = 0;
  while (i < cells.length) {
    let j = cells.length - 1;
    while (j > i && !clear(cur, cells[j])) j--;
    out.push(cells[j]); cur = cells[j]; i = j + 1;
  }
  return { points: out, cells: cells.length };
}
function clearTrip() { me.path = null; me.enterAfter = null; }
/** 문 앞까지 가기 (가까우면 걸어서, 멀면 화면이 잠깐 어두워졌다가 문 앞에 도착) */
function goTo(door, then) {
  clearTrip();
  const faceIn = Math.atan2(-door.slot.dx, -door.slot.dz);
  const dist = Math.hypot(door.front.x - me.x, door.front.z - me.z);
  if (dist < 0.6) { me.target = null; me.facing = faceIn; if (then) then(); return; }
  const path = (inTower(me.x, me.z) || me.y > 0.5) ? null : findPath(me.x, me.z, door.front.x, door.front.z);
  if (path && path.cells <= 18) {
    me.path = path.points; me.target = me.path.shift(); me.enterAfter = then ? { then, faceIn } : null;
    return;
  }
  me.target = null;
  portalTo(door.front.x, door.front.z, 0, faceIn, Math.atan2(door.slot.dx, door.slot.dz), null);
  if (then) setTimeout(then, 620);
}
function goEnter(door, roomId) {
  if (me.script || porting) return;
  if (door.data.locked) { onDoorClick(door); return; }
  const id = roomId || door.data.roomId;
  if (!id) return;
  focusDoor = null;
  goTo(door, () => doEnter(door, id));
}
let entering = false;
function doEnter(door, roomId) {
  if (entering) return;
  entering = true; keys.clear(); clearTrip(); me.target = null;
  try { sessionStorage.setItem('castle-from', String(roomId)); } catch (e) { }
  $('cw-door').hidden = true; prompt.hidden = true;
  if (door.stairs) { climbStairs(roomId); return; }
  // 문짝이 스르르 열리고 안쪽에서 빛이 새어 나온 뒤 어두워진다
  me.facing = Math.atan2(-door.slot.dx, -door.slot.dz);
  const leaves = door.mesh.leaves, glow = door.mesh.glow;
  let tt = 0;
  animated.push((t, dt) => {
    tt += dt;
    const u = smooth(Math.min(1, tt / 0.55));
    leaves.forEach((l, i) => { l.rotation.y = (i === 0 ? -1 : 1) * 1.35 * u; });
    if (glow) glow.scale.set(1, 1 + u * 14, 1);
    if (tt > 0.15) { me.x += (door.front.x - door.slot.dx * 1.1 - me.x) * Math.min(1, dt * 2.5); me.z += (door.front.z - door.slot.dz * 1.1 - me.z) * Math.min(1, dt * 2.5); me.moving = true; }
  });
  me.script = () => { };
  setTimeout(() => fadeEl.classList.add('on'), 380);
  setTimeout(() => { location.href = '/rooms/' + roomId; }, 820);
}
/* 나선 계단을 몇 칸 빙글 올라가다가 별빛 속으로 */
function climbStairs(roomId) {
  const r = 0.95, total = 1.5;
  let tt = 0;
  me.script = (dt) => {
    tt += dt;
    if (tt < 0.35) {                                        // 첫 계단 앞으로
      const u = tt / 0.35, tx = TX, tz = TZ + r + 0.35;
      me.x += (tx - me.x) * Math.min(1, u * 0.9 + dt * 6); me.z += (tz - me.z) * Math.min(1, u * 0.9 + dt * 6); me.y = 0;
      me.facing = Math.PI;
    } else {
      const i = Math.min(9, (tt - 0.35) / (total - 0.35) * 9), a = spAngle(i);
      me.x = TX + Math.cos(a) * r; me.z = TZ - Math.sin(a) * r; me.y = 0.12 + i * SP_RISE + 0.08;
      const da = 0.05, nx = Math.cos(a + da) - Math.cos(a), nz = -Math.sin(a + da) + Math.sin(a);
      me.facing = Math.atan2(nx, nz);
    }
  };
  setTimeout(() => fadeEl.classList.add('on', 'stars'), 900);
  setTimeout(() => { location.href = '/rooms/' + roomId; }, 1500);
}
$('cw-door-enter').addEventListener('click', () => { const d = popDoor(); if (d) goEnter(d); });
$('cw-door-close').addEventListener('click', () => { if (focusDoor) focusDoor = null; else dismissed = nearDoor; renderDoorWin(); });
document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => closeWin(b.dataset.close)));
function closeWin(id) { const el = $(id); if (el) el.hidden = true; }
$('cw-map-btn').addEventListener('click', toggleMap);
$('cw-mini-toggle').addEventListener('click', () => {
  const w = document.querySelector('.cw-mini'); w.classList.toggle('folded');
  $('cw-mini-toggle').textContent = w.classList.contains('folded') ? '+' : '–';
});

// 지도 그리기
let bbox = null, highlight = null;
function computeBbox() {
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
  for (const k of walk) { const [x, z] = k.split(',').map(Number); x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); }
  bbox = { x0: x0 - 2, z0: z0 - 2, x1: x1 + 3, z1: z1 + 3 };
}
/* 지도에만 그리는 표시 (실제로 걸어갈 수 있는 곳은 아님) */
const MAP_NOTES = [
  { x: 64.5, z: 44, text: '🕰 시계탑', box: [60, 38, 69, 50] },
  { x: 16, z: 65, text: '🦉 부엉이 우편탑', box: [11, 61.5, 21, 68] },
  { x: 16, z: 89.2, text: '⛓ 지하 계단 ↓ (출입 금지)' },
  { x: 85, z: 12.5, text: '📚 대도서관 (2층 열람실)', box: [78, 9, 92, 19.5] },
];
function drawMap(cv, opts) {
  const g = cv.getContext('2d');
  const W = cv.width, H = cv.height;
  g.imageSmoothingEnabled = false;
  let s, ox, oz;
  if (opts.mini) {
    s = 5; ox = W / 2 - me.x * s; oz = H / 2 - me.z * s;
    g.fillStyle = '#1a120c'; g.fillRect(0, 0, W, H);
  } else {
    const PADX = 9;            // 바깥 벽 문 이름표가 잘리지 않게 좌우 여백
    s = Math.min(W / (bbox.x1 - bbox.x0 + PADX * 2), H / (bbox.z1 - bbox.z0));
    ox = -bbox.x0 * s + (W - (bbox.x1 - bbox.x0) * s) / 2; oz = -bbox.z0 * s + (H - (bbox.z1 - bbox.z0) * s) / 2;
    g.fillStyle = '#e1cfa6'; g.fillRect(0, 0, W, H);
    // 양피지 얼룩
    const r = rand(8); g.fillStyle = 'rgba(120,90,50,.08)';
    for (let i = 0; i < 40; i++) g.fillRect(r() * W, r() * H, 20 + r() * 60, 6 + r() * 20);
  }
  const X = (x) => ox + x * s, Z = (z) => oz + z * s;
  // 벽(테두리) 먼저, 그 위에 바닥
  g.fillStyle = opts.mini ? '#5a4636' : '#4a3426';
  for (const k of walk) { const [x, z] = k.split(',').map(Number); g.fillRect(X(x) - s * 0.35, Z(z) - s * 0.35, s * 1.7, s * 1.7); }
  g.fillStyle = opts.mini ? '#c9b68c' : '#f3e6c8';
  for (const k of walk) { const [x, z] = k.split(',').map(Number); g.fillRect(Math.floor(X(x)), Math.floor(Z(z)), Math.ceil(s), Math.ceil(s)); }
  g.fillStyle = opts.mini ? '#8a7a5c' : '#cdb994';
  for (const k of blocked) { const [x, z] = k.split(',').map(Number); if (walk.has(k)) g.fillRect(X(x) + 1, Z(z) + 1, s - 2, s - 2); }
  // 대계단 탑: 깊은 구멍, 계단참, 지금 붙어 있는 계단 방향
  g.fillStyle = opts.mini ? '#5a4636' : '#4a3426';
  g.fillRect(X(TW.x0) - s * 0.35, Z(TW.z0) - s * 0.35, (TW.x1 - TW.x0 + 0.7) * s, (TW.z1 - TW.z0 + 0.7) * s);
  g.fillStyle = opts.mini ? '#22180f' : '#7a6650'; g.fillRect(X(TW.x0), Z(TW.z0), (TW.x1 - TW.x0) * s, (TW.z1 - TW.z0) * s);
  g.fillStyle = opts.mini ? '#c9b68c' : '#f3e6c8';
  for (const l of LANDINGS) g.fillRect(X(l.x0), Z(l.z0), (l.x1 - l.x0) * s, (l.z1 - l.z0) * s);
  for (const f of flights) {
    const sn = Math.sin(f.h), cs = Math.cos(f.h), P = (u, v) => [X(f.px + sn * u + cs * v), Z(f.pz + cs * u - sn * v)];
    g.fillStyle = f.swinging ? '#d9a441' : (opts.mini ? '#b8a27a' : '#e6d2a8');
    g.beginPath(); [[0, -FL_HW], [FL_L, -FL_HW], [FL_L, FL_HW], [0, FL_HW]].forEach(([u, v], i) => { const [px, pz] = P(u, v); i ? g.lineTo(px, pz) : g.moveTo(px, pz); });
    g.closePath(); g.fill();
    g.strokeStyle = '#7a1f22'; g.lineWidth = Math.max(1, s * 0.2); g.beginPath();
    for (let u = 0.5; u < FL_L; u += 0.7) { const [a1, b1] = P(u, -FL_HW * 0.8), [a2, b2] = P(u, FL_HW * 0.8); g.moveTo(a1, b1); g.lineTo(a2, b2); }
    g.stroke();
  }
  // 꼭대기 아치문 ↔ 7층 복도 (계단으로 이어짐)
  for (const [px, pz] of [[TW.cx, TW.z1 - 0.3], [30, 23.7]]) {
    g.fillStyle = '#d9a441'; g.beginPath(); g.moveTo(X(px), Z(pz) - s * 0.8); g.lineTo(X(px) + s * 0.8, Z(pz)); g.lineTo(X(px), Z(pz) + s * 0.8); g.lineTo(X(px) - s * 0.8, Z(pz)); g.closePath(); g.fill();
    g.strokeStyle = '#1c140f'; g.lineWidth = 1; g.stroke();
  }
  if (!opts.mini) {
    g.setLineDash([4, 4]); g.strokeStyle = 'rgba(122,31,34,.6)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(X(TW.cx), Z(TW.z1)); g.bezierCurveTo(X(TW.x1 + 3.5), Z(TW.z1 + 1.5), X(TW.x1 + 3.5), Z(26), X(30), Z(23.7)); g.stroke(); g.setLineDash([]);
    g.font = `${Math.max(9, s * 0.85)}px Galmuri11, monospace`; g.fillStyle = '#7a1f22'; g.textAlign = 'left';
    g.fillText('↕ 꼭대기 아치문 → 7층', X(TW.x0 + 3), Z(TW.z1 + 1.6));
  }
  // 문
  for (const d of doors) {
    if (d.stairs) {          // 나선 계단 표시: 둥근 판 위에 소용돌이 계단
      const cx = X(TX), cz = Z(TZ), R = s * 1.5;
      g.fillStyle = d.data.locked ? '#7a6a5a' : '#8fa6ff'; g.beginPath(); g.arc(cx, cz, R, 0, Math.PI * 2); g.fill();
      g.strokeStyle = highlight === d ? '#c0392b' : '#1c140f'; g.lineWidth = highlight === d ? 3 : 1.5; g.stroke();
      g.strokeStyle = '#1c140f'; g.lineWidth = 1;
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.beginPath(); g.moveTo(cx + Math.cos(a) * R * 0.3, cz + Math.sin(a) * R * 0.3); g.lineTo(cx + Math.cos(a + 0.5) * R * 0.95, cz + Math.sin(a + 0.5) * R * 0.95); g.stroke(); }
      g.fillStyle = '#1c140f'; g.beginPath(); g.arc(cx, cz, R * 0.25, 0, Math.PI * 2); g.fill();
      if (!opts.mini) {
        g.font = `bold ${Math.max(9, s * 0.9)}px Galmuri11, monospace`; g.textAlign = 'center';
        g.fillText(`↑ ${d.data.name.replace(/^\p{Extended_Pictographic}\s*/u, '').slice(0, 10)} 🧙${d.data.occupancy}`, cx, cz + R + s * 1.2);
      }
      continue;
    }
    const cx = X(d.slot.wx + 0.5 + (d.slot.wide > 1 ? 1 : 0)), cz = Z(d.slot.wz + 0.5);
    g.fillStyle = d.data.locked ? '#7a6a5a' : (d.data.houseColor || (d.data.kind === 'SECRET' ? '#3fbf6a' : d.data.kind === 'LIBRARY' ? '#4f9a6a' : '#d9a441'));
    g.fillRect(cx - s * 0.6, cz - s * 0.6, s * 1.2, s * 1.2);
    g.strokeStyle = highlight === d ? '#c0392b' : '#1c140f'; g.lineWidth = highlight === d ? 3 : 1;
    g.strokeRect(cx - s * 0.6, cz - s * 0.6, s * 1.2, s * 1.2);
    if (!opts.mini) {
      g.font = `bold ${Math.max(9, s * 0.9)}px Galmuri11, monospace`; g.textAlign = 'center';
      const label = d.data.name.replace(/^\p{Extended_Pictographic}\s*/u, '');
      const short = label.length > 9 ? label.slice(0, 8) + '…' : label;
      const tx = cx + d.slot.dx * -s * 2.6, tz = cz + d.slot.dz * -s * 2.2 + (d.slot.dx ? 0 : (d.slot.dz > 0 ? -s * 0.4 : s)) ;
      g.fillStyle = '#1c140f'; g.fillText(`${short} 🧙${d.data.occupancy}`, d.slot.dx ? tx - d.slot.dx * s * 2 : tx, tz);
    }
  }
  drawAlchemyMarks(g, X, Z, s, opts);
  // 숨은 방: 못 찾았으면 ???
  if (!opts.mini) {
    for (const [k, s2] of Object.entries(slots.SECRET)) {
      if (doors.find(d => d.slot === s2)) continue;
      g.fillStyle = '#9b8a72'; g.font = `bold ${Math.max(10, s)}px Galmuri11, monospace`; g.textAlign = 'center';
      g.fillText('???', X(s2.wx + 0.5) + s2.dx * s * 1.8, Z(s2.wz + 0.5) + s * 0.3);
    }
    // 구역 이름
    g.font = `${Math.max(10, s * 1.05)}px Galmuri11, monospace`; g.textAlign = 'center'; g.fillStyle = '#6a5642';
    for (const a of areas) {
      const cx = a.round ? a.cx : (a.x0 + a.x1) / 2, cz = a.round ? a.cz + a.r + 1.4 : (a.z0 + a.z1) / 2;
      const tw = g.measureText(a.name).width;
      g.fillStyle = 'rgba(243,230,200,.85)'; g.fillRect(X(cx) - tw / 2 - 3, Z(cz) - s * 0.9, tw + 6, s * 1.3);
      g.fillStyle = '#6a5642'; g.fillText(a.name, X(cx), Z(cz) + 3);
    }
    // 지도 꾸밈: 걸어갈 수는 없지만 성 설계도처럼 보이게 하는 표시들 (v9)
    g.font = `italic ${Math.max(9, s * 0.85)}px Galmuri11, monospace`; g.textAlign = 'center';
    for (const n of MAP_NOTES) {
      if (n.x < bbox.x0 - 6 || n.x > bbox.x1 + 6 || n.z < bbox.z0 - 3 || n.z > bbox.z1 + 3) continue;
      if (n.box) { g.strokeStyle = 'rgba(106,86,66,.55)'; g.setLineDash([3, 3]); g.strokeRect(X(n.box[0]), Z(n.box[1]), (n.box[2] - n.box[0]) * s, (n.box[3] - n.box[1]) * s); g.setLineDash([]); }
      g.fillStyle = 'rgba(106,86,66,.85)'; g.fillText(n.text, X(n.x), Z(n.z));
    }
    g.font = `bold ${Math.max(14, s * 1.6)}px UnifrakturMaguntia, serif`; g.fillStyle = '#4a3426'; g.textAlign = 'left';
    g.fillText('Nocturne Castle', 14, H - 14);
    // 나침반 장미
    const rx = W - 46, rz = 50;
    g.strokeStyle = '#4a3426'; g.lineWidth = 2; g.beginPath(); g.arc(rx, rz, 26, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 1; g.beginPath(); g.arc(rx, rz, 20, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, len = i % 2 ? 14 : 30;
      g.fillStyle = i % 2 ? '#9c6d22' : (i === 0 ? '#7a1f22' : '#4a3426');
      g.beginPath(); g.moveTo(rx + Math.sin(a) * len, rz - Math.cos(a) * len);
      g.lineTo(rx + Math.sin(a + 0.35) * 5, rz - Math.cos(a + 0.35) * 5); g.lineTo(rx + Math.sin(a - 0.35) * 5, rz - Math.cos(a - 0.35) * 5); g.closePath(); g.fill();
    }
    g.font = 'bold 12px Galmuri11, monospace'; g.textAlign = 'center'; g.fillStyle = '#7a1f22'; g.fillText('N', rx, rz - 33);
    // 이중 테두리
    g.strokeStyle = '#6a5038'; g.lineWidth = 3; g.strokeRect(6, 6, W - 12, H - 12); g.lineWidth = 1; g.strokeRect(11, 11, W - 22, H - 22);
  }
  // 나
  const px = X(me.x), pz = Z(me.z);
  g.fillStyle = '#c0392b'; g.beginPath(); g.arc(px, pz, opts.mini ? 4 : Math.max(4, s * 0.7), 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#1c140f'; g.lineWidth = 2; g.stroke();
  g.beginPath(); g.moveTo(px, pz); g.lineTo(px + Math.sin(me.facing) * (opts.mini ? 9 : s * 1.8), pz + Math.cos(me.facing) * (opts.mini ? 9 : s * 1.8)); g.stroke();
}
function toggleMap() {
  const m = $('cw-map');
  m.hidden = !m.hidden;
  if (!m.hidden) { renderLegend(); drawMap($('cw-mapcanvas'), {}); }
}
function renderLegend() {
  const t = $('cw-legend');
  t.innerHTML = '';
  for (const d of doors) {
    const tr = document.createElement('tr');
    tr.innerHTML = `<th>${d.data.locked ? '🔒 ' : ''}${esc(d.data.name)}</th><td>🧙 ${d.data.occupancy}</td>`;
    tr.addEventListener('click', () => {
      highlight = highlight === d ? null : d;
      t.querySelectorAll('tr').forEach(x => x.classList.toggle('on', x === tr && highlight === d));
      drawMap($('cw-mapcanvas'), {});
    });
    t.appendChild(tr);
  }
  const ul = $('cw-secret-list');
  ul.innerHTML = '';
  const known = new Map(state.secrets.map(s => [s.key, s]));
  for (const k of ['CHAMBER', 'REQUIREMENT', 'TOILET_GHOST', 'PORTRAIT', 'BLACK_CAT', 'MOVING_STAIR', 'RESTRICTED_SECTION'].slice(0, state.totalSecrets)) {
    const s = known.get(k), li = document.createElement('li');
    if (s) li.textContent = `${s.emoji} ${s.label}`; else { li.textContent = '❔ 아직 못 찾은 비밀'; li.className = 'unknown'; }
    ul.appendChild(li);
  }
}

// ═════════════════ 8. 라벨 위치 · 루프 ═════════════════
const _v = new THREE.Vector3();
function project(v, el, maxDist = 18) {
  _v.copy(v).project(camera);
  const dist = Math.hypot(v.x - me.x, v.z - me.z);
  if (_v.z > 1 || dist > maxDist) { el.style.display = 'none'; return; }
  const r = container.getBoundingClientRect();
  el.style.display = '';
  el.style.left = ((_v.x + 1) / 2 * r.width) + 'px';
  el.style.top = ((1 - _v.y) / 2 * r.height) + 'px';
}
function resize() {
  const w = container.clientWidth, h = container.clientHeight;
  renderer.setSize(Math.max(1, Math.floor(w / PIXEL)), Math.max(1, Math.floor(h / PIXEL)), false);
  camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(container);

const clock = new THREE.Clock();
let lastArea = '', miniTick = 0;
function loop() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  updateStairs(t, dt);
  updateCamKeys(dt);
  updateMe(dt, t);
  checkPortals();
  placeCamera(dt);
  cutaway(me.x, me.z);
  for (const f of torchFlames) { const s = 0.8 + Math.abs(Math.sin(t * 8 + f.phase)) * 0.35 + Math.sin(t * 19 + f.phase * 3) * 0.08; f.flame.scale.set(1 - (s - 1) * 0.3, s, 1 - (s - 1) * 0.3); }
  updateLights(t, dt, me.x, me.z);
  for (const fn of [...animated]) fn(t, dt);
  updateOutdoor(t, dt); updateSpots(t, dt); updateBrew(dt, t); updateGame(dt, t); updateTreeOcclusion(dt);
  if (alchemyOpen()) keys.clear();
  checkTriggers(); checkRequirement(); updateNearDoor(); updateHover();
  const hideTags = inTower(me.x, me.z) || me.y > 0.5;      // 탑 안에서는 벽 너머 문 이름표를 숨긴다
  for (const d of doors) { if (hideTags) d.tag.style.display = 'none'; else project(d.top, d.tag); }
  project(new THREE.Vector3(me.x, me.y + 2.9 * AV, me.z), meTag, 99);
  for (const c of clickables) if (c.tag) project(c.pos, c.tag, 8);
  updatePrompt();
  updateKbTarget(t);
  const a = areaAt(me.x, me.z), name = a ? a.name : (lastArea || '복도');
  if (name !== lastArea) { lastArea = name; $('cw-area').textContent = name; showAreaBanner(name); }
  if ((miniTick += dt) > 0.1) { miniTick = 0; drawMap($('cw-minimap'), { mini: true }); }
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

/* 문·소품 위에 뜨는 [E] 안내 */
function updatePrompt() {
  let target = null, html = '';
  if (nearDoor && dismissed !== nearDoor && !entering) {
    const d = nearDoor.data;
    target = nearDoor.top.clone(); target.y -= 0.7;
    html = d.locked ? `<kbd>🔒</kbd><span>${esc(d.lockReason || '잠겨 있어요')}</span>`
      : `<kbd>E</kbd><span>${nearDoor.stairs ? '올라가기' : '들어가기'} · ${esc(d.name.replace(/^\p{Extended_Pictographic}\s*/u, ''))}</span><em>🧙${d.occupancy}</em><i class="or">또는 클릭</i>`;
  } else {
    const ia = interactPrompt();
    if (ia) { target = ia.target; html = ia.html; }
    if (!target) for (const ph of portalHits) {
      if (Math.abs(ph.mesh.position.y - 1.3 - me.y) < 1.5 && Math.hypot(ph.pos.x - me.x, ph.pos.z - me.z) < 2.6) { target = ph.mesh.position.clone(); target.y += 1.6; html = `<kbd>클릭</kbd><span>${ph.pos.z > 30 ? '7층 복도로 건너가기' : '대계단 탑 꼭대기로'}</span>`; break; }
    }
    if (!target) for (const c of clickables) {
      if (!c.hint) continue;
      if (Math.hypot(c.pos.x - me.x, c.pos.z - me.z) < 2.4) { target = c.pos.clone(); target.y += 0.5; html = `<kbd>클릭</kbd><span>${c.hint}</span>`; break; }
    }
  }
  if (!target) { prompt.hidden = true; return; }
  if (prompt.dataset.html !== html) { prompt.innerHTML = html; prompt.dataset.html = html; }
  prompt.hidden = false;
  $('cw-areabanner')?.classList.remove('on');   // 안내와 겹치지 않게 구역 이름은 접는다
  project(target, prompt, 99);
}
/* 새 구역에 들어가면 화면 위쪽에 이름이 잠깐 뜬다 */
let bannerTimer = null;
function showAreaBanner(name) {
  const el = $('cw-areabanner');
  if (!el || !built) return;
  el.textContent = name; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  clearTimeout(bannerTimer); bannerTimer = setTimeout(() => el.classList.remove('on'), 2200);
}

// ═════════════════ 9. 시작 ═════════════════
async function refresh() {
  try {
    const data = await api('GET', '/api/castle');
    for (const d of data.doors) {
      const door = doors.find(x => !x.stairs && x.data.roomId === d.roomId);
      if (door) { door.data = d; setDoorTag(door); }
    }
    const st = doors.find(x => x.stairs);
    if (st) { st.list = data.doors.filter(d => d.kind === 'ROOM' && d.theme === 'OBSERVATORY'); st.data = stairsData(st.list); setDoorTag(st); }
    state = { ...state, doors: data.doors, secrets: data.secrets, totalSecrets: data.totalSecrets };
    refreshSecretUi();
    if (nearDoor) renderDoorWin();
    if (!$('cw-map').hidden) renderLegend();
  } catch (e) { /* 다음에 다시 */ }
}
async function start() {
  let data;
  try { data = await api('GET', '/api/castle'); }
  catch (e) { $('castle-loading').textContent = '성 지도를 불러오지 못했어요: ' + e.message; return; }
  state = { doors: data.doors, secrets: data.secrets, totalSecrets: data.totalSecrets };
  data.secrets.forEach(s => found.add(s.key));
  const roomCount = data.doors.filter(d => d.kind === 'ROOM' && d.theme !== 'OBSERVATORY').length;
  buildLayout(roomCount);
  extraBlocks();
  const assign = placeDoors(data);
  buildFloor();
  buildWalls(doorTileSet);
  buildDecor();
  for (const [slot, d] of assign) makeDoor(slot, d);
  makeStairsDoor(obsRooms);
  buildPortalHits();
  decorateEmptyRoomSlots(assign.map(a => a[0]));
  decorateAllCorridors();
  finishKits();
  computeBbox();
  dust(bbox.x0, bbox.z0, bbox.x1, bbox.z1);
  // 이미 찾은 비밀의 소품 상태 맞추기
  for (const tr of triggers) if (found.has(tr.key)) { tr.done = true; tr.on(); }
  // 방에서 나왔으면 그 방 문 앞에서 시작
  let from = C.from;
  if (!from) { try { from = Number(sessionStorage.getItem('castle-from')) || null; } catch (e) { } }
  try { sessionStorage.removeItem('castle-from'); } catch (e) { }
  const back = from && (doors.find(d => !d.stairs && d.data.roomId === Number(from)) || doors.find(d => d.stairs && d.list.some(x => x.roomId === Number(from))));
  if (back) { me.x = back.front.x; me.z = back.front.z; me.facing = Math.atan2(back.slot.dx, back.slot.dz); dismissed = back; orbit.theta = Math.atan2(-back.slot.dx, -back.slot.dz); inputTheta = orbit.theta; }
  enlargeDoorHits();
  me.w = buildWizard(THREE, lookOf(ME), { shadows: false, house: ME.house, wand: (ME.look && ME.look.wand) || null });
  me.w.group.scale.setScalar(AV);
  scene.add(me.w.group);
  refreshSecretUi();
  $('castle-loading')?.remove();
  resize();
  loop();
  setInterval(refresh, 10000);
  built = true;
  window.__castle = { me, doors, slots, orbit, flights, kb: () => kbTarget, spots, stations, brew: () => brew, game: () => game, potBottles, moonState, caulScreen,   // 자동 테스트용 (화면 동작과는 상관없음)
    screenOf: (x, y, z) => { const v = new THREE.Vector3(x, y, z).project(camera), r = canvas.getBoundingClientRect(); return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height }; } };
}
start();
