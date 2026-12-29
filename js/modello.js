// Logica pura: giorni, compiti, carico. Nessun riferimento alla pagina.

export const MATERIE = [
  { id: 'ita', nome: 'Italiano', sigla: 'ITA', colore: '#A8322A' },
  { id: 'mat', nome: 'Matematica', sigla: 'MAT', colore: '#1F5A94' },
  { id: 'sci', nome: 'Scienze', sigla: 'SCI', colore: '#2F7043' },
  { id: 'sto', nome: 'Storia', sigla: 'STO', colore: '#85552B' },
  { id: 'geo', nome: 'Geografia', sigla: 'GEO', colore: '#1B7377' },
  { id: 'ing', nome: 'Inglese', sigla: 'ING', colore: '#2D3A66' },
  { id: 'lin', nome: 'Seconda lingua', sigla: 'LIN', colore: '#74406F' },
  { id: 'tec', nome: 'Tecnologia', sigla: 'TEC', colore: '#59636A' },
  { id: 'art', nome: 'Arte', sigla: 'ART', colore: '#B84A17' },
  { id: 'mus', nome: 'Musica', sigla: 'MUS', colore: '#8C2F52' },
  { id: 'fis', nome: 'Educazione fisica', sigla: 'FIS', colore: '#54691F' },
  { id: 'alt', nome: 'Altro', sigla: 'ALT', colore: '#3F474D' },
];
export const materia = (id) => MATERIE.find((m) => m.id === id) || MATERIE[MATERIE.length - 1];

export const LIMITE_BASE = 90;
export const TAGLI = [
  { totale: 15, pezzi: [15] },
  { totale: 30, pezzi: [30] },
  { totale: 60, pezzi: [60] },
  { totale: 90, pezzi: [30, 30, 30] },
  { totale: 120, pezzi: [30, 30, 30, 30] },
  { totale: 180, pezzi: [60, 60, 60] },
];

