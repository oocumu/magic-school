/* ════════════════════════════════════════════════════════════
   픽셀 3D 자습실 (Three.js) — 노크턴 v2
   - 낮은 해상도로 그린 뒤 크게 늘려서(pixelated) 도트 느낌을 낸다.
   - 내 캐릭터: WASD/방향키 또는 바닥 클릭으로 이동. 움직이는 방향을 바라봐서 얼굴이 보인다.
   - 다른 사람: room.js 가 보내는 'positions' 이벤트 위치로 부드럽게 따라간다.
   - 'presence' 이벤트로 아바타 추가/삭제, 집중(촛불 구슬)·자리비움(반투명) 표시.
   - 집중을 시작하면 가까운 빈 자리로 걸어가 앉는다.
   ════════════════════════════════════════════════════════════ */
import * as THREE from 'three';
import { buildWizard } from './wizard.js';

const container = document.getElementById('stage');
const R = window.ROOM || {};
const THEME = R.theme || 'LIBRARY';
const ME = R.meId;
const IS_HALL = THEME === 'GREAT_HALL';
const IS_LOUNGE = /_COMMON$/.test(THEME);   // 기숙사 휴게실
const IS_TOWER = THEME === 'OBSERVATORY';    // 별 관측탑 (지붕 없는 탑 꼭대기)
const IS_SECRET = THEME === 'SECRET_CHAMBER'; // 비밀의 방
const IS_REQ = THEME === 'REQUIREMENT';       // 필요의 방
const IS_LIB = THEME === 'GRAND_LIBRARY';     // 노크턴 대도서관 (2층 높이)
const PHI_MAX = IS_TOWER ? 1.45 : 1.3;      // 아래에서 올려다볼 수 있는 한계
const PIXEL = 3;                         // 클수록 도트가 굵어진다

// ───────── 렌더러 ─────────
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: false });
} catch (e) {
  const fb = document.getElementById('stage-fallback');
  if (fb) fb.style.display = 'grid';
  throw e;
}
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = !IS_HALL;
renderer.shadowMap.type = THREE.BasicShadowMap;
container.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(IS_HALL || IS_LIB ? 45 : IS_TOWER ? 50 : 40, 16 / 10, 0.1, 160);
// 카메라는 항상 "내 캐릭터"를 중심으로 돈다. 확대/축소는 거리(radius)만 바꾼다.
const ORBIT_DEFAULT = IS_HALL
  ? { theta: 0.12, phi: 0.95, radius: 18, min: 6, max: 40 }
  : IS_LOUNGE ? { theta: 0.22, phi: 1.0, radius: 15, min: 5, max: 28 }
  : IS_TOWER ? { theta: 0.16, phi: 1.2, radius: 15, min: 5, max: 26 }   // 낮게 잡아서 밤하늘이 보이게
  : IS_SECRET ? { theta: 0.08, phi: 1.22, radius: 13, min: 5, max: 26 }   // 낮게 잡아서 통로 끝 석상까지 보이게
  : IS_REQ ? { theta: 0.18, phi: 1.02, radius: 14, min: 5, max: 26 }
  : IS_LIB ? { theta: 0.14, phi: 1.04, radius: 16, min: 5, max: 32 }
  : { theta: 0.25, phi: 1.0, radius: 13, min: 5, max: 24 };
const orbit = { ...ORBIT_DEFAULT, tRadius: ORBIT_DEFAULT.radius, target: new THREE.Vector3(0, 1.2, IS_HALL ? 10 : 1) };
const CAM_Y = 1.2;                       // 캐릭터 발에서 이만큼 위를 바라본다

// ───────── 도우미 ─────────
const matCache = new Map();
function mat(color, opts = {}) {
  const key = color + JSON.stringify(opts);
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshLambertMaterial({ color, flatShading: true, ...opts }));
  return matCache.get(key);
}
function box(w, h, d, color, x = 0, y = 0, z = 0, parent = scene, opts) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof color === 'object' ? color : mat(color, opts));
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
function canvasTexture(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
function rand(seed) { let s = (seed * 48271 + 12345) % 2147483647 || 1; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; r(); r(); r(); return r; }   // 작은 시드도 고르게 퍼지도록 몇 번 버림
const rnd = rand(7 + (R.id || 1) * 31);

// 돌벽 텍스처: 크기가 제각각인 마름돌(ashlar). 돌마다 위·왼쪽은 밝게, 아래·오른쪽은 어둡게 칠해 입체감을 낸다.
function stoneTexture(base, rx, ry, seed = 99) {
  return canvasTexture(64, 64, (g) => {
    const r = rand(seed);
    const bc = new THREE.Color(base);
    g.fillStyle = bc.clone().offsetHSL(0, -0.05, -0.13).getStyle(); g.fillRect(0, 0, 64, 64);   // 줄눈
    const put = (x, y, w, h, style) => { g.fillStyle = style; for (const o of [-64, 0, 64]) g.fillRect(x + o, y, w, h); };
    for (let row = 0; row < 4; row++) {
      const y = row * 16, shift = Math.floor(r() * 64);
      let x = 0;
      while (x < 64) {
        let w = 14 + Math.floor(r() * 16);
        if (64 - x - w < 12) w = 64 - x;
        const X = x + shift;
        put(X + 1, y + 1, w - 1, 15, bc.clone().offsetHSL((r() - .5) * .02, (r() - .5) * .06, (r() - .5) * .1).getStyle());
        put(X + 1, y + 1, w - 2, 1, 'rgba(255,236,200,.20)');
        put(X + 1, y + 2, 1, 13, 'rgba(255,236,200,.10)');
        put(X + 1, y + 15, w - 1, 1, 'rgba(0,0,0,.28)');
        put(X + w - 1, y + 1, 1, 15, 'rgba(0,0,0,.18)');
        for (let i = 0; i < 7; i++) put(X + 2 + Math.floor(r() * (w - 3)), y + 2 + Math.floor(r() * 12), 1, 1, r() < .5 ? 'rgba(0,0,0,.14)' : 'rgba(255,240,210,.10)');
        if (r() < .25) { const cx = X + 3 + Math.floor(r() * (w - 6)), cy = y + 4 + Math.floor(r() * 6); for (let k = 0; k < 4; k++) put(cx + k, cy + (k >> 1), 1, 1, 'rgba(0,0,0,.3)'); }
        if (r() < .2) put(X + 1, y + 1, 2, 2, bc.clone().offsetHSL(0, 0, -0.1).getStyle());   // 모서리 깨짐
        x += w;
      }
    }
  }, [rx, ry]);
}
// 나무 마루 텍스처
function woodTexture(base, rx, ry) {
  return canvasTexture(32, 32, (g) => {
    const r = rand(13);
    for (let row = 0; row < 8; row++) {
      const c = new THREE.Color(base).offsetHSL(0, 0, (r() - 0.5) * 0.05);
      g.fillStyle = c.getStyle(); g.fillRect(0, row * 4, 32, 4);
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, row * 4 + 3, 32, 1);
      g.fillRect(Math.floor(r() * 32), row * 4, 1, 3);
      g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(Math.floor(r() * 30), row * 4 + 1, 3, 1);
    }
  }, [rx, ry]);
}
// 체크 돌바닥: 두 가지 색 돌판을 번갈아 깔되, 돌마다 모서리 빛·그림자와 결을 넣어 매끈한 석판처럼
function tileTexture(a, b, rx, ry) {
  return canvasTexture(32, 32, (g) => {
    const r = rand(a % 1000 + 7);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const base = new THREE.Color((i + j) % 2 ? a : b), x = i * 16, y = j * 16;
      g.fillStyle = base.clone().offsetHSL(0, 0, -0.035).getStyle(); g.fillRect(x, y, 16, 16);
      g.fillStyle = base.getStyle(); g.fillRect(x + 1, y + 1, 14, 14);
      for (let k = 0; k < 18; k++) { g.fillStyle = base.clone().offsetHSL(0, 0, (r() - .5) * .07).getStyle(); g.fillRect(x + 1 + Math.floor(r() * 14), y + 1 + Math.floor(r() * 14), 1 + Math.floor(r() * 3), 1); }
      g.fillStyle = 'rgba(255,240,215,.08)'; g.fillRect(x + 1, y + 1, 14, 1); g.fillRect(x + 1, y + 1, 1, 14);
      g.fillStyle = 'rgba(0,0,0,.13)'; g.fillRect(x + 1, y + 14, 14, 1); g.fillRect(x + 14, y + 1, 1, 14);
      if (r() < .4) { g.fillStyle = 'rgba(255,240,215,.08)'; g.fillRect(x + 4, y + 4, 3, 1); }
    }
  }, [rx, ry]);
}
// 뾰족 아치 스테인드글라스
function archGlassTexture(colors, lead = '#120c1e') {
  return canvasTexture(12, 24, (g, w, h) => {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const cx = Math.abs(x - (w - 1) / 2);
      if (y < 6 && cx > (y + 1) * 0.95) continue;
      g.fillStyle = (x % 4 === 0 || y % 5 === 0 || x === w - 1) ? lead : colors[(Math.floor(x / 4) + Math.floor(y / 5)) % colors.length];
      g.fillRect(x, y, 1, 1);
    }
  });
}
function archWindow(w, h, colors, x, y, z, ry, parent = scene) {
  const frame = new THREE.Group();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: archGlassTexture(colors), transparent: true, alphaTest: 0.5 }));
  frame.add(m);
  // 돌 창틀
  box(w + 0.3, 0.3, 0.3, 0x3a3440, 0, -h / 2 - 0.1, 0.05, frame);
  frame.position.set(x, y, z); frame.rotation.y = ry;
  parent.add(frame);
  return m;
}

// ───────── 석회암 고딕 재료와 장식 (v5) ─────────
// 따뜻한 석회암: 벽·기둥·아치·몰딩. 나무는 가구에만 쓴다.
const LIME = 0x8f7a5e, LIME_LIGHT = 0xa8916e, LIME_DARK = 0x5e4e3c, IRON = 0x2a2420;
// 돌 결 (작은 얼룩) — 기둥·몰딩·아치용
function grainTexture(base, seed = 3) {
  return canvasTexture(16, 16, (g) => {
    const r = rand(seed);
    g.fillStyle = hex(base); g.fillRect(0, 0, 16, 16);
    for (let i = 0; i < 46; i++) {
      g.fillStyle = new THREE.Color(base).offsetHSL(0, 0, (r() - .5) * .1).getStyle();
      g.fillRect(Math.floor(r() * 16), Math.floor(r() * 16), 1 + Math.floor(r() * 2), 1);
    }
  });
}
const stoneMatCache = new Map();
function stoneMat(base = LIME) {
  if (!stoneMatCache.has(base)) stoneMatCache.set(base, new THREE.MeshLambertMaterial({ map: grainTexture(base, base % 97), flatShading: true }));
  return stoneMatCache.get(base);
}
// 판석 바닥: 줄마다 어긋나게 놓인 크고 작은 돌판, 닳은 자국 (격자처럼 보이지 않게)
function flagstoneTexture(base, rx, ry, seed = 21) {
  return canvasTexture(64, 64, (g) => {
    const r = rand(seed), bc = new THREE.Color(base);
    g.fillStyle = bc.clone().offsetHSL(0, -0.04, -0.11).getStyle(); g.fillRect(0, 0, 64, 64);
    const put = (x, y, w, h, style) => { g.fillStyle = style; for (const o of [-64, 0, 64]) g.fillRect(x + o, y, w, h); };
    const rows = [12, 10, 14, 12, 16];
    let y = 0;
    for (let ri = 0; ri < rows.length; ri++) {
      const H = rows[ri], shift = Math.floor(r() * 64);
      let x = 0;
      while (x < 64) {
        let W = 12 + Math.floor(r() * 18);
        if (64 - x - W < 10) W = 64 - x;
        const X = x + shift;
        put(X + 1, y + 1, W - 1, H - 1, bc.clone().offsetHSL((r() - .5) * .03, (r() - .5) * .06, (r() - .5) * .08).getStyle());
        put(X + 1, y + 1, W - 2, 1, 'rgba(255,236,200,.10)');
        put(X + 1, y + H - 1, W - 1, 1, 'rgba(0,0,0,.16)');
        for (let k = 0; k < 8; k++) put(X + 2 + Math.floor(r() * (W - 3)), y + 2 + Math.floor(r() * (H - 3)), 1 + Math.floor(r() * 2), 1, r() < .5 ? 'rgba(0,0,0,.10)' : 'rgba(255,240,210,.07)');
        if (r() < .3) put(X + Math.floor(W / 2) - 3, y + Math.floor(H / 2) - 2, 6, 3, 'rgba(255,230,190,.06)');
        if (r() < .15) put(X + 2, y + 2, 2, 1, 'rgba(0,0,0,.25)');
        x += W;
      }
      y += H;
    }
  }, [rx, ry]);
}
// 고딕 벽난로: 석회암 틀 + 뾰족 아치 아궁이 + 조각 선반
function gothicFireplace(x, z, ry) {
  const g = new THREE.Group();
  const sm = stoneMat(LIME_LIGHT), sd = stoneMat(LIME);
  const b = T(x, 0, z, ry);
  for (const sx of [-1, 1]) { bbox(sm, 0.6, 2.4, 1.1, b, sx * 1.35, 1.2, 0.1); bcyl(sd, 0.18, 0.18, 2.2, 6, b, sx * 1.35, 1.2, 0.72); }
  archRib(sm, 2.7, 1.5, 0.5, 1.1, b.clone().multiply(T(0, 2.3, 0.1)), 5);
  bbox(sd, 3.6, 0.9, 1.0, b, 0, 3.35, 0.05);
  bbox(sm, 3.9, 0.22, 1.25, b, 0, 3.85, 0.12);
  bbox(sd, 2.8, 1.7, 0.7, b, 0, 4.8, -0.1);
  bbox(sm, 3.0, 0.15, 0.85, b, 0, 5.7, -0.05);
  bbox(stoneMat(0x1a120c), 2.2, 2.5, 0.5, b, 0, 1.25, -0.15);
  bbox(stoneMat(LIME_DARK), 3.2, 0.12, 1.5, b, 0, 0.06, 0.4);
  scene.add(g);
  const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = ry; scene.add(grp);
  box(1.4, 0.18, 0.35, 0x3a2416, 0, 0.2, 0.25, grp);
  for (let i = 0; i < 4; i++) {
    const f = box(0.32, 0.5 + (i % 2) * 0.25, 0.28, i % 2 ? 0xff9a2a : 0xffcf5a, -0.5 + i * 0.33, 0.55, 0.3, grp, { emissive: 0xff6a1a, emissiveIntensity: 1 });
    f.castShadow = false; flames.push({ f, phase: i * 1.7, big: true });
  }
  candle(-1.3, 4.0, 0.3, grp); candle(1.3, 4.0, 0.3, grp);
  box(1.0, 0.8, 0.08, 0x8a6a2a, 0, 4.75, 0.28, grp); box(0.8, 0.6, 0.09, 0x2f3a4a, 0, 4.75, 0.29, grp);   // 초상화
  const light = new THREE.PointLight(0xff8a3a, 20, 11, 1.6);
  const off = new THREE.Vector3(0, 1.2, 1.4).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
  light.position.set(x + off.x, off.y, z + off.z); scene.add(light);
  animated.push({ light, base: 20, flicker: true });
  const horiz = Math.abs(Math.sin(ry)) < 0.5;
  block(x, z, horiz ? 3.4 : 1.4, horiz ? 1.4 : 3.4);
}
// 방 밖: 어두운 돌바닥이 이어져서 방이 허공에 떠 보이지 않게
function outerGround(color, y = -0.42) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(140, 140), new THREE.MeshLambertMaterial({ map: flagstoneTexture(color, 30, 30, 5) }));
  m.rotation.x = -Math.PI / 2; m.position.y = y; m.receiveShadow = true; scene.add(m);
}
// 벽 아랫단의 조각 판넬: 뾰족 아치가 줄지어 새겨진 돌 (blind arcade)
function carvedPanelTexture(base, rx) {
  return canvasTexture(32, 32, (g) => {
    const bc = new THREE.Color(base);
    g.fillStyle = bc.getStyle(); g.fillRect(0, 0, 32, 32);
    const dark = bc.clone().offsetHSL(0, 0, -0.16).getStyle(), deep = bc.clone().offsetHSL(0, 0, -0.24).getStyle();
    for (const ox of [0, 16]) {
      for (let y = 4; y < 27; y++) for (let x = 3; x < 13; x++) {
        const cx = Math.abs(x - 7.5);
        if (y < 11 && cx > (y - 3) * 0.75) continue;
        g.fillStyle = x > 10 || y > 24 ? deep : dark; g.fillRect(ox + x, y, 1, 1);
      }
      g.fillStyle = 'rgba(255,236,200,.22)';
      for (let y = 4; y < 27; y++) { const half = y < 11 ? Math.max(0, Math.floor((y - 3) * 0.75)) : 5; g.fillRect(ox + 7 - half, y, 1, 1); }
      g.fillStyle = 'rgba(255,236,200,.18)'; g.fillRect(ox + 6, 13, 3, 3);       // 세잎 장식
      g.fillStyle = deep; g.fillRect(ox + 7, 14, 1, 1);
    }
    g.fillStyle = 'rgba(0,0,0,.3)'; g.fillRect(0, 28, 32, 1);
    g.fillStyle = 'rgba(255,236,200,.15)'; g.fillRect(0, 1, 32, 1); g.fillRect(0, 29, 32, 1);
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 0, 32, 1);
  }, [rx, 1]);
}
// 카펫: 테두리 + 가운데 마름모 무늬
function rugTexture(field, border, gold = '#c9a03a') {
  return canvasTexture(64, 48, (g, w, h) => {
    g.fillStyle = border; g.fillRect(0, 0, w, h);
    g.fillStyle = gold; g.fillRect(3, 3, w - 6, 1); g.fillRect(3, h - 4, w - 6, 1); g.fillRect(3, 3, 1, h - 6); g.fillRect(w - 4, 3, 1, h - 6);
    for (let x = 6; x < w - 6; x += 4) { g.fillRect(x, 1, 2, 1); g.fillRect(x, h - 2, 2, 1); }
    g.fillStyle = field; g.fillRect(6, 6, w - 12, h - 12);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const d = Math.abs(x - w / 2 + .5) / 1.4 + Math.abs(y - h / 2 + .5);
      if (d < 12 && d > 10.5) { g.fillStyle = gold; g.fillRect(x, y, 1, 1); }
      else if (d < 8) { g.fillStyle = d < 3 ? gold : border; g.fillRect(x, y, 1, 1); }
    }
    g.fillStyle = 'rgba(0,0,0,.12)'; for (let y = 6; y < h - 6; y += 2) g.fillRect(6, y, w - 12, 1);
    for (const [cx, cy] of [[10, 10], [w - 11, 10], [10, h - 11], [w - 11, h - 11]]) { g.fillStyle = gold; g.fillRect(cx - 1, cy, 3, 1); g.fillRect(cx, cy - 1, 1, 3); }
  });
}
function rug(w, d, x, z, field, border, ry = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshLambertMaterial({ map: rugTexture(field, border) }));
  m.rotation.x = -Math.PI / 2; m.rotation.z = ry; m.position.set(x, 0.035, z); m.receiveShadow = true;
  scene.add(m);
  return m;
}
// 두 갈래 창살 + 위쪽 둥근 장식이 있는 스테인드글라스
function traceryGlassTexture(colors, lead = '#140d10') {
  return canvasTexture(24, 48, (g, w, h) => {
    const inArch = (x, y, cx, half, top) => { const dx = Math.abs(x - cx); if (y < top) return false; const k = y - top; return k >= half ? dx <= half : dx <= half - (half - k) * (half - k) / half * 0.9; };
    const r = rand(colors.length * 7 + 3);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!inArch(x, y, 11.5, 11.5, 0)) continue;
      const inL = inArch(x, y, 6, 4.5, 17), inR = inArch(x, y, 17, 4.5, 17);
      const ring = Math.hypot(x - 11.5, y - 10.5);
      let c;
      if (!inArch(x, y, 11.5, 10.5, 1)) c = lead;
      else if (ring < 4.6 && ring > 3.6) c = lead;
      else if (ring <= 3.6) c = ring < 1.2 ? '#f3dfa0' : colors[(Math.floor(Math.atan2(y - 10.5, x - 11.5) * 1.3) + 9) % colors.length];
      else if (inL || inR) c = ((y - 17) % 6 === 0 || (inL ? x === 6 : x === 17)) ? lead : colors[(Math.floor(y / 6) + (inL ? 0 : 2)) % colors.length];
      else if (y > 16) c = lead;
      else c = (x + y) % 5 === 0 ? lead : colors[(x + 3) % colors.length];
      g.fillStyle = c; g.fillRect(x, y, 1, 1);
      if (c !== lead && r() < .08) { g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x, y, 1, 1); }
    }
  });
}

// ── 지오메트리 묶음: 같은 재료의 조각을 한 메쉬로 합쳐 그리기 횟수를 줄인다 ──
const batches = new Map();
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
function T(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
  return new THREE.Matrix4().compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s);
}
function batchAdd(material, geo, matrix) {
  if (!batches.has(material)) batches.set(material, []);
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.applyMatrix4(matrix);
  batches.get(material).push(g);
}
function flushBatches(parent = scene) {
  for (const [material, list] of batches) {
    let n = 0; for (const g of list) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
    let o = 0;
    for (const g of list) {
      pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3);
      if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
      o += g.attributes.position.count; g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const m = new THREE.Mesh(geo, material);
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m);
  }
  batches.clear();
}
// 상자 하나를 묶음에 넣기 (base 행렬 기준 상대 위치)
function bbox(material, w, h, d, base, x, y, z, ry = 0, rz = 0) {
  batchAdd(material, new THREE.BoxGeometry(w, h, d), base.clone().multiply(T(x, y, z, ry, 0, rz)));
}
function bcyl(material, rt, rb, h, seg, base, x, y, z) {
  batchAdd(material, new THREE.CylinderGeometry(rt, rb, h, seg), base.clone().multiply(T(x, y, z)));
}
// 뾰족 아치 곡선 점들 (span 너비, rise 높이). rise 가 너비 절반보다 낮으면 완만한 활 모양
function archPoints(span, rise, n = 7) {
  const s = span / 2, pts = [];
  if (rise >= s) {
    const rr = (rise * rise + s * s) / (2 * s), c = rr - s, a1 = Math.acos(-c / rr);
    for (let i = 0; i <= n; i++) { const a = Math.PI + (a1 - Math.PI) * i / n; pts.push([c + rr * Math.cos(a), rr * Math.sin(a)]); }
    for (let i = n - 1; i >= 0; i--) { const a = Math.PI + (a1 - Math.PI) * i / n; pts.push([-(c + rr * Math.cos(a)), rr * Math.sin(a)]); }
  } else {
    const rr = (rise * rise + s * s) / (2 * rise), cy = rise - rr, a0 = Math.atan2(-cy, -s);
    for (let i = 0; i <= n * 2; i++) { const a = a0 + (Math.PI - 2 * a0) * (1 - i / (n * 2)); pts.push([rr * Math.cos(a), cy + rr * Math.sin(a)]); }
  }
  return pts;
}
// 아치 몰딩(갈비뼈)을 작은 상자 조각들로 이어 붙인다 → 도트 느낌이 살아 있는 곡선
function archRib(material, span, rise, thick, depth, base, n = 7) {
  const pts = archPoints(span, rise, n);
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
    const len = Math.hypot(x2 - x1, y2 - y1);
    bbox(material, len + thick * 0.6, thick, depth, base, (x1 + x2) / 2, (y1 + y2) / 2, 0, 0, Math.atan2(y2 - y1, x2 - x1));
  }
}
// 묶음 기둥: 굵은 몸통 + 가는 기둥 4개 + 받침 + 주두(柱頭)
function clusterColumn(material, x, z, h, s = 1, ry = 0) {
  const b = T(x, 0, z, ry), shaftH = h - 1.45;
  bbox(material, 1.15 * s, 0.5, 1.15 * s, b, 0, 0.25, 0);
  bcyl(material, 0.55 * s, 0.62 * s, 0.3, 8, b, 0, 0.65, 0);
  bcyl(material, 0.3 * s, 0.3 * s, shaftH, 8, b, 0, 0.8 + shaftH / 2, 0);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + k * Math.PI / 2;
    bcyl(material, 0.13 * s, 0.13 * s, shaftH, 6, b, Math.cos(a) * 0.34 * s, 0.8 + shaftH / 2, Math.sin(a) * 0.34 * s);
  }
  bcyl(material, 0.62 * s, 0.4 * s, 0.42, 8, b, 0, h - 0.58, 0);
  bbox(material, 1.25 * s, 0.24, 1.25 * s, b, 0, h - 0.24, 0);
  bcyl(material, 0.5 * s, 0.5 * s, 0.1, 8, b, 0, 0.8 + shaftH * 0.62, 0);   // 가운데 띠
}
// 아치형 창: 창틀(측면 깊이) + 아치 몰딩 + 창턱 + 비스듬히 떨어지는 빛줄기
function lancetWindow(w, h, colors, x, y, z, ry, opts = {}) {
  const frame = new THREE.Group();
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: traceryGlassTexture(colors), transparent: true, alphaTest: 0.5 }));
  glass.position.z = -0.06; frame.add(glass);
  frame.position.set(x, y, z); frame.rotation.y = ry;
  scene.add(frame);
  const base = T(x, y, z, ry), sm = stoneMat(opts.stone || LIME_LIGHT);
  const archTop = h / 2 - w / 2 * 1.0;          // 직선 부분이 끝나는 높이 (창 중심 기준)
  for (const sx of [-1, 1]) bbox(sm, 0.22, archTop + h / 2, 0.36, base, sx * (w / 2 + 0.08), (archTop - h / 2) / 2, 0.02);
  archRib(sm, w + 0.16, w * 0.62, 0.22, 0.36, base.clone().multiply(T(0, archTop, 0.02)), 5);
  archRib(stoneMat(opts.dark || LIME_DARK), w + 0.6, w * 0.8, 0.16, 0.24, base.clone().multiply(T(0, archTop - 0.05, -0.05)), 5);  // 바깥 테 (hood mould)
  bbox(sm, w + 0.6, 0.18, 0.5, base, 0, -h / 2 - 0.06, 0.1);
  bbox(sm, w * 0.5, 0.14, 0.3, base, 0, -h / 2 - 0.22, 0.05);
  if (opts.shaft !== false) lightShaft(x, y + h * 0.15, z, ry, w * 0.8, opts.shaftLen || h * 1.4, opts.shaftColor || 0xffd8a0, opts.shaftTilt);
  return glass;
}
const shafts = [];
function lightShaft(x, y, z, ry, w, len, color, tilt = 0.6) {
  const geo = new THREE.PlaneGeometry(w, len); geo.translate(0, -len / 2, 0);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; m.rotation.x = -tilt; m.position.z = 0.1;
  g.add(m); scene.add(g);
  const ph = rnd() * 6;
  animated.push({ fn: (t) => { m.material.opacity = 0.055 + Math.sin(t * 0.4 + ph) * 0.02; } });
  shafts.push(m);
}
// 쇠 샹들리에: 고리 두 개 + 사슬 + 초
function ironChandelier(x, y, z, r = 1.1, n = 6, parent = scene) {
  const g = new THREE.Group();
  const iron = mat(IRON);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.06, 4, 16), iron); ring.rotation.x = Math.PI / 2; g.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(r * 0.45, 0.05, 4, 10), iron); ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.45; g.add(ring2);
  for (let k = 0; k < 3; k++) {
    const a = k * Math.PI * 2 / 3, ch = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.9, 0.04), iron);
    ch.position.set(Math.cos(a) * r * 0.5, 0.9, Math.sin(a) * r * 0.5); ch.rotation.z = Math.cos(a) * 0.5; ch.rotation.x = -Math.sin(a) * 0.5; g.add(ch);
  }
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.4, 6), mat(0x8a6a2a)); fin.position.y = -0.25; fin.rotation.x = Math.PI; g.add(fin);
  for (let k = 0; k < n; k++) { const a = k * Math.PI * 2 / n; candle(Math.cos(a) * r, 0.22, Math.sin(a) * r, g, 0.85); }
  for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3 + 0.5; candle(Math.cos(a) * r * 0.45, 0.66, Math.sin(a) * r * 0.45, g, 0.7); }
  g.position.set(x, y, z); parent.add(g);
  const ph = rnd() * 6;
  animated.push({ fn: (t) => { g.rotation.z = Math.sin(t * 0.7 + ph) * 0.015; g.rotation.y += 0.0008; } });
  return g;
}
// 돌 받침 위 쇠 화로
function brazier(x, z, s = 1, withLight = false) {
  const g = new THREE.Group();
  const sm = stoneMat(LIME), iron = mat(IRON);
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 0.3, 8), sm); b.position.y = 0.15; g.add(b);
  const st = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.0, 6), sm); st.position.y = 0.8; g.add(st);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.3, 0.42, 8), iron); bowl.position.y = 1.5; g.add(bowl);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.05, 4, 8), mat(0x6a5030)); rim.rotation.x = Math.PI / 2; rim.position.y = 1.72; g.add(rim);
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.06), iron); leg.position.set(Math.cos(a) * 0.45, 1.45, Math.sin(a) * 0.45); leg.rotation.z = Math.cos(a) * 0.4; leg.rotation.x = -Math.sin(a) * 0.4; g.add(leg); }
  const coal = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.12, 0.8), new THREE.MeshBasicMaterial({ color: 0xa33a14 })); coal.position.y = 1.7; coal.rotation.y = 0.4; g.add(coal);
  for (let k = 0; k < 4; k++) {
    const f = box(0.26, 0.4 + (k % 2) * 0.2, 0.26, k % 2 ? 0xff9a2a : 0xffcf5a, Math.cos(k * 1.7) * 0.22, 1.95, Math.sin(k * 1.7) * 0.22, g, { emissive: 0xff6a1a, emissiveIntensity: 1 });
    f.castShadow = false; flames.push({ f, phase: k * 1.6, big: true });
  }
  for (const m of g.children) { m.castShadow = true; }
  g.position.set(x, 0, z); g.scale.setScalar(s); scene.add(g);
  block(x, z, 0.9 * s, 0.9 * s, 0.1);
  if (withLight) {
    const l = new THREE.PointLight(0xff8a3a, 12 * s, 9 * s, 1.6); l.position.set(x, 2.4 * s, z); scene.add(l);
    animated.push({ light: l, base: 12 * s, flicker: true });
  }
  return g;
}
// 벽 위 처마 몰딩 + 아랫단 조각 판넬
function wallTrim(len, x, z, ry, wallH, panelH = 1.3) {
  const base = T(x, 0, z, ry);
  bbox(stoneMat(LIME_LIGHT), len, 0.3, 0.5, base, 0, wallH - 0.15, 0.15);
  bbox(stoneMat(LIME), len, 0.2, 0.35, base, 0, wallH - 0.42, 0.1);
  bbox(stoneMat(LIME_LIGHT), len, 0.18, 0.3, base, 0, panelH + 0.09, 0.08);
  const p = new THREE.Mesh(new THREE.PlaneGeometry(len, panelH), new THREE.MeshLambertMaterial({ map: carvedPanelTexture(LIME, Math.max(1, Math.round(len / 1.6))) }));
  p.position.set(0, panelH / 2, 0.02); const pg = new THREE.Group(); pg.position.set(x, 0, z); pg.rotation.y = ry; pg.add(p); p.receiveShadow = true; scene.add(pg);
}

