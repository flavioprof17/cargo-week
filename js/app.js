import * as M from './modello.js';
import { tracciaScafo, tracciaChiatta } from './scafo.js';

const $ = (s) => document.querySelector(s);
const CHIAVE = 'nave-anticipo';
const crea = (tag, prop = {}, ...figli) => {
  const { stile, dati, ...resto } = prop;
  const e = Object.assign(document.createElement(tag), resto);
  for (const k in stile || {}) e.style.setProperty(k, stile[k]);
  Object.assign(e.dataset, dati);
  e.append(...figli);
  return e;
};
const memoria = {
  leggi(k) { try { return localStorage.getItem(k); } catch { return null; } },
  scrivi(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } },
};

function interpreta(testo) {
  let d = null;
  try { d = JSON.parse(testo); } catch { /* illeggibile: ripulisci parte da una nave vuota */ }
  return M.ripulisci(d);
}
const salvato = memoria.leggi(CHIAVE);
let { stato, scartati } = salvato ? interpreta(salvato) : { stato: M.statoVuoto(), scartati: 0 };
if (scartati) memoria.scrivi(CHIAVE + '-copia', salvato); // l'originale resta, nel caso si possa recuperare a mano

let adesso = M.oggi();
let lun = M.lunedi(adesso);
let scelto = null, aperto = null, inModifica = null, scena = null, vista = 'piano', calato = null;
let scritte = ''; // quali scritte brevi sono in uso, secondo la larghezza
let chiesto = null; // il container per cui l'alunno ha chiesto un consiglio

const compito = (id) => stato.compiti.find((c) => c.id === id);
const giornoLungo = (g) => M.formato(g, { weekday: 'long', day: 'numeric', month: 'long' });
const giornoBreve = (g) => M.formato(g, { weekday: 'long', day: 'numeric' });
const maiuscola = (t) => t[0].toUpperCase() + t.slice(1);
const titolo = (c) => c.testo + (c.parti > 1 ? ` (${c.parte} di ${c.parti})` : '');
const inAttesa = () => stato.compiti.filter((c) => M.daSistemare(c, adesso))
  .sort((a, b) => a.consegna.localeCompare(b.consegna) || a.parte - b.parte);

// Un secondo tocco nello stesso punto, subito dopo il primo, di solito è un doppio clic e non una nuova scelta.
let ultimo = { che: '', t: 0 };
const segna = (che) => { ultimo = { che, t: performance.now() }; };
const doppio = (che) => ultimo.che === che && performance.now() - ultimo.t < 400;

let timer;
function avvisa(testo, rimedio) {
  const a = $('#avviso');
  a.replaceChildren(testo, ...(rimedio ? [crea('button', { onclick: () => { a.classList.remove('si'); rimedio(); } }, 'Annulla')] : []));
  a.classList.add('si');
  clearTimeout(timer); timer = setTimeout(() => a.classList.remove('si'), rimedio ? 10000 : 4500);
}
// La giornata può cambiare con la pagina aperta: si ricontrolla ogni tanto e prima di ogni scelta che dipende da oggi.
function aggiornaOggi() {
  const g = M.oggi();
  if (g === adesso) return;
  adesso = g; if (lun < M.lunedi(g)) lun = M.lunedi(g);
  disegna();
}
function salva() {
  $('#non-salva').hidden = memoria.scrivi(CHIAVE, JSON.stringify(stato));
  disegna();
}

