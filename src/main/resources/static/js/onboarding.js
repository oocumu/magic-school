/* ════════════════════════════════════════════════════════════
   onboarding.js — 입학식 (연회장 한 장면)
   ② 말하는 모자의 기숙사 배정  →  ③ 부엉이 소포 + 지팡이 고르기
   (그리고 /me/wand 에서는 부엉이 없이 지팡이 고르기 창만)

   흐름(누가 누구에게 무엇을 주나)
     ceremony.html 이 window.ONBOARD = {stage, mode, me(MemberSummary), wand, preferred} 를 준다
     → 이 파일이 연회장을 그리고(Three.js) 대화창을 띄운다
     → GET  /api/onboarding/questions   : 질문 6개 (점수 없이 글자만)
     → POST /api/onboarding/sorting     : 고른 답 번호들 → 서버(SortingService)가 기숙사를 정해 저장 → 결과만 받아 연출
     → GET  /api/onboarding/wand-options: 나무·심·손잡이·색 목록
     → POST /api/onboarding/wand        : 고른 지팡이 저장 → /welcome/done → 성(/castle) + 환영 토스트

   조작: 클릭·Enter·Space = 다음 대사, 1~4 = 대답 고르기, Esc = 연출 건너뛰기
   캐릭터는 wizard-compat.js 의 makeWizard 로 만든다(새 wizard.js 의 setHouse/setWand 를 쓰고, 없으면 대신 처리).
   ════════════════════════════════════════════════════════════ */
import * as THREE from 'three';
import { makeWizard, buildWandMesh, HOUSES, disposeObj } from './wizard-compat.js';

const OB = window.ONBOARD || {};
const ME = OB.me || {};
const MODE = OB.mode || 'ceremony';           // ceremony | change
let STAGE = OB.stage || 'SORTING';            // SORTING | WAND
const PIXEL = 3;
const $ = (id) => document.getElementById(id);

/* ───────── 아주 작은 효과음 (Web Audio, 설정에서 효과음을 끄면 조용) ───────── */
const Sfx = (() => {
  let ctx = null;
  const on = () => !window.NocturneSound || !window.NocturneSound.prefs || window.NocturneSound.prefs.sfx;
  function ac() {
    if (!on()) return null;
    if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(freq, t0, dur, type = 'sine', gain = 0.05, slide = 0) {
    const c = ac(); if (!c) return;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, c.currentTime + t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), c.currentTime + t0 + dur);
    g.gain.setValueAtTime(0.0001, c.currentTime + t0);
    g.gain.exponentialRampToValueAtTime(gain, c.currentTime + t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + t0 + dur);
    o.connect(g); g.connect(c.destination); o.start(c.currentTime + t0); o.stop(c.currentTime + t0 + dur + 0.05);
  }
  function noise(t0, dur, freq, gain = 0.05) {
    const c = ac(); if (!c) return;
    const len = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / len);
    const s = c.createBufferSource(); s.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
    const g = c.createGain(); g.gain.value = gain;
    s.connect(f); f.connect(g); g.connect(c.destination); s.start(c.currentTime + t0);
  }
  return {
    blip() { tone(520 + Math.random() * 120, 0, 0.05, 'triangle', 0.012); },
    sparkle() { [0, 4, 7, 12, 16, 19].forEach((n, i) => tone(880 * Math.pow(2, n / 12), i * 0.07, 0.35, 'sine', 0.025)); },
    whoosh() { noise(0, 0.9, 700, 0.08); },
    hoot() { tone(392, 0, 0.28, 'sine', 0.035, -40); tone(370, 0.36, 0.45, 'sine', 0.035, -50); },
    thud() { tone(120, 0, 0.18, 'sine', 0.08, -60); noise(0, 0.12, 300, 0.05); },
    hmm() { tone(150, 0, 0.5, 'triangle', 0.02, 20); },
  };
})();

/* ───────── 렌더러 / 장면 ───────── */
const host = $('ob-stage');
let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  host.appendChild(renderer.domElement);
  Object.assign(renderer.domElement.style, { width: '100%', height: '100%', imageRendering: 'pixelated', display: 'block' });
} catch (e) {
  renderer = null;
  $('ob-fallback').hidden = false;
}

const scene = new THREE.Scene();
const FOG = 0x0b0814;
scene.background = new THREE.Color(FOG);
scene.fog = new THREE.Fog(FOG, 13, 32);
const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 80);
const cam = {                                  // 카메라는 목표값을 향해 부드럽게 따라간다
  pos: new THREE.Vector3(0, 2.2, 6.6), look: new THREE.Vector3(0, 1.6, 0),
  tPos: new THREE.Vector3(0, 2.2, 6.6), tLook: new THREE.Vector3(0, 1.6, 0), speed: 2.2,
};
const CAM_HOME = { pos: [0, 2.3, 8.4], look: [0, 1.25, 0] };   // 대화창(아래 ⅓)에 가리지 않게 캐릭터가 위쪽에 오도록
function camTo(pos, look, speed = 2.2) { cam.tPos.set(...pos); cam.tLook.set(...look); cam.speed = speed; }
function camSnap() { cam.pos.copy(cam.tPos); cam.look.copy(cam.tLook); }

function rand(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const lam = (color, extra = {}) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
function box(w, h, d, mat, x, y, z, parent = scene) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof mat === 'number' ? lam(mat) : mat);
  m.position.set(x, y, z); parent.add(m); return m;
}