// ───────── 장면 공통 상태 ─────────
const bounds = { minX: -7, maxX: 7, minZ: -7, maxZ: 7 };
const obstacles = [];                    // 걸을 수 없는 곳 {minX,maxX,minZ,maxZ}
const seats = [];                        // {x, z, facing, taken}
const flames = [];                       // 깜빡이는 불꽃 메쉬
const animated = [];                     // 매 프레임 움직이는 것
let floorMesh;

function block(x, z, w, d, pad = 0.25) {
  obstacles.push({ minX: x - w / 2 - pad, maxX: x + w / 2 + pad, minZ: z - d / 2 - pad, maxZ: z + d / 2 + pad });
}
function blocked(x, z) {
  if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) return true;
  if (bounds.r && Math.hypot(x, z) > bounds.r) return true;     // 둥근 탑은 원 밖으로 못 나감
  for (const o of obstacles) if (x > o.minX && x < o.maxX && z > o.minZ && z < o.maxZ) return true;
  return false;
}
function candle(x, y, z, parent = scene, s = 1) {
  const g = new THREE.Group();
  box(0.16 * s, 0.4 * s, 0.16 * s, 0xe8dcc0, 0, 0, 0, g);
  const f = box(0.1 * s, 0.16 * s, 0.1 * s, 0xffcf5a, 0, 0.29 * s, 0, g, { emissive: 0xff8a2a, emissiveIntensity: 1 });
  f.castShadow = false;
  g.position.set(x, y, z);
  parent.add(g);
  flames.push({ f, phase: rnd() * 6 });
  return g;
}
function torch(x, y, z, ry) {
  const g = new THREE.Group();
  box(0.14, 0.6, 0.14, 0x3a2416, 0, 0, 0.15, g);
  box(0.3, 0.12, 0.3, 0x5a5048, 0, 0.3, 0.15, g);
  const f = box(0.22, 0.3, 0.22, 0xffb03a, 0, 0.5, 0.15, g, { emissive: 0xff7a1a, emissiveIntensity: 1 });
  f.castShadow = false;
  g.position.set(x, y, z); g.rotation.y = ry;
  scene.add(g);
  flames.push({ f, phase: rnd() * 6, big: true });
}
function floatingCandles(n, area, yMin, yMax) {
  for (let i = 0; i < n; i++) {
    const c = candle((rnd() - .5) * area[0], yMin + rnd() * (yMax - yMin), (rnd() - .5) * area[1] + (area[2] || 0));
    animated.push({ obj: c, base: c.position.y, phase: rnd() * 6, float: true });
  }
}
function bookshelf(x, z, ry, w = 3, h = 4.4) {
  // 책장 하나에 책이 수십 권이라, 같은 색끼리 묶어서 그린다 (flushBatches 때 한 번에)
  const b = T(x, 0, z, ry);
  const dark = mat(0x24160c), mid = mat(0x3a2416), deep = mat(0x2a180e), trim = mat(0x4a2e1c);
  bbox(dark, w, h, 0.1, b, 0, h / 2, -0.4);                         // 뒤판
  for (const sx of [-1, 1]) bbox(mid, 0.14, h, 0.9, b, sx * (w / 2 - 0.07), h / 2, 0);   // 옆판
  bbox(deep, w + 0.3, 0.16, 1.05, b, 0, h + 0.08, 0.02);            // 위 몰딩
  bbox(trim, w + 0.1, 0.12, 0.95, b, 0, h - 0.08, 0);
  bbox(deep, w + 0.1, 0.3, 0.95, b, 0, 0.15, 0);                    // 아래 받침
  bbox(mat(0xb08a3a), 0.28, 0.32, 0.08, b, 0, h - 0.35, 0.46);      // 금속 이름표
  const colors = [0x6a2a35, 0x2f4a3a, 0x3a3f6b, 0x7a5a2a, 0x4a2f4a, 0x5a3a22, 0x8a7a5a];
  const shelves = Math.floor(h / 1.05);
  for (let s = 0; s < shelves; s++) {
    bbox(dark, w - 0.2, 0.1, 0.8, b, 0, 0.35 + s * 1.05, 0.05);
    let bx = -w / 2 + 0.2;
    while (bx < w / 2 - 0.25) {
      const bw = 0.14 + rnd() * 0.12, bh = 0.5 + rnd() * 0.35;
      bbox(mat(colors[Math.floor(rnd() * colors.length)]), bw, bh, 0.6, b, bx + bw / 2, 0.4 + s * 1.05 + bh / 2, 0.1, 0, rnd() < 0.12 ? 0.2 : 0);
      bx += bw + 0.02;
    }
  }
  const horiz = Math.abs(Math.sin(ry)) < 0.5;
  block(x, z, horiz ? w : 1, horiz ? 1 : w);
}
function fireplace(x, z, ry, s = 1) {
  const g = new THREE.Group();
  box(3.2, 3, 1.2, 0x4a4248, 0, 1.5, 0, g);
  box(3.6, 0.3, 1.4, 0x3a3238, 0, 3.1, 0.05, g);
  box(2, 1.6, 0.6, 0x120a08, 0, 0.9, 0.35, g);
  box(1.4, 0.2, 0.4, 0x3a2416, 0, 0.25, 0.45, g);
  for (let i = 0; i < 3; i++) {
    const f = box(0.35, 0.5 + i * 0.15, 0.3, i % 2 ? 0xff9a2a : 0xffcf5a, -0.4 + i * 0.4, 0.55, 0.5, g, { emissive: 0xff6a1a, emissiveIntensity: 1 });
    f.castShadow = false;
    flames.push({ f, phase: i * 2, big: true });
  }
  candle(-1.2, 3.45, 0.2, g); candle(1.2, 3.45, 0.2, g);
  box(0.5, 0.6, 0.3, 0x2f4a3a, 0, 3.55, 0.1, g);    // 벽난로 위 작은 액자
  g.position.set(x, 0, z); g.rotation.y = ry; g.scale.setScalar(s);
  scene.add(g);
  const light = new THREE.PointLight(0xff8a3a, 22 * s, 12 * s, 1.6);
  const off = new THREE.Vector3(0, 1.2 * s, 1.4 * s).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
  light.position.set(x + off.x, off.y, z + off.z);
  scene.add(light);
  animated.push({ light, base: 22 * s, flicker: true });
  const horiz = Math.abs(Math.sin(ry)) < 0.5;
  block(x, z, (horiz ? 3.2 : 1.4) * s, (horiz ? 1.4 : 3.2) * s);
}
function banner(color, x, y, z, ry, w = 1.4, h = 3.2) {
  const tex = canvasTexture(8, 18, (g) => {
    g.fillStyle = color; g.fillRect(0, 0, 8, 16);
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 0, 1, 16); g.fillRect(7, 0, 1, 16);
    g.fillStyle = '#d8b45a'; g.fillRect(0, 1, 8, 1); g.fillRect(3, 6, 2, 4); g.fillRect(2, 7, 4, 2);
    g.fillStyle = color; for (let i = 0; i < 8; i++) if (i % 4 < 2) g.fillRect(i, 16, 1, 2); else g.fillRect(i, 16, 1, 1);
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide }));
  m.position.set(x, y, z); m.rotation.y = ry;
  scene.add(m);
  box(w + 0.3, 0.08, 0.08, 0x8a6a2a, x, y + h / 2 + 0.05, z, scene);
  animated.push({ obj: m, sway: true, phase: rnd() * 6 });
}
function plant(x, z, s = 1) {
  // 둥근 토기 화분 + 각진 잎 덩어리 (정이십면체) → 블록처럼 보이지 않게
  const b = T(x, 0, z).multiply(new THREE.Matrix4().makeScale(s, s, s));
  const pot = mat(0x7a4228), potDark = mat(0x4a2816);
  bcyl(pot, 0.42, 0.3, 0.62, 8, b, 0, 0.31, 0);
  bcyl(potDark, 0.47, 0.47, 0.12, 8, b, 0, 0.64, 0);
  bcyl(mat(0x2a1a10), 0.38, 0.38, 0.04, 8, b, 0, 0.69, 0);
  const leaves = [mat(0x2f5a3a), mat(0x3a6a44), mat(0x4a7a4a), mat(0x5a8a50)];
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, rr = i === 0 ? 0 : 0.18 + rnd() * 0.25, sz = 0.26 + rnd() * 0.16;
    batchAdd(leaves[i % 4], new THREE.IcosahedronGeometry(sz, 0), b.clone().multiply(T(Math.cos(a) * rr, 0.9 + i * 0.16 + rnd() * 0.1, Math.sin(a) * rr, rnd() * 3, rnd() * 3)));
  }
  for (let i = 0; i < 3; i++) bbox(mat(0x2a4a2a), 0.05, 0.5, 0.05, b, (i - 1) * 0.12, 0.9, 0, 0, (i - 1) * 0.3);   // 줄기
  block(x, z, 0.8 * s, 0.8 * s, 0.1);
}

// ───────── 작은 자습실 (도서관/온실/관측탑/물약실) ─────────
const SMALL = {
  LIBRARY:     { wall: 0x4a4250, floor: 0x5a3a24, fog: 0x0e0a14, rug: [0x5a1e28, 0x7a2a35], glass: ['#7a2a35', '#c99a3a', '#3a4f7a', '#3f6a4a'], light: 0xffb060 },
  GREENHOUSE:  { wall: 0x3e4a40, floor: 0x5a4a32, fog: 0x0a120c, rug: [0x2a4a32, 0x3a5a3a], glass: ['#5a8a5a', '#c9b05a', '#4a7a6a', '#7a9a4a'], light: 0xffc070 },
  OBSERVATORY: { wall: 0x34344c, floor: 0x2e2c40, fog: 0x06060f, rug: [0x22264a, 0x30366a], glass: ['#3a4f8a', '#6a5a9a', '#c9b05a', '#2a3a6a'], light: 0xc0b0ff },
  POTION:      { wall: 0x34382e, floor: 0x2e2a26, fog: 0x080a06, rug: [0x2a3a22, 0x3a4a2a], glass: ['#4a7a3a', '#7a4a7a', '#a3455e', '#c9a03a'], light: 0xe0d890 },
};

function buildSmallRoom() {
  const P = SMALL[THEME] || SMALL.LIBRARY;
  const SIZE = 16, HALF = 8, WALL_H = 7.5;
  Object.assign(bounds, { minX: -HALF + 0.8, maxX: HALF - 0.8, minZ: -HALF + 0.8, maxZ: HALF - 0.6 });
  scene.background = new THREE.Color(P.fog);
  scene.fog = new THREE.Fog(P.fog, 26, 44);

  scene.add(new THREE.HemisphereLight(0x9a8ab0, 0x1a1008, 0.75));
  const moon = new THREE.DirectionalLight(0xb0b8e0, 0.7);
  moon.position.set(6, 14, 8); moon.castShadow = true;
  moon.shadow.mapSize.set(512, 512);
  Object.assign(moon.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12 });
  scene.add(moon);
  const warm = new THREE.PointLight(P.light, 26, 18, 1.5);
  warm.position.set(0, 5.5, 0);
  scene.add(warm);
  animated.push({ light: warm, base: 26, flicker: true });

  // 판석 바닥 (테마마다 돌 색만 조금 다르게)
  const FLOOR = { LIBRARY: 0x6a5a48, GREENHOUSE: 0x6a6450, OBSERVATORY: 0x4a4658, POTION: 0x4e4a40 };
  floorMesh = new THREE.Mesh(new THREE.BoxGeometry(SIZE, 0.4, SIZE), new THREE.MeshLambertMaterial({ map: flagstoneTexture(FLOOR[THEME] || 0x6a5a48, 4, 4, 21 + THEME.length) }));
  floorMesh.position.y = -0.2; floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  // 무늬 카펫
  rug(8.6, 6.6, 0, 1, hex(P.rug[1]), hex(P.rug[0]));
  // 앞쪽 돌계단 + 방 밖 바닥
  box(SIZE + 0.6, 0.3, 0.6, stoneMat(LIME_DARK), 0, -0.3, HALF + 0.3);
  outerGround(new THREE.Color(P.fog).lerp(new THREE.Color(0x3a3028), 0.4).getHex());

  // 석회암 마름돌 벽 (테마 색을 살짝 섞은 따뜻한 돌)
  const wallBase = new THREE.Color(LIME).lerp(new THREE.Color(P.wall), 0.28).getHex();
  const stone = new THREE.MeshLambertMaterial({ map: stoneTexture(wallBase, 5, 2.5, 99) });
  const stoneSide = new THREE.MeshLambertMaterial({ map: stoneTexture(wallBase, 5, 2.5, 57) });
  box(SIZE, WALL_H, 0.6, stone, 0, WALL_H / 2, -HALF);
  box(0.6, WALL_H, SIZE, stoneSide, -HALF, WALL_H / 2, 0);
  box(0.6, WALL_H, SIZE, stoneSide, HALF, WALL_H / 2, 0);
  // 아랫단 조각 판넬 + 위 처마 몰딩
  wallTrim(SIZE - 0.6, 0, -HALF + 0.3, 0, WALL_H);
  wallTrim(SIZE - 0.6, -HALF + 0.3, 0.3, Math.PI / 2, WALL_H);
  wallTrim(SIZE - 0.6, HALF - 0.3, 0.3, -Math.PI / 2, WALL_H);
  // 묶음 기둥 + 기둥 사이 뾰족 아치 (벽에 새긴 아케이드)
  const colM = stoneMat(LIME_LIGHT);
  // 벽난로·책장·선반이 놓이는 자리는 기둥을 비운다
  const skipCol = { LIBRARY: ['L0', 'R0', 'B-5.2', 'B5.2'], POTION: ['L0', 'B-5.2'] }[THEME] || [];
  for (const z of [-5.2, 0, 5.2]) {
    if (!skipCol.includes('L' + z)) clusterColumn(colM, -HALF + 0.55, z, WALL_H, 0.8);
    if (!skipCol.includes('R' + z)) clusterColumn(colM, HALF - 0.55, z, WALL_H, 0.8);
  }
  for (const x of [-5.2, 5.2]) if (!skipCol.includes('B' + x)) clusterColumn(colM, x, -HALF + 0.55, WALL_H, 0.8);
  clusterColumn(colM, -HALF + 0.55, -HALF + 0.55, WALL_H, 0.9); clusterColumn(colM, HALF - 0.55, -HALF + 0.55, WALL_H, 0.9);
  const archM = stoneMat(LIME);
  for (const zc of [-2.6, 2.6]) {
    archRib(archM, 4.4, 2.3, 0.26, 0.4, T(-HALF + 0.42, WALL_H - 3.1, zc, Math.PI / 2));
    archRib(archM, 4.4, 2.3, 0.26, 0.4, T(HALF - 0.42, WALL_H - 3.1, zc, -Math.PI / 2));
  }
  // 창문: 뒤 벽 2개 (창살·빛줄기) + 장미창
  lancetWindow(2.0, 4.2, P.glass, -2.6, 4.0, -HALF + 0.42, 0, { shaftLen: 6, shaftColor: new THREE.Color(P.light).lerp(new THREE.Color(0xffe0b0), 0.6).getHex() });
  lancetWindow(2.0, 4.2, P.glass, 2.6, 4.0, -HALF + 0.42, 0, { shaftLen: 6, shaftColor: new THREE.Color(P.light).lerp(new THREE.Color(0xffe0b0), 0.6).getHex() });
  const roseTex = canvasTexture(31, 31, (g) => {
    for (let y = 0; y < 31; y++) for (let x = 0; x < 31; x++) {
      const dx = x - 15, dy = y - 15, r = Math.sqrt(dx * dx + dy * dy);
      if (r > 15.2) continue;
      const ang = Math.atan2(dy, dx) + Math.PI, a = Math.floor(ang / (Math.PI / 6));
      const spoke = Math.abs(((ang / (Math.PI / 6)) % 1) - 0.5) > 0.42;
      let c = r > 13.8 || (r > 9.5 && r < 10.6) || (r > 3.2 && r < 4.2) || (spoke && r > 4) ? '#140d10' : r < 3.2 ? '#f3dfa0' : P.glass[(a + (r > 10 ? 1 : 0)) % P.glass.length];
      g.fillStyle = c; g.fillRect(x, y, 1, 1);
    }
  });
  const rose = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.5), new THREE.MeshBasicMaterial({ map: roseTex, transparent: true, alphaTest: 0.5 }));
  rose.position.set(0, 5.9, -HALF + 0.32);
  scene.add(rose);
  { const ringPts = 16, rb = T(0, 5.9, -HALF + 0.4);
    for (let i = 0; i < ringPts; i++) { const a = i / ringPts * Math.PI * 2; bbox(stoneMat(LIME_LIGHT), 0.55, 0.22, 0.3, rb, Math.cos(a) * 1.32, Math.sin(a) * 1.32, 0, 0, a + Math.PI / 2); } }
  // 쇠 샹들리에
  ironChandelier(0, 5.4, 1, 1.2, 8);

  // 벽 촛대(횃불)
  torch(-HALF + 0.35, 3.4, -2.6, Math.PI / 2);
  torch(HALF - 0.35, 3.4, -2.6, -Math.PI / 2);
  torch(-HALF + 0.35, 3.4, 2.6, Math.PI / 2);
  torch(HALF - 0.35, 3.4, 2.6, -Math.PI / 2);

  // 테마 소품
  if (THEME === 'LIBRARY') {
    bookshelf(-5.4, -HALF + 1, 0); bookshelf(5.4, -HALF + 1, 0);
    bookshelf(HALF - 1, 0, -Math.PI / 2, 3.6);
    gothicFireplace(-HALF + 0.85, 0, Math.PI / 2);
    // 안락의자
    const ch = new THREE.Group();
    for (const [dx, dz] of [[-.5, -.45], [.5, -.45], [-.5, .45], [.5, .45]]) box(0.1, 0.25, 0.1, 0x2a180e, dx, 0.12, dz, ch);
    box(1.2, 0.3, 1.1, 0x4a1218, 0, 0.38, 0, ch);
    box(0.9, 0.18, 0.85, 0x7a2430, 0, 0.6, 0.08, ch);                       // 방석
    box(1.15, 1.05, 0.28, 0x6a1e28, 0, 1.0, -0.45, ch); box(0.9, 0.2, 0.3, 0x7a2430, 0, 1.55, -0.45, ch);
    for (const sx of [-1, 1]) {
      box(0.24, 0.45, 1.1, 0x5a1820, sx * 0.56, 0.72, 0, ch);
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 1.12, 6), mat(0x6a1e28)); roll.rotation.x = Math.PI / 2; roll.position.set(sx * 0.56, 0.98, 0); roll.castShadow = true; ch.add(roll);
    }
    for (let i = 0; i < 5; i++) box(0.05, 0.05, 0.05, 0xc9a03a, -0.4 + i * 0.2, 1.53, -0.29, ch);   // 금 장식 못
    ch.position.set(-5.2, 0, 4.6); ch.rotation.y = 2.4; scene.add(ch); block(-5.2, 4.6, 1.4, 1.4);
  } else if (THEME === 'GREENHOUSE') {
    for (const [x, z, s] of [[-6, -6, 1.3], [-4.2, -6.2, 1], [6, -6, 1.2], [-6.3, 3.5, 1.1], [-6.3, 5.8, 1.4], [4.3, -6.2, .9], [6.3, 5.6, 1.2]]) plant(x, z, s);
    // 작업대 + 화분
    box(4, 0.2, 1.2, 0x4a2e1c, 5.6, 1.1, 1, scene); box(4, 1, 1, 0x3a2416, 5.6, 0.5, 1); block(5.6, 1, 1.2, 4);
    for (let i = 0; i < 4; i++) { box(0.4, 0.4, 0.4, 0x6a3a22, 5.6, 1.4, -0.4 + i * 0.9); box(0.3, 0.4, 0.3, 0x3a6a44, 5.6, 1.8, -0.4 + i * 0.9); }
    // 덩굴
    // 처마에서 늘어진 덩굴: 작은 잎 덩어리를 줄줄이
    const vine = (x, z, len) => { for (let k = 0; k < len; k++) batchAdd(mat(k % 3 ? 0x2f5a3a : 0x4a7a4a), new THREE.IcosahedronGeometry(0.16 + rnd() * 0.08, 0), T(x + Math.sin(k * 1.3) * 0.12, WALL_H - 0.5 - k * 0.32, z, rnd() * 3, rnd() * 3)); };
    for (let i = 0; i < 10; i++) vine(-7 + i * 1.5, -HALF + 0.55, 3 + Math.floor(rnd() * 6));
    for (let i = 0; i < 6; i++) { vine(-HALF + 0.55, -5 + i * 2, 2 + Math.floor(rnd() * 5)); vine(HALF - 0.55, -5 + i * 2, 2 + Math.floor(rnd() * 5)); }
    // 매달린 랜턴
    const lan = new THREE.Group(); box(0.05, 1.2, 0.05, 0x2a2018, 0, 0.6, 0, lan); box(0.4, 0.5, 0.4, 0x8a6a2a, 0, -0.2, 0, lan);
    box(0.25, 0.3, 0.25, 0xffcf5a, 0, -0.2, 0, lan, { emissive: 0xff9a3a }); lan.position.set(3, 5.5, 3); scene.add(lan);
  } else if (THEME === 'OBSERVATORY') {
    // 큰 둥근 창 (별하늘)
    const sky = canvasTexture(32, 32, (g) => {
      g.fillStyle = '#0a0a20'; g.fillRect(0, 0, 32, 32);
      const r2 = rand(5);
      for (let i = 0; i < 40; i++) { g.fillStyle = r2() < .2 ? '#ffe9a8' : '#ffffff'; g.fillRect(Math.floor(r2() * 32), Math.floor(r2() * 32), 1, 1); }
      g.fillStyle = '#e8d9a0'; g.fillRect(22, 6, 4, 4); g.fillStyle = '#0a0a20'; g.fillRect(24, 6, 2, 2);
    });
    const disk = new THREE.Mesh(new THREE.CircleGeometry(2.6, 12), new THREE.MeshBasicMaterial({ map: sky }));
    disk.position.set(HALF - 0.32, 4.4, 0); disk.rotation.y = -Math.PI / 2; scene.add(disk);
    const tg = new THREE.Group();
    box(0.2, 1.6, 0.2, 0x3a2a1a, 0, 0.8, 0, tg); box(0.9, 0.12, 0.9, 0x2a1a10, 0, 0.06, 0, tg);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 2.4, 6), mat(0xa8823a)); tube.position.set(0, 1.9, 0); tube.rotation.z = -0.9; tube.castShadow = true; tg.add(tube);
    tg.position.set(5.4, 0, -5); scene.add(tg); block(5.4, -5, 1, 1);
    box(0.5, 1, 0.5, 0x3a2416, -5.4, 0.5, -5.4);
    const globe = new THREE.Mesh(new THREE.IcosahedronGeometry(0.6, 0), mat(0x3a4f7a)); globe.position.set(-5.4, 1.6, -5.4); globe.castShadow = true; scene.add(globe);
    animated.push({ obj: globe, spin: 0.5 }); block(-5.4, -5.4, 0.8, 0.8);
    bookshelf(-HALF + 1, 3.5, Math.PI / 2, 3);
    // 천체 모형
    const orr = new THREE.Group();
    const sun = new THREE.Mesh(new THREE.IcosahedronGeometry(0.3, 0), new THREE.MeshBasicMaterial({ color: 0xffcf5a })); orr.add(sun);
    for (let i = 0; i < 3; i++) { const p = new THREE.Mesh(new THREE.IcosahedronGeometry(0.12, 0), mat([0x6a8aba, 0xa3455e, 0x8a9a6a][i])); p.position.set(0.7 + i * 0.45, 0, 0); orr.add(p); }
    orr.position.set(0, 6, 1); scene.add(orr); animated.push({ obj: orr, spin: 0.4 });
  } else if (THEME === 'POTION') {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.75, 1.1, 8), mat(0x1a1a1e)); c.position.set(5, 0.6, -4.6); c.castShadow = true; scene.add(c);
    const liq = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.05, 8), new THREE.MeshBasicMaterial({ color: 0x6adf6a })); liq.position.set(5, 1.14, -4.6); scene.add(liq);
    const glow = new THREE.PointLight(0x6adf6a, 10, 7); glow.position.set(5, 1.8, -4.6); scene.add(glow);
    animated.push({ obj: liq, bubble: true }); block(5, -4.6, 2, 2);
    for (let i = 0; i < 5; i++) box(0.3, 0.3, 0.3, 0x2a1a10, 4.2 + (i % 3) * 0.8, 0.15, -3.2 + Math.floor(i / 3) * 0.4);     // 장작
    bookshelf(-5.4, -HALF + 1, 0, 3, 3.6);
    // 물약 선반
    for (let s = 0; s < 3; s++) {
      box(0.5, 0.1, 4, 0x3a2416, -HALF + 0.6, 1.6 + s * 1, 1);
      for (let i = 0; i < 6; i++) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.17, 0.42, 6), mat([0xa3455e, 0x4a7a3a, 0x7a4a7a, 0xc9a03a][(i + s) % 4], { emissive: 0x111111 }));
        b.position.set(-HALF + 0.6, 1.86 + s * 1, -0.8 + i * 0.65); scene.add(b);
      }
    }
    // 매달린 약초
    for (let i = 0; i < 7; i++) box(0.2, 0.6 + rnd() * 0.4, 0.2, i % 2 ? 0x4a5a2a : 0x6a5a2a, -4 + i * 1.3, WALL_H - 1.6, -2);
  }

  // 책상 3줄 × 4개: 자리 뒤에 앉으면 카메라(+Z)를 바라본다 → 얼굴이 잘 보임
  // 상판(둥근 모서리 느낌의 2단) + 돌림 다리 + 등받이 의자. 같은 재료끼리 묶어서 그린다.
  const woodTop = mat(0x6a4428), woodDark = mat(0x3e2616), woodMid = mat(0x52341e);
  const bookM = [mat(0x6a2a35), mat(0x2f4a3a), mat(0x3a3f6b)], brass = mat(0xb08a3a), parch = mat(0xe8dcc0);
  for (let row = 0; row < 3; row++) for (let col = 0; col < 4; col++) {
    const x = -4.2 + col * 2.8, z = -3.2 + row * 3;
    const d = T(x, 0, z + 0.8);
    bbox(woodTop, 1.95, 0.1, 0.95, d, 0, 1.04, 0);
    bbox(woodMid, 2.05, 0.06, 1.05, d, 0, 0.97, 0);
    bbox(woodDark, 1.7, 0.18, 0.8, d, 0, 0.85, 0);
    for (const [dx, dz] of [[-.82, -.36], [.82, -.36], [-.82, .36], [.82, .36]]) {
      bcyl(woodDark, 0.06, 0.08, 0.78, 6, d, dx, 0.39, dz);
      bcyl(woodMid, 0.09, 0.09, 0.08, 6, d, dx, 0.5, dz);
    }
    bbox(woodDark, 1.6, 0.06, 0.06, d, 0, 0.18, 0);
    bbox(bookM[(row + col) % 3], 0.55, 0.07, 0.4, d, -0.35, 1.13, 0);
    bbox(parch, 0.5, 0.02, 0.36, d, 0.15, 1.1, 0.12, 0.2);
    bcyl(mat(0x1e1e24), 0.08, 0.1, 0.18, 6, d, 0.6, 1.18, -0.15);
    bbox(parch, 0.03, 0.4, 0.03, d, 0.62, 1.38, -0.15, 0, 0.25);
    candle(x + 0.2, 1.28, z + 0.5, scene, 0.7);
    block(x, z + 0.8, 1.9, 0.9, 0.15);
    // 의자: 좌판 + 다리 + 뾰족한 등받이
    const c = T(x, 0, z - 0.05);
    bbox(woodMid, 0.62, 0.08, 0.6, c, 0, 0.46, 0);
    for (const [dx, dz] of [[-.25, -.24], [.25, -.24], [-.25, .24], [.25, .24]]) bbox(woodDark, 0.07, 0.44, 0.07, c, dx, 0.22, dz);
    for (const dx of [-.25, .25]) bbox(woodDark, 0.08, 0.95, 0.08, c, dx, 0.95, -0.27);
    bbox(woodMid, 0.5, 0.42, 0.05, c, 0, 0.98, -0.27);
    bbox(woodDark, 0.18, 0.18, 0.06, c, 0, 1.45, -0.27, 0, Math.PI / 4);
    seats.push({ x, z: z - 0.02, facing: 0 });
  }
  flushBatches();

  floatingCandles(10, [12, 12, 0], 4.8, 6.4);
  return { spawnZ: HALF - 1.4 };
}