// ---------- Azioni
function carica(id, g) {
  aggiornaOggi();
  const c = compito(id);
  const tipo = M.imbarco(c, g, adesso);
  if (tipo === 'no') {
    avvisa(g < adesso ? 'Questo giorno è già passato.' : `Va consegnato ${giornoBreve(c.consegna)}: scegli un giorno prima.`);
    return;
  }
  c.giorno = g; scelto = null; calato = id; segna('stiva' + g);
  const tot = M.minutiDaFare(stato, g, adesso), max = M.limite(stato, g);
  const margine = M.distanza(g, c.consegna);
  salva(); calato = null;
  if (tot > max) avvisa(`${maiuscola(giornoBreve(g))} è oltre la linea di carico: ${tot} minuti su ${max}.`);
  else if (tipo === 'ritardo') avvisa('Caricato. La consegna è arrivata, ma puoi ancora recuperare.');
  else if (tipo === 'ultimo') avvisa('Caricato all’ultimo imbarco: se salta, non resta un altro giorno.');
  else avvisa(`Caricato. Hai ${margine - 1} ${margine === 2 ? 'giorno' : 'giorni'} di margine.`);
}
function scegli(id) {
  scelto = scelto === id ? null : id;
  if ($('#giorno').open) $('#giorno').close();
  disegna();
}
function scarica(id) {
  const c = compito(id);
  scelto = null;
  if (!c.giorno) { disegna(); return; }
  c.giorno = null; salva(); avvisa('Rimesso sulla chiatta.');
}
function chiediConsiglio(id) {
  aggiornaOggi(); chiesto = id; disegna();
  $('#guida .motivo')?.focus(); // il pulsante sparisce: chi usa tastiera o lettore di schermo arriva alla risposta
}
function testoConsiglio(c, g) {
  if (!g) return 'Qui non trovo un giorno adatto. Prova a cambiare settimana, oppure i minuti di un giorno.';
  const m = M.motivi(stato, c, g, adesso), giorno = maiuscola(giornoBreve(g));
  const fatti = [m.dopo > m.max ? `arriveresti a ${m.dopo} minuti su ${m.max}, oltre la linea di carico` : `hai ${m.liberi} minuti liberi`];
  if (m.pezzo) fatti.push(`un altro pezzo di questo lavoro è ${giornoBreve(m.pezzo)}, quindi non sono attaccati`);
  else if (m.tipo === 'ultimo') fatti.push('è l’ultimo giorno prima della consegna');
  else if (m.tipo === 'ok') fatti.push(`ti ${m.margine === 1 ? 'resta 1 giorno' : `restano ${m.margine} giorni`} di margine`);
  return `${giorno}${m.giaQui ? ', dove è già' : ''}: ${fatti.join(' e ')}. Tu che cosa scegli?`;
}
function toccaStiva(g) {
  if (scelto) carica(scelto, g); else if (!doppio('stiva' + g)) apriGiorno(g);
}

// ---------- Disegno
function bottonePezzo(c, breve) {
  const m = M.materia(c.materia);
  const b = crea('button', {
    className: 'pezzo' + (c.id === scelto ? ' scelto' : '') + (c.fatto ? ' fatto' : '') + (c.id === calato ? ' cala' : ''),
    title: `${m.nome}: ${titolo(c)}`, stile: { '--c': m.colore, '--m': c.minuti }, dati: { id: c.id },
  }, crea('b', {}, m.sigla));
  b.setAttribute('aria-label', `${m.nome}, ${titolo(c)}, ${c.minuti} minuti, per ${giornoLungo(c.consegna)}${c.fatto ? ', fatto' : ''}`);
  b.setAttribute('aria-pressed', c.id === scelto);
  if (breve) b.append(crea('i', {}, c.fatto ? 'fatto' : `${c.minuti} min`));
  else b.append(crea('span', {},
    crea('small', {}, (c.consegna < adesso ? 'scaduto' : 'per ' + M.formato(c.consegna, { weekday: 'short', day: 'numeric' })) + (c.parti > 1 ? `, parte ${c.parte} di ${c.parti}` : '')),
    c.testo));
  return b;
}

