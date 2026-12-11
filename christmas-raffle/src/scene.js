// 성탄 3D 장면: 눈 내리는 밤, 크리스마스 트리, 추첨용 선물상자, 색종이 효과
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

const rand = (a, b) => a + Math.random() * (b - a);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const easeOutCubic = (x) => 1 - Math.pow(1 - x, 3);
const easeOutBack = (x) => {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

function radialTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)', size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grd.addColorStop(0, inner);
  grd.addColorStop(0.35, inner.replace(/[\d.]+\)$/, '0.55)'));
  grd.addColorStop(1, outer);
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function skyTexture() {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 512;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 512);
  grd.addColorStop(0, '#02030f');
  grd.addColorStop(0.45, '#0a1638');
  grd.addColorStop(0.8, '#1c3570');
  grd.addColorStop(1, '#2a4a8a');
  g.fillStyle = grd;
  g.fillRect(0, 0, 4, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeGift(w, h, d, color, ribbonColor) {
  const group = new THREE.Group();
  const boxMat = new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05 });
  const ribMat = new THREE.MeshStandardMaterial({ color: ribbonColor, roughness: 0.3, metalness: 0.6 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), boxMat);
  body.position.y = h / 2;
  body.castShadow = body.receiveShadow = true;
  group.add(body);

  const rw = Math.min(w, d) * 0.16;
  const r1 = new THREE.Mesh(new THREE.BoxGeometry(rw, h + 0.01, d + 0.02), ribMat);
  r1.position.y = h / 2;
  const r2 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, h + 0.01, rw), ribMat);
  r2.position.y = h / 2;
  group.add(r1, r2);

  // 뚜껑 (회전/날아가기 위해 별도 그룹)
  const lid = new THREE.Group();
  lid.position.y = h;
  const lh = h * 0.22;
  const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(w * 1.07, lh, d * 1.07), boxMat);
  lidMesh.position.y = lh / 2;
  lidMesh.castShadow = true;
  const lr1 = new THREE.Mesh(new THREE.BoxGeometry(rw, lh + 0.01, d * 1.07 + 0.02), ribMat);
  lr1.position.y = lh / 2;
  const lr2 = new THREE.Mesh(new THREE.BoxGeometry(w * 1.07 + 0.02, lh + 0.01, rw), ribMat);
  lr2.position.y = lh / 2;
  lid.add(lidMesh, lr1, lr2);

  // 리본 매듭
  const s = Math.min(w, d);
  const loopGeo = new THREE.TorusGeometry(s * 0.17, s * 0.045, 10, 24);
  const l1 = new THREE.Mesh(loopGeo, ribMat);
  l1.position.set(-s * 0.15, lh + s * 0.13, 0);
  l1.rotation.set(0, Math.PI / 2, Math.PI / 4);
  l1.rotation.order = 'YXZ';
  const l2 = l1.clone();
  l2.position.x = s * 0.15;
  l2.rotation.z = -Math.PI / 4;
  const knot = new THREE.Mesh(new THREE.SphereGeometry(s * 0.07, 12, 12), ribMat);
  knot.position.y = lh + s * 0.06;
  [l1, l2, knot].forEach((m) => (m.castShadow = true));
  lid.add(l1, l2, knot);
  group.add(lid);

  return { group, lid, boxMat, height: h };
}

function starShape(outer, inner) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

