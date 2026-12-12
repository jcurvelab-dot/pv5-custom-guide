/* PV5 3D 쇼룸 (three.js) — 공식 컷아웃/360° 프레임을 원근 카메라 앞 레이어로 배치.
   스크롤 = 카메라 돌리·차 회전·조명 스크럽, 마우스 = 시차 기울기 + 커서 라이트.
   WebGL이 없거나 움직임 줄이기/저사양이면 기존 CSS 3D 화면(fx.js)이 그대로 동작합니다. */
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
const lowEnd = (navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2);
const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const seg = (p, a, b) => ease(clamp((p - a) / (b - a), 0, 1));
const loader = $('#loader');
const hideLoader = () => { if (loader) { loader.classList.add('done'); setTimeout(() => loader.remove(), 700); } };
setTimeout(hideLoader, 2600); // 로딩이 길어져도 2.6초 뒤엔 닫음

function hasGL() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } }

/* ---------- 관성 스크롤 (데스크톱) ---------- */
let lenis = null;
function startLenis() {
  if (reduced || !fine || !window.Lenis) return;
  lenis = new window.Lenis({ lerp: 0.085, wheelMultiplier: 0.9, smoothWheel: true });
  const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
  requestAnimationFrame(raf);
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || a.getAttribute('href').length < 2) return;
    const el = document.querySelector(a.getAttribute('href')); if (!el) return;
    e.preventDefault(); lenis.scrollTo(el, { offset: -60, duration: 1.4 });
  });
}
window.addEventListener('load', startLenis);

if (reduced || lowEnd || !hasGL()) {
  document.documentElement.classList.add('no-gl');
  window.addEventListener('pv5:ready', hideLoader);
} else {
  window.addEventListener('pv5:ready', () => init().catch((e) => { console.warn('3D 대체 화면 사용', e); document.documentElement.classList.add('no-gl'); hideLoader(); }));
}