// ───────── 대연회장 ─────────
function buildGreatHall() {
  const W = 26, L = 46, HALF_W = W / 2, HALF_L = L / 2, WALL_H = 15;
  Object.assign(bounds, { minX: -HALF_W + 1, maxX: HALF_W - 1, minZ: -HALF_L + 1, maxZ: HALF_L - 1 });
  scene.background = new THREE.Color(0x07061a);
  scene.fog = new THREE.Fog(0x0a0820, 45, 95);

  scene.add(new THREE.HemisphereLight(0x9a90d0, 0x3a2a14, 1.05));
  const dir = new THREE.DirectionalLight(0xb0b0e0, 0.5); dir.position.set(-8, 20, 10); scene.add(dir);
  const warm1 = new THREE.PointLight(0xffb060, 40, 30, 1.3); warm1.position.set(0, 8, 8); scene.add(warm1);
  const warm2 = new THREE.PointLight(0xffb060, 40, 30, 1.3); warm2.position.set(0, 8, -10); scene.add(warm2);
  animated.push({ light: warm1, base: 40, flicker: true }, { light: warm2, base: 40, flicker: true });

  floorMesh = new THREE.Mesh(new THREE.BoxGeometry(W, 0.4, L), new THREE.MeshLambertMaterial({ map: flagstoneTexture(0x6a5c4c, 6, 10, 31) }));
  floorMesh.position.y = -0.2;
  scene.add(floorMesh);
  outerGround(0x2c2630, -0.5);
  const hallStone = new THREE.Color(LIME).lerp(new THREE.Color(0x54484a), 0.25).getHex();
  // 입구 쪽 현관 (카메라가 보는 앞쪽이 비어 보이지 않게)
  const porch = new THREE.Mesh(new THREE.BoxGeometry(W + 6, 0.4, 24), new THREE.MeshLambertMaterial({ map: flagstoneTexture(0x4e4438, 7, 5, 8) }));
  porch.position.set(0, -0.25, HALF_L + 12); scene.add(porch);
  const porchWall = new THREE.MeshLambertMaterial({ map: stoneTexture(new THREE.Color(hallStone).offsetHSL(0, 0, -0.06).getHex(), 10, 7.5, 13) });
  box(0.8, WALL_H, 24, porchWall, -HALF_W - 3, WALL_H / 2, HALF_L + 12);
  box(0.8, WALL_H, 24, porchWall, HALF_W + 3, WALL_H / 2, HALF_L + 12);
  for (const x of [-HALF_W, HALF_W]) box(3.4, WALL_H, 0.8, porchWall, x + (x < 0 ? -1.3 : 1.3), WALL_H / 2, HALF_L);
  // 가운데 통로 카펫 (금색 테두리)
  box(2.4, 0.05, L - 8, 0x5a1e28, 0, 0.03, 2);
  for (const sx of [-1, 1]) box(0.12, 0.06, L - 8, 0xb08a3a, sx * 1.08, 0.035, 2);

  const stone = new THREE.MeshLambertMaterial({ map: stoneTexture(hallStone, 10, 7.5, 99) });
  const stoneSide = new THREE.MeshLambertMaterial({ map: stoneTexture(hallStone, 18, 7.5, 57) });
  box(W, WALL_H, 0.8, stone, 0, WALL_H / 2, -HALF_L);
  box(0.8, WALL_H, L, stoneSide, -HALF_W, WALL_H / 2, 0);
  box(0.8, WALL_H, L, stoneSide, HALF_W, WALL_H / 2, 0);
  wallTrim(W - 0.8, 0, -HALF_L + 0.4, 0, WALL_H, 1.8);
  wallTrim(L, -HALF_W + 0.4, 0, Math.PI / 2, WALL_H, 1.8);
  wallTrim(L, HALF_W - 0.4, 0, -Math.PI / 2, WALL_H, 1.8);

  // 마법에 걸린 천장: 별이 뜬 밤하늘
  const skyTex = canvasTexture(128, 220, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#0b0a2a'); grd.addColorStop(0.5, '#1a1440'); grd.addColorStop(1, '#0b0a2a');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    const r2 = rand(42);
    for (let i = 0; i < 260; i++) { g.fillStyle = r2() < .15 ? '#ffe9a8' : r2() < .3 ? '#b9a6ff' : '#ffffff'; g.fillRect(Math.floor(r2() * w), Math.floor(r2() * h), 1, 1); }
    g.fillStyle = 'rgba(160,140,220,.12)';
    for (let i = 0; i < 18; i++) g.fillRect(Math.floor(r2() * w), Math.floor(r2() * h), 10 + Math.floor(r2() * 18), 3);
  });
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(W, L), new THREE.MeshBasicMaterial({ map: skyTex, fog: false }));
  ceiling.rotation.x = Math.PI / 2; ceiling.position.y = WALL_H + 0.05;
  scene.add(ceiling);

  // 묶음 기둥 → 주두 위로 가는 기둥이 이어져 천장을 가로지르는 돌 갈비뼈(리브)가 된다
  const colM = stoneMat(LIME_LIGHT), archM = stoneMat(LIME), ribM = stoneMat(0x9a8468);
  const glass = ['#3a4f8a', '#c9a03a', '#7a2a35', '#3f6a4a', '#6a5a9a'];
  const CAP = 10.6;
  for (let i = -3; i <= 3; i++) {
    const z = i * 6.5;
    for (const sx of [-1, 1]) {
      const cx = sx * (HALF_W - 0.75);
      clusterColumn(colM, cx, z, CAP, 1.25);
      bcyl(colM, 0.2, 0.2, WALL_H - CAP, 6, T(cx, 0, z), sx * 0.15, CAP + (WALL_H - CAP) / 2, 0);
      if (i < 3) {
        archRib(archM, 5.0, 2.8, 0.42, 0.6, T(sx * (HALF_W - 0.55), CAP - 0.1, z + 3.25, -sx * Math.PI / 2));
        lancetWindow(2.6, 6.6, glass, sx * (HALF_W - 0.52), 7.0, z + 3.25, -sx * Math.PI / 2, { shaftLen: 9, shaftTilt: 0.75, shaftColor: 0xc8c0ff });
        torch(sx * (HALF_W - 0.45), 3.4, z + 3.25, -sx * Math.PI / 2);
      }
    }
    archRib(ribM, W - 2.6, 3.9, 0.42, 0.5, T(0, CAP + 0.2, z), 9);
  }
  // 천장 가운데를 길게 잇는 등뼈 리브
  bbox(ribM, 0.4, 0.35, L - 6, T(0, WALL_H - 0.2, 0), 0, 0, 0);
  // 교수석 뒤 큰 창
  lancetWindow(4.4, 9.6, glass, 0, 8.6, -HALF_L + 0.52, 0, { shaftLen: 14, shaftTilt: 0.5, shaftColor: 0xd8c8ff });

  // 기숙사 깃발 (네 줄 식탁 위)
  const houses = ['#c9a03a', '#6a5aa8', '#a3455e', '#3f7a5a'];
  const tableX = [-8.4, -2.8, 2.8, 8.4];
  tableX.forEach((x, i) => {
    if (Math.abs(x) > 3) banner(houses[i], x, 10.5, -HALF_L + 0.6, 0, 1.8, 4);
    // 기둥 앞면에 걸린 깃발 (양쪽 벽, 기둥마다 기숙사 색이 돌아가며)
    for (const sx of [-1, 1]) banner(houses[(i + (sx > 0 ? 2 : 0)) % 4], sx * (HALF_W - 1.62), 7.6, -13 + i * 6.5, -sx * Math.PI / 2, 1.1, 3.2);
  });
  for (const x of [-4.4, 4.4]) banner(houses[x < 0 ? 0 : 3], x, 10.5, -HALF_L + 0.6, 0, 1.6, 3.8);

  // 긴 식탁 4줄 + 의자(벤치)
  const tableLen = 30, tableZ = 3;
  const woodTop = mat(0x6a4428), woodDark = mat(0x3e2616), woodMid = mat(0x52341e);
  const houseRunner = houses.map((c) => mat(new THREE.Color(c).multiplyScalar(0.75).getHex()));
  const plateGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.03, 8);
  const gobletGeo = new THREE.CylinderGeometry(0.07, 0.05, 0.22, 6);
  const plateCount = tableX.length * 2 * 18;
  const plates = new THREE.InstancedMesh(plateGeo, mat(0xd8d0c0), plateCount);
  const goblets = new THREE.InstancedMesh(gobletGeo, mat(0xc9a03a, { emissive: 0x2a1a00 }), plateCount);
  const dummy = new THREE.Object3D();
  let pi = 0;
  for (const x of tableX) {
    const tb = T(x, 0, tableZ);
    bbox(woodTop, 1.8, 0.14, tableLen, tb, 0, 1.02, 0);
    bbox(woodMid, 1.9, 0.05, tableLen + 0.1, tb, 0, 0.94, 0);
    bbox(woodDark, 1.4, 0.16, tableLen - 0.8, tb, 0, 0.84, 0);
    bbox(houseRunner[tableX.indexOf(x)], 0.55, 0.02, tableLen - 1.2, tb, 0, 1.1, 0);      // 기숙사 색 식탁보
    for (let k = 0; k <= 6; k++) {                        // 받침 다리 (trestle)
      const lz = -tableLen / 2 + 1 + k * (tableLen - 2) / 6;
      bbox(woodDark, 0.22, 0.8, 0.22, tb, -0.5, 0.42, lz); bbox(woodDark, 0.22, 0.8, 0.22, tb, 0.5, 0.42, lz);
      bbox(woodMid, 1.4, 0.12, 0.34, tb, 0, 0.06, lz);
    }
    bbox(woodDark, 0.16, 0.12, tableLen - 1.5, tb, 0, 0.3, 0);
    block(x, tableZ, 1.8, tableLen, 0.1);
    for (const side of [-1, 1]) {
      bbox(woodMid, 0.62, 0.1, tableLen, tb, side * 1.35, 0.44, 0);       // 벤치
      bbox(woodDark, 0.5, 0.06, tableLen - 0.2, tb, side * 1.35, 0.37, 0);
      for (let k = 0; k <= 7; k++) bbox(woodDark, 0.48, 0.38, 0.12, tb, side * 1.35, 0.19, -tableLen / 2 + 0.6 + k * (tableLen - 1.2) / 7);
      block(x + side * 1.35, tableZ, 0.6, tableLen, 0.02);
      for (let k = 0; k < 18; k++) {
        const z = tableZ - tableLen / 2 + 1 + k * (tableLen - 2) / 17;
        dummy.position.set(x + side * 0.5, 1.1, z); dummy.updateMatrix(); plates.setMatrixAt(pi, dummy.matrix);
        dummy.position.set(x + side * 0.72, 1.19, z + 0.25); dummy.updateMatrix(); goblets.setMatrixAt(pi, dummy.matrix);
        pi++;
        // 벤치 위 자리: 식탁을 바라봄 (side -1 이면 +X 방향)
        seats.push({ x: x + side * 1.35, z, facing: side < 0 ? Math.PI / 2 : -Math.PI / 2, bench: true });
      }
    }
    // 식탁 위 촛대
    for (let k = 0; k < 5; k++) candle(x, 1.28, tableZ - 12 + k * 6, scene, 1.1);
  }
  scene.add(plates, goblets);

  // 교수석: 높은 단 위 가로 식탁 (카메라 쪽을 바라봄)
  const dais = { z: -HALF_L + 4 };
  bbox(stoneMat(LIME), W - 4, 0.8, 5, T(), 0, 0.4, dais.z);
  bbox(stoneMat(LIME_LIGHT), W - 3.8, 0.14, 5.2, T(), 0, 0.81, dais.z);
  bbox(stoneMat(LIME_DARK), 7, 0.4, 0.9, T(), 0, 0.2, dais.z + 2.95);
  { const dp = new THREE.Mesh(new THREE.PlaneGeometry(W - 4, 0.66), new THREE.MeshLambertMaterial({ map: carvedPanelTexture(LIME, 14) }));
    dp.position.set(0, 0.36, dais.z + 2.51); scene.add(dp); }
  box(W - 5, 0.1, 4.6, 0x5a1e28, 0, 0.92, dais.z);
  bbox(woodTop, 14, 0.16, 1.6, T(), 0, 1.85, dais.z + 0.6);
  bbox(woodDark, 13.6, 0.9, 1.2, T(), 0, 1.35, dais.z + 0.6);
  bbox(mat(0x7a2a35), 14.1, 0.5, 0.04, T(), 0, 1.6, dais.z + 1.42);
  for (let k = 0; k < 7; k++) {
    const cx = -6 + k * 2;
    box(0.7, 1.6, 0.2, 0x4a2e1c, cx, 1.9, dais.z - 0.6);            // 높은 등받이 의자
    if (k === 3) box(0.9, 2.2, 0.25, 0x8a6a2a, cx, 2.2, dais.z - 0.62); // 교장 의자
    candle(cx + 1, 2.13, dais.z + 0.7, scene, 1);
  }
  // 부엉이 독서대
  box(0.4, 1.4, 0.4, 0x8a6a2a, 0, 1.5, dais.z + 2.2);
  box(0.9, 0.5, 0.5, 0xc9a03a, 0, 2.4, dais.z + 2.2, scene, { emissive: 0x2a1a00 });
  block(0, dais.z, W - 4, 5, 0.1);

  // 수백 개의 떠다니는 촛불 (InstancedMesh 로 한 번에 그림)
  const N = 320;
  const waxGeo = new THREE.BoxGeometry(0.16, 0.5, 0.16);
  const flameGeo = new THREE.BoxGeometry(0.11, 0.16, 0.11);
  const wax = new THREE.InstancedMesh(waxGeo, mat(0xe8dcc0), N);
  const flm = new THREE.InstancedMesh(flameGeo, new THREE.MeshBasicMaterial({ color: 0xffd27a }), N);
  const cdata = [];
  for (let i = 0; i < N; i++) cdata.push({ x: (rnd() - .5) * (W - 3), y: 7 + rnd() * 5, z: (rnd() - .5) * (L - 6) + 1, ph: rnd() * 6 });
  scene.add(wax, flm);
  animated.push({ hallCandles: { wax, flm, cdata, dummy: new THREE.Object3D() } });

  // 입구 쪽 기둥 사이 화분과 갑옷 대신 촛대
  for (const x of [-11.2, 11.2]) brazier(x, HALF_L - 1.2, 1.2, true);
  for (const x of [-9.8, 9.8]) brazier(x, dais.z + 3.6, 1.1, true);
  flushBatches();
  return { spawnZ: HALF_L - 3, spawnW: 9 };
}

// ───────── 기숙사 휴게실 (별빛/달빛/새벽/숲빛) ─────────
// 공통 배치: 뒤 벽 가운데 큰 벽난로, 둥근 카펫, 양옆 소파 + 앞쪽 안락의자, 앞쪽 공부 탁자 2개.
// 기숙사마다 색과 대표 소품(망원경·달 창문·태피스트리·화분과 덩굴)이 다르다.
const LOUNGE = {
  STAR:   { name: '아스트렐', wall: 0x262a4a, pillar: 0x1c1f38, floor: 0x4a3222, fog: 0x05061a, rug: [0x1e2448, 0xc9a03a, 0x2a3166],
            sofa: 0x23285a, trim: 0xc9a03a, cushion: 0xe0b84a, banner: '#c9a03a', hemi: [0x9aa0e0, 0x2a1a10, 1.0], warm: 0xffc070,
            glass: ['#1e2a6a', '#c9a03a', '#3a4f8a', '#e8d9a0'], fire: 1.25 },
  MOON:   { name: '루나리스', wall: 0x34344e, pillar: 0x24243a, floor: 0x3a2c2a, fog: 0x07071a, rug: [0x24224a, 0x9a98b8, 0x302e5e],
            sofa: 0x2a3a7a, trim: 0xa8a8c0, cushion: 0xb9a6ff, banner: '#6a5aa8', hemi: [0xa8b0f0, 0x1a1a2a, 1.0], warm: 0xffb880,
            glass: ['#2a2a6a', '#9a98b8', '#6a5aa8', '#c8c8e0'], fire: 1.15 },
  DAWN:   { name: '오렐리아', wall: 0x4a3030, pillar: 0x2e1c1c, floor: 0x5a3422, fog: 0x120608, rug: [0x6a1a22, 0xc9a03a, 0x8a2a30],
            sofa: 0x8a2228, trim: 0xc9a03a, cushion: 0xe8a050, banner: '#a3455e', hemi: [0xd0a0a0, 0x2a1408, 1.0], warm: 0xffa860,
            glass: ['#a3455e', '#e8a050', '#7a2a35', '#ffd08a'], fire: 1.55 },
  FOREST: { name: '실바린', wall: 0x3e3426, pillar: 0x2e2216, floor: 0x6a4826, fog: 0x060c06, rug: [0x2a4a2a, 0xb08040, 0x3a5a32],
            sofa: 0x3a5a3a, trim: 0xb08040, cushion: 0xd8b060, banner: '#3f7a5a', hemi: [0xa8d0b0, 0x2a2010, 1.05], warm: 0xffc070,
            glass: ['#4a7a3a', '#8fe3b5', '#6a9a4a', '#c9d080'], fire: 1.2 },
};

/** 소파/안락의자. 앉은 사람이 ry 방향을 본다. n = 자리 수. 모든 자리를 seats 에 등록한다. */
function sofa(x, z, ry, n, P) {
  const g = new THREE.Group();
  const w = n * 0.95 + 0.5;
  box(w, 0.32, 1.0, P.sofa, 0, 0.2, 0, g);                       // 받침
  box(w, 0.1, 1.04, P.trim, 0, 0.04, 0, g);                       // 다리 쪽 장식 띠
  box(w, 1.0, 0.3, P.sofa, 0, 0.75, -0.42, g);                    // 등받이
  box(w + 0.04, 0.08, 0.34, P.trim, 0, 1.27, -0.42, g);           // 등받이 테두리
  for (const s of [-1, 1]) {
    box(0.26, 0.62, 1.0, P.sofa, s * (w / 2 - 0.13), 0.5, 0, g);  // 팔걸이
    box(0.3, 0.07, 1.04, P.trim, s * (w / 2 - 0.13), 0.83, 0, g);
  }
  for (let i = 0; i < n; i++) {
    const sx = (i - (n - 1) / 2) * 0.95;
    box(0.86, 0.12, 0.78, new THREE.Color(P.sofa).offsetHSL(0, 0, 0.05).getHex(), sx, 0.42, 0.06, g);   // 방석
    if (n > 1 && i !== 1) box(0.4, 0.36, 0.14, P.cushion, sx + (i === 0 ? -0.15 : 0.15), 0.66, -0.2, g); // 쿠션
    const off = new THREE.Vector3(sx, 0, 0.08).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
    seats.push({ x: x + off.x, z: z + off.z, facing: ry });
  }
  g.position.set(x, 0, z); g.rotation.y = ry;
  scene.add(g);
  const horiz = Math.abs(Math.sin(ry)) < 0.5;
  block(x, z, horiz ? w : 1, horiz ? 1 : w, 0.05);
}
function roundWindow(r, x, y, z, ry, draw, glow) {
  const tex = canvasTexture(32, 32, draw);
  const m = new THREE.Mesh(new THREE.CircleGeometry(r, 16), new THREE.MeshBasicMaterial({ map: tex }));
  m.position.set(x, y, z); m.rotation.y = ry; scene.add(m);
  const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.28, 16), mat(0x2a1a10, { side: THREE.DoubleSide }));
  ring.position.set(x, y, z); ring.rotation.y = ry; scene.add(ring);
  const fwd = new THREE.Vector3(0, 0, 0.02).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
  const a = box(r * 2, 0.1, 0.06, 0x2a1a10, x + fwd.x, y, z + fwd.z); a.rotation.y = ry;
  const b = box(0.1, r * 2, 0.06, 0x2a1a10, x + fwd.x, y, z + fwd.z); b.rotation.y = ry;
  if (glow) {
    const out = new THREE.Vector3(0, 0, 1.6).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
    const l = new THREE.PointLight(glow, 8, 9, 1.6); l.position.set(x + out.x, y - 0.5, z + out.z); scene.add(l);
  }
}
function tapestry(x, y, z, ry, colors) {
  const tex = canvasTexture(16, 24, (g) => {
    g.fillStyle = colors[0]; g.fillRect(0, 0, 16, 24);
    g.fillStyle = colors[1]; g.fillRect(0, 0, 16, 1); g.fillRect(0, 22, 16, 1); g.fillRect(0, 0, 1, 24); g.fillRect(15, 0, 1, 24);
    g.fillStyle = colors[2];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const cx = 3 + j * 5, cy = 4 + i * 5; g.fillRect(cx, cy - 1, 1, 3); g.fillRect(cx - 1, cy, 3, 1); }
    g.fillStyle = colors[1]; g.fillRect(6, 9, 4, 4); g.fillStyle = colors[3]; g.fillRect(7, 10, 2, 2);   // 가운데 해 문양
    for (let i = 0; i < 16; i += 2) { g.fillStyle = colors[1]; g.fillRect(i, 23, 1, 1); }
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.6), new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide }));
  m.position.set(x, y, z); m.rotation.y = ry; scene.add(m);
  box(2.7, 0.1, 0.1, 0x8a6a2a, x, y + 1.85, z).rotation.y = ry;
  animated.push({ obj: m, sway: true, phase: rnd() * 6 });
}
function candelabra(x, z, color) {
  const g = new THREE.Group();
  box(0.5, 0.1, 0.5, color, 0, 0.05, 0, g);
  box(0.1, 1.9, 0.1, color, 0, 1, 0, g);
  box(1.0, 0.08, 0.08, color, 0, 1.9, 0, g);
  for (const cx of [-0.45, 0, 0.45]) candle(cx, cx === 0 ? 2.25 : 2.1, 0, g, 0.9);
  g.position.set(x, 0, z); scene.add(g);
  block(x, z, 0.5, 0.5, 0.1);
}
function lantern(x, y, z, hang) {
  const g = new THREE.Group();
  if (hang) box(0.05, hang, 0.05, 0x2a2018, 0, hang / 2 + 0.3, 0, g);
  box(0.42, 0.08, 0.42, 0x3a2a18, 0, 0.3, 0, g);
  box(0.34, 0.46, 0.34, 0xffd27a, 0, 0.04, 0, g, { emissive: 0xffa040, emissiveIntensity: 0.9 }).castShadow = false;
  box(0.42, 0.08, 0.42, 0x3a2a18, 0, -0.22, 0, g);
  g.position.set(x, y, z); scene.add(g);
  return g;
}
function studyTable(x, z, P, wood) {
  const g = new THREE.Group();
  box(2.6, 0.14, 1.2, wood, 0, 1.0, 0, g);
  for (const [dx, dz] of [[-1.15, -.45], [1.15, -.45], [-1.15, .45], [1.15, .45]]) box(0.14, 0.94, 0.14, 0x3a2416, dx, 0.47, dz, g);
  box(0.6, 0.06, 0.44, [0x6a2a35, 0x2f4a3a, 0x3a3f6b][Math.floor(rnd() * 3)], -0.6, 1.1, 0.1, g);
  box(0.5, 0.18, 0.4, 0x8a7a5a, 0.5, 1.16, -0.15, g);
  candle(0, 1.27, 0, g, 0.75);
  g.position.set(x, 0, z); scene.add(g);
  block(x, z, 2.6, 1.2, 0.12);
  for (const side of [-1, 1]) for (const dx of [-0.65, 0.65]) {
    const cz = z + side * 0.95;
    box(0.56, 0.45, 0.56, 0x3a2416, x + dx, 0.22, cz);
    box(0.56, 0.75, 0.1, 0x3a2416, x + dx, 0.62, cz + side * 0.3);
    box(0.5, 0.06, 0.5, P.sofa, x + dx, 0.47, cz);
    seats.push({ x: x + dx, z: cz, facing: side < 0 ? 0 : Math.PI });
  }
}

