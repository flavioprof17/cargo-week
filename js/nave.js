// Geometria di nave, gru, chiatta e container. Unità: metri. +x = prua, +z = lato della chiatta.
import * as THREE from 'three';
import { mergeGeometries } from '../libs/BufferGeometryUtils.js';
import { ALTO } from './modello.js';
import { vernice } from './materia.js';

export const PONTE = 3.6, FONDO = PONTE - 0.5;
export const xStiva = (i) => -17.5 + i * 6.9;
export const Z_CHIATTA = 15.4, PONTE_CHIATTA = 1.15;
const B = 6.5, X0 = -38, SEMI_X = 3.15, SEMI_Z = 4.1;

let seme = 11; const caso = () => (seme = (seme * 16807) % 2147483647) / 2147483647;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const mix = (a, b, t) => a + (b - a) * t;
const liscio = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------- Texture dipinte su canvas
function tela(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function texture(c, colore = true) {
  const t = new THREE.CanvasTexture(c);
  if (colore) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// ---------- Scafo
function prua(y) { return 33.6 + 5.2 * Math.pow(clamp((y + 3) / 10), 1.35); }
function semiLargo(x, y) {
  const k = clamp((y + 1) / 6), xb = mix(13, 23, k), p = mix(1.65, 2.3, k);
  let w = B;
  if (x > xb) w *= 1 - Math.pow(clamp((x - xb) / (prua(y) - xb)), p);
  if (x < -24) { const s = (-24 - x) / 14; w *= 1 - mix(.75, .10, liscio(-2.5, 1.5, y)) * s * s; }
  const q = clamp((y + 4) / 2.2); w *= Math.sqrt(1 - Math.pow(1 - q, 3) * .92);
  return Math.max(w, 0);
}
const bordo = (x) => mix(PONTE + .14, 6.7, liscio(28, 29.4, x));

function fianco(lato) {
  const NX = 150, NY = 22, p = [], uv = [], ix = [];
  for (let i = 0; i <= NX; i++) for (let j = 0; j <= NY; j++) {
    const u = i / NX; let x = mix(X0, 36, u), y = 0;
    for (let k = 0; k < 6; k++) { y = mix(-4, bordo(x), j / NY); x = mix(X0, prua(y), u); }
    p.push(x, y, lato * semiLargo(x, y)); uv.push((x + 40) / 80, (y + 4) / 12);
  }
  for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
    const a = i * (NY + 1) + j, b = a + 1, c = a + NY + 1, d = c + 1;
    lato > 0 ? ix.push(a, c, b, b, c, d) : ix.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix); g.computeVertexNormals(); return g;
}
function decalco(x0, x1, y0, y1, lato, tex) {
  const NX = 24, p = [], uv = [], ix = [];
  for (let i = 0; i <= NX; i++) for (let j = 0; j <= 4; j++) {
    const u = i / NX, v = j / 4, x = mix(x0, x1, u), y = mix(y0, y1, v);
    p.push(x, y, lato * (semiLargo(x, y) + .035)); uv.push(lato > 0 ? u : 1 - u, v);
  }
  for (let i = 0; i < NX; i++) for (let j = 0; j < 4; j++) { const a = i * 5 + j; lato > 0 ? ix.push(a, a + 5, a + 1, a + 1, a + 5, a + 6) : ix.push(a, a + 1, a + 5, a + 1, a + 6, a + 5); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix); g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: .6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
}
function scritta(testo, w, h, corpo, colore = '#e9e8e0', disegna) {
  const [c, g] = tela(w, h);
  g.fillStyle = g.strokeStyle = colore; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${corpo}px "Barlow Condensed", sans-serif`;
  if (disegna) disegna(g, w, h); else g.fillText(testo, w / 2, h / 2 + corpo * .05);
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(0,0,0,${caso() * .5})`; g.fillRect(caso() * w, caso() * h, caso() * 5, caso() * 5); }
  return texture(c);
}

// Raccoglie i pezzi per materiale e li fonde in una mesh sola.
class Officina {
  constructor() { this.m = new Map(); }
  metti(mat, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    g = g.index ? g.toNonIndexed() : g;
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    if (!this.m.has(mat)) this.m.set(mat, []);
    this.m.get(mat).push(g);
  }
  box(mat, w, h, d, x, y, z, rx, ry, rz) { this.metti(mat, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz); }
  tubo(mat, r, l, x, y, z, rx, ry, rz, r2 = r, n = 10) { this.metti(mat, new THREE.CylinderGeometry(r2, r, l, n), x, y, z, rx, ry, rz); }
  trave(mat, s, a, b) { // barra quadrata fra due punti
    const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), l = D.length(), g = new THREE.BoxGeometry(s, l, s);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.clone().normalize()));
    const c = A.addScaledVector(D, .5); this.metti(mat, g, c.x, c.y, c.z);
  }
  ringhiera(mat, punti, h = 1.05, passo = 1.5) {
    for (let i = 0; i < punti.length - 1; i++) {
      const a = punti[i], b = punti[i + 1], l = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(l / passo));
      for (let k = 0; k <= n; k++) { const t = k / n; this.box(mat, .045, h, .045, mix(a[0], b[0], t), mix(a[1], b[1], t) + h / 2, mix(a[2], b[2], t)); }
      for (const f of [.36, .68, 1]) this.trave(mat, .035, [a[0], a[1] + h * f, a[2]], [b[0], b[1] + h * f, b[2]]);
    }
  }
  monta(gruppo) {
    for (const [mat, l] of this.m) { const o = new THREE.Mesh(mergeGeometries(l), mat); o.castShadow = o.receiveShadow = true; gruppo.add(o); }
    return gruppo;
  }
}

const MAT = {};
function materiali() {
  if (MAT.bianco) return MAT;
  Object.assign(MAT, {
    scafo: vernice('#ffffff', .42, [0, 0, 0, 0], { scafo: true, side: THREE.DoubleSide }),
    bianco: vernice('#d9d7cd', .42, [.42, .22, .75, .5], { piatto: true }), dettaglio: vernice('#d6d4ca', .45, [.4, .35, .5, .3]),
    ponte: vernice('#34594c', .78, [.8, .62, .3, 1]), grigio: vernice('#747d7f', .55, [.6, .35, .6, .5]), scuro: vernice('#20272a', .55, [.5, .45, .5, .5]),
    mastra: vernice('#4b5a5c', .55, [.7, .55, .8, .6]), giallo: vernice('#d08d0c', .42, [.55, .34, .65, .5]), rosso: vernice('#8e2417', .5, [.5, .2, .6, 0]),
    arancio: vernice('#dc4712', .34, [.35, 0, .45, 0]), stiva: vernice('#5d3b2d', .82, [.9, .95, .6, 1]), ruggine: vernice('#4a3229', .85, [.8, .9, .7, .8]),
    assi: vernice('#655b4e', .88, [.9, .5, .3, 1]), acciaio: vernice('#8b9091', .4, [.5, .5, .4, .3], { metalness: .75 }),
    gomma: vernice('#121415', .92, [.4, 0, .5, 0]), corda: vernice('#a08a5c', .95, [.6, 0, 0, 0]), blu: vernice('#1b3553', .85, [.3, 0, 0, 0]), pelle: vernice('#8a5a40', .8, [0, 0, 0, 0]),
    vetro: new THREE.MeshStandardMaterial({ color: '#56676f', roughness: .04, metalness: 1, envMapIntensity: .75 }),
    vetro2: new THREE.MeshStandardMaterial({ color: '#2c383e', roughness: .07, metalness: .9, envMapIntensity: .8 }),
    tenda: new THREE.MeshStandardMaterial({ color: '#8d8a7d', roughness: .16, metalness: .1 }),
    interno: new THREE.MeshStandardMaterial({ color: '#443522', roughness: .15, metalness: .1, emissive: '#ffb860', emissiveIntensity: .5 }),
    luce: new THREE.MeshStandardMaterial({ color: '#fff3d6', emissive: '#ffdf9e', emissiveIntensity: 5 }),
    verde: new THREE.MeshStandardMaterial({ color: '#0a3a22', emissive: '#19ff87', emissiveIntensity: 1.6 }), rossa: new THREE.MeshStandardMaterial({ color: '#3a0a0a', emissive: '#ff2a18', emissiveIntensity: 2 }),
  });
  return MAT;
}