function disegna() {
  // Un ridisegno non deve far perdere la posizione a chi usa la tastiera.
  const f = document.activeElement, id = f?.dataset?.id, capo = f?.closest?.('.capo') && f.parentNode.dataset.g;
  const giorni = M.settimana(lun);
  const attesa = inAttesa();
  const sel = scelto && compito(scelto);
  if (!sel) scelto = null;
  if (chiesto !== scelto) chiesto = null;
  const cons = sel && chiesto ? M.consiglio(stato, sel, giorni, adesso) : null;

  $('#periodo').textContent = `${M.formato(giorni[0], { day: 'numeric', month: 'short' })} – ${M.formato(giorni[6], { day: 'numeric', month: 'short' })}`;
  $('#indietro').disabled = lun <= M.lunedi(adesso);
  $('#avanti').disabled = M.distanza(M.lunedi(adesso), lun) >= 28;

  $('#conta').textContent = attesa.length ? `${attesa.length} da caricare` : 'vuota';
  $('#attesa').replaceChildren(...attesa.map((c) => bottonePezzo(c)));

  const guida = $('#guida');
  if (sel) {
    const possibili = giorni.some((g) => M.imbarco(sel, g, adesso) !== 'no');
    guida.replaceChildren(
      crea('p', {}, crea('strong', {}, `${M.materia(sel.materia).nome}: ${titolo(sel)}`),
        possibili ? `, per ${giornoBreve(sel.consegna)}. Scegli la stiva.` : `, per ${giornoBreve(sel.consegna)}. In questa settimana non ci sono giorni utili.`),
      ...(chiesto ? [crea('p', { className: 'motivo', tabIndex: -1 }, testoConsiglio(sel, cons))]
        : possibili ? [crea('button', { onclick: () => chiediConsiglio(sel.id) }, 'Dammi un consiglio')] : []),
      ...(M.daSistemare(sel, adesso) ? [] : [crea('button', { onclick: () => scarica(sel.id) }, 'Rimetti sulla chiatta')]),
      crea('button', { onclick: () => apriModulo(sel) }, 'Modifica'),
      crea('button', { onclick: () => scegli(sel.id) }, 'Annulla'));
  } else if (!stato.compiti.length) {
    guida.replaceChildren(
      crea('p', {}, 'La nave è vuota. Scrivi i compiti che hai, poi scegli tu in quale giorno farli.'),
      crea('button', { onclick: esempio }, 'Prova con un esempio'));
  } else guida.replaceChildren();

  const marchi = [], linee = [], stretto = innerWidth < 700, medio = innerWidth < 900;
  scritte = `${stretto}${medio}`;
  document.body.classList.toggle("sceglie", !!sel);
  $('#stive').replaceChildren(...giorni.map((g) => {
    const lista = M.inGiorno(stato, g, adesso);
    const min = M.minutiDaFare(stato, g, adesso), max = M.limite(stato, g);
    const tipo = sel ? M.imbarco(sel, g, adesso) : '';
    const marchio = sel && g === cons ? 'consigliato' : tipo === 'ritardo' ? 'ok' : tipo;
    marchi.push(marchio);
    const oltre = min > max;
    linee.push({ max, oltre: oltre && !sel, spento: g < adesso || marchio === 'no' });
    let piede = max === 0 && !min ? 'riposo' : `${min} / ${max}`;
    if (marchio === "consigliato" && !stretto) piede = "consigliato";
    else if (marchio === "ultimo") piede = medio ? "ultimo" : "ultimo imbarco";
    else if (marchio === "ok" && !stretto) piede = "libero: " + Math.max(0, max - min);
    const capo = crea('button', { className: 'capo' }, crea('b', {}, M.formato(g, { weekday: 'short' })), crea('span', {}, M.formato(g, { day: 'numeric' })));
    capo.setAttribute('aria-label', `${giornoLungo(g)}, ${min} minuti su ${max}${marchio && marchio !== 'no' ? ', ' + (marchio === 'consigliato' ? marchio : piede) : ''}${tipo === 'no' ? ', non disponibile' : ''}`);
    return crea('div', {
      className: ['stiva', g === adesso && 'oggi', g < adesso && 'passato', oltre && !sel && 'oltre', !max && !min && 'riposo', marchio].filter(Boolean).join(' '),
      dati: { g },
    }, capo, crea('div', { className: 'boccaporto' }),
    crea('div', { className: 'vano' },
      ...[...lista].sort((a, b) => a.fatto - b.fatto || b.minuti - a.minuti).map((c) => bottonePezzo(c, true))),
    crea('div', { className: 'piede' }, piede));
  }));

  tracciaScafo(linee); tracciaChiatta();

  if (id) document.querySelector(`#pannello [data-id="${id}"]`)?.focus();
  else if (capo) document.querySelector(`[data-g="${capo}"] .capo`)?.focus();
  if (aperto && $('#giorno').open) disegnaGiorno();
  aggiornaScena(giorni, attesa, marchi);
}

