// ฉาก 3D ระบบบำบัด: บ่อก่อนบำบัด → ถังเติมอากาศ → บ่อหลังบำบัด
// สร้างโมเดลด้วยโค้ดทั้งหมด (ไม่มีไฟล์ .glb) ถ้าวันหลังจะใช้โมเดลจริง ให้แทนที่ buildLayout()
// แล้วคืนค่า object รูปแบบเดิม (basins / sensors / cabinets / anchors)
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const THEMES = {
  light: { bg: 0xf3f6fa, ground: 0xf4f7fa, pad: 0xe6ecf3, wall: 0xe2e8f0, inner: 0xb7c4d3, pipe: 0xb6c2d0, steel: 0x9aa8b8, cabinet: 0xf8fafc, leaf: 0x9fd4bf, grid: 0xd5dde7, hemi: 0.6, sun: 1.6 },
  dark: { bg: 0x070d1a, ground: 0x0b1424, pad: 0x111d33, wall: 0x22324d, inner: 0x0f1a2e, pipe: 0x31435f, steel: 0x4a5d7a, cabinet: 0x2a3b57, leaf: 0x2f6f5e, grid: 0x15233a, hemi: 0.35, sun: 1.1 },
};

const TANK = { w: 6.4, d: 6.4, h: 2.2, t: 0.32, water: 1.72 };
const PRE_X = -9;
const POST_X = 9;
const PIPE_Y = 1.25;
// มุมเริ่มต้น (ผู้ใช้เลือกไว้ 2026-12-07): มองค่อนไปด้านหน้า ใกล้ขึ้นจากระยะพอดีจอ 10%
const HOME_DIR = new THREE.Vector3(0.17, 0.6, 0.78).normalize();
const HOME_TARGET = new THREE.Vector3(0.6, 2.0, -2.2);
const HOME_ZOOM = 0.9;

const flowVS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const flowFS = `uniform float uTime; uniform float uRep; uniform vec3 uColor; varying vec2 vUv;
  void main(){ float t = fract(vUv.x * uRep - uTime); float a = smoothstep(0.0, 0.75, t) * (1.0 - smoothstep(0.88, 1.0, t));
  gl_FragColor = vec4(uColor * 1.15, a * 0.95); }`;

function roundedPath(pts, r = 0.6) {
  const path = new THREE.CurvePath();
  const v = pts.map((p) => new THREE.Vector3(...p));
  let cur = v[0];
  for (let i = 1; i < v.length - 1; i++) {
    const a = v[i].clone().sub(v[i - 1]).normalize();
    const b = v[i + 1].clone().sub(v[i]).normalize();
    const p1 = v[i].clone().addScaledVector(a, -r);
    const p2 = v[i].clone().addScaledVector(b, r);
    path.add(new THREE.LineCurve3(cur, p1));
    path.add(new THREE.QuadraticBezierCurve3(p1, v[i], p2));
    cur = p2;
  }
  path.add(new THREE.LineCurve3(cur, v[v.length - 1]));
  return path;
}

/**
 * @param {HTMLElement} container
 * @param {{ theme?: 'light'|'dark', onSelect?: (key: 'pre'|'post'|null) => void, onFrame?: (proj: Record<string, {x:number,y:number,visible:boolean}>) => void }} opts
 */