// ---------- Pezzi ricorrenti di bordo
const rettTondo = (w, h, r, C = THREE.Shape) => { const s = new C(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; };
const estrudi = (s, d, bordo = 0, seg = 4) => new THREE.ExtrudeGeometry(s, { depth: d, curveSegments: seg, bevelEnabled: !!bordo, bevelSize: bordo, bevelThickness: bordo, bevelSegments: 2 });
function finestra(o, M, x, y, z, ry, w = .74, h = .84) {
  const c = rettTondo(w + .16, h + .16, .19); c.holes.push(rettTondo(w, h, .14, THREE.Path));
  const s = Math.sin(ry), k = Math.cos(ry), r = caso();
  o.metti(M.dettaglio, estrudi(c, .06), x, y, z, 0, ry, 0);
  o.metti(r < .55 ? M.vetro : r < .78 ? M.vetro2 : r < .94 ? M.tenda : M.interno, new THREE.PlaneGeometry(w + .04, h + .04), x + s * .012, y, z + k * .012, 0, ry, 0);
  o.metti(M.dettaglio, new THREE.BoxGeometry(w + .24, .035, .12), x + s * .06, y + h / 2 + .13, z + k * .06, 0, ry, 0);
}
function porta(o, M, x, y, z, ry) {
  const s = Math.sin(ry), k = Math.cos(ry), P = (mat, g, a, b, c) => o.metti(mat, g, x + k * a + s * c, y + b, z - s * a + k * c, 0, ry, 0);
  const c = rettTondo(.98, 1.98, .2); c.holes.push(rettTondo(.82, 1.82, .16, THREE.Path));
  P(M.dettaglio, estrudi(c, .1), 0, 1.16, 0); P(M.grigio, estrudi(rettTondo(.8, 1.8, .15), .045), 0, 1.16, .01);
  for (const h of [.6, 1.16, 1.72]) { P(M.acciaio, new THREE.BoxGeometry(.2, .035, .05), .26, h, .09); P(M.acciaio, new THREE.BoxGeometry(.13, .05, .06), -.4, h, .07); }
  P(M.vetro2, new THREE.CylinderGeometry(.13, .13, .02, 16).rotateX(Math.PI / 2), 0, 1.68, .062);
}
function scala(o, M, a, b, largo, lato) { // scala inclinata lungo x
  const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.round(dy / .23);
  for (const s of [0, 1]) {
    const z = a[2] + lato * largo * s;
    o.trave(M.dettaglio, .09, [a[0], a[1], z], [b[0], b[1], z]); o.trave(M.dettaglio, .04, [a[0], a[1] + .95, z], [b[0], b[1] + .95, z]); o.trave(M.dettaglio, .03, [a[0], a[1] + .5, z], [b[0], b[1] + .5, z]);
    for (let k = 0; k <= 4; k++) o.box(M.dettaglio, .035, .95, .035, a[0] + dx * k / 4, a[1] + dy * k / 4 + .48, z);
  }
  for (let i = 1; i < n; i++) o.box(M.grigio, .22, .03, largo, a[0] + dx * i / n, a[1] + dy * i / n, a[2] + lato * largo / 2);
}
function pioli(o, mat, x, y0, y1, z, ry = 0) { const s = Math.sin(ry), k = Math.cos(ry); for (const d of [-.2, .2]) o.box(mat, .035, y1 - y0, .035, x + k * d, (y0 + y1) / 2, z - s * d); for (let y = y0 + .15; y < y1; y += .3) o.box(mat, k ? .4 : .03, .03, k ? .03 : .4, x, y, z); }
function fungo(o, M, x, y, z, r = .26, h = .7) { o.tubo(M.dettaglio, r * .6, h, x, y + h / 2, z, 0, 0, 0, r * .6, 14); o.tubo(M.dettaglio, r, .2, x, y + h + .05, z, 0, 0, 0, r * .85, 18); }
function bitta(o, M, x, y, z) { o.box(M.scuro, 1.25, .08, .5, x, y + .04, z); for (const d of [-.35, .35]) { o.tubo(M.scuro, .16, .55, x + d, y + .32, z, 0, 0, 0, .16, 16); o.tubo(M.scuro, .21, .07, x + d, y + .62, z, 0, 0, 0, .21, 16); } }
function rotolo(o, M, x, y, z, r = .5) { for (let i = 0; i < 4; i++) o.metti(M.corda, new THREE.TorusGeometry(r - (i % 2) * .05, .055, 7, 26), x, y + .06 + i * .1, z, Math.PI / 2); }
function salvagente(o, M, x, y, z, ry) { for (let i = 0; i < 8; i++) o.metti(i % 2 ? M.arancio : M.dettaglio, new THREE.TorusGeometry(.3, .075, 8, 7, Math.PI / 4).rotateZ(i * Math.PI / 4), x, y, z, 0, ry, 0); }
function faro(o, M, x, y, z, ry) { o.box(M.scuro, .3, .24, .2, x, y, z, 0, ry, 0); o.box(M.luce, .24, .18, .02, x + Math.sin(ry) * .11, y, z + Math.cos(ry) * .11, 0, ry, 0); }
function tubi(o, mat, r, pt) { for (let i = 0; i < pt.length - 1; i++) { const a = new THREE.Vector3(...pt[i]), d = new THREE.Vector3(...pt[i + 1]).sub(a), l = d.length(), g = new THREE.CylinderGeometry(r, r, l, 8); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())); a.addScaledVector(d, .5); o.metti(mat, g, a.x, a.y, a.z); if (i) o.metti(mat, new THREE.SphereGeometry(r * 1.05, 8, 6), ...pt[i]); } }
function marinaio(o, M, x, y, z, ry = 0) {
  const c = Math.cos(ry), s = Math.sin(ry), P = (m, g, a, b, d, rz = 0) => o.metti(m, g.rotateZ(rz), x + c * a + s * d, y + b, z - s * a + c * d, 0, ry, 0);
  for (const k of [-.1, .1]) { P(M.blu, new THREE.CapsuleGeometry(.082, .62, 4, 9), k, .46, k * .4); P(M.gomma, new THREE.BoxGeometry(.11, .09, .27), k, .05, .04 + k * .4); P(M.arancio, new THREE.CapsuleGeometry(.058, .5, 4, 8), k * 2.45, 1.13, .03, k * 1.4); }
  P(M.arancio, new THREE.CapsuleGeometry(.17, .36, 5, 12).scale(1, 1, .72), 0, 1.16, 0); P(M.dettaglio, new THREE.CylinderGeometry(.178, .178, .05, 12).scale(1, 1, .75), 0, 1.1, 0);
  P(M.pelle, new THREE.SphereGeometry(.105, 12, 10), 0, 1.6, .01); P(M.dettaglio, new THREE.SphereGeometry(.135, 14, 8, 0, 7, 0, 1.6), 0, 1.63, 0); P(M.dettaglio, new THREE.CylinderGeometry(.165, .165, .015, 14), 0, 1.63, .02);
}

