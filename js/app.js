import * as M from './modello.js';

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

let stato = M.statoVuoto();
try {
  const d = JSON.parse(memoria.leggi(CHIAVE));
  if (d && Array.isArray(d.compiti)) stato = { ...stato, ...d };
} catch { /* dati illeggibili: si parte da una nave vuota */ }

let adesso = M.oggi();
let lun = M.lunedi(adesso);
let scelto = null, aperto = null, inModifica = null, scena = null, vista = 'piano', erroreSalva = false;

const compito = (id) => stato.compiti.find((c) => c.id === id);
const giornoLungo = (g) => M.formato(g, { weekday: 'long', day: 'numeric', month: 'long' });
const giornoBreve = (g) => M.formato(g, { weekday: 'long', day: 'numeric' });
const maiuscola = (t) => t[0].toUpperCase() + t.slice(1);
const titolo = (c) => c.testo + (c.parti > 1 ? ` (${c.parte} di ${c.parti})` : '');
const inAttesa = () => stato.compiti.filter((c) => M.daSistemare(c, adesso))
  .sort((a, b) => a.consegna.localeCompare(b.consegna) || a.parte - b.parte);

let timer;
function avvisa(testo) {
  const a = $('#avviso');
  a.textContent = testo; a.classList.add('si');
  clearTimeout(timer); timer = setTimeout(() => a.classList.remove('si'), 4500);
}
function salva() {
  if (!memoria.scrivi(CHIAVE, JSON.stringify(stato)) && !erroreSalva) {
    erroreSalva = true;
    avvisa('Questo browser non salva i dati: chiudendo la pagina perderai il carico.');
  }
  disegna();
}