/* ── 연회장 (castle.js / room3d.js 의 촛불·돌 느낌을 작게 옮겨 옴) ── */
const flames = [];
const hallBanners = {};
let floatCandles = null;
function buildHall() {
  const r = rand(7);
  scene.add(new THREE.HemisphereLight(0x8a80c0, 0x2a1a0e, 0.75));
  const moon = new THREE.DirectionalLight(0x9aa0e0, 0.35); moon.position.set(-6, 12, 6); scene.add(moon);
  const warmA = new THREE.PointLight(0xffb060, 22, 16, 1.4); warmA.position.set(-2.5, 4.2, 2.5); scene.add(warmA);
  const warmB = new THREE.PointLight(0xff9a40, 14, 14, 1.4); warmB.position.set(3, 3.5, -2); scene.add(warmB);
  const key = new THREE.PointLight(0xffe2b0, 10, 9, 1.2); key.position.set(0.6, 3.2, 3.2); scene.add(key);
  flames.push({ light: warmA, base: 22 }, { light: warmB, base: 14 });

  // 바닥 돌판
  const floorTex = canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#3e3532'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) for (let x = 0; x < w; x += 32) {
      const off = (y / 16) % 2 ? 16 : 0, v = 50 + Math.floor(r() * 18);
      g.fillStyle = `rgb(${v + 8},${v},${v - 4})`; g.fillRect((x + off) % w, y, 30, 14);
    }
  });
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(8, 10);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 40), new THREE.MeshLambertMaterial({ map: floorTex }));
  floor.rotation.x = -Math.PI / 2; floor.position.z = -8; scene.add(floor);
  // 가운데 붉은 융단 + 금색 테두리
  box(2.2, 0.03, 26, 0x4a1820, 0, 0.015, -6);
  for (const sx of [-1, 1]) box(0.1, 0.035, 26, 0x9c7a32, sx * 1.0, 0.02, -6);

  // 뒤쪽 벽 + 스테인드글라스 창 3개
  const stoneTex = canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#2a2430'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 12) for (let x = 0; x < w; x += 24) {
      const off = (y / 12) % 2 ? 12 : 0, v = 40 + Math.floor(r() * 14);
      g.fillStyle = `rgb(${v},${v - 4},${v + 6})`; g.fillRect((x + off) % w, y, 22, 10);
    }
  });
  stoneTex.wrapS = stoneTex.wrapT = THREE.RepeatWrapping; stoneTex.repeat.set(5, 3);
  const wallM = new THREE.MeshLambertMaterial({ map: stoneTex });
  box(30, 16, 0.6, wallM, 0, 8, -18);
  const sideTex = stoneTex.clone(); sideTex.needsUpdate = true; sideTex.repeat.set(6, 3);
  for (const sx of [-1, 1]) box(0.6, 16, 30, new THREE.MeshLambertMaterial({ map: sideTex }), sx * 11, 8, -5);
  const glassTex = canvasTexture(32, 80, (g, w, h) => {
    const cols = ['#2f4a8a', '#c9a03a', '#7a2a35', '#3f6a4a', '#6a5a9a'];
    g.fillStyle = '#120c10'; g.fillRect(0, 0, w, h);
    for (let y = 2; y < h - 2; y += 6) for (let x = 2; x < w - 2; x += 6) {
      g.fillStyle = cols[Math.floor(r() * cols.length)]; g.fillRect(x, y, 5, 5);
    }
    g.fillStyle = '#120c10'; g.beginPath(); g.moveTo(0, 0); g.lineTo(w / 2, 0); g.lineTo(0, 14); g.fill();
    g.beginPath(); g.moveTo(w, 0); g.lineTo(w / 2, 0); g.lineTo(w, 14); g.fill();
  });
  for (const x of [-6, 0, 6]) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(x === 0 ? 2.6 : 2, x === 0 ? 7 : 5.6),
      new THREE.MeshBasicMaterial({ map: glassTex, color: 0x9a90a8 }));
    win.position.set(x, x === 0 ? 7.6 : 7, -17.65); scene.add(win);
  }
  // 기숙사 깃발 4개 (배정되면 그 깃발이 빛남)
  const order = ['STAR', 'MOON', 'DAWN', 'FOREST'];
  order.forEach((k, i) => {
    const H = HOUSES[k];
    const tex = canvasTexture(24, 48, (g, w, h) => {
      g.fillStyle = H.deep; g.fillRect(0, 0, w, h - 6);
      g.beginPath(); g.moveTo(0, h - 6); g.lineTo(w / 2, h); g.lineTo(w, h - 6); g.fill();
      g.fillStyle = H.color; g.fillRect(0, 2, w, 2); g.fillRect(2, 0, 2, h - 6); g.fillRect(w - 4, 0, 2, h - 6);
      drawCrest(g, k, w / 2, 20, 7, H.color);
    });
    const mat = new THREE.MeshLambertMaterial({ map: tex, emissive: new THREE.Color(H.color), emissiveIntensity: 0 });
    const b = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.8), mat);
    const x = [-8.6, -3.2, 3.2, 8.6][i];
    b.position.set(x, 9.6, -17.6); scene.add(b);
    hallBanners[k] = mat;
  });

  // 긴 식탁 두 줄 + 의자 + 탁상 촛불
  const wood = lam(0x4a2f1c), woodD = lam(0x2e1d12), cloth = lam(0x3a2840);
  for (const sx of [-1, 1]) {
    const x = sx * 4.6;
    box(1.8, 0.12, 18, wood, x, 0.86, -8);
    box(1.9, 0.02, 18, cloth, x, 0.93, -8);
    for (let z = -16; z <= 0; z += 4) { box(0.14, 0.8, 0.14, woodD, x - 0.7, 0.4, z); box(0.14, 0.8, 0.14, woodD, x + 0.7, 0.4, z); }
    for (const bx of [-1.35, 1.35]) box(0.5, 0.1, 18, woodD, x + bx, 0.48, -8);
    for (let z = -16; z <= 0; z += 2.2) {
      box(0.1, 0.28, 0.1, 0xe8dcc0, x, 1.08, z);
      const f = box(0.07, 0.11, 0.07, new THREE.MeshBasicMaterial({ color: 0xffcf5a }), x, 1.28, z);
      flames.push({ f, phase: r() * 6 });
      box(0.3, 0.06, 0.3, 0xb08a3a, x + 0.45, 0.96, z + 0.7);   // 금빛 접시
    }
  }
  // 앞쪽 단(교수석이 있을 자리)과 기둥 (뒤쪽 어둠 속)
  box(12, 0.5, 3, 0x2a2228, 0, 0.25, -15.5);
  for (const x of [-9.6, -4.4, 4.4, 9.6]) box(0.9, 14, 0.9, 0x2e2830, x, 7, -14.5);

  // 하늘 천장 (아주 높고 어둡게: 부엉이가 여기서 나타남)
  const skyTex = canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#0a0818'; g.fillRect(0, 0, w, h);
    const r2 = rand(42);
    for (let i = 0; i < 140; i++) { g.fillStyle = r2() < .2 ? '#ffe9a8' : '#c8c0ff'; g.fillRect(Math.floor(r2() * w), Math.floor(r2() * h), 1, 1); }
  });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(40, 50), new THREE.MeshBasicMaterial({ map: skyTex, fog: false, color: 0x8888aa }));
  sky.rotation.x = Math.PI / 2; sky.position.set(0, 17, -8); scene.add(sky);

  // 떠 있는 촛불 (InstancedMesh 2개로 가볍게)
  const N = 46;
  const body = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.38, 0.12), lam(0xeee2c6), N);
  const flame = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 0.13, 0.08), new THREE.MeshBasicMaterial({ color: 0xffd36a }), N);
  const data = [];
  for (let i = 0; i < N; i++) {
    let x, z;
    do { x = (r() - 0.5) * 17; z = -16 + r() * 18; } while (Math.abs(x) < 1.6 && z > -2.5);   // 캐릭터 바로 위는 비움
    data.push({ x, y: 4.2 + r() * 4.5, z, ph: r() * 6 });
  }
  scene.add(body, flame);
  floatCandles = { body, flame, data, m: new THREE.Matrix4() };
}

function drawCrest(g, key, cx, cy, s, color) {
  g.fillStyle = color;
  g.beginPath();
  if (key === 'STAR') {
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? s * 0.45 : s; g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
  } else if (key === 'MOON') {
    g.arc(cx, cy, s, 0, Math.PI * 2); g.fill(); g.globalCompositeOperation = 'destination-out';
    g.beginPath(); g.arc(cx + s * 0.5, cy - s * 0.2, s * 0.85, 0, Math.PI * 2); g.fill(); g.globalCompositeOperation = 'source-over'; return;
  } else if (key === 'DAWN') {
    g.arc(cx, cy + s * 0.3, s * 0.7, Math.PI, 0); g.fill();
    for (let i = 0; i < 5; i++) { const a = Math.PI + (i + 0.5) * Math.PI / 5; g.fillRect(cx + Math.cos(a) * s * 1.05 - 1, cy + s * 0.3 + Math.sin(a) * s * 1.05 - 1, 2, 2); }
    return;
  } else {
    g.moveTo(cx, cy - s); g.quadraticCurveTo(cx + s, cy, cx, cy + s); g.quadraticCurveTo(cx - s, cy, cx, cy - s);
  }
  g.fill();
}

/* ── 의자 (세 다리 나무 의자) ── */
const STOOL_TOP = 0.46;
function buildStool() {
  const g = new THREE.Group();
  const w = lam(0x5a3b24), wd = lam(0x3e2817);
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.08, 8), w); seat.position.y = STOOL_TOP - 0.04; g.add(seat);
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI * 2 / 3 + 0.3;
    const leg = box(0.08, STOOL_TOP - 0.06, 0.08, wd, Math.cos(a) * 0.28, (STOOL_TOP - 0.06) / 2, Math.sin(a) * 0.28, g);
    leg.rotation.z = Math.cos(a) * 0.08; leg.rotation.x = -Math.sin(a) * 0.08;
  }
  scene.add(g);
  return g;
}

