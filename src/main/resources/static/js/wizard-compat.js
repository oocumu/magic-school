/* ════════════════════════════════════════════════════════════
   wizard-compat.js — 입학식(onboarding.js)·캐릭터 만들기(welcome-character.js)가 쓰는
   wizard.js 연결 도우미 + 지팡이 3D 모형.

   wizard.js 약속(새 버전):
     buildWizard(THREE, look, {house, uncolored, pose, wand, shadows})
     → 돌려준 group.userData 에 setHouse(key|null,{animate}), setWand(w), rightHand, setPose(p), seatHeight, update(dt)
   옛 wizard.js 는 이 옵션들을 모른다 → 여기서 감지해서 대신 처리한다(fallback):
     - 색 없는 교복: robeColor 를 회색으로 바꿔 다시 만든다
     - setHouse: 그 기숙사로 다시 만든다 (반짝이 연출은 onboarding.js 가 덮어 줌)
     - 지팡이: 직접 만든 지팡이 모형(buildWandMesh)을 손 근처에 붙인다
   ════════════════════════════════════════════════════════════ */
import { buildWizard } from './wizard.js';

export const HOUSES = {
  STAR:   { key: 'STAR',   name: '아스트렐', label: '아스트렐 기숙사', crest: '⭐', color: '#ffd66b', deep: '#22306a' },
  MOON:   { key: 'MOON',   name: '루나리스', label: '루나리스 기숙사', crest: '🌙', color: '#b9a6ff', deep: '#43327a' },
  DAWN:   { key: 'DAWN',   name: '오렐리아', label: '오렐리아 기숙사', crest: '🌅', color: '#ff9fb8', deep: '#8e2232' },
  FOREST: { key: 'FOREST', name: '실바린',   label: '실바린 기숙사',   crest: '🌿', color: '#8fe3b5', deep: '#1f5e3e' },
};

const UNCOLORED_ROBE = '#77727e';   // 옛 wizard.js 용: 넥타이·안감이 회색이 되게

/** 새 wizard.js 인지 한 번 만들어 보고 기억해 둔다 */
let modernCache = null;

/**
 * 마법사 만들기 (새/옛 wizard.js 모두 지원)
 * @returns {{w, group, modern, setHouse, setWand, setPose, update, dispose, handLocal}}
 */
export function makeWizard(THREE, look, opts = {}) {
  const base = { ...(look || {}) };
  const build = (house, uncolored, wand) => {
    const l = { ...base };
    delete l.wand; delete l.house;
    if (modernCache === false && uncolored) l.robeColor = UNCOLORED_ROBE;
    return buildWizard(THREE, l, { shadows: false, house: house || undefined, uncolored: !!uncolored,
      pose: opts.pose || 'stand', wand: wand || null });
  };
  let house = opts.house || null, uncolored = !!opts.uncolored, wand = opts.wand || null, pose = opts.pose || 'stand';
  let w = build(house, uncolored, wand);
  if (modernCache === null) {
    modernCache = typeof w.group.userData.setHouse === 'function';
    if (!modernCache && uncolored) { w.dispose(); w = build(house, uncolored, wand); }
  }
  const outer = new THREE.Group();      // 바깥 그룹: 다시 만들어도 위치/회전이 유지되게
  outer.add(w.group);
  let fallbackWand = null, t = 0;

  function attachFallbackWand() {
    if (fallbackWand) { fallbackWand.parent && fallbackWand.parent.remove(fallbackWand); disposeObj(fallbackWand); fallbackWand = null; }
    if (!wand || modernCache) return;
    fallbackWand = buildWandMesh(THREE, wand, 0.62);
    w.group.add(fallbackWand);
    placeFallbackWand();
  }
  function placeFallbackWand() {
    if (!fallbackWand) return;
    const p = handLocal();
    fallbackWand.position.copy(p);
    // 앉아 있으면 앞으로 내밀고, 서 있으면 비스듬히 위로
    fallbackWand.rotation.set(pose === 'sit' ? 0.9 : 0.35, 0, -0.35);
  }
  /** 오른손 위치 (w.group 기준). 새 wizard.js 는 rightHand 를 주고, 옛 것은 어림값 */
  function handLocal() {
    const rh = w.group.userData.rightHand;
    if (rh && rh.getWorldPosition) {
      w.group.updateWorldMatrix(true, true);
      const v = rh.getWorldPosition(new THREE.Vector3());
      return w.group.worldToLocal(v);
    }
    return pose === 'sit' ? new THREE.Vector3(0.36, 0.42, 0.38) : new THREE.Vector3(0.42, 0.56, 0.08);
  }
  /** 두 손 앞 (소포를 받는 자리), w.group 기준 */
  function lapLocal() {
    const h = handLocal();
    return new THREE.Vector3(0, h.y + 0.05, h.z + 0.08);
  }

  function rebuild() {
    const facing = w.group.rotation.y;
    outer.remove(w.group); w.dispose();
    w = build(house, uncolored, wand);
    w.group.rotation.y = facing;
    outer.add(w.group);
    if (typeof w.group.userData.setPose === 'function') w.group.userData.setPose(pose);
    attachFallbackWand();
  }

  const api = {
    get w() { return w; },
    group: outer,
    get modern() { return !!modernCache; },
    get pose() { return pose; },
    /** 기숙사 색 입히기. 새 wizard.js 는 스스로 반짝이며 바뀌고, 옛 것은 다시 만든다 */
    setHouse(key, { animate = true } = {}) {
      house = key; uncolored = !key;
      if (modernCache) w.group.userData.setHouse(key, { animate });
      else rebuild();
    },
    setWand(nw) {
      wand = nw;
      if (modernCache && typeof w.group.userData.setWand === 'function') w.group.userData.setWand(nw);
      else attachFallbackWand();
    },
    setPose(p) {
      pose = p;
      if (typeof w.group.userData.setPose === 'function') w.group.userData.setPose(p);
      placeFallbackWand();
    },
    /** 엉덩이 높이 (앉을 때 의자 윗면 = 이 높이가 되도록 그룹을 내림) */
    seatHeight() {
      const s = w.group.userData.seatHeight;
      if (typeof s === 'function') return s();
      return typeof s === 'number' ? s : 0.06;
    },
    update(dt) {
      t += dt;
      if (typeof w.group.userData.update === 'function') w.group.userData.update(dt);
      else if (typeof w.setPose === 'function') w.setPose(pose, t);  // 옛 API: 매 프레임 팔다리 움직임
      if (fallbackWand) {
        const tip = fallbackWand.userData.tip;
        if (tip) tip.material.opacity = 0.65 + Math.abs(Math.sin(t * 3)) * 0.35;
      }
    },
    handLocal, lapLocal,
    /** 손 위치 (월드 좌표) */
    handWorld() { const v = handLocal(); w.group.updateWorldMatrix(true, true); return w.group.localToWorld(v); },
    lapWorld() { const v = lapLocal(); w.group.updateWorldMatrix(true, true); return w.group.localToWorld(v); },
    dispose() { if (fallbackWand) disposeObj(fallbackWand); w.dispose(); },
  };
  attachFallbackWand();
  if (typeof w.group.userData.setPose === 'function') w.group.userData.setPose(pose);
  return api;
}