export function creaNave() {
  const M = materiali(), nave = new THREE.Group(), o = new Officina();
  for (const s of [1, -1]) { const m = new THREE.Mesh(fianco(s), M.scafo); m.castShadow = m.receiveShadow = true; nave.add(m); }
  { const p = [], ix = [], N = 14; for (let j = 0; j <= N; j++) { const y = mix(-4, bordo(X0), j / N), w = semiLargo(X0, y); p.push(X0, y, w, X0, y, -w); } for (let j = 0; j < N; j++) { const a = j * 2; ix.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); nave.add(new THREE.Mesh(g, M.scafo)); }

  const sagoma = (xa, xb, y) => {
    const pt = [], N = 40; for (let i = 0; i <= N; i++) { const x = mix(xa, xb, i / N); pt.push(new THREE.Vector2(x, semiLargo(x, y) - .03)); }
    for (let i = N; i >= 0; i--) { const x = mix(xa, xb, i / N); pt.push(new THREE.Vector2(x, -semiLargo(x, y) + .03)); }
    const s = new THREE.Shape(pt);
    const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); return g;
  };
  for (const l of [1, -1]) { // camminamenti a strisce, poi testate e traverse
    const p = [], N = 60; for (let i = 0; i < N; i++) { const xa = mix(X0, 29.2, i / N), xb = mix(X0, 29.2, (i + 1) / N), A = [xa, PONTE, l * SEMI_Z], C = [xb, PONTE, l * SEMI_Z], D = [xa, PONTE, l * (semiLargo(xa, PONTE) - .03)], E = [xb, PONTE, l * (semiLargo(xb, PONTE) - .03)]; l > 0 ? p.push(...A, ...D, ...C, ...C, ...D, ...E) : p.push(...A, ...C, ...D, ...C, ...E, ...D); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.length / 3 * 2), 2)); g.computeVertexNormals(); o.metti(M.ponte, g);
  }
  { const t = [X0]; for (let i = 0; i < 7; i++) t.push(xStiva(i) - SEMI_X, xStiva(i) + SEMI_X); t.push(29.2); for (let i = 0; i < t.length; i += 2) o.box(M.ponte, t[i + 1] - t[i], .06, SEMI_Z * 2, (t[i] + t[i + 1]) / 2, PONTE - .03, 0); }
  o.metti(M.ponte, sagoma(29, prua(5.7) - .1, 5.7), 0, 5.7, 0);
  o.box(M.bianco, .12, 2.1, 11, 29.1, 4.65, 0); porta(o, M, 29.03, PONTE, 2.6, -Math.PI / 2); porta(o, M, 29.03, PONTE, -2.6, -Math.PI / 2);

  // bottaccio, trincarino e supporti lungo il bordo
  for (const s of [1, -1]) {
    for (let x = X0; x < 27.5; x += 1.6) { const a = [x, 3.05, s * (semiLargo(x, 3.05) + .03)], b = [x + 1.62, 3.05, s * (semiLargo(x + 1.62, 3.05) + .03)]; o.trave(M.scuro, .17, a, b); o.trave(M.scuro, .1, [x, PONTE + .15, s * (semiLargo(x, PONTE) - .02)], [x + 1.62, PONTE + .15, s * (semiLargo(x + 1.62, PONTE) - .02)]); }
    for (let x = 29.4; x < 37.6; x += 1.05) { const x2 = Math.min(37.9, x + 1.07), a = [x, 6.7, s * semiLargo(x, 6.65)], b = [x2, 6.7, s * semiLargo(x2, 6.65)]; o.trave(M.dettaglio, .14, a, b); if (semiLargo(x, 5.8) > .7) o.trave(M.dettaglio, .07, [x, 5.72, s * (semiLargo(x, 5.8) - .55)], [x, 6.6, s * (semiLargo(x, 6.6) - .05)]); }
  }

  // stive
  for (let i = 0; i < 7; i++) {
    const x = xStiva(i), a = SEMI_X, b = SEMI_Z;
    o.box(M.stiva, a * 2, .1, b * 2, x, FONDO - .05, 0);
    for (const s of [1, -1]) {
      o.box(M.mastra, a * 2 + .3, 1.25, .12, x, PONTE + .1, s * (b + .08)); o.box(M.mastra, .12, 1.25, b * 2, x + s * (a + .08), PONTE + .1, 0);
      o.box(M.mastra, a * 2 + .4, .07, .3, x, PONTE + .36, s * (b + .2));
      for (let k = -4; k <= 4; k++) o.trave(M.mastra, .06, [x + k * .74, PONTE + .02, s * (b + .5)], [x + k * .74, PONTE + .62, s * (b + .15)]);
      for (const d of [-1.45, 1.45]) { o.box(M.giallo, .28, .16, .1, x + d, PONTE + .52, s * (b + .22)); }
      for (const dx of [-1, 1]) for (const z of [-3.9, -1.31, 1.31, 3.9]) if (s > 0) o.box(M.acciaio, .2, .09, .16, x + dx * 3.03, FONDO + .02, z);
      pioli(o, M.dettaglio, x + 2.6, PONTE, PONTE + .8, s * (b + .56));
    }
    if (i < 6) { o.box(M.grigio, .42, .05, 8.6, x + 3.45, PONTE + .78, 0); fungo(o, M, x + 3.45, PONTE + .1, 4.85, .2, .55); fungo(o, M, x + 3.45, PONTE + .1, -4.85, .2, .55); }
  }
  // impianti lungo i camminamenti
  for (const s of [1, -1]) {
    o.box(M.acciaio, 50, .14, .12, 3, PONTE + .09, s * 5.25); o.box(M.scuro, 50, .05, .34, 3, PONTE + .03, s * 5.25);
    tubi(o, M.rosso, .055, [[-23, PONTE + .3, s * 6.1], [27, PONTE + .3, s * 5.75]]); tubi(o, M.grigio, .075, [[-23, PONTE + .2, s * 5.92], [27, PONTE + .2, s * 5.58]]);
    for (let x = -21; x < 27; x += 2.4) o.box(M.scuro, .06, .26, .36, x, PONTE + .15, s * mix(6.0, 5.68, (x + 23) / 50));
    for (let x = -18; x < 26; x += 11) { tubi(o, M.rosso, .06, [[x, PONTE + .3, s * 6.05], [x, PONTE + .95, s * 6.05]]); o.box(M.rosso, .5, .55, .26, x + .6, PONTE + .8, s * 6.12); }
    const l = []; for (let x = -23; x <= 27.6; x += 4.6) l.push([x, PONTE + .1, s * (semiLargo(x, PONTE) - .14)]); o.ringhiera(M.dettaglio, l);
    for (let x = -13; x < 26; x += 13) bitta(o, M, x, PONTE + .04, s * 5.86);
  }

  // ---------- sovrastruttura
  const piani = [[-36.3, -23.9, 5.7, 3.6], [-35.4, -24.5, 5.1, 6.4], [-34.6, -24.9, 4.8, 9.1]], h = 2.75, q90 = Math.PI / 2;
  piani.forEach(([a, b, z, y], n) => {
    const m = (a + b) / 2, L = b - a, zp = z + .5, xb = b + .65;
    o.metti(M.bianco, estrudi(rettTondo(L, z * 2, .22), h).rotateX(-q90), m, y, 0);
    o.box(M.bianco, L + 1.3, .1, zp * 2, m, y + h, 0); o.box(M.ponte, L + 1.2, .03, zp * 2 - .12, m, y + h + .06, 0);
    for (const s of [1, -1]) { o.box(M.dettaglio, L + 1.34, .2, .05, m, y + h - .01, s * zp); for (let x = a + .4; x < b; x += 1.9) o.trave(M.dettaglio, .06, [x, y + h - .5, s * (z + .03)], [x, y + h - .08, s * (zp - .06)]); }
    o.box(M.dettaglio, .05, .2, zp * 2, xb, y + h - .01, 0);
    for (let k = -3; k <= 3; k++) if (n || Math.abs(k) !== 1) finestra(o, M, b, y + 1.6, k * (z / 3.9), q90); if (!n) for (const k of [-1, 1]) porta(o, M, b, y, k * (z / 3.9), q90);
    porta(o, M, a, y, 0, -q90); faro(o, M, a - .1, y + 2.4, 0, -q90); // parete di poppa
    for (const k of [-3, -2, -1, 1, 2, 3]) if (n || Math.abs(k) < 3) finestra(o, M, a, y + 1.6, k * (z / 3.9), -q90);
    if (!n) for (const k of [-1, 1]) { o.box(M.grigio, .05, 1.1, 1.3, a - .02, y + 1.2, k * 4.4); for (let j = 0; j < 9; j++) o.box(M.scuro, .06, .05, 1.2, a - .05, y + .76 + j * .11, k * 4.4); }
    for (const s of [1, -1]) {
      const ry = s > 0 ? 0 : Math.PI, xp = a + L * (n === 1 ? .3 : .52); porta(o, M, xp, y, s * z, ry);
      for (let x = a + 1.2; x < b - .7; x += 1.7) if (Math.abs(x - xp) > .95 && !(n === 1 && s > 0 && x < -28)) finestra(o, M, x, y + 1.62, s * z, ry);
      faro(o, M, xp + .9, y + 2.35, s * (z + .1), ry); salvagente(o, M, b - .55, y + 3.45, s * (zp + .05), ry);
      tubi(o, M.dettaglio, .06, [[a + .5, y, s * (z + .1)], [a + .5, y + h - .1, s * (z + .1)]]); tubi(o, M.dettaglio, .035, [[b - .35, y, s * (z + .07)], [b - .35, y + h - .1, s * (z + .07)]]);
      o.box(M.rosso, .5, .62, .2, xp - .95, y + 1.1, s * (z + .1));
      o.ringhiera(M.dettaglio, [[xb, y + h + .06, s * zp], [a - .6, y + h + .06, s * zp]], 1.05, 1.2);
      // griglie di ventilazione
      o.box(M.grigio, .9, .6, .05, a + 2.2, y + .75, s * (z + .02)); for (let j = 0; j < 6; j++) o.box(M.scuro, .82, .035, .05, a + 2.2, y + .52 + j * .09, s * (z + .05));
    }
    o.ringhiera(M.dettaglio, [[xb, y + h + .06, -zp], [xb, y + h + .06, zp]], 1.05, 1.2);
    if (n < 2) scala(o, M, [a + .9, y + h + .06, z + .06 - (n ? .3 : .6)], [a + 3.6, y + h * 2 + .0, z + .06 - (n ? .3 : .6)], .62, 1);
  });
  scala(o, M, [-36.9, PONTE, 5.78], [-34.4, PONTE + 2.75, 5.78], .6, 1);
  // plancia, con vetrata inclinata
  const yp = 11.95, vx = -25.0;
  o.metti(M.bianco, estrudi(rettTondo(6.3, 9.2, .25), 1.0).rotateX(-q90), -28.15, yp, 0); o.metti(M.bianco, estrudi(rettTondo(6.5, 9.5, .25), .46).rotateX(-q90), -28.0, yp + 2.16, 0);
  o.box(M.vetro2, 5.6, 1.2, 8.7, -28.4, yp + 1.58, 0);
  for (let k = 0; k < 9; k++) { const z = -4.05 + k * 1.0125; o.box(k % 4 === 1 ? M.vetro2 : M.vetro, .03, 1.2, .9, vx + .13, yp + 1.58, z, 0, 0, -.16); }
  for (let k = 0; k <= 9; k++) o.box(M.dettaglio, .11, 1.24, .12, vx + .13, yp + 1.58, -4.55 + k * 1.0125, 0, 0, -.16);
  for (const k of [-3, 0, 3]) o.trave(M.gomma, .025, [vx + .1, yp + 1.15, k * 1.01 + .2], [vx + .24, yp + 1.95, k * 1.01 - .15]);
  for (const s of [1, -1]) for (let k = 0; k < 5; k++) { const x = -26 - k * 1.05; o.box(M.vetro, .92, 1.16, .03, x, yp + 1.58, s * 4.5); o.box(M.dettaglio, .11, 1.2, .1, x - .52, yp + 1.58, s * 4.53); }
  o.box(M.ponte, 7.0, .05, 10, -28.0, yp + 2.67, 0); for (const s of [1, -1]) o.box(M.dettaglio, 7.1, .16, .06, -28, yp + 2.62, s * 5.0);
  o.box(M.dettaglio, .06, .16, 10, -24.48, yp + 2.62, 0);
  for (const s of [1, -1]) { // alette
    o.box(M.bianco, 2.5, .14, 2.7, -26.5, yp, s * 5.9); o.box(M.bianco, .06, 1.05, 2.7, -25.27, yp + .55, s * 5.9); o.box(M.bianco, 2.5, 1.05, .06, -26.5, yp + .55, s * 7.23); o.box(M.bianco, .06, 1.05, 2.1, -27.73, yp + .55, s * 6.2);
    o.box(M.dettaglio, .14, .06, 2.75, -25.27, yp + 1.1, s * 5.9); o.box(M.dettaglio, 2.55, .06, .14, -26.5, yp + 1.1, s * 7.23);
    o.trave(M.dettaglio, .12, [-26.5, yp - 1.3, s * 4.85], [-26.5, yp - .08, s * 6.9]); o.tubo(M.dettaglio, .09, 1.1, -25.7, yp + .6, s * 6.7); o.box(M.scuro, .34, .3, .34, -25.7, yp + 1.25, s * 6.7);
    o.box(M.scuro, .5, .5, .1, -26.4, yp + .75, s * 7.3); o.box(s > 0 ? M.verde : M.rossa, .2, .2, .12, -26.35, yp + .75, s * 7.38); salvagente(o, M, -25.22, yp + .58, s * 6.1, q90);
  }
  o.ringhiera(M.dettaglio, [[-24.7, yp + 2.7, -4.85], [-24.7, yp + 2.7, 4.85], [-31.3, yp + 2.7, 4.85], [-31.3, yp + 2.7, -4.85], [-24.7, yp + 2.7, -4.85]], 1.05, 1.3);
  marinaio(o, M, -26.2, yp + .07, 6.2, .7); marinaio(o, M, 31, 5.7, 3.1, 1.2); marinaio(o, M, -21.4, PONTE + .02, 4.75, .3);
  // albero a traliccio, radar, antenne
  const ya = yp + 2.7;
  for (const [dx, dz] of [[-.45, -.45], [.45, -.45], [-.45, .45], [.45, .45]]) o.trave(M.dettaglio, .09, [-28 + dx * 1.5, ya, dz * 1.5], [-28 + dx * .55, ya + 5.2, dz * .55]);
  for (let k = 0; k < 6; k++) { const f = (j) => .67 - .42 * j / 6, y0 = ya + k * .86, y1 = y0 + .86, a = f(k), b = f(k + 1); for (const s of [1, -1]) { o.trave(M.dettaglio, .045, [-28 - a, y0, s * a], [-28 + b, y1, s * b]); o.trave(M.dettaglio, .045, [-28 + s * a, y0, -a], [-28 + s * b, y1, b]); o.trave(M.dettaglio, .045, [-28 - b, y1, s * b], [-28 + b, y1, s * b]); } }
  o.box(M.dettaglio, 1.5, .06, 1.5, -27.6, ya + 2.7, 0); o.box(M.dettaglio, .1, .1, 4.2, -28, ya + 4.2, 0); o.tubo(M.dettaglio, .07, 2.3, -28, ya + 6.2, 0, 0, 0, 0, .04);
  for (const [z, L] of [[-2.05, 2.6], [2.05, 2.1], [-1.3, 1.2], [1.3, 1.5]]) o.tubo(M.dettaglio, .022, L, -28, ya + 4.2 + L / 2, z);
  for (const y of [3.4, 4.9, 6.9]) o.box(M.luce, .14, .16, .14, -27.7, ya + y, 0);
  for (const [x, z, r] of [[-30.3, 2.9, .62], [-30.1, -3, .42], [-25.9, 3.6, .24]]) { o.tubo(M.dettaglio, .12, .7, x, ya + .35, z); o.metti(M.dettaglio, new THREE.SphereGeometry(r, 26, 18), x, ya + .65 + r * .85, z); }
  for (const z of [-4.2, 4.2]) { o.tubo(M.dettaglio, .06, .9, -25, ya + .45, z); faro(o, M, -24.9, ya + .95, z, q90); }
  for (const [x, z] of [[-26, -3.2], [-29.6, 0], [-30.6, -.9]]) { o.box(M.dettaglio, 1, .7, .8, x, ya + .36, z); o.tubo(M.scuro, .27, .03, x, ya + .4, z + .41, q90, 0, 0, .27, 18); }
  for (const [x, y, z] of [[-31.3, ya + 1, 4.85], [-31.3, ya + 1, -4.85], [-24.7, ya + 1, 4.85], [-24.7, ya + 1, -4.85]]) o.trave(M.scuro, .018, [-28, ya + 5.1, 0], [x, y, z]);
  const radar = new THREE.Group(); { const r = new Officina(); r.metti(M.dettaglio, estrudi(rettTondo(2.9, .26, .1), .16, .02), 0, 0, -.08, 0, q90, 0); r.tubo(M.dettaglio, .14, .35, 0, -.25, 0); r.monta(radar); radar.position.set(-27.2, ya + 3.2, 0); nave.add(radar); }
  // fumaiolo sagomato
  const fu = (H, y, mat, k = 0) => o.metti(mat, estrudi(rettTondo(3.3 + k, 2.7 + k, .75), H, 0, 8).rotateX(-q90), -33.2, y, 0);
  fu(4.9, 11.85, M.rosso); fu(1.05, 14.2, M.dettaglio, .03); fu(.55, 16.7, M.scuro, .06); fu(.1, 17.2, M.scuro, -.2);
  for (const z of [-.75, 0, .6]) { o.tubo(M.scuro, z ? .17 : .27, 1.3, -33.3 + z * .5, 17.6, z, 0, 0, .12, z ? .17 : .27, 18); }
  for (const s of [1, -1]) for (let j = 0; j < 9; j++) o.box(M.scuro, 1.4, .05, .06, -33.2, 12.4 + j * .15, s * 1.36, s * .5); pioli(o, M.dettaglio, -35.0, 11.9, 17.1, 0, q90);
  // lance di salvataggio e gruette
  for (const s of [1, -1]) {
    const y = 8.05, z = s * 6.05, c = new THREE.CapsuleGeometry(1.02, 3.3, 14, 30); c.scale(1.02, 1, .92); o.metti(M.arancio, c, -31.4, y, z, 0, 0, q90);
    const f = new THREE.CapsuleGeometry(1.05, 3.34, 10, 30).scale(.085, 1, .95); o.metti(M.gomma, f, -31.4, y - .12, z, 0, 0, q90);
    o.metti(M.arancio, estrudi(rettTondo(1.25, .95, .2), .42, .05), -33, y + 1.02, z, -q90); for (const d of [-.34, .34]) o.box(M.vetro2, .03, .24, .3, -32.32, y + 1.22, z + d); for (let k = 0; k < 4; k++) o.metti(M.vetro2, new THREE.CylinderGeometry(.13, .13, .05, 14), -32.4 + k * .75, y + .52, z + s * .8, q90 - s * .55);
    o.box(M.scuro, 4.2, .14, .12, -31.4, y - 1.02, z); for (const x of [-33.4, -29.4]) { const zz = s * 5.35; o.trave(M.dettaglio, .22, [x, 6.42, zz], [x, 9.0, zz]); o.trave(M.dettaglio, .22, [x, 9.0, zz], [x, 9.95, zz + s * .75]); tubi(o, M.scuro, .025, [[x, 9.95, zz + s * .72], [x, y + .8, z]]); o.box(M.dettaglio, .35, .5, .6, x, 6.65, zz); }
    const l = []; for (let x = -37.8; x <= -23; x += 3.7) l.push([x, PONTE + .1, s * (semiLargo(x, PONTE) - .14)]); o.ringhiera(M.dettaglio, l);
    bitta(o, M, -37, PONTE + .04, s * 4); rotolo(o, M, -37.2, PONTE, s * 2.4);
  }
  o.ringhiera(M.dettaglio, [[-37.8, PONTE + .1, -5.6], [-37.8, PONTE + .1, 5.6]]);
  // ---------- castello di prua
  const yc = 5.72;
  for (const s of [1, -1]) {
    const z = s * 1.5; o.tubo(M.scuro, .34, 1.1, 32, yc + .72, z, q90, 0, 0, .34, 24); for (const d of [-.58, .58]) o.tubo(M.scuro, .62, .09, 32, yc + .72, z + d, q90, 0, 0, .62, 28); o.tubo(M.corda, .47, .95, 32, yc + .72, z, q90, 0, 0, .47, 22);
    o.box(M.grigio, 1.1, .95, .5, 31.9, yc + .48, s * 2.55); o.tubo(M.grigio, .28, .9, 31.3, yc + .5, s * 2.55, 0, 0, q90, .28, 16); o.box(M.scuro, 1.7, .12, 3.0, 32, yc + .06, s * 1.7);
    for (let k = 0; k < 12; k++) o.metti(M.scuro, new THREE.TorusGeometry(.11, .035, 6, 10).scale(1.5, 1, 1), 32.8 + k * .23, yc + .72 - k * .045, s * (1.05 + k * .012), k % 2 ? q90 : 0); o.tubo(M.scuro, .24, .3, 35.6, yc + .15, s * 1.15, 0, 0, .3, .24, 16);
    bitta(o, M, 30.5, yc, s * (semiLargo(30.5, yc) - 1.1)); bitta(o, M, 34.3, yc, s * (semiLargo(34.3, yc) - .9)); rotolo(o, M, 30.2, yc, s * 1.2, .55); fungo(o, M, 33.6, yc, s * 2.7, .3, .8); fungo(o, M, 29.8, yc, s * 3.4, .24, .6);
    // ancora: occhio di cubia, fuso, marre
    const n = (x, y, d) => [x, y, s * (semiLargo(x, y) + d)];
    o.metti(M.scuro, new THREE.TorusGeometry(.42, .12, 10, 24), ...n(33.1, 4.75, .02), s * -.25, s * .32); o.trave(M.scuro, .26, n(33.1, 4.75, .1), n(33.15, 3.1, .2)); o.trave(M.scuro, .42, n(32.6, 3.05, .2), n(33.7, 3.05, .2));
    for (const d of [-1, 1]) { o.trave(M.scuro, .26, n(33.15 + d * .55, 3.05, .22), n(33.15 + d * .78, 3.75, .24)); o.trave(M.scuro, .15, n(33.15 + d * .78, 3.75, .24), n(33.15 + d * .68, 4.25, .22)); }
  }
  tubi(o, M.scuro, .055, [[35.2, 4.6, 1.6], [38, 2.2, 3.2], [40.8, -.8, 4.6]]);
  o.box(M.dettaglio, 1.2, .9, 1.2, 30.4, yc + .45, 0); o.box(M.dettaglio, 1.3, .1, 1.3, 30.4, yc + .95, 0);
  o.tubo(M.dettaglio, .17, 6.2, 34.4, yc + 3.1, 0, 0, 0, 0, .08, 14); pioli(o, M.dettaglio, 34.2, yc, yc + 4.6, 0, q90); o.box(M.dettaglio, .7, .06, .9, 34.4, yc + 4.6, 0); o.box(M.luce, .16, .2, .16, 34.55, yc + 5.0, 0); faro(o, M, 34.2, yc + 4.3, .3, -q90); faro(o, M, 34.2, yc + 4.3, -.3, -q90);
  tubi(o, M.scuro, .016, [[34.4, yc + 6.1, 0], [-27.9, ya + 5.6, 0]]);
  o.monta(nave);

  // ---------- scritte
  const nome = scritta('CARGO WEEK', 1024, 160, 150), porto = scritta('', 1024, 256, 100, '#d9d8d0', (g) => { g.font = '700 120px "Barlow Condensed", sans-serif'; g.fillText('CARGO WEEK', 512, 82); g.font = '600 76px "Barlow Condensed", sans-serif'; g.fillText('GENOVA', 512, 192); });
  const marca = scritta('', 256, 256, 60, '#e9e8e0', (g) => { g.lineWidth = 11; g.beginPath(); g.arc(92, 128, 48, 0, 7); g.stroke(); g.fillRect(22, 122, 140, 12); g.fillRect(196, 40, 9, 176); for (let i = 0; i < 4; i++) g.fillRect(205, 40 + i * 55, 36, 10); });
  const pesc = scritta('', 128, 512, 74, '#e9e8e0', (g) => { ['5', '4', '3', '2'].forEach((n, i) => g.fillText(n, 64, 60 + i * 128)); });
  const avviso = scritta('', 1024, 128, 90, '#a3231a', (g) => { g.font = '700 100px "Barlow Condensed", sans-serif'; g.fillText('LA SICUREZZA PRIMA DI TUTTO', 512, 68); });
  for (const s of [1, -1]) nave.add(decalco(-33.6, -24.8, 1.6, 2.85, s, nome), decalco(5.75, 7.55, .95, 2.75, s, marca), decalco(35.0, 35.5, .2, 3.4, s, pesc), decalco(-35.6, -35, .2, 3.4, s, pesc));
  // firma piccola a prua, fra l'ultima stiva e l'ancora
  const firma = scritta('', 448, 128, 100, '#e9e8e0', (g) => { g.font = 'italic 600 104px "Barlow Condensed", sans-serif'; g.fillText('Prof. Flavio', 224, 68); });
  for (const s of [1, -1]) nave.add(decalco(29.15, 32.15, 4.2, 5.06, s, firma));
  const piana = (t, w, hh, x, y, z, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, hh), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.set(x, y, z); m.rotation.y = ry; nave.add(m); };
  piana(avviso, 7.4, .92, -25.09 + .17, yp + .5, 0, q90); piana(porto, 6.4, 1.6, X0 - .03, 2.2, 0, -q90);
  // giorni verniciati sul fianco, sotto ogni stiva
  const giorni = Array.from({ length: 7 }, (_, i) => { const [c, g] = tela(512, 160), t = texture(c), x = xStiva(i); for (const s of [1, -1]) nave.add(decalco(x - 1.75, x + 1.75, 1.75, 2.84, s, t)); return { c, g, t }; });
  const scriviGiorni = (testi, oggi) => giorni.forEach(({ c, g, t }, i) => {
    g.clearRect(0, 0, 512, 160); if (i === oggi) { g.fillStyle = '#d9980f'; g.fillRect(8, 6, 496, 148); } g.fillStyle = i === oggi ? '#14201f' : '#dcdad0'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 142px "Barlow Condensed", sans-serif'; g.fillText(testi[i], 256, 88);
    g.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 130; k++) { g.fillStyle = `rgba(0,0,0,${caso() * .5})`; g.fillRect(caso() * 512, caso() * 160, 1 + caso() * 5, 1 + caso() * 4); } g.globalCompositeOperation = 'source-over'; t.needsUpdate = true;
  });

  const stive = [];
  for (let i = 0; i < 7; i++) {
    const x = xStiva(i), r = new Officina(), mat = new THREE.MeshStandardMaterial({ color: '#59666a', roughness: .5 });
    for (const s of [1, -1]) { r.box(mat, SEMI_X * 2 + .34, .07, .26, x, PONTE + .76, s * (SEMI_Z + .08)); r.box(mat, .24, .07, SEMI_Z * 2, x + s * (SEMI_X + .08), PONTE + .76, 0); }
    r.monta(nave);
    const k = new Officina(), cop = new THREE.Group(); k.box(M.grigio, SEMI_X * 2 + .3, .34, SEMI_Z * 2 + .3, x, PONTE + .98, 0); for (let j = -3; j <= 3; j++) k.box(M.grigio, SEMI_X * 2 + .2, .12, .16, x, PONTE + 1.2, j * 1.2); for (const dx of [-2.7, 2.7]) for (const dz of [-3.8, 3.8]) k.metti(M.acciaio, new THREE.TorusGeometry(.13, .03, 6, 14), x + dx, PONTE + 1.25, dz); k.monta(cop); nave.add(cop);
    const tocco = new THREE.Mesh(new THREE.BoxGeometry(6.8, 4.4, 11), new THREE.MeshBasicMaterial()); tocco.position.set(x, PONTE + 1.9, 0); tocco.visible = false; tocco.userData.stiva = i; nave.add(tocco);
    stive.push({ mat, cop, tocco });
  }
  return { nave, radar, stive, scriviGiorni };
}

