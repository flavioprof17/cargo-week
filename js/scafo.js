// Il disegno dell'agenda: lo scafo in sezione e la chiatta, tracciati sulle misure reali della pagina.
const SCALA = 165; // minuti contenuti nell'altezza di una stiva, come in stile.css
const n = (v) => Math.round(v * 10) / 10;
const $ = (s) => document.querySelector(s);

function sagomaScafo(W, H, L, R, d) {
  return `M0 9Q0 0 9 0H${n(L * 0.7)}C${n(L * 0.9)} 0 ${n(L * 0.82)} ${d} ${L + 4} ${d}H${n(W - R - 4)}`
    + `C${n(W - R * 0.8)} ${d} ${n(W - R * 0.86)} 0 ${n(W - R * 0.62)} 0H${W - 5}Q${W} 0 ${W - 2} 5`
    + `C${n(W - R * 0.22)} ${n(H * 0.3)} ${n(W - R * 0.46)} ${n(H * 0.5)} ${n(W - R * 0.5)} ${n(H * 0.7)}`
    + `C${n(W - R * 0.12)} ${n(H * 0.74)} ${n(W - R * 0.14)} ${H} ${n(W - R * 0.6)} ${H}`
    + `H${n(L * 0.9)}C${n(L * 0.35)} ${H} ${n(L * 0.3)} ${n(H * 0.84)} ${n(L * 0.12)} ${n(H * 0.74)}Q0 ${n(H * 0.69)} 0 ${n(H * 0.6)}Z`;
}
const sagomaChiatta = (W, H) => `M0 5Q0 0 5 0H${W - 5}Q${W} 0 ${W} 5V${n(H * 0.6)}L${W - 13} ${H - 4}Q${W - 15} ${H} ${W - 20} ${H}H20Q15 ${H} 13 ${H - 4}L0 ${n(H * 0.6)}Z`;

function vetro(box, sagoma, W, H) {
  box.querySelector('.vetro').style.clipPath = `path("${sagoma}")`;
  box.querySelector('.ossatura').setAttribute('viewBox', `0 0 ${W} ${H}`);
}

let giorni = [];
/** @param nuovi per ogni giorno: { max, oltre, spento } */
export function tracciaScafo(nuovi) {
  if (nuovi) giorni = nuovi;
  const box = $('#scafo'), vani = [...box.querySelectorAll('.vano')], b = box.getBoundingClientRect();
  const W = Math.round(b.width), H = Math.round(b.height);
  if (!W || !vani.length) return;
  const st = getComputedStyle(box), L = parseFloat(st.paddingLeft), R = parseFloat(st.paddingRight), d = parseFloat(st.paddingTop) - 4;
  const r = vani.map((v) => { const q = v.getBoundingClientRect(); return { x: q.left - b.left, x2: q.right - b.left, y: q.top - b.top + 4, y2: q.bottom - b.top }; });
  const quota = (m) => n(r[0].y2 - (r[0].y2 - r[0].y) * Math.min(m, 162) / SCALA);
  const sagoma = sagomaScafo(W, H, L, R, d);
  vetro(box, sagoma, W, H);

  let s = `<path class="bordo" d="${sagoma}"/>`;
  // paratie tra una stiva e l'altra, e il doppio fondo
  for (let i = 0; i < 6; i++) s += `<path class="paratia" d="M${n((r[i].x2 + r[i + 1].x) / 2)} ${d + 8}V${n(r[i].y2)}"/>`;
  s += `<path class="fondo" d="M${n(r[0].x - 6)} ${n(r[0].y2 + 1)}H${n(r[6].x2 + 6)}"/>`;
  // spazio disponibile sotto la linea
  giorni.forEach((g, i) => { if (g.max && !g.spento) s += `<rect class="spazio" x="${n(r[i].x)}" y="${quota(g.max)}" width="${n(r[i].x2 - r[i].x)}" height="${n(r[i].y2 - quota(g.max))}"/>`; });
  // marche di pescaggio: i minuti, a poppa
  if (L > 40) for (let m = 30; m <= 150; m += 30) s += `<path class="tacca" d="M${L - 14} ${quota(m)}h8"/><text x="${L - 19}" y="${quota(m) + 5}">${m}</text>`;
  box.querySelector('.ossatura').innerHTML = s;

  // linea di carico: un solo tratto che sale e scende con il limite di ogni giorno
  const linee = box.querySelector('.carico');
  linee.setAttribute('viewBox', `0 0 ${W} ${H}`);
  // la linea si interrompe sulle scritte dei container, altrimenti sembrano cancellate
  const buchi = (i, y) => [...vani[i].querySelectorAll('.pezzo b,.pezzo i')].filter((e) => e.offsetWidth).map((e) => {
    const p = e.offsetParent, x = r[i].x + p.offsetLeft + e.offsetLeft, su = r[i].y - 4 + p.offsetTop + e.offsetTop;
    return su - 1 < y && su + e.offsetHeight + 1 > y ? [x - 4, x + e.offsetWidth + 4] : null;
  }).filter(Boolean).sort((a, b) => a[0] - b[0]);
  const tratto = (i, a, z, y) => {
    let d = '', x = a;
    for (const [da, fino] of buchi(i, y)) { if (da > x) d += `M${n(x)} ${y}H${n(da)}`; x = Math.max(x, fino); }
    return d + (x < z ? `M${n(x)} ${y}H${n(z)}` : '');
  };
  let t = '', prima = null;
  giorni.forEach((g, i) => {
    const y = quota(g.max), a = i ? (r[i - 1].x2 + r[i].x) / 2 : r[i].x - 4, z = i < 6 ? (r[i].x2 + r[i + 1].x) / 2 : r[i].x2 + 4;
    if (prima !== null && prima !== y) t += `<path d="M${n(a)} ${prima}V${y}"/>`;
    t += `<path class="${g.oltre ? 'oltre' : ''}" d="${tratto(i, a, z, y)}"/>`;
    prima = y;
  });
  if (R > 60) { const x = n(r[6].x2 + 22); t += `<path d="M${n(r[6].x2 + 4)} ${prima}H${x + 16}"/><circle cx="${x}" cy="${prima}" r="9"/>`; }
  linee.innerHTML = t;
}

export function tracciaChiatta() {
  const box = $('.chiatta'), W = Math.round(box.offsetWidth), H = Math.round(box.offsetHeight);
  if (!W) return;
  const sagoma = sagomaChiatta(W, H);
  vetro(box, sagoma, W, H);
  box.querySelector('.ossatura').innerHTML = `<path class="bordo" d="${sagoma}"/>`;
}