/* ── 말하는 모자 (복셀) ──
   낡은 가죽 고깔모자. 앞쪽 주름이 눈썹·눈·입이 되고, 말할 때 입 주름이 벌어졌다 닫힌다. */
function buildHat() {
  const root = new THREE.Group();      // 위치 (머리 위)
  const sway = new THREE.Group();      // 흔들림
  root.add(sway);
  const C = [0x5c4a30, 0x524128, 0x665235, 0x4a3a24];
  const dark = lam(0x1e140c), stitch = lam(0xc9b48a), patch = lam(0x7a5a3a), band = lam(0x3a2418);
  // 챙 (살짝 물결)
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.96, 0.07, 12), lam(C[0]));
  brim.rotation.z = 0.04; sway.add(brim);
  const brimEdge = new THREE.Mesh(new THREE.CylinderGeometry(0.97, 0.99, 0.05, 12), lam(C[3]));
  brimEdge.position.y = -0.03; sway.add(brimEdge);
  box(0.62, 0.12, 0.62, band, 0, 0.09, 0, sway);
  // 고깔: 점점 작아지는 상자 6층. 위로 갈수록 뒤로 휘고, 끝은 앞으로 꺾인다
  const tiers = [];
  let y = 0.16, prev = sway;
  const sizes = [0.6, 0.52, 0.44, 0.36, 0.28, 0.2];
  sizes.forEach((s, i) => {
    const t = new THREE.Group();
    t.position.set(0, i === 0 ? y : 0.2, i === 0 ? 0 : -0.02);
    prev.add(t);
    box(s, 0.22, s, C[i % 3], 0, 0.11, 0, t);
    tiers.push(t); prev = t;
  });
  const tip = new THREE.Group(); tip.position.set(0, 0.22, 0); prev.add(tip);
  box(0.14, 0.18, 0.14, C[2], 0, 0.06, 0.05, tip).rotation.x = 0.7;
  box(0.1, 0.12, 0.1, C[1], 0, 0.1, 0.17, tip).rotation.x = 1.2;
  tiers[2].rotation.x = -0.12; tiers[3].rotation.x = -0.14; tiers[4].rotation.x = -0.1; tiers[5].rotation.z = 0.12;
  // 덧댄 헝겊 + 바늘땀
  box(0.16, 0.12, 0.02, patch, 0.14, 0.11, 0.27, tiers[1]);
  for (let i = 0; i < 4; i++) box(0.02, 0.02, 0.025, stitch, 0.07 + i * 0.045, 0.18, 0.275, tiers[1]);
  box(0.1, 0.1, 0.02, patch, -0.12, 0.1, -0.2, tiers[3]);
  // 얼굴: 눈썹 주름 + 반쯤 감은 눈 + 입 주름 (0층 앞면)
  const face = new THREE.Group(); face.position.set(0, 0, 0.305); tiers[0].add(face);
  const eyeL = box(0.17, 0.05, 0.02, dark, -0.13, 0.17, 0, face);
  const eyeR = box(0.17, 0.05, 0.02, dark, 0.13, 0.17, 0, face);
  const browL = box(0.17, 0.035, 0.03, lam(C[2]), -0.13, 0.215, 0.005, face); browL.rotation.z = -0.25;
  const browR = box(0.17, 0.035, 0.03, lam(C[2]), 0.13, 0.215, 0.005, face); browR.rotation.z = 0.25;
  const mouth = box(0.34, 0.045, 0.02, dark, 0, 0.05, 0, face);
  const lip = box(0.34, 0.035, 0.035, lam(C[2]), 0, 0.09, 0.008, face);
  // 눈이 살짝 빛나는 점
  const glintM = new THREE.MeshBasicMaterial({ color: 0xffd98a });
  const glL = box(0.04, 0.03, 0.022, glintM, -0.09, 0.175, 0.004, face);
  const glR = box(0.04, 0.03, 0.022, glintM, 0.17, 0.175, 0.004, face);
  return {
    root, sway, tiers, tip, mouth, lip, eyeL, eyeR, browL, browR, glL, glR,
    talking: false, thinking: false, cheer: 0, blink: 0, t: 0,
    update(dt) {
      this.t += dt; const t = this.t;
      const think = this.thinking ? 1 : 0;
      sway.rotation.z = Math.sin(t * 1.3) * 0.04 + think * Math.sin(t * 2.4) * 0.12;
      sway.rotation.x = Math.sin(t * 0.9) * 0.03 + (this.talking ? Math.sin(t * 9) * 0.025 : 0);
      tiers.forEach((tt, i) => { tt.rotation.z = (i === 5 ? 0.12 : 0) + Math.sin(t * 1.6 + i * 0.6) * 0.03 * (1 + think * 2); });
      tip.rotation.z = Math.sin(t * 2.2) * 0.15;
      const open = this.talking ? 0.04 + Math.abs(Math.sin(t * 13)) * 0.1 : 0.04;
      mouth.scale.y = THREE.MathUtils.lerp(mouth.scale.y, open / 0.04, Math.min(1, dt * 18));
      lip.position.y = 0.09 + (mouth.scale.y - 1) * 0.018;
      const browLift = this.cheer > 0 ? 0.03 : think ? -0.015 : 0;
      browL.position.y = browR.position.y = 0.215 + browLift + (this.talking ? Math.sin(t * 6) * 0.006 : 0);
      browL.rotation.z = think ? -0.05 : -0.25; browR.rotation.z = think ? 0.45 : 0.25;
      this.blink -= dt;
      const closed = this.blink < 0.12 && this.blink > 0;
      if (this.blink < 0) this.blink = 2.5 + Math.random() * 2.5;
      eyeL.scale.y = eyeR.scale.y = closed ? 0.3 : (think ? 0.6 : 1);
      glL.visible = glR.visible = !closed;
      if (this.cheer > 0) { this.cheer -= dt; sway.position.y = Math.abs(Math.sin(t * 10)) * 0.08; } else sway.position.y *= 0.9;
    },
  };
}

/* ── 반짝이 (샤랄라) ── */
const sparkTex = canvasTexture(16, 16, (g) => {
  g.fillStyle = '#fff';
  g.fillRect(7, 0, 2, 16); g.fillRect(0, 7, 16, 2); g.fillRect(5, 5, 6, 6);
});
const particles = [];
function burst(center, color, { n = 120, speed = 3.2, life = 1.6, size = 0.16, spiral = false, up = 1.5 } = {}) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3), vel = [], ph = [];
  for (let i = 0; i < n; i++) {
    pos[i * 3] = center.x; pos[i * 3 + 1] = center.y; pos[i * 3 + 2] = center.z;
    const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.3) * 1.4, s = speed * (0.4 + Math.random() * 0.8);
    vel.push(new THREE.Vector3(Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s + up, Math.sin(a) * Math.cos(e) * s));
    ph.push({ a, r: 0.55 + Math.random() * 0.4, h: Math.random() * 0.4, sp: 2.5 + Math.random() * 2 });
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color, size, map: sparkTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, alphaTest: 0.05 });
  const pts = new THREE.Points(geo, mat);
  scene.add(pts);
  particles.push({ pts, vel, ph, center: center.clone(), age: 0, life, spiral });
}
function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.age += dt;
    const arr = p.pts.geometry.attributes.position.array;
    const k = p.age / p.life;
    for (let j = 0; j < p.vel.length; j++) {
      if (p.spiral) {        // 몸을 휘감아 올라가는 반짝이
        const q = p.ph[j], a = q.a + p.age * q.sp, h = q.h + p.age * 1.6;
        arr[j * 3] = p.center.x + Math.cos(a) * q.r * (1 - k * 0.3);
        arr[j * 3 + 1] = p.center.y + h - 0.2;
        arr[j * 3 + 2] = p.center.z + Math.sin(a) * q.r * (1 - k * 0.3);
      } else {
        const v = p.vel[j];
        v.y -= 2.4 * dt; v.multiplyScalar(1 - dt * 1.2);
        arr[j * 3] += v.x * dt; arr[j * 3 + 1] += v.y * dt; arr[j * 3 + 2] += v.z * dt;
      }
    }
    p.pts.geometry.attributes.position.needsUpdate = true;
    p.pts.material.opacity = Math.max(0, 1 - k * k);
    if (p.age >= p.life) { scene.remove(p.pts); p.pts.geometry.dispose(); p.pts.material.dispose(); particles.splice(i, 1); }
  }
}