export function creaGru() {
  const M = materiali(), gru = new THREE.Group(), o = new Officina(), Y = PONTE + .15, T = 15.6, q90 = Math.PI / 2;
  const trav = (x, z0, z1, y, H, W) => { o.box(M.giallo, W * .55, H, z1 - z0, x, y, (z0 + z1) / 2); for (const s of [1, -1]) o.box(M.giallo, W, .06, z1 - z0, x, y + s * H / 2, (z0 + z1) / 2); for (let z = z0 + .7; z < z1; z += 1.45) o.box(M.giallo, W * .86, H - .06, .04, x, y, z); };
  for (const x of [-1.35, 1.35]) {
    for (const s of [1, -1]) {
      o.metti(M.giallo, new THREE.CylinderGeometry(.36, .25, T - Y - 1.1, 4).rotateY(Math.PI / 4), x, (T + Y + .6) / 2, s * 5.25);
      o.box(M.giallo, .75, .1, .75, x, T - .62, s * 5.25); o.box(M.giallo, .62, .1, .62, x, Y + 1.08, s * 5.25);
      o.box(M.scuro, 1.35, .3, .32, x, Y + .42, s * 5.25); for (const k of [-.42, .42]) { o.tubo(M.acciaio, .26, .16, x + k, Y + .26, s * 5.25, q90, 0, 0, .26, 22); o.tubo(M.scuro, .1, .26, x + k, Y + .26, s * 5.25, q90, 0, 0, .1, 12); }
      o.box(M.grigio, .4, .4, .5, x * 1.1, Y + .8, s * 5.62);
    }
    trav(x, -6.95, 19.55, T, .95, .44); o.box(M.acciaio, .1, .1, 26.5, x, T + .55, 6.3);
    o.trave(M.giallo, .15, [x, T + 3, 5.25], [x, T + .5, 18.6]); o.trave(M.giallo, .15, [x, T + 3, 5.25], [x, T + .5, 12]); o.trave(M.giallo, .15, [x, T + 3, 5.25], [x, T + .5, -5.6]); o.box(M.giallo, .3, 3, .3, x, T + 1.6, 5.25);
    // passerella
    const e = x * 1.32 + Math.sign(x) * .35; o.box(M.grigio, .6, .05, 26, e, T + .3, 6.3); o.ringhiera(M.dettaglio, [[e + Math.sign(x) * .28, T + .32, -6.7], [e + Math.sign(x) * .28, T + .32, 19.3]], 1, 1.6);
  }
  o.box(M.giallo, 2.7, .3, .3, 0, T + 3, 5.25);
  for (const s of [1, -1]) { o.box(M.giallo, 3.6, .5, .5, 0, Y + .85, s * 5.25); o.trave(M.giallo, .13, [-1.35, Y + 1.1, s * 5.25], [1.35, Y + 6, s * 5.25]); o.trave(M.giallo, .13, [1.35, Y + 6, s * 5.25], [-1.35, T - .7, s * 5.25]); o.box(M.giallo, 2.6, .16, .16, 0, Y + 6, s * 5.25); }
  for (const z of [-6.8, 5.25, 19.4]) o.box(M.giallo, 2.7, .5, .4, 0, T, z);
  pioli(o, M.dettaglio, -1.78, Y + 1, T + .3, -5.25, q90); for (let y = Y + 3; y < T; y += .9) o.metti(M.dettaglio, new THREE.TorusGeometry(.38, .018, 5, 16), -2.05, y, -5.25, q90);
  // cabina vetrata
  o.box(M.dettaglio, 1.5, .5, 1.6, 0, T - 2.15, 6.7); o.box(M.dettaglio, 1.6, .14, 1.7, 0, T - .7, 6.7); o.box(M.vetro, 1.42, 1.15, 1.52, 0, T - 1.35, 6.7); for (const dx of [-.72, .72]) for (const dz of [-.77, .77]) o.box(M.dettaglio, .08, 1.2, .08, dx, T - 1.35, 6.7 + dz);
  for (const z of [-4, 9.5, 17.5]) { o.box(M.scuro, .4, .2, .4, 0, T - .35, z); o.box(M.luce, .3, .03, .3, 0, T - .47, z); }
  o.tubo(M.rossa, .1, .25, 0, T + 3.3, 5.25);
  o.monta(gru);
  const portata = scritta('PORTATA 40 t', 1024, 128, 118, '#14201f'); for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(4.6, .58), new THREE.MeshStandardMaterial({ map: portata, transparent: true, roughness: .5 })); m.position.set(s * 1.59, T, 10.5); m.rotation.y = s * q90; gru.add(m); }
  const carrello = new THREE.Group(), c = new Officina(); c.box(M.scuro, 3.1, .3, 1.9, 0, T + .78, 0); c.box(M.grigio, 1.3, .7, 1.0, .5, T + 1.25, 0); c.tubo(M.acciaio, .32, 1.1, -.7, T + 1.25, 0, 0, 0, q90, .32, 20); for (const d of [-1.28, -.12]) c.tubo(M.scuro, .42, .06, d, T + 1.25, 0, 0, 0, q90, .42, 22); for (const dx of [-1.35, 1.35]) for (const dz of [-.7, .7]) c.tubo(M.acciaio, .18, .12, dx, T + .68, dz, 0, 0, q90, .18, 18); c.monta(carrello);
  const pinza = new THREE.Group(), p = new Officina(); for (const z of [-.22, .22]) p.box(M.giallo, 2.8, .22, .12, 0, .28, z); for (const s of [1, -1]) { p.box(M.giallo, .2, .24, 2.44, s * 1.32, .13, 0); for (const z of [-1.14, 1.14]) { p.box(M.scuro, .18, .2, .18, s * 1.32, 0, z); } } p.box(M.scuro, 1, .4, .8, 0, .55, 0); for (const z of [-.35, .35]) for (const x of [-.45, .45]) p.tubo(M.acciaio, .15, .07, x, .8, z, q90, 0, 0, .15, 16); p.monta(pinza);
  const funi = []; const gf = new THREE.CylinderGeometry(.022, .022, 1, 6); gf.translate(0, -.5, 0);
  for (const x of [-.6, -.3, .3, .6]) for (const z of [-.35, .35]) { const f = new THREE.Mesh(gf, M.scuro); f.position.set(x, T + .7, z); carrello.add(f); funi.push(f); }
  carrello.add(pinza); gru.add(carrello);
  const quota = (y) => { pinza.position.y = y; for (const f of funi) f.scale.y = Math.max(.1, T + .7 - y - .8); };
  quota(12.4);
  return { gru, carrello, pinza, quota, alta: 12.4 };
}