function aggiornaScena(giorni, attesa, marchi) {
  if (!scena) return;
  const dati = (c, extra) => ({ id: c.id, minuti: c.minuti, materia: M.materia(c.materia), ...extra });
  const carichi = giorni.map((g) => ({ minuti: M.minutiDaFare(stato, g, adesso), max: M.limite(stato, g) }));
  scena.aggiorna({
    settimana: lun,
    nave: giorni.map((g) => M.inGiorno(stato, g, adesso).filter((c) => !c.fatto).map((c) => dati(c))),
    chiatta: attesa.map((c) => dati(c)),
    assetto: M.assetto(carichi),
    coperte: carichi.map((c) => c.max === 0 && !c.minuti),
    marchi, scelto, oggi: giorni.indexOf(adesso),
    testi: giorni.map((g) => M.formato(g, { weekday: 'short' }).toUpperCase() + ' ' + M.formato(g, { day: 'numeric' })),
  });
  [...$('#cartellini').children].forEach((e, i) => {
    e.replaceChildren(M.formato(giorni[i], { weekday: "short" }).toUpperCase(), crea("span", {}, " " + M.formato(giorni[i], { day: "numeric" })));
    e.className = marchi[i] === 'no' ? 'no' : carichi[i].minuti > carichi[i].max ? 'oltre' : giorni[i] === adesso ? 'oggi' : '';
  });
  misura();
}

// ---------- Scheda del giorno
function apriGiorno(g) {
  aggiornaOggi(); aperto = g; disegnaGiorno(); $('#giorno').showModal();
  scena?.guarda(M.distanza(lun, g));
}
function disegnaGiorno() {
  const g = aperto, lista = M.inGiorno(stato, g, adesso);
  const min = M.minutiDaFare(stato, g, adesso), max = M.limite(stato, g);
  $('#t-giorno').textContent = maiuscola(giornoLungo(g));
  $('#g-somma').textContent = min > max ? `${min} minuti su ${max}. Sposta qualcosa in un altro giorno per raddrizzare la nave.`
    : min ? `${min} minuti da fare su ${max}.` : lista.length ? "Tutto sbarcato: qui hai finito." : max ? 'Stiva vuota: è tempo libero, oppure spazio per anticipare.' : 'Giorno di riposo.';
  $('#g-somma').className = 'somma' + (min > max ? ' oltre' : '');
  const daFare = lista.filter((c) => !c.fatto), scala = Math.max(165, min);
  $('#g-carico').className = min > max ? 'oltre' : '';
  $('#g-carico').replaceChildren(
    ...daFare.map((c) => crea('span', { stile: { '--c': M.materia(c.materia).colore, width: c.minuti / scala * 100 + '%' } }, M.materia(c.materia).sigla)),
    crea('i', { stile: { left: max / scala * 100 + '%' } }));
  $('#g-lista').replaceChildren(...lista.map((c) => crea('div', { className: 'voce' + (c.fatto ? ' fatto' : ''), stile: { '--c': M.materia(c.materia).colore } },
    crea('b', { className: 'targa' }, M.materia(c.materia).sigla),
    crea('p', {}, crea('strong', {}, titolo(c)), `${M.materia(c.materia).nome}, ${c.minuti} minuti, per ${giornoBreve(c.consegna)}`),
    crea('div', {},
      crea('button', { className: c.fatto ? '' : 'forte', onclick: () => { if (doppio('fatto' + c.id)) return; segna('fatto' + c.id); c.fatto = !c.fatto; salva(); if (c.fatto) avvisa('Sbarcato. Un container in meno.'); } }, c.fatto ? 'Rimetti a bordo' : 'Fatto'),
      ...(c.fatto ? [] : [crea('button', { onclick: () => scegli(c.id) }, 'Sposta')]),
      crea('button', { onclick: () => { $('#giorno').close(); apriModulo(c); } }, 'Modifica')))));
  $('#g-limite').replaceChildren(...[0, 30, 60, 90, 120, 150].map((v) =>
    opzione('limite', v, v ? `${v} min` : 'Riposo', v === max, () => { stato.limiti[g] = v; salva(); $(`#g-limite input[value="${v}"]`).focus(); })));
}
function opzione(nome, valore, testo, attivo, cambia, colore) {
  const i = crea('input', { type: 'radio', name: nome, value: valore, checked: attivo, onchange: cambia });
  return crea('label', { stile: colore ? { '--c': colore } : {} }, i, crea('span', {}, testo));
}