export function createScene(canvas, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = skyTexture();
  scene.fog = new THREE.Fog(0x1a2f63, 18, 70);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 300);
  const camHome = { pos: new THREE.Vector3(0, 4.2, 15.5), look: new THREE.Vector3(0, 3.3, 0) };
  const camDraw = { pos: new THREE.Vector3(0, 3.4, 9.2), look: new THREE.Vector3(0, 2.4, 2.2) };
  const camShow = { pos: new THREE.Vector3(0, 3.3, 10.8), look: new THREE.Vector3(0, 3.7, 2.4) };
  const camPos = camHome.pos.clone();
  const camLook = camHome.look.clone();
  camera.position.copy(camPos);

  // ---------- 조명 ----------
  const hemi = new THREE.HemisphereLight(0x9bb7ff, 0xe8eefc, 0.75);
  scene.add(hemi);
  const moonLight = new THREE.DirectionalLight(0xc9d8ff, 1.3);
  moonLight.position.set(-8, 16, 10);
  moonLight.castShadow = true;
  moonLight.shadow.mapSize.set(2048, 2048);
  Object.assign(moonLight.shadow.camera, { left: -12, right: 12, top: 12, bottom: -6, near: 1, far: 50 });
  moonLight.shadow.bias = -0.0005;
  scene.add(moonLight);

  const warm = new THREE.PointLight(0xffb35c, 40, 18, 2);
  warm.position.set(0, 3.5, 1.5);
  scene.add(warm);

  const giftLight = new THREE.PointLight(0xffe2a0, 0, 10, 2);
  giftLight.position.set(0, 3.2, 3.6);
  scene.add(giftLight);

  // ---------- 땅 (눈밭) ----------
  const groundGeo = new THREE.PlaneGeometry(140, 140, 120, 120);
  const gp = groundGeo.attributes.position;
  for (let i = 0; i < gp.count; i++) {
    const x = gp.getX(i), y = gp.getY(i);
    const dist = Math.hypot(x, y);
    const bump = Math.sin(x * 0.35) * Math.cos(y * 0.3) * 0.25 + Math.sin(x * 0.9 + y * 0.7) * 0.08;
    gp.setZ(i, dist < 7 ? bump * (dist / 7) * 0.3 : bump + (dist > 25 ? (dist - 25) * 0.08 : 0));
  }
  groundGeo.computeVertexNormals();
  const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({ color: 0xe9f0ff, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // 눈더미
  const moundMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 1 });
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(rand(0.6, 1.4), 18, 12), moundMat);
    const a = rand(0, Math.PI * 2), r = rand(6, 14);
    m.position.set(Math.cos(a) * r, -0.3, Math.sin(a) * r - 3);
    m.scale.y = 0.4;
    m.receiveShadow = true;
    scene.add(m);
  }

  // ---------- 크리스마스 트리 ----------
  const tree = new THREE.Group();
  tree.position.set(0, 0, -2.2);
  scene.add(tree);
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.42, 1.3, 12),
    new THREE.MeshStandardMaterial({ color: 0x5a3820, roughness: 0.9 })
  );
  trunk.position.y = 0.65;
  trunk.castShadow = true;
  tree.add(trunk);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x1d6b3c, roughness: 0.75, flatShading: true });
  const snowTipMat = new THREE.MeshStandardMaterial({ color: 0xf5f9ff, roughness: 0.9, flatShading: true });
  const TREE_BASE = 1.1, TREE_TOP = 7.4;
  const layers = 5;
  for (let i = 0; i < layers; i++) {
    const r = 2.9 - i * 0.52;
    const h = 2.1 - i * 0.12;
    const y = TREE_BASE + i * 1.15 + h / 2;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 9, 1), leafMat);
    cone.position.y = y;
    cone.rotation.y = i * 0.35;
    cone.castShadow = true;
    cone.receiveShadow = true;
    tree.add(cone);
    // 가지 끝 눈
    const snow = new THREE.Mesh(new THREE.ConeGeometry(r * 0.45, h * 0.3, 9, 1, true), snowTipMat);
    snow.position.y = y + h * 0.36;
    snow.rotation.y = i * 0.35;
    tree.add(snow);
  }
  const treeRadiusAt = (y) => 2.85 * clamp01((TREE_TOP - y) / (TREE_TOP - TREE_BASE));

  // 오너먼트
  const ornColors = [0xd42a3a, 0xf2c14e, 0xdfe6f2, 0x2f6fde, 0xb04ad8];
  const ornGeo = new THREE.SphereGeometry(0.16, 16, 12);
  const ornMats = ornColors.map((c) => new THREE.MeshStandardMaterial({ color: c, metalness: 0.7, roughness: 0.2, emissive: c, emissiveIntensity: 0.12 }));
  const N_ORN = 46;
  for (let i = 0; i < N_ORN; i++) {
    const t = i / N_ORN;
    const y = TREE_BASE + 0.4 + t * (TREE_TOP - TREE_BASE - 1.4);
    const a = t * Math.PI * 2 * 7 + rand(-0.3, 0.3);
    const r = treeRadiusAt(y) * 0.78 + 0.15;
    const o = new THREE.Mesh(ornGeo, ornMats[i % ornMats.length]);
    o.position.set(Math.cos(a) * r, y - 0.25, Math.sin(a) * r);
    o.castShadow = true;
    tree.add(o);
  }

  // 전구 (깜빡임)
  const N_BULB = 110;
  const bulbGeo = new THREE.SphereGeometry(0.065, 8, 6);
  const bulbs = new THREE.InstancedMesh(bulbGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), N_BULB);
  const bulbPalette = [new THREE.Color(4, 2.6, 0.8), new THREE.Color(4, 0.6, 0.6), new THREE.Color(0.8, 2.4, 4), new THREE.Color(0.8, 4, 1.2), new THREE.Color(3.5, 3.5, 3.2)];
  const bulbBase = [], bulbPhase = [];
  const dummy = new THREE.Object3D();
  for (let i = 0; i < N_BULB; i++) {
    const t = i / N_BULB;
    const y = TREE_BASE + 0.2 + t * (TREE_TOP - TREE_BASE - 0.9);
    const a = t * Math.PI * 2 * 9 + 1.3;
    const r = treeRadiusAt(y) * 0.86 + 0.1;
    dummy.position.set(Math.cos(a) * r, y - 0.3, Math.sin(a) * r);
    dummy.updateMatrix();
    bulbs.setMatrixAt(i, dummy.matrix);
    bulbBase.push(bulbPalette[i % bulbPalette.length]);
    bulbPhase.push(rand(0, Math.PI * 2));
    bulbs.setColorAt(i, bulbBase[i]);
  }
  tree.add(bulbs);

  // 별
  const star = new THREE.Mesh(
    new THREE.ExtrudeGeometry(starShape(0.62, 0.27), { depth: 0.14, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 2 }),
    new THREE.MeshStandardMaterial({ color: 0xffd24a, emissive: 0xffb300, emissiveIntensity: 2.2, metalness: 0.6, roughness: 0.3 })
  );
  star.geometry.center();
  star.position.y = TREE_TOP + 0.35;
  tree.add(star);
  const starGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture('rgba(255,220,120,1)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.85 }));
  starGlow.scale.set(3.2, 3.2, 1);
  starGlow.position.y = TREE_TOP + 0.35;
  tree.add(starGlow);

  // 트리 주변 작은 선물들
  const giftColors = [[0x2a7de1, 0xffffff], [0xf2c14e, 0xd42a3a], [0x27a35a, 0xf2c14e], [0x9b3dd6, 0xf8e1ff], [0xd42a3a, 0x27a35a], [0xf3f3f3, 0xd42a3a], [0x1f4fa8, 0xf2c14e]];
  const smallGifts = [];
  for (let i = 0; i < 7; i++) {
    const [c, rc] = giftColors[i];
    const w = rand(0.6, 1.1), h = rand(0.45, 0.85);
    const g = makeGift(w, h, rand(0.6, 1.1), c, rc);
    const a = -Math.PI * 0.95 + (i / 6) * Math.PI * 0.9 + rand(-0.1, 0.1);
    const r = rand(2.6, 3.4);
    g.group.position.set(Math.cos(a) * r * 1.15, 0, -2.2 - Math.sin(a) * r * 0.7);
    g.group.rotation.y = rand(-0.6, 0.6);
    scene.add(g.group);
    smallGifts.push(g.group);
  }

  // 뒤쪽 숲
  const forestMat = new THREE.MeshStandardMaterial({ color: 0x174a32, roughness: 0.9, flatShading: true });
  for (let i = 0; i < 46; i++) {
    const a = rand(Math.PI * 0.05, Math.PI * 0.95);
    const r = rand(13, 34);
    const s = rand(0.7, 1.8);
    const g = new THREE.Group();
    for (let k = 0; k < 3; k++) {
      const c = new THREE.Mesh(new THREE.ConeGeometry((1.6 - k * 0.4) * s, 1.8 * s, 7), forestMat);
      c.position.y = (0.9 + k * 0.9) * s;
      c.castShadow = r < 18;
      g.add(c);
      const sn = new THREE.Mesh(new THREE.ConeGeometry((0.75 - k * 0.18) * s, 0.55 * s, 7), snowTipMat);
      sn.position.y = (0.9 + k * 0.9) * s + 0.62 * s;
      g.add(sn);
    }
    g.position.set(Math.cos(a) * r * 1.3, 0, -Math.sin(a) * r - 2);
    scene.add(g);
  }

  // 달과 별빛
  const moon = new THREE.Mesh(new THREE.SphereGeometry(2.2, 32, 32), new THREE.MeshBasicMaterial({ color: 0xfff4d6, fog: false }));
  moon.position.set(-24, 26, -70);
  scene.add(moon);
  const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture('rgba(220,230,255,0.9)'), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
  moonGlow.scale.set(18, 18, 1);
  moonGlow.position.copy(moon.position);
  scene.add(moonGlow);

  const starCount = 900;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const a = rand(0, Math.PI * 2), e = rand(0.12, 1.4), r = 120;
    starPos.set([Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r], i * 3);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const sky = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.55, map: radialTexture(), transparent: true, depthWrite: false, fog: false }));
  scene.add(sky);

  // ---------- 눈 ----------
  const SNOW = 2600;
  const snowPos = new Float32Array(SNOW * 3);
  const snowSpeed = new Float32Array(SNOW);
  for (let i = 0; i < SNOW; i++) {
    snowPos.set([rand(-30, 30), rand(0, 26), rand(-25, 14)], i * 3);
    snowSpeed[i] = rand(0.6, 1.6);
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowPts = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.17, map: radialTexture(), transparent: true, depthWrite: false, opacity: 0.95 }));
  scene.add(snowPts);

  // ---------- 추첨용 큰 선물상자 ----------
  const main = makeGift(2.1, 1.7, 2.1, 0xc8102e, 0xf5c542);
  main.group.position.set(0, 0, 2.4);
  scene.add(main.group);
  main.boxMat.emissive = new THREE.Color(0xff5a2a);
  main.boxMat.emissiveIntensity = 0;
  const lidHome = main.lid.position.clone();

  // 상자에서 나오는 빛기둥
  const beamMat = new THREE.MeshBasicMaterial({ color: 0xffe7a8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 0.8, 7, 32, 1, true), beamMat);
  beam.position.set(0, 1.7 + 3.5, 2.4);
  scene.add(beam);

  // 당첨 번호 카드
  const cardCanvas = document.createElement('canvas');
  cardCanvas.width = 640; cardCanvas.height = 800;
  const cardTex = new THREE.CanvasTexture(cardCanvas);
  cardTex.colorSpace = THREE.SRGBColorSpace;
  cardTex.anisotropy = 8;
  const card = new THREE.Mesh(
    new THREE.PlaneGeometry(2.0, 2.5),
    new THREE.MeshBasicMaterial({ map: cardTex, transparent: true, color: 0xdcdcdc, side: THREE.DoubleSide })
  );
  card.visible = false;
  scene.add(card);

  function drawCard(big, small, top, tier = 1) {
    const g = cardCanvas.getContext('2d');
    const W = cardCanvas.width, H = cardCanvas.height;
    g.clearRect(0, 0, W, H);
    const r = 60;
    const rr = (x, y, w, h, rad) => {
      g.beginPath();
      g.moveTo(x + rad, y); g.arcTo(x + w, y, x + w, y + h, rad); g.arcTo(x + w, y + h, x, y + h, rad);
      g.arcTo(x, y + h, x, y, rad); g.arcTo(x, y, x + w, y, rad); g.closePath();
    };
    const gold = g.createLinearGradient(0, 0, W, H);
    if (tier === 3) {
      gold.addColorStop(0, '#fff7c8'); gold.addColorStop(0.25, '#ffb300'); gold.addColorStop(0.5, '#fff1b0'); gold.addColorStop(0.75, '#d98c00'); gold.addColorStop(1, '#fff7c8');
    } else {
      gold.addColorStop(0, '#fff1b0'); gold.addColorStop(0.5, '#e0a82e'); gold.addColorStop(1, '#fff1b0');
    }
    rr(8, 8, W - 16, H - 16, r); g.fillStyle = gold; g.fill();
    rr(34, 34, W - 68, H - 68, r - 20);
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#fffaf0'); bg.addColorStop(1, '#ffe9c4');
    g.fillStyle = bg; g.fill();
    // 위쪽 리본 띠
    if (tier === 3) {
      const band = g.createLinearGradient(0, 34, 0, 184);
      band.addColorStop(0, '#7a0019'); band.addColorStop(1, '#c8102e');
      g.fillStyle = band;
    } else g.fillStyle = tier === 2 ? '#1f4fa8' : '#c8102e';
    rr(34, 34, W - 68, 150, r - 20); g.fill();
    g.fillRect(34, 120, W - 68, 64);
    if (tier >= 2) {
      // 별 장식
      g.fillStyle = '#ffd24a';
      g.font = '900 40px sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('★'.repeat(tier), W / 2, 222);
    }
    g.fillStyle = '#fff';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const font = '"Malgun Gothic","Apple SD Gothic Neo","Noto Sans KR",sans-serif';
    let fs = 68;
    g.font = `800 ${fs}px ${font}`;
    while (g.measureText(top).width > W - 120 && fs > 24) { fs -= 2; g.font = `800 ${fs}px ${font}`; }
    g.fillText(top, W / 2, 110);
    // 큰 번호
    g.fillStyle = '#b30d27';
    let bs = 330;
    g.font = `900 ${bs}px ${font}`;
    while (g.measureText(big).width > W - 110 && bs > 80) { bs -= 10; g.font = `900 ${bs}px ${font}`; }
    g.shadowColor = 'rgba(120,0,0,0.25)'; g.shadowBlur = 12; g.shadowOffsetY = 6;
    g.fillText(big, W / 2, 440);
    g.shadowColor = 'transparent';
    g.fillStyle = '#1d5e36';
    g.font = `800 64px ${font}`;
    g.fillText(small, W / 2, 660);
    cardTex.needsUpdate = true;
  }

  // ---------- 색종이 ----------
  const CONF = 700;
  const confGeo = new THREE.PlaneGeometry(0.09, 0.15);
  const confetti = new THREE.InstancedMesh(confGeo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), CONF);
  confetti.frustumCulled = false;
  const confPalette = [0xff3b4e, 0xffd24a, 0x3fd27a, 0x4aa3ff, 0xffffff, 0xff8ad8, 0xffa53a].map((c) => new THREE.Color(c));
  const cp = new Float32Array(CONF * 3), cv = new Float32Array(CONF * 3), cr = new Float32Array(CONF * 3), cw = new Float32Array(CONF * 3), cl = new Float32Array(CONF);
  dummy.scale.set(0, 0, 0);
  dummy.updateMatrix();
  for (let i = 0; i < CONF; i++) {
    confetti.setMatrixAt(i, dummy.matrix);
    confetti.setColorAt(i, confPalette[i % confPalette.length]);
  }
  scene.add(confetti);
  let confNext = 0;
  let burst = function (n, origin, power = 1) {
    for (let k = 0; k < n; k++) {
      const i = confNext; confNext = (confNext + 1) % CONF;
      cp.set([origin.x + rand(-0.6, 0.6), origin.y + rand(0, 0.3), origin.z + rand(-0.6, 0.6)], i * 3);
      const a = rand(0, Math.PI * 2), sp = rand(2, 7) * power;
      cv.set([Math.cos(a) * sp * 0.55, rand(5, 11) * power, Math.sin(a) * sp * 0.55], i * 3);
      cr.set([rand(0, 6), rand(0, 6), rand(0, 6)], i * 3);
      cw.set([rand(-9, 9), rand(-9, 9), rand(-9, 9)], i * 3);
      cl[i] = rand(3.5, 6);
    }
  };
  let rain = function (n) {
    for (let k = 0; k < n; k++) {
      const i = confNext; confNext = (confNext + 1) % CONF;
      cp.set([rand(-7, 7), rand(8, 11), rand(-2, 6)], i * 3);
      cv.set([rand(-0.5, 0.5), rand(-1.5, -0.5), rand(-0.5, 0.5)], i * 3);
      cr.set([rand(0, 6), rand(0, 6), rand(0, 6)], i * 3);
      cw.set([rand(-6, 6), rand(-6, 6), rand(-6, 6)], i * 3);
      cl[i] = rand(5, 8);
    }
  };

  // 색종이 색을 등급에 맞게
  const goldPalette = [0xffd24a, 0xfff1b0, 0xffb300, 0xffffff, 0xffe9a3].map((c) => new THREE.Color(c));
  let confColors = confPalette;
  function recolor(from, n) {
    for (let k = 0; k < n; k++) confetti.setColorAt((from + k) % CONF, confColors[Math.floor(Math.random() * confColors.length)]);
    confetti.instanceColor.needsUpdate = true;
  }
  const _burst = burst, _rain = rain;
  burst = (n, o, pw) => { recolor(confNext, n); _burst(n, o, pw); };
  rain = (n) => { recolor(confNext, n); _rain(n); };

  // ---------- 불꽃놀이 ----------
  const FW = 6000;
  const fwPos = new Float32Array(FW * 3), fwCol = new Float32Array(FW * 3), fwBase = new Float32Array(FW * 3), fwVel = new Float32Array(FW * 3);
  const fwLife = new Float32Array(FW), fwMax = new Float32Array(FW), fwKind = new Uint8Array(FW);
  for (let i = 0; i < FW; i++) fwPos[i * 3 + 1] = -999;
  const fwGeo = new THREE.BufferGeometry();
  fwGeo.setAttribute('position', new THREE.BufferAttribute(fwPos, 3));
  fwGeo.setAttribute('color', new THREE.BufferAttribute(fwCol, 3));
  const fwPts = new THREE.Points(fwGeo, new THREE.PointsMaterial({ size: 0.3, map: radialTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  fwPts.frustumCulled = false;
  scene.add(fwPts);
  let fwNext = 0;
  function spark(x, y, z, vx, vy, vz, col, life, kind = 1) {
    const i = fwNext; fwNext = (fwNext + 1) % FW;
    fwPos.set([x, y, z], i * 3);
    fwVel.set([vx, vy, vz], i * 3);
    fwBase.set([col.r, col.g, col.b], i * 3);
    fwLife[i] = fwMax[i] = life;
    fwKind[i] = kind;
    return i;
  }
  const fwColor = (h) => new THREE.Color().setHSL(h, 1, 0.6).multiplyScalar(2.6);
  function rocket(x, z, hue) {
    spark(x, 0.3, z, rand(-0.8, 0.8), rand(10.5, 12.5), rand(-0.4, 0.4), fwColor(hue), rand(1.05, 1.3), 2);
  }
  function explode(i) {
    const j = i * 3;
    const x = fwPos[j], y = fwPos[j + 1], z = fwPos[j + 2];
    const c1 = new THREE.Color(fwBase[j], fwBase[j + 1], fwBase[j + 2]);
    const c2 = Math.random() < 0.5 ? new THREE.Color(3, 2.6, 1.6) : fwColor(Math.random());
    const n = 170;
    const sp = rand(5, 7.5);
    for (let k = 0; k < n; k++) {
      const u = rand(-1, 1), a = rand(0, Math.PI * 2), r = Math.sqrt(1 - u * u);
      const v = sp * rand(0.85, 1);
      spark(x, y, z, r * Math.cos(a) * v, u * v, r * Math.sin(a) * v, k % 3 === 0 ? c2 : c1, rand(1.3, 2.3), 1);
    }
    if (opts.onBoom) opts.onBoom();
  }
  let fwQueue = [];
  function show(count, seconds, delay = 0) {
    for (let k = 0; k < count; k++) {
      fwQueue.push({ at: now + delay + (k / count) * seconds + rand(0, 0.25), x: rand(-13, 13), z: rand(-12, -4), hue: Math.random() });
    }
  }
  function swirl(n) {
    // 상자 주변을 감아 오르는 금빛 입자
    for (let k = 0; k < n; k++) {
      const a = rand(0, Math.PI * 2), r = rand(1.6, 2.2);
      spark(Math.cos(a) * r, rand(0, 0.5), 2.4 + Math.sin(a) * r, -Math.sin(a) * 2.2, rand(2, 4), Math.cos(a) * 2.2, new THREE.Color(3, 2.2, 0.8), rand(0.9, 1.6), 3);
    }
  }
  function updateFireworks(dt, t) {
    while (fwQueue.length && fwQueue[0].at <= now) {
      const f = fwQueue.shift();
      rocket(f.x, f.z, f.hue);
    }
    fwQueue.sort((a, b) => a.at - b.at);
    const drag = Math.exp(-1.3 * dt);
    for (let i = 0; i < FW; i++) {
      if (fwLife[i] <= 0) continue;
      const j = i * 3;
      fwLife[i] -= dt;
      const kind = fwKind[i];
      if (kind === 2) {
        fwVel[j + 1] -= 6 * dt;
        if (Math.random() < 0.8) spark(fwPos[j], fwPos[j + 1], fwPos[j + 2], rand(-0.3, 0.3), rand(-1, 0), rand(-0.3, 0.3), new THREE.Color(fwBase[j] * 0.5, fwBase[j + 1] * 0.45, fwBase[j + 2] * 0.35), 0.4, 1);
      } else if (kind === 3) {
        // 소용돌이
        const x = fwPos[j], z = fwPos[j + 2] - 2.4;
        fwVel[j] = -z * 1.6; fwVel[j + 2] = x * 1.6;
      } else {
        fwVel[j + 1] -= 2.4 * dt;
        fwVel[j] *= drag; fwVel[j + 1] *= drag; fwVel[j + 2] *= drag;
      }
      fwPos[j] += fwVel[j] * dt; fwPos[j + 1] += fwVel[j + 1] * dt; fwPos[j + 2] += fwVel[j + 2] * dt;
      const f = Math.max(0, fwLife[i] / fwMax[i]);
      const tw = kind === 1 && f < 0.4 ? (Math.random() < 0.5 ? 1.4 : 0.3) : 1;
      const b = (kind === 2 ? 1 : f * f) * tw;
      fwCol[j] = fwBase[j] * b; fwCol[j + 1] = fwBase[j + 1] * b; fwCol[j + 2] = fwBase[j + 2] * b;
      if (fwLife[i] <= 0) {
        if (kind === 2) explode(i);
        fwPos[j + 1] = -999;
        fwCol[j] = fwCol[j + 1] = fwCol[j + 2] = 0;
      }
    }
    fwGeo.attributes.position.needsUpdate = true;
    fwGeo.attributes.color.needsUpdate = true;
  }

  // ---------- 무대 조명 (특별·대상) ----------
  const spotColors = [0xffd27a, 0xffffff, 0xff7a8a, 0x8ab8ff];
  const spots = spotColors.map((col, i) => {
    const light = new THREE.SpotLight(col, 0, 40, 0.22, 0.6, 1);
    light.position.set(i % 2 ? 10 : -10, 15, i < 2 ? 7 : -1);
    light.target.position.set(0, 0, 2.4);
    scene.add(light, light.target);
    const geo = new THREE.ConeGeometry(1.5, 18, 32, 1, true);
    geo.translate(0, -9, 0);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide, fog: false });
    const cone = new THREE.Mesh(geo, mat);
    cone.position.copy(light.position);
    scene.add(cone);
    return { light, cone, mat, level: 0 };
  });

  // 바닥 충격파
  const rings = [0, 1, 2].map(() => {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 64), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(0, 0.06, 2.4);
    scene.add(m);
    return { m, start: -99 };
  });
  function shockwave(delay = 0) {
    const r = rings.find((x) => now - x.start > 1.8) || rings[0];
    r.start = now + delay;
  }

  // ---------- 후처리 (빛 번짐) ----------
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.75, 0.45, 0.82);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  let useBloom = true;

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    camera.aspect = w / h;
    // 세로로 좁은 화면에서도 트리와 상자가 보이도록
    camera.fov = w / h < 1.2 ? 60 : 45;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------- 상태 머신 ----------
  let mode = 'idle'; // idle | charge | open | shown | closing
  let modeStart = 0, chargeDur = 5;
  let rainUntil = 0;
  let tier = 1;
  let dim = 1;
  let now = 0;
  const clock = new THREE.Clock();
  const tmpV = new THREE.Vector3();

  function setMode(m) { mode = m; modeStart = now; }

  function update(dt) {
    now += dt;
    const t = now;
    const mt = t - modeStart;

    // 카메라
    const drawing = mode !== 'idle';
    const target = mode === 'open' || mode === 'shown' ? camShow : drawing ? camDraw : camHome;
    const idleSway = drawing ? 0 : Math.sin(t * 0.12) * 1.6;
    tmpV.copy(target.pos);
    tmpV.x += idleSway;
    tmpV.y += drawing ? 0 : Math.sin(t * 0.2) * 0.15;
    const k = 1 - Math.exp(-dt * (drawing ? 1.6 : 0.9));
    camPos.lerp(tmpV, k);
    camLook.lerp(target.look, k);
    if (mode === 'charge') {
      const p = clamp01(mt / chargeDur);
      const s = p * p * 0.05 * (1 + (tier - 1) * 0.5);
      camera.position.set(camPos.x + rand(-s, s), camPos.y + rand(-s, s), camPos.z);
      if (tier === 3) {
        // 상자 주위를 한 바퀴 돌듯이
        const ang = Math.sin(p * Math.PI) * 0.9;
        const dx = camera.position.x, dz = camera.position.z - 2.4;
        camera.position.x = dx * Math.cos(ang) + dz * Math.sin(ang);
        camera.position.z = 2.4 - dx * Math.sin(ang) + dz * Math.cos(ang);
      }
    } else camera.position.copy(camPos);
    camera.lookAt(camLook);

    // 눈
    const arr = snowGeo.attributes.position.array;
    for (let i = 0; i < SNOW; i++) {
      const j = i * 3;
      arr[j + 1] -= snowSpeed[i] * dt;
      arr[j] += Math.sin(t * 0.8 + i) * 0.12 * dt;
      if (arr[j + 1] < 0) { arr[j + 1] = 26; arr[j] = rand(-30, 30); arr[j + 2] = rand(-25, 14); }
    }
    snowGeo.attributes.position.needsUpdate = true;

    // 트리 전구 / 별
    const blinkSpeed = mode === 'charge' ? 4 + 14 * clamp01(mt / chargeDur) : 2.2;
    const c = new THREE.Color();
    for (let i = 0; i < N_BULB; i++) {
      const b = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * blinkSpeed + bulbPhase[i]));
      if (tier === 3 && mode !== 'idle') c.setRGB(4, 2.8, 0.9).multiplyScalar(b);
      else if (tier === 2 && mode === 'charge') c.copy(bulbBase[i]).multiplyScalar(b * 1.3);
      else c.copy(bulbBase[i]).multiplyScalar(b);
      bulbs.setColorAt(i, c);
    }
    bulbs.instanceColor.needsUpdate = true;
    star.rotation.y = t * 0.8;
    starGlow.material.opacity = 0.7 + Math.sin(t * 2.5) * 0.2;
    warm.intensity = 34 + Math.sin(t * 3.1) * 4 + Math.sin(t * 7.3) * 2;

    // 작은 선물 흔들림
    smallGifts.forEach((g, i) => { g.position.y = mode === 'charge' ? Math.abs(Math.sin(t * 18 + i)) * 0.04 * clamp01(mt / chargeDur) : 0; });

    // 무대 조명: 특별·대상 추첨 때 주변을 어둡게 하고 스포트라이트
    const pCharge = mode === 'charge' ? clamp01(mt / chargeDur) : 0;
    const dimTarget = mode === 'charge' ? (tier === 3 ? 0.25 : tier === 2 ? 0.55 : 1) : (mode === 'open' || mode === 'shown') && tier === 3 ? 0.6 : 1;
    dim += (dimTarget - dim) * (1 - Math.exp(-dt * 2));
    hemi.intensity = 0.75 * dim;
    moonLight.intensity = 1.3 * dim;
    warm.intensity *= 0.5 + 0.5 * dim;
    const nSpots = tier === 3 ? 4 : tier === 2 ? 2 : 0;
    spots.forEach((sp, i) => {
      const want = mode !== 'idle' && mode !== 'closing' && i < nSpots ? 1 : 0;
      sp.level += (want - sp.level) * (1 - Math.exp(-dt * 3));
      // 헤매다가 상자에 모이는 빛
      const conv = mode === 'charge' ? pCharge * pCharge : 1;
      const sx = Math.sin(t * (1.1 + i * 0.3) + i * 2) * 5 * (1 - conv);
      const sz = 2.4 + Math.cos(t * (0.9 + i * 0.25) + i) * 4 * (1 - conv);
      sp.light.target.position.set(sx, 0, sz);
      sp.light.intensity = sp.level * 35;
      sp.cone.lookAt(sx, 0, sz);
      sp.mat.opacity = sp.level * 0.035;
      sp.cone.visible = sp.level > 0.01;
    });
    if (tier === 3 && mode === 'charge' && Math.random() < 0.3 + pCharge) swirl(2);
    if (tier >= 2 && mode === 'charge' && pCharge > 0.6 && Math.random() < 0.4) swirl(1);
    rings.forEach((r) => {
      const a = now - r.start;
      if (a >= 0 && a < 1.6) { r.m.scale.setScalar(1 + a * (tier === 3 ? 12 : 8)); r.m.material.opacity = (1 - a / 1.6) * 0.9; }
      else r.m.material.opacity = 0;
    });
    updateFireworks(dt, t);

    // 큰 상자
    const G = main.group, L = main.lid;
    if (mode === 'idle') {
      G.rotation.set(0, Math.sin(t * 0.6) * 0.12, 0);
      G.position.y = 0;
      G.scale.setScalar(1 + Math.sin(t * 2) * 0.012);
      L.position.copy(lidHome); L.rotation.set(0, 0, 0); L.visible = true;
      main.boxMat.emissiveIntensity = 0.04 + Math.sin(t * 2) * 0.03;
      giftLight.intensity *= 0.9;
      beamMat.opacity *= 0.9;
    } else if (mode === 'charge') {
      const p = clamp01(mt / chargeDur);
      const amp = (0.015 + p * p * 0.14) * (1 + (tier - 1) * 0.35);
      G.rotation.set(Math.cos(t * 31) * amp * 0.5, Math.sin(t * 2.5) * 0.15 * (1 - p), Math.sin(t * 43) * amp * 0.7);
      G.position.y = Math.abs(Math.sin(t * 22)) * amp * 1.2;
      G.scale.setScalar(1 + p * 0.08 + Math.sin(t * 30) * p * 0.015);
      L.position.set(lidHome.x, lidHome.y + Math.abs(Math.sin(t * 27)) * p * 0.22, lidHome.z);
      L.rotation.set(Math.sin(t * 19) * p * 0.06, 0, Math.cos(t * 23) * p * 0.06);
      main.boxMat.emissiveIntensity = p * p * 0.9;
      giftLight.intensity = p * p * 30 * (1 + (tier - 1) * 0.3);
      beamMat.opacity = p * p * 0.08;
      beamMat.color.set(0xffe7a8);
    } else if (mode === 'open' || mode === 'shown') {
      G.rotation.set(0, 0, 0);
      G.position.y = 0;
      G.scale.setScalar(1.08 - Math.min(mt, 1) * 0.08);
      const o = clamp01(mt / 1.4);
      // 뚜껑이 뒤쪽으로 튀어 올라 사라짐
      L.position.set(lidHome.x - easeOutCubic(o) * 2.2, lidHome.y + Math.sin(o * Math.PI) * 3 + o * 1.5, lidHome.z - easeOutCubic(o) * 7);
      L.rotation.set(-o * 4.2, o * 1.5, -o * 1.8);
      L.visible = o < 1;
      main.boxMat.emissiveIntensity = Math.max(0.15, 0.9 - mt * 0.5);
      const peak = 120 + (tier - 1) * 30;
      giftLight.intensity = mt < 0.15 ? peak : Math.max(18, peak * Math.exp(-(mt - 0.15) * 2.2));
      beamMat.opacity = Math.min(0.1 + tier * 0.03, mt * 0.3) * (0.85 + Math.sin(t * 6) * 0.15);
      beam.rotation.y = t * 0.4;
      if (tier === 3) beamMat.color.setHSL((t * 0.15) % 1, 0.9, 0.75);
      else if (tier === 2) beamMat.color.set(0xffd27a);
      if (tier === 3 && mode === 'shown' && Math.random() < 0.15) swirl(1);
      // 카드 상승
      const q = clamp01((mt - 0.25) / 1.3);
      card.visible = true;
      card.position.set(0, 1.4 + easeOutBack(q) * 3.5 + Math.sin(t * 1.6) * 0.05 * q, 2.4 + q * 1.8);
      card.scale.setScalar((0.15 + 0.85 * easeOutBack(q)) * 0.72);
      card.quaternion.copy(camera.quaternion);
      card.rotateY(Math.sin(t * 1.2) * 0.08 * q);
      if (mode === 'open' && mt > 1.6) mode = 'shown';
    } else if (mode === 'closing') {
      const o = clamp01(mt / 0.7);
      card.scale.setScalar(Math.max(0.001, 0.72 * (1 - easeOutCubic(o))));
      card.position.y = 5.0 - o * 3.5;
      if (o >= 1) card.visible = false;
      // 뚜껑이 위에서 떨어져 닫힘
      const d = clamp01((mt - 0.2) / 0.6);
      const bounce = d < 1 ? (1 - d) * (1 - d) * 3.5 : 0;
      L.visible = true;
      L.position.set(lidHome.x, lidHome.y + bounce, lidHome.z);
      L.rotation.set(0, (1 - d) * 2.5, 0);
      beamMat.opacity *= 0.88;
      giftLight.intensity *= 0.9;
      main.boxMat.emissiveIntensity *= 0.9;
      if (mt > 0.9) setMode('idle');
    }

    // 색종이
    if (t < rainUntil && Math.random() < 0.6) rain(3);
    for (let i = 0; i < CONF; i++) {
      if (cl[i] <= 0) continue;
      const j = i * 3;
      cl[i] -= dt;
      cv[j + 1] -= 5.5 * dt;
      const drag = Math.exp(-1.6 * dt);
      cv[j] *= drag; cv[j + 2] *= drag;
      if (cv[j + 1] < -1.6) cv[j + 1] = -1.6 + Math.sin(t * 5 + i) * 0.3;
      cp[j] += (cv[j] + Math.sin(t * 3 + i) * 0.4) * dt;
      cp[j + 1] += cv[j + 1] * dt;
      cp[j + 2] += cv[j + 2] * dt;
      cr[j] += cw[j] * dt; cr[j + 1] += cw[j + 1] * dt; cr[j + 2] += cw[j + 2] * dt;
      if (cp[j + 1] < 0.02) { cp[j + 1] = 0.02; cv[j] = cv[j + 1] = cv[j + 2] = 0; cw[j] = cw[j + 1] = cw[j + 2] = 0; }
      dummy.position.set(cp[j], cp[j + 1], cp[j + 2]);
      dummy.rotation.set(cr[j], cr[j + 1], cr[j + 2]);
      dummy.scale.setScalar(cl[i] <= 0 ? 0 : Math.min(1, cl[i]));
      dummy.updateMatrix();
      confetti.setMatrixAt(i, dummy.matrix);
    }
    confetti.instanceMatrix.needsUpdate = true;
  }

  let running = true;
  function loop() {
    if (!running) return;
    requestAnimationFrame(loop);
    const dt = Math.min(clock.getDelta(), 0.05);
    update(dt);
    if (useBloom) composer.render(dt);
    else renderer.render(scene, camera);
  }
  loop();

  return {
    startDraw(seconds, t = 1) {
      tier = t;
      chargeDur = Math.max(1, seconds);
      card.visible = false;
      setMode('charge');
    },
    reveal(big, small, top) {
      drawCard(big, small, top, tier);
      setMode('open');
      const o = new THREE.Vector3(0, 1.9, 2.4);
      confColors = tier === 1 ? confPalette : tier === 2 ? [...goldPalette, confPalette[0], confPalette[3]] : goldPalette;
      if (tier === 1) {
        burst(260, o, 1);
        setTimeout(() => burst(140, o, 0.8), 350);
        rainUntil = now + 4;
      } else if (tier === 2) {
        burst(320, o, 1.15);
        setTimeout(() => burst(200, o, 0.9), 350);
        shockwave();
        show(6, 3.5, 0.2);
        rainUntil = now + 6;
      } else {
        burst(400, o, 1.3);
        setTimeout(() => burst(250, o, 1.0), 300);
        setTimeout(() => burst(250, o, 1.1), 900);
        shockwave(); shockwave(0.25); shockwave(0.5);
        swirl(160);
        show(5, 0.6, 0.05);
        show(26, 9, 0.8);
        rainUntil = now + 12;
      }
    },
    updateCard(big, small, top) { drawCard(big, small, top, tier); },
    celebrate(big = false) {
      burst(big ? 300 : 120, new THREE.Vector3(0, 1.9, 2.4), 0.9);
      rainUntil = now + (big ? 6 : 2);
      if (big) { show(14, 5); shockwave(); }
    },
    close() { if (mode === 'open' || mode === 'shown') setMode('closing'); else if (mode === 'charge') setMode('idle'); },
    setBloom(on) { useBloom = !!on; },
    get mode() { return mode; },
  };
}
