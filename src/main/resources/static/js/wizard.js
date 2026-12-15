/* ════════════════════════════════════════════════════════════
   복셀 마법사 만들기 (성·자습실 3D + 캐릭터 꾸미기 미리보기 공용)
   - 2등신 꼬마 마법사 + 마법학교 교복(검은 로브, 흰 셔츠, 회색 조끼, 줄무늬 넥타이).
   - 기숙사(options.house)마다 로브 안감·넥타이·조끼 테두리·문장 색이 바뀐다.
   - 얼굴(눈·볼·입)은 머리의 +Z 쪽. facing 0 = +Z(기본 카메라 쪽)를 바라봄.
   - look: {hat, hatColor, robeColor, hair, hairColor, skin, eyes, accessory}
   ════════════════════════════════════════════════════════════ */

export const DEFAULT_LOOK = {
  hat: 'POINTED', hatColor: '#3a2a5c', robeColor: '#3b3f6b', hair: 'SHORT',
  hairColor: '#4a3426', skin: '#f2c9a0', eyes: 'ROUND', accessory: 'NONE',
};

/** 기숙사 교복 색: 주색(넥타이·안감) + 보조색(줄무늬·장식) */
export const HOUSE_UNIFORM = {
  STAR:   { primary: '#22306a', secondary: '#e0b84a', label: '별빛' },
  MOON:   { primary: '#43327a', secondary: '#cdc4ec', label: '달빛' },
  DAWN:   { primary: '#8e2232', secondary: '#e8a83e', label: '새벽' },
  FOREST: { primary: '#1f5e3e', secondary: '#c8d2cc', label: '숲빛' },
};
// 예전처럼 robeColor 에 기숙사 대표색이 들어오는 경우도 알아본다
const HOUSE_BY_COLOR = { '#ffd66b': 'STAR', '#b9a6ff': 'MOON', '#ff9fb8': 'DAWN', '#8fe3b5': 'FOREST' };

/** 색을 조금 어둡게/밝게 */
function shade(THREE, hex, amount) {
  const c = new THREE.Color(hex);
  const hsl = {};
  c.getHSL(hsl);
  c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + amount)));
  return c.getHex();
}