/* ── 부엉이 + 소포 ── */
function buildOwl() {
  const g = new THREE.Group();
  const mats = [];
  const M = (c, basic) => { const m = basic ? new THREE.MeshBasicMaterial({ color: c, transparent: true }) : lam(c, { transparent: true }); mats.push(m); return m; };
  const brown = M(0x6a4a2c), brownD = M(0x4a321c), belly = M(0xd8c09a), eyeW = M(0xffd25a, true), pupil = M(0x1a120c, true), beak = M(0xc9a03a);
  box(0.46, 0.52, 0.4, brown, 0, 0, 0, g);
  box(0.32, 0.36, 0.04, belly, 0, -0.04, 0.2, g);
  for (let i = 0; i < 3; i++) box(0.22, 0.025, 0.045, brownD, 0, 0.04 - i * 0.09, 0.21, g);
  const head = new THREE.Group(); head.position.y = 0.4; g.add(head);
  box(0.5, 0.36, 0.42, brown, 0, 0, 0, head);
  box(0.42, 0.26, 0.04, belly, 0, -0.01, 0.21, head);
  for (const sx of [-1, 1]) {
    box(0.13, 0.13, 0.03, eyeW, sx * 0.11, 0.02, 0.235, head);
    box(0.06, 0.07, 0.03, pupil, sx * 0.11, 0.02, 0.25, head);
    box(0.08, 0.14, 0.08, brownD, sx * 0.2, 0.22, 0, head).rotation.z = -sx * 0.3;   // 귀깃
  }
  box(0.06, 0.08, 0.08, beak, 0, -0.07, 0.25, head);
  const wings = [];
  for (const sx of [-1, 1]) {
    const w = new THREE.Group(); w.position.set(sx * 0.23, 0.12, 0); g.add(w);
    box(0.5, 0.06, 0.34, brownD, sx * 0.25, 0, 0, w);
    box(0.36, 0.05, 0.26, brown, sx * 0.62, 0, -0.04, w);
    box(0.2, 0.04, 0.18, brownD, sx * 0.86, 0, -0.06, w);
    wings.push({ w, sx });
  }
  box(0.26, 0.05, 0.24, brownD, 0, -0.26, -0.24, g).rotation.x = 0.4;   // 꼬리
  for (const sx of [-1, 1]) box(0.06, 0.1, 0.06, beak, sx * 0.1, -0.31, 0.04, g);   // 발
  g.userData = { wings, head, mats };
  return g;
}

function buildParcel(houseKey) {
  const g = new THREE.Group();
  const paperTex = canvasTexture(32, 32, (c, w, h) => {
    c.fillStyle = '#8a6438'; c.fillRect(0, 0, w, h);
    const rr = rand(5);
    for (let i = 0; i < 40; i++) { c.fillStyle = rr() < 0.5 ? '#7a5630' : '#9a7244'; c.fillRect(Math.floor(rr() * w), Math.floor(rr() * h), 2 + Math.floor(rr() * 5), 1); }
    c.fillStyle = 'rgba(40,24,10,.35)'; c.fillRect(0, h / 2 - 1, w, 1); c.fillRect(w / 3, 0, 1, h);
  });
  const paper = new THREE.MeshLambertMaterial({ map: paperTex });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.26, 0.36), paper); g.add(body);
  const lid = new THREE.Group(); lid.position.set(0, 0.13, -0.18); g.add(lid);
  const lidM = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.04, 0.38), paper); lidM.position.set(0, 0.02, 0.18); lid.add(lidM);
  const twine = lam(0xd9c79a);
  const strings = new THREE.Group(); g.add(strings);
  box(0.05, 0.3, 0.4, twine, 0, 0, 0, strings);
  box(0.66, 0.3, 0.05, twine, 0, 0, 0, strings);
  const bow = new THREE.Group(); bow.position.y = 0.17; strings.add(bow);
  box(0.12, 0.05, 0.06, twine, -0.07, 0, 0, bow).rotation.z = 0.4;
  box(0.12, 0.05, 0.06, twine, 0.07, 0, 0, bow).rotation.z = -0.4;
  const H = HOUSES[houseKey] || HOUSES.STAR;
  const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.08, 0.03, 10), lam(new THREE.Color(H.deep).lerp(new THREE.Color(H.color), 0.35).getHex()));
  seal.rotation.x = Math.PI / 2; seal.position.set(0.16, 0.02, 0.19); g.add(seal);
  const sealMark = box(0.05, 0.05, 0.012, new THREE.MeshBasicMaterial({ color: H.color }), 0.16, 0.02, 0.21, g);
  sealMark.rotation.z = Math.PI / 4;
  g.userData = { lid, strings, body };
  return g;
}

/* ───────── 장면 만들기 ───────── */
buildHall();
const stool = buildStool();
let myHouse = ME.house || null;
const baseLook = { ...(ME.look || {}) };
delete baseLook.wand; delete baseLook.house;
let wiz = null;
const charRoot = new THREE.Group(); scene.add(charRoot);
function spawnWizard({ house, uncolored, pose, wand, hatOff }) {
  if (wiz) { charRoot.remove(wiz.group); wiz.dispose(); }
  const look = { ...baseLook };
  if (hatOff) look.hat = 'NONE';
  wiz = makeWizard(THREE, look, { house, uncolored, pose, wand });
  charRoot.add(wiz.group);
  placeWizard();
  wiz.update(0);          // 포즈를 바로 적용 (머리 높이를 재기 전에)
}
function placeWizard() {
  if (wiz.pose === 'sit') { charRoot.position.set(0, STOOL_TOP - wiz.seatHeight(), 0); }
  else charRoot.position.set(0, 0, 0.62);
}
const hat = buildHat();
scene.add(hat.root);
let hatOnHead = true;
const hatSide = new THREE.Vector3(-1.45, 2.35, 0.35);
function headTop() {
  const b = new THREE.Box3();
  const target = (wiz.w && wiz.w.head) || wiz.w.group;
  charRoot.updateWorldMatrix(true, true);
  b.setFromObject(target);
  return b.max.y;
}
let hatHeadY = 2.0;
function seatHat() { hatHeadY = headTop() - 0.1; hat.root.position.set(0, hatHeadY, 0.02); hatOnHead = true; }

/* ───────── 작은 애니메이션 도구 (건너뛰기 지원) ───────── */
const tweens = [];
let skipFlag = false;           // 지금 연출을 건너뛰는 중
function tween(dur, fn, ease = (k) => k) {
  return new Promise(res => {
    if (skipFlag || dur <= 0) { fn(1); res(); return; }
    tweens.push({ t: 0, dur, fn, ease, res });
  });
}
function wait(sec) { return tween(sec, () => {}); }
function finishTweens() { while (tweens.length) { const tw = tweens.shift(); tw.fn(1); tw.res(); } }
const easeInOut = (k) => k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
const easeOut = (k) => 1 - Math.pow(1 - k, 3);

/* ───────── 대화창 (비주얼 노벨) ───────── */
const D = { box: $('ob-dialog'), name: $('ob-name'), text: $('ob-text'), choices: $('ob-choices'), next: $('ob-next'), prog: $('ob-progress') };
let advance = null;          // 지금 "다음"을 기다리는 함수
let typing = null;           // 지금 타자 치는 중이면 {finish}
function showDialog(v) { D.box.hidden = !v; }