export function disposeObj(o) {
  o.traverse(c => {
    if (c.geometry) c.geometry.dispose();
    if (c.material) (Array.isArray(c.material) ? c.material : [c.material]).forEach(m => { if (m.map) m.map.dispose(); m.dispose(); });
  });
}

/* ── 지팡이 모형 ──
   wand = {wood, core, length(9~14), color, handle}. 손잡이 끝이 원점, +Y 방향으로 뻗는다.
   scale 1 이면 길이 1인치 = 0.1 */
const WOOD_GRAIN = { oak: 0.08, holly: 0.03, ebony: -0.04, willow: 0.12, cherry: 0.06 };
const CORE_GLOW = { phoenix: 0xff9a4a, dragon: 0xff5a5a, unicorn: 0xe8f0ff, star: 0xffe27a };

export function buildWandMesh(THREE, wand, scale = 1) {
  const g = new THREE.Group();
  const len = Math.max(9, Math.min(14, Number(wand.length) || 11)) * 0.1;
  const col = new THREE.Color(wand.color || '#5a3b24');
  const hsl = {}; col.getHSL(hsl);
  const light = new THREE.Color().setHSL(hsl.h, hsl.s, Math.min(1, hsl.l + (WOOD_GRAIN[wand.wood] ?? 0.06) + 0.08));
  const dark = new THREE.Color().setHSL(hsl.h, hsl.s, Math.max(0, hsl.l - 0.08));
  const mat = (c, extra) => new THREE.MeshLambertMaterial({ color: c, flatShading: true, ...extra });
  const handleLen = 0.28;
  // 몸통: 끝으로 갈수록 가늘어지는 8각 기둥 + 결(마디) 몇 개
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.034, len - handleLen, 6), mat(col));
  shaft.position.y = handleLen + (len - handleLen) / 2; g.add(shaft);
  const rings = wand.wood === 'willow' ? 4 : wand.wood === 'oak' ? 3 : 2;
  for (let i = 1; i <= rings; i++) {
    const y = handleLen + (len - handleLen) * (i / (rings + 1));
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.036 - i * 0.004, 0.036 - i * 0.004, 0.018, 6), mat(light));
    r.position.y = y; g.add(r);
  }
  // 손잡이
  const hmat = mat(dark);
  if (wand.handle === 'spiral') {
    for (let i = 0; i < 6; i++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.03, 0.085), i % 2 ? hmat : mat(light));
      s.position.y = 0.03 + i * 0.045; s.rotation.y = i * 0.5; g.add(s);
    }
  } else if (wand.handle === 'knot') {
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, handleLen, 6), hmat); h.position.y = handleLen / 2; g.add(h);
    for (const [y, x] of [[0.08, 0.03], [0.19, -0.03]]) {
      const k = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.06), mat(light)); k.position.set(x, y, 0.01); g.add(k);
    }
  } else if (wand.handle === 'crystal') {
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, handleLen, 6), hmat); h.position.y = handleLen / 2; g.add(h);
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.055), new THREE.MeshBasicMaterial({ color: CORE_GLOW[wand.core] ?? 0xbfe0ff }));
    c.position.y = -0.04; g.add(c);
  } else {
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, handleLen, 8), hmat); h.position.y = handleLen / 2; g.add(h);
  }
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.025, 8), mat(0xc9a03a));
  cap.position.y = handleLen; g.add(cap);
  // 끝의 작은 빛 (심 종류에 따라 색이 다름)
  const tip = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.035),
    new THREE.MeshBasicMaterial({ color: CORE_GLOW[wand.core] ?? 0xffe27a, transparent: true }));
  tip.position.y = len + 0.01; g.add(tip);
  g.userData.tip = tip;
  g.userData.length = len;
  g.scale.setScalar(scale);
  return g;
}