// ---------- Modulo del compito
const valore = (n) => $(`#modulo input[name="${n}"]:checked`)?.value;
function apriModulo(c = null) {
  aggiornaOggi();
  inModifica = c;
  $('#t-modulo').textContent = c ? 'Modifica compito' : 'Nuovo compito';
  $('#f-salva').textContent = c ? 'Salva' : 'Metti sulla chiatta';
  $('#f-elimina').hidden = !c;
  $('#f-elimina').style.display = c ? '' : 'none';
  $('#f-elimina').textContent = c?.parti > 1 ? 'Elimina questo pezzo' : 'Elimina';
  $('#f-errore').textContent = '';
  $('#f-testo').value = c?.testo || '';
  $('#f-materie').replaceChildren(...M.MATERIE.map((m) => opzione('materia', m.id, m.nome, c?.materia === m.id, null, m.colore)));
  const giorni = Array.from({ length: 8 }, (_, i) => M.piu(adesso, i + 1));
  $('#f-giorni').replaceChildren(...giorni.map((g, i) =>
    opzione('consegna', g, i ? M.formato(g, { weekday: 'short', day: 'numeric' }) : 'domani', c?.consegna === g, () => { $('#f-data').value = ''; })));
  $('#f-data').min = c && c.consegna < adesso ? c.consegna : adesso;
  $('#f-data').value = c && !giorni.includes(c.consegna) ? c.consegna : '';
  const nomi = { 15: '15 min', 30: '30 min', 60: '1 ora', 90: '1 ora e mezza', 120: '2 ore', 180: '3 ore' };
  $('#f-tempo').replaceChildren(...M.TAGLI.filter((t) => !c || t.pezzi.length === 1)
    .map((t) => opzione('minuti', t.totale, nomi[t.totale], c?.minuti === t.totale, notaTempo)));
  notaTempo();
  $('#modulo').showModal();
}
function notaTempo() {
  const t = M.TAGLI.find((x) => x.totale === +valore('minuti'));
  $('#f-nota').textContent = t && t.pezzi.length > 1 ? `Diventa ${t.pezzi.length} container da ${t.pezzi[0]} minuti, da mettere in giorni diversi.` : '';
}
$('#f-data').addEventListener('input', () => { const r = $('#modulo input[name="consegna"]:checked'); if (r) r.checked = false; });
$('#modulo form').addEventListener('submit', (e) => {
  e.preventDefault(); aggiornaOggi();
  const dati = { materia: valore('materia'), testo: $('#f-testo').value.trim(), consegna: $('#f-data').value || valore('consegna'), minuti: +valore('minuti') };
  const manca = !dati.materia ? 'Scegli la materia.' : !dati.testo ? 'Scrivi che cosa devi fare.' : !dati.consegna ? 'Scegli per quando è.'
    : dati.consegna < adesso && dati.consegna !== inModifica?.consegna ? 'La data di consegna è già passata: scegline un’altra.' : !dati.minuti ? 'Scegli quanto tempo ci vuole.' : '';
  $('#f-errore').textContent = manca;
  if (manca) return;
  if (inModifica) {
    for (const c of stato.compiti.filter((x) => x.gruppo === inModifica.gruppo)) {
      Object.assign(c, { materia: dati.materia, testo: dati.testo, consegna: dati.consegna });
      if (c.giorno && !c.fatto && c.consegna > adesso && c.giorno >= c.consegna) c.giorno = null;
    }
    // Un'altra scheda può aver salvato nel frattempo: si cerca il compito di adesso, non quello di quando si è aperto il modulo.
    const c = compito(inModifica.id);
    if (c) c.minuti = dati.minuti;
    else stato.compiti.push({ ...inModifica, ...dati, giorno: null, fatto: false });
  } else {
    const nuovi = M.nuoviCompiti(dati);
    stato.compiti.push(...nuovi);
    scelto = nuovi[0].id;
  }
  $('#modulo').close(); salva();
});
$('#f-elimina').addEventListener('click', () => {
  const posto = stato.compiti.findIndex((c) => c.id === inModifica.id), [tolto] = posto < 0 ? [] : stato.compiti.splice(posto, 1);
  scelto = null; $('#modulo').close(); salva();
  avvisa('Compito eliminato.', tolto && (() => {
    if (!compito(tolto.id)) stato.compiti.splice(posto, 0, tolto);
    salva(); avvisa('Il compito è tornato al suo posto.');
  }));
});

