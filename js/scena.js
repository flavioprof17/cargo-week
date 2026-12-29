import * as THREE from 'three';
import { OrbitControls } from '../libs/OrbitControls.js';
import { stiva as disponi, ALTO } from './modello.js';
import { creaCielo, creaCieloFoto, creaMare, altezza, SOLE } from './mare.js';
import { acqua } from './materia.js';
import { creaEffetti } from './effetti.js';
import { creaNave, creaGru, creaChiatta, creaContainer, misure, xStiva, FONDO, PONTE, Z_CHIATTA, PONTE_CHIATTA } from './nave.js';

const dolce = (t) => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;

export function creaScena(canvas, op) {
  const fermo = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(25, 1, 1, 9000);
  let attiva = true;

  // Cielo fotografico se è arrivato, altrimenti quello calcolato; la foto può anche subentrare dopo.
  let cielo, volta = null;
  function usaCielo(foto) {
    let cubo;
    if (foto) { const c = creaCieloFoto(renderer, foto); cubo = c.cubo; volta = c.volta; cielo = null; scene.add(volta); } else cubo = cielo = creaCielo(renderer, 1536);
    scene.background = cielo;
    const pm = new THREE.PMREMGenerator(renderer), prima = scene.environment; scene.environment = pm.fromCubemap(cubo).texture; pm.dispose(); prima?.dispose();
    return cubo;
  }
  const cubo = usaCielo(op.foto);
  scene.environmentIntensity = .95;
  const sole = new THREE.DirectionalLight('#ffd9a6', 5.2); sole.position.copy(SOLE).multiplyScalar(110);
  sole.castShadow = true; sole.shadow.mapSize.set(4096, 4096); Object.assign(sole.shadow.camera, { left: -46, right: 46, top: 34, bottom: -26, near: 20, far: 200 });
  sole.shadow.bias = -.0004; sole.shadow.normalBias = .05; scene.add(sole, sole.target);

  const mare = creaMare(renderer, cubo); scene.add(mare.mesh);
  const effetti = creaEffetti(renderer);
  const { nave, radar, stive, scriviGiorni } = creaNave(), G = creaGru(), chiatta = creaChiatta();
  nave.add(G.gru); chiatta.position.z = Z_CHIATTA; scene.add(nave, chiatta);
  const RIPOSO = -21.9; G.gru.position.x = RIPOSO;

  // ---------- Riflesso della nave
  const specchio = new THREE.WebGLRenderTarget(1024, 640, { type: THREE.HalfFloatType, samples: 2 });
  const cam2 = new THREE.PerspectiveCamera(), dir = new THREE.Vector3(), taglio = new THREE.Plane(), v4 = new THREE.Vector4(), q4 = new THREE.Vector4();
  // Taglia ciò che sta sott'acqua inclinando il piano vicino della prospettiva: renderer.clippingPlanes farebbe cambiare programma a tutti i materiali, due volte per fotogramma.
  function sommerso() {
    taglio.setComponents(0, 1, 0, .15).applyMatrix4(cam2.matrixWorldInverse); v4.set(taglio.normal.x, taglio.normal.y, taglio.normal.z, taglio.constant);
    const e = cam2.projectionMatrix.elements; q4.set((Math.sign(v4.x) + e[8]) / e[0], (Math.sign(v4.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    v4.multiplyScalar(2 / v4.dot(q4)); e[2] = v4.x; e[6] = v4.y; e[10] = v4.z + 1; e[14] = v4.w;
  }
  function rifletti() {
    camera.getWorldDirection(dir);
    cam2.position.copy(camera.position); cam2.position.y *= -1; dir.y *= -1;
    cam2.up.set(0, 1, 0); cam2.lookAt(dir.add(cam2.position)); cam2.updateMatrixWorld();
    cam2.projectionMatrix.copy(camera.projectionMatrix); cam2.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    mare.u.uProj.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(cam2.projectionMatrix).multiply(cam2.matrixWorldInverse);
    mare.mesh.visible = false; if (volta) volta.visible = false; scene.background = null; renderer.shadowMap.autoUpdate = false; sommerso();
    renderer.setRenderTarget(specchio); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam2); renderer.setRenderTarget(null);
    mare.mesh.visible = true; if (volta) volta.visible = true; scene.background = cielo; renderer.shadowMap.autoUpdate = true;
  }

  // ---------- Container
  const pezzi = new Map();
  let settimana = null, tratto = null, meta = { sbandamento: 0, beccheggio: 0, affondo: 0 }, scelto = null;
  const ora = { sbandamento: 0, beccheggio: 0, affondo: 0 };
  const posa = (p) => { p.dest.gruppo.add(p.o); p.o.position.copy(p.dest.pos); p.o.rotation.set(0, 0, 0); p.dove = p.dest.chiave; };
  function togli(p) { p.o.removeFromParent(); pezzi.delete(p.id); }

  function aggiorna(d) {
    const subito = d.settimana !== settimana; settimana = d.settimana; meta = d.assetto; scelto = d.scelto;
    if (subito) { tratto = null; }
    const voluti = new Map();
    d.nave.forEach((lista, i) => { const posti = disponi(lista); lista.forEach((c) => { const q = posti.get(c.id); voluti.set(c.id, { c, dest: { chiave: 's' + i, gruppo: nave, pos: new THREE.Vector3(xStiva(i) + q.x, FONDO + q.y, q.z) } }); }); });
    d.chiatta.forEach((c, i) => voluti.set(c.id, { c, dest: { chiave: 'c', gruppo: chiatta, pos: new THREE.Vector3(-10.8 + (i % 4) * 7.2, PONTE_CHIATTA + Math.floor(i / 12) * ALTO, 2.75 - (Math.floor(i / 4) % 3) * 2.75) } }));
    for (const p of [...pezzi.values()]) if (!voluti.has(p.id)) {
      if (!subito && p.dove[0] === 's') p.dest = { chiave: 'via', gruppo: chiatta, pos: new THREE.Vector3(12, PONTE_CHIATTA, 0) };
      else { if (tratto?.p === p) tratto = null; togli(p); }
    }
    for (const [id, { c, dest }] of voluti) {
      const tipo = c.materia.id + c.minuti; let p = pezzi.get(id);
      if (p && p.tipo !== tipo) { if (tratto?.p === p) tratto = null; togli(p); p = null; }
      const nuovo = !p;
      if (nuovo) { p = { id, tipo, minuti: c.minuti, o: creaContainer(c.materia, c.minuti) }; p.o.userData.pezzo = id; pezzi.set(id, p); }
      p.dest = dest; if (nuovo || subito || !attiva || fermo) { if (tratto?.p === p) tratto = null; posa(p); }
    }
    scriviGiorni(d.testi, d.oggi);
    stive.forEach((s, i) => {
      const m = d.marchi[i], col = m === 'consigliato' ? '#2fbf71' : m === 'ok' ? '#1f7a4a' : m === 'ultimo' ? '#f08a10' : '#59666a';
      s.mat.color.set(col); s.mat.emissive.set(m && m !== 'no' ? col : '#000'); s.mat.emissiveIntensity = m === 'consigliato' ? 1.8 : 1;
      s.cop.visible = d.coperte[i];
    });
  }

  // La gru esegue uno spostamento alla volta: va, cala, aggancia, porta, posa.
  const v = new THREE.Vector3();
  const inNave = (g, pos) => (g === nave ? v.copy(pos) : nave.worldToLocal(g.localToWorld(v.copy(pos)))).clone();
  function prossimo() {
    const p = [...pezzi.values()].find((x) => x.dove !== x.dest.chiave && x.dest.chiave !== 'via') || [...pezzi.values()].find((x) => x.dove !== x.dest.chiave);
    if (!p) return null;
    return { p, fase: 0, t: 0, da: stadio() };
  }
  const stadio = () => ({ x: G.gru.position.x, z: G.carrello.position.z, y: G.pinza.position.y });
  function muoviGru(dt) {
    if (!tratto) { tratto = prossimo(); if (!tratto) { G.gru.position.x += (RIPOSO - G.gru.position.x) * Math.min(1, dt * .9); return; } }
    const T = tratto, p = T.p, H = misure(p.minuti).H;
    const coda = [...pezzi.values()].filter((x) => x.dove !== x.dest.chiave).length;
    if (!T.a) {
      const c = T.fase < 3 ? inNave(p.o.parent, p.o.position) : null;
      if (T.fase === 3) { T.chiave = p.dest.chiave; T.gruppo = p.dest.gruppo; T.fine = p.dest.pos.clone(); T.arrivo = inNave(T.gruppo, T.fine); }
      if (T.fase === 0) T.a = { x: c.x, z: c.z, y: G.alta };
      if (T.fase === 1) T.a = { ...T.da, y: c.y + H };
      if (T.fase === 2) { nave.attach(p.o); p.o.rotation.set(0, 0, 0); T.a = { ...T.da, y: G.alta }; }
      if (T.fase === 3) T.a = { x: T.arrivo.x, z: T.arrivo.z, y: G.alta };
      if (T.fase === 4) T.a = { ...T.da, y: T.arrivo.y + H };
      if (T.fase === 5) T.a = { ...T.da, y: G.alta };
      const sp = Math.abs(T.a.x - T.da.x) + Math.abs(T.a.z - T.da.z) + Math.abs(T.a.y - T.da.y);
      T.dur = .22 + Math.sqrt(sp) * .19;
    }
    T.t = Math.min(1, T.t + dt / T.dur * Math.min(3.2, 1 + coda * .4));
    const k = dolce(T.t);
    G.gru.position.x = mix(T.da.x, T.a.x, k); G.carrello.position.z = mix(T.da.z, T.a.z, k); G.quota(mix(T.da.y, T.a.y, k));
    if (T.fase >= 2 && T.fase <= 4) p.o.position.set(G.gru.position.x, G.pinza.position.y - H, G.carrello.position.z);
    if (T.t < 1) return;
    if (T.fase === 4) {
      T.gruppo.attach(p.o); p.o.rotation.set(0, 0, 0); p.dove = T.chiave;
      if (T.chiave === 'via' && p.dest.chiave === 'via') togli(p);
    }
    if (T.fase === 5) { tratto = null; return; }
    T.fase++; T.t = 0; T.a = null; T.da = stadio();
  }

  // ---------- Inquadratura
  const ctrl = new OrbitControls(camera, canvas);
  Object.assign(ctrl, { enableDamping: true, dampingFactor: .07, enablePan: false, maxPolarAngle: 1.5, minDistance: 16, maxDistance: 340, rotateSpeed: .6 });
  let su = 70, giu = 260, volo = null, toccata = false, guardata = null, primo = true;
  function casa() {
    const w = innerWidth, h = innerHeight, vert = w / h < .95, libero = Math.max(120, h - su - giu);
    const az = vert ? 1.16 : .36, el = vert ? .47 : .105, c = new THREE.Vector3(vert ? 1 : -.5, 5.2, 3.5);
    const d = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const cam = camera.clone(); cam.clearViewOffset(); cam.aspect = w / h; cam.updateProjectionMatrix();
    let r = 30;
    for (; r < 340; r += 3) {
      cam.position.copy(c).addScaledVector(d, r); cam.lookAt(c); cam.updateMatrixWorld();
      let ok = true;
      for (const x of [-38, 39]) for (const y of [0, x < 0 ? 19 : 12]) for (const z of [-6, vert ? 6 : 14]) { v.set(x, y, z).project(cam); if (Math.abs(v.x) > .97 || Math.abs(v.y) > libero / h * 1.02) ok = false; }
      if (ok) break;
    }
    return { pos: c.clone().addScaledVector(d, r), c };
  }
  function vola(pos, c) { if (primo || fermo) { camera.position.copy(pos); ctrl.target.copy(c); primo = false; return; } volo = { t: 0, p0: camera.position.clone(), c0: ctrl.target.clone(), pos, c }; }
  function dimensiona() {
    const w = innerWidth, h = innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false); effetti.misura(canvas.width, canvas.height);
    camera.aspect = w / h; camera.setViewOffset(w, h, guardata !== null && w > 700 ? 190 : 0, (giu - su) / 2, w, h); camera.updateProjectionMatrix();
  }
  function spazio(a, b) {
    if (Math.abs(a - su) < 2 && Math.abs(b - giu) < 2 && !primo) return;
    su = a; giu = b; dimensiona();
    if (!toccata && guardata === null) { const q = casa(); vola(q.pos, q.c); }
  }
  function guarda(i) {
    guardata = i; dimensiona();
    if (i === null) { const q = casa(); toccata = false; vola(q.pos, q.c); return; }
    const c = new THREE.Vector3(xStiva(i), PONTE + 1.2, .5); vola(c.clone().add(new THREE.Vector3(12, 18, 29)), c);
  }
  ctrl.addEventListener('start', () => { toccata = true; volo = null; });
  addEventListener('resize', () => { toccata = false; dimensiona(); if (guardata === null) { const q = casa(); primo = true; vola(q.pos, q.c); } });

  // ---------- Tocchi
  const raggio = new THREE.Raycaster(), pt = new THREE.Vector2(); let giuA = null;
  const mira = (e) => {
    pt.set(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); raggio.setFromCamera(pt, camera);
    const cont = raggio.intersectObjects([...pezzi.values()].map((p) => p.o), true)[0];
    stive.forEach((s) => { s.tocco.visible = true; }); const st = raggio.intersectObjects(stive.map((s) => s.tocco), false)[0]; stive.forEach((s) => { s.tocco.visible = false; });
    if (cont && !scelto) { let o = cont.object; while (o && !o.userData.pezzo) o = o.parent; if (o) return { pezzo: o.userData.pezzo }; }
    if (cont && (!st || cont.distance < st.distance)) { let o = cont.object; while (o && !o.userData.pezzo) o = o.parent; if (o && o.parent === chiatta) return { pezzo: o.userData.pezzo }; }
    return st ? { stiva: st.object.userData.stiva } : null;
  };
  canvas.addEventListener('pointerdown', (e) => { giuA = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', (e) => { if (!giuA || Math.hypot(e.clientX - giuA[0], e.clientY - giuA[1]) > 7) return; const m = mira(e); if (!m) return; m.pezzo ? op.container(m.pezzo) : op.stiva(m.stiva); });
  canvas.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && !e.buttons) canvas.style.cursor = mira(e) ? 'pointer' : 'grab'; });

  // ---------- Ciclo
  const orologio = { prima: 0, t: 0, lenti: 0, misurati: 0, scarto: 0 };
  function attivaScena(si) {
    attiva = si;
    mare.prepara(); mare.u.uHaSpecchio.value = 1; mare.u.uSpecchio.value = specchio.texture;
    dimensiona(); orologio.misurati = orologio.lenti = 0; orologio.prima = 0;
    renderer.setAnimationLoop(attiva ? ciclo : null);
  }
  function ciclo(ms) {
    if (!orologio.prima) orologio.prima = ms;
    let dt = (ms - orologio.prima) / 1000;
    orologio.prima = ms;
    if (dt < .5 && ++orologio.misurati > 60) { if (dt > .045) orologio.lenti++; if (orologio.misurati > 210) { if (orologio.lenti > 105) { orologio.misurati = -1e9; op.lento(); return; } orologio.misurati = 60; orologio.lenti = 0; } }
    dt = Math.min(dt, .06); orologio.t += fermo ? 0 : dt; const t = orologio.t;
    mare.passo(t, fermo ? 0 : dt);

    const e = 1 - Math.exp(-dt * 1.3); for (const k in ora) ora[k] += (meta[k] - ora[k]) * e;
    const gr = Math.PI / 180, ap = altezza(26, 0, t), am = altezza(-26, 0, t);
    nave.position.y = .55 - ora.affondo + (ap + am) * .22;
    nave.rotation.set(ora.sbandamento * gr + Math.sin(t * .62) * .007, 0, -ora.beccheggio * gr + (ap - am) * .006);
    chiatta.position.y = altezza(0, Z_CHIATTA, t) * .5; chiatta.rotation.set(Math.sin(t * .8) * .008, 0, Math.sin(t * .55 + 1) * .006);
    radar.rotation.y = t * 1.7; nave.updateMatrixWorld(); chiatta.updateMatrixWorld();
    muoviGru(dt);
    for (const p of pezzi.values()) if (p !== tratto?.p && p.dove === p.dest.chiave) { v.copy(p.dest.pos); if (p.id === scelto) v.y += .55; p.o.position.lerp(v, 1 - Math.exp(-dt * 6)); }

    if (volo) { volo.t = Math.min(1, volo.t + dt / 1.1); const k = dolce(volo.t); camera.position.lerpVectors(volo.p0, volo.pos, k); ctrl.target.lerpVectors(volo.c0, volo.c, k); if (volo.t === 1) volo = null; }
    ctrl.update(); if (camera.position.y < 2.2) camera.position.y = 2.2; camera.updateMatrixWorld();
    if (volta) volta.position.copy(camera.position);
    acqua.value = -nave.position.y;
    rifletti(); effetti.disegna(scene, camera, t);
    op.cartellini.forEach((el, i) => {
      v.set(xStiva(i), 2.7, 6.7).applyMatrix4(nave.matrixWorld).project(camera);
      el.style.transform = `translate(${((v.x + 1) / 2 * innerWidth).toFixed(1)}px,${((1 - v.y) / 2 * innerHeight).toFixed(1)}px) translate(-50%,-50%)`;
      el.style.visibility = v.z < 1 && camera.position.z > 2 ? '' : 'hidden';
    });
  }
  return { aggiorna, spazio, guarda, attiva: attivaScena, cielo(foto) { mare.u.uCielo.value = usaCielo(foto); } };
}