/* ---------- 텍스처 도우미 ---------- */
function radialTex(stops, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([o, col]) => gr.addColorStop(o, col)); g.fillStyle = gr; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function beamTex() {
  const w = 512, h = 256, c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  for (let x = 0; x < w; x++) {
    const t = x / w, half = lerp(0.05, 0.5, t) * h, a = Math.pow(1 - t, 1.6) * 0.9;
    const gr = g.createLinearGradient(0, h / 2 - half, 0, h / 2 + half);
    gr.addColorStop(0, 'rgba(255,250,232,0)'); gr.addColorStop(0.5, `rgba(255,250,232,${a})`); gr.addColorStop(1, 'rgba(255,250,232,0)');
    g.fillStyle = gr; g.fillRect(x, h / 2 - half, 1, half * 2);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* 차 셰이더: 어두운 쇼룸 기본광 + 키라이트 색 + 커서 스포트라이트 + 바닥 반사 */
const carVS = `varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const carFS = `uniform sampler2D map; uniform float uAlpha,uBase,uRefl,uLamp; uniform vec3 uKey; uniform vec3 uCursor; uniform float uCursorOn; uniform vec3 uAmber; uniform float uBlink;
varying vec2 vUv; varying vec3 vW;
void main(){ vec4 t=texture2D(map,vUv); if(t.a<0.02) discard;
  float d=distance(vW.xy,uCursor.xy); float spot=uCursorOn*smoothstep(1.7,0.0,d);
  float top=smoothstep(0.35,1.0,vUv.y);
  vec3 c=t.rgb*uBase + t.rgb*uKey*(0.30+0.35*top) + t.rgb*vec3(1.0,0.97,0.9)*spot*1.25 + t.rgb*uAmber*uBlink*0.22*(1.0-vUv.y) + t.rgb*uLamp*0.18;
  float a=t.a*uAlpha;
  if(uRefl>0.5){ a*=(1.0-smoothstep(0.0,0.42,vUv.y))*0.34; c*=0.75; }
  gl_FragColor=vec4(c,a); }`;
const floorFS = `uniform vec3 uKey; uniform vec3 uCursor; uniform float uCursorOn; uniform vec4 uPool[6]; uniform vec3 uPoolCol[6]; uniform float uTime;
varying vec2 vUv; varying vec3 vW;
void main(){ vec2 p=vW.xz; float r=length(p*vec2(0.55,0.9));
  vec3 c=vec3(0.018,0.021,0.028);
  vec2 g=abs(fract(p*0.9)-0.5); float line=smoothstep(0.485,0.5,max(g.x,g.y));
  c+=vec3(0.11,0.46,1.0)*line*0.07*smoothstep(7.0,1.0,r);
  c+=uKey*0.26*smoothstep(5.2,0.0,r);
  c+=vec3(1.0,0.97,0.9)*uCursorOn*0.22*smoothstep(2.4,0.0,distance(p,uCursor.xz));
  for(int i=0;i<6;i++){ vec4 q=uPool[i]; float d=length((p-q.xy)/vec2(q.z,q.z*0.55)); c+=uPoolCol[i]*q.w*smoothstep(1.0,0.0,d); }
  c=mix(vec3(0.0196,0.0235,0.031),c,smoothstep(12.0,3.0,r));
  gl_FragColor=vec4(c,1.0); }`;

async function init() {
  const site = window.PV5.site, fr = site.models.passenger.frames, front = site.models.passenger.front, cm = site.models.cargo;
  const canvas = $('#glCanvas'), hero = $('#hero'), wrap = hero.querySelector('.stage-wrap');
  const mobile = innerWidth < 820;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, alpha: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.5 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x050608, 1);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x050608, 10, 26);
  const camera = new THREE.PerspectiveCamera(mobile ? 46 : 34, 1, 0.1, 80);

  /* 텍스처 로드 */
  const tl = new THREE.TextureLoader(), bar = $('#ldBar');
  const frameNums = []; for (let n = fr.range[0]; n <= fr.range[1]; n++) frameNums.push(n);
  let done = 0; const total = frameNums.length + 1;
  const load = (src) => new Promise((res) => tl.load(src, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; done++; if (bar) bar.style.width = (done / total * 100) + '%'; res(t); }, undefined, () => { done++; res(null); }));
  const [cargoTex, ...frameTexArr] = await Promise.all([load(cm.img), ...frameNums.map((n) => load(window.PV5.frameSrc(n)))]);
  const frameTex = {}; frameNums.forEach((n, i) => { frameTex[n] = frameTexArr[i]; });
  if (!cargoTex || !frameTex[55]) throw new Error('texture');

  const uniformsBase = () => ({ map: { value: null }, uAlpha: { value: 1 }, uBase: { value: 0.5 }, uRefl: { value: 0 }, uLamp: { value: 0 }, uKey: { value: new THREE.Color(0x1B75FF) }, uCursor: { value: new THREE.Vector3(99, 99, 0) }, uCursorOn: { value: 0 }, uAmber: { value: new THREE.Color(0xFFB000) }, uBlink: { value: 0 } });
  function makeCar(tex, w, h) {
    const geo = new THREE.PlaneGeometry(w, h); geo.translate(0, h / 2, 0);
    const u = uniformsBase(); u.map.value = tex;
    const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: carVS, fragmentShader: carFS, transparent: true, depthWrite: false });
    const mesh = new THREE.Mesh(geo, mat);
    const ru = uniformsBase(); ru.map = u.map; ru.uRefl.value = 1; ru.uKey = u.uKey; ru.uAlpha = u.uAlpha; ru.uBase = u.uBase; ru.uBlink = u.uBlink; ru.uLamp = u.uLamp;
    const refl = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: ru, vertexShader: carVS, fragmentShader: carFS, transparent: true, depthWrite: false }));
    refl.scale.y = -1;
    const g = new THREE.Group(); g.add(mesh); g.add(refl);
    g.userData = { u, w, h, mesh };
    scene.add(g); return g;
  }
  const PW = 4.6, PH = PW * fr.h / fr.w; // 패신저 360 프레임
  const CW = 5.0, CH = CW * 551 / 1382;  // 카고 측면 컷아웃
  const pass = makeCar(frameTex[fr.from], PW, PH);
  const cargo = makeCar(cargoTex, CW, CH);
  pass.position.y = -0.06; cargo.position.y = -0.04;

  /* 바닥 */
  const pools = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 1, 0));
  const poolCols = Array.from({ length: 6 }, () => new THREE.Color(0));
  const floorU = { uKey: { value: new THREE.Color(0x1B75FF) }, uCursor: { value: new THREE.Vector3(99, 0, 99) }, uCursorOn: { value: 0 }, uPool: { value: pools }, uPoolCol: { value: poolCols }, uTime: { value: 0 } };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShaderMaterial({ uniforms: floorU, vertexShader: carVS, fragmentShader: floorFS, transparent: true, depthWrite: false }));
  floor.rotation.x = -Math.PI / 2; floor.renderOrder = -2; scene.add(floor);

  /* 뒤쪽 쇼룸 라이트 스트립 (깊이 레이어) */
  const stripTex = radialTex([[0, 'rgba(120,180,255,0.9)'], [0.4, 'rgba(27,117,255,0.25)'], [1, 'rgba(27,117,255,0)']]);
  const strips = new THREE.Group();
  for (let i = -5; i <= 5; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 7), new THREE.MeshBasicMaterial({ map: stripTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.55, color: i % 3 === 0 ? 0x7C5CFF : 0x6FB0FF }));
    m.position.set(i * 2.1, 3.4, -9 - Math.abs(i) * 0.6); strips.add(m);
  }
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(14, 0.06), new THREE.MeshBasicMaterial({ color: 0x9CC6FF, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending }));
  ceiling.position.set(0, 5.6, -6); strips.add(ceiling);
  scene.add(strips);

  /* 글로우(블룸 느낌) · 빔 */
  const glowWarm = radialTex([[0, 'rgba(255,253,240,1)'], [0.18, 'rgba(255,246,220,0.75)'], [0.5, 'rgba(255,240,200,0.12)'], [1, 'rgba(255,240,200,0)']]);
  const glowAmber = radialTex([[0, 'rgba(255,214,120,1)'], [0.2, 'rgba(255,176,0,0.8)'], [0.55, 'rgba(255,160,0,0.15)'], [1, 'rgba(255,150,0,0)']]);
  const glowCool = radialTex([[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(210,230,255,0.6)'], [1, 'rgba(180,210,255,0)']]);
  const sprite = (tex, s) => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, opacity: 0 })); sp.scale.set(s, s, 1); sp.renderOrder = 5; scene.add(sp); return sp; };
  const bTex = beamTex();
  const beam = (len, wid) => {
    const g = new THREE.Group();
    for (let k = 0; k < 2; k++) {
      const geo = new THREE.PlaneGeometry(len, wid); geo.translate(len / 2, 0, 0);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: bTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0, side: THREE.DoubleSide }));
      m.rotation.x = k * Math.PI / 2; m.renderOrder = 4; g.add(m);
    }
    scene.add(g); return g;
  };
  const setBeam = (g, o) => g.children.forEach((m) => { m.material.opacity = o; });

  // 패신저(정면) 램프: 이미지 px → 로컬 좌표
  const pLocal = (o) => new THREE.Vector3((o.x / fr.w - 0.5) * PW, (1 - o.y / fr.h) * PH - 0.06, 0.02);
  const pHead = front.head.map((o) => ({ p: pLocal(o), s: sprite(glowWarm, 0.95), core: sprite(glowCool, 0.3), b: beam(9, 2.6) }));
  const pDrl = front.drl.map((o) => ({ p: pLocal(o), s: sprite(glowCool, 0.45) }));
  const pTurn = front.turn.map((o) => ({ p: pLocal(o), s: sprite(glowAmber, 0.85) }));
  // 카고(측면) 램프
  const cg = cm.geo, cLocal = (x, y) => new THREE.Vector3((x / cg.w - 0.5) * CW, (1 - y / cg.h) * CH - 0.04, 0.02);
  const cHead = { p: cLocal(200, 250), s: sprite(glowWarm, 0.9), core: sprite(glowCool, 0.28), b: beam(8, 2.2) };
  const cTurn = [{ p: cLocal(97, 344), s: sprite(glowAmber, 0.9) }, { p: cLocal(1357, 290), s: sprite(glowAmber, 0.9) }];
  const cTail = { p: cLocal(1357, 250), s: sprite(radialTex([[0, 'rgba(255,90,90,0.9)'], [1, 'rgba(255,60,60,0)']]), 0.8) };

  /* 먼지 파티클 */
  const N = mobile ? 260 : 650, pos = new Float32Array(N * 3), spd = new Float32Array(N);
  for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 16; pos[i * 3 + 1] = Math.random() * 5; pos[i * 3 + 2] = (Math.random() - 0.5) * 10; spd[i] = 0.05 + Math.random() * 0.12; }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dust = new THREE.Points(pg, new THREE.PointsMaterial({ map: glowCool, size: mobile ? 0.05 : 0.04, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, color: 0xBFD9FF }));
  scene.add(dust);

  /* 상태 */
  const keyCols = { pass: new THREE.Color(0x1B75FF), cargo: new THREE.Color(0x00B894), pass2: new THREE.Color(0x7C5CFF) };
  const keyNow = new THREE.Color(0x1B75FF);
  const mouse = { x: 0, y: 0, sx: 0, sy: 0, on: 0, onT: 0, ndc: new THREE.Vector2(9, 9) };
  const ray = new THREE.Raycaster(), plane0 = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = -(e.clientY / innerHeight) * 2 + 1;
    mouse.ndc.set(mouse.x, mouse.y);
    const r = hero.getBoundingClientRect(); mouse.onT = (r.top < innerHeight && r.bottom > 0) ? 1 : 0;
  }, { passive: true });
  document.addEventListener('mouseleave', () => { mouse.onT = 0; });

  function resize() {
    const w = wrap.clientWidth, h = wrap.clientHeight;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    camera.fov = w / h < 0.8 ? 50 : 34; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();

  const titleEl = $('#glTitle'), kick = $('#glKicker'), nameEl = $('#glName'), lineEl = $('#glLine'), glBar = $('#glBar');
  const capTitles = site.gl_story;
  let capNow = -1;
  function setTitle(i) {
    if (i === capNow) return; capNow = i; const c = capTitles[i];
    titleEl.classList.remove('in'); void titleEl.offsetWidth;
    kick.textContent = c.kicker; nameEl.textContent = c.name; lineEl.textContent = c.line;
    titleEl.classList.toggle('empty', !c.name); titleEl.classList.add('in');
  }
  // 토글 → 해당 구간으로 스크롤
  const segCenter = { passenger: 0.27, cargo: 0.56 };
  $('#modelToggle').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const top = hero.offsetTop, H = hero.offsetHeight - innerHeight, y = top + H * segCenter[b.dataset.model];
    if (lenis) lenis.scrollTo(y, { duration: 1.6 }); else scrollTo({ top: y, behavior: 'smooth' });
  });

  window.PV5GL = true;
  document.documentElement.classList.add('gl');
  hideLoader();

  const tmp = new THREE.Vector3(), clock = new THREE.Clock();
  let visible = true, frameCur = -1, active = 'passenger', lastActive = '';
  new IntersectionObserver((es) => { visible = es[0].isIntersecting; }, { threshold: 0 }).observe(hero);
  const blinkAt = (t, t0) => (Math.floor((t - t0) / 0.5) % 2 === 0 ? 1 : 0); // 0.5초 켜짐/꺼짐
  let switchT = 0;

  function frame() {
    requestAnimationFrame(frame);
    if (!visible) return;
    const t = clock.getElapsedTime(), dt = Math.min(clock.getDelta ? 0.016 : 0.016, 0.05);
    const r = hero.getBoundingClientRect(), total = hero.offsetHeight - innerHeight;
    const P = total > 0 ? clamp(-r.top / total, 0, 1) : 0;
    if (glBar) glBar.style.transform = `scaleX(${P})`;

    /* ---- 스크롤 타임라인 ----
       0.00–0.10 인트로(어둠 속 등장) · 0.10–0.34 패신저: 회전 → 정면 · 0.34–0.46 교대
       0.46–0.66 카고: 진입 → 라이트 · 0.66–0.78 교대 · 0.78–1 패신저 재등장 + 실내 */
    const intro = seg(P, 0.0, 0.10);
    const turn1 = seg(P, 0.10, 0.30);
    const out1 = seg(P, 0.34, 0.46);
    const inC = seg(P, 0.36, 0.48);
    const outC = seg(P, 0.66, 0.78);
    const in2 = seg(P, 0.68, 0.80);
    const ip = seg(P, 0.84, 0.96);
    // 패신저
    let pf, px, pz, pa;
    if (P < 0.5) {
      pf = Math.round(lerp(fr.from, fr.to, turn1) - out1 * 5);   // 68 → 55 → 50 (돌아서 빠짐)
      px = lerp(1.2, -(0.072 * PW), turn1) + lerp(0, -5.2, out1);
      pz = lerp(-4.5, 0.6, intro) + turn1 * 0.9 - out1 * 1.5;
      pa = intro * (1 - out1);
    } else {
      pf = Math.round(lerp(61, 55, in2));                           // 다시 등장 → 정면
      px = lerp(5.5, -(0.072 * PW), in2) + ip * (camera.aspect > 1 ? 1.6 : 0);
      pz = lerp(-1.0, 1.2, in2) - ip * 1.2;
      pa = in2;
    }
    pf = clamp(pf, fr.range[0], fr.range[1]);
    if (pf !== frameCur && frameTex[pf]) { frameCur = pf; pass.userData.u.map.value = frameTex[pf]; }
    pass.position.set(px, -0.06, pz); pass.userData.u.uAlpha.value = pa; pass.visible = pa > 0.01;
    // 카고
    const cx = lerp(7.5, camera.aspect > 1 ? -0.9 : 0.3, inC) + lerp(0, -8, outC), cz = lerp(-1.5, 0.5, inC) - outC * 1.5 + seg(P, 0.48, 0.66) * 0.7;
    const ca = inC * (1 - outC);
    cargo.position.set(cx, -0.04, cz); cargo.userData.u.uAlpha.value = ca; cargo.visible = ca > 0.01;

    active = P < 0.41 ? 'passenger' : P < 0.72 ? 'cargo' : 'passenger2';
    if (active !== lastActive) { lastActive = active; switchT = t; }
    const titleIdx = P < 0.08 ? 0 : P < 0.41 ? 1 : P < 0.72 ? 2 : P < 0.86 ? 3 : 4;
    setTitle(titleIdx);
    window.dispatchEvent(new CustomEvent('pv5:glstage', { detail: titleIdx }));

    // 키라이트 색 전환
    const target = active === 'cargo' ? keyCols.cargo : active === 'passenger2' ? keyCols.pass2 : keyCols.pass;
    keyNow.lerp(target, 0.06);
    [pass, cargo].forEach((g) => g.userData.u.uKey.value.copy(keyNow).multiplyScalar(0.9));
    floorU.uKey.value.copy(keyNow).multiplyScalar(0.55);

    // 라이트: 구간마다 다시 점등 + 깜빡이
    const pFrontLit = P < 0.5 ? seg(P, 0.27, 0.31) * (1 - seg(P, 0.35, 0.38)) : seg(P, 0.78, 0.82);
    const cLit = seg(P, 0.47, 0.51) * (1 - seg(P, 0.67, 0.70));
    const since = t - switchT;
    const pBlink = (pFrontLit > 0.5 && (P < 0.5 ? P < 0.35 : true)) ? blinkAt(t, switchT) : 0;
    const cBlink = cLit > 0.5 ? blinkAt(t, switchT) : 0;
    const flick = (x) => x * (since < 0.35 ? (Math.sin(since * 60) > 0 ? 1 : 0.35) : 1); // 점등 순간 플리커

    pass.updateMatrixWorld(); cargo.updateMatrixWorld();
    const place = (o, g) => tmp.copy(o.p).applyMatrix4(g.matrixWorld);
    pHead.forEach((h, i) => {
      place(h, pass); h.s.position.copy(tmp); h.core.position.copy(tmp);
      const v = flick(pFrontLit) * pa; h.s.material.opacity = v; h.core.material.opacity = v;
      h.b.position.copy(tmp); h.b.rotation.set(0, -Math.PI / 2 + (i ? -0.1 : 0.1), -0.32); h.b.children[1].visible = false; setBeam(h.b, v * 0.14);
      pools[i].set(tmp.x + (i ? 0.4 : -0.4), tmp.z + 2.4, 1.6, v * 0.9); poolCols[i].setRGB(1.0, 0.95, 0.82);
    });
    pDrl.forEach((h) => { place(h, pass); h.s.position.copy(tmp); h.s.material.opacity = flick(pFrontLit) * pa * 0.9; });
    pTurn.forEach((h, i) => {
      place(h, pass); h.s.position.copy(tmp); h.s.material.opacity = pBlink * pa;
      pools[2 + i].set(tmp.x, tmp.z + 0.5, 1.1, pBlink * pa * 0.55); poolCols[2 + i].setRGB(1.0, 0.62, 0.0);
    });
    pass.userData.u.uBlink.value = pBlink * 0.8; pass.userData.u.uLamp.value = pFrontLit;
    place(cHead, cargo); cHead.s.position.copy(tmp); cHead.core.position.copy(tmp);
    const cv = flick(cLit) * ca; cHead.s.material.opacity = cv; cHead.core.material.opacity = cv;
    cHead.b.position.copy(tmp); cHead.b.rotation.set(0, Math.PI, -0.12); cHead.b.children[1].visible = false; setBeam(cHead.b, cv * 0.38);
    pools[4].set(tmp.x - 2.6, tmp.z + 0.3, 2.4, cv * 0.8); poolCols[4].setRGB(1.0, 0.95, 0.82);
    cTurn.forEach((h) => { place(h, cargo); h.s.position.copy(tmp); h.s.material.opacity = cBlink * ca; });
    place(cTurn[0], cargo); pools[5].set(tmp.x, tmp.z + 0.4, 1.0, cBlink * ca * 0.55); poolCols[5].setRGB(1.0, 0.62, 0.0);
    place(cTail, cargo); cTail.s.position.copy(tmp); cTail.s.material.opacity = cLit * ca * 0.7;
    cargo.userData.u.uBlink.value = cBlink * 0.8; cargo.userData.u.uLamp.value = cLit;
    [pass, cargo].forEach((g) => { g.userData.u.uBase.value = lerp(0.34, 0.62, Math.max(pFrontLit, cLit, 0.3)); });

    // 카메라 돌리 + 마우스 시차
    mouse.on = lerp(mouse.on, mouse.onT, 0.08);
    mouse.sx = lerp(mouse.sx, fine ? mouse.x : 0, 0.06); mouse.sy = lerp(mouse.sy, fine ? mouse.y : 0, 0.06);
    const wide = camera.aspect > 1 ? 1 : 0;
    const dollyZ = 1.8 + (1 - wide) * (ca * 4.5 + pa * 1.2) + lerp(13, 8.4, intro) - turn1 * 1.4 + out1 * 0.8 - seg(P, 0.48, 0.66) * (wide ? 0.4 : 1.2) + outC * 1.0 - in2 * 0.6 + ip * 1.4;
    const camY = lerp(2.6, 1.35, intro) - turn1 * 0.25 + ip * 0.6;
    const orbit = Math.sin(P * Math.PI * 2) * 0.9;
    camera.position.set(orbit + mouse.sx * 0.9 - wide * 1.3, camY + mouse.sy * 0.45, dollyZ);
    camera.lookAt(mouse.sx * 0.25 - wide * 1.5, (wide ? 1.15 : 0.75) + mouse.sy * 0.1, 0);
    strips.position.x = -mouse.sx * 1.2; strips.position.y = -mouse.sy * 0.4; // 배경 레이어가 더 크게 밀림(시차)

    // 커서 라이트: 차 평면/바닥에 투사
    if (fine && mouse.on > 0.01) {
      ray.setFromCamera(mouse.ndc, camera);
      plane0.constant = -(P < 0.41 || P >= 0.72 ? pass.position.z : cargo.position.z);
      if (ray.ray.intersectPlane(plane0, hit)) { [pass, cargo].forEach((g) => { g.userData.u.uCursor.value.copy(hit); g.userData.u.uCursorOn.value = mouse.on; }); }
      if (ray.ray.intersectPlane(floorPlane, hit)) { floorU.uCursor.value.copy(hit); floorU.uCursorOn.value = mouse.on; }
      window.PV5cursorCar = true;
    } else { [pass, cargo].forEach((g) => { g.userData.u.uCursorOn.value = 0; }); floorU.uCursorOn.value = 0; }

    // 먼지
    const arr = pg.attributes.position.array;
    for (let i = 0; i < N; i++) { arr[i * 3 + 1] += spd[i] * 0.004; arr[i * 3] += Math.sin(t * 0.3 + i) * 0.0008; if (arr[i * 3 + 1] > 5) arr[i * 3 + 1] = 0; }
    pg.attributes.position.needsUpdate = true;
    dust.material.opacity = 0.35 + Math.max(pFrontLit, cLit) * 0.35;

    // DOM: 실내 카드
    hero.style.setProperty('--ip', ip.toFixed(3));
    $('#interior').style.pointerEvents = ip > 0.5 ? 'auto' : 'none';
    hero.style.setProperty('--intro', intro.toFixed(3));
    renderer.render(scene, camera);
  }
  frame();
}
