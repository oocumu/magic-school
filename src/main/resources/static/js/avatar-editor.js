/* ════════════════════════════════════════════════════════════
   캐릭터 꾸미기 미리보기
   - 폼 입력(hat, hatColor, robeColor, hair, hairColor, skin, eyes, accessory, sparkle, blush)이 바뀔 때마다
     wizard.js 로 마법사를 다시 만들어 돌려 보여 준다.
   - 드래그하면 직접 돌려 볼 수 있다.
   - 내 기숙사(data-house)의 교복 색으로 보여 준다.
   ════════════════════════════════════════════════════════════ */
import * as THREE from 'three';
import { buildWizard } from './wizard.js';

const box = document.getElementById('avatar-preview');
const form = box && (box.closest('form') || document.querySelector('form[data-avatar-form]') || document);
const FIELDS = ['hat', 'hatColor', 'robeColor', 'hair', 'hairColor', 'skin', 'eyes', 'accessory'];
const TOGGLES = ['sparkle', 'blush'];          // 체크박스 (켜기/끄기)
const PIXEL = 3;

if (box) {
  const renderer = new THREE.WebGLRenderer({ antialias: false });
  renderer.setPixelRatio(1);
  box.appendChild(renderer.domElement);
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  renderer.domElement.style.imageRendering = 'pixelated';

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x140e1c);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  camera.position.set(0, 2.0, 5.6);
  camera.lookAt(0, 1.38, 0);

  scene.add(new THREE.HemisphereLight(0xc8b8e0, 0x2a1a0a, 1.0));
  const key = new THREE.DirectionalLight(0xffe0b0, 1.2); key.position.set(3, 5, 4); scene.add(key);
  const candleLight = new THREE.PointLight(0xffb060, 1.1, 4); candleLight.position.set(-1.6, 1.2, 0.6); scene.add(candleLight);

  // 돌 받침대 + 양옆 촛불
  const stone = new THREE.MeshLambertMaterial({ color: 0x4a4250, flatShading: true });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.3, 0.3, 8), stone); base.position.y = -0.15; scene.add(base);
  const rug = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.04, 8), new THREE.MeshLambertMaterial({ color: 0x5a1e28 })); rug.position.y = 0.02; scene.add(rug);
  const flames = [];
  for (const x of [-1.4, 1.4]) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.6, 0.16), new THREE.MeshLambertMaterial({ color: 0xe8dcc0 })); c.position.set(x, 0.3, -0.3); scene.add(c);
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.1), new THREE.MeshBasicMaterial({ color: 0xffcf5a })); f.position.set(x, 0.7, -0.3); scene.add(f);
    flames.push(f);
  }

  const houseColor = box.dataset.houseColor || '#3b3f6b';
  let wizard = null;
  let rotation = 0.4, auto = true;

  function readLook() {
    const look = {};
    for (const name of FIELDS) {
      const checked = form.querySelector(`[name="${name}"]:checked`);
      const el = checked || form.querySelector(`[name="${name}"]`);
      if (el && el.value) look[name] = el.value;
    }
    for (const name of TOGGLES) {
      const el = form.querySelector(`input[type="checkbox"][name="${name}"]`);
      if (el) look[name] = el.checked;
    }
    if (!look.robeColor) look.robeColor = houseColor;
    return look;
  }
  function rebuild() {
    if (wizard) { scene.remove(wizard.group); wizard.dispose(); }
    // 기숙사 배정 전(data-house 없음)이면 무채색 교복
    wizard = buildWizard(THREE, readLook(), { shadows: false, house: box.dataset.house || null });
    scene.add(wizard.group);
  }
  form.addEventListener('input', rebuild);
  form.addEventListener('change', rebuild);
  rebuild();

  // 드래그로 돌리기
  let drag = null;
  renderer.domElement.addEventListener('pointerdown', (e) => { drag = e.clientX; auto = false; renderer.domElement.setPointerCapture(e.pointerId); });
  renderer.domElement.addEventListener('pointermove', (e) => { if (drag !== null) { rotation += (e.clientX - drag) * 0.02; drag = e.clientX; } });
  renderer.domElement.addEventListener('pointerup', () => { drag = null; setTimeout(() => auto = true, 2500); });

  function resize() {
    const w = box.clientWidth || 240, h = box.clientHeight || 240;
    renderer.setSize(Math.max(1, Math.floor(w / PIXEL)), Math.max(1, Math.floor(h / PIXEL)), false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(box);
  resize();

  const clock = new THREE.Clock();
  (function loop() {
    const dt = Math.min(0.1, clock.getDelta());
    const t = clock.elapsedTime;
    if (wizard) {
      if (auto) rotation = Math.sin(t * 0.6) * 0.8;
      wizard.setFacing(rotation);
      wizard.userData.update(dt);          // 눈 깜빡임 등
      wizard.setPose('stand', t);
    }
    flames.forEach((f, i) => f.scale.y = 0.8 + Math.abs(Math.sin(t * 8 + i)) * 0.5);
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  })();
}