function esempio() {
  const metti = (materia, testo, fra, minuti, giorni = []) => {
    const n = M.nuoviCompiti({ materia, testo, consegna: M.piu(adesso, fra), minuti });
    n.forEach((c, i) => { if (giorni[i] !== undefined) c.giorno = M.piu(adesso, giorni[i]); });
    stato.compiti.push(...n);
  };
  metti('mat', 'Esercizi pagina 42', 2, 30, [0]);
  metti('ing', 'Ripassare i verbi', 3, 15, [0]);
  metti('ita', 'Tema: un viaggio', 4, 60, [1]);
  metti('geo', 'Cartina muta dell’Europa', 4, 30, [2]);
  metti('sto', 'Verifica sul Medioevo', 7, 90, [2]);
  metti('sci', 'Scheda sul microscopio', 5, 30);
  salva();
  avvisa('Tre container aspettano sulla chiatta. Toccane uno, poi scegli il giorno.');
}

// ---------- Eventi
$('#nuovo').onclick = () => { scelto = null; apriModulo(); };
$('#indietro').onclick = () => { lun = M.piu(lun, -7); chiesto = null; disegna(); };
$('#avanti').onclick = () => { lun = M.piu(lun, 7); chiesto = null; disegna(); };
document.querySelectorAll('dialog').forEach((d) => {
  d.querySelector('.chiudi').onclick = () => d.close();
});
// Un tocco fuori chiude la scheda del giorno, non il modulo: lì si perderebbe ciò che è scritto.
{
  const d = $('#giorno'); let giuFuori = false;
  const fuori = (e) => { const r = d.getBoundingClientRect(); return e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
  d.addEventListener('pointerdown', (e) => { giuFuori = fuori(e); });
  d.addEventListener('click', (e) => { if (giuFuori && fuori(e)) d.close(); giuFuori = false; });
}
$('#giorno').addEventListener('close', () => { aperto = null; scena?.guarda(null); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && scelto && !document.querySelector('dialog[open]')) scegli(scelto); });