function buildCommonRoom(house) {
  const P = LOUNGE[house] || LOUNGE.STAR;
  const W = 20, L = 18, HX = W / 2, HZ = L / 2, WALL_H = 8;
  Object.assign(bounds, { minX: -HX + 0.9, maxX: HX - 0.9, minZ: -HZ + 0.9, maxZ: HZ - 0.6 });
  scene.background = new THREE.Color(P.fog);
  scene.fog = new THREE.Fog(P.fog, 28, 48);

  scene.add(new THREE.HemisphereLight(P.hemi[0], P.hemi[1], P.hemi[2]));
  const key = new THREE.DirectionalLight(house === 'MOON' ? 0xa8b8ff : 0xb0b0d8, house === 'MOON' ? 0.85 : 0.55);
  key.position.set(house === 'MOON' ? 9 : 6, 14, house === 'MOON' ? -6 : 8); key.castShadow = true;
  key.shadow.mapSize.set(512, 512);
  Object.assign(key.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13 });
  scene.add(key);
  const warm = new THREE.PointLight(P.warm, 30, 24, 1.4);
  warm.position.set(0, 5.5, 2.5); scene.add(warm);
  animated.push({ light: warm, base: 30, flicker: true });

  // 바닥: 숲빛은 꿀빛 나무, 달빛은 어두운 돌 타일, 나머지는 짙은 나무
  const floorTex = house === 'MOON' ? tileTexture(0x34324a, 0x2a2840, 10, 9) : woodTexture(P.floor, 7, 6);
  floorMesh = new THREE.Mesh(new THREE.BoxGeometry(W, 0.4, L), new THREE.MeshLambertMaterial({ map: floorTex }));
  floorMesh.position.y = -0.2; floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  // 입구 쪽 돌바닥 + 기숙사 색 발판 (카메라 앞이 비어 보이지 않게)
  const apron = new THREE.Mesh(new THREE.BoxGeometry(W + 1.2, 0.4, 5), new THREE.MeshLambertMaterial({ map: tileTexture(P.pillar, new THREE.Color(P.pillar).offsetHSL(0, 0, 0.03).getHex(), 10, 3) }));
  apron.position.set(0, -0.24, HZ + 2.5); apron.receiveShadow = true; scene.add(apron);
  box(3.2, 0.05, 1.4, P.rug[0], 0, 0.01, HZ + 0.3); box(2.8, 0.06, 1.0, P.rug[1], 0, 0.015, HZ + 0.3);
  for (const sx of [-1, 1]) {
    box(0.6, 2.2, 5, P.pillar, sx * (HX + 0.3), 1.1, HZ + 2.5);     // 낮은 난간 벽
    candle(sx * (HX + 0.3), 2.4, HZ + 1.2, scene, 1.4);
  }

  // 둥근 카펫 (3겹)
  const RUG_Z = -3.4;
  [[3.9, 0], [3.6, 1], [3.1, 2], [1.2, 1]].forEach(([r, c], i) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 20), mat(P.rug[c]));
    m.rotation.x = -Math.PI / 2; m.position.set(0, 0.02 + i * 0.006, RUG_Z); m.receiveShadow = true; scene.add(m);
  });

  // 벽
  const stone = new THREE.MeshLambertMaterial({ map: stoneTexture(P.wall, 6, 3) });
  const stoneSide = new THREE.MeshLambertMaterial({ map: stoneTexture(P.wall, 5, 3) });
  box(W, WALL_H, 0.6, stone, 0, WALL_H / 2, -HZ);
  box(0.6, WALL_H, L, stoneSide, -HX, WALL_H / 2, 0);
  box(0.6, WALL_H, L, stoneSide, HX, WALL_H / 2, 0);
  const panel = house === 'FOREST' ? 0x5a3a1c : 0x2a1a10;
  box(W, 1.3, 0.2, panel, 0, 0.65, -HZ + 0.4);
  box(0.2, 1.3, L, panel, -HX + 0.4, 0.65, 0);
  box(0.2, 1.3, L, panel, HX - 0.4, 0.65, 0);
  box(W, 0.12, 0.3, P.trim, 0, 1.36, -HZ + 0.42);
  for (const z of [-5.5, 0, 5.5]) {
    box(0.8, WALL_H + 0.6, 0.8, P.pillar, -HX + 0.4, (WALL_H + 0.6) / 2, z);
    box(0.8, WALL_H + 0.6, 0.8, P.pillar, HX - 0.4, (WALL_H + 0.6) / 2, z);
  }
  for (const x of [-6, 6]) box(0.8, WALL_H + 0.6, 0.8, P.pillar, x, (WALL_H + 0.6) / 2, -HZ + 0.4);
  box(W, 0.5, 0.7, P.pillar, 0, WALL_H + 0.05, -HZ + 0.3);           // 뒤 벽 위 처마

  // 벽난로 + 그 위 기숙사 깃발
  fireplace(0, -HZ + 1, 0, P.fire);
  banner(P.banner, -3.9, 4.6, -HZ + 0.34, 0, 1.4, 3.2);
  banner(P.banner, 3.9, 4.6, -HZ + 0.34, 0, 1.4, 3.2);
  banner(P.banner, -HX + 0.34, 4.8, 2.7, Math.PI / 2, 1.3, 2.8);
  banner(P.banner, HX - 0.34, 4.8, 2.7, -Math.PI / 2, 1.3, 2.8);
  torch(-HX + 0.35, 3.4, -2.8, Math.PI / 2);
  torch(HX - 0.35, 3.4, -2.8, -Math.PI / 2);

  // 벽난로 둘레 자리: 양옆 소파(마주 봄) + 앞쪽 안락의자 2개(불을 바라봄)
  sofa(-3.4, RUG_Z - 0.2, Math.PI / 2, 3, P);
  sofa(3.4, RUG_Z - 0.2, -Math.PI / 2, 3, P);
  sofa(-1.75, RUG_Z + 3.4, Math.PI - 0.3, 1, P);
  sofa(1.75, RUG_Z + 3.4, -Math.PI + 0.3, 1, P);
  // 가운데 낮은 탁자 + 찻잔
  const wood = house === 'FOREST' ? 0x9a6a32 : 0x5a3a22;
  box(1.8, 0.12, 1.0, wood, 0, 0.55, RUG_Z); box(1.5, 0.5, 0.7, 0x3a2416, 0, 0.25, RUG_Z); block(0, RUG_Z, 1.8, 1, 0.1);
  box(0.16, 0.14, 0.16, 0xe8dcc0, -0.4, 0.68, RUG_Z); box(0.16, 0.14, 0.16, 0xe8dcc0, 0.3, 0.68, RUG_Z + 0.2);
  box(0.5, 0.08, 0.36, 0x6a2a35, 0.1, 0.65, RUG_Z - 0.25);
  // 공부 탁자 2개 (자리 8개)
  studyTable(-6.0, 4.4, P, wood);
  studyTable(6.0, 4.4, P, wood);

  // ── 기숙사마다 다른 소품 ──
  if (house === 'STAR') {
    // 탑 꼭대기: 금색 별이 그려진 둥근 천장
    const domeTex = canvasTexture(64, 32, (g, w, h) => {
      const grd = g.createLinearGradient(0, 0, 0, h); grd.addColorStop(0, '#0a0c2a'); grd.addColorStop(1, '#1a1e4a');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      const r2 = rand(11);
      for (let i = 0; i < 70; i++) { g.fillStyle = r2() < .6 ? '#e0b84a' : '#fff2c0'; g.fillRect(Math.floor(r2() * w), Math.floor(r2() * h), 1, 1); }
      g.strokeStyle = 'rgba(224,184,74,.35)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(8, 20); g.lineTo(14, 14); g.lineTo(20, 17); g.lineTo(26, 10); g.stroke();
      g.beginPath(); g.moveTo(40, 8); g.lineTo(46, 14); g.lineTo(52, 12); g.lineTo(56, 20); g.stroke();
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: domeTex, side: THREE.BackSide, fog: false }));
    dome.scale.set(HX, 4.5, HZ); dome.position.y = WALL_H; scene.add(dome);
    // 반짝이는 별 (두 묶음이 번갈아 깜빡임)
    for (let k = 0; k < 2; k++) {
      const n = 60, pos = new Float32Array(n * 3), r3 = rand(31 + k);
      for (let i = 0; i < n; i++) {
        const th = r3() * Math.PI * 2, ph = r3() * Math.PI / 2 * 0.9;
        pos[i * 3] = Math.cos(th) * Math.sin(ph) * HX * 0.97; pos[i * 3 + 1] = WALL_H + Math.cos(ph) * 4.4; pos[i * 3 + 2] = Math.sin(th) * Math.sin(ph) * HZ * 0.97;
      }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pm = new THREE.PointsMaterial({ color: 0xffd66b, size: 0.22, transparent: true, fog: false });
      scene.add(new THREE.Points(geo, pm));
      animated.push({ twinkle: pm, phase: k * Math.PI, speed: 1.6 + k * 0.5 });
    }
    archWindow(2, 3.8, P.glass, -7.6, 4.2, -HZ + 0.32, 0);
    archWindow(2, 3.8, P.glass, 7.6, 4.2, -HZ + 0.32, 0);
    // 놋쇠 망원경 (오른쪽 뒤)
    const tg = new THREE.Group();
    for (const a of [0, 2.1, 4.2]) { const leg = box(0.08, 1.7, 0.08, 0x8a6a2a, Math.sin(a) * 0.35, 0.8, Math.cos(a) * 0.35, tg); leg.rotation.set(Math.cos(a) * 0.25, 0, -Math.sin(a) * 0.25); }
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.32, 2.4, 8), mat(0xc9a03a, { emissive: 0x2a1a00 }));
    tube.position.set(0, 1.9, 0); tube.rotation.z = -0.9; tube.castShadow = true; tg.add(tube);
    tg.position.set(7.4, 0, -6.4); tg.rotation.y = -0.6; scene.add(tg); block(7.4, -6.4, 1, 1);
    // 혼천의 (왼쪽 뒤, 천천히 회전)
    const arm = new THREE.Group();
    box(0.6, 0.9, 0.6, 0x3a2416, 0, 0.45, 0, scene).position.set(-7.4, 0.45, -6.4);
    const ringGeo = new THREE.TorusGeometry(0.65, 0.04, 4, 20);
    for (const [rx, rz] of [[Math.PI / 2, 0], [0, 0], [Math.PI / 2, Math.PI / 3]]) { const r = new THREE.Mesh(ringGeo, mat(0xc9a03a, { emissive: 0x3a2a00 })); r.rotation.set(rx, 0, rz); arm.add(r); }
    arm.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), new THREE.MeshBasicMaterial({ color: 0xffd66b })));
    arm.position.set(-7.4, 1.65, -6.4); scene.add(arm); block(-7.4, -6.4, 0.8, 0.8);
    animated.push({ obj: arm, spin: 0.35 });
    // 천구의 (오른쪽 앞 탁자 옆)
    const globe = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 1), mat(0x23285a, { emissive: 0x0a0c20 }));
    globe.position.set(8.4, 1.5, 1.6); scene.add(globe); box(0.4, 1.0, 0.4, 0x8a6a2a, 8.4, 0.5, 1.6); block(8.4, 1.6, 0.6, 0.6);
    animated.push({ obj: globe, spin: 0.5 });
    bookshelf(-HX + 1, -2.6, Math.PI / 2, 3, 4);
    floatingCandles(8, [14, 12, 0], 5, 6.6);
  } else if (house === 'MOON') {
    // 키 큰 아치 창 너머 커다란 달
    const moonTex = canvasTexture(24, 48, (g, w, h) => {
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const dx = x - (w - 1) / 2, top = y < w / 2 && Math.hypot(dx, y - w / 2) > w / 2;
        if (top) continue;
        const sky = y / h; g.fillStyle = `rgb(${14 + sky * 20},${16 + sky * 22},${48 + sky * 40})`; g.fillRect(x, y, 1, 1);
      }
      const r2 = rand(9); for (let i = 0; i < 22; i++) { g.fillStyle = '#e8e8ff'; g.fillRect(Math.floor(r2() * w), 6 + Math.floor(r2() * 36), 1, 1); }
      g.fillStyle = '#f2f0ff'; g.beginPath(); g.arc(12, 17, 7, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#c8c4e8'; g.fillRect(9, 14, 2, 2); g.fillRect(14, 19, 3, 2); g.fillRect(11, 20, 1, 1);
      g.fillStyle = '#120c1e'; g.fillRect(11, 0, 2, h); g.fillRect(0, 30, w, 1);           // 창살
    });
    const win = new THREE.Mesh(new THREE.PlaneGeometry(3, 6), new THREE.MeshBasicMaterial({ map: moonTex, transparent: true, alphaTest: 0.5, fog: false }));
    win.position.set(6.9, 4.6, -HZ + 0.32); scene.add(win);
    box(3.4, 0.2, 0.5, 0x9a98b8, 6.9, 1.55, -HZ + 0.5);
    const moonLight = new THREE.PointLight(0xb8c0ff, 14, 14, 1.4); moonLight.position.set(6.9, 4, -HZ + 2.5); scene.add(moonLight);
    archWindow(2, 3.8, P.glass, -7.2, 4.2, -HZ + 0.32, 0);
    // 책장이 가득한 양쪽 벽
    bookshelf(-HX + 1, -3.4, Math.PI / 2, 3.4, 4.6); bookshelf(-HX + 1, 1.6, Math.PI / 2, 3.4, 4.6);
    bookshelf(HX - 1, -3.4, -Math.PI / 2, 3.4, 4.6); bookshelf(HX - 1, 1.6, -Math.PI / 2, 3.4, 4.6);
    // 은 촛대
    candelabra(-5.4, -6.6, 0xa8a8c0); candelabra(4.6, -6.6, 0xa8a8c0); candelabra(0, 7.2, 0xa8a8c0);
    // 달 모양 매달린 장식
    const cres = new THREE.Group();
    box(0.05, 1.6, 0.05, 0x9a98b8, 0, 0.8, 0, cres);
    const cm = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.12, 4, 12, Math.PI * 1.3), new THREE.MeshBasicMaterial({ color: 0xe8e4ff })); cm.rotation.z = -0.6; cres.add(cm);
    cres.position.set(0, 5.4, 1.4); scene.add(cres); animated.push({ obj: cres, spinSlow: true });
    floatingCandles(10, [14, 12, 0], 4.8, 6.4);
  } else if (house === 'DAWN') {
    // 해 뜨는 둥근 창 + 태피스트리
    const sunrise = (g, w, h) => {
      for (let y = 0; y < h; y++) { const t = y / h; g.fillStyle = `rgb(${Math.round(60 + t * 190)},${Math.round(30 + t * 110)},${Math.round(70 + t * 10)})`; g.fillRect(0, y, w, 1); }
      g.fillStyle = '#ffd08a'; g.beginPath(); g.arc(16, 25, 7, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#3a1a20'; g.fillRect(0, 26, w, 6); g.fillStyle = '#5a2a2a'; for (let x = 0; x < w; x += 3) g.fillRect(x, 24 + (x % 5 === 0 ? 0 : 1), 2, 3);
    };
    roundWindow(1.6, -7.2, 4.5, -HZ + 0.32, 0, sunrise, 0xff9a5a);
    roundWindow(1.6, 7.2, 4.5, -HZ + 0.32, 0, sunrise, 0xff9a5a);
    tapestry(-HX + 0.36, 4.3, -2.4, Math.PI / 2, ['#7a1e26', '#c9a03a', '#a3455e', '#ffd08a']);
    tapestry(HX - 0.36, 4.3, -2.4, -Math.PI / 2, ['#7a1e26', '#c9a03a', '#a3455e', '#ffd08a']);
    tapestry(-HX + 0.36, 4.3, 5.2, Math.PI / 2, ['#5a1a22', '#e8a050', '#8a2a30', '#ffd08a']);
    tapestry(HX - 0.36, 4.3, 5.2, -Math.PI / 2, ['#5a1a22', '#e8a050', '#8a2a30', '#ffd08a']);
    // 바닥 쿠션 더미 + 장작 바구니
    for (const [x, z, c] of [[-7.6, -6.6, 0xe8a050], [-6.9, -7.0, 0xa3455e], [-7.3, -6.0, 0xc9a03a], [7.4, -6.4, 0xa3455e], [6.8, -6.9, 0xe8a050]]) box(0.8, 0.3, 0.8, c, x, 0.15, z).rotation.y = rnd();
    block(-7.3, -6.5, 1.6, 1.6, 0.05); block(7.1, -6.6, 1.4, 1.2, 0.05);
    box(0.9, 0.5, 0.6, 0x5a3a22, 4.0, 0.25, -HZ + 1.3); for (let i = 0; i < 4; i++) box(0.75, 0.16, 0.16, 0x3a2416, 4.0, 0.56 + (i % 2) * 0.12, -HZ + 1.15 + i * 0.1);
    candelabra(-HX + 1.2, 1.4, 0xc9a03a); candelabra(HX - 1.2, 1.4, 0xc9a03a);
    floatingCandles(10, [14, 12, 0], 4.6, 6.4);
  } else if (house === 'FOREST') {
    // 반지하: 나무 들보와 뿌리, 둥근 창 너머 풀숲
    const leafy = (g, w, h) => {
      const grd = g.createLinearGradient(0, 0, 0, h); grd.addColorStop(0, '#9ad8a0'); grd.addColorStop(1, '#3a6a3a');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      const r2 = rand(23);
      for (let i = 0; i < 90; i++) { g.fillStyle = ['#2f5a3a', '#4a7a3a', '#6a9a4a', '#8fe3b5'][Math.floor(r2() * 4)]; g.fillRect(Math.floor(r2() * w), 14 + Math.floor(r2() * 18), 2, 2); }
      g.fillStyle = '#e8e0a0'; g.fillRect(22, 5, 3, 3);
    };
    roundWindow(1.4, -7.2, 5.6, -HZ + 0.32, 0, leafy, 0x9ae0a0);
    roundWindow(1.4, 7.2, 5.6, -HZ + 0.32, 0, leafy, 0x9ae0a0);
    roundWindow(1.2, -HX + 0.32, 5.6, 2.7, Math.PI / 2, leafy, null);
    // 나무 들보 (벽 위쪽 가장자리)
    for (const z of [-5.5, 0, 5.5]) {
      box(W, 0.5, 0.5, 0x4a2e16, 0, WALL_H - 0.3, z).castShadow = false;
    }
    box(0.5, 0.5, L, 0x4a2e16, -HX + 0.7, WALL_H - 0.3, 0); box(0.5, 0.5, L, 0x4a2e16, HX - 0.7, WALL_H - 0.3, 0);
    // 벽을 타고 내려오는 뿌리
    for (let i = 0; i < 14; i++) {
      const side = i % 2 ? -1 : 1, z = -7 + Math.floor(i / 2) * 2.2;
      const r = box(0.22, 1.6 + rnd() * 2.4, 0.22, i % 3 ? 0x4a3420 : 0x5a3e24, side * (HX - 0.42), WALL_H - 1.6, z); r.rotation.z = (rnd() - .5) * 0.5;
    }
    for (let i = 0; i < 10; i++) { const r = box(0.24, 1.2 + rnd() * 2, 0.24, 0x4a3420, -8 + i * 1.8, WALL_H - 1.4, -HZ + 0.45); r.rotation.z = (rnd() - .5) * 0.6; }
    // 덩굴
    for (let i = 0; i < 16; i++) { const v = box(0.2, 0.9 + rnd() * 1.8, 0.2, i % 2 ? 0x2f5a3a : 0x4a7a3a, -9 + i * 1.2, WALL_H - 1.2, -HZ + 0.62); v.castShadow = false; }
    for (let i = 0; i < 8; i++) { const v = box(0.2, 0.8 + rnd() * 1.6, 0.2, 0x3a6a44, HX - 0.62, WALL_H - 1.2, -7 + i * 2); v.castShadow = false; }
    // 화분 가득
    for (const [x, z, s] of [[-8.4, -7.2, 1.3], [-7.2, -7.4, 0.9], [8.4, -7.2, 1.4], [7.2, -7.4, 1], [-8.6, 1.4, 1.1], [8.6, 1.4, 1.2], [-8.6, 7.2, 1.2], [8.6, 7.2, 1.0], [-3.6, -7.4, 0.8], [3.6, -7.4, 0.8]]) plant(x, z, s);
    // 매달린 등불 + 탁자 위 등불
    lantern(-3.2, 5.2, 1.4, 2); lantern(3.2, 5.2, 1.4, 2); lantern(0, 5.6, -0.6, 1.6);
    lantern(-6.0, 1.42, 4.4, 0); lantern(6.0, 1.42, 4.4, 0);
    const green = new THREE.PointLight(0x8fe3b5, 8, 16, 1.4); green.position.set(0, 6, -4); scene.add(green);
    const lamp = new THREE.PointLight(0xffc070, 10, 10, 1.6); lamp.position.set(0, 3, 4.4); scene.add(lamp);
    animated.push({ light: lamp, base: 10, flicker: true });
    bookshelf(HX - 1, -2.6, -Math.PI / 2, 3, 3.6);
    floatingCandles(5, [12, 10, 0], 4.6, 5.8);
  }
  return { spawnZ: HZ - 1.2, spawnW: 6 };
}

