/* ════════════════════════════════════════════════════════════
   입학 준비 ① 캐릭터 만들기 미리보기 (welcome/character.html)
   - 폼의 모든 입력(라디오·색·체크박스)을 읽어서 마법사를 다시 만든다.
     (꾸미기 칸이 늘어나도 이름만 맞으면 그대로 반영되게 폼 전체를 읽음)
   - 교복은 아직 "색 없음"(options.uncolored). 옛 wizard.js 면 회색 넥타이로 대신.
   - 누가 부르나: welcome/character.html (module)
   - 누구를 부르나: wizard-compat.js(makeWizard) → wizard.js
   ════════════════════════════════════════════════════════════ */
import * as THREE from 'three';
import { makeWizard } from './wizard-compat.js';

const box = document.getElementById('avatar-preview');
const form = document.getElementById('avatar-form');
const PIXEL = 3;

function readLook() {
  const look = {};
  for (const el of form.elements) {
    if (!el.name || el.name.startsWith('_') || el.type === 'submit' || el.type === 'button') continue;
    if (el.type === 'radio') { if (el.checked) look[el.name] = el.value; }
    else if (el.type === 'checkbox') look[el.name] = el.checked;
    else if (el.value) look[el.name] = el.value;
  }
  return look;
}

if (box) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: false }); }
  catch (e) { box.textContent = '3D 미리보기를 켤 수 없는 브라우저예요.'; throw e; }
  renderer.setPixelRatio(1);
  box.appendChild(renderer.domElement);
  Object.assign(renderer.domElement.style, { width: '100%', height: '100%', imageRendering: 'pixelated', display: 'block' });

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x120d18);
  scene.fog = new THREE.Fog(0x120d18, 9, 16);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 2.3, 7.4);
  camera.lookAt(0, 1.35, 0);

  scene.add(new THREE.HemisphereLight(0xc8b8e0, 0x2a1a0a, 0.95));
  const key = new THREE.DirectionalLight(0xffe0b0, 1.1); key.position.set(3, 5, 4); scene.add(key);
  const warm = new THREE.PointLight(0xffa040, 4, 7); warm.position.set(-1.6, 1.8, 1.2); scene.add(warm);

  // 거울 앞 둥근 단 + 양옆 촛대 + 뒤쪽 거울 틀
  const stone = new THREE.MeshLambertMaterial({ color: 0x4a4250, flatShading: true });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.35, 0.3, 8), stone); base.position.y = -0.15; scene.add(base);
  const rug = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 0.04, 8), new THREE.MeshLambertMaterial({ color: 0x5a1e28 })); rug.position.y = 0.02; scene.add(rug);
  const frameM = new THREE.MeshLambertMaterial({ color: 0x8a6a2a, flatShading: true });
  const glassM = new THREE.MeshBasicMaterial({ color: 0x241a34 });
  const mirror = new THREE.Group();
  const glass = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.6, 0.05), glassM); glass.position.y = 1.9; mirror.add(glass);
  for (const [w, h, x, y] of [[2.7, 0.16, 0, 3.75], [2.7, 0.16, 0, 0.05], [0.16, 3.8, -1.27, 1.9], [0.16, 3.8, 1.27, 1.9], [0.5, 0.3, 0, 3.95]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), frameM); b.position.set(x, y, 0); mirror.add(b);
  }
  mirror.position.z = -1.8; scene.add(mirror);
  const flames = [];
  for (const x of [-1.6, 1.6]) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.7, 0.16), new THREE.MeshLambertMaterial({ color: 0xe8dcc0 })); c.position.set(x, 0.35, -0.6); scene.add(c);
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.1), new THREE.MeshBasicMaterial({ color: 0xffcf5a })); f.position.set(x, 0.8, -0.6); scene.add(f);
    flames.push(f);
  }
  // 떠다니는 먼지 반짝이
  const dustGeo = new THREE.BufferGeometry();
  const dustPos = new Float32Array(60 * 3);
  for (let i = 0; i < 60; i++) { dustPos[i * 3] = (Math.random() - 0.5) * 5; dustPos[i * 3 + 1] = Math.random() * 4; dustPos[i * 3 + 2] = (Math.random() - 0.5) * 3; }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xffe2a0, size: 0.05, transparent: true, opacity: 0.7 }));
  scene.add(dust);

  let wiz = null;
  let rotation = 0.35, auto = true;
  function rebuild() {
    if (wiz) { scene.remove(wiz.group); wiz.dispose(); }
    wiz = makeWizard(THREE, readLook(), { uncolored: true, pose: 'stand' });
    wiz.group.rotation.y = rotation;
    scene.add(wiz.group);
  }
  let pending = 0;
  const schedule = () => { cancelAnimationFrame(pending); pending = requestAnimationFrame(rebuild); };
  form.addEventListener('input', schedule);
  form.addEventListener('change', schedule);
  rebuild();

  let drag = null;
  const cv = renderer.domElement;
  cv.addEventListener('pointerdown', (e) => { drag = e.clientX; auto = false; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', (e) => { if (drag !== null) { rotation += (e.clientX - drag) * 0.02; drag = e.clientX; } });
  cv.addEventListener('pointerup', () => { drag = null; setTimeout(() => auto = true, 2500); });

  function resize() {
    const w = box.clientWidth || 300, h = box.clientHeight || 300;
    renderer.setSize(Math.max(1, Math.floor(w / PIXEL)), Math.max(1, Math.floor(h / PIXEL)), false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(box);
  resize();

  const clock = new THREE.Clock();
  (function loop() {
    const dt = Math.min(0.05, clock.getDelta()), t = clock.elapsedTime;
    if (wiz) {
      if (auto) rotation = Math.sin(t * 0.6) * 0.7;
      wiz.group.rotation.y = rotation;
      wiz.update(dt);
    }
    flames.forEach((f, i) => f.scale.y = 0.8 + Math.abs(Math.sin(t * 8 + i)) * 0.5);
    dust.rotation.y = t * 0.05;
    dust.position.y = Math.sin(t * 0.4) * 0.1;
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  })();
}