// ---------- Azioni
function carica(id, g) {
  const c = compito(id);
  const tipo = M.imbarco(c, g, adesso);
  if (tipo === 'no') {
    avvisa(g < adesso ? 'Questo giorno è già passato.' : `Va consegnato ${giornoBreve(c.consegna)}: scegli un giorno prima.`);
    return;
  }
  c.giorno = g; scelto = null;
  const tot = M.minutiDaFare(stato, g, adesso), max = M.limite(stato, g);
  const margine = M.distanza(g, c.consegna);
  salva();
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
function toccaStiva(g) {
  if (scelto) carica(scelto, g); else apriGiorno(g);
}

// ---------- Disegno
function bottonePezzo(c, breve) {
  const m = M.materia(c.materia);
  const b = crea('button', {
    className: 'pezzo' + (c.id === scelto ? ' scelto' : '') + (c.fatto ? ' fatto' : ''),
    title: `${m.nome}: ${titolo(c)}`, stile: { '--c': m.colore, '--m': c.minuti }, dati: { id: c.id },
  }, m.sigla);
  b.setAttribute('aria-label', `${m.nome}, ${titolo(c)}, ${c.minuti} minuti, per ${giornoLungo(c.consegna)}${c.fatto ? ', fatto' : ''}`);
  b.setAttribute('aria-pressed', c.id === scelto);
  if (!breve) b.append(crea('span', {}, `${c.consegna < adesso ? "scaduto" : 'per ' + M.formato(c.consegna, { weekday: 'short', day: 'numeric' })}: ${titolo(c)}`));
  return b;
}

function disegna() {
  // Un ridisegno non deve far perdere la posizione a chi usa la tastiera.
  const f = document.activeElement, id = f?.dataset?.id, capo = f?.closest?.('.capo') && f.parentNode.dataset.g;
  const giorni = M.settimana(lun);
  const attesa = inAttesa();
  const sel = scelto && compito(scelto);
  if (!sel) scelto = null;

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
      crea('button', { onclick: () => apriModulo(sel) }, 'Modifica'),
      crea('button', { onclick: () => scegli(sel.id) }, 'Annulla'));
  } else if (!stato.compiti.length) {
    guida.replaceChildren(
      crea('p', {}, 'La nave è vuota. Scrivi i compiti che hai, poi scegli tu in quale giorno farli.'),
      crea('button', { onclick: esempio }, 'Prova con un esempio'));
  } else guida.replaceChildren();

  const cons = sel ? M.consiglio(stato, sel, giorni, adesso) : null;
  const marchi = [], stretto = innerWidth < 700;
  document.body.classList.toggle("sceglie", !!sel);
  $('#stive').replaceChildren(...giorni.map((g) => {
    const lista = M.inGiorno(stato, g, adesso);
    const min = M.minutiDaFare(stato, g, adesso), max = M.limite(stato, g);
    const tipo = sel ? M.imbarco(sel, g, adesso) : '';
    const marchio = sel && g === cons ? 'consigliato' : tipo === 'ritardo' ? 'ok' : tipo;
    marchi.push(marchio);
    const oltre = min > max;
    let piede = max === 0 && !min ? 'riposo' : `${min} / ${max}`;
    if (marchio === "consigliato") piede = stretto ? "migliore" : "consigliato";
    else if (marchio === "ultimo") piede = stretto ? "ultimo" : "ultimo imbarco";
    else if (marchio === "ok" && !stretto) piede = "libero: " + Math.max(0, max - min);
    const capo = crea('button', { className: 'capo' }, crea('b', {}, M.formato(g, { weekday: 'short' })), crea('br'), M.formato(g, { day: 'numeric' }));
    capo.setAttribute('aria-label', `${giornoLungo(g)}, ${min} minuti su ${max}${marchio && marchio !== 'no' ? ', ' + piede : ''}${tipo === 'no' ? ', non disponibile' : ''}`);
    return crea('div', {
      className: ['stiva', g === adesso && 'oggi', g < adesso && 'passato', oltre && !sel && 'oltre', marchio].filter(Boolean).join(' '),
      dati: { g },
    }, capo,
    crea('div', { className: 'vano' },
      ...[...lista].sort((a, b) => a.fatto - b.fatto || b.minuti - a.minuti).map((c) => bottonePezzo(c, true)),
      crea('div', { className: 'linea', stile: { '--l': Math.min(max, 162) } })),
    crea('div', { className: 'piede' }, piede));
  }));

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
  aperto = g; disegnaGiorno(); $('#giorno').showModal();
  scena?.guarda(M.distanza(lun, g));
}
function disegnaGiorno() {
  const g = aperto, lista = M.inGiorno(stato, g, adesso);
  const min = M.minutiDaFare(stato, g, adesso), max = M.limite(stato, g);
  $('#t-giorno').textContent = maiuscola(giornoLungo(g));
  $('#g-somma').textContent = min > max ? `${min} minuti su ${max}. Sposta qualcosa in un altro giorno per raddrizzare la nave.`
    : min ? `${min} minuti da fare su ${max}.` : lista.length ? "Tutto sbarcato: qui hai finito." : max ? 'Stiva vuota: è tempo libero, oppure spazio per anticipare.' : 'Giorno di riposo.';
  $('#g-somma').className = 'somma' + (min > max ? ' oltre' : '');
  $('#g-lista').replaceChildren(...lista.map((c) => crea('div', { className: 'voce' + (c.fatto ? ' fatto' : ''), stile: { '--c': M.materia(c.materia).colore } },
    crea('p', {}, crea('strong', {}, titolo(c)), `${M.materia(c.materia).nome}, ${c.minuti} minuti, per ${giornoBreve(c.consegna)}`),
    crea('div', {},
      crea('button', { className: c.fatto ? '' : 'forte', onclick: () => { c.fatto = !c.fatto; salva(); if (c.fatto) avvisa('Sbarcato. Un container in meno.'); } }, c.fatto ? 'Rimetti a bordo' : 'Fatto'),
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
  e.preventDefault();
  const dati = { materia: valore('materia'), testo: $('#f-testo').value.trim(), consegna: $('#f-data').value || valore('consegna'), minuti: +valore('minuti') };
  const manca = !dati.materia ? 'Scegli la materia.' : !dati.testo ? 'Scrivi che cosa devi fare.' : !dati.consegna ? 'Scegli per quando è.' : !dati.minuti ? 'Scegli quanto tempo ci vuole.' : '';
  $('#f-errore').textContent = manca;
  if (manca) { $('#f-errore').scrollIntoView({ block: 'nearest' }); return; }
  if (inModifica) {
    for (const c of stato.compiti.filter((x) => x.gruppo === inModifica.gruppo)) {
      Object.assign(c, { materia: dati.materia, testo: dati.testo, consegna: dati.consegna });
      if (c.giorno && !c.fatto && c.consegna > adesso && c.giorno >= c.consegna) c.giorno = null;
    }
    inModifica.minuti = dati.minuti;
  } else {
    const nuovi = M.nuoviCompiti(dati);
    stato.compiti.push(...nuovi);
    scelto = nuovi[0].id;
  }
  $('#modulo').close(); salva();
});
$('#f-elimina').addEventListener('click', () => {
  stato.compiti = stato.compiti.filter((c) => c.id !== inModifica.id);
  scelto = null; $('#modulo').close(); salva(); avvisa('Compito eliminato.');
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
$('#indietro').onclick = () => { lun = M.piu(lun, -7); disegna(); };
$('#avanti').onclick = () => { lun = M.piu(lun, 7); disegna(); };
document.querySelectorAll('dialog').forEach((d) => {
  d.querySelector('.chiudi').onclick = () => d.close();
  d.addEventListener('click', (e) => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
});
$('#giorno').addEventListener('close', () => { aperto = null; scena?.guarda(null); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && scelto && !document.querySelector('dialog[open]')) scegli(scelto); });

let trascinato = false;
$('#pannello').addEventListener('click', (e) => {
  if (trascinato) { trascinato = false; return; }
  const p = e.target.closest('.pezzo'), s = e.target.closest('.stiva');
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
  const sotto = (ev) => document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.stiva');
  const muovi = (ev) => {
    if (!ombra) {
      if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 7) return;
      scelto = id; disegna();
      ombra = crea('div', { id: 'fantasma', className: 'pezzo', stile: { '--c': M.materia(compito(id).materia).colore } }, M.materia(compito(id).materia).sigla);
      document.body.append(ombra);
    }
    ombra.style.left = ev.clientX + 'px'; ombra.style.top = ev.clientY + 'px';
    const s = sotto(ev);
    document.querySelectorAll('.stiva').forEach((x) => x.classList.toggle('sopra', x === s));
  };
  const fine = (ev) => {
    removeEventListener('pointermove', muovi); removeEventListener('pointerup', fine); removeEventListener('pointercancel', fine);
    if (!ombra) return;
    ombra.remove(); trascinato = true; setTimeout(() => { trascinato = false; }, 0);
    const s = ev.type === 'pointerup' && sotto(ev);
    if (s) carica(id, s.dataset.g); else { scelto = null; disegna(); }
  };
  addEventListener('pointermove', muovi); addEventListener('pointerup', fine); addEventListener('pointercancel', fine);
});

// La giornata può cambiare con la pagina aperta; un'altra scheda può aver salvato.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && M.oggi() !== adesso) { adesso = M.oggi(); if (lun < M.lunedi(adesso)) lun = M.lunedi(adesso); disegna(); }
});
addEventListener('storage', (e) => {
  if (e.key !== CHIAVE || !e.newValue) return;
  try { stato = { ...M.statoVuoto(), ...JSON.parse(e.newValue) }; disegna(); } catch { /* ignora */ }
});

// ---------- Vista 3D
function misura() {
  if (!scena || vista === 'piano') return;
  const p = $('#pannello').getBoundingClientRect(), h = $('header').getBoundingClientRect();
  scena.spazio(h.bottom, innerHeight - p.top);
}
addEventListener('resize', misura);
new ResizeObserver(misura).observe($('#pannello'));

// Con una rete debole un file può non arrivare: si riprova prima di rinunciare al 3D.
async function caricaScena() {
  for (let n = 0; ; n++) {
    try { return await import('./scena.js' + (n ? '?t=' + n : '')); }
    catch (e) { if (n === 3) throw e; await new Promise((r) => setTimeout(r, 500 * (n + 1))); }
  }
}
let creazione = null;
async function avviaScena(v) {
  const [{ creaScena }, { caricaFoto }] = await Promise.all([caricaScena(), import('./mare.js'), document.fonts.load('700 40px "Barlow Condensed"').catch(() => {})]);
  // La foto del cielo ha qualche secondo per arrivare; se tarda, la nave parte lo stesso e il cielo cambia dopo.
  const attesaFoto = caricaFoto(v === 'alta').catch((e) => { console.warn('Cielo fotografico non disponibile', e); return null; });
  const foto = await Promise.race([attesaFoto, new Promise((r) => setTimeout(r, 4000, null))]);
  $('#cartellini').replaceChildren(...Array.from({ length: 7 }, () => crea('div')));
  scena = creaScena($('#mare'), {
    qualita: v, foto, cartellini: [...$('#cartellini').children],
    stiva: (i) => toccaStiva(M.piu(lun, i)),
    container: (id) => { const c = compito(id); if (scelto && scelto !== id && !M.daSistemare(c, adesso)) carica(scelto, c.giorno); else scegli(id); },
    lento: () => { if (vista === 'alta') { cambiaVista('leggera', true); avvisa('Ho alleggerito la grafica per renderla più fluida.'); } },
  });
  if (!foto) attesaFoto.then((f) => f && scena.cielo(f));
}
async function cambiaVista(v, ricorda) {
  const richiesta = (cambiaVista.ultima = {});
  if (v !== 'piano' && !scena) {
    try { await (creazione ||= avviaScena(v)); } catch (err) {
      console.error(err); creazione = null;
      v = 'piano'; ricorda = false;
      avvisa('La nave 3D non parte su questo dispositivo. Il piano di carico funziona lo stesso.');
    }
    if (cambiaVista.ultima !== richiesta) return; // nel frattempo è stata scelta un'altra vista
  }
  vista = v; $('#vista').value = v;
  if (ricorda) memoria.scrivi(CHIAVE + '-vista', v);
  document.body.classList.toggle('piano', v === 'piano');
  scena?.qualita(v);
  disegna();
}
$('#vista').onchange = (e) => cambiaVista(e.target.value, true);

disegna();
const salvata = memoria.leggi(CHIAVE + '-vista');
cambiaVista(['alta', 'leggera', 'piano'].includes(salvata) ? salvata : matchMedia('(pointer:coarse)').matches ? 'leggera' : 'alta', false);