// ───────── 공통: 별이 수놓인 밤하늘 (관측탑) ─────────
function starSky() {
  // 하늘 구: 위는 깊은 남색, 지평선 근처는 보랏빛, 은하수 띠와 별을 캔버스에 찍는다. 안개 영향 X
  const tex = canvasTexture(512, 256, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#020208'); grd.addColorStop(0.3, '#070822'); grd.addColorStop(0.47, '#18143a');
    grd.addColorStop(0.53, '#2a1c40'); grd.addColorStop(0.6, '#0d0b1c'); grd.addColorStop(1, '#040408');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    const r2 = rand(91);
    for (let i = 0; i < 4200; i++) {                       // 은하수: 하늘을 비스듬히 가로지르는 뿌연 띠
      const u = r2(), x = u * w, spread = (r2() - .5) * (6 + r2() * 26);
      const y = h * 0.26 + Math.sin(u * Math.PI * 2 + 0.6) * h * 0.16 + spread;
      g.fillStyle = `rgba(${200 + r2() * 55 | 0},${180 + r2() * 60 | 0},255,${0.05 + r2() * 0.22})`;
      g.fillRect(x | 0, y | 0, 1 + (r2() < .2 ? 1 : 0), 1);
    }
    for (let i = 0; i < 1100; i++) {                       // 작은 별 (지평선 아래쪽은 구름바다라서 적게)
      const y = Math.pow(r2(), 1.15) * h * 0.58;
      g.globalAlpha = 0.35 + r2() * 0.65;
      g.fillStyle = r2() < .14 ? '#ffe9a8' : r2() < .2 ? '#a8c8ff' : '#ffffff';
      g.fillRect(r2() * w | 0, y | 0, 1, 1);
    }
    g.globalAlpha = 1;
  });
  tex.magFilter = THREE.LinearFilter;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(95, 32, 16), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false }));
  dome.renderOrder = -10;
  scene.add(dome);
  animated.push({ fn: (t) => { dome.rotation.y = t * 0.004; } });   // 하늘이 아주 천천히 돈다

  // 반짝이는 큰 별: 세 무리로 나눠서 따로 깜빡임
  const r3 = rand(33);
  for (let k = 0; k < 3; k++) {
    const n = 70, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const az = r3() * Math.PI * 2, el = 0.02 + Math.pow(r3(), 0.8) * 1.3, rr = 88;
      pos[i * 3] = Math.cos(el) * Math.sin(az) * rr; pos[i * 3 + 1] = Math.sin(el) * rr; pos[i * 3 + 2] = Math.cos(el) * Math.cos(az) * rr;
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({ color: [0xffffff, 0xffe9a8, 0xbcd4ff][k], size: 0.95 + k * 0.25, transparent: true, fog: false, depthWrite: false });
    const pts = new THREE.Points(geo, m); scene.add(pts);
    animated.push({ twinkle: m, speed: 1.3 + k * 0.7, phase: k * 2.1 });
  }

  // 달 + 달무리
  const moonTex = canvasTexture(32, 32, (g) => {
    for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
      const dx = x - 15.5, dy = y - 15.5, r = Math.hypot(dx, dy);
      if (r > 14) continue;
      const shade = (dx + dy) / 40;
      g.fillStyle = r > 13 ? '#d8cfa8' : `rgb(${246 - shade * 40 | 0},${238 - shade * 40 | 0},${210 - shade * 30 | 0})`;
      g.fillRect(x, y, 1, 1);
    }
    g.fillStyle = 'rgba(150,140,110,.55)';
    for (const [cx, cy, s] of [[10, 11, 4], [19, 18, 5], [18, 8, 2], [9, 20, 3], [23, 13, 2]]) g.fillRect(cx, cy, s, s);
  });
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, fog: false, depthWrite: false }));
  moon.position.set(-26, 16, -74); moon.scale.set(11, 11, 1); scene.add(moon);
  const haloTex = canvasTexture(64, 64, (g) => {
    const rg = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    rg.addColorStop(0, 'rgba(220,210,255,.55)'); rg.addColorStop(0.4, 'rgba(140,130,220,.18)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 64, 64);
  });
  haloTex.magFilter = THREE.LinearFilter;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, fog: false, depthWrite: false, transparent: true, blending: THREE.AdditiveBlending }));
  halo.position.copy(moon.position).add(new THREE.Vector3(0, 0, -1)); halo.scale.set(34, 34, 1); scene.add(halo);

  // 탑 아래로 펼쳐진 구름바다 + 멀리 솟은 성의 첨탑들
  const cloudTex = canvasTexture(128, 128, (g) => {
    g.fillStyle = '#0c0a1a'; g.fillRect(0, 0, 128, 128);
    const r4 = rand(57);
    for (let i = 0; i < 260; i++) {
      const x = r4() * 128, y = r4() * 128, s = 3 + r4() * 10;
      g.fillStyle = `rgba(${70 + r4() * 40 | 0},${60 + r4() * 40 | 0},${110 + r4() * 50 | 0},${0.12 + r4() * 0.2})`;
      g.fillRect(x | 0, y | 0, s | 0, (s * 0.5) | 0);
    }
  }, [6, 6]);
  const clouds = new THREE.Mesh(new THREE.CircleGeometry(92, 32), new THREE.MeshBasicMaterial({ map: cloudTex, fog: false, depthWrite: false }));
  clouds.rotation.x = -Math.PI / 2; clouds.position.y = -16; clouds.renderOrder = -9; scene.add(clouds);
  animated.push({ fn: (t) => { cloudTex.offset.set(t * 0.004, t * 0.0015); } });
  const r5 = rand(71);
  for (let i = 0; i < 9; i++) {
    const az = -1.2 + i * 0.3 + (r5() - .5) * 0.15, d = 38 + r5() * 18;
    const x = Math.sin(az) * d, z = -Math.cos(az) * d, h = 10 + r5() * 12;
    const sp = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, h, 6), new THREE.MeshBasicMaterial({ color: 0x0b0a16, fog: false }));
    body.position.y = h / 2; sp.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2, 4 + r5() * 3, 6), new THREE.MeshBasicMaterial({ color: 0x0d0c1e, fog: false }));
    roof.position.y = h + 2.6; sp.add(roof);
    for (let k = 0; k < 3; k++) if (r5() < .75) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.8), new THREE.MeshBasicMaterial({ color: 0xffc060, fog: false }));
      win.position.set(0, h * (0.35 + k * 0.2), 1.62); sp.add(win);
    }
    sp.position.set(x, -18, z); sp.lookAt(0, -18, 0);
    scene.add(sp);
  }

  // 별똥별: 몇 초마다 하늘을 가로질러 떨어짐
  const shoot = new THREE.Mesh(new THREE.PlaneGeometry(9, 0.25), new THREE.MeshBasicMaterial({ color: 0xfff4d0, transparent: true, opacity: 0, fog: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  scene.add(shoot);
  const sh = { next: 2.5, start: 0, from: new THREE.Vector3(), dir: new THREE.Vector3() };
  animated.push({ fn: (t) => {
    if (t > sh.next) {
      const az = (rnd() - .5) * 1.6;
      sh.from.set(Math.sin(az) * 80, 22 + rnd() * 20, -Math.cos(az) * 80);
      sh.dir.set(rnd() < .5 ? -1 : 1, -0.45, 0).normalize();
      sh.start = t; sh.next = t + 4 + rnd() * 5;
      shoot.lookAt(camera.position); shoot.rotation.z = Math.atan2(sh.dir.y, sh.dir.x);
    }
    const k = (t - sh.start) / 0.9;
    if (k >= 0 && k < 1) {
      shoot.position.copy(sh.from).addScaledVector(sh.dir, k * 30);
      shoot.material.opacity = Math.sin(k * Math.PI) * 0.95;
    } else shoot.material.opacity = 0;
  } });
}

/** 공부 책상 + 의자 하나 (앉은 사람은 카메라 쪽 +Z 를 본다) */
function deskSeat(x, z, wood, i) {
  const g = new THREE.Group();
  box(1.9, 0.15, 0.9, wood, 0, 1.0, 0, g);
  box(1.9, 0.08, 0.95, 0x3a2416, 0, 0.92, 0, g);
  for (const [dx, dz] of [[-.85, -.35], [.85, -.35], [-.85, .35], [.85, .35]]) box(0.12, 0.92, 0.12, 0x3a2416, dx, 0.46, dz, g);
  box(0.6, 0.04, 0.5, 0x1e2448, -0.3, 1.1, 0.05, g);                         // 별자리 지도
  box(0.06, 0.05, 0.4, 0xc9a03a, -0.3, 1.13, 0.05, g);
  box(0.2, 0.25, 0.2, 0x2a2a2a, 0.6, 1.2, -0.15, g);
  candle(0.25, 1.28, -0.3, g, 0.7);
  g.position.set(x, 0, z + 0.8); scene.add(g);
  block(x, z + 0.8, 1.9, 0.9, 0.15);
  box(0.6, 0.45, 0.6, 0x3a2416, x, 0.22, z - 0.05);
  box(0.6, 0.8, 0.12, 0x3a2416, x, 0.65, z - 0.4);
  seats.push({ x, z: z - 0.02, facing: 0 });
}

// ───────── 별 관측탑: 지붕 없이 밤하늘이 열린 탑 꼭대기 ─────────
function buildTower() {
  const R = 9.4;
  Object.assign(bounds, { minX: -8.6, maxX: 8.6, minZ: -8.6, maxZ: 8.6, r: 8.4 });
  scene.background = new THREE.Color(0x04040c);
  scene.fog = new THREE.Fog(0x0a0a1e, 34, 90);
  starSky();

  scene.add(new THREE.HemisphereLight(0x7078c0, 0x1a1008, 0.75));
  const moonL = new THREE.DirectionalLight(0xb0bcff, 0.85);
  moonL.position.set(-10, 16, -14); moonL.castShadow = true;
  moonL.shadow.mapSize.set(512, 512);
  Object.assign(moonL.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12 });
  scene.add(moonL);
  const warm = new THREE.PointLight(0xffb060, 20, 14, 1.5);
  warm.position.set(0, 4.5, 0.5); scene.add(warm);
  animated.push({ light: warm, base: 20, flicker: true });

  // 바닥: 둥근 돌판 위 나침반·별 모자이크
  const floorTop = canvasTexture(64, 64, (g) => {
    g.fillStyle = '#2a2838'; g.fillRect(0, 0, 64, 64);
    const r2 = rand(13);
    for (let y = 0; y < 64; y += 4) for (let x = 0; x < 64; x += 4) {          // 돌 타일
      g.fillStyle = r2() < .5 ? '#2e2c3e' : '#262434'; g.fillRect(x + (y % 8 ? 2 : 0), y, 4, 4);
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x, y, 4, 1);
    }
    g.strokeStyle = '#8a6a2a'; g.lineWidth = 1;
    for (const r of [30, 22, 13]) { g.beginPath(); g.arc(32, 32, r, 0, Math.PI * 2); g.stroke(); }
    g.fillStyle = '#c9a03a';
    for (let k = 0; k < 8; k++) {                                          // 나침반 바늘
      const a = k * Math.PI / 4, L = k % 2 ? 9 : 20;
      for (let s = 2; s < L; s++) g.fillRect(32 + Math.cos(a) * s | 0, 32 + Math.sin(a) * s | 0, 1, 1);
    }
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; g.fillRect(32 + Math.cos(a) * 26 | 0, 32 + Math.sin(a) * 26 | 0, 2, 2); }  // 별자리 점
    g.fillStyle = '#e8d9a0'; g.fillRect(31, 31, 2, 2);
  });
  const stoneSide = new THREE.MeshLambertMaterial({ map: stoneTexture(0x3a3848, 8, 2) });
  floorMesh = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.3, R + 0.3, 0.6, 28), [stoneSide, new THREE.MeshLambertMaterial({ map: floorTop }), stoneSide]);
  floorMesh.position.y = -0.3; floorMesh.receiveShadow = true; scene.add(floorMesh);
  // 아래로 이어지는 탑 몸통 (구름 속으로 사라짐)
  const body = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.1, R + 1.2, 18, 28, 1, true), new THREE.MeshLambertMaterial({ map: stoneTexture(0x2e2c3c, 10, 6) }));
  body.position.y = -9.6; scene.add(body);
  // 돌출 받침 (탑 꼭대기 둘레의 장식 띠)
  const corbel = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.75, R + 0.2, 0.7, 28), mat(0x2a2836));
  corbel.position.y = -0.85; scene.add(corbel);

  // 성가퀴(난간 + 톱니 모양 총안). 카메라 쪽(+Z)은 낮게 해서 안이 잘 보이게
  const N = 28, segLen = 2 * Math.PI * R / N + 0.05;
  const parapetMat = new THREE.MeshLambertMaterial({ map: stoneTexture(0x403e50, 1, 1) });
  for (let i = 0; i < N; i++) {
    const a = (i + 0.5) / N * Math.PI * 2, x = Math.sin(a) * R, z = Math.cos(a) * R;
    const front = z > 3.5, h = front ? 0.9 : 1.35;
    const seg = new THREE.Mesh(new THREE.BoxGeometry(segLen, h, 0.7), parapetMat);
    seg.position.set(x, h / 2, z); seg.lookAt(0, h / 2, 0); seg.castShadow = true; seg.receiveShadow = true; scene.add(seg);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.04, 0.12, 0.84), mat(0x4e4a5a));
    cap.position.set(x, h + 0.06, z); cap.lookAt(0, h + 0.06, 0); scene.add(cap);
    if (i % 2 === 0) {
      const mh = front ? 0.45 : 0.75;
      const mer = new THREE.Mesh(new THREE.BoxGeometry(segLen * 0.62, mh, 0.7), parapetMat);
      mer.position.set(x, h + 0.12 + mh / 2, z); mer.lookAt(0, mer.position.y, 0); mer.castShadow = true; scene.add(mer);
    }
  }
  // 등불 기둥 4개
  for (const a of [-2.3, -0.85, 0.85, 2.3]) {
    const x = Math.sin(a + Math.PI) * (R - 0.9), z = Math.cos(a + Math.PI) * (R - 0.9);
    box(0.3, 3.2, 0.3, 0x2a2416, x, 1.6, z);
    box(0.7, 0.1, 0.12, 0x2a2416, x, 3.1, z);
    lantern(x, 3.0, z, 0);
    block(x, z, 0.4, 0.4, 0.15);
  }

  // 큰 망원경 정자 (뒤쪽 가운데) — 밤하늘을 향해 비스듬히
  {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.1, 0.5, 12), mat(0x34303e)); base.position.y = 0.25; base.castShadow = true; base.receiveShadow = true; g.add(base);
    const step = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 0.18, 12), mat(0x2a2634)); step.position.y = 0.09; g.add(step);
    const mount = new THREE.Group(); mount.position.y = 0.5; g.add(mount);
    box(0.5, 2.0, 0.5, 0x5a4a2a, 0, 1.0, 0, mount);
    box(1.2, 0.3, 0.6, 0x8a6a2a, 0, 2.0, 0, mount);
    const tube = new THREE.Group(); tube.position.set(0, 2.2, 0); tube.rotation.x = -0.75; mount.add(tube);
    const t1 = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 4.6, 8), mat(0xb08a3a)); t1.position.y = 1.0; t1.castShadow = true; tube.add(t1);
    for (const y of [-0.9, 0.4, 2.0, 3.2]) { const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.14, 8), mat(0x6a4a1a)); ring.position.y = y; tube.add(ring); }
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.4, 8), new THREE.MeshBasicMaterial({ color: 0x9ab0ff })); lens.position.y = 3.31; lens.rotation.x = -Math.PI / 2; tube.add(lens);
    box(0.14, 0.14, 0.9, 0x2a2416, 0, -1.5, 0.3, tube);   // 접안부
    g.position.set(0, 0, -6.4); scene.add(g);
    animated.push({ fn: (t) => { mount.rotation.y = Math.sin(t * 0.12) * 0.5; } });
    block(0, -6.4, 3.6, 3.4, 0.05);
  }
  // 혼천의 (고리들이 서로 다른 축으로 천천히 돎)
  {
    const g = new THREE.Group();
    box(0.7, 1.2, 0.7, 0x3a2a1a, 0, 0.6, 0, g); box(0.9, 0.12, 0.9, 0x8a6a2a, 0, 1.25, 0, g);
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 0), new THREE.MeshBasicMaterial({ color: 0xffcf5a })); core.position.y = 2.2; g.add(core);
    const rings = [];
    for (let k = 0; k < 3; k++) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.75 - k * 0.12, 0.05, 4, 18), mat(k === 1 ? 0xd8b45a : 0xa8823a));
      r.position.y = 2.2; r.rotation.x = k * 1.1; g.add(r); rings.push(r);
    }
    g.position.set(-4.9, 0, -4.4); scene.add(g); block(-4.9, -4.4, 0.9, 0.9, 0.15);
    animated.push({ fn: (t, dt) => { rings[0].rotation.y += dt * 0.5; rings[1].rotation.x += dt * 0.35; rings[2].rotation.z += dt * 0.6; } });
  }
  // 아스트롤라베 (세워진 황동 원판)
  {
    const g = new THREE.Group();
    box(0.5, 1.4, 0.5, 0x3a2a1a, 0, 0.7, 0, g);
    const disc = new THREE.Group(); disc.position.y = 2.2; g.add(disc);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.08, 16), mat(0xb08a3a)); plate.rotation.x = Math.PI / 2; disc.add(plate);
    const rete = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.04, 4, 16), mat(0xe0c060)); rete.position.z = 0.06; disc.add(rete);
    box(1.3, 0.06, 0.04, 0x6a4a1a, 0, 0, 0.08, disc);
    box(0.2, 0.2, 0.12, 0x6a4a1a, 0, 0.88, 0, disc);
    g.position.set(4.9, 0, -4.4); g.rotation.y = -0.4; scene.add(g); block(4.9, -4.4, 0.8, 0.8, 0.15);
    animated.push({ fn: (t) => { disc.rotation.z = t * 0.25; rete.rotation.z = -t * 0.4; } });
  }
  // 별자리 지도를 올린 독서대 2개
  const chartTex = canvasTexture(16, 12, (g) => {
    g.fillStyle = '#1a1e40'; g.fillRect(0, 0, 16, 12); g.fillStyle = '#c9a03a'; g.fillRect(0, 0, 16, 1); g.fillRect(0, 11, 16, 1);
    g.fillStyle = '#e8d9a0'; for (const [x, y] of [[3, 3], [6, 5], [9, 4], [12, 7], [5, 8], [10, 9]]) g.fillRect(x, y, 1, 1);
    g.fillStyle = 'rgba(232,217,160,.45)'; g.fillRect(4, 4, 2, 1); g.fillRect(7, 4, 2, 1); g.fillRect(10, 5, 1, 2); g.fillRect(6, 6, 1, 2);
  });
  for (const [x, z, ry] of [[-6.9, 1.2, Math.PI / 2], [6.9, 1.2, -Math.PI / 2]]) {
    const g = new THREE.Group();
    box(0.25, 1.2, 0.25, 0x3a2416, 0, 0.6, 0, g);
    box(0.7, 0.08, 0.7, 0x3a2416, 0, 0.04, 0, g);
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.06, 0.75), [mat(0x3a2416), mat(0x3a2416), new THREE.MeshLambertMaterial({ map: chartTex }), mat(0x3a2416), mat(0x3a2416), mat(0x3a2416)]);
    top.position.set(0, 1.3, 0); top.rotation.x = 0.45; g.add(top);
    g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); block(x, z, 0.8, 0.8, 0.12);
  }
  // 작은 망원경 (삼각대) 둘: 바깥 하늘을 향함
  for (const [x, z, ry] of [[-6.2, -2.4, -2.2], [6.2, -2.4, 2.2]]) {
    const g = new THREE.Group();
    for (let k = 0; k < 3; k++) { const leg = box(0.08, 1.5, 0.08, 0x3a2416, Math.sin(k * 2.1) * 0.3, 0.7, Math.cos(k * 2.1) * 0.3, g); leg.rotation.z = Math.sin(k * 2.1) * 0.35; leg.rotation.x = -Math.cos(k * 2.1) * 0.35; }
    const tb = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 1.3, 6), mat(0xb08a3a)); tb.position.set(0, 1.55, 0.2); tb.rotation.x = 1.0; tb.castShadow = true; g.add(tb);
    g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g); block(x, z, 0.7, 0.7, 0.1);
  }
  // 아래층으로 내려가는 나선 계단 입구 (앞쪽 왼편)
  {
    const sx = -5.0, sz = 5.2;
    const hole = new THREE.Mesh(new THREE.CircleGeometry(1.35, 14), new THREE.MeshBasicMaterial({ color: 0x050308 }));
    hole.rotation.x = -Math.PI / 2; hole.position.set(sx, 0.012, sz); scene.add(hole);
    for (let k = 0; k < 7; k++) {
      const a = k * 0.75, y = -0.15 - k * 0.32;
      const st = box(1.1, 0.14, 0.5, k < 3 ? 0x4a4658 : 0x2a2834, sx + Math.cos(a) * 0.72, y, sz + Math.sin(a) * 0.72);
      st.rotation.y = -a; st.castShadow = false;
    }
    const post = box(0.16, 1.1, 0.16, 0x2a1a10, sx, 0.55, sz);
    const rail = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.05, 4, 16, Math.PI * 1.5), mat(0x6a4a2a)); rail.rotation.x = -Math.PI / 2; rail.rotation.z = 0.8; rail.position.set(sx, 0.95, sz); scene.add(rail);
    for (let k = 0; k < 6; k++) { const a = 0.8 + k * Math.PI * 1.5 / 5; box(0.08, 0.95, 0.08, 0x3a2416, sx + Math.cos(a) * 1.4, 0.47, sz - Math.sin(a) * 1.4); }
    const glow = new THREE.PointLight(0xff9a4a, 5, 4, 1.6); glow.position.set(sx, -0.6, sz); scene.add(glow);
    block(sx, sz, 2.6, 2.6, 0.1);
    void post;
  }
  // 책상 두 줄 (가운데) + 성가퀴 쪽 돌 벤치
  const wood = 0x5a3a22;
  [-3.6, -1.2, 1.2, 3.6].forEach((x, i) => deskSeat(x, -2.4, wood, i));
  [-2.4, 0, 2.4].forEach((x, i) => deskSeat(x, 1.0, wood, i + 4));
  for (const side of [-1, 1]) {
    const bx = side * 7.5;
    box(0.9, 0.45, 3.6, 0x4a4658, bx, 0.22, 3.0);
    box(1.0, 0.08, 3.7, 0x5a566a, bx, 0.48, 3.0);
    box(0.7, 0.06, 3.2, 0x22264a, bx, 0.53, 3.0);   // 남색 방석
    block(bx, 3.0, 0.9, 3.6, 0.05);
    for (const dz of [-1.1, 0, 1.1]) seats.push({ x: bx - side * 0.05, z: 3.0 + dz, facing: -side * Math.PI / 2, bench: true });
  }
  floatingCandles(7, [10, 9, -1], 4.2, 5.4);
  return { spawnZ: 6.4, spawnW: 3 };
}

// ───────── 비밀의 방: 뱀 기둥이 늘어선 지하 홀 ─────────
function buildSecretChamber() {
  const W = 14, L = 28, HX = W / 2, HZ = L / 2, WALL_H = 9;
  Object.assign(bounds, { minX: -HX + 0.8, maxX: HX - 0.8, minZ: -HZ + 0.8, maxZ: HZ - 0.6 });
  scene.background = new THREE.Color(0x030605);
  scene.fog = new THREE.Fog(0x050a08, 26, 60);
  scene.add(new THREE.HemisphereLight(0x6f9a84, 0x0a120e, 1.15));
  const dl = new THREE.DirectionalLight(0xa8e8c0, 0.6);
  dl.position.set(4, 14, 10); dl.castShadow = true; dl.shadow.mapSize.set(512, 512);
  Object.assign(dl.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16 });
  scene.add(dl);

  floorMesh = new THREE.Mesh(new THREE.BoxGeometry(W, 0.4, L), new THREE.MeshLambertMaterial({ map: tileTexture(0x26322e, 0x1e2925, 7, 14) }));
  floorMesh.position.y = -0.2; floorMesh.receiveShadow = true; scene.add(floorMesh);
  // 가운데 통로 깔개 (낡은 초록 카펫)
  box(3.4, 0.04, L - 4, 0x1e3a2a, 0, 0.02, 0.5); box(3.0, 0.05, L - 4.4, 0x2a4a34, 0, 0.03, 0.5);

  const stone = new THREE.MeshLambertMaterial({ map: stoneTexture(0x2e3834, 5, 4) });
  box(W, WALL_H, 0.6, stone, 0, WALL_H / 2, -HZ);
  box(0.6, WALL_H, L, new THREE.MeshLambertMaterial({ map: stoneTexture(0x2e3834, 9, 4) }), -HX, WALL_H / 2, 0);
  box(0.6, WALL_H, L, new THREE.MeshLambertMaterial({ map: stoneTexture(0x2e3834, 9, 4) }), HX, WALL_H / 2, 0);

  // 양쪽 물길 (초록빛으로 일렁임)
  const waterTex = canvasTexture(16, 16, (g) => {
    g.fillStyle = '#0a2a20'; g.fillRect(0, 0, 16, 16);
    const r2 = rand(19);
    for (let i = 0; i < 26; i++) { g.fillStyle = r2() < .5 ? '#145a3e' : '#0e3e2c'; g.fillRect(r2() * 16 | 0, r2() * 16 | 0, 2 + (r2() * 3 | 0), 1); }
    g.fillStyle = '#3adf9a'; for (let i = 0; i < 5; i++) g.fillRect(r2() * 16 | 0, r2() * 16 | 0, 1, 1);
  }, [1, 14]);
  const water = new THREE.MeshBasicMaterial({ map: waterTex, transparent: true, opacity: 0.92 });
  for (const s of [-1, 1]) {
    const x = s * 5.3;
    const wm = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, L - 1.2), water); wm.position.set(x, 0.01, 0); scene.add(wm);
    box(0.22, 0.24, L - 1.2, 0x3a4842, x - 0.86, 0.12, 0); box(0.22, 0.24, L - 1.2, 0x3a4842, x + 0.86, 0.12, 0);
    block(x, 0, 1.9, L, 0.05);
    const gl = new THREE.PointLight(0x3adf8a, 7, 16, 1.5); gl.position.set(x, 0.9, -2); scene.add(gl);
  }
  animated.push({ fn: (t) => { waterTex.offset.y = -t * 0.05; waterTex.offset.x = Math.sin(t * 0.7) * 0.03; } });

  // 뱀이 감아 오르는 돌기둥 (뱀 마디는 InstancedMesh 하나로 그려서 가볍게)
  const pillarZ = [-9.5, -5, -0.5, 4, 8.5];
  const coilN = 20, coil = new THREE.InstancedMesh(new THREE.BoxGeometry(0.36, 0.3, 0.36), mat(0xffffff), pillarZ.length * 2 * coilN);
  coil.castShadow = true;
  const dummy = new THREE.Object3D(), cA = new THREE.Color(0x3e5244), cB = new THREE.Color(0x4e6450);
  let ci = 0;
  const pillarStone = new THREE.MeshLambertMaterial({ map: stoneTexture(0x3a4440, 1, 3) });
  for (const z of pillarZ) for (const s of [-1, 1]) {
    const x = s * 3.6;
    box(1.4, 0.4, 1.4, 0x2e3834, x, 0.2, z);
    box(0.9, WALL_H - 1, 0.9, pillarStone, x, (WALL_H - 1) / 2, z);
    box(1.4, 0.5, 1.4, 0x2e3834, x, WALL_H - 0.75, z);
    for (let k = 0; k < coilN; k++) {
      const a = k * 0.9 + (s > 0 ? Math.PI : 0), y = 0.7 + k * 0.29;
      dummy.position.set(x + Math.cos(a) * 0.58, y, z + Math.sin(a) * 0.58);
      dummy.rotation.set(0, -a, 0.25); const sc = k > coilN - 4 ? 0.85 : 1; dummy.scale.set(sc, sc, sc); dummy.updateMatrix();
      coil.setMatrixAt(ci, dummy.matrix); coil.setColorAt(ci, k % 2 ? cA : cB); ci++;
    }
    // 뱀 머리: 통로 쪽을 내려다봄
    const hy = 0.7 + coilN * 0.29 + 0.1, hx = x - s * 0.62;
    const head = new THREE.Group();
    box(0.55, 0.36, 0.75, 0x4e6450, 0, 0, 0, head);
    box(0.45, 0.14, 0.4, 0x3e5244, 0, -0.2, 0.2, head);
    for (const e of [-1, 1]) box(0.09, 0.09, 0.09, 0x6aff9a, e * 0.2, 0.1, 0.3, head, { emissive: 0x3aff7a, emissiveIntensity: 1 }).castShadow = false;
    head.position.set(hx, hy, z); head.rotation.y = -s * Math.PI / 2; head.rotation.x = 0.35; scene.add(head);
    block(x, z, 1.4, 1.4, 0.05);
    if (Math.abs(z) < 5) torch(x - s * 0.5, 3.0, z + 0.75, -s * Math.PI / 2);
  }
  coil.instanceMatrix.needsUpdate = true; if (coil.instanceColor) coil.instanceColor.needsUpdate = true;
  scene.add(coil);

  // 맨 끝의 거대한 돌 얼굴 (두건 쓴 수호자, 눈이 초록빛)
  {
    const z0 = -HZ + 0.4, g = new THREE.Group();
    for (let k = 0; k < 3; k++) box(9 - k * 1.4, 0.35, 1.2, 0x2a3430, 0, 0.17 + k * 0.35, 3.2 - k * 0.5, g);   // 계단
    box(8.4, 8.6, 2.2, 0x26302c, 0, 4.9, 0.9, g);                  // 두건
    box(7.0, 1.0, 2.6, 0x2c3632, 0, 8.6, 1.0, g);
    box(4.8, 6.0, 1.2, 0x3e4a44, 0, 4.6, 2.0, g);                  // 얼굴
    box(5.2, 0.6, 1.5, 0x34403a, 0, 6.5, 2.2, g);                  // 이마 주름
    box(5.0, 0.35, 1.4, 0x34403a, 0, 7.3, 2.1, g);
    for (const e of [-1, 1]) {
      box(1.2, 0.7, 0.4, 0x070c0a, e * 1.15, 5.8, 2.55, g);      // 눈구멍
      box(0.5, 0.36, 0.2, 0x7aff9a, e * 1.15, 5.8, 2.72, g, { emissive: 0x3aff7a, emissiveIntensity: 1 }).castShadow = false;
    }
    box(0.9, 1.7, 0.9, 0x44504a, 0, 4.7, 2.7, g);                  // 코
    box(2.4, 1.0, 0.4, 0x020403, 0, 3.0, 2.62, g);                 // 다문 듯 열린 입 (어둡게)
    box(2.8, 0.25, 0.5, 0x34403a, 0, 3.6, 2.66, g);
    [[3.8, 2.3], [3.0, 1.5], [2.2, 0.8], [1.4, 0.2]].forEach(([w, y], k) => box(w, 0.75, 1.1 - k * 0.1, k % 2 ? 0x3a4640 : 0x36423c, 0, y + 0.15, 2.3 + k * 0.08, g));   // 수염
    for (const e of [-1, 1]) {                                     // 얼굴 양옆을 감싸는 큰 돌뱀
      for (let k = 0; k < 9; k++) box(0.8, 0.8, 0.8, k % 2 ? 0x3e5244 : 0x4e6450, e * (4.6 - Math.sin(k * 0.4) * 0.4), 0.6 + k * 0.85, 2.4, g);
      const hd = box(1.1, 0.7, 1.4, 0x4e6450, e * 3.6, 8.4, 2.8, g); hd.rotation.y = e * 0.5;
      box(0.14, 0.14, 0.14, 0x6aff9a, e * 3.3, 8.6, 3.5, g, { emissive: 0x3aff7a, emissiveIntensity: 1 });
    }
    g.position.set(0, 0, z0); scene.add(g);
    const eyeL = new THREE.PointLight(0x5aff9a, 16, 16, 1.4); eyeL.position.set(0, 5.6, z0 + 4.6); scene.add(eyeL);
    animated.push({ fn: (t) => { eyeL.intensity = 13 + Math.sin(t * 0.9) * 4; } });
    block(0, z0 + 1.8, 10.6, 4.2, 0.1);
  }

  // 공부할 수 있는 돌 탁자 3개 (양쪽 돌 벤치에 앉음)
  for (const z of [-6.0, -1.6, 2.8]) {
    const g = new THREE.Group();
    box(2.8, 0.22, 1.3, 0x4a5650, 0, 1.0, 0, g);
    box(0.6, 0.9, 0.8, 0x3a4440, -0.9, 0.45, 0, g); box(0.6, 0.9, 0.8, 0x3a4440, 0.9, 0.45, 0, g);
    box(0.7, 0.06, 0.5, 0x5a3a2a, -0.5, 1.14, 0.1, g);             // 오래된 책
    box(0.5, 0.05, 0.4, 0xd8c8a0, 0.6, 1.13, -0.1, g);             // 양피지
    candle(0.0, 1.31, 0.05, g, 0.85); candle(1.1, 1.31, 0.3, g, 0.6);
    g.position.set(0, 0, z); scene.add(g);
    block(0, z, 2.8, 1.3, 0.1);
    for (const side of [-1, 1]) {
      const bz = z + side * 1.05;
      box(2.6, 0.45, 0.55, 0x3a4440, 0, 0.22, bz);
      box(2.7, 0.06, 0.62, 0x4a5650, 0, 0.47, bz);
      for (const dx of [-0.65, 0.65]) seats.push({ x: dx, z: bz, facing: side < 0 ? 0 : Math.PI, bench: true });
    }
  }
  const warm = new THREE.PointLight(0xffb060, 14, 13, 1.6); warm.position.set(0, 4, -1.6); scene.add(warm);
  animated.push({ light: warm, base: 14, flicker: true });
  floatingCandles(9, [5, 20, -1], 4.2, 6.0);
  // 바닥에 깔리는 초록 안개
  {
    const n = 90, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (rnd() - .5) * (W - 2); pos[i * 3 + 1] = 0.15 + rnd() * 0.6; pos[i * 3 + 2] = (rnd() - .5) * (L - 2); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pm = new THREE.PointsMaterial({ color: 0x5adf9a, size: 0.35, transparent: true, opacity: 0.18, depthWrite: false });
    const mist = new THREE.Points(geo, pm); scene.add(mist);
    animated.push({ fn: (t) => { mist.position.x = Math.sin(t * 0.2) * 0.6; pm.opacity = 0.14 + Math.sin(t * 0.5) * 0.05; } });
  }
  for (const z of [6, -2, -9]) {                     // 통로 가운데로 이어지는 은은한 초록 빛
    const pl = new THREE.PointLight(0x48d890, 6, 14, 1.6); pl.position.set(0, 3.2, z); scene.add(pl);
  }
  return { spawnZ: HZ - 4, spawnW: 3 };
}