/** 한 줄 말하기. wait=false 면 다 친 뒤 바로 다음으로, hold 초만큼 머무름 */
function say(text, { name = '말하는 모자', wait: needClick = true, hold = 0, speaker = hat } = {}) {
  showDialog(true);
  D.name.textContent = name;
  D.choices.innerHTML = ''; D.choices.hidden = true;
  D.next.hidden = true;
  return new Promise(resolve => {
    let i = 0, done = false;
    const chars = Array.from(text);
    D.text.textContent = '';
    if (speaker) speaker.talking = true;
    const finishTyping = () => {
      if (done) return;
      done = true; clearInterval(timer);
      D.text.textContent = text;
      if (speaker) speaker.talking = false;
      typing = null;
      if (needClick && !skipFlag) { D.next.hidden = false; advance = () => { advance = null; D.next.hidden = true; resolve(); }; }
      else setTimeout(resolve, skipFlag ? 0 : hold * 1000);
    };
    typing = { finish: finishTyping };
    if (skipFlag) { finishTyping(); return; }
    const timer = setInterval(() => {
      i++;
      D.text.textContent = chars.slice(0, i).join('');
      if (i % 3 === 0) Sfx.blip();
      if (i >= chars.length) finishTyping();
    }, 32);
  });
}

/** 질문: 글자 다 친 뒤 대답 버튼 → 고른 번호(0부터) */
async function ask(q, idx, total) {
  skipFlag = false; $('ob-skip').hidden = true;
  D.prog.hidden = false; D.prog.textContent = `질문 ${idx + 1} / ${total}`;
  await say(q.prompt, { wait: false });
  D.choices.hidden = false;
  D.choices.innerHTML = '';
  return new Promise(resolve => {
    const buttons = q.answers.map((a, i) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ob-choice';
      b.innerHTML = `<kbd>${i + 1}</kbd><span></span>`;
      b.querySelector('span').textContent = a.text;
      b.addEventListener('click', () => pick(i));
      D.choices.appendChild(b);
      return b;
    });
    // 첫 버튼에 바로 포커스를 주면 대사를 넘기던 Enter 가 1번을 골라 버린다 → 묶음에만 포커스 (Tab·1~4 로 고르기)
    D.choices.tabIndex = -1;
    D.choices.focus({ preventScroll: true });
    let chosen = false;
    function pick(i) {
      if (chosen) return; chosen = true;
      buttons.forEach((b, j) => { b.disabled = true; b.classList.toggle('picked', i === j); });
      choiceKey = null;
      Sfx.blip();
      setTimeout(() => { D.choices.hidden = true; D.prog.hidden = true; resolve(i); }, 380);
    }
    choiceKey = (n) => { if (n >= 0 && n < buttons.length) pick(n); };
  });
}
let choiceKey = null;

/* 입력: 클릭/Enter/Space = 다음, 1~4 = 대답, Esc = 건너뛰기 */
function onAdvance() {
  if (typing) { typing.finish(); return; }
  if (advance) advance();
}
D.box.addEventListener('click', (e) => { if (!e.target.closest('button')) onAdvance(); });
$('ob-stage').addEventListener('click', onAdvance);
window.addEventListener('keydown', (e) => {
  const tag = e.target && e.target.tagName;
  if (choiceKey && /^[1-4]$/.test(e.key)) { e.preventDefault(); choiceKey(Number(e.key) - 1); return; }
  if (e.key === 'Escape') { if (!$('ob-skip').hidden) { e.preventDefault(); skip(); } return; }
  if ((e.key === 'Enter' || e.key === ' ') && !/^(BUTTON|INPUT|A|SELECT|TEXTAREA)$/.test(tag)) { e.preventDefault(); onAdvance(); }
});
function skip() {
  skipFlag = true;
  finishTweens();
  if (typing) typing.finish();
  if (advance) advance();
}
$('ob-skip').addEventListener('click', skip);
function skippable(v) { $('ob-skip').hidden = !v; if (!v) skipFlag = false; }

/* ───────── 페이드 ───────── */
const fadeEl = $('ob-fade');
function fade(to, sec = 0.8) {
  fadeEl.style.transition = `opacity ${skipFlag ? 0 : sec}s ease`;
  fadeEl.style.opacity = String(to);
  return wait(sec);
}

/* ───────── 매 프레임 ───────── */
const clock = new THREE.Clock();
let owlState = null;
function frame() {
  const dt = Math.min(0.05, clock.getDelta()), t = clock.elapsedTime;
  for (let i = tweens.length - 1; i >= 0; i--) {
    const tw = tweens[i]; tw.t += dt;
    const k = Math.min(1, tw.t / tw.dur);
    tw.fn(tw.ease(k));
    if (k >= 1) { tweens.splice(i, 1); tw.res(); }
  }
  for (const f of flames) {
    if (f.f) f.f.scale.y = 0.8 + Math.abs(Math.sin(t * 8 + f.phase)) * 0.45;
    if (f.light) f.light.intensity = f.base * (0.9 + Math.sin(t * 7.3) * 0.05 + Math.sin(t * 12.1) * 0.04);
  }
  if (floatCandles) {
    const { body, flame, data, m } = floatCandles;
    data.forEach((d, i) => {
      const y = d.y + Math.sin(t * 0.8 + d.ph) * 0.12;
      m.makeTranslation(d.x, y, d.z); body.setMatrixAt(i, m);
      m.makeScale(1, 0.8 + Math.abs(Math.sin(t * 7 + d.ph)) * 0.4, 1); m.setPosition(d.x, y + 0.26, d.z); flame.setMatrixAt(i, m);
    });
    body.instanceMatrix.needsUpdate = true; flame.instanceMatrix.needsUpdate = true;
  }
  if (wiz) wiz.update(dt);
  hat.update(dt);
  if (!hatOnHead && !hat.moving) hat.root.position.y = hatSide.y + Math.sin(t * 1.4) * 0.08;
  if (owlState) owlState.tick(dt);
  updateParticles(dt);
  if (wandPreview) wandPreview.tick(dt);
  const k = 1 - Math.exp(-cam.speed * dt);
  cam.pos.lerp(cam.tPos, k); cam.look.lerp(cam.tLook, k);
  camera.position.copy(cam.pos); camera.lookAt(cam.look);
  if (renderer) renderer.render(scene, camera);
}
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  if (renderer) renderer.setSize(Math.max(1, Math.floor(w / PIXEL)), Math.max(1, Math.floor(h / PIXEL)), false);
  camera.aspect = w / h;
  // 화면이 세로로 길면 조금 물러서서 다 보이게
  camera.fov = w / h < 1.3 ? 50 : 40;
  camera.updateProjectionMatrix();
  if (panelOpen) framePanel();
}
window.addEventListener('resize', resize);

/* ───────── ② 기숙사 배정 ───────── */
const HOUSE_LINES = {
  STAR: ['호기심으로 반짝이는 눈… 밤새 질문을 품고 답을 찾아 나설 아이로구나.', '별자리 탑의 친구들이 망원경을 닦으며 너를 기다리고 있단다.'],
  MOON: ['고요한 물처럼 깊은 생각… 서두르지 않는 지혜가 보이는구나.', '달빛 서재의 친구들이 따뜻한 찻잔을 데워 두었단다.'],
  DAWN: ['먼저 손을 내미는 따뜻한 용기… 아침을 데려올 아이로구나.', '벽난로 앞 친구들이 네 자리를 비워 두었단다.'],
  FOREST: ['한 걸음씩 꾸준한 마음… 뿌리 깊은 다정함이 보이는구나.', '숲속 오두막의 친구들이 화분에 물을 주며 기다리고 있단다.'],
};

