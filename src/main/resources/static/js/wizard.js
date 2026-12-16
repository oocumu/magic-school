/* ════════════════════════════════════════════════════════════
   복셀 꼬마 마법사 만들기 (성·자습실 3D + 캐릭터 꾸미기 미리보기 + 입학식 공용)
   - 머리:몸 ≈ 1:1 인 복셀(정육면체 픽셀) 치비. 큰 눈 + 반짝이 + 볼터치는 얼굴 픽셀 텍스처.
   - 교복: 검은 로브 + 흰 셔츠 + 줄무늬 넥타이. 넥타이·로브 안감·모자 띠·문장·머리핀이 기숙사 색.
   - facing 0 = +Z(기본 카메라 쪽)를 바라봄. 발바닥이 원점(y=0).
   - 성능: 부위(다리·몸·팔·머리)마다 상자를 한 덩어리 지오메트리로 합치고(정점 색),
     캐릭터 하나당 재질은 몇 개뿐. 얼굴 텍스처는 모양별로 캐시해서 모두 같이 쓴다.

   ── API (입학식/기숙사 배정 화면 등이 이 약속대로 부른다) ──────────────
   const w = buildWizard(THREE, look, options)
     look    : {hat, hatColor, robeColor, hair, hairColor, skin, eyes, accessory, sparkle, blush}
               (빈 값은 DEFAULT_LOOK. sparkle/blush 는 null/undefined → true, false/'false' → 끔)
     options : {
       house    : 'STAR'|'MOON'|'DAWN'|'FOREST'|null  (null = 아직 배정 전 → 무채색 교복)
       uncolored: true → 회색/검정 무채색 교복 (house 를 줘도 무시)
       pose     : 'stand'|'sit'  처음 자세 (기본 stand)
       wand     : {wood, core, length, color, handle} | null
                  wood ∈ oak|holly|ebony|willow|cherry, core ∈ phoenix|dragon|unicorn|star(끝 빛 색),
                  length 9~14(인치, 길이 비율), color '#rrggbb'(몸통 색, 없으면 나무 색), handle ∈ plain|spiral|knot|crystal
                  생략(undefined) = 예전처럼 작은 기본 지팡이, null = 지팡이 없음
       shadows  : false 면 그림자 안 드리움
     }
   반환값 w (예전 필드 그대로): {group, body, head, meshes, setFacing, setPose(p, t), setAway, setFocusing,
     dispose, pose, userData}   ※ w.userData === w.group.userData
   w.group.userData:
     setHouse(houseKey|null, {animate})  교복 색 바꾸기. animate:true → ~1.6초 "샤랄라"
                                         (반짝이 입자가 몸을 감고 올라가며 발→모자 순으로 색이 물듦)
     update(dt)        매 프레임(초 단위 dt) 부르면 애니메이션(샤랄라·눈 깜빡임·손 흔들기·숨쉬기)이 돈다.
                       안 불러도 모습은 항상 올바르다(setPose(p, t) 로 t 를 넘기면 그걸로도 진행).
     setPose('stand'|'sit'|'walk', t?)   sit = 다리를 앞으로 뻗고 앉은 자세
     seatHeight        앉았을 때 엉덩이 바닥 높이 = 0.42 (캐릭터 좌표, 서 있는 키 ≈ 2.0, 모자 끝 ≈ 2.75)
                       → 의자 윗면 높이가 Y 면 group.position.y = Y - seatHeight
     setWand(wand|null)   지팡이 바꾸기/없애기 (위 wand 형식)
     rightHand         오른손 Object3D 고정점 (소포·물건 들려 주기용, 손바닥 앞)
     playWave()        오른손 흔들기 1.2초 (update/setPose 진행 필요)
     blink()           눈 한 번 깜빡
     house             지금 교복 기숙사 키 (무채색이면 null)
     tagHeight         {stand: 3.35, sit: 3.3}  이름표 높이(캐릭터 좌표)
   ════════════════════════════════════════════════════════════ */

export const DEFAULT_LOOK = {
  hat: 'POINTED', hatColor: '#3a2a5c', robeColor: '#3b3f6b', hair: 'SHORT',
  hairColor: '#4a3426', skin: '#f2c9a0', eyes: 'ROUND', accessory: 'NONE',
  sparkle: true, blush: true,
};

/** 기숙사 교복 색: 주색(넥타이·안감) + 보조색(줄무늬·장식) */
export const HOUSE_UNIFORM = {
  STAR:   { primary: '#22306a', secondary: '#e0b84a', label: '아스트렐' },
  MOON:   { primary: '#43327a', secondary: '#cdc4ec', label: '루나리스' },
  DAWN:   { primary: '#8e2232', secondary: '#e8a83e', label: '오렐리아' },
  FOREST: { primary: '#1f5e3e', secondary: '#c8d2cc', label: '실바린' },
};
/** 배정 전 무채색 교복 */
const NEUTRAL_UNIFORM = { primary: '#4a4752', secondary: '#9a96a3' };
// 예전처럼 robeColor 에 기숙사 대표색이 들어오는 경우도 알아본다
const HOUSE_BY_COLOR = { '#ffd66b': 'STAR', '#b9a6ff': 'MOON', '#ff9fb8': 'DAWN', '#8fe3b5': 'FOREST' };

export const WAND_WOODS = { oak: '#8a5a32', holly: '#d9c9a6', ebony: '#2a201e', willow: '#a88a5a', cherry: '#8e3c2c' };
export const WAND_CORES = { phoenix: '#ff8a3a', dragon: '#ff4a6a', unicorn: '#e6f0ff', star: '#ffe27a' };

const SEAT_HEIGHT = 0.42;     // 앉았을 때 엉덩이 바닥 (캐릭터 좌표)
const HIP_BOTTOM = 0.25;      // 서 있을 때 로브 밑단 바닥 높이
const ROLE = { P: 1, S: 2, PD: 3, PL: 4 };   // 기숙사 색을 따르는 부분

function clamp01(v) { return Math.max(0, Math.min(1, v)); }
function onOff(v, dflt) {
  if (v === undefined || v === null || v === '') return dflt;
  return !(v === false || v === 'false' || v === 0 || v === '0' || v === 'off');
}

// ───────── 얼굴 픽셀 텍스처 (캐시 공유) ─────────
const FACE_W = 22, FACE_H = 20;      // 얼굴 앞면 = 22×20 픽셀 (1픽셀 = 0.04)
const FACE_CACHE = new Map();

function mix(a, b, k) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - k) + ((pb >> 16) & 255) * k);
  const g = Math.round(((pa >> 8) & 255) * (1 - k) + ((pb >> 8) & 255) * k);
  const bl = Math.round((pa & 255) * (1 - k) + (pb & 255) * k);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
}