// --- Date: stringhe AAAA-MM-GG, calcolate a mezzogiorno UTC per evitare l'ora legale
const inData = (g) => new Date(g + 'T12:00:00Z');
const inTesto = (d) => d.toISOString().slice(0, 10);
export function oggi(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function piu(g, n) { const d = inData(g); d.setUTCDate(d.getUTCDate() + n); return inTesto(d); }
export const distanza = (a, b) => Math.round((inData(b) - inData(a)) / 864e5);
export const lunedi = (g) => piu(g, -((inData(g).getUTCDay() + 6) % 7));
export const settimana = (lun) => Array.from({ length: 7 }, (_, i) => piu(lun, i));
export const formato = (g, opz) => new Intl.DateTimeFormat('it-IT', { timeZone: 'UTC', ...opz }).format(inData(g));

// --- Stato
export const statoVuoto = () => ({ versione: 1, compiti: [], limiti: {} });
const giornoVero = (g) => typeof g === 'string' && /^\d{4}-\d\d-\d\d$/.test(g) && !isNaN(inData(g)) && inTesto(inData(g)) === g;
// Dati riletti dal browser: si tiene tutto ciò che è leggibile, così un compito rovinato non blocca la pagina.
export function ripulisci(d) {
  const intero = !!d && Array.isArray(d.compiti), visti = new Set();
  const compiti = (intero ? d.compiti : []).filter((c) => {
    const ok = c && typeof c.id === 'string' && c.id && !visti.has(c.id) && typeof c.testo === 'string' && c.testo
      && giornoVero(c.consegna) && Number.isFinite(c.minuti) && c.minuti > 0;
    if (ok) visti.add(c.id);
    return ok;
  }).map((c) => {
    const giorno = giornoVero(c.giorno) ? c.giorno : null;
    return { ...c, gruppo: c.gruppo || c.id, parte: c.parte || 1, parti: c.parti || 1, giorno, fatto: !!(giorno && c.fatto) };
  });
  const limiti = Object.fromEntries(Object.entries((intero && d.limiti) || {}).filter(([g, v]) => giornoVero(g) && Number.isFinite(v) && v >= 0));
  return { stato: { ...statoVuoto(), ...(intero ? d : {}), compiti, limiti }, scartati: intero ? d.compiti.length - compiti.length : 1 };
}
export const limite = (s, g) => s.limiti[g] ?? LIMITE_BASE;
const nuovoId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export function nuoviCompiti({ materia, testo, consegna, minuti }) {
  const taglio = TAGLI.find((t) => t.totale === minuti) || { pezzi: [minuti] };
  const gruppo = nuovoId();
  return taglio.pezzi.map((m, i) => ({
    id: nuovoId() + i, gruppo, materia, testo, consegna, minuti: m,
    parte: i + 1, parti: taglio.pezzi.length, giorno: null, fatto: false,
  }));
}

// Un compito rimasto in un giorno passato torna da sistemare, senza penalità.
export const daSistemare = (c, adesso) => !c.fatto && (!c.giorno || c.giorno < adesso);
export const inGiorno = (s, g, adesso) => s.compiti.filter((c) => c.giorno === g && (c.fatto || !daSistemare(c, adesso)));
export const minutiDaFare = (s, g, adesso) =>
  inGiorno(s, g, adesso).reduce((t, c) => t + (c.fatto ? 0 : c.minuti), 0);
export const minutiTotali = (s, g, adesso) => inGiorno(s, g, adesso).reduce((t, c) => t + c.minuti, 0);

// 'no' | 'ok' | 'ultimo' | 'ritardo'
export function imbarco(c, g, adesso) {
  if (g < adesso) return 'no';
  if (c.consegna <= adesso) return 'ritardo';
  if (g >= c.consegna) return 'no';
  return g === piu(c.consegna, -1) ? 'ultimo' : 'ok';
}

// Giorno consigliato: poco carico, non l'ultimo, lontano dagli altri pezzi dello stesso lavoro.
export function consiglio(s, c, giorni, adesso) {
  let migliore = null, punti = Infinity;
  for (const g of giorni) {
    const tipo = imbarco(c, g, adesso);
    const max = limite(s, g);
    if (tipo === 'no' || max === 0) continue;
    const altri = s.compiti.filter((x) => x.id !== c.id && x.giorno === g && !daSistemare(x, adesso));
    const dopo = altri.reduce((t, x) => t + (x.fatto ? 0 : x.minuti), 0) + c.minuti;
    let p = dopo / max;
    if (dopo > max) p += 5;
    if (tipo === 'ultimo') p += 2;
    for (const x of s.compiti) {
      if (x.id === c.id || x.gruppo !== c.gruppo || !x.giorno) continue;
      const d = Math.abs(distanza(x.giorno, g));
      if (d === 0) p += 3; else if (d === 1) p += 0.4;
    }
    p += distanza(adesso, g) * 0.02;
    if (p < punti) { punti = p; migliore = g; }
  }
  return migliore;
}

// I fatti che spiegano il consiglio: li mostra la pagina, la scelta resta all'alunno.
export function motivi(s, c, g, adesso) {
  const occupati = s.compiti.filter((x) => x.id !== c.id && x.giorno === g && !daSistemare(x, adesso))
    .reduce((t, x) => t + (x.fatto ? 0 : x.minuti), 0);
  const max = limite(s, g);
  const vicino = s.compiti.filter((x) => x.id !== c.id && x.gruppo === c.gruppo && x.giorno && (x.fatto || !daSistemare(x, adesso)))
    .map((x) => x.giorno).sort((a, b) => Math.abs(distanza(a, g)) - Math.abs(distanza(b, g)))[0];
  return {
    max, liberi: Math.max(0, max - occupati), dopo: occupati + c.minuti,
    tipo: imbarco(c, g, adesso), margine: distanza(g, c.consegna) - 1,
    pezzo: vicino && Math.abs(distanza(vicino, g)) > 1 ? vicino : null,
    giaQui: c.giorno === g,
  };
}

// Disposizione fisica in una stiva: 3 file, 2 mezze lunghezze. Misure in metri.
export const ALTO = 2.59, PASSO_Z = 2.62;
export function stiva(compiti) {
  const h = Array.from({ length: 3 }, () => [0, 0]);
  const ordine = [1, 0, 2];
  const posti = new Map();
  [...compiti].sort((a, b) => b.minuti - a.minuti || (a.id < b.id ? -1 : 1)).forEach((c) => {
    if (c.minuti >= 60) {
      let r = ordine[0];
      for (const k of ordine) if (Math.max(...h[k]) < Math.max(...h[r])) r = k;
      const y = Math.max(...h[r]);
      posti.set(c.id, { x: 0, y, z: (r - 1) * PASSO_Z });
      h[r] = [y + ALTO, y + ALTO];
    } else {
      let r = ordine[0], m = 0;
      for (const k of ordine) for (const j of [0, 1]) if (h[k][j] < h[r][m]) { r = k; m = j; }
      posti.set(c.id, { x: m ? 1.53 : -1.53, y: h[r][m], z: (r - 1) * PASSO_Z });
      h[r][m] += c.minuti >= 30 ? ALTO : ALTO / 2;
    }
  });
  return posti;
}

// Assetto: i giorni oltre il limite inclinano la nave; il peso totale la fa scendere.
export function assetto(carichi) {
  let extra = 0, momento = 0, totale = 0;
  carichi.forEach(({ minuti, max }, i) => {
    const e = Math.max(0, minuti - max);
    extra += e; momento += e * (i - 3); totale += minuti;
  });
  const stringi = (v, m) => Math.max(-m, Math.min(m, v));
  return {
    sbandamento: stringi(extra * 0.12, 10),          // gradi, verso chi guarda
    beccheggio: stringi(momento * 0.036, 4.5),         // gradi, + = prua giù
    affondo: Math.min(1.5, totale / 600 + extra / 180), // metri
    extra,
  };
}