async function sortingCeremony() {
  const [questions] = await Promise.all([api('GET', '/api/onboarding/questions')]);
  const name = ME.nickname || '새 입학생';
  skippable(true);
  await fade(0, 1.4);
  await say('어흠! 거기, 머리 위를 보렴. 그래, 말하는 건 바로 나란다.');
  await say('나는 노크턴의 말하는 모자. 새 입학생의 마음을 살짝 들여다보고, 어울리는 기숙사를 찾아 주지.');
  if (OB.preferred) {
    await say(`어디 보자, ${name}… 마음 한구석에 벌써 정해 둔 이름이 있구나? 좋아, 기억해 두마.`);
    await say('그래도 질문은 해 봐야지! 그게 모자의 일이니까.');
  } else {
    await say(`${name}, 정답은 없단다. 떠오르는 대로 골라 보렴.`);
  }
  const answers = [];
  for (let i = 0; i < questions.length; i++) {
    const pick = await ask(questions[i], i, questions.length);
    answers.push(pick);
    const reaction = questions[i].answers[pick].reaction;
    skippable(true);
    if (reaction) { hat.cheer = 0.6; await say(reaction, { wait: false, hold: 1.1 }); }
  }
  // 서버가 배정 (점수표는 서버에만 있음)
  let result;
  try {
    result = await api('POST', '/api/onboarding/sorting', { answers });
  } catch (e) {
    toast(e.message, true);
    setTimeout(() => location.href = '/welcome', 1500);
    return;
  }
  skippable(true);
  // 뜸 들이기: 카메라가 천천히 다가가고 모자가 갸웃갸웃
  hat.thinking = true; Sfx.hmm();
  camTo([0, 2.5, 4.1], [0, 2.0, 0], 0.9);
  await say('흠…', { wait: false, hold: 0.9 });
  await say('흐음… 어렵구나, 어려워…', { wait: false, hold: 1.0 });
  await say(HOUSE_LINES[result.house][0], { wait: false, hold: 1.4 });
  if (result.preferred && result.honored) {
    await say(`네 대답들은 ${HOUSES[result.scoredHouse].name} 쪽으로도 기울어 있구나…`, { wait: false, hold: 1.1 });
    await say('하지만 입학 전에 마음속으로 정해 둔 곳이 있었지? 네가 원한다면… 좋아, 그 마음을 믿어 보마!', { wait: false, hold: 1.2 });
  } else if (result.preferred) {
    await say('게다가 네가 바라던 곳과도 딱 맞는구나!', { wait: false, hold: 1.0 });
  }
  hat.thinking = false;
  await say('좋아, 정했다! 너는——', { wait: false, hold: 0.5 });
  skippable(false);
  await announce(result);
  await say(HOUSE_LINES[result.house][1]);
  await say('자, 이제 마지막 준비가 하나 남았지… 저 위, 어둠 속을 보렴.');
  history.replaceState(null, '', '/welcome/wand');
  STAGE = 'WAND';
  setStepBar(3);
  await hatLiftOff();
  await owlDelivery();
}

/** 기숙사 발표: 배너 + 반짝이 + 교복 색 변신 */
async function announce(result) {
  const H = HOUSES[result.house];
  myHouse = result.house;
  document.documentElement.dataset.house = result.house;
  hat.cheer = 1.4;
  camTo([0, 2.3, 5.2], [0, 1.7, 0], 1.6);
  D.name.textContent = '말하는 모자';
  D.text.textContent = `${H.crest} ${H.name}!`;
  D.text.classList.add('shout');
  const banner = $('ob-banner');
  $('ob-banner-crest').textContent = H.crest;
  $('ob-banner-name').textContent = result.label;
  $('ob-banner-desc').textContent = result.description;
  banner.style.setProperty('--hc', H.color);
  banner.hidden = false;
  banner.classList.remove('show'); void banner.offsetWidth; banner.classList.add('show');
  Sfx.sparkle();
  const c = new THREE.Vector3(0, 1.1, 0);
  burst(c, H.color, { n: 140, speed: 3.4, life: 1.8, size: 0.14 });
  burst(new THREE.Vector3(0, 0.3, 0), H.color, { n: 70, life: 2.4, size: 0.12, spiral: true });
  burst(new THREE.Vector3(0, 0.6, 0), 0xffffff, { n: 40, life: 2.0, size: 0.09, spiral: true });
  const flash = new THREE.PointLight(new THREE.Color(H.color), 0, 10, 1.2); flash.position.set(0, 1.6, 1.4); scene.add(flash);
  tween(1.6, (k) => { flash.intensity = Math.sin(k * Math.PI) * 30; }).then(() => scene.remove(flash));
  tween(2.0, (k) => { hallBanners[result.house].emissiveIntensity = k * 0.8; });
  // 교복: 색 없음 → 기숙사 색 (새 wizard.js 는 스스로 샤랄라, 옛 것은 반짝이 속에서 갈아입음)
  await wait(0.35);
  wiz.setHouse(result.house, { animate: true });
  await wait(2.2);
  D.text.classList.remove('shout');
  banner.classList.remove('show');
  await wait(0.2);
  banner.hidden = true;
  camTo(CAM_HOME.pos, CAM_HOME.look, 1.4);
}

/** 모자가 머리에서 날아올라 옆에 둥실 (그 사이 캐릭터는 원래 모자로) */
async function hatLiftOff() {
  hat.moving = true;
  const from = hat.root.position.clone();
  const peak = new THREE.Vector3(-0.5, hatHeadY + 1.0, 0.2);
  await tween(0.7, (k) => { hat.root.position.lerpVectors(from, peak, easeOut(k)); hat.root.rotation.z = k * 0.3; });
  burst(new THREE.Vector3(0, hatHeadY - 0.1, 0.1), 0xffffff, { n: 40, speed: 1.4, life: 0.9, size: 0.1, up: 0.5 });
  spawnWizard({ house: myHouse, pose: 'sit', wand: null });
  await tween(0.7, (k) => { hat.root.position.lerpVectors(peak, hatSide, easeInOut(k)); hat.root.rotation.z = 0.3 - k * 0.3; });
  hat.moving = false; hatOnHead = false;
}

function setStepBar(n) {
  document.querySelectorAll('.ob-steps li').forEach((li, i) => {
    li.classList.toggle('on', i + 1 === n); li.classList.toggle('done', i + 1 < n);
  });
}