export function creaChiatta() {
  const M = materiali(), g = new THREE.Group(), o = new Officina(), Y = PONTE_CHIATTA, q90 = Math.PI / 2;
  o.box(M.ruggine, 30, 2.4, 8.6, 0, Y - 1.26, 0); o.box(M.scuro, 30.06, .3, 8.66, 0, Y - .18, 0);
  for (let i = 0; i < 50; i++) o.box(M.assi, .565, .07, 8.3, -14.7 + i * .6, Y - .035, 0);
  for (const s of [1, -1]) {
    o.box(M.giallo, 30, .16, .12, 0, Y + .07, s * 4.24); for (const x of [-15, 15]) o.box(M.giallo, .12, .16, 8.6, x, Y + .07, 0);
    for (const x of [-13.8, 0, 13.8]) bitta(o, M, x, Y, s * 3.8);
    for (let x = -13; x <= 13; x += 3.7) { o.metti(M.gomma, new THREE.TorusGeometry(.4, .19, 12, 26), x, .42, s * 4.5); for (const d of [-.25, .25]) tubi(o, M.scuro, .022, [[x + d, .75, s * 4.5], [x + d * .8, Y + .1, s * 4.28]]); }
    for (let x = -14; x < 15; x += 2) o.box(M.ruggine, .09, 1.7, .1, x, .15, s * 4.33);
  }
  rotolo(o, M, 13.7, Y, 0, .6); rotolo(o, M, -13.8, Y, 1, .5); marinaio(o, M, 13.2, Y, 2.3, -1.2);
  tubi(o, M.corda, .035, [[-13.8, Y + .5, -3.8], [-15.5, 2.3, -5.6], [-17.5, 4.1, -7.4]]); tubi(o, M.corda, .035, [[13.8, Y + .5, -3.8], [15.5, 2.3, -5.6], [17.5, 4.1, -7.4]]);
  return o.monta(g);
}