// ───────── 필요의 방: 필요한 모습으로 나타나는, 잡동사니 가득한 아늑한 방 ─────────
function buildRequirement() {
  const W = 18, L = 18, HX = W / 2, HZ = L / 2, WALL_H = 9;
  Object.assign(bounds, { minX: -HX + 0.8, maxX: HX - 0.8, minZ: -HZ + 0.8, maxZ: HZ - 0.6 });
  scene.background = new THREE.Color(0x120a06);
  scene.fog = new THREE.Fog(0x120a06, 26, 46);
  scene.add(new THREE.HemisphereLight(0xffd0a0, 0x2a1408, 0.85));
  const dl = new THREE.DirectionalLight(0xffd0a0, 0.45);
  dl.position.set(6, 14, 8); dl.castShadow = true; dl.shadow.mapSize.set(512, 512);
  Object.assign(dl.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12 });
  scene.add(dl);
  const warm = new THREE.PointLight(0xffc070, 26, 18, 1.4); warm.position.set(0, 5.2, 0); scene.add(warm);
  animated.push({ light: warm, base: 26, flicker: true });

  floorMesh = new THREE.Mesh(new THREE.BoxGeometry(W, 0.4, L), new THREE.MeshLambertMaterial({ map: woodTexture(0x6a4628, 6, 6) }));
  floorMesh.position.y = -0.2; floorMesh.receiveShadow = true; scene.add(floorMesh);
  const stone = new THREE.MeshLambertMaterial({ map: stoneTexture(0x4a3a32, 6, 3) });
  box(W, WALL_H, 0.6, stone, 0, WALL_H / 2, -HZ);
  box(0.6, WALL_H, L, new THREE.MeshLambertMaterial({ map: stoneTexture(0x4a3a32, 6, 3) }), -HX, WALL_H / 2, 0);
  box(0.6, WALL_H, L, new THREE.MeshLambertMaterial({ map: stoneTexture(0x4a3a32, 6, 3) }), HX, WALL_H / 2, 0);
  box(W, 1.6, 0.2, 0x3a2414, 0, 0.8, -HZ + 0.4); box(0.2, 1.6, L, 0x3a2414, -HX + 0.4, 0.8, 0); box(0.2, 1.6, L, 0x3a2414, HX - 0.4, 0.8, 0);

  // 천장까지 쌓인 잡동사니 더미 (모두 InstancedMesh 하나: 색·크기·기울기만 다르게)
  const heaps = [[-6.4, -6.6, 7.5], [6.4, -6.6, 8], [-7.0, -2.2, 5], [7.0, -2.4, 6], [-7.0, 6.4, 4.5], [7.0, 6.6, 5], [-3.2, -7.4, 3], [3.4, -7.4, 3.5]];
  const palette = [0x5a3a22, 0x6a4a2a, 0x3a2416, 0x7a5a3a, 0x8a2a28, 0x2a3a5a, 0x3a5a3a, 0x6a2a4a, 0x8a7a5a, 0xd8a83a, 0xc9a03a, 0x4a3a30];
  const junk = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat(0xffffff), 420);
  junk.castShadow = true; junk.receiveShadow = true;
  const d = new THREE.Object3D(), col = new THREE.Color();
  let ji = 0;
  const r2 = rand(29);
  const put = (x, y, z, w, h, dd, c, ry = 0, rz = 0) => {
    if (ji >= 420) return;
    d.position.set(x, y, z); d.rotation.set(0, ry, rz); d.scale.set(w, h, dd); d.updateMatrix();
    junk.setMatrixAt(ji, d.matrix); junk.setColorAt(ji, col.setHex(c)); ji++;
  };
  for (const [hx, hz, top] of heaps) {
    let y = 0;
    while (y < top) {
      const spread = 1.6 * (1 - y / (top + 1)) + 0.3;
      const kind = r2();
      const x = hx + (r2() - .5) * spread * 2, z = hz + (r2() - .5) * spread * 2, ry = r2() * Math.PI, rz = (r2() - .5) * 0.3;
      let h;
      if (kind < 0.25) { h = 0.6 + r2() * 0.5; put(x, y + h / 2, z, 1 + r2() * 0.6, h, 0.7 + r2() * 0.4, palette[r2() * 4 | 0], ry, rz); }              // 상자·궤짝
      else if (kind < 0.4) { h = 1.6 + r2() * 1.2; put(x, y + h / 2, z, 1.0, h, 0.6, palette[r2() * 4 | 0], ry, rz * 0.5); }                         // 옷장
      else if (kind < 0.6) {                                                                                                                  // 의자 (거꾸로 놓이기도)
        h = 0.9; const c = palette[r2() * 4 | 0];
        put(x, y + 0.45, z, 0.6, 0.1, 0.6, c, ry, rz); put(x, y + 0.75, z, 0.6, 0.6, 0.1, c, ry, rz); put(x, y + 0.2, z, 0.5, 0.4, 0.5, c, ry, rz);
      } else if (kind < 0.75) { h = 0.4; for (let k = 0; k < 4; k++) put(x, y + 0.06 + k * 0.1, z, 0.6, 0.09, 0.45, palette[4 + (r2() * 4 | 0)], ry + k * 0.2, 0); }   // 책더미
      else if (kind < 0.87) { h = 0.35; put(x, y + 0.17, z, 0.5, 0.35, 0.4, palette[9 + (r2() * 2 | 0)], ry, rz); }                               // 금빛 보물
      else { h = 0.15; put(x, y + 0.6, z, 1.0, 1.2, 0.1, palette[4 + (r2() * 4 | 0)], ry, 0.15); }                                               // 액자
      y += h * (0.55 + r2() * 0.3);
    }
    block(hx, hz, 2.6, 2.6, 0.05);
  }
  junk.count = ji;
  junk.instanceMatrix.needsUpdate = true; if (junk.instanceColor) junk.instanceColor.needsUpdate = true;
  scene.add(junk);

  // 둥둥 떠 있는 물건들 (마법)
  const floaters = [];
  for (let i = 0; i < 6; i++) {
    const m = box(0.4 + rnd() * 0.4, 0.3 + rnd() * 0.3, 0.4, palette[(i * 5) % palette.length], (rnd() - .5) * 10, 5 + rnd() * 1.5, -4 + rnd() * 6);
    floaters.push({ m, base: m.position.y, ph: rnd() * 6 });
  }
  animated.push({ fn: (t, dt) => { for (const f of floaters) { f.m.position.y = f.base + Math.sin(t * 0.9 + f.ph) * 0.3; f.m.rotation.y += dt * 0.4; f.m.rotation.x = Math.sin(t * 0.5 + f.ph) * 0.3; } } });

  // 아늑한 공부 구석: 카펫 + 소파 + 안락의자 + 빈백 + 찻상
  box(8, 0.05, 6.4, 0x6a1e22, 0, 0.03, -0.6); box(7.4, 0.06, 5.8, 0xc9a03a, 0, 0.04, -0.6); box(7.0, 0.07, 5.4, 0x8a2a28, 0, 0.045, -0.6);
  const P = { sofa: 0x7a2a22, trim: 0xc9a03a, cushion: 0xe0b84a };
  sofa(0, -3.4, 0, 3, P);
  sofa(-3.3, -1.2, 0.6, 1, P);
  sofa(3.3, -1.2, -0.6, 1, { sofa: 0x2a4a3a, trim: 0xc9a03a, cushion: 0xd8b060 });
  {
    const g = new THREE.Group();
    box(1.8, 0.12, 1.0, 0x5a3a22, 0, 0.55, 0, g); box(1.6, 0.5, 0.8, 0x3a2416, 0, 0.25, 0, g);
    box(0.3, 0.3, 0.3, 0xe8dcc0, -0.4, 0.75, 0, g); box(0.12, 0.08, 0.06, 0xe8dcc0, -0.2, 0.8, 0, g);   // 찻주전자
    box(0.5, 0.12, 0.35, 0x2a3a5a, 0.4, 0.67, 0.1, g);
    candle(0.1, 0.81, -0.25, g, 0.7);
    g.position.set(0, 0, -1.2); scene.add(g); block(0, -1.2, 1.8, 1.0, 0.1);
  }
  for (const [x, z, f, c] of [[-4.2, 1.8, 2.3, 0x6a2a4a], [4.2, 1.8, -2.3, 0x2a3a5a], [0, 1.9, Math.PI, 0xc9a03a]]) {          // 빈백
    const g = new THREE.Group();
    box(1.1, 0.42, 1.1, c, 0, 0.21, 0, g); box(0.9, 0.22, 0.9, new THREE.Color(c).offsetHSL(0, 0, 0.06).getHex(), 0, 0.5, -0.05, g);
    box(1.0, 0.5, 0.35, c, 0, 0.55, -0.42, g);
    g.position.set(x, 0, z); g.rotation.y = f; scene.add(g);
    block(x, z, 1.1, 1.1, 0.02);
    seats.push({ x, z, facing: f, bench: true });
  }
  // 책장 두 개 (뒤쪽 가운데)
  bookshelf(-1.7, -HZ + 1, 0, 2.6, 5.2); bookshelf(1.7, -HZ + 1, 0, 2.6, 5.2);
  // 낡은 피아노 + 의자 (왼쪽 벽)
  {
    const g = new THREE.Group();
    box(2.6, 2.1, 0.9, 0x1e1214, 0, 1.05, 0, g);
    box(2.6, 0.14, 0.6, 0x1e1214, 0, 1.0, 0.7, g);
    box(2.4, 0.05, 0.42, 0xe8dcc0, 0, 1.09, 0.76, g);
    for (let k = 0; k < 10; k++) if (k % 7 !== 2 && k % 7 !== 6) box(0.1, 0.05, 0.24, 0x101010, -1.05 + k * 0.23, 1.14, 0.66, g);
    box(1.2, 0.5, 0.06, 0xd8c8a0, 0, 1.55, 0.47, g).rotation.x = -0.2;   // 악보
    candle(-0.9, 2.3, 0, g, 0.8); candle(0.9, 2.3, 0, g, 0.8);
    g.position.set(-HX + 1.0, 0, 2.4); g.rotation.y = Math.PI / 2; scene.add(g);
    block(-HX + 1.0, 2.4, 1.6, 2.6, 0.05);
    box(0.6, 0.5, 1.2, 0x2a1810, -HX + 2.5, 0.25, 2.4);
    seats.push({ x: -HX + 2.5, z: 2.4, facing: -Math.PI / 2, bench: true });
    block(-HX + 2.5, 2.4, 0.5, 1.2, 0.0);
  }
  // 오른쪽 공부 탁자 (의자 4)
  studyTable(5.0, 2.6, { sofa: 0x7a2a22 }, 0x6a4a2a);
  // 매달린 등불 여러 개
  for (const [x, z, h] of [[-3, -3, 2.6], [3, -3, 2.2], [0, 0.8, 3], [-5, 2, 2.4], [5, 4.4, 2.8], [-2, 4.8, 2], [2.6, 5.6, 2.5]]) lantern(x, 5.4 + (3 - h) * 0.4, z, h);
  const l2 = new THREE.PointLight(0xffb060, 12, 12, 1.6); l2.position.set(-4, 3.2, 3); scene.add(l2);
  floatingCandles(8, [12, 10, 0], 4.6, 6.2);

  // 들어오는 순간 반짝: 금빛 가루가 솟아오르고, 왼쪽 벽엔 방금 나타난 문이 빛난다
  {
    const n = 180, pos = new Float32Array(n * 3), vel = [];
    for (let i = 0; i < n; i++) { pos[i * 3] = (rnd() - .5) * 6; pos[i * 3 + 1] = rnd() * 0.6; pos[i * 3 + 2] = HZ - 2 + (rnd() - .5) * 3; vel.push(0.6 + rnd() * 1.6); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pm = new THREE.PointsMaterial({ color: 0xffe08a, size: 0.14, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending });
    const sparks = new THREE.Points(geo, pm); scene.add(sparks);
    animated.push({ fn: (t, dt) => {
      if (!sparks.visible) return;
      const k = t / 4;
      if (k > 1) { sparks.visible = false; return; }
      const p = geo.attributes.position;
      for (let i = 0; i < n; i++) { p.setY(i, p.getY(i) + vel[i] * dt); p.setX(i, p.getX(i) * (1 + dt * 0.15)); }
      p.needsUpdate = true; pm.opacity = 1 - k;
    } });
    const doorG = new THREE.Group();
    box(1.8, 3.2, 0.12, 0x3a2414, 0, 1.6, 0, doorG);
    for (const [w, h, x, y] of [[0.14, 3.4, -0.98, 1.7], [0.14, 3.4, 0.98, 1.7], [2.1, 0.14, 0, 3.35]]) box(w, h, 0.16, 0xffd27a, x, y, 0.03, doorG, { emissive: 0xffa040, emissiveIntensity: 1 }).castShadow = false;
    box(0.14, 0.14, 0.1, 0xd8a83a, 0.6, 1.5, 0.1, doorG);
    doorG.position.set(-HX + 0.38, 0, 6.6); doorG.rotation.y = Math.PI / 2; scene.add(doorG);
    const doorL = new THREE.PointLight(0xffc060, 6, 6, 1.6); doorL.position.set(-HX + 1.4, 2, 6.6); scene.add(doorL);
    animated.push({ fn: (t) => { doorL.intensity = 4 + Math.sin(t * 2) * 2 + (t < 3 ? (3 - t) * 6 : 0); } });
  }
  return { spawnZ: HZ - 1.4, spawnW: 3 };
}