/* ───────── ③ 부엉이 소포 ───────── */
let parcel = null;
async function owlDelivery() {
  skippable(true);
  showDialog(false);               // 날아오는 동안은 장면만 보이게
  const owl = buildOwl();
  owl.scale.setScalar(0.8);
  scene.add(owl);
  const H = myHouse;
  parcel = buildParcel(H);
  parcel.scale.setScalar(0.85);
  owl.add(parcel); parcel.position.set(0, -0.48, 0.05);
  const lap = wiz.lapWorld();
  // 어둠 속 천장 → 크게 휘어 내려와 손 위를 지나 → 오른쪽 위 어둠으로
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-7, 15.5, -15), new THREE.Vector3(-5.5, 11, -10), new THREE.Vector3(-3.2, 6.2, -4.5),
    new THREE.Vector3(-1.0, 3.4, -0.4), new THREE.Vector3(lap.x + 0.2, lap.y + 1.25, lap.z + 0.25),
    new THREE.Vector3(1.8, 3.8, 1.2), new THREE.Vector3(4.6, 7.5, -2.5), new THREE.Vector3(7.5, 13.5, -11),
  ], false, 'catmullrom', 0.4);
  const RELEASE = 4 / 7;            // 다섯 번째 점(손 위)에서 놓음
  const DUR = 6.2;
  let released = false, hooted = false, whooshed = false;
  const tan = new THREE.Vector3(), look = new THREE.Vector3();
  camTo([0.4, 2.4, 7.4], [-0.9, 3.8, -1.5], 0.8);   // 살짝 올려다보며 기다림 (부엉이가 어둠에서 나타나는 곳)
  owlState = {
    u: 0,
    tick(dt) {
      this.u = Math.min(1, this.u + dt / DUR);
      // 속도: 내려올 때 빨라졌다가 손 위에서 살짝 느려짐
      const u = this.u < RELEASE ? easeInOut(this.u / RELEASE) * RELEASE : RELEASE + easeInOut((this.u - RELEASE) / (1 - RELEASE)) * (1 - RELEASE);
      curve.getPointAt(u, owl.position);
      curve.getTangentAt(Math.min(0.999, u), tan);
      look.copy(owl.position).add(new THREE.Vector3(tan.x, tan.y * 0.3, tan.z));
      owl.lookAt(look);
      owl.rotation.z += -tan.x * 0.3;
      const flap = u > RELEASE - 0.06 && u < RELEASE + 0.04 ? 16 : u < 0.3 ? 5 : 11;   // 내려올 땐 활공, 멈칫할 때 퍼덕퍼덕
      owl.userData.wings.forEach(({ w, sx }) => { w.rotation.z = sx * Math.sin(clock.elapsedTime * flap) * (u < 0.3 ? 0.25 : 0.7); });
      // 안개 속에서 스르륵 나타나고 사라짐 (어디서 나왔는지 모르게)
      const alpha = Math.min(1, u / 0.16) * Math.min(1, (1 - u) / 0.22);
      owl.userData.mats.forEach(m => m.opacity = alpha);
      if (!hooted && u > 0.12) { hooted = true; Sfx.hoot(); }
      if (!whooshed && u > RELEASE - 0.12) { whooshed = true; Sfx.whoosh(); camTo([0, 2.3, 5.6], [0, 1.5, 0], 1.6); }
      if (!released && u >= RELEASE) { released = true; dropParcel(); }
      if (this.u >= 1) { scene.remove(owl); disposeObj(owl); owlState = null; this.done && this.done(); }
    },
  };
  await new Promise(res => {
    owlState.done = res;
    // 건너뛰기: 부엉이는 바로 사라지고 소포는 손에
    const watchSkip = setInterval(() => {
      if (!owlState) { clearInterval(watchSkip); return; }
      if (skipFlag) { clearInterval(watchSkip); if (!released) { released = true; dropParcel(); } owlState.u = 1; owlState.tick(0); }
    }, 50);
  });
  await parcelLanded;
  skipFlag = false;
  skippable(false);
  camTo([0, 2.1, 5.4], [0, 1.3, 0], 1.5);
  await say('부엉이 우편이로구나! 노크턴의 부엉이는 주인을 절대 헷갈리지 않지.');
  await say('봉랍에 네 기숙사 빛깔이 찍혀 있지? 어서 풀어 보렴.');
  await unwrap();
}

let parcelLandedRes;
const parcelLanded = new Promise(r => parcelLandedRes = r);
function dropParcel() {
  const start = new THREE.Vector3(); parcel.getWorldPosition(start);
  scene.attach(parcel);
  const lap = wiz.lapWorld();
  const end = lap.clone().add(new THREE.Vector3(0, 0.06, 0.05));
  const rot0 = parcel.rotation.clone();
  tween(skipFlag ? 0 : 0.75, (k) => {
    // 포물선으로 툭
    parcel.position.lerpVectors(start, end, k);
    parcel.position.y += Math.sin(k * Math.PI) * 0.25;
    parcel.rotation.set(rot0.x * (1 - k), rot0.y * (1 - k) + (1 - k) * 0.6, rot0.z * (1 - k));
  }, (k) => k * k).then(() => {
    Sfx.thud();
    burst(end, 0xd8c09a, { n: 18, speed: 0.9, life: 0.6, size: 0.06, up: 0.3 });
    // 손에 받는 순간 살짝 눌림
    return tween(0.25, (k) => { parcel.position.y = end.y - Math.sin(k * Math.PI) * 0.05; });
  }).then(() => parcelLandedRes());
}

async function unwrap() {
  if (!parcel) return;
  const { strings, lid, body } = parcel.userData;
  Sfx.sparkle();
  await tween(0.35, (k) => { strings.scale.setScalar(1 + k * 0.3); strings.position.y = k * 0.2; strings.traverse(o => { if (o.material) { o.material.transparent = true; o.material.opacity = 1 - k; } }); });
  await tween(0.45, (k) => { lid.rotation.x = -k * 2.0; });
  const p = new THREE.Vector3(); parcel.getWorldPosition(p);
  burst(p.clone().add(new THREE.Vector3(0, 0.2, 0)), HOUSES[myHouse].color, { n: 60, speed: 1.6, life: 1.2, size: 0.1, up: 1.2 });
  await tween(0.4, (k) => { parcel.scale.setScalar(0.85 * (1 - k)); parcel.traverse(o => { if (o.material) { o.material.transparent = true; o.material.opacity = 1 - k; } }); });
  scene.remove(parcel); disposeObj(parcel); parcel = null;
  await openWandPanel();
}

/* ───────── 지팡이 고르기 창 ───────── */
const SUGGEST = {
  STAR: { wood: 'holly', core: 'star', length: 11, color: '#5a3b24', handle: 'crystal' },
  MOON: { wood: 'ebony', core: 'unicorn', length: 12, color: '#3a2a5c', handle: 'spiral' },
  DAWN: { wood: 'cherry', core: 'phoenix', length: 10, color: '#8a5a34', handle: 'plain' },
  FOREST: { wood: 'oak', core: 'unicorn', length: 12, color: '#2f4d37', handle: 'knot' },
};
let panelOpen = false;
let wandSel = null;
let wandPreview = null;
let options = null;

function framePanel() {
  // 창이 오른쪽을 덮으니 캐릭터가 왼쪽 빈 곳에 오도록 카메라를 옮긴다
  const pw = $('ob-wand-panel').getBoundingClientRect().width || 420;
  const frac = Math.min(0.6, pw / window.innerWidth);
  const dist = 6.4;
  const halfW = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * dist * camera.aspect;
  const shift = frac * halfW;                   // 화면의 (frac/2)*2 만큼 → 남은 영역 가운데
  camTo([shift, 2.0, 0.62 + dist], [shift, 1.35, 0.62], 2);
}

async function openWandPanel() {
  options = options || await api('GET', '/api/onboarding/wand-options');
  wandSel = { ...(OB.wand || SUGGEST[myHouse] || SUGGEST.STAR) };
  delete wandSel.woodLabel; delete wandSel.coreLabel; delete wandSel.handleLabel;
  // 일어서서 지팡이를 든다
  if (wiz.pose === 'sit') {
    await tween(0.35, (k) => { charRoot.position.y = (STOOL_TOP - wiz.seatHeight()) + Math.sin(k * Math.PI) * 0.25; });
    wiz.setPose('stand'); placeWizard();
  }
  wiz.setWand(wandSel);
  burst(wiz.handWorld(), HOUSES[myHouse].color, { n: 40, speed: 1.2, life: 1.0, size: 0.08, up: 0.6 });
  renderOptions();
  const panel = $('ob-wand-panel');
  panel.hidden = false;
  void panel.offsetWidth;
  panel.classList.add('open');
  panelOpen = true;
  framePanel();
  showDialog(false);
  initWandPreview();
  updateWand();
  setTimeout(() => { const f = panel.querySelector('.ob-opt[aria-checked="true"]'); f && f.focus({ preventScroll: true }); }, 450);
}