export function createPondScene(container, { theme = 'light', onSelect, onFrame } = {}) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0); // พื้นหลังโปร่งใส ให้กลืนกับพื้นหลังหน้าเว็บ
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.display = 'block';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  scene.environment = envTex;

  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 300);
  const home = { pos: new THREE.Vector3(), target: HOME_TARGET.clone() };

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.minDistance = 12;
  controls.maxDistance = 90;
  controls.minPolarAngle = THREE.MathUtils.degToRad(22);
  controls.maxPolarAngle = THREE.MathUtils.degToRad(72);
  controls.autoRotateSpeed = 0.6;

  const hemi = new THREE.HemisphereLight(0xffffff, 0xb9c6d6, 0.6);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(14, 26, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 20, bottom: -20, near: 1, far: 70 });
  sun.shadow.bias = -0.0004;
  sun.shadow.radius = 6;
  scene.add(sun);

  const M = {
    // พื้นโปร่งใส รับแค่เงา ให้เห็นพื้นหลังหน้าเว็บ (ไม่มีกรอบสี่เหลี่ยม)
    ground: new THREE.ShadowMaterial({ opacity: 0.18 }),
    pad: new THREE.MeshStandardMaterial({ roughness: 0.95 }),
    wall: new THREE.MeshStandardMaterial({ roughness: 0.85 }),
    inner: new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.BackSide }),
    pipe: new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.4 }),
    steel: new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.7 }),
    cabinet: new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.15 }),
    floor: new THREE.MeshStandardMaterial({ roughness: 0.9 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 }),
    leaf: new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x8b6b4a, roughness: 1 }),
  };

  const pickables = [];
  const waters = [];
  const flows = [];

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), M.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
  let grid = null;

  function box(w, h, d, mat, x, y, z, parent = scene) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function cyl(rt, rb, h, mat, x, y, z, seg = 24, parent = scene) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function waterMat(hex, opacity = 0.9) {
    return new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.12, metalness: 0.05, transparent: true, opacity, clearcoat: 1, clearcoatRoughness: 0.15 });
  }
  function waterPlane(w, d, mat, x, y, z, amp) {
    const g = new THREE.PlaneGeometry(w, d, 36, 36);
    const m = new THREE.Mesh(g, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    m.receiveShadow = true;
    scene.add(m);
    waters.push({ mesh: m, base: g.attributes.position.array.slice(), amp });
    return m;
  }

  function basin(cx, cz, waterHex, key) {
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    scene.add(g);
    const rimMat = M.wall.clone();
    const { w, d, h, t } = TANK;
    box(w + 1.4, 0.12, d + 1.4, M.pad, 0, 0.06, 0, g);
    const walls = [
      box(w, h, t, rimMat, 0, h / 2, -d / 2 + t / 2, g),
      box(w, h, t, rimMat, 0, h / 2, d / 2 - t / 2, g),
      box(t, h, d - 2 * t, rimMat, -w / 2 + t / 2, h / 2, 0, g),
      box(t, h, d - 2 * t, rimMat, w / 2 - t / 2, h / 2, 0, g),
    ];
    box(w - 2 * t, 0.2, d - 2 * t, M.floor, 0, 0.3, 0, g);
    const inner = new THREE.Mesh(new THREE.BoxGeometry(w - 2 * t - 0.01, h - 0.25, d - 2 * t - 0.01), M.inner);
    inner.position.y = h / 2 + 0.05;
    g.add(inner);
    for (let i = 0; i <= 6; i++) {
      cyl(0.035, 0.035, 0.95, M.steel, -w / 2 + 0.2 + (i * (w - 0.4)) / 6, h + 0.47, -d / 2 + 0.16, 8, g);
    }
    cyl(0.04, 0.04, w - 0.4, M.steel, 0, h + 0.95, -d / 2 + 0.16, 8, g).rotation.z = Math.PI / 2;
    cyl(0.03, 0.03, w - 0.4, M.steel, 0, h + 0.55, -d / 2 + 0.16, 8, g).rotation.z = Math.PI / 2;
    const water = waterPlane(w - 2 * t, d - 2 * t, waterMat(waterHex), cx, TANK.water, cz, 0.035);
    [...walls, water].forEach((m) => {
      m.userData.station = key;
      pickables.push(m);
    });
    return { rimMat };
  }

  function sensorPost(cx, cz, accentHex) {
    const px = cx + 1.7;
    const pz = cz + TANK.d / 2 + 0.45;
    cyl(0.07, 0.07, 3.3, M.steel, px, 1.65, pz, 12);
    box(0.12, 0.12, 2.0, M.steel, px, 3.2, pz - 0.95);
    const probeZ = pz - 1.85;
    [[-0.18, 0x22c55e], [0.18, 0x38bdf8]].forEach(([dx, cap]) => {
      cyl(0.03, 0.03, 1.55, M.dark, px + dx, 2.4, probeZ, 10);
      cyl(0.07, 0.07, 0.42, M.dark, px + dx, 1.62, probeZ, 16);
      cyl(0.075, 0.075, 0.08, new THREE.MeshStandardMaterial({ color: cap, roughness: 0.4 }), px + dx, 3.12, probeZ, 16);
    });
    box(0.42, 0.36, 0.18, M.cabinet, px, 2.6, pz + 0.06);
    const ripples = [0, 0.5].map((phase) => {
      const r = new THREE.Mesh(
        new THREE.RingGeometry(0.16, 0.2, 40),
        new THREE.MeshBasicMaterial({ color: accentHex, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false })
      );
      r.rotation.x = -Math.PI / 2;
      r.position.set(px, TANK.water + 0.02, probeZ);
      r.userData.phase = phase;
      scene.add(r);
      return r;
    });
    // จุดยึดเส้นชี้การ์ด = ยอดเสาเซนเซอร์
    return { anchor: new THREE.Vector3(px, 3.3, pz), ripples };
  }

  function cabinet(x, z, key) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    scene.add(g);
    box(1.3, 0.12, 0.9, M.pad, 0, 0.06, 0, g);
    [-0.4, 0.4].forEach((dx) => box(0.08, 0.55, 0.08, M.steel, dx, 0.39, 0, g));
    const body = box(1.0, 1.25, 0.5, M.cabinet, 0, 1.28, 0, g);
    box(1.12, 0.07, 0.62, M.cabinet, 0, 1.94, 0.02, g);
    box(0.92, 1.15, 0.02, M.cabinet, 0, 1.28, 0.26, g);
    box(0.04, 0.22, 0.04, M.steel, 0.38, 1.28, 0.29, g);
    const screenMat = new THREE.MeshStandardMaterial({ color: 0x0b1220, emissive: 0x0ea5e9, emissiveIntensity: 0.6 });
    box(0.42, 0.24, 0.02, screenMat, -0.12, 1.5, 0.28, g);
    const ledMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 2 });
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 12), ledMat);
    led.position.set(0.22, 1.56, 0.29);
    g.add(led);
    cyl(0.015, 0.015, 0.55, M.dark, 0.38, 2.22, -0.12, 6, g);
    body.userData.station = key;
    pickables.push(body);
    return { anchor: new THREE.Vector3(x, 2.6, z), ledMat, screenMat };
  }

  function pipe(pts, colorHex, radius = 0.17) {
    const path = roundedPath(pts);
    const len = path.getLength();
    const seg = Math.max(64, Math.round(len * 24));
    const m = new THREE.Mesh(new THREE.TubeGeometry(path, seg, radius, 18, false), M.pipe);
    m.castShadow = true;
    scene.add(m);
    const fm = new THREE.ShaderMaterial({
      vertexShader: flowVS,
      fragmentShader: flowFS,
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: { value: 0 }, uRep: { value: len / 3.2 }, uColor: { value: new THREE.Color(colorHex) } },
    });
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(path, seg, radius * 1.12, 18, false), fm));
    flows.push(fm);
    const n = Math.floor(len / 3);
    for (let i = 1; i < n; i++) {
      const p = path.getPointAt(i / n);
      if (p.y > 0.6) cyl(0.06, 0.06, p.y, M.steel, p.x, p.y / 2, p.z, 8);
    }
  }
  function cable(pts) {
    const m = new THREE.Mesh(new THREE.TubeGeometry(roundedPath(pts, 0.3), 80, 0.035, 8, false), M.dark);
    m.castShadow = true;
    scene.add(m);
  }
  function tree(x, z, s = 1) {
    cyl(0.09 * s, 0.12 * s, 1.1 * s, M.trunk, x, 0.55 * s, z, 8);
    const c = new THREE.Mesh(new THREE.IcosahedronGeometry(0.95 * s, 0), M.leaf);
    c.position.set(x, 1.7 * s, z);
    c.castShadow = true;
    scene.add(c);
  }

  /* ---------- Layout ---------- */
  const pre = basin(PRE_X, 0, 0x9c7a3c, 'pre');
  const post = basin(POST_X, 0, 0x3fb8d6, 'post');

  // ถังเติมอากาศ (ไม่มีเซนเซอร์ แสดงเป็นบริบท)
  cyl(2.9, 2.9, 0.12, M.pad, 0, 0.06, 0, 48);
  const midWall = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 2.6, 56, 1, true), M.wall);
  midWall.position.y = 1.3;
  midWall.castShadow = true;
  midWall.receiveShadow = true;
  scene.add(midWall);
  const midInner = new THREE.Mesh(new THREE.CylinderGeometry(2.12, 2.12, 2.5, 56, 1, true), M.inner);
  midInner.position.y = 1.3;
  scene.add(midInner);
  const midRim = new THREE.Mesh(new THREE.TorusGeometry(2.21, 0.11, 10, 64), M.wall);
  midRim.rotation.x = Math.PI / 2;
  midRim.position.y = 2.6;
  scene.add(midRim);
  const midWater = new THREE.Mesh(new THREE.CircleGeometry(2.14, 56), waterMat(0x6fae9a, 0.92));
  midWater.rotation.x = -Math.PI / 2;
  midWater.position.y = 2.25;
  scene.add(midWater);
  box(4.6, 0.14, 0.5, M.steel, 0, 2.78, 0);
  const BUBBLES = 70;
  const bubbles = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.05, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 }),
    BUBBLES
  );
  const bubbleData = Array.from({ length: BUBBLES }, () => ({
    a: Math.random() * Math.PI * 2,
    r: Math.sqrt(Math.random()) * 1.9,
    t: Math.random(),
    s: 0.4 + Math.random() * 0.6,
  }));
  scene.add(bubbles);

  // บ้านปั๊มน้ำเสียเข้า
  box(1.8, 1.6, 2.2, M.cabinet, -17.2, 0.8, -1.6);
  box(2.1, 0.12, 2.5, M.wall, -17.2, 1.66, -1.6);

  pipe([[-16.3, PIPE_Y, -1.6], [PRE_X - TANK.w / 2 + 0.1, PIPE_Y, -1.6]], 0xfbbf24);
  pipe([[PRE_X + TANK.w / 2 - 0.1, PIPE_Y, 0], [-2.2, PIPE_Y, 0]], 0xfbbf24);
  pipe([[2.2, PIPE_Y, 0], [POST_X - TANK.w / 2 + 0.1, PIPE_Y, 0]], 0x22d3ee);
  pipe([[POST_X + TANK.w / 2 - 0.1, PIPE_Y, 1.6], [16.5, PIPE_Y, 1.6], [16.5, PIPE_Y, 9]], 0x22d3ee);

  const sensors = { pre: sensorPost(PRE_X, 0, 0xfbbf24), post: sensorPost(POST_X, 0, 0x22d3ee) };
  const cabinets = {
    pre: cabinet(PRE_X - 1.6, TANK.d / 2 + 2.6, 'pre'),
    post: cabinet(POST_X - 1.6, TANK.d / 2 + 2.6, 'post'),
  };
  [PRE_X, POST_X].forEach((cx) =>
    cable([
      [cx - 1.6, 0.14, TANK.d / 2 + 2.3],
      [cx - 1.6, 0.14, TANK.d / 2 + 1.0],
      [cx + 1.7, 0.14, TANK.d / 2 + 1.0],
      [cx + 1.7, 0.14, TANK.d / 2 + 0.5],
    ])
  );
  [[-19, 6, 1.1], [-20, -1, 0.9], [-14, 9, 1.2], [19, -6, 1.0], [20, 4, 1.2], [13, -9, 0.9], [-4, -9, 1.1], [5, -10, 0.85], [-12, -10, 1]].forEach(
    ([x, z, s]) => tree(x, z, s)
  );

  const basins = { pre, post };
  const centers = { pre: new THREE.Vector3(PRE_X, 1, 0), post: new THREE.Vector3(POST_X, 1, 0) };
  const anchors = {
    pre: sensors.pre.anchor,
    post: sensors.post.anchor,
    preCabinet: cabinets.pre.anchor,
    postCabinet: cabinets.post.anchor,
    aeration: new THREE.Vector3(0, 3.3, 0),
    inlet: new THREE.Vector3(-17.2, 2.1, -1.6),
    outlet: new THREE.Vector3(16.5, 1.9, 9),
  };

  /* ---------- State ---------- */
  const status = { pre: 'normal', post: 'normal' };
  let selected = null;
  let hovered = null;
  let tween = null;
  let userMoved = false;

  function fitHome() {
    const vf = THREE.MathUtils.degToRad(camera.fov);
    const hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect);
    const dist = Math.max(20 / Math.tan(hf / 2), 13 / Math.tan(vf / 2)) * 1.02 * HOME_ZOOM;
    home.pos.copy(home.target).addScaledVector(HOME_DIR, dist);
  }
  function flyTo(target, pos) {
    tween = { target: target.clone(), pos: pos.clone() };
    controls.autoRotate = false;
  }
  function focus(key) {
    selected = key;
    if (key) {
      // เลื่อนจุดมองไปทางขวา ให้บ่ออยู่ซ้ายของแผงรายละเอียด
      const tgt = centers[key].clone().add(new THREE.Vector3(4.2, 2.6, -1.2));
      flyTo(tgt, tgt.clone().addScaledVector(HOME_DIR, home.pos.distanceTo(home.target) * 0.72));
    } else {
      userMoved = false;
      flyTo(home.target, home.pos);
    }
  }

  function applyTheme(name) {
    const t = THEMES[name] || THEMES.light;
    scene.fog = new THREE.Fog(t.bg, 55, 110);
    M.ground.opacity = name === 'dark' ? 0.4 : 0.16;
    M.pad.color.setHex(t.pad);
    M.wall.color.setHex(t.wall);
    M.inner.color.setHex(t.inner);
    M.floor.color.setHex(t.inner);
    M.pipe.color.setHex(t.pipe);
    M.steel.color.setHex(t.steel);
    M.cabinet.color.setHex(t.cabinet);
    M.leaf.color.setHex(t.leaf);
    pre.rimMat.color.setHex(t.wall);
    post.rimMat.color.setHex(t.wall);
    hemi.intensity = t.hemi;
    sun.intensity = t.sun;
    if (grid) {
      scene.remove(grid);
      grid.geometry.dispose();
      grid.material.dispose();
    }
    grid = new THREE.GridHelper(80, 40, t.grid, t.grid);
    grid.position.y = 0.005;
    grid.material.transparent = true;
    grid.material.opacity = name === 'dark' ? 0.35 : 0.5;
    scene.add(grid);
  }

  function setStatus(key, value) {
    status[key] = value;
    const col = value === 'offline' ? 0xef4444 : value === 'alert' ? 0xf59e0b : value === 'nodata' ? 0x94a3b8 : 0x22c55e;
    cabinets[key].ledMat.color.setHex(col);
    cabinets[key].ledMat.emissive.setHex(col);
    cabinets[key].screenMat.emissive.setHex(value === 'offline' ? 0x7f1d1d : 0x0ea5e9);
    sensors[key].ripples.forEach((r) => {
      r.visible = value === 'normal' || value === 'alert';
    });
  }

  /* ---------- Input ---------- */
  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  let downAt = null;
  function pick(e) {
    const r = renderer.domElement.getBoundingClientRect();
    mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    return ray.intersectObjects(pickables, false)[0];
  }
  const onDown = (e) => {
    downAt = [e.clientX, e.clientY];
  };
  const onUp = (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 5) return;
    const hit = pick(e);
    onSelect?.(hit ? hit.object.userData.station : null);
  };
  const onMove = (e) => {
    const hit = pick(e);
    hovered = hit ? hit.object.userData.station : null;
    renderer.domElement.style.cursor = hovered ? 'pointer' : 'grab';
  };
  const onStart = () => {
    tween = null;
    userMoved = true;
  };
  renderer.domElement.addEventListener('pointerdown', onDown);
  renderer.domElement.addEventListener('pointerup', onUp);
  renderer.domElement.addEventListener('pointermove', onMove);
  controls.addEventListener('start', onStart);

  /* ---------- Resize + loop ---------- */
  function resize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w < 900 ? 42 : 32;
    camera.updateProjectionMatrix();
    fitHome();
    if (!userMoved && !selected) {
      camera.position.copy(home.pos);
      controls.target.copy(home.target);
    }
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);

  const v = new THREE.Vector3();
  const dummy = new THREE.Object3D();
  const clock = new THREE.Clock();
  const proj = {};
  let raf = 0;

  function animate() {
    raf = requestAnimationFrame(animate);
    const t = clock.getElapsedTime();
    flows.forEach((f) => {
      f.uniforms.uTime.value = t * 0.45;
    });
    for (const wtr of waters) {
      const p = wtr.mesh.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const bx = wtr.base[i * 3];
        const by = wtr.base[i * 3 + 1];
        p.array[i * 3 + 2] = Math.sin(bx * 1.6 + t * 1.4) * wtr.amp + Math.cos(by * 1.9 + t * 1.1) * wtr.amp;
      }
      p.needsUpdate = true;
      wtr.mesh.geometry.computeVertexNormals();
    }
    bubbleData.forEach((b, i) => {
      b.t = (b.t + 0.004 * b.s) % 1;
      dummy.position.set(Math.cos(b.a) * b.r, 0.5 + b.t * 1.75, Math.sin(b.a) * b.r);
      dummy.scale.setScalar(b.t > 0.92 ? 1.8 : 1);
      dummy.updateMatrix();
      bubbles.setMatrixAt(i, dummy.matrix);
    });
    bubbles.instanceMatrix.needsUpdate = true;
    for (const key of ['pre', 'post']) {
      sensors[key].ripples.forEach((r) => {
        const k = (t * 0.5 + r.userData.phase) % 1;
        r.scale.setScalar(1 + k * 4);
        r.material.opacity = 0.55 * (1 - k);
      });
      const m = basins[key].rimMat;
      if (status[key] === 'alert') m.emissive.setRGB(0.55 + 0.35 * Math.sin(t * 4), 0.08, 0.05);
      else if (hovered === key || selected === key) m.emissive.setHex(key === 'pre' ? 0x3a2a05 : 0x06303a);
      else m.emissive.setHex(0x000000);
    }
    if (tween) {
      controls.target.lerp(tween.target, 0.08);
      camera.position.lerp(tween.pos, 0.08);
      if (camera.position.distanceTo(tween.pos) < 0.05) tween = null;
    }
    controls.update();
    renderer.render(scene, camera);

    if (onFrame) {
      const w = container.clientWidth;
      const h = container.clientHeight;
      for (const [k, a] of Object.entries(anchors)) {
        v.copy(a).project(camera);
        proj[k] = { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, visible: v.z < 1 };
      }
      onFrame(proj);
    }
  }

  applyTheme(theme);
  resize();
  animate();

  return {
    setTheme: applyTheme,
    setStatus,
    focus,
    resetView: () => focus(null),
    zoom(factor) {
      const d = camera.position.clone().sub(controls.target);
      const nd = THREE.MathUtils.clamp(d.length() * factor, controls.minDistance, controls.maxDistance);
      flyTo(controls.target, controls.target.clone().add(d.setLength(nd)));
    },
    // ใช้ตอนพัฒนา: อ่าน/ตั้งมุมกล้อง (ทิศจาก target, ระยะเทียบกับระยะ home, target)
    getView() {
      const d = camera.position.clone().sub(controls.target);
      const n = d.clone().normalize();
      return { dir: n.toArray().map((v) => +v.toFixed(3)), distRatio: +(d.length() / home.pos.distanceTo(home.target)).toFixed(3), target: controls.target.toArray().map((v) => +v.toFixed(2)) };
    },
    setView({ dir, distRatio = 1, target }) {
      const tgt = target ? new THREE.Vector3(...target) : home.target.clone();
      const d = new THREE.Vector3(...dir).normalize().multiplyScalar(home.pos.distanceTo(home.target) * distRatio);
      tween = null;
      userMoved = true;
      controls.target.copy(tgt);
      camera.position.copy(tgt).add(d);
    },
    setAutoRotate(on) {
      controls.autoRotate = on;
      tween = null;
    },
    dispose() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      renderer.domElement.removeEventListener('pointermove', onMove);
      controls.removeEventListener('start', onStart);
      controls.dispose();
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
      });
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