// ───────── 노크턴 대도서관: 2층 높이 고딕 도서관 ─────────
// 책등은 전부 InstancedMesh 하나로 (수천 권이어도 그리기 한 번)
function buildGrandLibrary() {
  const W = 30, L = 30, HX = W / 2, HZ = L / 2, WALL_H = 13.5, GAL_Y = 5.2, GAL_D = 2.6;
  Object.assign(bounds, { minX: -HX + 3.4, maxX: HX - 3.4, minZ: -10.4, maxZ: HZ - 0.8 });
  scene.background = new THREE.Color(0x07070f);
  scene.fog = new THREE.Fog(0x07070f, 34, 62);

  // 빛: 차가운 달빛(창) + 따뜻한 램프 빛(탁자)
  scene.add(new THREE.HemisphereLight(0x8a96d0, 0x2a1a10, 0.7));
  const moon = new THREE.DirectionalLight(0xa8b8ff, 0.75);
  moon.position.set(-12, 20, -10); moon.castShadow = true; moon.shadow.mapSize.set(1024, 1024);
  Object.assign(moon.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, far: 60 });
  scene.add(moon);
  for (const [x, z] of [[-6, -4.6], [6, -4.6], [-6, 1.4], [6, 1.4]]) {
    const l = new THREE.PointLight(0xffc06a, 9, 9, 1.5); l.position.set(x, 2.6, z); scene.add(l);
    animated.push({ light: l, base: 9, flicker: true });
  }
  const hall = new THREE.PointLight(0xffb060, 18, 26, 1.3); hall.position.set(0, 8, 2); scene.add(hall);

  // 바닥: 짙은 마루 + 가운데 긴 통로 카펫
  floorMesh = new THREE.Mesh(new THREE.BoxGeometry(W, 0.4, L), new THREE.MeshLambertMaterial({ map: woodTexture(0x3e2616, 10, 10) }));
  floorMesh.position.y = -0.2; floorMesh.receiveShadow = true; scene.add(floorMesh);
  outerGround(0x2a2630);
  rug(3.6, 20, 0, 3.6, '#24402e', '#4a1e24');
  rug(5.2, 3.6, 8.6, 9.6, '#4a1e24', '#24402e');

  // 벽 (뒤 + 양옆) + 천장 들보
  const stone = new THREE.MeshLambertMaterial({ map: stoneTexture(0x3e3848, 7, 4) });
  box(W, WALL_H, 0.6, stone, 0, WALL_H / 2, -HZ);
  box(0.6, WALL_H, L, new THREE.MeshLambertMaterial({ map: stoneTexture(0x3e3848, 7, 4) }), -HX, WALL_H / 2, 0);
  box(0.6, WALL_H, L, new THREE.MeshLambertMaterial({ map: stoneTexture(0x3e3848, 7, 4) }), HX, WALL_H / 2, 0);
  const beam = mat(0x24160c), beamTrim = mat(0x3a2416), darkWood = mat(0x2a180e), midWood = mat(0x3e2616), trim = mat(0x5a3a22), brass = mat(0xb08a3a, { emissive: 0x1a1000 });
  const ceil = new THREE.Mesh(new THREE.BoxGeometry(W, 0.3, L), new THREE.MeshLambertMaterial({ map: woodTexture(0x22140c, 8, 8) }));
  ceil.position.y = WALL_H + 0.15; scene.add(ceil);
  for (let z = -HZ + 1.5; z < HZ; z += 3) {
    bbox(beam, W - 0.6, 0.5, 0.4, T(), 0, WALL_H - 0.25, z);
    for (const sx of [-1, 1]) bbox(beamTrim, 0.4, 1.4, 0.4, T(), sx * (HX - 0.5), WALL_H - 1.0, z, 0, sx * 0.5);   // 까치발
  }
  bbox(beam, 0.5, 0.5, L, T(), 0, WALL_H - 0.6, 0);

  // ── 책장 + 책등 ──
  const MAX_BOOKS = 4200;
  const books = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), MAX_BOOKS);
  books.castShadow = false; books.receiveShadow = true;
  const bookColors = [0x6a2a35, 0x2f4a3a, 0x3a3f6b, 0x7a5a2a, 0x4a2f4a, 0x5a3a22, 0x8a7a5a, 0x2a5a5a, 0x8a3a24, 0x1e2a44, 0xa8884a, 0x3a5a2a];
  const rbk = rand(53), col = new THREE.Color(), dm = new THREE.Matrix4(), sc = new THREE.Matrix4();
  let nb = 0;
  const putBook = (base, x, y, z, w, h, d, c, lean = 0) => {
    if (nb >= MAX_BOOKS) return;
    dm.copy(base).multiply(T(x, y, z, 0, 0, lean)).multiply(sc.makeScale(w, h, d));
    books.setMatrixAt(nb, dm); books.setColorAt(nb, col.setHex(c)); nb++;
  };
  // len 길이의 책장 한 줄. (x,z) 가운데, ry 방향으로 앞(+z)이 방 쪽. y0 = 바닥 높이
  function shelfRun(x, z, ry, len, y0, h, palette = bookColors, gold = true) {
    const b = T(x, y0, z, ry), rows = Math.floor((h - 0.5) / 0.95);
    bbox(darkWood, len, h, 0.12, b, 0, h / 2, -0.42);                                     // 뒤판
    const bays = Math.max(1, Math.round(len / 2.2)), bw = len / bays;
    for (let i = 0; i <= bays; i++) bbox(midWood, 0.16, h, 0.95, b, -len / 2 + i * bw, h / 2, 0);   // 칸막이
    bbox(trim, len + 0.3, 0.22, 1.1, b, 0, h + 0.11, 0.02);                              // 위 몰딩
    bbox(darkWood, len + 0.1, 0.32, 1.0, b, 0, 0.16, 0);                                  // 받침
    for (let i = 0; i < bays; i++) if (gold) bbox(brass, 0.26, 0.14, 0.06, b, -len / 2 + (i + 0.5) * bw, h - 0.12, 0.5);   // 칸 이름표
    for (let s = 0; s < rows; s++) {
      const sy = 0.34 + s * 0.95;
      bbox(darkWood, len - 0.1, 0.08, 0.86, b, 0, sy, 0.03);
      for (let i = 0; i < bays; i++) {
        let bx = -len / 2 + i * bw + 0.12;
        const end = -len / 2 + (i + 1) * bw - 0.12;
        while (bx < end - 0.1) {
          if (rbk() < 0.04) { bx += 0.25; continue; }                                         // 빈틈
          const w = 0.09 + rbk() * 0.11, hh = 0.48 + rbk() * 0.34, lean = rbk() < 0.06 ? 0.22 : 0;
          if (bx + w > end) break;
          putBook(b, bx + w / 2, sy + 0.04 + hh / 2, 0.08, w, hh, 0.58 + rbk() * 0.12, palette[Math.floor(rbk() * palette.length)], lean);
          bx += w + 0.012 + (lean ? 0.1 : 0);
        }
        if (rbk() < 0.25) for (let k = 0; k < 3; k++) putBook(b, end - 0.3, sy + 0.08 + k * 0.07, 0.1, 0.5, 0.06, 0.4, palette[Math.floor(rbk() * palette.length)]);   // 눕힌 책 더미
      }
    }
  }
  // 1층 양옆 벽 (통으로)
  for (const sx of [-1, 1]) shelfRun(sx * (HX - 0.85), -1.2, -sx * Math.PI / 2, 26.4, 0, 4.9);
  // 1층 뒤 벽: 제한 구역 양옆
  for (const sx of [-1, 1]) shelfRun(sx * 8.4, -HZ + 0.85, 0, 9.4, 0, 4.9);
  // 2층: 창문 사이 칸마다
  const WIN_Z = [-9, -2, 5];
  for (const sx of [-1, 1]) {
    const edges = [-13.6, ...WIN_Z.flatMap(z => [z - 1.5, z + 1.5]), 11.6];
    for (let i = 0; i < edges.length; i += 2) {
      const a = edges[i], c = edges[i + 1];
      if (c - a > 1.2) shelfRun(sx * (HX - 0.85), (a + c) / 2, -sx * Math.PI / 2, c - a, GAL_Y + 0.2, 4.6);
    }
  }
  for (const sx of [-1, 1]) shelfRun(sx * 8.6, -HZ + 0.85, 0, 9.0, GAL_Y + 0.2, 4.6);

  // ── 2층 회랑(갤러리): 바닥판 + 받침 기둥 + 난간 ──
  const galWood = mat(0x2e1c10), rail = mat(0x4a2e1c), baluster = mat(0x5a3a22);
  for (const sx of [-1, 1]) {
    const gx = sx * (HX - GAL_D / 2 - 0.3);
    bbox(galWood, GAL_D, 0.36, L - 2.2, T(), gx, GAL_Y, -1.1);
    bbox(trim, 0.3, 0.5, L - 2.2, T(), sx * (HX - GAL_D - 0.3), GAL_Y - 0.1, -1.1);
    const rx = sx * (HX - GAL_D - 0.2);
    bbox(rail, 0.22, 0.14, L - 2.2, T(), rx, GAL_Y + 1.15, -1.1);
    bbox(rail, 0.16, 0.1, L - 2.2, T(), rx, GAL_Y + 0.3, -1.1);
    for (let z = -HZ + 2.2; z < HZ - 2.2; z += 0.42) bcyl(baluster, 0.05, 0.07, 0.85, 5, T(), rx, GAL_Y + 0.72, z);
    for (const z of [-10.6, -4.6, 1.4, 7.4, 12.6]) {
      clusterColumn(stoneMat(0x5a5060), rx, z, GAL_Y - 0.2, 0.62);
      bbox(galWood, 0.3, 0.5, 0.3, T(), rx, GAL_Y + 1.3, z);        // 난간 기둥 머리
      bcyl(brass, 0.14, 0.1, 0.18, 6, T(), rx, GAL_Y + 1.62, z);
    }
  }
  // 뒤쪽 2층: 제한 구역 위로 이어지는 다리
  bbox(galWood, W - 0.6, 0.36, GAL_D, T(), 0, GAL_Y, -HZ + GAL_D / 2 + 0.3);
  bbox(rail, W - 2 * GAL_D, 0.14, 0.22, T(), 0, GAL_Y + 1.15, -HZ + GAL_D + 0.2);
  for (let x = -HX + GAL_D + 0.4; x < HX - GAL_D; x += 0.42) bcyl(baluster, 0.05, 0.07, 0.85, 5, T(), x, GAL_Y + 0.72, -HZ + GAL_D + 0.2);

  // ── 바퀴 달린 사다리 (책장 앞 레일을 따라 천천히 미끄러진다) ──
  const ladderMat = mat(0x6a4426);
  for (const [sx, z0, ph] of [[-1, -6, 0], [1, 3, 2], [-1, 8, 4]]) {
    const g = new THREE.Group();
    for (const lx of [-0.3, 0.3]) box(0.08, 5.2, 0.08, ladderMat, lx, 2.6, 0, g);
    for (let k = 0; k < 12; k++) box(0.6, 0.05, 0.06, ladderMat, 0, 0.35 + k * 0.42, 0, g);
    box(0.7, 0.06, 0.06, brass, 0, 5.15, -0.06, g);
    g.rotation.x = -0.24; g.position.set(sx * (HX - 1.75), 0, z0); g.rotation.order = 'YXZ'; g.rotation.y = -sx * Math.PI / 2;
    scene.add(g);
    animated.push({ fn: (t) => { g.position.z = z0 + Math.sin(t * 0.12 + ph) * 1.6; } });
  }
  for (const sx of [-1, 1]) bbox(brass, 0.06, 0.06, 26, T(), sx * (HX - 1.4), 4.95, -1.2);   // 사다리 레일

  // ── 2층 창: 높은 뾰족 아치 창 + 달빛 줄기 ──
  const glass = ['#2a3a6a', '#3a4f8a', '#6a5a9a', '#c9b05a', '#24402e'];
  for (const sx of [-1, 1]) for (const z of WIN_Z) {
    lancetWindow(2.0, 4.6, glass, sx * (HX - 0.32), GAL_Y + 3.2, z, -sx * Math.PI / 2, { shaftColor: 0xb8c8ff, shaftLen: 9, shaftTilt: 0.75, stone: 0x6a6070, dark: 0x3a3440 });
  }
  lancetWindow(3.2, 6.2, ['#3a4f8a', '#c9b05a', '#6a2a35', '#2a3a6a', '#24402e'], 0, GAL_Y + 3.6, -HZ + 0.32, 0, { shaftColor: 0xb8c8ff, shaftLen: 11, shaftTilt: 0.7, stone: 0x6a6070, dark: 0x3a3440 });

  // ── 긴 열람 탁자 6개 (자리 36) ──
  const tableTop = mat(0x5a3820), tableLeg = mat(0x2a180e), chairW = mat(0x3a2214), chairSeat = mat(0x5a2228);
  const shade = mat(0x2f7a44, { emissive: 0x0c3a1a }), bulb = mat(0xffe6a0, { emissive: 0xffc060, emissiveIntensity: 1 });
  const paper = mat(0xe8dcc0), pageTint = mat(0xd8c8a0);
  for (const sx of [-1, 1]) for (const z of [-6.8, -1.6, 3.6]) {
    const x = sx * 6.2, b = T(x, 0, z);
    bbox(tableTop, 5.4, 0.14, 1.5, b, 0, 1.0, 0);
    bbox(trim, 5.5, 0.06, 1.56, b, 0, 0.92, 0);
    for (const lx of [-2.4, 0, 2.4]) { bbox(tableLeg, 0.18, 0.9, 1.2, b, lx, 0.47, 0); }
    bbox(tableLeg, 4.8, 0.12, 0.14, b, 0, 0.25, 0);
    // 초록 갓 램프 2개
    for (const lx of [-1.35, 1.35]) {
      bcyl(brass, 0.12, 0.16, 0.06, 6, b, lx, 1.1, 0);
      bbox(brass, 0.04, 0.42, 0.04, b, lx, 1.32, 0);
      bbox(bulb, 0.16, 0.08, 0.16, b, lx, 1.48, 0);
      batchAdd(shade, new THREE.CylinderGeometry(0.1, 0.3, 0.22, 6, 1, false), b.clone().multiply(T(lx, 1.6, 0)));
    }
    // 펼친 책 · 쌓인 책 · 깃펜
    for (const [lx, lz] of [[-1.9, -0.35], [0.7, 0.35], [2.1, -0.3], [-0.5, 0.32]]) {
      bbox(paper, 0.32, 0.03, 0.42, b, lx - 0.17, 1.09, lz, 0, 0.08); bbox(paper, 0.32, 0.03, 0.42, b, lx + 0.17, 1.09, lz, 0, -0.08);
      bbox(mat(bookColors[Math.floor(rnd() * bookColors.length)]), 0.68, 0.02, 0.46, b, lx, 1.075, lz);
    }
    for (let k = 0; k < 3; k++) putBook(b, 0.0 + rnd() * 0.1, 1.1 + k * 0.08, -0.1, 0.5, 0.07, 0.36, bookColors[Math.floor(rnd() * bookColors.length)]);
    candle(x + (sx < 0 ? 2.2 : -2.2), 1.27, z + 0.45, scene, 0.7);
    block(x, z, 5.4, 1.5, 0.1);
    for (const side of [-1, 1]) for (const dx of [-1.7, 0, 1.7]) {
      const cx = x + dx, cz = z + side * 1.15, cb = T(cx, 0, cz, side < 0 ? 0 : Math.PI);
      bbox(chairW, 0.6, 0.06, 0.6, cb, 0, 0.46, 0); bbox(chairSeat, 0.52, 0.06, 0.52, cb, 0, 0.5, 0);
      for (const [lx, lz] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) bbox(chairW, 0.07, 0.46, 0.07, cb, lx, 0.23, lz);
      bbox(chairW, 0.6, 1.1, 0.08, cb, 0, 1.0, -0.29);
      batchAdd(chairW, new THREE.ConeGeometry(0.32, 0.36, 4), cb.clone().multiply(T(0, 1.72, -0.29, Math.PI / 4)));   // 뾰족 등받이
      seats.push({ x: cx, z: cz, facing: side < 0 ? 0 : Math.PI });
    }
  }

  // ── 앞쪽 오른편: 지구본 + 안락의자 4개 독서 구석 ──
  const armP = { sofa: 0x5a2228, trim: 0xb08a3a, cushion: 0x2f4a3a };
  const NOOK = { x: 8.6, z: 9.6 };
  for (const a of [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75]) {
    const x = NOOK.x + Math.sin(a) * 1.9, z = NOOK.z + Math.cos(a) * 1.9;
    sofa(x, z, a + Math.PI, 1, a < Math.PI ? armP : { sofa: 0x24402e, trim: 0xb08a3a, cushion: 0x5a2228 });
  }
  {
    const b = T(NOOK.x, 0, NOOK.z);
    bcyl(midWood, 0.6, 0.6, 0.08, 10, b, 0, 0.62, 0); bcyl(darkWood, 0.12, 0.3, 0.6, 6, b, 0, 0.3, 0);
    bbox(paper, 0.3, 0.12, 0.22, b, 0.1, 0.72, 0.05); block(NOOK.x, NOOK.z, 1.2, 1.2, 0.0);
    candle(NOOK.x - 0.25, 0.86, NOOK.z - 0.1, scene, 0.7);
  }
  // 커다란 지구본 (놋쇠 받침, 천천히 돈다)
  {
    const gx = 12.0, gz = 12.4;
    const b = T(gx, 0, gz);
    for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3; bbox(midWood, 0.12, 1.1, 0.12, b, Math.cos(a) * 0.4, 0.55, Math.sin(a) * 0.4, 0, 0); }
    batchAdd(brass, new THREE.TorusGeometry(0.75, 0.05, 4, 20), b.clone().multiply(T(0, 1.75, 0, 0, Math.PI / 2)));
    const globeTex = canvasTexture(32, 16, (g, w, h) => {
      g.fillStyle = '#1e3a5a'; g.fillRect(0, 0, w, h);
      const r2 = rand(77);
      g.fillStyle = '#a8884a';
      for (let i = 0; i < 9; i++) { const cx = r2() * w, cy = 3 + r2() * (h - 6); for (let k = 0; k < 9; k++) g.fillRect(Math.floor(cx + (r2() - .5) * 6), Math.floor(cy + (r2() - .5) * 4), 2, 1); }
      g.fillStyle = 'rgba(232,220,192,.35)'; for (let x = 0; x < w; x += 4) g.fillRect(x, 0, 1, h); g.fillRect(0, 8, w, 1);
    });
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.68, 12, 8), new THREE.MeshLambertMaterial({ map: globeTex, flatShading: true }));
    globe.position.set(gx, 1.75, gz); globe.rotation.z = 0.4; globe.castShadow = true; scene.add(globe);
    animated.push({ obj: globe, spin: 0.25 });
    block(gx, gz, 1.4, 1.4, 0.05);
  }

  // ── 앞쪽 왼편: 사서 데스크 + 카드 목록함 ──
  {
    const dx = -8.6, dz = 9.6, b = T(dx, 0, dz, Math.PI / 2);   // 통로(+x)를 바라본다
    bbox(midWood, 4.2, 1.15, 1.0, b, 0, 0.58, 0);
    bbox(tableTop, 4.5, 0.12, 1.3, b, 0, 1.2, 0.1);
    for (let i = -1; i <= 1; i++) bbox(trim, 1.1, 0.7, 0.06, b, i * 1.35, 0.6, 0.52);     // 앞판 장식
    bbox(darkWood, 4.6, 0.16, 1.2, b, 0, 0.08, 0);
    // 반납 책 더미 + 도장 + 종
    for (let k = 0; k < 5; k++) putBook(b, -1.4, 1.3 + k * 0.09, 0.1, 0.55, 0.08, 0.4, bookColors[(k * 5) % bookColors.length]);
    for (let k = 0; k < 3; k++) putBook(b, 1.5, 1.3 + k * 0.09, 0.15, 0.5, 0.08, 0.36, bookColors[(k * 3 + 1) % bookColors.length]);
    bcyl(brass, 0.12, 0.16, 0.12, 8, b, 0.6, 1.32, 0.3);
    batchAdd(brass, new THREE.SphereGeometry(0.12, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2), b.clone().multiply(T(0.6, 1.38, 0.3)));
    bbox(paper, 0.5, 0.02, 0.36, b, -0.3, 1.27, 0.2);
    bcyl(brass, 0.12, 0.16, 0.06, 6, b, 0.1, 1.29, -0.25); bbox(brass, 0.04, 0.42, 0.04, b, 0.1, 1.5, -0.25);
    bbox(bulb, 0.16, 0.08, 0.16, b, 0.1, 1.66, -0.25);
    batchAdd(shade, new THREE.CylinderGeometry(0.1, 0.3, 0.22, 6), b.clone().multiply(T(0.1, 1.78, -0.25)));
    const deskL = new THREE.PointLight(0xffc06a, 6, 7, 1.6); deskL.position.set(dx, 2.4, dz); scene.add(deskL);
    // 부엉이 (데스크 위, 고개를 갸웃)
    const owl = new THREE.Group();
    box(0.36, 0.44, 0.32, 0x8a6a4a, 0, 0.22, 0, owl); box(0.28, 0.3, 0.06, 0xd8c8a0, 0, 0.2, 0.16, owl);
    const head = new THREE.Group(); head.position.y = 0.52; owl.add(head);
    box(0.36, 0.26, 0.3, 0x8a6a4a, 0, 0, 0, head);
    for (const ex of [-0.08, 0.08]) { box(0.1, 0.1, 0.04, 0xffd36a, ex, 0.02, 0.15, head, { emissive: 0xaa7a10 }); box(0.04, 0.04, 0.02, 0x120c08, ex, 0.02, 0.17, head); }
    box(0.05, 0.06, 0.05, 0xc9a03a, 0, -0.06, 0.16, head);
    for (const ex of [-1, 1]) box(0.06, 0.12, 0.06, 0x6a4a2a, ex * 0.13, 0.18, 0, head);
    owl.position.set(dx + 0.1, 1.26, dz - 1.6); owl.rotation.y = Math.PI / 2; scene.add(owl);
    animated.push({ fn: (t) => { head.rotation.z = Math.sin(t * 0.7) > 0.85 ? 0.35 : 0; head.rotation.y = Math.sin(t * 0.3) * 0.5; } });
    block(dx, dz, 1.4, 4.6, 0.1);
    // 카드 목록함: 서랍 칸이 빽빽한 장
    const cb = T(-11.0, 0, 9.6, Math.PI / 2);
    bbox(midWood, 3.0, 2.4, 0.8, cb, 0, 1.2, 0);
    bbox(trim, 3.2, 0.14, 0.9, cb, 0, 2.47, 0);
    for (let r = 0; r < 6; r++) for (let c = 0; c < 7; c++) {
      bbox(darkWood, 0.36, 0.3, 0.04, cb, -1.26 + c * 0.42, 0.42 + r * 0.36, 0.41);
      bbox(brass, 0.12, 0.04, 0.04, cb, -1.26 + c * 0.42, 0.46 + r * 0.36, 0.44);
    }
    bbox(paper, 0.3, 0.2, 0.3, cb, 0.8, 2.66, 0.1);
    block(-11.0, 9.6, 0.9, 3.0, 0.1);
  }

  // ── 열람 제한 구역: 뒤 벽 가운데, 쇠창살 문 너머 ──
  {
    const rz = -10.9, iron = mat(0x1e1a1c), rust = mat(0x3a2a24);
    shelfRun(0, -HZ + 0.85, 0, 6.6, 0, 4.9, [0x1e1a24, 0x2a1418, 0x14201a, 0x2a2430, 0x3a1a1a], false);
    for (const sx of [-1, 1]) shelfRun(sx * 3.6, -12.6, -sx * Math.PI / 2, 3.2, 0, 4.4, [0x1e1a24, 0x2a1418, 0x14201a, 0x3a1a1a], false);
    const g = T(0, 0, rz);
    for (let x = -3.4; x <= 3.41; x += 0.34) bbox(iron, 0.07, 4.0, 0.07, g, x, 2.0, 0);
    for (const y of [0.2, 1.6, 3.2, 4.0]) bbox(rust, 7.0, 0.1, 0.12, g, 0, y, 0);
    for (let k = 0; k < 20; k++) { const x = -3.4 + k * 0.34; batchAdd(iron, new THREE.ConeGeometry(0.07, 0.3, 4), g.clone().multiply(T(x, 4.15, 0))); }
    for (const sx of [-1, 1]) clusterColumn(stoneMat(0x4a4250), sx * 3.75, rz, 4.6, 0.55);
    archRib(stoneMat(0x5a5060), 7.6, 1.6, 0.3, 0.5, g.clone().multiply(T(0, 4.6, 0)), 6);
    // 자물쇠 + 사슬
    bbox(brass, 0.3, 0.36, 0.14, g, 0, 1.7, 0.1);
    for (let k = 0; k < 10; k++) bbox(iron, 0.14, 0.06, 0.06, g, -0.7 + k * 0.15, 1.9 - Math.sin(k / 9 * Math.PI) * 0.35, 0.08, 0, (k % 2) * 0.6);
    // 팻말
    const signTex = canvasTexture(64, 16, (c, w, h) => {
      c.fillStyle = '#2a1414'; c.fillRect(0, 0, w, h); c.fillStyle = '#c9a03a'; c.fillRect(0, 0, w, 1); c.fillRect(0, h - 1, w, 1);
      c.fillStyle = '#e8d8b0'; c.font = 'bold 9px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('열람 제한 구역', w / 2, h / 2 + 1);
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshBasicMaterial({ map: signTex }));
    sign.position.set(0, 3.55, rz + 0.12); scene.add(sign);
    // 앞에 벨벳 줄 + 놋쇠 기둥
    for (const x of [-3, -1, 1, 3]) { bcyl(brass, 0.08, 0.12, 1.0, 6, T(), x, 0.5, -10.2); bcyl(brass, 0.2, 0.2, 0.06, 8, T(), x, 0.03, -10.2); batchAdd(brass, new THREE.SphereGeometry(0.1, 6, 4), T(x, 1.05, -10.2)); }
    for (const x of [-2, 0, 2]) for (let k = 0; k < 6; k++) bbox(mat(0x7a1a22), 0.36, 0.07, 0.07, T(), x - 0.85 + k * 0.34, 0.9 - Math.sin((k + 0.5) / 6 * Math.PI) * 0.22, -10.2);
    // 안쪽: 보랏빛 기운 + 사슬에 묶인 책이 들썩인다
    const evil = new THREE.PointLight(0x9a4aff, 8, 7, 1.6); evil.position.set(0, 2.2, -13.2); scene.add(evil);
    const chained = new THREE.Group();
    box(0.7, 0.16, 0.5, 0x2a1418, 0, 0, 0, chained);
    for (const ex of [-0.14, 0.14]) box(0.08, 0.04, 0.06, 0xff5a3a, ex, 0.09, 0.22, chained, { emissive: 0xff3a1a, emissiveIntensity: 1 }).castShadow = false;
    chained.position.set(0, 1.4, -13.0); scene.add(chained);
    bbox(iron, 0.05, 1.4, 0.05, T(), -0.3, 0.7, -13.0); bbox(iron, 0.05, 1.4, 0.05, T(), 0.3, 0.7, -13.0);
    animated.push({ fn: (t) => {
      const j = Math.sin(t * 7) > 0.92;
      chained.position.y = 1.4 + (j ? 0.12 : Math.sin(t * 1.3) * 0.03); chained.rotation.z = j ? Math.sin(t * 40) * 0.12 : 0;
      evil.intensity = 6 + Math.sin(t * 2.1) * 2 + (j ? 4 : 0);
    } });
    // 철문 가까이 다가가면 비밀 발견 (한 번만)
    let tried = false;
    animated.push({ fn: () => {
      if (tried) return;
      if (Math.abs(local.x) < 3.8 && local.z < -9.3) {
        tried = true;
        if (window.toast) window.toast('🔒 열람 제한 구역이에요. 쇠창살 너머로 낡은 책 한 권이 들썩여요…');
        if (window.api) window.api('POST', '/api/castle/secrets/RESTRICTED_SECTION').then((f) => {
          if (f && f.firstTime && window.toast) window.toast(`${f.emoji} 비밀 발견! ${f.label}`);
        }).catch(() => { tried = false; });
      }
    } });
  }

  // ── 2층으로 올라가는 나선 계단 (앞쪽 왼편 구석, 장식) ──
  {
    const sx0 = -12.4, sz0 = 12.8, steps = 16;
    bcyl(midWood, 0.18, 0.18, GAL_Y + 1.2, 6, T(), sx0, (GAL_Y + 1.2) / 2, sz0);
    for (let k = 0; k < steps; k++) {
      const a = k * 0.42, y = 0.3 + k * (GAL_Y - 0.3) / steps;
      bbox(midWood, 1.4, 0.12, 0.5, T(sx0, 0, sz0, -a), 0.75, y, 0);
      bbox(baluster, 0.05, 0.9, 0.05, T(sx0, 0, sz0, -a), 1.4, y + 0.45, 0);
    }
    block(sx0, sz0, 3, 3, 0.0);
  }

  // ── 쇠 샹들리에 2개 + 둥둥 뜬 책과 흩날리는 책장 ──
  ironChandelier(0, 9.0, -4.0, 1.4, 8);
  ironChandelier(0, 9.0, 5.0, 1.4, 8);
  const floaters = [];
  for (let i = 0; i < 12; i++) {
    const g = new THREE.Group(), c = bookColors[i % bookColors.length];
    box(0.5, 0.06, 0.38, c, 0, 0, 0, g);
    const pl = box(0.24, 0.02, 0.34, 0xe8dcc0, -0.13, 0.05, 0, g), pr = box(0.24, 0.02, 0.34, 0xe8dcc0, 0.13, 0.05, 0, g);
    const a = i / 12 * Math.PI * 2, r = 2.2 + (i % 3) * 1.4;
    g.position.set(Math.cos(a) * r, 6.2 + (i % 4) * 0.7, 0.5 + Math.sin(a) * r * 1.6);
    scene.add(g);
    floaters.push({ g, pl, pr, a, r, y: g.position.y, ph: rnd() * 6 });
  }
  const PAGES = 22;
  const pages = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 0.26), new THREE.MeshLambertMaterial({ color: 0xd8c8a0, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }), PAGES);
  pages.castShadow = false; scene.add(pages);
  const pg = [];
  for (let i = 0; i < PAGES; i++) pg.push({ x: (rnd() - .5) * 20, y: rnd() * 10, z: (rnd() - .5) * 20, ph: rnd() * 6, sp: 0.25 + rnd() * 0.3 });
  const po = new THREE.Object3D();
  animated.push({ fn: (t, dt) => {
    for (const f of floaters) {
      f.g.position.y = f.y + Math.sin(t * 0.8 + f.ph) * 0.25;
      f.g.position.x = Math.cos(f.a + t * 0.05) * f.r; f.g.position.z = 0.5 + Math.sin(f.a + t * 0.05) * f.r * 1.6;
      f.g.rotation.y = -(f.a + t * 0.05);
      const flap = 0.25 + Math.abs(Math.sin(t * 2.2 + f.ph)) * 0.7;
      f.pl.rotation.z = flap; f.pr.rotation.z = -flap;
    }
    for (let i = 0; i < PAGES; i++) {
      const p = pg[i];
      p.y -= dt * p.sp; if (p.y < 0.05) { p.y = 10 + rnd() * 2; p.x = (rnd() - .5) * 20; p.z = (rnd() - .5) * 20; }
      po.position.set(p.x + Math.sin(t * 0.7 + p.ph) * 0.8, p.y, p.z + Math.cos(t * 0.5 + p.ph) * 0.5);
      po.rotation.set(Math.sin(t * 1.3 + p.ph) * 1.1, t * 0.6 + p.ph, Math.cos(t * 1.1 + p.ph) * 0.6);
      po.updateMatrix(); pages.setMatrixAt(i, po.matrix);
    }
    pages.instanceMatrix.needsUpdate = true;
  } });

  // 입구 쪽: 낮은 돌 난간 + 등불 (카메라 앞이 비어 보이지 않게)
  const apron = new THREE.Mesh(new THREE.BoxGeometry(W + 1.2, 0.4, 5), new THREE.MeshLambertMaterial({ map: tileTexture(0x2e241c, 0x281e18, 12, 3) }));
  apron.position.set(0, -0.24, HZ + 2.5); apron.receiveShadow = true; scene.add(apron);
  for (const sx of [-1, 1]) { box(0.6, 2.2, 5, 0x3e3848, sx * (HX + 0.3), 1.1, HZ + 2.5); candle(sx * (HX + 0.3), 2.4, HZ + 1.2, scene, 1.4); }

  books.count = nb;
  books.instanceMatrix.needsUpdate = true; if (books.instanceColor) books.instanceColor.needsUpdate = true;
  scene.add(books);
  return { spawnZ: HZ - 2.6, spawnW: 4, ceilY: WALL_H - 0.9 };
}

const built = IS_HALL ? buildGreatHall() : IS_LIB ? buildGrandLibrary() : IS_LOUNGE ? buildCommonRoom(THEME.replace('_COMMON', ''))
  : IS_TOWER ? buildTower() : IS_SECRET ? buildSecretChamber() : IS_REQ ? buildRequirement() : buildSmallRoom();
flushBatches();   // 묶음에 남은 조각(책장 등)을 마저 그린다

// ───────── 반짝이는 먼지 ─────────
{
  const n = IS_HALL ? 220 : 120;
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3);
  const spanX = bounds.maxX - bounds.minX + 2, spanZ = bounds.maxZ - bounds.minZ + 2;
  for (let i = 0; i < n; i++) { pos[i * 3] = (rnd() - .5) * spanX; pos[i * 3 + 1] = rnd() * 7; pos[i * 3 + 2] = (rnd() - .5) * spanZ; }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dust = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffe0a0, size: 0.07, transparent: true, opacity: .7 }));
  scene.add(dust);
  animated.push({ dust });
}

// ───────── 아바타 ─────────
const avatars = new Map();   // memberId → {w, tag, x, z, tx, tz, facing, tFacing, focusing, away, lookKey, sitting, moving}
const clickable = [];
const bursts = [];
const DEFAULT_ROBE = '#3b3f6b';

function lookOf(member) {
  const look = { ...(member && member.look) };
  if (!look.robeColor) look.robeColor = (member && member.houseColor) || DEFAULT_ROBE;
  return look;
}
function spawnPoint(memberId) {
  const r = rand(17 + memberId * 13);
  for (let i = 0; i < 30; i++) {
    const x = built.spawnW ? (r() - 0.5) * built.spawnW : bounds.minX + 1 + r() * (bounds.maxX - bounds.minX - 2);   // 휴게실은 문 앞 가운데쯤
    const z = built.spawnZ - r() * 2;
    if (!blocked(x, z)) return { x, z };
  }
  return { x: (((memberId * 7) % 9) - 4) * 1.1, z: built.spawnZ - 0.5 };   // 빈자리를 못 찾으면 사람마다 다른 칸에
}
function nameTag(member) {
  const el = document.createElement('div');
  el.className = 'name-tag' + (member.id === ME ? ' me' : '');
  el.style.borderLeftColor = member.houseColor || '#8a6a2a';
  const nick = document.createElement('span'); nick.className = 'nick';
  const status = document.createElement('span'); status.className = 'status';
  el.append(nick, status);
  container.appendChild(el);
  return el;
}
function categoryLabel(name) {
  const c = (R.categories || []).find(c => c.name === name);
  return c ? c.label : '';
}
/** 이름표 = 이름 한 줄 + 상태 한 줄 (집중 중 / 자리비움) */
function setTagText(a, member) {
  a.tag.querySelector('.nick').textContent = member.nickname + (member.id === ME ? ' ★' : '');
  const status = a.tag.querySelector('.status');
  let text = '';
  if (a.away) text = '💤 자리비움';
  else if (a.focusing) text = `🕯️ ${categoryLabel(a.focusCategory) || '조용히'} 집중 중`.replace('조용히 집중 중', '집중 중');
  status.textContent = text;
  status.style.display = text ? '' : 'none';
  a.tag.classList.toggle('away', !!a.away);
  a.tag.classList.toggle('focusing', !!a.focusing && !a.away);
}

// ───────── 말풍선 (채팅) ─────────
function showBubble(a, text) {
  if (!a.bubble) {
    a.bubble = document.createElement('div');
    a.bubble.className = 'speech-bubble';
    container.appendChild(a.bubble);
  }
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  a.bubble.textContent = clean.length > 40 ? clean.slice(0, 39) + '…' : clean;   // textContent → HTML 주입 불가
  a.bubbleUntil = performance.now() + 6000;
  a.bubble.classList.remove('pop'); void a.bubble.offsetWidth; a.bubble.classList.add('pop');
}
window.addEventListener('chat-bubble', (e) => {
  const d = e.detail || {};
  const a = avatars.get(d.memberId);
  if (a && d.text) showBubble(a, d.text);
});
function makeAvatar(member, at) {
  const w = buildWizard(THREE, lookOf(member), { shadows: !IS_HALL, house: member && member.house, wand: (member && member.look && member.look.wand) || null });
  w.group.traverse(o => { if (o.isMesh) o.userData.memberId = member.id; });
  scene.add(w.group);
  clickable.push(w.group);
  const p = at || spawnPoint(member.id);
  const a = { member, w, tag: nameTag(member), x: p.x, z: p.z, tx: p.x, tz: p.z, facing: 0, tFacing: 0,
              focusing: false, away: false, lookKey: JSON.stringify(member.look || {}), sitting: false, moving: false, born: performance.now() };
  w.group.position.set(a.x, 0, a.z);
  w.group.scale.setScalar(0.01);
  avatars.set(member.id, a);
  setTagText(a, member);
  burst(new THREE.Vector3(a.x, 1, a.z), 0xb9a6ff, 26);
  return a;
}
function removeAvatar(id) {
  const a = avatars.get(id);
  if (!a) return;
  burst(new THREE.Vector3(a.x, 1, a.z), 0x8fd3ff, 22);
  scene.remove(a.w.group);
  a.w.dispose();
  a.tag.remove();
  if (a.bubble) a.bubble.remove();
  const i = clickable.indexOf(a.w.group); if (i >= 0) clickable.splice(i, 1);
  avatars.delete(id);
}
function rebuildLook(a, member) {
  const keep = { x: a.x, z: a.z };
  scene.remove(a.w.group); a.w.dispose();
  const i = clickable.indexOf(a.w.group); if (i >= 0) clickable.splice(i, 1);
  a.w = buildWizard(THREE, lookOf(member), { shadows: !IS_HALL, house: member && member.house, wand: (member && member.look && member.look.wand) || null });
  a.w.group.traverse(o => { if (o.isMesh) o.userData.memberId = member.id; });
  a.w.group.position.set(keep.x, 0, keep.z);
  scene.add(a.w.group); clickable.push(a.w.group);
  a.w.setAway(a.away); a.w.setFocusing(a.focusing);
  a.lookKey = JSON.stringify(member.look || {});
}

// ───────── 내 캐릭터 (로컬 이동) ─────────
const local = { x: 0, z: 0, facing: 0, target: null, seat: null, sitting: false, seatByFocus: false, moving: false, lastSent: 0, dirty: true };
window.__room = { local, orbit, seats };   // 자동 테스트용 손잡이
{
  const p = spawnPoint(ME || 0);
  local.x = p.x; local.z = p.z;
}
let myAvatar = null;
function ensureMe() {
  if (!myAvatar && R.me) {
    myAvatar = avatars.get(ME) || makeAvatar(R.me, { x: local.x, z: local.z });
    // 처음 들어왔을 때 내 위치를 한 번 알려서 다른 사람 화면에서도 같은 자리에 보이게
    setTimeout(() => window.dispatchEvent(new CustomEvent('my-move', { detail: { x: local.x, z: local.z, facing: 0, sitting: false } })), 800);
  }
  return myAvatar;
}

const keys = new Set();
const typing = () => { const el = document.activeElement; return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable); };
const camKeys = new Set();      // 화살표·Q/R: 마우스 없이 시점 돌리기
window.addEventListener('keydown', (e) => {
  if (typing()) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (['w', 'a', 's', 'd'].includes(k)) keys.add(k);
  if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'q', 'r'].includes(k)) { camKeys.add(k); e.preventDefault(); }
  if (k === '=' || k === '+') { zoomBy(1); e.preventDefault(); }
  if (k === '-' || k === '_') { zoomBy(-1); e.preventDefault(); }
  if (k === 'home' || k === 'c') { window.dispatchEvent(new Event('camera-reset')); e.preventDefault(); }
  if (k === 'tab') { e.preventDefault(); cycleTarget(e.shiftKey ? -1 : 1); }
  if (k === 'e') { e.preventDefault(); activateTarget(); }
  if (k === 'h' || k === '?') { e.preventDefault(); toggleHelp(); }
  if (k === 'escape') {
    if (!helpWin.hidden) { helpWin.hidden = true; return; }
    if (kbTarget) { setTarget(null); return; }
    if (local.sitting || local.seat) { local.target = null; standUp(); }
  }
});
window.addEventListener('keyup', (e) => camKeys.delete(e.key.toLowerCase()));
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => { keys.clear(); camKeys.clear(); });

function sendMove(force) {
  const now = performance.now();
  if (!force && now - local.lastSent < 250) { local.dirty = true; return; }
  local.lastSent = now; local.dirty = false;
  window.dispatchEvent(new CustomEvent('my-move', { detail: { x: +local.x.toFixed(2), z: +local.z.toFixed(2), facing: +local.facing.toFixed(2), sitting: !!local.sitting } }));
}
function seatTaken(seat, exceptId) {
  for (const [id, a] of avatars) {
    if (id === exceptId) continue;
    if (Math.hypot(a.tx - seat.x, a.tz - seat.z) < 0.4) return true;
  }
  return false;
}
/** 자리로 걸어가서 앉기. byFocus=true 면 타이머가 끝날 때 자동으로 일어난다 */
function walkToSeat(seat, byFocus) {
  local.seat = seat;
  local.seatByFocus = !!byFocus;
  local.sitting = false;
  local.target = { x: seat.x, z: seat.z, auto: true };
}
function goSit() {
  let best = null, bd = Infinity;
  for (const s of seats) {
    if (seatTaken(s, ME)) continue;
    const d = Math.hypot(s.x - local.x, s.z - local.z);
    if (d < bd) { bd = d; best = s; }
  }
  if (best) walkToSeat(best, true);
}
function standUp() {
  local.sitting = false;
  local.seat = null;
  local.seatByFocus = false;
  sendMove(true);
}

// ───────── presence / positions 이벤트 ─────────
function syncPresence(list) {
  const ids = new Set(list.map(p => p.member.id));
  for (const id of [...avatars.keys()]) if (!ids.has(id) && id !== ME) removeAvatar(id);
  for (const p of list) {
    let a = avatars.get(p.member.id);
    if (!a) {
      if (p.member.id === ME) { R.me = R.me || p.member; ensureMe(); a = avatars.get(ME); }
      else a = makeAvatar(p.member);
    }
    if (!a) continue;
    if (JSON.stringify(p.member.look || {}) !== a.lookKey) rebuildLook(a, p.member);
    a.member = p.member;
    const wasFocusing = a.focusing;
    a.focusing = !!p.focusing;
    a.focusCategory = p.focusCategory || null;
    a.away = !!p.away;
    a.w.setAway(a.away);
    a.w.setFocusing(a.focusing);
    setTagText(a, p.member);
    if (p.member.id === ME) {
      if (a.focusing && !wasFocusing && !local.sitting && !local.seat) goSit();
      if (!a.focusing && wasFocusing && local.seatByFocus && (local.sitting || local.seat)) { local.target = null; standUp(); }
    }
  }
}
function syncPositions(list) {
  for (const p of list) {
    if (p.memberId === ME) continue;
    const a = avatars.get(p.memberId);
    if (!a) continue;
    a.tx = p.x; a.tz = p.z;
    if (typeof p.facing === 'number') a.tFacing = p.facing;
    if (typeof p.sitting === 'boolean') a.tSitting = p.sitting;
  }
}
window.addEventListener('presence', (e) => syncPresence(e.detail || []));
window.addEventListener('positions', (e) => syncPositions(e.detail || []));