function renderOptions() {
  const mk = (hostId, list, key) => {
    const host = $(hostId);
    host.innerHTML = '';
    host.setAttribute('role', 'radiogroup');
    list.forEach(o => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'ob-opt'; b.setAttribute('role', 'radio');
      b.dataset.key = o.key; b.title = o.desc;
      b.textContent = o.label;
      b.addEventListener('click', () => { wandSel[key] = o.key; updateWand(); Sfx.blip(); });
      host.appendChild(b);
    });
  };
  mk('ob-opt-wood', options.woods, 'wood');
  mk('ob-opt-core', options.cores, 'core');
  mk('ob-opt-handle', options.handles, 'handle');
  const sw = $('ob-opt-color'); sw.innerHTML = ''; sw.setAttribute('role', 'radiogroup');
  options.colors.forEach(c => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'ob-sw'; b.setAttribute('role', 'radio'); b.dataset.key = c;
    b.style.background = c; b.title = c; b.setAttribute('aria-label', '몸통 색 ' + c);
    b.addEventListener('click', () => { wandSel.color = c; updateWand(); Sfx.blip(); });
    sw.appendChild(b);
  });
  const len = $('ob-len');
  len.min = options.minLength; len.max = options.maxLength;
  len.oninput = () => { wandSel.length = Number(len.value); updateWand(); };
}

function updateWand() {
  const mark = (hostId, val) => $(hostId).querySelectorAll('[role=radio]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.key === val)));
  mark('ob-opt-wood', wandSel.wood); mark('ob-opt-core', wandSel.core); mark('ob-opt-handle', wandSel.handle); mark('ob-opt-color', wandSel.color);
  $('ob-len').value = wandSel.length;
  $('ob-len-out').textContent = wandSel.length + '인치';
  const lab = (list, k) => (list.find(o => o.key === k) || {}).label || k;
  const desc = (list, k) => (list.find(o => o.key === k) || {}).desc || '';
  $('ob-desc-wood').textContent = desc(options.woods, wandSel.wood);
  $('ob-desc-core').textContent = desc(options.cores, wandSel.core);
  $('ob-desc-handle').textContent = desc(options.handles, wandSel.handle);
  $('ob-wand-summary').textContent = `${lab(options.woods, wandSel.wood)} · ${lab(options.cores, wandSel.core)} · ${wandSel.length}인치`;
  wiz.setWand({ ...wandSel });
  if (wandPreview) wandPreview.set(wandSel);
}

/** 오른쪽 창 위쪽의 빙글빙글 도는 지팡이 미리보기 (작은 캔버스) */
function initWandPreview() {
  if (wandPreview || !renderer) return;
  const el = $('ob-wand-preview');
  let r2;
  try { r2 = new THREE.WebGLRenderer({ antialias: false, alpha: true }); } catch (e) { return; }
  r2.setPixelRatio(1);
  el.appendChild(r2.domElement);
  Object.assign(r2.domElement.style, { width: '100%', height: '100%', imageRendering: 'pixelated', display: 'block' });
  const s2 = new THREE.Scene();
  s2.add(new THREE.HemisphereLight(0xfff0d0, 0x3a2a1a, 1.2));
  const dl = new THREE.DirectionalLight(0xffe0b0, 1.0); dl.position.set(2, 3, 4); s2.add(dl);
  const c2 = new THREE.PerspectiveCamera(30, 2, 0.1, 20);
  c2.position.set(0, 0, 3.4); c2.lookAt(0, 0, 0);
  const pivot = new THREE.Group(); s2.add(pivot);
  let mesh = null, t = 0;
  const resize2 = () => {
    const w = el.clientWidth || 300, h = el.clientHeight || 120;
    r2.setSize(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)), false);
    c2.aspect = w / h; c2.updateProjectionMatrix();
  };
  new ResizeObserver(resize2).observe(el); resize2();
  wandPreview = {
    set(w) {
      if (mesh) { pivot.remove(mesh); disposeObj(mesh); }
      mesh = buildWandMesh(THREE, w, 3.0);
      mesh.position.y = -(mesh.userData.length * 3.0) / 2;
      pivot.add(mesh);
    },
    tick(dt) {
      t += dt;
      pivot.rotation.set(t * 0.9, Math.sin(t * 0.5) * 0.35, Math.PI / 2 - 0.12);   // 눕혀서 제 몸통 축으로 빙글
      if (mesh) mesh.userData.tip.material.opacity = 0.6 + Math.abs(Math.sin(t * 3)) * 0.4;
      r2.render(s2, c2);
    },
  };
}

async function saveWand() {
  const btn = $('ob-wand-save');
  btn.disabled = true;
  try {
    const saved = await api('POST', '/api/onboarding/wand', wandSel);
    Sfx.sparkle();
    burst(wiz.handWorld(), HOUSES[myHouse].color, { n: 80, speed: 2, life: 1.4, size: 0.1, up: 1.4 });
    const panel = $('ob-wand-panel');
    panel.classList.remove('open');
    panelOpen = false;
    setTimeout(() => { panel.hidden = true; }, 500);
    camTo([0, 2.0, 5.6], [0, 1.4, 0.4], 1.6);
    if (MODE === 'change') {
      await say(`${saved.woodLabel}에 ${saved.coreLabel}… 새 짝꿍도 잘 어울리는구나!`, { wait: false, hold: 1.4 });
      location.href = '/me';
      return;
    }
    await say(`${saved.woodLabel}에 ${saved.coreLabel}… 손에 꼭 맞는 좋은 짝을 골랐구나.`);
    await say(`이제 정말 노크턴의 학생이란다. ${HOUSES[myHouse].crest} ${HOUSES[myHouse].name}의 문이 너를 기다리고 있어.`, { wait: false, hold: 0.3 });
    D.next.hidden = true;
    $('ob-finish').hidden = false;
    $('ob-start').focus({ preventScroll: true });
  } catch (e) {
    toast(e.message, true);
    btn.disabled = false;
  }
}
$('ob-wand-save').addEventListener('click', saveWand);

/* ───────── 시작 ───────── */
async function start() {
  resize();
  if (renderer) renderer.setAnimationLoop(frame); else setInterval(frame, 50);
  fadeEl.style.opacity = '1';
  if (MODE === 'change') {
    myHouse = ME.house;
    spawnWizard({ house: myHouse, pose: 'stand', wand: OB.wand });
    hatOnHead = false; hat.root.position.copy(hatSide);
    camTo(CAM_HOME.pos, CAM_HOME.look); camSnap();
    await fade(0, 0.6);
    await openWandPanel();
    camSnap();
    return;
  }
  if (STAGE === 'SORTING') {
    spawnWizard({ house: null, uncolored: true, pose: 'sit', hatOff: true });
    seatHat();
    camTo([0, 4.2, 12], [0, 2.6, 0]); camSnap();
    camTo(CAM_HOME.pos, CAM_HOME.look, 0.7);
    await sortingCeremony();
  } else {
    // 새로고침: 이미 배정받았으면 기숙사 교복 + 옆에 떠 있는 모자, 부엉이부터
    myHouse = ME.house;
    document.documentElement.dataset.house = myHouse;
    spawnWizard({ house: myHouse, pose: 'sit', wand: null });
    hatOnHead = false; hat.root.position.copy(hatSide);
    if (hallBanners[myHouse]) hallBanners[myHouse].emissiveIntensity = 0.8;
    camTo(CAM_HOME.pos, CAM_HOME.look); camSnap();
    skippable(true);
    await fade(0, 1.0);
    await say('다시 왔구나! 부엉이가 아직 네 소포를 들고 기다리고 있단다.');
    await say('저 위, 어둠 속을 보렴.');
    await owlDelivery();
  }
}
start().catch(e => { console.warn(e); toast('입학식을 불러오지 못했어요. 새로고침해 주세요.', true); });