function faceTexture(THREE, skin, eyes, sparkle, blush, closed) {
  const key = [skin, eyes, sparkle ? 1 : 0, blush ? 1 : 0, closed ? 1 : 0].join('|');
  let tex = FACE_CACHE.get(key);
  if (tex) return tex;
  const cv = document.createElement('canvas');
  cv.width = FACE_W; cv.height = FACE_H;
  const g = cv.getContext('2d');
  const px = (x, y, c, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  px(0, 0, skin, FACE_W, FACE_H);
  // 아래로 갈수록 아주 살짝 그늘 (턱선)
  px(0, FACE_H - 1, mix(skin, '#6a3a3a', 0.12), FACE_W, 1);

  const D = '#2a1a33', LASH = '#1c1024', IRIS = '#5d3f8e', IRIS_L = '#8f6fc4', W = '#ffffff';
  const EY = 9;                       // 눈 윗줄
  const LX = 3, RX = 14;              // 왼눈/오른눈 왼쪽 끝 (5픽셀 폭)

  function roundEye(x, outerLeft) {
    px(x, EY, LASH, 5, 1);                                  // 속눈썹 줄
    px(outerLeft ? x - 1 : x + 5, EY - 1, LASH);            // 바깥쪽 속눈썹 끝 살짝 올라감
    px(x, EY + 1, D, 5, 2);
    px(x, EY + 3, D, 1, 3); px(x + 4, EY + 3, D, 1, 3);
    px(x + 1, EY + 3, IRIS, 3, 2);
    px(x + 1, EY + 5, IRIS_L, 3, 1);
    px(x + 1, EY + 6, D, 3, 1);
    if (sparkle) {
      px(x + 2, EY + 1, W, 2, 2);                           // 큰 반짝이 (빛은 항상 오른쪽 위)
      px(x + 1, EY + 4, W);                                 // 작은 반짝이
    }
  }
  function closedEye(x) {                                   // 깜빡 / 졸린 감은 눈
    px(x, EY + 4, LASH, 5, 1);
    px(x, EY + 5, D); px(x + 4, EY + 5, D);
  }
  function smileEye(x) {                                    // ^ 웃는 눈
    px(x + 1, EY + 3, LASH, 3, 1);
    px(x, EY + 4, LASH); px(x + 4, EY + 4, LASH);
    px(x, EY + 5, D); px(x + 4, EY + 5, D);
  }
  function sleepyEye(x) {                                   // 반쯤 감긴 눈
    px(x, EY + 2, mix(skin, '#7a4a4a', 0.18), 5, 1);         // 눈꺼풀 그늘
    px(x, EY + 3, LASH, 5, 1);
    px(x, EY + 4, D, 5, 1);
    px(x, EY + 5, D); px(x + 4, EY + 5, D);
    px(x + 1, EY + 5, IRIS_L, 3, 1);
    px(x + 1, EY + 6, D, 3, 1);
    if (sparkle) px(x + 3, EY + 5, W);
  }
  const e = eyes || 'ROUND';
  if (e === 'SMILE') { smileEye(LX); smileEye(RX); }
  else if (e === 'SLEEPY') { sleepyEye(LX); sleepyEye(RX); }
  else if (e === 'WINK') { if (closed) closedEye(LX); else roundEye(LX, true); smileEye(RX); }
  else if (closed) { closedEye(LX); closedEye(RX); }
  else { roundEye(LX, true); roundEye(RX, false); }

  if (blush) {
    const b1 = mix(skin, '#ff6f8e', 0.45), b2 = mix(skin, '#ff6f8e', 0.28);
    px(1, 16, b1, 4, 1); px(17, 16, b1, 4, 1);
    px(2, 17, b2, 2, 1); px(18, 17, b2, 2, 1);
  }
  // 입
  const M = '#9a3a4c', T = '#e47f90';
  if (e === 'SMILE') { px(9, 17, M, 4, 1); px(10, 18, T, 2, 1); }
  else if (e === 'SLEEPY') { px(10, 18, M, 2, 1); }
  else if (e === 'WINK') { px(9, 17, M); px(12, 17, M); px(10, 18, M, 2, 1); }      // ω
  else { px(10, 18, M, 2, 1); px(10, 17, mix(skin, M, 0.3), 2, 1); }
  // 코 (아주 작은 점)
  px(10, 15, mix(skin, '#c0605a', 0.22), 2, 1);

  tex = new THREE.CanvasTexture(cv);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  FACE_CACHE.set(key, tex);
  return tex;
}

// 반짝이 입자 모양 (4갈래 픽셀 별, 공유)
let STAR_TEX = null;
function starTexture(THREE) {
  if (STAR_TEX) return STAR_TEX;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 7;
  const g = cv.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(3, 0, 1, 7); g.fillRect(0, 3, 7, 1); g.fillRect(2, 2, 3, 3);
  STAR_TEX = new THREE.CanvasTexture(cv);
  STAR_TEX.magFilter = STAR_TEX.minFilter = THREE.NearestFilter;
  STAR_TEX.generateMipmaps = false;
  return STAR_TEX;
}

// ───────── 본체 ─────────
export function buildWizard(THREE, lookIn = {}, options = {}) {
  const src = lookIn || {};
  const look = { ...DEFAULT_LOOK, ...Object.fromEntries(Object.entries(src).filter(([, v]) => v)) };
  look.sparkle = onOff(src.sparkle, true);
  look.blush = onOff(src.blush, true);
  const shadows = options.shadows !== false;

  // 기숙사: options.house 가 null 로 명시되면 배정 전(무채색). undefined 면 예전 방식(look.house / robeColor)으로 추측
  let houseKey;
  if (options.uncolored) houseKey = null;
  else if (options.house === null) houseKey = null;
  else houseKey = options.house || look.house || HOUSE_BY_COLOR[String(look.robeColor || '').toLowerCase()] || undefined;
  // houseKey: 'STAR'… | null(무채색) | undefined(기숙사 없음 → robeColor 로 넥타이 색)

  const C = (hex) => new THREE.Color(hex);
  function shade(hex, amount) {
    const c = C(hex); const hsl = {}; c.getHSL(hsl);
    c.setHSL(hsl.h, hsl.s, clamp01(hsl.l + amount));
    return c;
  }
  function palette(key) {
    const u = key === null ? NEUTRAL_UNIFORM
      : HOUSE_UNIFORM[key] || { primary: look.robeColor || '#3b3f6b', secondary: '#d8b45a' };
    return { [ROLE.P]: C(u.primary), [ROLE.S]: C(u.secondary), [ROLE.PD]: shade(u.primary, -0.07), [ROLE.PL]: shade(u.primary, 0.1) };
  }
  let pal = palette(houseKey);

  // 로브는 거의 검정. 꾸미기에서 고른 로브 색(기숙사 대표색이 아닐 때)을 아주 살짝 섞는다
  const robeTint = HOUSE_BY_COLOR[String(look.robeColor || '').toLowerCase()] ? '#1d1a24' : look.robeColor;
  const ROBE = C('#211d29').lerp(C(robeTint || '#211d29'), 0.12);
  const ROBE_D = ROBE.clone().offsetHSL(0, 0, -0.04), ROBE_L = ROBE.clone().offsetHSL(0, 0, 0.06);
  const SHIRT = C('#f4efe4'), SHIRT_D = C('#d9d2c4'), STOCK = C('#2e2a36'), SHOE = C('#1b1519'), SHOE_L = C('#3e3440');
  const SKIN = C(look.skin), SKIN_D = shade(look.skin, -0.06);
  const HAIR = C(look.hairColor), HAIR_D = shade(look.hairColor, -0.07), HAIR_L = shade(look.hairColor, 0.07);
  const HAT = C(look.hatColor), HAT_D = shade(look.hatColor, -0.06), HAT_L = shade(look.hatColor, 0.05);

  // 시드 고정 난수 (같은 모습이면 항상 같은 머리결 얼룩)
  let seed = 7;
  for (const ch of JSON.stringify([look.hair, look.hairColor, look.hat])) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

  // ── 재질 (캐릭터마다 몇 개뿐; 자리비움 투명도 때문에 캐릭터별) ──
  const materials = [], geometries = [], meshes = [];
  const voxMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 1 });
  materials.push(voxMat);
  const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 1 });   // 문장 별·모자 별·지팡이 끝
  materials.push(glowMat);

  // ── 부위 빌더: 상자를 모았다가 한 지오메트리로 합친다 ──
  function part() { return { boxes: [], glow: [] }; }
  /** 상자 하나. color = THREE.Color 또는 ROLE 번호. o = {rx, ry, rz, glow, jitter} */
  function bx(p, w, h, d, x, y, z, color, o = {}) {
    (o.glow ? p.glow : p.boxes).push({ w, h, d, x, y, z, color, o });
  }
  const houseVerts = [];   // {attr, index, role, y(그룹 좌표)} — setHouse 가 다시 칠함
  function colorOf(c) { return typeof c === 'number' ? pal[c] : c; }

  function mergeBoxes(list, parent, material, name) {
    if (!list.length) return null;
    let vCount = 0, iCount = 0;
    for (const b of list) { vCount += 24; iCount += 36; }
    const pos = new Float32Array(vCount * 3), nor = new Float32Array(vCount * 3), col = new Float32Array(vCount * 3);
    const idx = new (vCount > 65535 ? Uint32Array : Uint16Array)(iCount);
    let vo = 0, io = 0;
    const roleSpans = [];
    const tmp = new THREE.Color();
    for (const b of list) {
      const g = new THREE.BoxGeometry(b.w, b.h, b.d);
      if (b.o.rx) g.rotateX(b.o.rx);
      if (b.o.ry) g.rotateY(b.o.ry);
      if (b.o.rz) g.rotateZ(b.o.rz);
      g.translate(b.x, b.y, b.z);
      const gp = g.attributes.position.array, gn = g.attributes.normal.array, gi = g.index.array;
      pos.set(gp, vo * 3); nor.set(gn, vo * 3);
      for (let k = 0; k < gi.length; k++) idx[io + k] = gi[k] + vo;
      tmp.copy(colorOf(b.color));
      if (b.o.jitter) tmp.offsetHSL(0, 0, (rnd() - 0.5) * b.o.jitter);
      for (let k = 0; k < 24; k++) { col[(vo + k) * 3] = tmp.r; col[(vo + k) * 3 + 1] = tmp.g; col[(vo + k) * 3 + 2] = tmp.b; }
      if (typeof b.color === 'number') roleSpans.push({ start: vo, count: 24, role: b.color });
      vo += 24; io += 36;
      g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    geometries.push(geo);
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = name;
    mesh.castShadow = shadows && material === voxMat;
    parent.add(mesh);
    meshes.push(mesh);
    if (roleSpans.length) mesh.userData._roles = roleSpans;
    return mesh;
  }
  function finish(p, parent, name) {
    const a = mergeBoxes(p.boxes, parent, voxMat, name);
    const b = mergeBoxes(p.glow, parent, glowMat, name + '-glow');
    return [a, b].filter(Boolean);
  }

  const group = new THREE.Group();     // 발바닥이 원점
  const body = new THREE.Group();      // 앉기/통통 튀기용
  group.add(body);

  // ── 다리 (짧고 통통) ──
  const HIP_Y = 0.3;
  const legL = new THREE.Group(), legR = new THREE.Group();
  legL.position.set(-0.13, HIP_Y, 0); legR.position.set(0.13, HIP_Y, 0);
  for (const leg of [legL, legR]) {
    const p = part();
    bx(p, 0.2, 0.2, 0.22, 0, -0.1, 0, STOCK);                  // 검은 스타킹/바지
    bx(p, 0.22, 0.11, 0.3, 0, -0.245, 0.035, SHOE);            // 동글 구두
    bx(p, 0.14, 0.03, 0.06, 0, -0.18, 0.17, SHOE_L);           // 구두 코 반짝
    finish(p, leg, 'leg');
  }
  body.add(legL, legR);

  // ── 몸통 (로브 + 셔츠 + 넥타이) ──
  const torso = part();
  const TW = 0.66, TD = 0.46, TOP = 0.92, FZ = TD / 2;
  bx(torso, TW, TOP - 0.3, TD, 0, (TOP + 0.3) / 2, 0, ROBE);                   // 로브 몸판
  bx(torso, TW + 0.06, 0.1, TD + 0.06, 0, 0.3, 0, ROBE_D);                      // 퍼지는 밑단
  bx(torso, 0.08, 0.1, 0.02, -0.25, 0.3, FZ + 0.03, ROLE.P);                     // 밑단 안감 끝 (앞)
  bx(torso, 0.08, 0.1, 0.02, 0.25, 0.3, FZ + 0.03, ROLE.P);
  bx(torso, 0.24, 0.5, 0.02, 0, 0.62, FZ + 0.005, SHIRT);                       // 앞이 열린 셔츠
  bx(torso, 0.04, 0.6, 0.025, -0.14, 0.6, FZ + 0.008, ROLE.P);                  // 로브 안감이 보이는 깃
  bx(torso, 0.04, 0.6, 0.025, 0.14, 0.6, FZ + 0.008, ROLE.P);
  bx(torso, 0.1, 0.06, 0.03, -0.065, 0.9, FZ + 0.012, SHIRT, { rz: -0.35 });    // 셔츠 깃
  bx(torso, 0.1, 0.06, 0.03, 0.065, 0.9, FZ + 0.012, SHIRT, { rz: 0.35 });
  bx(torso, 0.07, 0.05, 0.03, 0, 0.87, FZ + 0.02, ROLE.P);                       // 넥타이 매듭
  for (let i = 0; i < 5; i++) bx(torso, 0.07 + (i === 4 ? 0.01 : 0), 0.06, 0.02, 0, 0.81 - i * 0.06, FZ + 0.02, i % 2 ? ROLE.S : ROLE.P);
  bx(torso, 0.06, 0.03, 0.02, 0, 0.5, FZ + 0.02, ROLE.PD);                       // 넥타이 끝
  bx(torso, 0.18, 0.04, 0.02, 0, 0.38, FZ + 0.006, SHIRT_D);                     // 셔츠 밑자락
  // 가슴 문장 (작은 방패 + 별)
  bx(torso, 0.1, 0.08, 0.02, -0.22, 0.74, FZ + 0.01, ROLE.P);
  bx(torso, 0.06, 0.04, 0.02, -0.22, 0.68, FZ + 0.01, ROLE.P);
  bx(torso, 0.04, 0.04, 0.02, -0.22, 0.735, FZ + 0.02, ROLE.S, { glow: true });
  // 등: 후드 접힘 + 안감
  bx(torso, 0.52, 0.16, 0.08, 0, 0.82, -FZ - 0.04, ROBE_L);
  bx(torso, 0.52, 0.035, 0.09, 0, 0.91, -FZ - 0.04, ROLE.P);
  bx(torso, 0.2, 0.08, 0.07, 0, 0.7, -FZ - 0.04, ROBE_L);
  // 목
  bx(torso, 0.22, 0.08, 0.2, 0, TOP + 0.02, 0, SKIN_D);
  finish(torso, body, 'torso');

  // ── 팔 (넓은 소매 + 작은 손) ──
  const SH_Y = 0.86;
  const armL = new THREE.Group(), armR = new THREE.Group();
  armL.position.set(-0.41, SH_Y, 0); armR.position.set(0.41, SH_Y, 0);
  for (const arm of [armL, armR]) {
    const p = part();
    bx(p, 0.16, 0.28, 0.2, 0, -0.12, 0, ROBE);
    bx(p, 0.2, 0.08, 0.24, 0, -0.28, 0, ROBE_D);                // 넓은 소매 끝
    bx(p, 0.205, 0.025, 0.245, 0, -0.245, 0, ROLE.P);            // 소매 안감 띠
    bx(p, 0.13, 0.12, 0.13, 0, -0.37, 0, SKIN);                  // 작은 손
    finish(p, arm, 'arm');
  }
  body.add(armL, armR);
  const rightHand = new THREE.Object3D();
  rightHand.position.set(0, -0.4, 0.04);
  armR.add(rightHand);

  // ── 머리 (크고 동글동글: 몸과 거의 같은 크기) ──
  const HEAD_Y = 1.38;
  const head = new THREE.Group();
  head.position.set(0, HEAD_Y, 0);
  body.add(head);
  const HW = 0.96, HH = 0.88, HD = 0.86, B = 0.04;       // 폭·높이·깊이, 모서리 깎기 = 얼굴 1픽셀
  const FF = HD / 2;                                    // 얼굴 앞면 z
  const hp = part();
  bx(hp, HW, HH - B * 2, HD - B * 2, 0, 0, 0, SKIN);
  bx(hp, HW - B * 2, HH, HD - B * 2, 0, 0, 0, SKIN);
  bx(hp, HW - B * 2, HH - B * 2, HD, 0, 0, 0, SKIN);

  // 얼굴 = 픽셀 텍스처 판 (눈·볼·입). 텍스처는 모양별로 공유
  const faceMat = new THREE.MeshLambertMaterial({ map: faceTexture(THREE, look.skin, look.eyes, look.sparkle, look.blush, false), transparent: true, opacity: 1 });
  materials.push(faceMat);
  const faceGeo = new THREE.PlaneGeometry(HW - B * 2, HH - B * 2);
  geometries.push(faceGeo);
  const face = new THREE.Mesh(faceGeo, faceMat);
  face.position.set(0, 0, FF + 0.002);
  head.add(face); meshes.push(face);
  const PX = (HW - B * 2) / FACE_W;                     // 얼굴 픽셀 하나 크기 (0.04)
  const faceTop = (HH - B * 2) / 2;                     // 얼굴 판 윗변 y

  // 머리카락
  const hasHood = look.hat === 'HOOD';
  const HJ = 0.05;                                      // 머리결 얼룩 정도
  const hairTop = HH / 2 + 0.1;                          // 머리카락 윗면
  /** 머리카락 가닥 여러 줄: 바깥쪽 판을 좁은 기둥으로 나눠 길이를 들쭉날쭉하게 (복셀 머리결) */
  function strands(axis, fixed, from, to, lens, thick, color, depthOff = 0) {
    const n = lens.length, wdt = (to - from) / n, top = HH / 2 + 0.02;
    lens.forEach((len, i) => {
      const c = from + wdt * (i + 0.5);
      const col = i % 2 ? color : color.clone().offsetHSL(0, 0, 0.025);
      if (axis === 'z') bx(hp, thick, len, wdt + 0.002, fixed, top - len / 2, c + depthOff, col, { jitter: HJ });
      else bx(hp, wdt + 0.002, len, thick, c, top - len / 2, fixed, col, { jitter: HJ });
    });
  }
  const STY = {          // [옆머리 길이들(뒤→앞), 뒷머리 길이들(왼→오)]
    SHORT: [[0.5, 0.56, 0.5, 0.6, 0.66], [0.66, 0.74, 0.7, 0.76, 0.72, 0.66]],
    LONG:  [[1.0, 0.86, 0.8, 0.82, 0.86], [1.08, 1.14, 1.1, 1.16, 1.12, 1.08]],
    BOB:   [[0.74, 0.78, 0.76, 0.78, 0.8], [0.76, 0.8, 0.78, 0.8, 0.78, 0.76]],
    BUN:   [[0.46, 0.5, 0.46, 0.52, 0.58], [0.6, 0.64, 0.6, 0.64, 0.62, 0.6]],
    SPIKY: [[0.4, 0.5, 0.36, 0.5, 0.56], [0.56, 0.7, 0.54, 0.72, 0.56, 0.68]],
  }[look.hair] || [[0.5, 0.56, 0.5, 0.6, 0.66], [0.66, 0.74, 0.7, 0.76, 0.72, 0.66]];
  const sideT = look.hair === 'BOB' ? 0.11 : 0.08;
  if (!hasHood) {
    bx(hp, HW + 0.08, 0.1, HD + 0.08, 0, HH / 2 + 0.03, 0, HAIR, { jitter: HJ });            // 정수리 (계단식으로 동글게)
    bx(hp, HW - 0.1, 0.06, HD - 0.12, 0, HH / 2 + 0.11, -0.01, HAIR, { jitter: HJ });
    bx(hp, HW - 0.4, 0.03, HD - 0.4, -0.06, HH / 2 + 0.15, 0.02, HAIR_L, { jitter: HJ });     // 머리 윤기
  }
  if (!hasHood || look.hair === 'LONG') {
    strands('x', -FF - 0.04, -(HW + 0.08) / 2, (HW + 0.08) / 2, STY[1], 0.08, HAIR_D);       // 뒷머리
    for (const sgn of [-1, 1]) strands('z', sgn * (HW / 2 + sideT / 2), -HD / 2 - 0.04, FF - 0.02, STY[0], sideT, HAIR);
  }
  // 앞머리: 2픽셀 폭 기둥 12개. 양 끝은 볼까지 내려오는 옆머리
  const BANGS = {
    SHORT: [13, 7, 6, 7, 5, 4, 6, 7, 5, 6, 7, 13],
    LONG:  [16, 8, 7, 8, 6, 5, 7, 8, 7, 6, 8, 16],
    BOB:   [15, 7, 7, 8, 7, 7, 7, 7, 8, 7, 7, 15],
    BUN:   [12, 6, 7, 5, 4, 3, 4, 5, 7, 6, 7, 12],
    SPIKY: [11, 8, 5, 8, 4, 8, 5, 8, 4, 8, 6, 11],
  }[look.hair] || [13, 7, 6, 7, 5, 4, 6, 7, 5, 6, 7, 13];
  const colW = (HW + 0.04) / BANGS.length;
  bx(hp, HW + 0.08, 0.08, 0.1, 0, faceTop + 0.04, FF + 0.01, HAIR, { jitter: HJ });          // 이마 위 띠
  BANGS.forEach((n, i) => {
    const h = Math.min(n, hasHood ? 9 : 99) * PX;
    const x = -(HW + 0.04) / 2 + colW * (i + 0.5);
    const edge = i === 0 || i === BANGS.length - 1;
    bx(hp, colW, h, edge ? 0.1 : 0.07, x, faceTop - h / 2 + 0.005, FF + (edge ? 0.02 : 0.035), i % 3 === 1 ? HAIR_L : HAIR, { jitter: HJ });
  });
  // 머리핀 (기숙사 보조색 별)
  {
    const px0 = HW / 2 - 0.2, py0 = faceTop - 0.1, pz = FF + 0.08;
    bx(hp, 0.1, 0.035, 0.03, px0, py0, pz, ROLE.S, { glow: true });
    bx(hp, 0.035, 0.1, 0.03, px0, py0, pz, ROLE.S, { glow: true });
  }
  switch (look.hair) {
    case 'LONG':
      for (const sgn of [-1, 1]) {        // 어깨 앞으로 내려오는 긴 가닥 + 끝이 살짝 말림
        bx(hp, 0.1, 0.5, 0.14, sgn * (HW / 2 + 0.03), HH / 2 - 0.98, 0.18, HAIR, { jitter: HJ });
        bx(hp, 0.1, 0.08, 0.1, sgn * (HW / 2 - 0.01), HH / 2 - 1.24, 0.22, HAIR_L, { jitter: HJ });
      }
      break;
    case 'BOB':
      for (const sgn of [-1, 1]) bx(hp, 0.06, 0.06, HD * 0.8, sgn * (HW / 2 + 0.01), HH / 2 - 0.77, -0.02, HAIR_L, { jitter: HJ });   // 안으로 말린 끝
      break;
    case 'BUN': {
      if (hasHood) break;                 // 후드 속에 감춤
      const bz = -FF - 0.16;
      bx(hp, 0.32, 0.3, 0.26, 0, 0.26, bz, HAIR, { jitter: HJ });
      bx(hp, 0.22, 0.08, 0.2, 0, 0.44, bz, HAIR_L, { jitter: HJ });
      bx(hp, 0.34, 0.06, 0.06, 0, 0.12, bz + 0.1, ROLE.P);                                       // 기숙사 색 머리끈
      break;
    }
    case 'SPIKY':
      for (const [x, z, h] of [[-0.26, 0.14, 0.18], [0, 0.2, 0.26], [0.26, 0.06, 0.2], [-0.12, -0.16, 0.24], [0.18, -0.22, 0.18]]) {
        bx(hp, 0.16, h, 0.16, x, hairTop + h / 2 - 0.04, z, HAIR, { jitter: HJ });
        bx(hp, 0.08, 0.06, 0.08, x, hairTop + h - 0.01, z, HAIR_L);
      }
      break;
    default:   // SHORT: 가닥만으로 충분
  }

  // 모자 (띠는 기숙사 색). 머리카락 윗면 위에 얹는다
  if (look.hat === 'POINTED' || look.hat === 'WIDE') {
    const wide = look.hat === 'WIDE';
    const y0 = hairTop - 0.02;
    const brim = wide ? 1.5 : 1.2;
    bx(hp, brim, 0.06, brim - 0.04, 0, y0, 0, HAT_D);
    bx(hp, brim - 0.12, 0.03, brim - 0.16, 0, y0 + 0.045, 0, HAT);
    bx(hp, 0.9, 0.1, 0.86, 0, y0 + 0.1, 0, ROLE.P);                       // 모자 띠
    bx(hp, 0.91, 0.025, 0.87, 0, y0 + 0.16, 0, ROLE.S);
    const steps = wide ? [0.82, 0.64, 0.48, 0.34, 0.22] : [0.84, 0.68, 0.53, 0.4, 0.28, 0.18];
    let y = y0 + 0.17, z = 0;
    steps.forEach((s, i) => {
      const h = wide ? 0.11 : 0.12;
      y += h; z -= i * 0.025;
      bx(hp, s, h, s * 0.96, 0, y - h / 2, z, i % 2 ? HAT_L : HAT);
    });
    // 끝이 뒤로 살짝 꺾임 + 별
    bx(hp, 0.12, 0.08, 0.14, 0, y + 0.02, z - 0.1, HAT_D);
    bx(hp, 0.1, 0.1, 0.03, 0, y + 0.03, z - 0.22, ROLE.S, { glow: true });
    bx(hp, 0.03, 0.15, 0.03, 0, y + 0.03, z - 0.22, ROLE.S, { glow: true });
    bx(hp, 0.15, 0.03, 0.03, 0, y + 0.03, z - 0.22, ROLE.S, { glow: true });
  } else if (look.hat === 'HOOD') {
    // 둥그스름한 후드: 윗면·옆면·뒷면을 한 칸씩 안으로 들여서 모서리를 계단처럼 깎는다
    bx(hp, HW + 0.08, 0.1, HD + 0.02, 0, HH / 2 + 0.05, -0.02, HAT);
    bx(hp, HW - 0.12, 0.06, HD - 0.16, 0, HH / 2 + 0.13, -0.04, HAT_L);
    for (const s of [-1, 1]) {
      bx(hp, 0.08, HH - 0.04, HD + 0.02, s * (HW / 2 + 0.06), 0.02, -0.02, HAT);
      bx(hp, 0.06, HH - 0.2, HD - 0.12, s * (HW / 2 + 0.13), 0.04, -0.06, HAT_L);
    }
    bx(hp, HW + 0.04, HH - 0.02, 0.08, 0, 0.0, -FF - 0.06, HAT_D);
    bx(hp, 0.3, 0.26, 0.12, 0, -0.16, -FF - 0.14, HAT_D);                   // 늘어진 끝
    bx(hp, 0.16, 0.14, 0.1, 0, -0.34, -FF - 0.18, HAT);
    bx(hp, HW + 0.2, 0.06, 0.04, 0, HH / 2 + 0.02, FF + 0.03, ROLE.P);      // 기숙사 색 테두리
    for (const s of [-1, 1]) bx(hp, 0.05, HH - 0.06, 0.04, s * (HW / 2 + 0.075), 0.03, FF + 0.03, ROLE.P);
  } else if (look.hat === 'BERET') {
    bx(hp, 1.02, 0.16, 0.96, 0.06, hairTop + 0.04, -0.02, HAT, { rz: -0.14 });
    bx(hp, 0.86, 0.06, 0.82, 0.05, hairTop - 0.05, -0.02, HAT_D, { rz: -0.14 });
    bx(hp, 0.07, 0.1, 0.07, 0.09, hairTop + 0.17, -0.02, ROLE.S);
  }

  // 안경 (동그란 픽셀 테)
  if (look.accessory === 'GLASSES') {
    const fr = C('#3a2a1a'), gz = FF + 0.05;
    const ey = faceTop - 12 * PX + 0.005;                   // 눈 가운데
    for (const cx of [-(HW - B * 2) / 2 + 5.5 * PX, -(HW - B * 2) / 2 + 16.5 * PX]) {
      bx(hp, 0.2, 0.03, 0.02, cx, ey + 0.15, gz, fr);
      bx(hp, 0.2, 0.03, 0.02, cx, ey - 0.13, gz, fr);
      bx(hp, 0.03, 0.22, 0.02, cx - 0.115, ey + 0.01, gz, fr);
      bx(hp, 0.03, 0.22, 0.02, cx + 0.115, ey + 0.01, gz, fr);
    }
    bx(hp, 0.2, 0.03, 0.02, 0, ey + 0.06, gz, fr);
  }
  finish(hp, head, 'head');

  // 목도리 / 부엉이 (몸에 붙는 소품)
  let owl = null;
  if (look.accessory === 'SCARF') {
    const sp = part();
    bx(sp, 0.7, 0.14, 0.52, 0, TOP - 0.01, 0, ROLE.P);
    bx(sp, 0.71, 0.04, 0.53, 0, TOP - 0.01, 0, ROLE.S);
    for (let i = 0; i < 4; i++) bx(sp, 0.13, 0.08, 0.05, 0.18, TOP - 0.1 - i * 0.08, FZ + 0.05, i % 2 ? ROLE.S : ROLE.P);
    bx(sp, 0.14, 0.04, 0.055, 0.18, TOP - 0.43, FZ + 0.05, ROLE.S);
    finish(sp, body, 'scarf');
  } else if (look.accessory === 'OWL') {
    owl = new THREE.Group();
    const op = part();
    const O = C('#8a6a4a'), OD = C('#6a4a32'), OB = C('#e8d9b5');
    bx(op, 0.24, 0.26, 0.22, 0, 0.13, 0, O);
    bx(op, 0.18, 0.12, 0.02, 0, 0.12, 0.115, OB);
    bx(op, 0.05, 0.05, 0.02, -0.05, 0.19, 0.115, C('#1c1426'));
    bx(op, 0.05, 0.05, 0.02, 0.05, 0.19, 0.115, C('#1c1426'));
    bx(op, 0.02, 0.02, 0.02, -0.04, 0.205, 0.127, C('#ffffff'));
    bx(op, 0.02, 0.02, 0.02, 0.06, 0.205, 0.127, C('#ffffff'));
    bx(op, 0.04, 0.04, 0.03, 0, 0.14, 0.125, C('#d8a04a'));
    bx(op, 0.06, 0.06, 0.06, -0.08, 0.29, 0, OD);
    bx(op, 0.06, 0.06, 0.06, 0.08, 0.29, 0, OD);
    bx(op, 0.04, 0.16, 0.18, -0.13, 0.1, -0.01, OD);
    bx(op, 0.04, 0.16, 0.18, 0.13, 0.1, -0.01, OD);
    bx(op, 0.04, 0.03, 0.05, -0.05, 0.0, 0.06, C('#d8a04a'));
    bx(op, 0.04, 0.03, 0.05, 0.05, 0.0, 0.06, C('#d8a04a'));
    finish(op, owl, 'owl');
    owl.position.set(-0.2, 0.36, FZ + 0.14);           // 품에 안은 부엉이 (왼손 위)
    body.add(owl);
  }

  // ── 지팡이 (오른손) ──
  let wandGroup = null, wandTip = null, wandSpec;
  const wandGlowWanted = look.accessory === 'WAND';
  function clearWand() {
    if (!wandGroup) return;
    wandGroup.traverse(o => {
      if (o.isMesh) {
        o.geometry.dispose();
        const i = meshes.indexOf(o); if (i >= 0) meshes.splice(i, 1);
        const j = geometries.indexOf(o.geometry); if (j >= 0) geometries.splice(j, 1);
        if (o.material !== voxMat && o.material !== glowMat) {
          o.material.dispose();
          const k = materials.indexOf(o.material); if (k >= 0) materials.splice(k, 1);
        }
      }
    });
    rightHand.remove(wandGroup);
    wandGroup = null; wandTip = null;
  }
  function setWand(spec) {
    clearWand();
    wandSpec = spec;
    group.userData.wand = spec === undefined ? null : spec;
    if (spec === null) return;
    const legacy = spec === undefined;
    const s = legacy ? { wood: 'oak', color: '#5a3a22', length: 10, handle: 'plain', core: null } : spec;
    const woodHex = (s.color && /^#[0-9a-f]{6}$/i.test(s.color)) ? s.color : (WAND_WOODS[s.wood] || WAND_WOODS.oak);
    const W = C(woodHex), WD = shade(woodHex, -0.1), WL = shade(woodHex, 0.08);
    const len = Math.max(9, Math.min(14, Number(s.length) || 11)) * 0.034;
    const wp = part();
    const handleLen = 0.13;
    switch (s.handle) {
      case 'spiral':
        bx(wp, 0.045, handleLen, 0.045, 0, 0, 0, WD);
        for (let i = 0; i < 4; i++) bx(wp, 0.06, 0.025, 0.025, 0, -0.05 + i * 0.032, 0, WL, { ry: i * Math.PI / 4 });
        break;
      case 'knot':
        bx(wp, 0.05, handleLen, 0.05, 0, 0, 0, WD);
        bx(wp, 0.07, 0.035, 0.07, 0, -0.045, 0, W);
        bx(wp, 0.065, 0.03, 0.065, 0, 0.04, 0, W);
        break;
      case 'crystal':
        bx(wp, 0.045, handleLen, 0.045, 0, 0, 0, WD);
        bx(wp, 0.06, 0.06, 0.06, 0, -0.09, 0, C('#bfe6ff'), { glow: true, rx: Math.PI / 4, rz: Math.PI / 4 });
        break;
      default:
        bx(wp, 0.05, handleLen, 0.05, 0, 0, 0, WD);
        bx(wp, 0.06, 0.02, 0.06, 0, handleLen / 2, 0, W);
    }
    bx(wp, 0.032, len - handleLen, 0.032, 0, handleLen / 2 + (len - handleLen) / 2, 0, W);
    bx(wp, 0.024, 0.05, 0.024, 0, len + 0.02, 0, WL);
    wandGroup = new THREE.Group();
    const made = finish(wp, wandGroup, 'wand');
    // 'wand' 메쉬는 손 안에서만 보여 그림자 X
    made.forEach(m => { m.castShadow = false; });
    const glowCore = legacy ? (wandGlowWanted ? '#fff1b8' : null) : (WAND_CORES[s.core] || (wandGlowWanted ? '#fff1b8' : null));
    if (glowCore) {
      const tm = new THREE.MeshBasicMaterial({ color: glowCore, transparent: true, opacity: 1 });
      materials.push(tm);
      const tg = new THREE.BoxGeometry(0.05, 0.05, 0.05);
      geometries.push(tg);
      wandTip = new THREE.Mesh(tg, tm);
      wandTip.position.set(0, len + 0.06, 0);
      wandTip.rotation.set(Math.PI / 4, 0, Math.PI / 4);
      wandGroup.add(wandTip); meshes.push(wandTip);
    }
    wandGroup.position.set(0, -0.02, 0.06);
    wandGroup.rotation.x = 1.25;            // 앞쪽으로 겨눔
    rightHand.add(wandGroup);
    if (away) applyAway();
  }

  // 집중 중 머리 위 빛 구슬
  const orbGeo = new THREE.OctahedronGeometry(0.16, 0);
  geometries.push(orbGeo);
  const orbMat = new THREE.MeshBasicMaterial({ color: 0xffcf5a, transparent: true });
  materials.push(orbMat);
  const orb = new THREE.Mesh(orbGeo, orbMat);
  orb.position.set(0, 3.1, 0);
  orb.visible = false;
  group.add(orb);

  // ── 기숙사 색 정점 기록 (발→모자 쓸어 올리기용 높이 포함) ──
  group.updateMatrixWorld(true);
  const _v = new THREE.Vector3();
  function collectRoles() {
    houseVerts.length = 0;
    for (const m of meshes) {
      const spans = m.userData._roles;
      if (!spans) continue;
      const attr = m.geometry.attributes.color, posA = m.geometry.attributes.position;
      m.updateWorldMatrix(true, false);
      for (const sp of spans) {
        _v.set(0, 0, 0);
        for (let k = 0; k < sp.count; k++) { _v.x += posA.getX(sp.start + k); _v.y += posA.getY(sp.start + k); _v.z += posA.getZ(sp.start + k); }
        _v.multiplyScalar(1 / sp.count).applyMatrix4(m.matrixWorld);
        houseVerts.push({ attr, start: sp.start, count: sp.count, role: sp.role, y: _v.y });
      }
    }
  }
  collectRoles();

  // ── 상태 ──
  let away = false, focusing = false;
  let pose = options.pose === 'sit' ? 'sit' : 'stand';
  let clock = 0, lastPoseT = null, driven = false;
  let blinkIn = 2 + Math.random() * 3, blinkLeft = 0;
  let waveLeft = 0;
  let houseAnim = null;          // {t, from: pal, to: pal}
  let sparkles = null;

  function setFacing(rad) { group.rotation.y = rad; }
  function applyAway() {
    for (const m of materials) { m.opacity = away ? 0.4 : 1; m.depthWrite = !away; }
  }
  function setAway(v) {
    away = !!v;
    applyAway();
    if (away) orb.visible = false;
  }
  function setFocusing(v) {
    focusing = !!v;
    orb.visible = focusing && !away;
  }

  function paint(fromPal, toPal, sweepY, band) {
    const glow = C('#fff2c4');
    const tmp = new THREE.Color();
    for (const hv of houseVerts) {
      let c;
      if (sweepY === undefined || hv.y < sweepY - band) c = toPal[hv.role];
      else if (hv.y > sweepY) c = fromPal[hv.role];
      else c = tmp.copy(toPal[hv.role]).lerp(glow, 0.7 * (1 - (sweepY - hv.y) / band));
      const arr = hv.attr.array;
      for (let k = 0; k < hv.count; k++) { const i = (hv.start + k) * 3; arr[i] = c.r; arr[i + 1] = c.g; arr[i + 2] = c.b; }
      hv.attr.needsUpdate = true;
    }
  }

  const ANIM_LEN = 1.6;
  function setHouse(key, opt = {}) {
    const next = key && HOUSE_UNIFORM[key] ? key : null;
    const toPal = palette(next);
    const fromPal = pal;
    houseKey = next;
    pal = toPal;
    group.userData.house = next;
    if (opt.animate) {
      houseAnim = { t: 0, from: fromPal, to: toPal };
      startSparkles(next);
      paint(fromPal, toPal, -1, 0.3);
    } else {
      houseAnim = null;
      stopSparkles();
      paint(fromPal, toPal);
    }
  }

  function startSparkles(key) {
    stopSparkles();
    const N = 64;
    const geo = new THREE.BufferGeometry();
    const posArr = new Float32Array(N * 3), colArr = new Float32Array(N * 3);
    const u = key ? HOUSE_UNIFORM[key] : NEUTRAL_UNIFORM;
    const cs = [C('#fff4c8'), C(u.secondary), C('#ffffff'), C(u.primary).offsetHSL(0, 0, 0.25)];
    for (let i = 0; i < N; i++) { const c = cs[i % cs.length]; colArr.set([c.r, c.g, c.b], i * 3); }
    geo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
    const mat = new THREE.PointsMaterial({ size: 0.26, map: starTexture(THREE), alphaTest: 0.5, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    group.add(pts);
    sparkles = { pts, geo, mat, N, phase: Array.from({ length: N }, (_, i) => ({ a: (i / N) * Math.PI * 2 * 3 + Math.random(), d: Math.random() * 0.35, r: 0.78 + Math.random() * 0.3 })) };
    updateSparkles(0);
  }
  function stopSparkles() {
    if (!sparkles) return;
    group.remove(sparkles.pts);
    sparkles.geo.dispose(); sparkles.mat.dispose();
    sparkles = null;
  }
  function updateSparkles(t) {
    if (!sparkles) return;
    const p = t / ANIM_LEN;
    const arr = sparkles.geo.attributes.position.array;
    sparkles.phase.forEach((ph, i) => {
      const k = clamp01((p - ph.d * 0.6) / 0.75);                 // 각자 늦게 출발
      const y = -0.05 + k * 2.9;
      const r = ph.r * (1 - k * 0.35);
      const ang = ph.a + t * 7 + k * 4;
      arr[i * 3] = Math.cos(ang) * r;
      arr[i * 3 + 1] = y + Math.sin(t * 9 + i) * 0.04;
      arr[i * 3 + 2] = Math.sin(ang) * r;
    });
    sparkles.geo.attributes.position.needsUpdate = true;
    sparkles.mat.opacity = p < 0.85 ? 1 : clamp01((1 - p) / 0.15);
    sparkles.mat.size = 0.2 + Math.abs(Math.sin(t * 11)) * 0.12;
  }

  /** 시간(dt초)만큼 애니메이션 진행 */
  function step(dt) {
    clock += dt;
    // 샤랄라
    if (houseAnim) {
      houseAnim.t += dt;
      const t = houseAnim.t;
      const sweep = -0.2 + clamp01((t - 0.15) / 1.1) * 3.3;
      paint(houseAnim.from, houseAnim.to, sweep, 0.35);
      updateSparkles(t);
      const pop = t > 1.2 && t < 1.6 ? Math.sin((t - 1.2) / 0.4 * Math.PI) * 0.06 : 0;
      body.scale.setScalar(1 + pop);
      if (t >= ANIM_LEN) {
        paint(houseAnim.from, houseAnim.to);
        body.scale.setScalar(1);
        houseAnim = null;
        stopSparkles();
      }
    }
    // 눈 깜빡
    if (look.eyes === 'ROUND' || look.eyes === 'WINK') {
      if (blinkLeft > 0) {
        blinkLeft -= dt;
        if (blinkLeft <= 0) faceMat.map = faceTexture(THREE, look.skin, look.eyes, look.sparkle, look.blush, false);
      } else if ((blinkIn -= dt) <= 0) {
        blink();
        blinkIn = 2.5 + Math.random() * 3.5;
      }
    }
    if (waveLeft > 0) waveLeft = Math.max(0, waveLeft - dt);
  }
  function blink() {
    if (look.eyes !== 'ROUND' && look.eyes !== 'WINK') return;
    faceMat.map = faceTexture(THREE, look.skin, look.eyes, look.sparkle, look.blush, true);
    blinkLeft = 0.13;
  }
  function playWave() { waveLeft = 1.2; }

  /** 포즈와 시간(t, 초)에 맞춰 팔다리를 움직인다. 매 프레임 호출 (t 생략 = 내부 시계) */
  function setPose(p, t) {
    if (t !== undefined && t !== null && !driven) {
      if (lastPoseT !== null) step(Math.max(0, Math.min(0.1, t - lastPoseT)));
      lastPoseT = t;
    }
    applyPose(p, t === undefined || t === null ? clock : t);
  }
  function applyPose(p, t) {
    pose = p === 'sit' || p === 'walk' ? p : 'stand';
    body.rotation.x = 0;
    armL.rotation.set(0, 0, 0); armR.rotation.set(0, 0, 0);
    if (pose === 'walk') {
      const s = Math.sin(t * 10);
      legL.rotation.x = s * 0.6; legR.rotation.x = -s * 0.6;
      armL.rotation.x = -s * 0.5; armR.rotation.x = s * 0.5;
      body.position.y = Math.abs(Math.cos(t * 10)) * 0.07;
      head.rotation.x = 0;
      head.rotation.z = Math.sin(t * 10) * 0.03;
    } else if (pose === 'sit') {
      legL.rotation.x = legR.rotation.x = -1.3 + Math.sin(t * 2.2) * 0.06;     // 다리를 앞으로 뻗고 살랑
      legL.rotation.x += Math.sin(t * 2.2 + 1.5) * 0.08;
      armL.rotation.x = armR.rotation.x = -0.75;
      body.position.y = SEAT_HEIGHT - HIP_BOTTOM;
      head.rotation.x = focusing ? 0.16 + Math.sin(t * 1.6) * 0.04 : 0;     // 집중: 책을 내려다봄
      head.rotation.z = 0;
    } else {
      legL.rotation.x = legR.rotation.x = 0;
      armL.rotation.x = armR.rotation.x = Math.sin(t * 1.5) * 0.05;
      armL.rotation.z = -0.06; armR.rotation.z = 0.06;
      body.position.y = away ? 0 : Math.abs(Math.sin(t * 2)) * 0.025;
      head.rotation.x = away ? 0.3 : 0;      // 자리비움: 꾸벅
      head.rotation.z = away ? 0 : Math.sin(t * 1.1) * 0.025;
    }
    if (waveLeft > 0) {                       // 오른손 흔들기
      armR.rotation.x = 0;
      armR.rotation.z = 2.5 + Math.sin(clock * 16) * 0.35;
    }
    if (orb.visible) { orb.rotation.y = t * 2; orb.position.y = (pose === 'sit' ? 3.05 : 3.1) + Math.sin(t * 3) * 0.08; }
    if (owl) {
      owl.rotation.y = Math.sin(t * 0.7) * 0.6;
      if (pose !== 'walk' && waveLeft <= 0) { armL.rotation.x = -0.55; armL.rotation.z = 0.25; }   // 왼팔로 받쳐 안기
    }
    if (wandTip) wandTip.material.opacity = away ? 0.4 : 0.75 + Math.abs(Math.sin(t * 4)) * 0.25;
  }

  function update(dt) {
    driven = true;
    step(Math.max(0, Math.min(0.1, dt || 0)));
    applyPose(pose, clock);
  }

  function dispose() {
    stopSparkles();
    geometries.forEach(g => g.dispose());
    materials.forEach(m => m.dispose());     // 얼굴 텍스처는 캐시 공유라 지우지 않음
  }

  // 처음 상태
  setWand(options.wand);
  applyPose(pose, 0);

  Object.assign(group.userData, {
    setHouse, setWand, setPose, update, playWave, blink, rightHand,
    seatHeight: SEAT_HEIGHT,
    tagHeight: { stand: 3.35, sit: 3.3 },
    house: houseKey === undefined ? null : houseKey,
    wand: wandSpec === undefined ? null : wandSpec,
  });

  return {
    group, body, head, meshes, setFacing, setPose, setAway, setFocusing, dispose,
    get pose() { return pose; },
    userData: group.userData,
    setHouse, setWand, update, playWave, rightHand,
  };
}