// ───────── 반짝이 파티클 ─────────
function burst(origin, color, count = 26) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3), vel = [];
  for (let i = 0; i < count; i++) {
    pos.set([origin.x, origin.y, origin.z], i * 3);
    vel.push(new THREE.Vector3((Math.random() - .5) * 3, Math.random() * 3 + 1.5, (Math.random() - .5) * 3));
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 0.22, transparent: true }));
  scene.add(pts);
  bursts.push({ pts, vel, life: 1.2 });
}
window.addEventListener('cheer-fx', (e) => {
  const a = avatars.get(e.detail.memberId);
  if (!a) return;
  const colors = { '✨': 0xffcf5a, '🦉': 0xd9b38c, '🧪': 0x8fe3b5, '🍬': 0xff9fb8, '💌': 0xff9fb8, '⭐': 0xfff1b8 };
  burst(new THREE.Vector3(a.x, 2.4, a.z), colors[e.detail.emoji] ?? 0xffcf5a, 40);
  a.jump = performance.now();
});

// ───────── 마우스: 드래그 회전 / 휠 확대 / 클릭(친구 응원 또는 걸어가기) ─────────
const canvas = renderer.domElement;
const pointers = new Map();              // 터치 핀치 확대용
let drag = null, pinch = null;
function zoomBy(delta) {                 // delta > 0 : 가까이
  orbit.tRadius = Math.min(orbit.max, Math.max(orbit.min, orbit.tRadius - delta * (orbit.max - orbit.min) * 0.08));
}
canvas.addEventListener('pointerdown', (e) => {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  canvas.setPointerCapture(e.pointerId);
  if (pointers.size === 2) {
    const [p1, p2] = [...pointers.values()];
    pinch = { d: Math.hypot(p1.x - p2.x, p1.y - p2.y) }; drag = null;
  } else drag = { x: e.clientX, y: e.clientY, moved: 0 };
});
canvas.addEventListener('pointermove', (e) => {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && pointers.size === 2) {
    const [p1, p2] = [...pointers.values()];
    const d = Math.hypot(p1.x - p2.x, p1.y - p2.y);
    orbit.tRadius = Math.min(orbit.max, Math.max(orbit.min, orbit.tRadius * (pinch.d / Math.max(1, d))));
    pinch.d = d;
    return;
  }
  if (!drag) { hover(e); return; }
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag.moved += Math.abs(dx) + Math.abs(dy);
  orbit.theta = Math.min(0.9, Math.max(-0.9, orbit.theta - dx * 0.006));
  orbit.phi = Math.min(PHI_MAX, Math.max(0.45, orbit.phi - dy * 0.005));
  drag.x = e.clientX; drag.y = e.clientY;
});
function endPointer(e) {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
  if (drag && drag.moved < 6 && e.type === 'pointerup') pick(e);
  drag = null;
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('pointerleave', () => { if (!drag) setHover(null); });
let wheelAcc = 0;
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  // 마우스 휠·트랙패드: 단위를 맞추고 조금씩 모아서 확대 (트랙패드가 너무 빨리 확대되지 않게)
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 300 : 1;
  const dx = e.deltaX * unit, dy = e.deltaY * unit;
  if (!e.ctrlKey && Math.abs(dx) > Math.abs(dy) * 1.2) { orbit.theta = Math.min(0.9, Math.max(-0.9, orbit.theta - Math.max(-80, Math.min(80, dx)) * 0.004)); return; }
  wheelAcc += dy * (e.ctrlKey ? 4 : 1);       // ctrl+휠 = 트랙패드 핀치
  const step = Math.max(-1.5, Math.min(1.5, wheelAcc / 100));
  if (Math.abs(step) >= 0.05) { zoomBy(-step); wheelAcc = 0; }
}, { passive: false });
// 화면의 +/− 버튼, 카메라 되돌리기 버튼 (room.js 가 이벤트를 보낸다)
window.addEventListener('camera-zoom', (e) => zoomBy(Math.sign((e.detail && e.detail.delta) || 0)));
window.addEventListener('camera-reset', () => {
  orbit.theta = ORBIT_DEFAULT.theta; orbit.phi = ORBIT_DEFAULT.phi; orbit.tRadius = ORBIT_DEFAULT.radius;
});

// 의자/벤치 자리: 클릭 판정용 투명 상자 + 마우스를 올리면 빛나는 표시
const seatPickGeo = new THREE.BoxGeometry(1.0, 0.9, 1.0);      // 넉넉하게 (트랙패드로도 누르기 쉽게)
const seatPickMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
const seatPicks = seats.map((seat) => {
  const m = new THREE.Mesh(seatPickGeo, seatPickMat);
  m.position.set(seat.x, 0.35, seat.z);
  m.userData.seat = seat;
  scene.add(m);
  return m;
});
const seatGlow = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.5, 12),
  new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthTest: false }));
seatGlow.rotation.x = -Math.PI / 2; seatGlow.renderOrder = 5; seatGlow.visible = false;
scene.add(seatGlow);
let hoverSeat = null, lastHover = 0;

const ray = new THREE.Raycaster();
function rayFrom(e) {
  const r = canvas.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
}
function setHover(seat) {
  hoverSeat = seat;
  seatGlow.visible = !!seat;
  if (seat) seatGlow.position.set(seat.x, seat.bench ? 0.48 : 0.47, seat.z);
  canvas.style.cursor = seat ? 'var(--cur-pointer)' : '';
}
function seatUnder() {
  const hit = ray.intersectObjects(seatPicks, false)[0];
  return hit ? hit.object.userData.seat : null;
}
function hover(e) {
  const now = performance.now();
  if (now - lastHover < 60) return;          // 마우스 이동마다 계산하지 않게
  lastHover = now;
  rayFrom(e);
  const seat = seatUnder();
  setHover(seat && !seatTaken(seat, ME) ? seat : null);
}
function pick(e) {
  rayFrom(e);
  const hit = ray.intersectObjects(clickable, true)[0];
  if (hit && hit.object.userData.memberId !== undefined && hit.object.userData.memberId !== ME) {
    window.dispatchEvent(new CustomEvent('avatar-click', { detail: { memberId: hit.object.userData.memberId } }));
    return;
  }
  const seat = seatUnder();
  if (seat) {
    if (seatTaken(seat, ME)) { if (window.toast) window.toast('다른 마법사가 앉아 있는 자리예요'); return; }
    walkToSeat(seat, false);
    marker.position.set(seat.x, 0.5, seat.z); marker.visible = true; markerLife = 1;
    return;
  }
  if (hit && hit.object.userData.memberId === ME) return;
  const fh = floorMesh && ray.intersectObject(floorMesh)[0];
  if (fh) {
    const x = Math.min(bounds.maxX, Math.max(bounds.minX, fh.point.x));
    const z = Math.min(bounds.maxZ, Math.max(bounds.minZ, fh.point.z));
    if (local.sitting || local.seat) { local.sitting = false; local.seat = null; local.seatByFocus = false; }
    local.target = { x, z };
    marker.position.set(x, 0.06, z); marker.visible = true; markerLife = 1;
  }
}

/* ── 마우스 없이도: 키보드 시점 · Tab 으로 자리/친구 고르기 · E 실행 ── */
function updateCamKeys(dt) {
  if (!camKeys.size) return;
  const yaw = (camKeys.has('arrowleft') || camKeys.has('q') ? 1 : 0) - (camKeys.has('arrowright') || camKeys.has('r') ? 1 : 0);
  const pitch = (camKeys.has('arrowup') ? 1 : 0) - (camKeys.has('arrowdown') ? 1 : 0);
  orbit.theta = Math.min(0.9, Math.max(-0.9, orbit.theta + yaw * dt * 1.6));
  orbit.phi = Math.min(PHI_MAX, Math.max(0.45, orbit.phi + pitch * dt * 0.9));
}
let kbTarget = null;
const kbRing = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.62, 16),
  new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthTest: false }));
kbRing.rotation.x = -Math.PI / 2; kbRing.renderOrder = 6; kbRing.visible = false; scene.add(kbRing);
const kbStyle = document.createElement('style');
kbStyle.textContent = `.kb-tag{position:absolute;left:0;top:0;z-index:6;pointer-events:none;display:flex;gap:6px;align-items:center;padding:3px 8px;background:#2a1d14;color:#f3e6c8;border:2px solid #d9a441;box-shadow:3px 3px 0 rgba(0,0,0,.6);font-size:12px;white-space:nowrap}
.kb-tag[hidden],.kb-help[hidden]{display:none}.kb-tag b{color:#ffd36a}
.kb-tag kbd,.kb-help kbd,.kb-hint kbd{font:inherit;font-size:11px;font-weight:700;padding:1px 5px;margin:0 1px;color:#1c140f;background:#f6ecd4;border:2px solid #120c08;box-shadow:inset -2px -2px 0 #cdb994}
.kb-help{position:absolute;z-index:30;left:50%;top:50%;transform:translate(-50%,-50%);width:min(440px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;background:#e9dcbf;color:#1c140f;border:3px solid #120c08;box-shadow:inset -3px -3px 0 #cdb994,4px 4px 0 rgba(0,0,0,.65)}
.kb-help header{display:flex;align-items:center;padding:4px 6px 4px 10px;background:#2a1d14;color:#f3e6c8;border-bottom:3px solid #120c08;font-size:13px;font-weight:700}
.kb-help header span{flex:1}.kb-help header button{font:inherit;font-size:12px;width:22px;height:20px;padding:0;background:#e9dcbf;border:2px solid #120c08;cursor:var(--cur-pointer,pointer)}
.kb-help table{width:100%;border-collapse:collapse;font-size:13px;margin:6px 0 10px}.kb-help td{padding:5px 10px;border-bottom:1px dotted #d6c4a0}.kb-help td:first-child{white-space:nowrap;width:45%}
.kb-help th{text-align:left;padding:8px 10px 4px;font-size:12px;color:#6b4a1e;border-bottom:2px dashed #cdb994}
.kb-hint{position:absolute;z-index:20;left:50%;top:12px;transform:translateX(-50%);display:block;white-space:nowrap;padding:6px 10px;background:#e9dcbf;color:#1c140f;border:3px solid #120c08;box-shadow:4px 4px 0 rgba(0,0,0,.6);font-size:13px;transition:opacity .6s}
.kb-hint.out{opacity:0}.kb-hint button{font:inherit;font-size:11px;background:none;border:2px solid #120c08;padding:0 5px;cursor:var(--cur-pointer,pointer)}`;
document.head.appendChild(kbStyle);
const kbTag = document.createElement('div'); kbTag.className = 'kb-tag'; kbTag.hidden = true; container.appendChild(kbTag);
function targetCandidates() {
  const out = [];
  const fx = -Math.sin(orbit.theta), fz = -Math.cos(orbit.theta);
  const add = (kind, ref, x, z, label) => {
    const d = Math.hypot(x - local.x, z - local.z);
    if (d > 16) return;
    const l = d || 1, dot = ((x - local.x) * fx + (z - local.z) * fz) / l;
    out.push({ kind, ref, x, z, label, score: d + (1 - dot) * 2 });
  };
  for (const [id, a] of avatars) if (id !== ME) add('friend', a, a.x, a.z, '🧙 ' + ((a.member && a.member.nickname) || '친구') + ' 응원하기');
  for (const st of seats) if (!seatTaken(st, ME) && local.seat !== st) add('seat', st, st.x, st.z, '🪑 여기에 앉기');
  out.sort((a, b) => a.score - b.score);
  // 의자가 아주 많은 방(대연회장)은 가까운 것만
  return out.slice(0, 24);
}
function setTarget(c) {
  kbTarget = c;
  kbRing.visible = !!c; kbTag.hidden = !c;
  if (c) kbTag.innerHTML = `<b>▼</b><span>${c.label}</span><kbd>E</kbd>`;
}
function cycleTarget(dir) {
  const list = targetCandidates();
  if (!list.length) { setTarget(null); if (window.toast) window.toast('가까이에 고를 수 있는 자리나 친구가 없어요'); return; }
  const idx = kbTarget ? list.findIndex(c => c.ref === kbTarget.ref) : -1;
  setTarget(list[idx < 0 ? (dir > 0 ? 0 : list.length - 1) : (idx + dir + list.length) % list.length]);
}
function activateTarget() {
  if (!kbTarget) {
    // 고른 게 없으면: 가장 가까운 빈 자리에 앉기 (앉아 있으면 일어나기)
    if (local.sitting || local.seat) { local.target = null; standUp(); return; }
    const c = targetCandidates().find(x => x.kind === 'seat');
    if (c) { walkToSeat(c.ref, false); marker.position.set(c.x, 0.5, c.z); marker.visible = true; markerLife = 1; }
    return;
  }
  const c = kbTarget;
  if (c.kind === 'friend') window.dispatchEvent(new CustomEvent('avatar-click', { detail: { memberId: c.ref.member ? c.ref.member.id : [...avatars].find(([, a]) => a === c.ref)?.[0] } }));
  else if (c.kind === 'seat') {
    if (seatTaken(c.ref, ME)) { if (window.toast) window.toast('다른 마법사가 앉아 있는 자리예요'); setTarget(null); return; }
    walkToSeat(c.ref, false);
    marker.position.set(c.ref.x, 0.5, c.ref.z); marker.visible = true; markerLife = 1;
    setTarget(null);
  }
}
function updateKbTarget(t) {
  if (!kbTarget) return;
  const c = kbTarget;
  const x = c.kind === 'friend' ? c.ref.x : c.x, z = c.kind === 'friend' ? c.ref.z : c.z;
  if (c.kind === 'friend' && ![...avatars.values()].includes(c.ref)) { setTarget(null); return; }
  kbRing.position.set(x, c.kind === 'seat' ? 0.5 : 0.06, z);
  const s = 1 + Math.sin(t * 5) * 0.08; kbRing.scale.set(s, s, s);
  const v = new THREE.Vector3(x, c.kind === 'friend' ? 3.9 : 1.6, z).project(camera);
  const cw = container.clientWidth, ch = container.clientHeight;
  if (v.z > 1) { kbTag.style.display = 'none'; return; }
  kbTag.style.display = '';
  kbTag.style.transform = `translate(-50%, -100%) translate(${(v.x * .5 + .5) * cw}px, ${(-v.y * .5 + .5) * ch}px)`;
}
const helpWin = document.createElement('div');
helpWin.className = 'kb-help'; helpWin.hidden = true;
helpWin.innerHTML = `<header><span>⌨️ 조작 도움말</span><button type="button" aria-label="닫기">✕</button></header><table>
<tr><th colspan="2">걷기 · 시점</th></tr>
<tr><td><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd></td><td>걷기</td></tr>
<tr><td><kbd>←</kbd><kbd>→</kbd> / <kbd>Q</kbd><kbd>R</kbd></td><td>시점 돌리기</td></tr>
<tr><td><kbd>↑</kbd><kbd>↓</kbd></td><td>시점 높이</td></tr>
<tr><td><kbd>+</kbd><kbd>−</kbd> · <kbd>C</kbd></td><td>가까이/멀리 · 시점 되돌리기</td></tr>
<tr><th colspan="2">자리 · 친구</th></tr>
<tr><td><kbd>Tab</kbd> / <kbd>Shift</kbd>+<kbd>Tab</kbd></td><td>빈 자리·친구 고르기</td></tr>
<tr><td><kbd>E</kbd></td><td>고른 자리에 앉기 · 친구 응원 (안 골랐으면 가까운 자리에 앉기/일어나기)</td></tr>
<tr><td><kbd>Esc</kbd></td><td>선택 해제 · 일어나기</td></tr>
<tr><th colspan="2">공부</th></tr>
<tr><td><kbd>F</kbd> · <kbd>Z</kbd></td><td>모래시계 시작/멈춤 · 자리비움</td></tr>
<tr><td><kbd>Enter</kbd></td><td>채팅 쓰기 (<kbd>Esc</kbd>로 빠져나오기)</td></tr>
<tr><th colspan="2">트랙패드</th></tr>
<tr><td>두 손가락 위아래 / 핀치</td><td>가까이 / 멀리</td></tr>
<tr><td>두 손가락 좌우 · 끌기</td><td>시점 돌리기</td></tr>
<tr><td>탭</td><td>그곳으로 걷기 · 의자에 앉기 · 친구 응원</td></tr>
</table>`;
container.appendChild(helpWin);
helpWin.querySelector('button').addEventListener('click', () => { helpWin.hidden = true; });
function toggleHelp() { helpWin.hidden = !helpWin.hidden; }
(function firstHint() {
  try { if (localStorage.getItem('nocturne-laptop-hint-room')) return; localStorage.setItem('nocturne-laptop-hint-room', '1'); } catch (e) { return; }
  const el = document.createElement('div'); el.className = 'kb-hint';
  el.innerHTML = '💻 노트북이라면: <kbd>←</kbd><kbd>→</kbd> 시점 · <kbd>Tab</kbd> 선택 · <kbd>E</kbd> 상호작용 · <kbd>H</kbd> 도움말 <button type="button" aria-label="닫기">✕</button>';
  container.appendChild(el);
  el.querySelector('button').addEventListener('click', () => el.remove());
  setTimeout(() => el.classList.add('out'), 9000); setTimeout(() => el.remove(), 9800);
})();

// 클릭한 곳 표시 (작은 마법진)
const marker = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.4, 8), new THREE.MeshBasicMaterial({ color: 0xffcf5a, transparent: true, side: THREE.DoubleSide }));
marker.rotation.x = -Math.PI / 2; marker.visible = false;
scene.add(marker);
let markerLife = 0;

// ───────── 크기 맞추기 (낮은 해상도 → CSS 로 확대) ─────────
function resize() {
  const w = container.clientWidth || 800, h = container.clientHeight || 500;
  renderer.setSize(Math.max(1, Math.floor(w / PIXEL)), Math.max(1, Math.floor(h / PIXEL)), false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(container);
resize();

// ───────── 이동 계산 ─────────
const SPEED = IS_HALL || IS_LIB ? 4.2 : 3.2;
function angleLerp(a, b, t) {
  let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * Math.min(1, t);
}
function tryMove(nx, nz, ignoreObstacles) {
  // 자리(벤치)에서 일어나는 중처럼 이미 막힌 곳에 있으면 자유롭게 빠져나올 수 있게 한다
  if (ignoreObstacles || blocked(local.x, local.z)) {
    local.x = Math.min(bounds.maxX, Math.max(bounds.minX, nx));
    local.z = Math.min(bounds.maxZ, Math.max(bounds.minZ, nz));
    return true;
  }
  let moved = false;
  if (!blocked(nx, local.z)) { local.x = nx; moved = true; }
  if (!blocked(local.x, nz)) { local.z = nz; moved = true; }
  return moved;
}
function updateLocal(dt) {
  let mx = 0, mz = 0;
  if (keys.has('w')) mz -= 1;
  if (keys.has('s')) mz += 1;
  if (keys.has('a')) mx -= 1;
  if (keys.has('d')) mx += 1;
  let moving = false;
  if (mx || mz) {
    local.target = null;
    if (local.sitting || local.seat) { local.sitting = false; local.seat = null; local.seatByFocus = false; sendMove(true); }
    // 카메라가 보는 방향 기준으로 회전
    const c = Math.cos(orbit.theta), s = Math.sin(orbit.theta);
    const wx = mx * c + mz * s, wz = -mx * s + mz * c;
    const len = Math.hypot(wx, wz);
    const dx = wx / len, dz = wz / len;
    tryMove(local.x + dx * SPEED * dt, local.z + dz * SPEED * dt);
    local.facing = angleLerp(local.facing, Math.atan2(dx, dz), dt * 12);
    moving = true;
  } else if (local.target) {
    const dx = local.target.x - local.x, dz = local.target.z - local.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.08) {
      local.x = local.target.x; local.z = local.target.z;
      if (local.target.auto && local.seat) {
        if (seatTaken(local.seat, ME)) { local.seat = null; local.seatByFocus = false; }   // 그새 누가 앉았으면 포기
        else { local.sitting = true; local.facing = local.seat.facing; }
      }
      local.target = null;
      sendMove(true);
    } else {
      const step = Math.min(d, SPEED * dt);
      const ok = tryMove(local.x + dx / d * step, local.z + dz / d * step, !!local.target.auto);
      local.facing = angleLerp(local.facing, Math.atan2(dx, dz), dt * 12);
      moving = true;
      if (!ok) local.target = null;
    }
  }
  if (local.sitting && local.seat) local.facing = angleLerp(local.facing, local.seat.facing, dt * 8);
  local.moving = moving;
  if (moving) sendMove(false);
  else if (local.dirty) sendMove(true);
}

// ───────── 애니메이션 루프 ─────────
const clock = new THREE.Clock();
const tagPos = new THREE.Vector3();
const camTarget = orbit.target.clone();
let camSnapped = false;
/**
 * 카메라 = 내 캐릭터를 중심으로 한 구면 좌표.
 * - 바라보는 점(camTarget)은 내 캐릭터 위치를 부드럽게 따라가고, 처음 한 번은 바로 맞춘다.
 * - 확대/축소는 거리만 바꾸므로 캐릭터가 항상 화면 한가운데에 있다.
 * - 창 크기가 바뀌어도 lookAt 대상이 같아서 가운데가 유지된다.
 */
function placeCamera(dt) {
  const me = avatars.get(ME);
  if (me) {
    const ty = me.w.group.position.y + CAM_Y;
    if (!camSnapped) { camTarget.set(me.x, ty, me.z); camSnapped = true; }
    const k = 1 - Math.exp(-dt * 10);      // 프레임 속도와 상관없이 같은 느낌으로 따라감
    camTarget.x += (me.x - camTarget.x) * k;
    camTarget.y += (ty - camTarget.y) * k;
    camTarget.z += (me.z - camTarget.z) * k;
  }
  orbit.radius += (orbit.tRadius - orbit.radius) * (1 - Math.exp(-dt * 12));
  camera.position.set(
    camTarget.x + orbit.radius * Math.sin(orbit.phi) * Math.sin(orbit.theta),
    camTarget.y + orbit.radius * Math.cos(orbit.phi),
    camTarget.z + orbit.radius * Math.sin(orbit.phi) * Math.cos(orbit.theta));
  if (built.ceilY && camera.position.y > built.ceilY) camera.position.y = built.ceilY;   // 높은 천장 방: 카메라가 천장을 뚫고 나가지 않게
  camera.lookAt(camTarget);
}

function loop() {
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime, now = performance.now();
  ensureMe();
  updateCamKeys(dt);
  updateLocal(dt);
  updateKbTarget(t);

  for (const f of flames) f.f.scale.y = 0.8 + Math.abs(Math.sin(t * (f.big ? 7 : 9) + f.phase)) * 0.5;
  for (const a of animated) {
    if (a.fn) a.fn(t, dt);
    else if (a.float) a.obj.position.y = a.base + Math.sin(t * 1.2 + a.phase) * 0.18;
    else if (a.flicker) a.light.intensity = a.base + Math.sin(t * 7) * a.base * 0.08 + Math.sin(t * 13) * a.base * 0.04;
    else if (a.spin) a.obj.rotation.y += dt * a.spin;
    else if (a.spinSlow) a.obj.rotation.y += dt * 0.1;
    else if (a.bubble) a.obj.position.y = 1.14 + Math.sin(t * 4) * 0.03;
    else if (a.sway) a.obj.rotation.y = Math.sin(t * 0.8 + a.phase) * 0.06;
    else if (a.twinkle) a.twinkle.opacity = 0.35 + 0.65 * Math.abs(Math.sin(t * a.speed + a.phase));
    else if (a.dust) {
      const dp = a.dust.geometry.attributes.position;
      for (let i = 0; i < dp.count; i++) { let y = dp.getY(i) + dt * 0.12; if (y > 7) y = 0.2; dp.setY(i, y); }
      dp.needsUpdate = true;
    } else if (a.hallCandles) {
      const { wax, flm, cdata, dummy } = a.hallCandles;
      for (let i = 0; i < cdata.length; i++) {
        const c = cdata[i];
        const y = c.y + Math.sin(t * 1.1 + c.ph) * 0.25;
        dummy.position.set(c.x, y, c.z); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); wax.setMatrixAt(i, dummy.matrix);
        dummy.position.y = y + 0.33; dummy.scale.set(1, 0.8 + Math.abs(Math.sin(t * 8 + c.ph)) * 0.5, 1); dummy.updateMatrix(); flm.setMatrixAt(i, dummy.matrix);
      }
      wax.instanceMatrix.needsUpdate = true; flm.instanceMatrix.needsUpdate = true;
    }
  }

  for (const [id, a] of avatars) {
    if (id === ME) {
      a.x = local.x; a.z = local.z; a.tx = local.x; a.tz = local.z;
      a.facing = local.facing; a.moving = local.moving; a.sitting = local.sitting;
    } else {
      const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
      if (d > 6) { a.x = a.tx; a.z = a.tz; a.moving = false; }
      else if (d > 0.05) {
        const step = Math.min(d, SPEED * 1.1 * dt);
        a.x += dx / d * step; a.z += dz / d * step;
        a.facing = angleLerp(a.facing, Math.atan2(dx, dz), dt * 10);
        a.moving = true;
      } else {
        a.moving = false;
        a.facing = angleLerp(a.facing, a.tFacing, dt * 8);
      }
      // 집중 중이고 자리에 있으면 앉기
      a.sitting = false;
      if (!a.moving) {
        if (a.tSitting === true) a.sitting = true;
        else if (a.tSitting === undefined && a.focusing) for (const s of seats) if (Math.hypot(s.x - a.x, s.z - a.z) < 0.4) { a.sitting = true; break; }
      }
    }
    a.w.group.position.set(a.x, a.sitting ? (seats.find(s => s.bench && Math.hypot(s.x - a.x, s.z - a.z) < 0.4) ? 0.05 : 0.1) : 0, a.z);
    a.w.setFacing(a.facing);
    a.w.setPose(a.moving ? 'walk' : a.sitting ? 'sit' : 'stand', t + id * 0.37);
    const age = (now - a.born) / 400;
    a.w.group.scale.setScalar(age < 1 ? Math.max(0.01, age < 0.7 ? age * 1.6 : 1.12 - (age - 0.7) * 0.4) : 1);
    if (a.jump) {
      const j = (now - a.jump) / 600;
      if (j < 1) a.w.group.position.y += Math.sin(j * Math.PI) * 0.8; else a.jump = null;
    }
  }

  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i];
    b.life -= dt;
    const pos = b.pts.geometry.attributes.position;
    b.vel.forEach((v, k) => {
      v.y -= dt * 3.5;
      pos.setXYZ(k, pos.getX(k) + v.x * dt, pos.getY(k) + v.y * dt, pos.getZ(k) + v.z * dt);
    });
    pos.needsUpdate = true;
    b.pts.material.opacity = Math.max(0, b.life / 1.2);
    if (b.life <= 0) { scene.remove(b.pts); b.pts.geometry.dispose(); b.pts.material.dispose(); bursts.splice(i, 1); }
  }
  if (marker.visible) { markerLife -= dt; marker.material.opacity = Math.max(0, markerLife); marker.rotation.z += dt * 2; if (markerLife <= 0) marker.visible = false; }

  placeCamera(dt);

  // 이름표: 머리 위 3D 좌표를 화면 좌표로
  const cw = container.clientWidth, ch = container.clientHeight;
  for (const [, a] of avatars) {
    tagPos.set(a.x, a.w.group.position.y + (a.sitting ? 3.3 : 3.35), a.z).project(camera);
    const visible = tagPos.z < 1 && Math.abs(tagPos.x) < 1.1 && Math.abs(tagPos.y) < 1.1;
    a.tag.style.display = visible ? '' : 'none';
    const sx = (tagPos.x * .5 + .5) * cw, sy = (-tagPos.y * .5 + .5) * ch;
    if (visible) a.tag.style.transform = `translate(-50%, -100%) translate(${sx}px, ${sy}px)`;
    if (a.bubble) {
      const show = visible && now < (a.bubbleUntil || 0);
      a.bubble.style.display = show ? '' : 'none';
      // 말풍선은 이름표 바로 위 (이름표 높이만큼 더 올림)
      if (show) a.bubble.style.transform = `translate(-50%, -100%) translate(${sx}px, ${sy - (a.tag.offsetHeight || 22) - 6}px)`;
    }
  }

  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

// 이미 받은 presence 가 있으면 반영하고 시작
ensureMe();
if (window.__presence) syncPresence(window.__presence);
setTimeout(() => sendMove(true), 400);
loop();