let trascinato = false;
$('#pannello').addEventListener('click', (e) => {
  if (trascinato) { trascinato = false; return; }
  const p = e.target.closest('.pezzo'), s = e.target.closest('.stiva');
  if (s && !scelto && doppio('stiva' + s.dataset.g)) return;
  if (p && (!scelto || !s || p.dataset.id === scelto)) {
    const c = compito(p.dataset.id);
    if (c.fatto) apriGiorno(c.giorno); else scegli(c.id);
  } else if (s) toccaStiva(s.dataset.g);
});
// Trascinamento solo col mouse: sul touch si tocca il container e poi la stiva.
$('#pannello').addEventListener('pointerdown', (e) => {
  const p = e.target.closest('.pezzo');
  trascinato = false;
  if (!p || e.pointerType !== 'mouse' || e.button || compito(p.dataset.id).fatto) return;
  const id = p.dataset.id, x0 = e.clientX, y0 = e.clientY;
  let ombra = null;
  const sotto = (ev) => document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.stiva,.chiatta');
  const muovi = (ev) => {
    if (!ombra) {
      if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 7) return;
      if (!compito(id)) { smetti(); return; }
      scelto = id; disegna();
      ombra = crea('div', { id: 'fantasma', className: 'pezzo', stile: { '--c': M.materia(compito(id).materia).colore } }, M.materia(compito(id).materia).sigla);
      document.body.append(ombra);
    }
    ombra.style.left = ev.clientX + 'px'; ombra.style.top = ev.clientY + 'px';
    const s = sotto(ev);
    document.querySelectorAll('.stiva,.chiatta').forEach((x) => x.classList.toggle('sopra', x === s));
  };
  const smetti = () => {
    removeEventListener('pointermove', muovi); removeEventListener('pointerup', fine); removeEventListener('pointercancel', fine); removeEventListener('keydown', esc, true);
    ombra?.remove(); $('.chiatta').classList.remove('sopra');
  };
  const dimentica = () => setTimeout(() => { trascinato = false; }, 0); // il rilascio non deve valere come clic
  const fine = (ev) => {
    smetti();
    if (!ombra) return;
    trascinato = true; dimentica();
    const s = ev.type === 'pointerup' && sotto(ev);
    if (!s || !compito(id)) { scelto = null; disegna(); } else if (s.dataset.g) carica(id, s.dataset.g); else scarica(id);
  };
  const esc = (ev) => {
    if (ev.key !== 'Escape' || !ombra) return;
    ev.preventDefault(); ev.stopPropagation(); smetti();
    trascinato = true; addEventListener('pointerup', dimentica, { once: true });
    scelto = null; disegna();
  };
  addEventListener('keydown', esc, true);
  addEventListener('pointermove', muovi); addEventListener('pointerup', fine); addEventListener('pointercancel', fine);
});

document.addEventListener('visibilitychange', () => { if (!document.hidden) aggiornaOggi(); });
setInterval(() => { if (!$('#fantasma')) aggiornaOggi(); }, 30000);
// Un'altra scheda può aver salvato.
addEventListener('storage', (e) => {
  if (e.key !== CHIAVE || !e.newValue) return;
  const letto = interpreta(e.newValue);
  if (!letto.scartati) { stato = letto.stato; disegna(); }
});

// ---------- Vista 3D
function misura() {
  if (!scena || vista === 'piano') return;
  if (vista === 'nave') { scena.spazio(0, 60); return; }
  const p = $('#pannello').getBoundingClientRect(), h = $('header').getBoundingClientRect();
  scena.spazio(h.bottom, innerHeight - p.top);
}
addEventListener('resize', () => { if (scritte !== `${innerWidth < 700}${innerWidth < 900}`) disegna(); else misura(); });
new ResizeObserver(misura).observe($('#pannello'));
const ritraccia = new ResizeObserver(() => { tracciaScafo(); tracciaChiatta(); });
ritraccia.observe($('#scafo')); ritraccia.observe($('.chiatta'));
document.fonts?.ready.then(() => { tracciaScafo(); tracciaChiatta(); });