export function buildWizard(THREE, lookIn = {}, options = {}) {
  const look = { ...DEFAULT_LOOK, ...Object.fromEntries(Object.entries(lookIn || {}).filter(([, v]) => v)) };
  const materials = [];
  const geometries = [];
  const meshes = [];

  function mat(color, extra = {}) {
    const m = new THREE.MeshLambertMaterial({ color, flatShading: true, transparent: true, opacity: 1, ...extra });
    materials.push(m);
    return m;
  }
  function box(w, h, d, color, x, y, z, parent, extra) {
    const g = new THREE.BoxGeometry(w, h, d);
    geometries.push(g);
    const m = new THREE.Mesh(g, typeof color === 'object' ? color : mat(color, extra));
    m.position.set(x, y, z);
    m.castShadow = options.shadows !== false;
    parent.add(m);
    meshes.push(m);
    return m;
  }

  const group = new THREE.Group();     // 발 위치가 원점
  const body = new THREE.Group();      // 앉기/통통 튀기용
  group.add(body);

  // ── 기숙사 색 ──
  const houseKey = options.house || look.house || HOUSE_BY_COLOR[String(look.robeColor || '').toLowerCase()] || null;
  const U = HOUSE_UNIFORM[houseKey] || { primary: look.robeColor || '#3b3f6b', secondary: '#d8b45a' };
  const P = U.primary, S = U.secondary;
  // 로브는 거의 검정. 꾸미기에서 고른 로브 색(기숙사 대표색이 아닐 때)을 아주 살짝 섞는다
  const robeTint = HOUSE_BY_COLOR[String(look.robeColor || '').toLowerCase()] ? '#1d1a24' : look.robeColor;
  const ROBE = new THREE.Color('#1d1a24').lerp(new THREE.Color(robeTint || '#1d1a24'), 0.1).getHex();
  const ROBE_D = shade(THREE, ROBE, -0.05), ROBE_L = shade(THREE, ROBE, 0.07);
  const SHIRT = 0xf3eee4, VEST = 0x7b7884, VEST_D = 0x66636e, TROUSER = 0x2b2833, SHOE = 0x1a1418;
  const skin = look.skin, skinD = shade(THREE, skin, -0.06);

  // ── 다리 (짧고 귀엽게) ──
  const legL = new THREE.Group(), legR = new THREE.Group();
  legL.position.set(-0.13, 0.42, 0); legR.position.set(0.13, 0.42, 0);
  for (const leg of [legL, legR]) {
    box(0.17, 0.34, 0.18, TROUSER, 0, -0.17, 0, leg);
    box(0.17, 0.05, 0.19, 0xe8e2d6, 0, -0.31, 0, leg);               // 양말
    box(0.2, 0.1, 0.28, SHOE, 0, -0.37, 0.04, leg);                    // 둥근 구두
    box(0.16, 0.04, 0.06, 0x3a3038, 0, -0.33, 0.17, leg);              // 구두 코 반짝
  }
  body.add(legL, legR);

  // ── 몸통: 셔츠 + 조끼 + 넥타이 ──
  box(0.56, 0.66, 0.4, SHIRT, 0, 0.78, 0, body);                       // 셔츠
  box(0.58, 0.46, 0.42, VEST, 0, 0.7, 0, body);                        // 조끼 몸판
  box(0.6, 0.06, 0.43, VEST_D, 0, 0.48, 0, body);                      // 조끼 밑단 고무단
  // V넥: 셔츠가 보이는 계단 모양 + 기숙사 색 테두리
  const vz = 0.212;
  for (let i = 0; i < 4; i++) {
    const w = 0.26 - i * 0.065, y = 0.9 - i * 0.055;
    box(w, 0.056, 0.012, SHIRT, 0, y, vz, body);
    box(0.035, 0.056, 0.014, P, -w / 2 - 0.012, y, vz + 0.002, body);
    box(0.035, 0.056, 0.014, P, w / 2 + 0.012, y, vz + 0.002, body);
  }
  // 셔츠 깃 (양쪽 뾰족)
  box(0.12, 0.07, 0.03, SHIRT, -0.08, 1.07, 0.2, body).rotation.z = -0.35;
  box(0.12, 0.07, 0.03, SHIRT, 0.08, 1.07, 0.2, body).rotation.z = 0.35;
  // 줄무늬 넥타이
  box(0.07, 0.06, 0.03, P, 0, 1.04, 0.215, body);                      // 매듭
  for (let i = 0; i < 5; i++) box(i === 4 ? 0.08 : 0.07, 0.065, 0.02, i % 2 ? S : P, 0, 0.98 - i * 0.065, 0.225, body);
  // 치마/바지 윗단
  box(0.6, 0.12, 0.44, TROUSER, 0, 0.42, 0, body);

  // ── 로브 (앞이 열린 검은 망토, 안감은 기숙사 색) ──
  box(0.72, 0.84, 0.06, ROBE, 0, 0.74, -0.23, body);                   // 등판
  for (const sx of [-1, 1]) {
    box(0.08, 0.84, 0.48, ROBE, sx * 0.33, 0.74, 0, body);             // 옆판
    box(0.15, 0.84, 0.05, ROBE_L, sx * 0.27, 0.74, 0.225, body);       // 앞자락
    box(0.03, 0.84, 0.055, P, sx * 0.185, 0.74, 0.228, body);          // 안감이 살짝 보이는 가장자리
    box(0.17, 0.1, 0.07, ROBE_D, sx * 0.28, 0.33, 0.21, body);         // 퍼지는 밑단
  }
  box(0.78, 0.1, 0.56, ROBE_D, 0, 0.33, -0.02, body);                   // 밑단 둘레
  // 후드 접힘 (목 뒤)
  box(0.62, 0.22, 0.08, ROBE_L, 0, 1.0, -0.275, body);
  box(0.62, 0.045, 0.09, P, 0, 1.115, -0.275, body);                    // 후드 안감 테두리
  box(0.3, 0.1, 0.07, ROBE_L, 0, 0.85, -0.275, body);                   // 후드 끝 (뾰족)
  box(0.12, 0.08, 0.07, ROBE_L, 0, 0.77, -0.275, body);
  // 가슴 문장 (방패 모양)
  const cx = -0.27, cz = 0.252;
  box(0.11, 0.1, 0.012, P, cx, 0.92, cz, body);
  box(0.07, 0.04, 0.012, P, cx, 0.85, cz, body);
  box(0.03, 0.03, 0.014, P, cx, 0.82, cz, body);
  box(0.04, 0.05, 0.016, S, cx, 0.91, cz + 0.004, body, { emissive: new THREE.Color(S).multiplyScalar(0.25) });

  // ── 팔 (넓은 소매 + 작은 손) ──
  const armL = new THREE.Group(), armR = new THREE.Group();
  armL.position.set(-0.4, 1.04, 0); armR.position.set(0.4, 1.04, 0);
  for (const arm of [armL, armR]) {
    box(0.17, 0.4, 0.2, ROBE, 0, -0.18, 0, arm);
    box(0.21, 0.08, 0.24, ROBE_D, 0, -0.38, 0, arm);                   // 넓은 소매 끝
    box(0.2, 0.025, 0.23, P, 0, -0.335, 0, arm);                        // 소매 안감 띠
    box(0.12, 0.11, 0.12, skin, 0, -0.47, 0, arm);                      // 작은 손
  }
  body.add(armL, armR);

  // ── 머리 (크고 동글동글) ──
  const head = new THREE.Group();
  head.position.set(0, 1.56, 0);
  body.add(head);
  const HS = 0.84, F = HS / 2 + 0.005, B = 0.07;      // 머리 크기, 얼굴 앞면 z, 모서리 깎기
  box(HS, HS - B * 2, HS - B * 2, skin, 0, 0, 0, head);
  box(HS - B * 2, HS, HS - B * 2, skin, 0, 0, 0, head);
  box(HS - B * 2, HS - B * 2, HS, skin, 0, 0, 0, head);
  box(0.08, 0.12, 0.06, skinD, -HS / 2 - 0.02, -0.05, 0, head);        // 귀
  box(0.08, 0.12, 0.06, skinD, HS / 2 + 0.02, -0.05, 0, head);

  // 눈 (크고 반짝)
  const eyeDark = 0x221630, eyeIris = 0x4b3a72;
  const eyeY = -0.04, EX = 0.18;
  function roundEye(x) {
    box(0.14, 0.2, 0.02, eyeDark, x, eyeY, F, head);
    box(0.14, 0.07, 0.022, eyeIris, x, eyeY - 0.065, F + 0.001, head);
    box(0.055, 0.055, 0.02, 0xffffff, x + 0.03, eyeY + 0.05, F + 0.006, head);   // 큰 반짝이
    box(0.03, 0.03, 0.02, 0xffffff, x - 0.035, eyeY - 0.05, F + 0.006, head);   // 작은 반짝이
    box(0.16, 0.025, 0.02, eyeDark, x + (x < 0 ? -0.01 : 0.01), eyeY + 0.11, F, head); // 속눈썹 선
  }
  function lineEye(x, y = eyeY - 0.03) { box(0.15, 0.035, 0.02, eyeDark, x, y, F, head); }
  function smileEye(x) {                     // ^ 모양
    box(0.05, 0.04, 0.02, eyeDark, x - 0.05, eyeY - 0.025, F, head);
    box(0.06, 0.04, 0.02, eyeDark, x, eyeY + 0.015, F, head);
    box(0.05, 0.04, 0.02, eyeDark, x + 0.05, eyeY - 0.025, F, head);
  }
  switch (look.eyes) {
    case 'SMILE': smileEye(-EX); smileEye(EX); break;
    case 'SLEEPY': lineEye(-EX); lineEye(EX); box(0.15, 0.04, 0.02, skinD, -EX, eyeY + 0.03, F, head); box(0.15, 0.04, 0.02, skinD, EX, eyeY + 0.03, F, head); break;
    case 'WINK': roundEye(-EX); smileEye(EX); break;
    default: roundEye(-EX); roundEye(EX);
  }
  // 볼터치 + 작은 입
  box(0.12, 0.06, 0.02, 0xe8899a, -0.29, -0.17, F, head);
  box(0.12, 0.06, 0.02, 0xe8899a, 0.29, -0.17, F, head);
  box(0.04, 0.03, 0.02, 0x8a3a44, -0.025, -0.2, F, head);
  box(0.04, 0.03, 0.02, 0x8a3a44, 0.025, -0.2, F, head);
  box(0.03, 0.025, 0.02, 0x8a3a44, 0, -0.18, F, head);

  // 머리카락
  const hair = look.hairColor;
  const hairDark = shade(THREE, hair, -0.08), hairLight = shade(THREE, hair, 0.08);
  const hasHood = look.hat === 'HOOD';
  if (!hasHood) {
    box(HS + 0.06, 0.18, HS + 0.06, hair, 0, HS / 2 - 0.03, 0, head);             // 정수리
    box(HS + 0.06, HS * 0.72, 0.08, hairDark, 0, 0.1, -F - 0.02, head);           // 뒤
    // 앞머리: 끝이 들쭉날쭉한 뱅
    box(HS + 0.04, 0.1, 0.08, hair, 0, HS / 2 - 0.1, F - 0.02, head);
    for (const [x, h] of [[-0.32, 0.2], [-0.19, 0.14], [-0.06, 0.18], [0.07, 0.12], [0.2, 0.17], [0.33, 0.22]]) {
      box(0.13, h, 0.06, x === -0.06 ? hairLight : hair, x, HS / 2 - 0.1 - h / 2, F + 0.005, head);
    }
    box(0.12, 0.05, 0.02, hairLight, -0.15, HS / 2 + 0.03, 0.12, head);             // 머리 윤기
  }
  switch (look.hair) {
    case 'LONG':
      box(HS + 0.08, 1.0, 0.12, hairDark, 0, -0.38, -F - 0.04, head);
      box(0.1, 0.86, HS * 0.8, hair, -HS / 2 - 0.04, -0.22, -0.05, head);
      box(0.1, 0.86, HS * 0.8, hair, HS / 2 + 0.04, -0.22, -0.05, head);
      break;
    case 'BOB':
      box(0.12, 0.56, HS * 0.9, hair, -HS / 2 - 0.05, 0.0, 0, head);
      box(0.12, 0.56, HS * 0.9, hair, HS / 2 + 0.05, 0.0, 0, head);
      box(HS + 0.1, 0.56, 0.1, hairDark, 0, 0.0, -F - 0.04, head);
      break;
    case 'BUN':
      box(0.34, 0.34, 0.34, hair, 0, 0.24, -F - 0.17, head);
      box(0.1, 0.06, 0.1, P, 0, 0.42, -F - 0.17, head);                          // 기숙사 색 머리끈
      box(0.08, 0.36, 0.34, hair, -HS / 2 - 0.03, 0.06, -0.1, head);
      box(0.08, 0.36, 0.34, hair, HS / 2 + 0.03, 0.06, -0.1, head);
      break;
    case 'SPIKY':
      for (const [x, z, h] of [[-0.24, 0.12, 0.24], [0, 0.18, 0.32], [0.24, 0.06, 0.26], [-0.12, -0.18, 0.28], [0.18, -0.2, 0.22]]) {
        box(0.18, h, 0.18, hair, x, HS / 2 + h / 2, z, head);
      }
      box(0.08, 0.3, HS * 0.72, hair, -HS / 2 - 0.03, 0.12, -0.05, head);
      box(0.08, 0.3, HS * 0.72, hair, HS / 2 + 0.03, 0.12, -0.05, head);
      break;
    default:   // SHORT
      box(0.08, 0.36, HS * 0.72, hair, -HS / 2 - 0.03, 0.1, -0.05, head);
      box(0.08, 0.36, HS * 0.72, hair, HS / 2 + 0.03, 0.1, -0.05, head);
  }

  // 모자 (띠는 기숙사 색)
  const hatColor = look.hatColor;
  if (look.hat === 'POINTED' || look.hat === 'WIDE') {
    const wide = look.hat === 'WIDE';
    const brim = wide ? 1.5 : 1.14;
    box(brim, 0.08, brim, shade(THREE, hatColor, -0.06), 0, HS / 2 + 0.1, 0, head);
    box(0.84, 0.12, 0.84, P, 0, HS / 2 + 0.2, 0, head);
    box(0.85, 0.03, 0.85, S, 0, HS / 2 + 0.25, 0, head);
    const coneGeo = new THREE.ConeGeometry(wide ? 0.46 : 0.48, wide ? 0.95 : 1.1, 4);
    geometries.push(coneGeo);
    const cone = new THREE.Mesh(coneGeo, mat(hatColor));
    cone.position.set(0, HS / 2 + (wide ? 0.7 : 0.76), -0.06);
    cone.rotation.set(-0.26, Math.PI / 4, 0);
    cone.castShadow = options.shadows !== false;
    head.add(cone); meshes.push(cone);
    box(0.09, 0.09, 0.09, S, 0, HS / 2 + (wide ? 1.1 : 1.24), -0.33, head, { emissive: new THREE.Color(S).multiplyScalar(0.35) });  // 별 장식
  } else if (look.hat === 'HOOD') {
    box(HS + 0.14, 0.12, HS + 0.14, hatColor, 0, HS / 2 + 0.04, -0.02, head);
    box(0.1, HS + 0.08, HS + 0.12, hatColor, -HS / 2 - 0.06, 0, -0.02, head);
    box(0.1, HS + 0.08, HS + 0.12, hatColor, HS / 2 + 0.06, 0, -0.02, head);
    box(HS + 0.14, HS + 0.1, 0.1, hatColor, 0, 0, -F - 0.06, head);
    box(0.26, 0.36, 0.2, shade(THREE, hatColor, -0.08), 0, -0.12, -F - 0.18, head);   // 늘어진 끝
    box(HS + 0.14, 0.06, 0.04, P, 0, HS / 2 - 0.02, F + 0.03, head);                   // 기숙사 색 테두리
    // 후드 안쪽으로 보이는 앞머리
    for (const [x, h] of [[-0.2, 0.16], [0, 0.12], [0.2, 0.16]]) box(0.16, h, 0.05, hair, x, HS / 2 - 0.1 - h / 2, F + 0.005, head);
  } else if (look.hat === 'BERET') {
    const b = box(0.98, 0.18, 0.92, hatColor, 0.07, HS / 2 + 0.08, -0.02, head);
    b.rotation.z = -0.15;
    box(0.07, 0.1, 0.07, S, 0.07, HS / 2 + 0.22, -0.02, head);
  }

  // 손에 든 작은 지팡이 (모두 기본으로 들고 있음)
  let owl = null, wandTip = null;
  const wand = new THREE.Group();
  box(0.04, 0.42, 0.04, 0x5a3a22, 0, 0, 0, wand);
  box(0.055, 0.1, 0.055, 0x3a2414, 0, -0.17, 0, wand);                 // 손잡이
  wand.position.set(0, -0.5, 0.1);
  wand.rotation.x = 1.1;
  armR.add(wand);

  // 액세서리
  if (look.accessory === 'GLASSES') {
    const fr = 0x2a1f12;
    for (const x of [-EX, EX]) {
      box(0.22, 0.03, 0.02, fr, x, eyeY + 0.13, F + 0.03, head);
      box(0.22, 0.03, 0.02, fr, x, eyeY - 0.12, F + 0.03, head);
      box(0.03, 0.25, 0.02, fr, x - 0.11, eyeY, F + 0.03, head);
      box(0.03, 0.25, 0.02, fr, x + 0.11, eyeY, F + 0.03, head);
    }
    box(0.12, 0.03, 0.02, fr, 0, eyeY + 0.05, F + 0.03, head);
  } else if (look.accessory === 'SCARF') {
    // 기숙사 줄무늬 목도리
    box(0.66, 0.15, 0.5, P, 0, 1.12, 0, body);
    box(0.67, 0.04, 0.51, S, 0, 1.12, 0, body);
    for (let i = 0; i < 5; i++) box(0.14, 0.08, 0.05, i % 2 ? S : P, 0.17, 1.02 - i * 0.08, 0.25, body);
    box(0.15, 0.04, 0.055, S, 0.17, 0.62, 0.25, body);                  // 술
  } else if (look.accessory === 'WAND') {
    wandTip = box(0.07, 0.07, 0.07, 0xfff1b8, 0, 0.23, 0, wand, { emissive: 0xffcf5a, emissiveIntensity: 0.8 });
  } else if (look.accessory === 'OWL') {
    owl = new THREE.Group();
    box(0.26, 0.3, 0.24, 0x8a6a4a, 0, 0, 0, owl);
    box(0.2, 0.12, 0.02, 0xe8d9b5, 0, 0.04, 0.13, owl);
    box(0.05, 0.05, 0.02, 0x1c1426, -0.05, 0.06, 0.145, owl);
    box(0.05, 0.05, 0.02, 0x1c1426, 0.05, 0.06, 0.145, owl);
    box(0.05, 0.05, 0.03, 0xd8a04a, 0, 0.0, 0.14, owl);
    box(0.06, 0.08, 0.06, 0x6a4a32, -0.09, 0.18, 0, owl);
    box(0.06, 0.08, 0.06, 0x6a4a32, 0.09, 0.18, 0, owl);
    owl.position.set(0.42, 1.3, -0.02);
    body.add(owl);
  }

  // 집중 중 머리 위 빛 구슬
  const orbGeo = new THREE.OctahedronGeometry(0.16, 0);
  geometries.push(orbGeo);
  const orbMat = new THREE.MeshBasicMaterial({ color: 0xffcf5a, transparent: true });
  materials.push(orbMat);
  const orb = new THREE.Mesh(orbGeo, orbMat);
  orb.position.set(0, 3.15, 0);
  orb.visible = false;
  group.add(orb);

  // ── 상태 ──
  let away = false, focusing = false;
  let pose = 'stand';

  function setFacing(rad) { group.rotation.y = rad; }
  function setAway(v) {
    away = !!v;
    for (const m of materials) { m.opacity = away ? 0.4 : 1; m.depthWrite = !away; }
    if (away) orb.visible = false;
  }
  function setFocusing(v) {
    focusing = !!v;
    orb.visible = focusing && !away;
  }

  /** 포즈와 시간(t, 초)에 맞춰 팔다리를 움직인다. 매 프레임 호출 */
  function setPose(p, t = 0) {
    pose = p;
    if (p === 'walk') {
      const s = Math.sin(t * 10);
      legL.rotation.x = s * 0.6; legR.rotation.x = -s * 0.6;
      armL.rotation.x = -s * 0.5; armR.rotation.x = s * 0.5;
      body.position.y = Math.abs(Math.cos(t * 10)) * 0.08;
      body.rotation.x = 0;
      head.rotation.x = 0;
    } else if (p === 'sit') {
      legL.rotation.x = legR.rotation.x = -1.45;
      armL.rotation.x = armR.rotation.x = -0.9;
      body.position.y = -0.36;
      body.rotation.x = 0;
      head.rotation.x = focusing ? 0.18 + Math.sin(t * 1.6) * 0.04 : 0;   // 집중: 책을 내려다봄
    } else {
      legL.rotation.x = legR.rotation.x = 0;
      armL.rotation.x = armR.rotation.x = Math.sin(t * 1.5) * 0.05;
      body.position.y = away ? 0 : Math.abs(Math.sin(t * 2)) * 0.03;
      body.rotation.x = 0;
      head.rotation.x = away ? 0.35 : 0;     // 자리비움: 꾸벅
    }
    if (orb.visible) { orb.rotation.y = t * 2; orb.position.y = (pose === 'sit' ? 2.8 : 3.15) + Math.sin(t * 3) * 0.08; }
    if (owl) owl.rotation.y = Math.sin(t * 0.7) * 0.6;
    if (wandTip) wandTip.material.emissiveIntensity = 0.6 + Math.abs(Math.sin(t * 4)) * 0.6;
  }

  function dispose() {
    geometries.forEach(g => g.dispose());
    materials.forEach(m => m.dispose());
  }

  return { group, body, head, meshes, setFacing, setPose, setAway, setFocusing, dispose, get pose() { return pose; } };
}