// ---------- Container
function lamiera(L, H, passo = .29, prof = .05) {
  const n = Math.max(3, Math.round(L / passo)), s = L / n, p = [], uv = [], pr = [];
  for (let i = 0; i < n; i++) { const x = -L / 2 + i * s; pr.push([x, 0], [x + s * .3, 0], [x + s * .5, -prof], [x + s * .8, -prof]); } pr.push([L / 2, 0]);
  for (let i = 0; i < pr.length - 1; i++) {
    const [a, za] = pr[i], [b, zb] = pr[i + 1], U = (x) => x / L + .5;
    p.push(a, -H / 2, za, b, -H / 2, zb, b, H / 2, zb, a, -H / 2, za, b, H / 2, zb, a, H / 2, za);
    uv.push(U(a), 0, U(b), 0, U(b), 1, U(a), 0, U(b), 1, U(a), 1);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}
const geometrie = new Map(), dipinti = new Map();
export const misure = (minuti) => ({ L: minuti >= 60 ? 6.06 : 2.95, H: (minuti >= 30 ? ALTO : ALTO / 2) - .03, W: 2.44 });
function geometria(minuti) {
  const { L, H, W } = misure(minuti), k = L + '/' + H;
  if (geometrie.has(k)) return geometrie.get(k);
  const g = new THREE.Group(), v = 'v', a = 'a', l = 'l', f = 'f', o = new Officina(), y = H / 2;
  for (const s of [1, -1]) {
    o.metti(l, lamiera(L - .2, H - .22), 0, y, s * (W / 2 - .03), 0, s > 0 ? 0 : Math.PI, 0);
    for (const x of [1, -1]) { o.box(v, .15, H - .02, .15, x * (L / 2 - .075), y, s * (W / 2 - .075)); for (const h of [.06, H - .06]) o.box(a, .19, .12, .17, x * (L / 2 - .09), h, s * (W / 2 - .08)); }
    for (const h of [.08, H - .07]) o.box(v, L - .2, .13, .1, 0, h, s * (W / 2 - .05));
  }
  for (const x of [1, -1]) for (const h of [.09, H - .08]) o.box(v, .1, .15, W - .2, x * (L / 2 - .05), h, 0);
  o.metti(v, lamiera(W - .25, H - .25), -(L / 2 - .04), y, 0, 0, -Math.PI / 2, 0);
  o.metti(v, lamiera(L - .15, W - .1, .42, .03), 0, H - .03, 0, -Math.PI / 2, 0, 0);
  o.box(v, .05, H - .28, W - .26, L / 2 - .06, y, 0); o.box(a, .02, H - .3, .03, L / 2 - .03, y, 0);
  for (const z of [-.85, -.35, .35, .85]) { o.tubo(a, .025, H - .3, L / 2 - .01, y, z, 0, 0, 0, .025, 6); o.box(a, .03, .04, .3, L / 2, Math.min(1.05, y), z + .1); }
  const r = {}; for (const [m, x] of o.m) r[m] = mergeGeometries(x);
  geometrie.set(k, r); return r;
}
function dipinto(materia, minuti) {
  const k = materia.id + minuti; if (dipinti.has(k)) return dipinti.get(k);
  const { L, H } = misure(minuti), W = L > 4 ? 1024 : 512, h = Math.round(W * H / L), [c, g] = tela(W, h);
  g.fillStyle = materia.colore; g.fillRect(0, 0, W, h);
  g.fillStyle = 'rgba(255,255,255,.94)'; g.textBaseline = 'middle';
  const testo = (L > 4 ? materia.nome : materia.sigla).toUpperCase(); let corpo = L > 4 ? 215 : Math.min(230, h * .62);
  g.font = `700 ${corpo}px "Barlow Condensed", sans-serif`; while (g.measureText(testo).width > W * .9) { corpo -= 6; g.font = `700 ${corpo}px "Barlow Condensed", sans-serif`; }
  g.textAlign = 'center'; g.fillText(testo, W / 2, minuti >= 30 ? h * .43 : h * .52);
  if (minuti >= 30) { g.font = `600 ${L > 4 ? 78 : 66}px "Barlow Condensed", sans-serif`; g.fillText(minuti + ' min', W / 2, h * .8); }
  g.font = '600 26px "Barlow Condensed", sans-serif'; g.textAlign = 'left'; if (minuti >= 60) ['NAV ' + materia.sigla + ' 0' + minuti, 'MAX 30480 kg', 'TARA 2230 kg'].forEach((r, i) => g.fillText(r, W * .045, h * .76 + i * 28));
  const t = texture(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  const r = { l: vernice('#ffffff', .46, [.62, .34, .8, 0], { map: t }), v: vernice(materia.colore, .46, [.62, .36, .8, .8]), a: materiali().acciaio };
  dipinti.set(k, r); return r;
}
export function creaContainer(materia, minuti) {
  const g = geometria(minuti), m = dipinto(materia, minuti), o = new THREE.Group();
  for (const k in g) { const x = new THREE.Mesh(g[k], m[k]); x.castShadow = x.receiveShadow = true; o.add(x); }
  return o;
}