// Con una rete debole un file può non arrivare: si riprova prima di rinunciare al 3D.
async function caricaScena() {
  for (let n = 0; ; n++) {
    try { return await import('./scena.js' + (n ? '?t=' + n : '')); }
    catch (e) { if (n === 3) throw e; await new Promise((r) => setTimeout(r, 500 * (n + 1))); }
  }
}
let creazione = null;
async function avviaScena() {
  const [{ creaScena }] = await Promise.all([caricaScena(), document.fonts.load('700 40px "Barlow Condensed"').catch(() => {})]);
  const { caricaFoto } = await import('./mare.js'); // già arrivato insieme alla scena, con i suoi nuovi tentativi
  // La foto del cielo ha qualche secondo per arrivare; se tarda, la nave parte lo stesso e il cielo cambia dopo.
  const attesaFoto = caricaFoto().catch((e) => { console.warn('Cielo fotografico non disponibile', e); return null; });
  const foto = await Promise.race([attesaFoto, new Promise((r) => setTimeout(r, 4000, null))]);
  $('#cartellini').replaceChildren(...Array.from({ length: 7 }, () => crea('div')));
  scena = creaScena($('#mare'), {
    foto, cartellini: [...$('#cartellini').children],
    // In «Solo nave» si guarda e basta: le scelte si fanno con il piano davanti.
    stiva: (i) => { if (vista !== 'nave') toccaStiva(M.piu(lun, i)); },
    container: (id) => { if (vista === 'nave') return; const c = compito(id); if (scelto && scelto !== id && !M.daSistemare(c, adesso)) carica(scelto, c.giorno); else scegli(id); },
    lento: () => { if (vista === 'alta') avvisa('Se la nave va a scatti, scegli in alto «Solo piano».'); },
  });
  if (!foto) attesaFoto.then((f) => f && scena.cielo(f));
}
async function cambiaVista(v, ricorda) {
  const richiesta = (cambiaVista.ultima = {});
  if (v !== 'piano' && !scena) {
    try { await (creazione ||= avviaScena()); } catch (err) {
      console.error(err); creazione = null;
      v = 'piano'; ricorda = false;
      avvisa('La nave 3D non parte su questo dispositivo. Il piano di carico funziona lo stesso.');
    }
    if (cambiaVista.ultima !== richiesta) return; // nel frattempo è stata scelta un'altra vista
  }
  const prima = vista;
  vista = v; $('#vista').value = v;
  if (ricorda) memoria.scrivi(CHIAVE + '-vista', v);
  document.body.classList.toggle('piano', v === 'piano');
  document.body.classList.toggle('solonave', v === 'nave');
  if (v === 'nave') { scelto = null; $('#torna').focus(); }
  if (prima === 'nave' && v !== 'nave') $('#vista').focus();
  if (prima !== v && (prima === 'nave' || v === 'nave')) scena?.guarda(null); // l'inquadratura riparte da capo
  scena?.attiva(v !== 'piano');
  disegna();
}
// «Solo nave» non si ricorda: riaprendo la pagina si ritrova sempre il piano.
$('#vista').onchange = (e) => cambiaVista(e.target.value, e.target.value !== 'nave');
$('#torna').onclick = () => cambiaVista('alta', true);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && vista === 'nave') cambiaVista('alta', true); });

disegna();
$('#non-salva').hidden = memoria.scrivi(CHIAVE + '-prova', '1');
if (scartati) avvisa(stato.compiti.length ? 'Una parte dei dati salvati era rovinata. Controlla che ci siano tutti i compiti.' : 'I dati salvati erano rovinati e non si possono leggere. Riscrivi i compiti.');
const salvata = memoria.leggi(CHIAVE + '-vista');
cambiaVista(salvata === 'piano' ? 'piano' : 'alta', false);
