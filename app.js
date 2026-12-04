'use strict';
const $ = s => document.querySelector(s);
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const OFF = { REPOS: 'Repos', WE: 'Week-end', RTT: 'RTT', RECUP: 'Récup', CONGE: 'Congé', MALADIE: 'Maladie', FORMATION: 'Formation', SS: 'Sans solde', ANC: 'Ancienneté', PC: 'Petit chômage', PATERNITE: 'Paternité', AT: 'Accident travail', AJ: 'Absence justifiée', RJ: 'Récup férié', CS: 'Congé syndical', RS: 'Récup syndicale', FS: 'Form. syndicale', MS: 'Mission syndicale', T03: '4/5 (non presté)' };
const SHORT = { REPOS: 'R', WE: 'WE', RTT: 'RTT', RECUP: 'Réc', CONGE: 'CG', MALADIE: 'M', FORMATION: 'For', SS: 'SS', ANC: 'ANC', PC: 'PC', PATERNITE: 'Pat', AT: 'AT', AJ: 'AJ', RJ: 'RJ', CS: 'CS', RS: 'RS', FS: 'FS', MS: 'MS', T03: 'T03' };
// Codes de la fiche salaires (en plus de Congé, Maladie, Formation, RTT, Récup).
const PAY_CODES = ['SS', 'ANC', 'PC', 'PATERNITE', 'AT', 'AJ', 'RJ', 'CS', 'RS', 'FS', 'MS', 'T03'];

let month = (() => {
  try { const m = localStorage.getItem('month'); if (/^\d{4}-\d{2}$/.test(m)) return m; } catch {}
  const d = new Date(); d.setMonth(d.getMonth() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
})();
let data = null;

// Version web : le planning tourne dans la page (window.planningBackend) ; sinon, serveur local.
const backend = window.planningBackend || null;
// Page Lintel (lintel.html / app.lintel.be/lintel) : seulement le tableau de bord Lintel, pas le planning.
const LINTEL_ONLY = !!window.LINTEL_ONLY;
// Adresse du planning (pour ouvrir l'outil d'un client depuis Lintel).
const toolBase = () => location.origin + location.pathname.replace(/lintel(\.html)?\/?$/, '').replace(/index\.html$/, '');
const ON_LINTEL = /(^|\.)lintel\.be$/.test(location.hostname);
// Tableau de bord Lintel : la racine de app.lintel.be (ailleurs : /lintel).
const lintelUrl = () => ON_LINTEL ? location.origin + '/' : toolBase() + 'lintel';
// Outil d'un client : app.lintel.be/<son adresse> (ailleurs : la racine de l'outil).
const clientUrl = slug => ON_LINTEL ? location.origin + '/' + (slug || 'espace') : toolBase();
async function call(path, body, q = {}) {
  if (backend) return (await backend.handle(body ? 'POST' : 'GET', path, q, body || {})).json;
  const qs = new URLSearchParams(q).toString();
  const r = await fetch(path + (qs ? '?' + qs : ''), body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {});
  return r.json();
}
async function api(path, body) {
  const j = await call(path, body ? { month, ...body } : null, body ? {} : { month });
  if (j.needLogin) { showLogin(); throw new Error(j.error); }
  if (j.error) { toast(j.error); throw new Error(j.error); }
  data = j; render(); return j;
}
// Appels de connexion : ne redessinent pas le planning.
async function authCall(path, body) {
  const j = await call(path, body);
  if (j.error) throw new Error(j.error);
  return j;
}
function toast(msg, onOpen) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  // Message d'une alerte : un appui ouvre la page concernée.
  t.classList.toggle('toast-link', !!onOpen); t.onclick = onOpen ? () => { t.hidden = true; onOpen(); } : null;
  if (onOpen) { const go = document.createElement('b'); go.className = 'toast-go'; go.textContent = 'Voir'; t.appendChild(go); }
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, onOpen ? 7000 : 3500);
}
const addMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
const fmtDate = d => `${d.slice(8)}/${d.slice(5, 7)}`;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ----- Icônes dessinées à la place des émojis (refonte Lintel Pro, 03/12/2026) -----
// Les textes du code et des données gardent leurs émojis (ex. le ⚽ des horaires foot, comparé ailleurs) ;
// seul l'affichage les remplace par une icône au trait, comme celles du menu. Un émoji inconnu reste tel quel.
const ICON_PATHS = {
  ball: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5l4 2.9-1.5 4.7h-5L8 10.4z"/><path d="M12 3v4.5M16 10.4l4.3-1.2M14.5 15.1l2.6 3.8M9.5 15.1l-2.6 3.8M8 10.4L3.7 9.2"/>',
  warn: '<path d="M12 3.5L2.5 20h19z"/><path d="M12 10v4.5M12 17.2v.1"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  up: '<path d="M7 11v9H4v-9zM7 11l4-7.5c1.3 0 2.2 1 2 2.3L12.4 10H19a2 2 0 0 1 2 2.3l-1.2 6A2 2 0 0 1 17.8 20H7"/>',
  down: '<path d="M7 13V4H4v9zM7 13l4 7.5c1.3 0 2.2-1 2-2.3l-.6-4.2H19a2 2 0 0 0 2-2.3l-1.2-6A2 2 0 0 0 17.8 4H7"/>',
  file: '<path d="M6 3h8.5L19 7.5V21H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 16l-5-5-8.5 8.5"/>',
  camera: '<path d="M4 7.5h3.5L9 5h6l1.5 2.5H20v11.5H4z"/><circle cx="12" cy="13" r="3.5"/>',
  mail: '<rect x="3" y="5.5" width="18" height="13" rx="2"/><path d="M3.5 7l8.5 6 8.5-6"/>',
  clip: '<path d="M20 11.5l-8 8a5 5 0 0 1-7-7l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7L9.7 17.2a1.7 1.7 0 0 1-2.4-2.4L15 7"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15.5l.8 2 2 .7-2 .8-.8 2-.7-2-2-.8 2-.7z"/>',
  folder: '<path d="M3.5 6.5h6l2 2.5h9v10H3.5z"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  pin: '<path d="M12 21s-6.5-6.2-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 14.8 12 21 12 21z"/><circle cx="12" cy="9.8" r="2.3"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  unlock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 7.7-1.5"/>',
  cup: '<path d="M4.5 8.5h12v5.5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5z"/><path d="M16.5 10h1.5a2.5 2.5 0 0 1 0 5h-1.6M8 3.5v2.5M12 3.5v2.5"/>',
  smile: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14.2c.9 1.3 2.1 2 3.5 2s2.6-.7 3.5-2M9.2 9.6v.1M14.8 9.6v.1"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2H4.5z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  bag: '<path d="M5 8h14l-1 12.5H6z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/>',
  flag: '<path d="M5.5 21V4M5.5 4.5h11l-2 4 2 4h-11"/>',
  printer: '<path d="M7 9V3.5h10V9M7 17.5H4.5V9h15v8.5H17"/><path d="M7 14h10v6.5H7z"/>',
  ban: '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>',
  pen: '<path d="M4 20l1-4.5L15.5 5l3.5 3.5L8.5 19z"/><path d="M13.5 7l3.5 3.5"/>',
  chat: '<path d="M4 5.5h16v10.5H10l-4.5 3.5V16H4z"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
  repeat: '<path d="M4 11V9.5A3.5 3.5 0 0 1 7.5 6H19l-3-3M20 13v1.5a3.5 3.5 0 0 1-3.5 3.5H5l3 3"/>',
  undo: '<path d="M9 5L4.5 9.5 9 14"/><path d="M4.5 9.5H15a5 5 0 0 1 0 10h-3"/>',
  note: '<path d="M5 3.5h14v17H5z"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/>',
  download: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M4.5 19.5h15"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>',
  phone: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.2"/><path d="M11 18h2"/>',
  tool: '<path d="M14.5 6.5a4 4 0 0 1 5-5l-2.6 2.6.5 2.5 2.5.5 2.6-2.6a4 4 0 0 1-5 5L8.6 20.4a2 2 0 0 1-2.8-2.8z"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.8c1.8.7 3 2.5 3.5 5.2"/>',
  megaphone: '<path d="M4 10v4h3l6 4V6L7 10z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/>',
  check: '<rect x="4" y="4" width="16" height="16" rx="2.5"/><path d="M8 12.2l2.8 2.8L16.5 9"/>',
  car: '<path d="M4 16.5V12l2-5h12l2 5v4.5z"/><path d="M4 12h16M7 16.5V19M17 16.5V19"/><circle cx="8" cy="14.2" r=".6"/><circle cx="16" cy="14.2" r=".6"/>',
  speech: '<circle cx="9" cy="8" r="3.5"/><path d="M3 20c.7-3.4 3-5.3 6-5.3s5.3 1.9 6 5.3M16.5 6.5c1 .8 1.5 1.9 1.5 3s-.5 2.2-1.5 3M19 4.5c1.5 1.3 2.3 3.1 2.3 5s-.8 3.7-2.3 5"/>',
  key: '<circle cx="8" cy="15" r="4.5"/><path d="M11.2 11.8L20 3M16.5 6.5L19 9M14.5 8.5l2 2"/>',
  shield: '<path d="M12 3l7.5 3v5.5c0 4.5-3.2 8-7.5 9.5-4.3-1.5-7.5-5-7.5-9.5V6z"/>',
  broom: '<path d="M14.5 3l-4 8M7 11h7l2 10H5z"/><path d="M9 15v6M12 15v6"/>',
  thermo: '<path d="M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0z"/><path d="M12 9v7"/>',
  print: '<path d="M7 9V3.5h10V9M7 17.5H4.5V9h15v8.5H17"/><path d="M7 14h10v6.5H7z"/>',
  book: '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z"/><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19"/>',
  receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  inbox: '<path d="M3.5 13.5l2.5-8h12l2.5 8V19h-17z"/><path d="M3.5 13.5H9l1 2h4l1-2h5.5"/>',
  box: '<path d="M3.5 7.5L12 3l8.5 4.5v9L12 21l-8.5-4.5z"/><path d="M3.5 7.5L12 12l8.5-4.5M12 12v9"/>',
  truck: '<path d="M2.5 6h11v10h-11zM13.5 9.5h4l3 3.5v3h-7"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
};
const EMOJI_ICON = {
  '⚽': 'ball', '⚠': 'warn', '⏱': 'clock', '⏰': 'clock', '🕐': 'clock', '👍': 'up', '👎': 'down', '📄': 'file', '🧾': 'receipt', '📋': 'file', '📑': 'file',
  '🖼': 'image', '📷': 'camera', '✉': 'mail', '📧': 'mail', '📨': 'inbox', '📎': 'clip', '✨': 'spark', '🗂': 'folder', '📁': 'folder', '🗓': 'calendar', '📅': 'calendar',
  '📍': 'pin', '🔒': 'lock', '🔓': 'unlock', '☕': 'cup', '🙂': 'smile', '🔔': 'bell', '👁': 'eye', '🛍': 'bag', '🎉': 'flag', '🖨': 'printer', '🚫': 'ban',
  '✍': 'pen', '✏': 'pen', '💬': 'chat', '🎤': 'mic', '🔁': 'repeat', '↩': 'undo', '📝': 'note', '⬇': 'download', '🔗': 'link', '🗑': 'trash', '⚙': 'gear',
  '📱': 'phone', '📲': 'phone', '🛠': 'tool', '🔧': 'tool', '👥': 'users', '📣': 'megaphone', '☑': 'check', '✅': 'check', '🚗': 'car', '🗣': 'speech', '🔑': 'key',
  '🚓': 'shield', '🧹': 'broom', '🤒': 'thermo', '📓': 'book', '📌': 'pin', '🖍': 'pen', '📦': 'box', '🚚': 'truck', '👋': '',
};
const EMOJI_RE = /(\p{Extended_Pictographic})\uFE0F?/u;
const EMOJI_RE_G = /(\p{Extended_Pictographic})\uFE0F?\s?/gu;
(function iconSprite() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true'); svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  svg.innerHTML = Object.entries(ICON_PATHS).map(([k, p]) => `<symbol id="i-${k}" viewBox="0 0 24 24">${p}</symbol>`).join('');
  document.body.prepend(svg);
})();
// Remplace dans un morceau de page les émojis connus par une icône (texte seulement, jamais dans un champ ou l'éditeur de Note).
function iconize(root) {
  if (!root || (root.nodeType !== 1 && root.nodeType !== 3)) return;
  const nodes = [];
  if (root.nodeType === 3) nodes.push(root);
  else {
    if (root.closest && root.closest('textarea, input, [contenteditable="true"], .nt-editor, script, style')) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => EMOJI_RE.test(n.data) && !(n.parentElement && n.parentElement.closest('textarea, [contenteditable="true"], .nt-editor, script, style, option, title')) ? 1 : 3 });
    for (let n; (n = w.nextNode());) nodes.push(n);
  }
  for (const n of nodes) {
    if (!n.parentNode || !EMOJI_RE.test(n.data) || (n.parentElement && n.parentElement.closest('textarea, [contenteditable="true"], .nt-editor, option'))) continue;
    let changed = false;
    const html = esc(n.data).replace(EMOJI_RE_G, (m, e) => {
      const name = EMOJI_ICON[e]; if (name === undefined) return m;
      changed = true; return name ? `<svg class="i" aria-hidden="true"><use href="#i-${name}"/></svg>${/\s$/.test(m) ? ' ' : ''}` : '';
    });
    if (!changed) continue;
    const span = document.createElement('span'); span.className = 'i-wrap'; span.innerHTML = html;
    n.parentNode.replaceChild(span, n);
  }
}
iconize(document.body);
new MutationObserver(muts => { for (const m of muts) for (const n of m.addedNodes) iconize(n); }).observe(document.body, { childList: true, subtree: true });

// Couleur d'une case : le chef terrain a sa propre couleur, quel que soit son horaire.
const shiftCls = (c, isChef) => c.kind === 'off' ? c.code : isChef ? 'CHEF' : c.shift;
// Durée d'un horaire « 8-16 », « 16-00 »… (affichée sous l'horaire dans le nouveau thème).
const shiftDur = label => { const m = String(label || '').match(/(\d{1,2})\s*-\s*(\d{1,2})/); if (!m) return ''; const h = ((Number(m[2]) || 24) - Number(m[1]) + 24) % 24; return h ? h + 'h' : ''; };
// Initiales pour l'avatar (nouveau thème).
const initials = name => String(name || '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
// « 8-16 » → « 08:00 – 16:00 » (vue semaine).
const fullTimes = label => innerWidth < 700 ? String(label || '') : String(label || '').replace(/(\d{1,2})\s*-\s*(\d{1,2})/, (_, a, b) => `${a.padStart(2, '0')}:00 – ${(b === '0' || b === '00' ? '00' : b).padStart(2, '0')}:00`);
function cellHtml(c, isChef, wide = false) {
  if (!c) return '';
  // Téléphone : codes courts (R, WE, CG…) pour que la semaine tienne dans l'écran.
  if (c.kind === 'off') return `<span class="c-${c.code}">${wide && innerWidth >= 700 ? OFF[c.code] || c.code : SHORT[c.code] || c.code}</span>`;
  const dur = shiftDur(c.label);
  // Vue semaine : le ⚽ passe sous les heures (« 8h · Foot ») pour que les heures restent entières.
  const foot = wide && c.shift === 'FOOT';
  const lbl = foot ? c.label.replace('⚽', '').trim() : c.label;
  return `<span class="c-${shiftCls(c, isChef)}"><b class="t">${esc(wide ? fullTimes(lbl) : lbl)}</b>${dur ? `<small class="dur">${dur}${foot ? ' · ⚽ Foot' : ''}</small>` : ''}</span>`;
}
// Heures prévues sur des jours donnés (vue semaine : la semaine affichée).
const hoursOn = (r, dates) => r.isParkChief ? 0 : dates.reduce((n, d) => { const c = r.cells[d]; return n + (c && c.kind === 'work' ? parseInt(shiftDur(c.label)) || 0 : 0); }, 0);
// Couleur douce de l'avatar, toujours la même pour une personne.
const avColor = id => 'av' + ([...String(id)].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 6);
// Heures prévues dans le mois pour une ligne (nouveau thème, sous le nom).
function monthHours(r) {
  if (r.isParkChief) return 0;
  return Object.entries(r.cells).filter(([d, c]) => d.startsWith(month) && c && c.kind === 'work').reduce((n, [, c]) => n + (parseInt(shiftDur(c.label)) || 0), 0);
}

// ----- Mode sombre : bouton lune / soleil en haut, choix gardé sur cet appareil -----
const MOON = '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
const SUN = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
function renderDarkBtn() {
  const on = document.documentElement.classList.contains('dark');
  $('#darkBtn').innerHTML = on ? SUN : MOON;
  $('#darkBtn').title = on ? 'Mode clair' : 'Mode sombre';
  const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.content = on ? '#14171d' : '#1d2330';
}
$('#darkBtn').onclick = () => {
  const on = document.documentElement.classList.toggle('dark');
  try { localStorage.setItem('dark', on ? '1' : '0'); } catch {}
  renderDarkBtn();
  if (typeof renderModePick === 'function') renderModePick();
};
renderDarkBtn();

// ----- Parkings liés : Westland et Bordet (sélecteur en haut à gauche) -----
const SITE_HIDDEN = ['zones', 'fixed', 'calendar', 'students']; // pages sans objet à Bordet
function renderSite() {
  const acc = data.account || {}, site = acc.site || 'westland', sites = acc.sites || [];
  document.body.classList.toggle('site-bordet', site === 'bordet');
  $('#sideSub').textContent = site === 'bordet' ? 'Bordet · Planning' : 'Westland Shopping · Planning';
  const sw = $('#siteSwitch');
  sw.hidden = sites.length < 2;
  if (sites.length > 1) sw.innerHTML = sites.map(s => `<button type="button" data-ws="${s.id}" class="${s.id === acc.workspaceId ? 'on' : ''}">${esc(s.name)}</button>`).join('');
  if (site === 'bordet' && SITE_HIDDEN.includes(document.body.dataset.page)) go('planning');
}
$('#siteSwitch').addEventListener('click', async e => {
  const b = e.target.closest('[data-ws]'); if (!b || b.classList.contains('on')) return;
  $('#siteSwitch').querySelectorAll('button').forEach(x => x.disabled = true);
  try {
    await api('/api/workspace/switch', { id: b.dataset.ws });
    access = null;
    if (document.body.dataset.page === 'agenda') loadAgenda();
    if (document.body.dataset.page === 'invoices' && typeof loadInvoices === 'function') loadInvoices();
    toast(`${b.textContent} ouvert`);
  } catch {} finally { $('#siteSwitch').querySelectorAll('button').forEach(x => x.disabled = false); }
});

function render() {
  if (data.account && data.account.role === 'employee') return renderEmployee();
  document.body.classList.remove('employee');
  document.body.classList.toggle('platform', !!(data.account && data.account.platformAdmin));
  renderSite();
  applyWorkspace();
  renderReqInbox();
  renderSickInbox();
  renderSwapInbox();
  // Propriétaire de l'outil : à l'ouverture, l'espace Lintel (sauf s'il était dans son outil la dernière fois).
  if (LINTEL_ONLY && !render.lintelBoot) { render.lintelBoot = true; setTimeout(() => openLintel(true)); }
  // Dépannage demandé depuis Lintel (#support=<espace>) : on ouvre l'outil de ce client.
  if (data.account.platformAdmin && !LINTEL_ONLY && !render.supportBoot) { render.supportBoot = true; let ws = null; try { ws = sessionStorage.getItem('support'); sessionStorage.removeItem('support'); } catch {} if (ws && ws !== data.account.workspaceId) setTimeout(() => api('/api/lintel/support', { ws }).then(() => go('dashboard')).catch(() => {})); }
  const v = data.view;
  const [y, m] = month.split('-').map(Number);
  $('#monthTitle').textContent = `${MONTHS[m - 1]} ${y}`;
  $('#csv').href = `/api/export.xlsx?month=${month}`;
  try { localStorage.setItem('month', month); } catch {}
  $('#syncBar').hidden = !data.syncError;
  $('#syncBar').textContent = data.syncError || '';

  // Semaines complètes (lundi au dimanche) : les jours d'un autre mois sont grisés.
  // Vue « Semaine » : seulement les 7 jours de la semaine choisie, en grand.
  const all = v.allDays || v.days;
  const wide = view === 'week';
  if (wide && !all.some(d => d.date === wkStart)) {
    const today = localDay(), mon = all.find(d => d.dow === 1 && d.date <= today && addDay(d.date, 6) >= today);
    wkStart = (mon || all.find(d => d.dow === 1 && !d.outside) || all[0]).date;
  }
  const gd = wide ? all.filter(d => d.date >= wkStart && d.date <= addDay(wkStart, 6)) : all;
  $('#grid').classList.toggle('week', wide);
  if (wide) {
    const a = new Date(wkStart + 'T12:00:00'), b = new Date(addDay(wkStart, 6) + 'T12:00:00');
    $('#weekTitle').textContent = `Semaine du ${a.getDate()}${a.getMonth() !== b.getMonth() ? ' ' + MONTHS[a.getMonth()].toLowerCase() : ''} au ${b.getDate()} ${MONTHS[b.getMonth()].toLowerCase()}`;
  }
  const tdy = localDay();
  // today / past : toute la colonne du jour est surlignée, les jours passés plus discrets.
  const colCls = d => [d.dow === 1 ? 'monday' : '', d.closed ? 'closed' : '', d.dow === 6 ? 'sat' : '', d.outside ? 'outside' : '', d.frozen ? 'frozen' : '', d.date === tdy ? 'today' : d.date < tdy ? 'past' : ''].join(' ');
  let h = '<thead><tr><th class="name">Employé</th>';
  for (const d of gd) {
    const title = [d.holiday ? `Férié : ${d.holiday}${d.closed ? '' : ' (rouvert)'}` : d.closed ? 'Fermé' : '', d.weGroup.length ? 'Week-end : ' + d.weGroup.join(', ') : '',
      d.match ? `Anderlecht – ${d.match.opponent} (${d.match.competition}) ${d.match.time}${d.match.confirmed ? '' : ' – heure à confirmer'}` : ''].filter(Boolean).join('\n');
    h += `<th class="${colCls(d)}" data-date="${d.date}" title="${esc(title)}">${d.date === tdy && wide ? '<span class="tdy">Aujourd’hui</span>' : ''}<span class="d">${d.dowLabel}</span>${wide ? ' ' : '<br>'}<span class="n">${d.day}</span>`;
    if (d.openSunday) h += `<span class="o">Ouvert</span>`;
    if (d.holiday) h += `<span class="f">Férié</span>`;
    if (d.match) h += `<span class="m ${d.match.confirmed ? '' : 'tbc'}">⚽ ${d.match.time}</span>`;
    h += '</th>';
  }
  h += '</tr></thead><tbody>';
  const firstEmp = v.rows.findIndex(r => !r.isChef && !r.isParkChief);
  v.rows.forEach((r, k) => {
    h += `<tr class="${r.isChef || r.isParkChief ? 'chef' : k === firstEmp && k > 0 ? 'sep' : ''}"><td class="name"><div class="namebox"><i class="av ${avColor(r.id)}">${initials(r.name)}</i><span>${esc(innerWidth < 700 ? r.name.split(" ")[0] : r.name)}${r.note ? `<small>${esc(r.note)}</small>` : ''}${(wide ? hoursOn(r, gd.map(d => d.date)) : monthHours(r)) ? `<small class="hrs">${wide ? hoursOn(r, gd.map(d => d.date)) + 'h cette semaine' : monthHours(r) + 'h ce mois'}</small>` : ''}</span>${r.isChef || r.isParkChief ? `<button class="edit-chef ghost" title="Modifier le chef terrain et le chef de parc">✎</button>` : `<button class="edit-emp ghost" data-id="${r.id}" title="Modifier ou supprimer ${esc(r.name)}">✎</button>`}</div></td>`;
    for (const d of gd) {
      const c = r.cells[d.date];
      h += `<td class="cell ${colCls(d)} ${c && c.pinned ? 'lock' : ''}" data-emp="${r.id}" data-date="${d.date}">${cellHtml(c, r.isChef, wide)}</td>`;
    }
    h += '</tr>';
  });
  h += `<tr class="addrow"><td class="name"><button class="add-emp">+ Ajouter un employé</button></td><td colspan="${gd.length}"></td></tr>`;
  // Étudiants : une ligne par étudiant ; en pointillé quand l'outil l'a ajouté tout seul.
  v.studentRows.forEach((r, k) => {
    h += `<tr class="student ${k === 0 ? 'sep' : ''}"><td class="name">${esc(r.name)}${k === 0 ? '<small>Étudiants</small>' : ''}</td>`;
    for (const d of gd) {
      const c = r.cells[d.date];
      const inner = !c ? '' : c.kind === 'off' ? '<span class="c-NONE">—</span>' : `<span class="c-STUDENT ${c.auto ? 'auto' : ''}"><b class="t">${esc(wide ? fullTimes(c.label.replace('⚽', '').trim()) : c.label)}</b>${wide && shiftDur(c.label) ? `<small class="dur">${shiftDur(c.label)}${c.shift === 'FOOT' ? ' · ⚽ Foot' : ''}</small>` : ''}</span>`;
      h += `<td class="cell ${colCls(d)} ${c && c.pinned ? 'lock' : ''}" data-emp="${r.id}" data-date="${d.date}">${inner}</td>`;
    }
    h += '</tr>';
  });
  h += '<tr class="sum"><td class="name">Présents</td>';
  for (const d of gd) {
    if (d.closed && !d.present) { h += `<td class="${colCls(d)}"></td>`; continue; }
    const tot = d.present + d.students.length;
    h += `<td class="${colCls(d)} ${d.missing || d.warnings.length ? 'bad' : ''}" title="${esc(d.warnings.join('\n'))}">${tot}${d.need ? '/' + d.need : ''}</td>`;
  }
  h += '</tr></tbody>';
  $('#grid').innerHTML = h;

  $('#legend').innerHTML = (v.site === 'bordet' ? [['7-15', '7-15'], ['11-19', '11-19 (mercredi)'], ['REPOS', 'R = Repos'], ['WE', 'WE = Week-end'], ['CONGE', 'CG = Congé'], ['MALADIE', 'M = Maladie'], ['FORMATION', 'For = Formation']] : [['8-16', '8-16'], ['10-18', '10-18'], ['12-20', '12-20'], ['FOOT', '⚽ Horaire foot'], ['CHEF', 'Chef terrain'],
    ['REPOS', 'R = Repos'], ['WE', 'WE = Week-end'], ['RTT', 'RTT'], ['RECUP', 'Réc = Récup (dimanche ou férié)'], ['CONGE', 'CG = Congé'], ['MALADIE', 'M = Maladie'], ['FORMATION', 'For = Formation']])
    .map(([c, l]) => `<span><span class="sw c-${c}">&nbsp;</span>${l}</span>`).join('');

  $('#warnings').innerHTML = !v.generated ? '<li class="ok">Mois pas encore généré.</li>'
    : v.warnings.length ? v.warnings.map((w, i) => `<li class="alert-link" data-alert="${i}" title="Voir dans l'horaire">${esc(w)}</li>`).join('') : '<li class="ok">Aucune alerte, toutes les règles sont respectées.</li>';

  renderStatsPage(v);
  if (document.body.dataset.page === 'salaires') renderPayPage();

  renderDays();
  renderDashboard();
  renderAccount();
  renderAbsences();
  // L'horaire a pu changer (maladie, autre compte…) : les zones du jour affiché se recalculent.
  if (document.body.dataset.page === 'zones') loadZones();
  if (document.body.dataset.page === 'log' && !logForm) loadLog();
  if (data.account.role === 'admin') renderHr();
  renderMatches();
  renderSettings();
  renderPubBar();
  $('#rotBar').hidden = !data.rotationChanged || data.account.role === 'viewer';
  if (document.body.dataset.page === 'team') loadGroups();
  renderOverview();
  $('#alertChip').hidden = !v.warnings.length;
  $('#alertChip').textContent = `⚠ ${v.warnings.length} alerte${v.warnings.length > 1 ? 's' : ''}`;
}

// ----- Tableau de bord -----
// Nombre de personnes (pas de jours) absentes au moins un jour du mois pour ce motif ('ALL' : maladie, formation ou congé),
// chef terrain compris, et chef de parc (qui n'a pas de ligne dans l'horaire) d'après la liste des absences.
function absentPeople(v, code) {
  const codes = code === 'ALL' ? ['MALADIE', 'FORMATION', 'CONGE'] : [code];
  const who = new Set(v.rows.filter(r => Object.values(r.cells).some(c => c && c.kind === 'off' && codes.includes(c.code))).map(r => r.id));
  for (const a of data.absences || []) if (a.empId === 'chef-parc' && codes.includes(a.code) && a.from.slice(0, 7) <= month && a.to.slice(0, 7) >= month) who.add(a.empId);
  return who.size;
}
function renderDashboard() {
  const v = data.view;
  const today = new Date().toISOString().slice(0, 10);
  const nextMatch = (data.matches || []).filter(m => m.date >= today).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0];
  const nextOpen = (data.openings || []).filter(o => !o.ignored && o.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
  const students = v.days.reduce((n, d) => n + d.studentRows.filter(r => !r.none).length, 0);
  const longDate = d => new Date(d + 'T12:00:00').toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long' });
  const kpi = (cls, label, value, sub, go) => `<button class="kpi ${cls}" data-go="${go}"><span class="kpi-label">${label}</span><span class="kpi-value">${value}</span><span class="kpi-sub">${sub}</span></button>`;
  $('#dashKpis').innerHTML = [
    kpi(v.warnings.length ? 'bad' : 'good', 'Alertes du mois', v.generated ? v.warnings.length : '—', v.generated ? (v.warnings.length ? "à régler dans l'horaire" : 'tout est en ordre') : 'mois pas encore généré', 'planning'),
    kpi('foot', 'Prochain match', nextMatch ? fmtDate(nextMatch.date) : '—', nextMatch ? `${esc(nextMatch.opponent)} · ${nextMatch.time}` : 'aucun match prévu', 'calendar'),
    kpi('open', 'Prochain dimanche ouvert', nextOpen ? fmtDate(nextOpen.date) : '—', nextOpen ? esc(nextOpen.label) : 'aucun prévu', 'calendar'),
    kpi('abs', 'Absents ce mois', absentPeople(v, 'ALL'), `${absentPeople(v, 'MALADIE')} en maladie, ${absentPeople(v, "FORMATION")} en formation, ${absentPeople(v, "CONGE")} en congé`, 'sick'),
    kpi('stud', 'Étudiants ce mois', students, 'jours-étudiant prévus', 'students'),
  ].join('');
  // Aujourd'hui, ou le premier jour ouvert du mois affiché si on regarde un autre mois.
  const shown = v.days.find(d => d.date === today) || v.days.find(d => !d.closed) || v.days[0];
  $('#dashTodayTitle').textContent = shown && shown.date === today ? 'Aujourd\'hui' : 'Premier jour du mois';
  $('#dashTodayDate').textContent = shown ? longDate(shown.date) : '';
  $('#dashToday').innerHTML = shown && dayCards[shown.date] ? dayCards[shown.date].replace('class="daycard', 'class="daycard plain') : '';
  // À venir : matchs et dimanches d'ouverture.
  const events = [
    ...(data.matches || []).filter(m => m.date >= today).map(m => ({ date: m.date, html: `<span class="ev foot">${matchIcon(m)}</span><div><b>${esc(m.opponent)}</b><small>${esc(m.competition || '')} · ${m.time}${m.confirmed === false ? ' · heure à confirmer' : ''}</small></div>` })),
    ...(data.openings || []).filter(o => !o.ignored && o.date >= today).map(o => ({ date: o.date, html: `<span class="ev open">${westIcon()}</span><div><b>Dimanche d'ouverture</b><small>${esc(o.label)}${o.hours ? ' · ' + esc(o.hours) : ''}</small></div>` })),
  ].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6);
  $('#dashUpcoming').innerHTML = events.length ? '<ul class="events">' + events.map(e => `<li><span class="ev-date">${fmtDate(e.date)}</span>${e.html}</li>`).join('') + '</ul>' : '<p class="muted">Rien de prévu.</p>';
}

// Téléchargement d'un fichier Excel (en ligne : fabriqué dans la page ; en local : par le serveur).
async function downloadXlsx(path, q) {
  if (!backend) { location.href = path + '?' + new URLSearchParams({ month, ...q }); return; }
  const out = await backend.handle('GET', path, { month, ...q }, {});
  if (!out.xlsx) return toast((out.json && out.json.error) || 'Export impossible');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([out.xlsx], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  a.download = out.filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
// ----- RH : le dossier de chaque personne (cartes de l'équipe, puis la fiche) -----
// Ce qui est écrit vite (ou dicté) est remis au propre par l'IA ; « Mon texte » montre ce qui a été écrit.
let hrSel = null, hrPeriod = 'month', hrFilter = 'all', hrMode = 'positive';
let hrEdit = null; // élément en cours de modification : { id, hours, text, type }
const hrOrig = new Set(); // éléments dont on affiche le texte d'origine
// Heures supp / à faire : effet sur le solde (1 h supp = 2 h de récup).
const HOUR_KINDS = { supp: ['Heures supp', 2], afaire: ['Heures à faire', -1], recup: ['Récup prise', -1], rattrape: ['Heures rattrapées', 1] };
const hm = m => `${m < 0 ? '-' : ''}${Math.floor(Math.abs(m) / 60)}h${String(Math.abs(m) % 60).padStart(2, '0')}`;
const hrNotes = () => (data.hr && data.hr.notes) || [];
const hrHours = () => (data.hr && data.hr.hours) || [];
const balanceOf = id => hrHours().filter(h => h.empId === id).reduce((m, h) => m + h.minutes * (HOUR_KINDS[h.kind] || [0, 0])[1], 0);
const balanceText = m => m > 0 ? `+${hm(m)} à récupérer` : m < 0 ? `${hm(-m)} à faire` : 'à jour';
const hrEmps = () => data.config.employees.filter(e => !e.end || e.end >= today());
const hrDateOf = n => (n.late && n.late.date) || (n.field && n.field.date) || localDay(new Date(n.createdAt));
const hrKindOf = n => n.late ? 'late' : n.type === 'positive' ? 'positive' : 'negative';
const hrTyped = n => n.typed !== undefined ? n.typed : (!n.late && !n.field) || String(n.text).includes('\n');
const hrAv = id => 'c' + ([...String(id)].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 6);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const firstLine = s => String(s || '').split('\n')[0];
const dayLong = d => new Date(d + 'T12:00:00').toLocaleDateString('fr-BE', { weekday: 'short', day: 'numeric', month: 'short' });
const hrWhen = iso => new Date(iso).toLocaleString('fr-BE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const hrBy = x => x.author ? ' · par ' + esc(String(x.author).split('@')[0]) : '';
function ago(iso) {
  const days = Math.round((new Date(localDay() + 'T12:00:00') - new Date(localDay(new Date(iso)) + 'T12:00:00')) / 864e5);
  return days <= 0 ? "aujourd'hui" : days === 1 ? 'hier' : days < 31 ? `il y a ${days} jours` : days < 365 ? `il y a ${Math.round(days / 30)} mois` : 'il y a plus d\'un an';
}
// Période choisie (cartes, chiffres, historique et bilan).
function hrRange() {
  const t = localDay(), y = t.slice(0, 4), ym = t.slice(0, 7), mn = s => MONTHS[Number(s.slice(5, 7)) - 1];
  if (hrPeriod === 'month') return { from: ym + '-01', label: cap(mn(ym)) + ' ' + y, short: 'ce mois-ci' };
  if (hrPeriod === '3m') { const s = addMonth(ym, -2); return { from: s + '-01', label: `${cap(mn(s))}${s.slice(0, 4) !== y ? ' ' + s.slice(0, 4) : ''} → ${mn(ym)} ${y}`, short: 'sur 3 mois' }; }
  if (hrPeriod === 'year') return { from: y + '-01-01', label: 'Année ' + y, short: 'cette année' };
  return { from: '0000-01-01', label: 'Depuis le début', short: 'depuis le début' };
}
function hrStats(id, r) {
  const notes = hrNotes().filter(n => n.empId === id && hrDateOf(n) >= r.from);
  const lates = notes.filter(n => n.late);
  const all = hrNotes().filter(n => n.empId === id);
  return { notes, pos: notes.filter(n => n.type === 'positive').length, neg: notes.filter(n => n.type !== 'positive' && !n.late).length,
    late: lates.length, lateMin: lates.reduce((m, n) => m + n.late.minutes, 0),
    lastAt: all.reduce((a, n) => n.createdAt > a ? n.createdAt : a, '') };
}

function renderHr() {
  if (!data.hr) return;
  if (hrSel && !hrEmps().some(e => e.id === hrSel)) hrSel = null;
  document.querySelectorAll('#hrPeriod button').forEach(b => b.classList.toggle('on', b.dataset.p === hrPeriod));
  $('#hrPeriodText').textContent = hrRange().label;
  $('#hrTeamWrap').hidden = !!hrSel;
  $('#hrSheet').hidden = !hrSel;
  if (hrSel) renderHrSheet(); else renderHrTeam();
}

// Toute l'équipe : une carte par personne, avec ses chiffres et ses dernières notes.
function renderHrTeam() {
  const r = hrRange(), emps = hrEmps(), all = emps.map(e => ({ e, s: hrStats(e.id, r) }));
  const tot = k => all.reduce((n, x) => n + x.s[k], 0);
  $('#hrTeamSum').innerHTML = `<span><b>${emps.length}</b> personnes</span><span class="pos"><b>${tot('pos')}</b> positives</span>`
    + `<span class="neg"><b>${tot('neg')}</b> négatives</span><span class="late"><b>${tot('late')}</b> retards${tot('lateMin') ? ` · ${tot('lateMin')} min` : ''}</span><span class="muted">${r.short}</span>`;
  $('#hrTeam').innerHTML = all.map(({ e, s }) => {
    const bal = balanceOf(e.id);
    return `<button type="button" class="hrx-card" data-emp="${e.id}">
      <span class="hrx-card-top"><i class="hrx-av ${hrAv(e.id)}">${esc(initials(e.name))}</i>
        <span class="who"><b>${esc(e.name)}</b><small>${esc(e.note || 'Agent')}</small></span>
        <span class="hrx-bal ${bal > 0 ? 'pos' : bal < 0 ? 'neg' : ''}" title="Solde d'heures (depuis le début)">⏱ ${bal ? (bal > 0 ? '+' : '−') + hm(Math.abs(bal)) : 'à jour'}</span></span>
      <span class="hrx-pills"><span class="pos ${s.pos ? '' : 'zero'}">👍 ${s.pos}</span><span class="neg ${s.neg ? '' : 'zero'}">👎 ${s.neg}</span><span class="late ${s.late ? '' : 'zero'}">⏰ ${s.late}${s.late ? ` · ${s.lateMin} min` : ''}</span></span>
      <span class="hrx-foot"><span>${s.lastAt ? 'Dernière note ' + ago(s.lastAt) : 'Aucune note pour le moment'}</span><span class="go">Ouvrir le dossier →</span></span>
    </button>`;
  }).join('') || '<p class="muted">Aucun employé.</p>';
}

// Fiche d'une personne : en-tête, chiffres, bilan IA, solde d'heures et historique.
function renderHrSheet() {
  const e = hrEmps().find(x => x.id === hrSel); if (!e) return;
  const r = hrRange(), s = hrStats(e.id, r), bal = balanceOf(e.id);
  $('#hrxHead').innerHTML = `<i class="hrx-av xl ${hrAv(e.id)}">${esc(initials(e.name))}</i>
    <div><h2>${esc(e.name)}</h2><p>${esc(e.note || 'Agent')}${e.start ? ` · depuis le ${e.start.split('-').reverse().join('/')}` : ''}</p></div>`;
  $('#hrxStats').innerHTML = `<div class="pos"><span>👍 Positives</span><b>${s.pos}</b><small>${r.short}</small></div>
    <div class="neg"><span>👎 Négatives</span><b>${s.neg}</b><small>${r.short}</small></div>
    <div class="late"><span>⏰ Retards</span><b>${s.late}</b><small>${s.late ? s.lateMin + ' min au total' : r.short}</small></div>
    <div class="${bal > 0 ? 'pos' : bal < 0 ? 'neg' : ''}"><span>⏱ Heures</span><b>${bal ? (bal > 0 ? '+' : '−') + hm(Math.abs(bal)) : '0h'}</b><small>${balanceText(bal)}</small></div>`;
  renderHrBilan(e, r);
  renderHrHours(e);
  renderHrDocs(e);
  renderHrTimeline(e, r, s);
  renderHrPending();
  hrFocusDeep();
}

// ----- Pièces jointes RH : sur une remarque, ou dans les documents du dossier -----
const hrFiles = () => (data.hr && data.hr.files) || [];
let hrPending = [];        // fichiers choisis dans le formulaire, envoyés avec la remarque
let hrDeep = null;         // lien du PDF (#rh=…&note=… ou &fichier=…) à ouvrir après la connexion
const fileSize = s => s >= 1048576 ? (s / 1048576).toFixed(1).replace('.', ',') + ' Mo' : Math.max(1, Math.round(s / 1024)) + ' Ko';
const fileIcon = f => /pdf/.test(f.type) ? '📄' : /^image\//.test(f.type) ? '🖼' : /\.(msg|eml)$/i.test(f.name) || /message|outlook/.test(f.type) ? '✉️' : '📎';
const hrFileChip = f => `<span class="hrx-file"><a href="#" data-hrfile="${f.id}" title="Ouvrir">${fileIcon(f)} ${esc(f.name)}</a><small>${fileSize(f.size)}</small><button class="ghost no-print" data-hrfiledel="${f.id}" title="Retirer ce fichier">✕</button></span>`;
function renderHrDocs(e) {
  const notes = new Set(hrNotes().map(n => n.id));
  const docs = hrFiles().filter(f => f.empId === e.id && (!f.noteId || !notes.has(f.noteId)));
  $('#hrxDocs').innerHTML = `<h3>Documents</h3>
    ${docs.length ? `<div class="hrx-files col">${docs.map(hrFileChip).join('')}</div>` : '<p class="hint">Contrat, avertissement, courrier… Tout type de fichier, 10 Mo maximum.</p>'}
    <label class="btn ghost no-print">📎 Ajouter un document<input type="file" multiple hidden data-hrup="docs"></label>
    <p class="hint no-print">Tu peux aussi glisser un fichier ici.</p>`;
}
function renderHrPending() {
  $('#hrxPending').innerHTML = hrPending.map((f, i) => `<span class="hrx-file pending">${fileIcon(f)} ${esc(f.name)}<small>${fileSize(f.size)}</small><button class="ghost" data-pendel="${i}" title="Enlever">✕</button></span>`).join('');
}
async function uploadHrFiles(files, noteId) {
  let ok = 0;
  for (const f of files) {
    if (f.size > 10 * 1024 * 1024) { toast(`${f.name} : trop lourd (10 Mo maximum)`); continue; }
    try {
      const j = await invApi('/api/hr/file', { month, empId: hrSel, noteId: noteId || null, name: f.name, type: f.type || '', data: await readB64(f) });
      data = j; ok++;
    } catch {}
  }
  render();
  if (ok) toast(ok > 1 ? `${ok} fichiers joints` : 'Fichier joint');
}
async function openHrFile(id) {
  const q = { month, id };
  if (!backend) { window.open('/api/hr/file?' + new URLSearchParams(q), '_blank'); return; }
  const w = window.open('', '_blank');
  const out = await backend.handle('GET', '/api/hr/file', q, {});
  if (!out.file) { if (w) w.close(); return toast((out.json && out.json.error) || 'Ouverture impossible'); }
  const blob = new Blob([out.file], { type: out.type });
  // PDF et images : ouverts dans un onglet ; le reste (mail Outlook, Word…) : téléchargé.
  if (w && /pdf|^image\//.test(out.type)) { const url = URL.createObjectURL(blob); w.location.href = url; setTimeout(() => URL.revokeObjectURL(url), 60000); }
  else { if (w) w.close(); saveFile(new File([out.file], out.filename, { type: out.type })); }
}
// Lien du PDF : ouvre le dossier, met la remarque en avant, ou ouvre le fichier.
function hrFocusDeep() {
  if (!hrDeep || hrDeep.emp !== hrSel) return;
  const d = hrDeep; hrDeep = null;
  if (d.file) { if (hrFiles().some(f => f.id === d.file)) openHrFile(d.file); else toast('Ce fichier n\'existe plus.'); return; }
  if (d.note) setTimeout(() => {
    const li = document.querySelector(`#hrxTimeline [data-note="${CSS.escape(d.note)}"]`);
    if (!li) return toast('Cette remarque n\'est pas dans la période affichée : choisis « Tout ».');
    li.scrollIntoView({ block: 'center' }); li.classList.add('flash'); setTimeout(() => li.classList.remove('flash'), 2500);
  }, 50);
}
function openDeepLink(d) {
  if (!data || !data.hr || data.account.role !== 'admin') return false;
  if (!hrEmps().some(e => e.id === d.emp)) { toast('Personne introuvable dans le dossier RH.'); return false; }
  hrDeep = d; hrSel = d.emp; hrFilter = 'all'; if (d.note) hrPeriod = 'all';
  go('hr'); renderHr(); return true;
}
// Glisser-déposer : sur une remarque, dans le formulaire, ou dans les documents.
function dropTarget(e) { return e.target.closest && e.target.closest('#hrSheet [data-drop]'); }
// Effet de dépôt accepté par ce qu'on glisse : Outlook ne propose souvent que « déplacer » ; si on demande « copier »,
// le navigateur refuse le dépôt sans rien dire.
const dropEffectFor = dt => { const a = String(dt.effectAllowed || 'all').toLowerCase(); return /copy|all|uninitialized/.test(a) ? 'copy' : /move/.test(a) ? 'move' : /link/.test(a) ? 'link' : 'copy'; };
// Message affiché quelques secondes dans la zone de dépôt (en plus du petit message en bas).
function dropMsg(t, text, bad) {
  let p = t.querySelector(':scope > .drop-msg');
  if (!p) { p = document.createElement('p'); p.className = 'drop-msg'; t.appendChild(p); }
  p.textContent = text; p.classList.toggle('bad', !!bad);
  clearTimeout(p._t); p._t = setTimeout(() => p.remove(), bad ? 12000 : 5000);
}
document.addEventListener('dragover', e => { const t = dropTarget(e); if (!t) return; e.preventDefault(); e.dataTransfer.dropEffect = dropEffectFor(e.dataTransfer); t.classList.add('drop-on'); });
document.addEventListener('dragleave', e => { const t = dropTarget(e); if (t && !t.contains(e.relatedTarget)) t.classList.remove('drop-on'); });
document.addEventListener('drop', e => {
  const t = dropTarget(e); if (!t) return;
  e.preventDefault(); t.classList.remove('drop-on');
  const dt = e.dataTransfer;
  let files = [...(dt.files || [])];
  // Certains navigateurs ne donnent le fichier que par la liste des éléments glissés.
  if (!files.length) files = [...(dt.items || [])].filter(i => i.kind === 'file').map(i => i.getAsFile()).filter(Boolean);
  // Outlook (nouveau) ou Outlook sur le web : pas de fichier, mais le contenu du mail en HTML → joint comme page .html.
  if (!files.length) {
    const html = dt.getData('text/html');
    if (html && html.replace(/<[^>]+>/g, '').trim().length > 20) {
      const title = ((/<title>([^<]{1,80})/i.exec(html) || [])[1] || 'mail').replace(/[^\wÀ-ÿ -]+/g, ' ').trim() || 'mail';
      files = [new File([html], `${title} - ${localDay()}.html`, { type: 'text/html' })];
    }
  }
  // Détail de ce qui est arrivé (pour comprendre si Outlook ne donne rien).
  const got = [...(dt.types || [])].join(', ') + (files.length ? ` · ${files.map(f => `${f.name || 'sans nom'} ${f.size} o`).join(', ')}` : '')
    + ` · éléments : ${[...(dt.items || [])].map(i => i.kind + ':' + (i.type || '?')).join(', ') || 'aucun'}`;
  dropFinish(t, files, got);
});
// Un fichier annoncé vide (fichier « virtuel » d'Outlook) peut parfois se lire quand même : on essaie.
async function dropFinish(t, files, got) {
  const ok = [];
  for (const f of files) {
    if (f.size > 0) { ok.push(f); continue; }
    try { const buf = await f.arrayBuffer(); if (buf.byteLength) ok.push(new File([buf], f.name || 'mail.msg', { type: f.type || 'application/vnd.ms-outlook' })); } catch {}
  }
  files = ok;
  if (!files.length) {
    const msg = "Outlook n'a pas donné le fichier du mail. Glisse d'abord le mail sur le Bureau (ou dans Outlook : Fichier › Enregistrer sous), puis glisse ce fichier ici ou utilise « Joindre ».";
    dropMsg(t, msg + ` (détail : ${got || 'rien'})`, true); return toast("Le mail n'a pas pu être joint : voir le message dans la zone.");
  }
  if (t.dataset.drop === 'compose') { hrPending.push(...files); renderHrPending(); dropMsg(t, `${files.length > 1 ? files.length + ' fichiers prêts' : 'Fichier prêt'} : il sera joint quand tu enregistres la remarque.`); return; }
  dropMsg(t, 'Envoi en cours…');
  uploadHrFiles(files, t.dataset.drop === 'docs' ? null : t.dataset.drop);
}
$('#hrxFiles').addEventListener('change', e => { hrPending.push(...e.target.files); e.target.value = ''; renderHrPending(); });
$('#hrxPending').addEventListener('click', e => { const b = e.target.closest('[data-pendel]'); if (b) { hrPending.splice(Number(b.dataset.pendel), 1); renderHrPending(); } });
$('#hrSheet').addEventListener('change', e => {
  const up = e.target.closest('input[data-hrup]'); if (!up || !up.files.length) return;
  const files = [...up.files]; up.value = '';
  uploadHrFiles(files, up.dataset.hrup === 'docs' ? null : up.dataset.hrup);
});
$('#hrSheet').addEventListener('click', async e => {
  const o = e.target.closest('[data-hrfile]');
  if (o) { e.preventDefault(); return openHrFile(o.dataset.hrfile); }
  const d = e.target.closest('[data-hrfiledel]');
  if (d && await uiOk('Retirer ce fichier du dossier ? Il sera supprimé.')) {
    const j = await invApi('/api/hr/file/delete', { month, id: d.dataset.hrfiledel }).catch(() => null);
    if (j) { data = j; render(); toast('Fichier retiré'); }
  }
});

function renderHrBilan(e, r) {
  const b = data.hr.bilans && data.hr.bilans[e.id];
  const btn = label => `<button class="${b ? 'ghost' : 'primary'} no-print" id="hrBilanGo">${label}</button>`;
  const list = (cls, title, items) => items && items.length ? `<h4 class="${cls}">${title}</h4><ul class="${cls}">${items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
  $('#hrxBilan').classList.toggle('no-print', !b);
  $('#hrxBilan').innerHTML = b ? `<div class="hrx-bilan-head"><h3>✨ Bilan</h3><small>${esc(b.label || '')} · ${b.count} note(s) · écrit le ${new Date(b.createdAt).toLocaleDateString('fr-BE')}</small></div>
      <p class="resume">${esc(b.resume)}</p>
      ${list('ok', 'Points forts', b.forts)}${list('warn', 'À améliorer', b.ameliorer)}${list('', "Pistes pour l'entretien", b.pistes)}
      <p class="hint">Écrit par l'IA à partir du dossier : à relire avant l'entretien.</p>
      ${btn(`↻ Refaire · ${esc(r.label)}`)}`
    : `<div class="hrx-bilan-head"><h3>✨ Bilan pour un entretien</h3></div>
      <p class="hint">L'IA lit les remarques de la période et écrit un résumé : points forts, points à améliorer et pistes à proposer.</p>
      ${btn(`✨ Écrire le bilan · ${esc(r.label)}`)}`;
}

function renderHrHours(e) {
  const list = hrHours().filter(h => h.empId === e.id);
  const sum = k => list.filter(h => h.kind === k).reduce((m, h) => m + h.minutes, 0), bal = balanceOf(e.id);
  $('#hrxHours').innerHTML = `<h3>Solde d'heures</h3>
    <div class="hrx-balbig ${bal > 0 ? 'pos' : bal < 0 ? 'neg' : ''}"><b>${bal ? (bal > 0 ? '+' : '−') + hm(Math.abs(bal)) : '0h00'}</b><span>${balanceText(bal)}</span></div>
    <dl><dt>Heures supp</dt><dd>${hm(sum('supp'))} <small>= ${hm(sum('supp') * 2)} de récup</small></dd>
    <dt>Récup prise</dt><dd>${hm(sum('recup'))}</dd><dt>Heures à faire</dt><dd>${hm(sum('afaire'))}</dd><dt>Rattrapées</dt><dd>${hm(sum('rattrape'))}</dd></dl>
    <p class="hint">Depuis le début. 1 h supp = 2 h de récup.</p>`;
}

function renderHrTimeline(e, r, s) {
  const hours = hrHours().filter(h => h.empId === e.id && h.date >= r.from);
  const items = [...s.notes.map(n => ({ kind: hrKindOf(n), date: hrDateOf(n), at: n.createdAt, n })), ...hours.map(h => ({ kind: 'hours', date: h.date, at: h.createdAt, h }))]
    .sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at));
  const count = k => items.filter(it => k === 'all' || it.kind === k).length;
  $('#hrxFilter').innerHTML = [['all', 'Tout'], ['positive', '👍'], ['negative', '👎'], ['late', '⏰'], ['hours', '⏱']]
    .map(([k, l]) => `<button data-f="${k}" class="${hrFilter === k ? 'on' : ''}">${l} <small>${count(k)}</small></button>`).join('');
  const todo = hrNotes().filter(n => n.empId === e.id && !n.textPro && hrTyped(n)).length + hrHours().filter(h => h.empId === e.id && !h.commentPro && String(h.comment || '').trim()).length;
  $('#hrxTodo').innerHTML = todo ? `<div class="hrx-todo no-print"><span>✨ ${todo} texte${todo > 1 ? 's' : ''} pas encore mis au propre (écrits avant l'IA).</span><button id="hrReform" class="ghost">Mettre au propre</button></div>` : '';
  const shown = items.filter(it => hrFilter === 'all' || it.kind === hrFilter);
  if (!shown.length) { $('#hrxTimeline').innerHTML = `<div class="hrx-empty"><span>🗂</span><p>Rien ${hrFilter === 'all' ? '' : 'de ce type '}${r.short}.</p><small>Ajoute une remarque juste au-dessus.</small></div>`; return; }
  let h = '', cur = '';
  for (const it of shown) {
    const m = it.date.slice(0, 7);
    if (m !== cur) { if (cur) h += '</ol>'; cur = m; h += `<h4 class="hrx-month">${cap(MONTHS[Number(m.slice(5)) - 1])} ${m.slice(0, 4)}</h4><ol class="hrx-tl">`; }
    h += it.h ? hourItem(it.h) : noteItem(it.n);
  }
  $('#hrxTimeline').innerHTML = h + '</ol>';
}
// Texte remis au propre, avec « Mon texte » pour revoir ce qui a été écrit.
function proText(id, pro, orig) {
  const show = pro && pro !== orig;
  return `<p class="txt">${esc(show && !hrOrig.has(id) ? pro : orig).replace(/\n/g, '<br>')}</p>`
    + (show ? `<button class="hrx-orig no-print" data-orig="${id}">${hrOrig.has(id) ? '✨ Version au propre' : '✎ Mon texte'}</button>` : '');
}
// Éditeur d'une remarque ou d'un commentaire d'heures (dans l'historique).
function editorHtml(canType) {
  return `<div class="hrx-edit">
    ${canType ? `<div class="hrx-edit-type"><button data-etype="positive" class="pos ${hrEdit.type === 'positive' ? 'on' : ''}">👍 Positif</button><button data-etype="negative" class="neg ${hrEdit.type === 'negative' ? 'on' : ''}">👎 Négatif</button></div>` : ''}
    <textarea id="hrxEditText" rows="3" placeholder="${hrEdit.hours ? 'Commentaire' : 'Remarque'}">${esc(hrEdit.text)}</textarea>
    <div class="hrx-edit-btns"><button class="primary" data-esave="ai">✨ Enregistrer et mettre au propre</button><button data-esave="raw">Enregistrer tel quel</button><button class="ghost" data-ecancel>Annuler</button></div>
  </div>`;
}
function noteItem(n) {
  const k = hrKindOf(n);
  const tag = n.late ? `⏰ Retard · ${n.late.minutes} min` : n.field ? '📍 Terrain' : k === 'positive' ? '👍 Positif' : '👎 Négatif';
  const files = hrFiles().filter(f => f.noteId === n.id);
  return `<li class="hrx-item ${k}" data-note="${n.id}" data-drop="${n.id}"><span class="dot"></span><div class="b">
    <div class="meta"><span class="tag">${tag}</span><span class="when">${dayLong(hrDateOf(n))}</span>${n.textPro && n.textPro !== n.text ? '<span class="ai" title="Mis au propre par l\'IA">✨</span>' : ''}
      <span class="acts no-print"><button class="ghost" data-edit="${n.id}" title="Modifier">✎ Modifier</button><button class="ghost del" data-del="${n.id}" title="Supprimer">✕</button></span></div>
    ${hrEdit && hrEdit.id === n.id ? editorHtml(!n.late && !n.field) : proText(n.id, n.textPro, n.text)}
    <div class="hrx-files">${files.map(hrFileChip).join('')}<label class="hrx-addfile no-print" title="Joindre un fichier (ou glisse-le sur la remarque)">📎 Joindre<input type="file" multiple hidden data-hrup="${n.id}"></label></div>
    <small class="by">Noté le ${hrWhen(n.createdAt)}${hrBy(n)}${n.editedAt ? ' · modifié le ' + hrWhen(n.editedAt) : ''}</small></div></li>`;
}
function hourItem(h) {
  const [label, f] = HOUR_KINDS[h.kind] || [h.kind, 0], eff = h.minutes * f;
  return `<li class="hrx-item hours"><span class="dot"></span><div class="b">
    <div class="meta"><span class="tag">⏱ ${label} · ${hm(h.minutes)}</span><span class="eff ${eff > 0 ? 'pos' : 'neg'}">${eff > 0 ? '+' : '−'}${hm(Math.abs(eff))} sur le solde</span><span class="when">${dayLong(h.date)}</span>
      ${h.commentPro && h.commentPro !== h.comment ? '<span class="ai" title="Mis au propre par l\'IA">✨</span>' : ''}<span class="acts no-print"><button class="ghost" data-hedit="${h.id}" title="Modifier le commentaire">✎ Modifier</button><button class="ghost del" data-hdel="${h.id}" title="Supprimer">✕</button></span></div>
    ${hrEdit && hrEdit.id === h.id ? editorHtml(false) : h.comment ? proText(h.id, h.commentPro, h.comment) : ''}
    <small class="by">Noté le ${hrWhen(h.createdAt)}${hrBy(h)}${h.editedAt ? ' · modifié le ' + hrWhen(h.editedAt) : ''}</small></div></li>`;
}

// Période, ouverture d'une fiche, retour à l'équipe.
$('#hrPeriod').addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (b) { hrPeriod = b.dataset.p; renderHr(); } });
$('#hrTeam').addEventListener('click', e => {
  const b = e.target.closest('[data-emp]'); if (!b) return;
  hrSel = b.dataset.emp; hrFilter = 'all'; hrOrig.clear(); hrEdit = null; hrPending = [];
  $('#hrxText').value = ''; $('#lateTime').value = '';
  renderHr(); hrSetMode(hrMode); scrollTo(0, 0);
});
$('#hrBack').onclick = () => { hrSel = null; hrEdit = null; renderHr(); scrollTo(0, 0); };
$('#hrxFilter').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) { hrFilter = b.dataset.f; renderHr(); } });
// Historique : supprimer, voir « Mon texte », remettre au propre les anciens textes.
$('#hrxTimeline').addEventListener('input', e => { if (e.target.id === 'hrxEditText' && hrEdit) hrEdit.text = e.target.value; });
$('#hrxTimeline').addEventListener('click', async e => {
  const ed = e.target.closest('[data-edit]'), hed = e.target.closest('[data-hedit]');
  if (ed || hed) {
    const n = ed && hrNotes().find(x => x.id === ed.dataset.edit), h = hed && hrHours().find(x => x.id === hed.dataset.hedit);
    hrEdit = n ? { id: n.id, hours: false, text: n.textPro || n.text, type: n.type } : h ? { id: h.id, hours: true, text: h.commentPro || h.comment || '' } : null;
    renderHr();
    const ta = $('#hrxEditText'); if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
    return;
  }
  const et = e.target.closest('[data-etype]');
  if (et && hrEdit) { hrEdit.type = et.dataset.etype; return renderHr(); }
  if (e.target.closest('[data-ecancel]')) { hrEdit = null; return renderHr(); }
  const sv = e.target.closest('[data-esave]');
  if (sv && hrEdit) {
    const ai = sv.dataset.esave === 'ai', cur = hrEdit;
    if (!cur.hours && !cur.text.trim()) return toast('Écris la remarque');
    sv.disabled = true; sv.textContent = ai ? '✨ Mise au propre…' : 'Enregistrement…';
    try {
      const j = await api(cur.hours ? '/api/hr/hours/edit' : '/api/hr/edit', cur.hours ? { id: cur.id, comment: cur.text, ai } : { id: cur.id, text: cur.text, type: cur.type, ai });
      if (hrEdit === cur) { hrEdit = null; renderHr(); }
      toast(j.reformError ? 'Modifié (texte gardé tel quel : ' + j.reformError + ')' : 'Modifié');
    } catch { if (sv.isConnected) { sv.disabled = false; sv.textContent = ai ? '✨ Enregistrer et mettre au propre' : 'Enregistrer tel quel'; } }
    return;
  }
  const o = e.target.closest('[data-orig]');
  if (o) { hrOrig.has(o.dataset.orig) ? hrOrig.delete(o.dataset.orig) : hrOrig.add(o.dataset.orig); return renderHr(); }
  const d = e.target.closest('[data-del]');
  if (d && await uiOk('Supprimer cette remarque du dossier ?')) api('/api/hr/delete', { id: d.dataset.del }).catch(() => {});
  const h = e.target.closest('[data-hdel]');
  if (h && await uiOk('Supprimer cette ligne d\'heures ?')) api('/api/hr/hours/delete', { id: h.dataset.hdel }).catch(() => {});
});
$('#hrxTodo').addEventListener('click', async e => {
  const b = e.target.closest('#hrReform'); if (!b) return;
  b.disabled = true; b.textContent = '✨ En cours…';
  try {
    const j = await api('/api/hr/reformulate', { empId: hrSel });
    toast(j.reformError ? 'Mise au propre interrompue : ' + j.reformError : `${j.reformDone} texte(s) mis au propre`);
  } catch {} finally { if (b.isConnected) { b.disabled = false; b.textContent = 'Mettre au propre'; } }
});
// Bilan IA de la période choisie.
$('#hrxBilan').addEventListener('click', async e => {
  const b = e.target.closest('#hrBilanGo'); if (!b) return;
  const r = hrRange();
  b.disabled = true; b.textContent = "✨ L'IA lit le dossier…";
  try { await api('/api/hr/bilan', { empId: hrSel, from: r.from, to: localDay(), label: r.label }); toast('Bilan écrit'); }
  catch {} finally { if (b.isConnected) { b.disabled = false; } }
});

// Ajouter au dossier : positif, négatif, retard ou heures (le texte passe par l'IA).
const HR_PLACEHOLDER = {
  positive: 'Ex. : a très bien géré la sortie du match, poli et efficace avec les clients',
  negative: 'Ex. : encore au téléphone en zone 2 au lieu de surveiller les caisses',
  late: 'Commentaire (facultatif), ex. : bouchons sur le ring, a prévenu à 11h50',
  hours: 'Commentaire (facultatif), ex. : resté jusqu\'à 21h pour la sortie du match',
};
function hrSetMode(m) {
  hrMode = m;
  document.querySelectorAll('#hrxModes [data-mode]').forEach(b => b.classList.toggle('on', b.dataset.mode === m));
  $('#hrxLateF').hidden = m !== 'late';
  $('#hrxHoursF').hidden = m !== 'hours';
  $('#hrxText').placeholder = HR_PLACEHOLDER[m];
  if (m === 'late') { if (!$('#lateDate').value) $('#lateDate').value = localDay(); checkLate(); }
  if (m === 'hours') { if (!$('#hoursDate').value) $('#hoursDate').value = localDay(); showHoursPreview(); }
}
$('#hrxModes').addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (b) hrSetMode(b.dataset.mode); });
hrSetMode('positive');
function hoursMinutes() { const m = $('#hoursDur').value.match(/^(\d{1,2}):(\d{2})/); return m ? Number(m[1]) * 60 + Number(m[2]) : 0; }
function showHoursPreview() {
  const k = HOUR_KINDS[$('#hoursKind').value], min = hoursMinutes();
  $('#hoursPreview').textContent = !min ? 'Indique la durée.' : k[1] === 2 ? `${hm(min)} supp → +${hm(min * 2)} de récup sur le solde.`
    : `${k[0]} : ${k[1] > 0 ? '+' : '−'}${hm(min)} sur le solde.`;
}
$('#hoursKind').onchange = showHoursPreview;
$('#hoursDur').oninput = showHoursPreview;
// Retard : heure prévue lue dans l'horaire, minutes de retard calculées en direct.
let latePlanned = null;
async function checkLate() {
  latePlanned = null;
  const date = $('#lateDate').value;
  if (!date || !hrSel) { $('#latePlanned').textContent = 'Choisis le jour : l\'outil retrouve l\'heure prévue dans l\'horaire.'; $('#latePlanned').className = 'late-planned'; return; }
  const j = await call('/api/hr/late-check', { month, empId: hrSel, date });
  if (j.error) { $('#latePlanned').textContent = j.error; $('#latePlanned').className = 'late-planned bad'; return; }
  latePlanned = j.planned;
  showLateDelay();
}
function showLateDelay() {
  if (!latePlanned) return;
  let txt = `Devait commencer à ${latePlanned.startLabel} (${latePlanned.label}).`, cls = 'late-planned ok';
  const m = $('#lateTime').value.match(/^(\d{2}):(\d{2})$/);
  if (m) {
    const min = Number(m[1]) * 60 + Number(m[2]) - latePlanned.start * 60;
    if (min > 0) { txt += ` Arrivé à ${$('#lateTime').value} → ${min >= 60 ? Math.floor(min / 60) + ' h ' + String(min % 60).padStart(2, '0') : min + ' min'} de retard.`; cls = 'late-planned bad'; }
    else txt += ' Arrivé à l\'heure : pas de retard.';
  }
  $('#latePlanned').textContent = txt; $('#latePlanned').className = cls;
}
$('#lateDate').onchange = checkLate;
$('#lateTime').oninput = showLateDelay;
$('#hrxSave').onclick = async () => {
  const b = $('#hrxSave'), text = $('#hrxText').value.trim();
  let path, body;
  if (hrMode === 'positive' || hrMode === 'negative') {
    if (!text) return toast('Écris la remarque');
    path = '/api/hr/add'; body = { empId: hrSel, type: hrMode, text };
  } else if (hrMode === 'late') {
    if (!$('#lateDate').value || !$('#lateTime').value) return toast('Indique le jour et l\'heure d\'arrivée');
    path = '/api/hr/late'; body = { empId: hrSel, date: $('#lateDate').value, time: $('#lateTime').value, comment: text };
  } else {
    if (!$('#hoursDate').value) return toast('Choisis le jour');
    if (!hoursMinutes()) return toast('Indique la durée');
    path = '/api/hr/hours/add'; body = { empId: hrSel, kind: $('#hoursKind').value, date: $('#hoursDate').value, minutes: hoursMinutes(), comment: text };
  }
  b.disabled = true; b.textContent = text ? '✨ Mise au propre…' : 'Enregistrement…';
  try {
    const j = await api(path, body);
    if (hrPending.length) { const files = hrPending; hrPending = []; renderHrPending(); await uploadHrFiles(files, j.noteId || null); }
    $('#hrxText').value = '';
    if (hrMode === 'late') { $('#lateTime').value = ''; checkLate(); }
    hrFilter = 'all'; renderHr();
    toast(j.reformError ? 'Enregistré (texte gardé tel quel : ' + j.reformError + ')' : 'Ajouté au dossier');
  } catch {} finally { b.disabled = false; b.textContent = 'Enregistrer'; }
};
// PDF du dossier (même style que le rapport du Reporting) : fabriqué dans la page (en ligne) ou par le serveur local.
async function hrPdfFile() {
  const r = hrRange(), q = { month, emp: hrSel, from: r.from, label: r.label, app: location.origin + location.pathname };
  if (backend) {
    const out = await backend.handle('GET', '/api/hr-report.pdf', q, {});
    if (!out.pdf) throw new Error((out.json && out.json.error) || 'PDF impossible');
    return new File([out.pdf], out.filename, { type: 'application/pdf' });
  }
  const res = await fetch('/api/hr-report.pdf?' + new URLSearchParams(q));
  if (!res.ok || !(res.headers.get('Content-Type') || '').includes('pdf')) throw new Error('PDF impossible');
  const name = (/filename="?([^";]+)/.exec(res.headers.get('Content-Disposition') || '') || [])[1] || 'dossier-rh.pdf';
  return new File([await res.arrayBuffer()], name, { type: 'application/pdf' });
}
$('#hrPdf').onclick = async () => { try { saveFile(await hrPdfFile()); } catch (e) { toast(e.message); } };
$('#hrShare').onclick = async () => {
  try {
    const file = await hrPdfFile();
    const emp = hrEmps().find(x => x.id === hrSel), title = `Dossier RH · ${emp ? emp.name : ''} · ${hrRange().label}`;
    // Menu « Partager » du téléphone (mail, WhatsApp, Teams…) ; sinon le PDF est téléchargé.
    if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title });
    else { saveFile(file); toast('Partage non disponible ici : le PDF est téléchargé.'); }
  } catch (e) { if (e.name !== 'AbortError') toast(e.message); }
};
// Excel : toute l'équipe, ou seulement la personne ouverte.
$('#hrExportNotes').onclick = () => downloadXlsx('/api/export-hr.xlsx', hrSel ? { emp: hrSel } : {});
$('#hrExportHours').onclick = () => downloadXlsx('/api/export-hours.xlsx', hrSel ? { emp: hrSel } : {});

// ----- Espace employé : son horaire publié, l'équipe, ses zones du jour et ses heures -----
let meTab = 'home', meWeek = null;
// Pages de l'espace employé (menu de gauche) : titre et phrase sous le titre.
const ME_PAGES = { home: ['Mon espace', 'Ce qui t\'attend, ta semaine et l\'équipe du jour.'], mine: ['Mon horaire', 'Tes jours de travail, en semaine ou en mois.'], team: ['Horaire de l\'équipe', 'Toute l\'équipe, en semaine ou en mois.'],
  hours: ['Compteur d\'heures', 'Tes heures supp, tes heures à faire et ta récup.'], req: ['Mes demandes', 'Congé, RTT, récup, maladie ou échange de shift avec un collègue.'], punch: ['Mon pointage', 'Tes arrivées et départs pointés avec le QR code.'], news: ['Annonces', 'Les messages de ton chef.'], docs: ['Documents', 'À lire et à approuver : règlement, consignes, procédures.'] };
function meNav() {
  if (!ME_PAGES[meTab]) meTab = 'home';
  if (typeof histSync === 'function') setTimeout(histSync);
  document.querySelectorAll('.nav[data-me]').forEach(b => b.classList.toggle('on', document.body.dataset.page === 'me' && b.dataset.me === meTab));
  if (document.body.dataset.page === 'me') { $('#pageTitle').textContent = ME_PAGES[meTab][0]; $('#pageSub').textContent = ME_PAGES[meTab][1]; }
}
// Vue de l'horaire dans l'espace employé : la semaine ou tout le mois (par défaut). Gardée sur l'appareil.
let meScope = (() => { try { return localStorage.getItem('meScope') === 'week' ? 'week' : 'month'; } catch { return 'month'; } })(), meYm = null;
const ME_OFF = OFF;
const ME_SHORT = SHORT;
const DOW_FR = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const DOW_LONG = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const mondayOf = d => addDay(d, -((new Date(d + 'T12:00:00').getDay() + 6) % 7));
const meMonth = date => data.me.months.find(m => m.ym === date.slice(0, 7));
const meDay = date => { const m = meMonth(date); return m && m.days.find(d => d.date === date); };
// Case d'une personne un jour donné : undefined si le mois n'est pas publié, null si rien ce jour-là.
const meCell = (date, id = data.me.id) => { const m = meMonth(date); if (!m) return undefined; const r = m.rows.find(x => x.id === id); return (r && r.cells[date]) || null; };
const cellHours = c => c && c.w ? parseInt(shiftDur(c.w)) || 0 : 0;
const shiftKey = c => ({ '8-16': '8-16', '10-18': '10-18', '12-20': '12-20', FOOT: 'FOOT' })[c.s] || 'OTHER';
// « 8-16 » → « 08:00 – 16:00 », même sur téléphone (il y a la place dans l'espace employé).
const niceTimes = w => String(w).replace('⚽', '').trim().replace(/(\d{1,2})\s*-\s*(\d{1,2})/, (_, a, b) => `${a.padStart(2, '0')}:00 – ${(b === '0' ? '00' : b).padStart(2, '0')}:00`);

function renderEmployee() {
  document.body.classList.add('employee');
  applyWorkspace();
  if (!renderEmployee.news) { renderEmployee.news = true; setTimeout(loadMeNews); setTimeout(loadMeDocs); }
  document.body.classList.remove('readonly');
  $('#accountBtn').hidden = data.account.mode !== 'cloud';
  if (!EMP_PAGES.includes(document.body.dataset.page)) go('me');
  renderMe();
  if (document.body.dataset.page === 'settings') renderSetValues();
  if (document.body.dataset.page === 'stats') renderStatsPage(data.stats ? { stats: data.stats.rows, month: data.stats.month } : null);
}
// Zone de la personne maintenant (ou la prochaine aujourd'hui).
function myZoneNow() {
  const z = data.me.zones; if (!z || z.closed) return '';
  const p = z.people.find(x => x.id === data.me.id); if (!p) return '';
  const h = new Date().getHours(), i = z.slots.findIndex(s => s.start <= h && h < s.end);
  const k = i >= 0 && p.cells[i] ? i : p.cells.findIndex((c, j) => c && z.slots[j].start > h);
  if (k < 0) return '';
  return `${k === i ? 'maintenant' : 'à ' + z.slots[k].start + 'h'} : <b>${esc(zoneName(p.cells[k], z))}</b>`;
}
const zoneName = (code, z) => code === 'D' ? 'Dispatch' : code === 'T' ? 'Toutes les zones' : ((z.zones.find(x => x.code === code) || {}).name || code) + (((z.zones.find(x => x.code === code) || {}).place) ? ' · ' + z.zones.find(x => x.code === code).place : '');

function renderMe() {
  const me = data.me; if (!me) return;
  if (!meWeek) meWeek = mondayOf(me.today);
  if (!meYm) meYm = me.today.slice(0, 7);
  document.querySelectorAll('#meTabs [data-t]').forEach(b => b.classList.toggle('on', b.dataset.t === meTab));
  const c = meCell(me.today), zone = myZoneNow();
  // Prochain jour de travail après aujourd'hui (dans les mois publiés).
  let next = null;
  for (let d = addDay(me.today, 1), k = 0; k < 40 && !next; d = addDay(d, 1), k++) { const x = meCell(d); if (x === undefined) break; if (x && x.w) next = { d, c: x }; }
  const nd = next && new Date(next.d + 'T12:00:00');
  $('#meHero').innerHTML = `<i class="hrx-av xl ${hrAv(me.id)}">${esc(initials(me.name))}</i>
    <div class="me-hello"><h2>Bonjour ${esc(me.name.split(' ')[0] || '')} 👋</h2>
      <p>${c === undefined ? "L'horaire de ce mois n'est pas encore publié."
        : c && c.w ? `Aujourd'hui : <b>${esc(niceTimes(c.w))}</b>${zone ? ` · ${zone}` : ''}`
        : `Aujourd'hui : <b>${c ? esc(ME_OFF[c.o] || c.o) : 'pas de travail'}</b>`}</p>
      ${next ? `<p class="muted">Prochain travail : ${DOW_FR[nd.getDay()]} ${nd.getDate()} ${MONTHS[nd.getMonth()]} · ${esc(niceTimes(next.c.w))}</p>` : ''}
      ${(me.hours || []).length ? (b => `<button class="me-counter-chip ${b > 0 ? 'pos' : b < 0 ? 'neg' : ''}" id="meCounterGo">⏱ Compteur : <b>${b ? (b > 0 ? '+' : '−') + hm(Math.abs(b)) : '0h00'}</b> ${b > 0 ? 'à récupérer' : b < 0 ? 'à faire' : '· à jour'}</button>`)(meBalance()) : ''}</div>`;
  phDock(false);
  meNav();
  $('#meHero').hidden = meTab !== 'home';
  if (meTab === 'photos') { $('#meBody').innerHTML = ''; phDock(true); loadPhotos(); return; }
  setTimeout(() => { if (meFocus && ['news', 'docs'].includes(meTab)) meFocusCard(); });
  $('#meBody').innerHTML = meTab === 'home' ? meHomeHtml() : meTab === 'mine' ? meMine() : meTab === 'team' ? meTeam() : meTab === 'zones' ? meZones() : meTab === 'punch' ? mePunchHtml() : meTab === 'req' ? meReqHtml() : meTab === 'news' ? meNewsHtml() : meTab === 'docs' ? meDocsHtml() : meHoursHtml();
}
// Accueil de l'espace employé (tableau de bord, 04/12/2026) : ce qui attend une action, la semaine, l'équipe du jour.
// Les menus restent dans le menu de gauche.
function meHomeHtml() {
  const me = data.me, s = (n, w) => n + ' ' + w + (n > 1 ? 's' : '');
  // À faire
  const todo = [];
  const news = (meNews || []).filter(n => !n.readAt), docs = (meDocs || []).filter(d => !d.approvedAt), swaps = swapForMe(), pend = (me.requests || []).filter(r => r.status === 'pending');
  if (docs.length) todo.push({ go: 'data-me-go="docs"', ic: '📄', t: docs.length > 1 ? s(docs.length, 'document') + ' à lire et approuver' : 'À approuver : ' + esc(docs[0].title), a: 'Ouvrir', imp: true });
  if (news.length) todo.push({ go: 'data-me-go="news"', ic: '📣', t: news.length > 1 ? s(news.length, 'annonce') + ' à lire' : 'Annonce : ' + esc(news[0].title), a: 'Lire', imp: news.some(n => n.important) });
  if (swaps.length) todo.push({ go: 'data-me-go="req" data-rk-go="SWAP"', ic: '🔁', t: swaps.length > 1 ? s(swaps.length, 'échange') + ' de shift proposés' : "Un collègue te propose d'échanger ton shift", a: 'Répondre', imp: true });
  if (pend.length) todo.push({ go: 'data-me-go="req"', ic: '✉️', t: pend.length > 1 ? s(pend.length, 'demande') + ' en attente de réponse du chef' : 'Ta demande attend la réponse du chef', a: 'Voir' });
  const todoHtml = `<section class="card me-dash-card me-todo"><div class="card-head"><h3>À faire</h3>${todo.length ? `<span class="me-count">${todo.length}</span>` : ''}</div>
    ${todo.length ? `<div class="me-todo-list">${todo.map(x => `<button class="me-todo-item ${x.imp ? 'imp' : ''}" ${x.go}><span class="me-todo-ic">${x.ic}</span><span class="me-todo-t">${x.t}</span><span class="me-todo-a">${x.a} ›</span></button>`).join('')}</div>`
      : '<p class="me-todo-ok">✓ Rien à faire, tout est à jour.</p>'}</section>`;
  // Ma semaine
  const mon = mondayOf(me.today);
  let total = 0;
  const days = [...Array(7)].map((_, i) => {
    const d = addDay(mon, i), c = meCell(d), dt = new Date(d + 'T12:00:00');
    let what;
    if (c === undefined) what = '<span class="me-wk-s np">—</span>';
    else if (c && c.w) { total += cellHours(c); what = `<span class="me-wk-s c-${shiftKey(c)}">${esc(String(c.w).replace('⚽', '').trim())}${c.s === 'FOOT' ? ' ⚽' : ''}</span>`; }
    else what = `<span class="me-wk-s off" title="${esc(c ? (ME_OFF[c.o] || c.o) : 'Libre')}">${esc(c ? (ME_OFF[c.o] || c.o) : 'Libre')}</span>`;
    return `<button class="me-wk-day ${d === me.today ? 'today' : d < me.today ? 'past' : ''}" data-me-go="mine" aria-label="${DOW_LONG[dt.getDay()]} ${dt.getDate()}"><small>${DOW_FR[dt.getDay()]}</small><b>${dt.getDate()}</b>${what}</button>`;
  });
  const published = meCell(mon) !== undefined || meCell(addDay(mon, 6)) !== undefined;
  const weekHtml = `<section class="card me-dash-card me-wk"><div class="card-head"><h3>Ma semaine</h3><button class="ghost" data-me-go="mine">Tout voir ›</button></div>
    <div class="me-wk-days">${days.join('')}</div>
    <p class="muted small">${published ? `${total} h prévues cette semaine` : "L'horaire de cette semaine n'est pas encore publié."}</p></section>`;
  // Avec toi aujourd'hui
  const m = meMonth(me.today), mine = meCell(me.today);
  const mates = m ? m.rows.filter(r => r.id !== me.id && r.cells[me.today] && r.cells[me.today].w)
    .map(r => ({ id: r.id, name: r.name, chef: r.chef, w: r.cells[me.today].w })).sort((a, b) => String(a.w).localeCompare(String(b.w), 'fr', { numeric: true })) : [];
  const withHtml = `<section class="card me-dash-card me-with"><div class="card-head"><h3>${mine && mine.w ? 'Avec toi aujourd\'hui' : 'Au travail aujourd\'hui'}</h3><button class="ghost" data-me-go="team">Équipe ›</button></div>
    ${!m ? "<p class=\"muted\">L'horaire de ce mois n'est pas encore publié.</p>" : mates.length ? `<ul class="me-with-list">${mates.map(p => `<li><i class="hrx-av ${hrAv(p.id)}">${esc(initials(p.name))}</i><span><b>${esc(p.name.split(' ')[0])}</b>${p.chef ? '<small>Chef terrain</small>' : ''}</span><span class="me-with-w">${esc(niceTimes(p.w))}</span></li>`).join('')}</ul>`
      : '<p class="muted">Personne d\'autre ne travaille aujourd\'hui.</p>'}</section>`;
  return `<div id="mePushAsk">${pushAskHtml()}</div><div class="me-dash">${todoHtml}${weekHtml}${withHtml}</div>`;
}
// Ancienne page d'accueil (raccourcis vers chaque partie), gardée sans être affichée.
function meTilesHtml() {
  const me = data.me, c = meCell(me.today), bal = meBalance(), pend = (me.requests || []).filter(r => r.status === 'pending').length;
  const tile = (attr, icon, title, big, small) => `<button class="me-tile" ${attr}><span class="me-tile-ic">${icon}</span><b>${title}</b>${big ? `<span class="me-tile-big">${big}</span>` : ''}<small>${small}</small></button>`;
  return `${meDocsBanner()}${meNewsBanner()}<div class="me-tiles">
    ${tile('data-me-go="mine"', '🗓', 'Mon horaire', c === undefined ? '' : c && c.w ? esc(niceTimes(c.w)) : c ? esc(ME_OFF[c.o] || c.o) : 'Libre', c === undefined ? 'Pas encore publié' : 'aujourd\'hui · semaine ou mois')}
    ${tile('data-me-go="team"', '👥', 'Horaire de l\'équipe', '', 'qui travaille quand')}
    ${tile('data-me-go="hours"', '⏱', 'Compteur d\'heures', (bal > 0 ? '+' : bal < 0 ? '−' : '') + hm(Math.abs(bal)), bal > 0 ? 'à récupérer' : bal < 0 ? 'à faire' : 'à jour')}
    ${tile('data-me-go="req"', '✉️', 'Mes demandes', swapForMe().length ? swapForMe().length + ' échange' + (swapForMe().length > 1 ? 's' : '') + ' proposé' + (swapForMe().length > 1 ? 's' : '') : pend ? pend + ' en attente' : '', 'congé, maladie, échange')}
    ${tile('data-me-go="punch"', '📲', 'Mon pointage', '', 'arrivées et départs')}
    ${tile('data-go="zones"', '📍', 'Zones du jour', '', 'où je suis, heure par heure')}
    ${tile('data-me-go="news"', '📣', 'Annonces', (meNews || []).filter(n => !n.readAt).length ? (meNews || []).filter(n => !n.readAt).length + ' à lire' : '', 'les messages du chef')}
    ${tile('data-go="checklists"', '☑️', 'Checklists', '', 'début et fin de service')}
    ${tile('data-go="photos"', '📷', 'Photos', '', 'ajouter une photo')}
    ${tile('data-go="log"', '📝', 'Reporting', '', 'les événements du jour')}
    ${tile('data-go="agenda"', '📅', 'Agenda', '', 'tâches et livraisons')}
  </div>`;
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-me-go], .nav[data-me]'); if (!t || !data || !data.me) return;
  meTab = t.dataset.meGo || t.dataset.me;
  if (t.dataset.rkGo) meReqKind = t.dataset.rkGo; // ex. « À faire » › échange proposé : ouvre directement les échanges
  if (document.body.dataset.page !== 'me') go('me');
  if (meTab === 'news') loadMeNews(); if (meTab === 'docs') loadMeDocs();
  renderMe(); window.scrollTo(0, 0);
});
function meWeekNav() {
  const sw = `<div class="me-scope"><button class="${meScope === 'week' ? 'on' : ''}" data-ms="week">Semaine</button><button class="${meScope === 'month' ? 'on' : ''}" data-ms="month">Mois</button></div>`;
  if (meScope === 'month') {
    const [y, m] = meYm.split('-').map(Number);
    return `${sw}<div class="me-weeknav"><button class="icon-btn" data-mm="-1" aria-label="Mois précédent">‹</button>
      <span>${MONTHS[m - 1]} ${y}</span>
      <button class="icon-btn" data-mm="1" aria-label="Mois suivant">›</button>${meYm !== data.me.today.slice(0, 7) ? '<button class="ghost" data-mm="0">Ce mois</button>' : ''}</div>`;
  }
  const a = new Date(meWeek + 'T12:00:00'), b = new Date(addDay(meWeek, 6) + 'T12:00:00');
  return `${sw}<div class="me-weeknav"><button class="icon-btn" data-mw="-7" aria-label="Semaine précédente">‹</button>
    <span>Semaine du ${a.getDate()}${a.getMonth() !== b.getMonth() ? ' ' + MONTHS[a.getMonth()] : ''} au ${b.getDate()} ${MONTHS[b.getMonth()]}</span>
    <button class="icon-btn" data-mw="7" aria-label="Semaine suivante">›</button>${meWeek !== mondayOf(data.me.today) ? '<button class="ghost" data-mw="0">Cette semaine</button>' : ''}</div>`;
}
// Jours affichés : les 7 jours de la semaine, ou tous les jours du mois choisi.
const weekDates = () => {
  if (meScope !== 'month') return [...Array(7)].map((_, i) => addDay(meWeek, i));
  const out = []; for (let d = meYm + '-01'; d.slice(0, 7) === meYm; d = addDay(d, 1)) out.push(d);
  return out;
};
function meMine() {
  let total = 0;
  const rows = weekDates().map(d => {
    const c = meCell(d), info = meDay(d), dt = new Date(d + 'T12:00:00');
    let what;
    if (c === undefined) what = '<span class="me-np">Pas encore publié</span>';
    else if (c && c.w) { total += cellHours(c); what = `<span class="me-shift c-${shiftKey(c)}"><b>${esc(niceTimes(c.w))}</b><small>${shiftDur(c.w)}${c.s === 'FOOT' ? ' · ⚽ Foot' : ''}</small></span>`; }
    else what = `<span class="me-off">${c ? esc(ME_OFF[c.o] || c.o) : 'Pas de travail'}</span>`;
    const tags = [info && info.holiday ? `🎉 ${esc(info.holiday)}` : '', info && info.match ? `⚽ ${esc(info.match.opponent)}${info.match.time ? ' · ' + esc(info.match.time) : ''}` : '', info && info.open ? '🛍 Dimanche d\'ouverture' : '']
      .filter(Boolean).map(x => `<span class="tag">${x}</span>`).join('');
    const mo = new Date(mondayOf(d) + 'T12:00:00');
    const sep = meScope === 'month' && (dt.getDay() === 1 || dt.getDate() === 1) ? `<div class="me-wsep">Semaine du ${mo.getDate()} ${MONTHS[mo.getMonth()].toLowerCase()}</div>` : '';
    return `${sep}<div class="me-day ${d === data.me.today ? 'today' : ''}"><div class="me-date"><span>${DOW_LONG[dt.getDay()]}</span><b>${dt.getDate()}</b></div>
      <div class="me-what">${what}${tags ? `<div class="me-tags">${tags}</div>` : ''}</div></div>`;
  }).join('');
  return `${meWeekNav()}<div class="card me-week">${rows}</div><p class="me-total"><b>${total}h</b> ${meScope === 'month' ? 'ce mois-ci' : 'cette semaine'}</p>`;
}
// L'équipe de la semaine, comme la feuille affichée au bureau.
function meTeam() {
  const days = weekDates(), ms = [...new Set(days.map(d => d.slice(0, 7)))].map(ym => data.me.months.find(m => m.ym === ym)).filter(Boolean);
  if (!ms.length) return `${meWeekNav()}<div class="card hrx-empty"><span>🗓</span><p>Pas encore publié</p><small>L'horaire ${meScope === 'month' ? 'de ce mois' : 'de cette semaine'} apparaîtra ici quand il sera publié.</small></div>`;
  const wide = meScope !== 'month';
  const people = [];
  for (const m of ms) for (const r of m.rows) if (!people.some(p => p.id === r.id)) people.push({ id: r.id, name: r.name, chef: r.chef });
  const cellAt = (id, d) => { const m = meMonth(d); const r = m && m.rows.find(x => x.id === id); return m ? (r && r.cells[d]) || null : undefined; };
  // Case publiée → même rendu que dans l'horaire des chefs.
  const asCell = c => !c ? null : c.w ? { kind: 'work', label: c.w, shift: c.s } : { kind: 'off', code: c.o };
  const colCls = d => { const x = new Date(d + 'T12:00:00').getDay(); return [x === 1 ? 'monday' : '', x === 6 ? 'sat' : ''].join(' '); };
  let h = '<thead><tr><th class="name">Employé</th>';
  for (const d of days) { const dt = new Date(d + 'T12:00:00'); h += `<th class="${colCls(d)} ${d === data.me.today ? 'today' : ''}"><span class="d">${DOW_FR[dt.getDay()]}</span>${wide ? ' ' : '<br>'}<span class="n">${dt.getDate()}</span></th>`; }
  h += '</tr></thead><tbody>';
  people.forEach((p, k) => {
    const hrs = days.reduce((t, d) => t + cellHours(cellAt(p.id, d)), 0);
    h += `<tr class="${p.chef ? 'chef' : k > 0 && people[k - 1].chef ? 'sep' : ''} ${p.id === data.me.id ? 'mine' : ''}"><td class="name"><div class="namebox"><i class="av ${avColor(p.id)}">${esc(initials(p.name))}</i><span>${esc(innerWidth < 700 ? p.name.split(' ')[0] : p.name)}${p.chef ? '<small>Chef terrain</small>' : ''}${hrs ? `<small class="hrs">${hrs}h ${wide ? 'cette semaine' : 'ce mois'}</small>` : ''}</span></div></td>`;
    for (const d of days) { const c = cellAt(p.id, d); h += `<td class="cell ${colCls(d)}">${c === undefined ? '<span class="me-np">·</span>' : cellHtml(asCell(c), p.chef, wide)}</td>`; }
    h += '</tr>';
  });
  const stud = [];
  for (const m of ms) for (const st of m.students) { const ex = stud.find(x => x.name === st.name); if (ex) Object.assign(ex.cells, st.cells); else stud.push({ name: st.name, cells: { ...st.cells } }); }
  stud.filter(st => days.some(d => st.cells[d] && st.cells[d].w)).forEach((st, k) => {
    h += `<tr class="student ${k === 0 ? 'sep' : ''}"><td class="name">${esc(st.name)}${k === 0 ? '<small>Étudiants</small>' : ''}</td>`;
    for (const d of days) { const c = st.cells[d]; h += `<td class="cell ${colCls(d)}">${c && c.w ? `<span class="c-STUDENT"><b class="t">${esc(wide ? fullTimes(c.w.replace('⚽', '').trim()) : c.w.replace('⚽', '').trim())}</b>${wide && shiftDur(c.w) ? `<small class="dur">${shiftDur(c.w)}</small>` : ''}</span>` : ''}</td>`; }
    h += '</tr>';
  });
  h += '</tbody>';
  return `${meWeekNav()}<div class="tablewrap card flat me-tablewrap"><table class="me-grid${wide ? ' week' : ''}">${h}</table></div>`;
}
// Zones du jour : son parcours heure par heure, puis toute l'équipe.
function meZones() {
  const z = data.me.zones;
  if (!z) return `<div class="card hrx-empty"><span>📍</span><p>Pas de zones pour aujourd'hui</p><small>Elles apparaissent quand l'horaire du mois est publié.</small></div>`;
  if (z.closed) return `<div class="card hrx-empty"><span>🔒</span><p>Parking fermé aujourd'hui</p></div>`;
  const p = z.people.find(x => x.id === data.me.id), h = new Date().getHours();
  const zc = code => code === 'D' ? 'zD' : code === 'T' ? 'zT' : 'z' + String(code).slice(1);
  const mine = p ? z.slots.map((s, i) => p.cells[i] ? `<li class="${s.start <= h && h < s.end ? 'now' : s.end <= h ? 'past' : ''}"><span class="t">${s.start}h – ${s.end}h</span>
      <span class="zn ${zc(p.cells[i])}">${esc(zoneName(p.cells[i], z))}</span>${p.pause && p.pause.slot === i ? `<span class="tag">☕ Pause ${esc(p.pause.start)} – ${esc(p.pause.end)}</span>` : ''}</li>` : '').join('') : '';
  const team = `<table class="me-zt"><thead><tr><th></th>${z.people.map(x => `<th class="${x.id === data.me.id ? 'mine' : ''}">${esc(x.name)}</th>`).join('')}</tr></thead><tbody>`
    + z.slots.map((s, i) => `<tr class="${s.start <= h && h < s.end ? 'now' : ''}"><th>${s.start}h</th>${z.people.map(x => `<td>${x.cells[i] ? `<span class="${zc(x.cells[i])}">${x.cells[i] === 'D' ? 'Disp.' : x.cells[i] === 'T' ? 'Tout' : 'Z' + String(x.cells[i]).slice(1)}</span>` : ''}${x.pause && x.pause.slot === i ? ' ☕' : ''}</td>`).join('')}</tr>`).join('') + '</tbody></table>';
  return `${p ? `<div class="card"><h3>Ton parcours aujourd'hui</h3><ol class="me-path">${mine}</ol></div>` : '<div class="card hrx-empty"><span>🙂</span><p>Tu ne travailles pas aujourd\'hui</p></div>'}
    <div class="card me-teamcard"><h3>Toute l'équipe</h3>${team}</div>`;
}
// Compteur d'heures : 40 h par semaine (8 h de moins par jour de RTT) ; congé, maladie et formation comptent 8 h.
// Compteur d'heures de l'employé : solde (en sa faveur = récup à prendre, en négatif = heures à faire), détail et historique.
let meHistAll = false;
function meBalance() { return (data.me.hours || []).reduce((m, h) => m + h.minutes * (HOUR_KINDS[h.kind] || [0, 0])[1], 0); }
function meCounterHtml() {
  const hs = data.me.hours || [], bal = meBalance();
  const sum = k => hs.filter(h => h.kind === k).reduce((m, h) => m + h.minutes, 0);
  const supp = sum('supp'), afaire = sum('afaire'), recup = sum('recup'), ratt = sum('rattrape');
  const sign = bal > 0 ? 'pos' : bal < 0 ? 'neg' : 'zero';
  return `<div class="card me-counter ${sign}">
      <div class="mc-main"><span class="mc-label">Mon compteur d'heures</span>
        <b class="mc-big">${bal ? (bal > 0 ? '+' : '−') + hm(Math.abs(bal)) : '0h00'}</b>
        <span class="mc-what">${bal > 0 ? `Tu as <b>${hm(bal)}</b> de récup à prendre.` : bal < 0 ? `Tu as <b>${hm(-bal)}</b> à faire (à rattraper).` : 'Tu es à jour : rien à récupérer, rien à faire.'}</span></div>
      <div class="mc-parts">
        <div><span>Heures supp faites</span><b>${hm(supp)}</b><small>= ${hm(supp * 2)} de récup</small></div>
        <div><span>Heures à faire</span><b>${hm(afaire)}</b><small>retards, départs plus tôt…</small></div>
        <div><span>Récup prise</span><b>${hm(recup)}</b><small>déjà récupérée</small></div>
        <div><span>Heures rattrapées</span><b>${hm(ratt)}</b><small>déjà refaites</small></div>
      </div>
      <p class="hint">1 h supp = 2 h de récup. Ton chef met le compteur à jour ; un retard au pointage s'ajoute tout seul en « heures à faire ».</p></div>`;
}
function meHistoryHtml() {
  const hs = (data.me.hours || []).slice().sort((a, b) => a.date.localeCompare(b.date));
  let run = 0;
  const rows = hs.map(h => { const [l, f] = HOUR_KINDS[h.kind] || [h.kind, 0], d = h.minutes * f; run += d; return { h, l, d, run }; }).reverse();
  const show = meHistAll ? rows : rows.slice(0, 15);
  return `<div class="card"><h3>Historique</h3>${rows.length ? `<ul class="me-hlist me-hist">${show.map(r => `<li><span>${fmtDate(r.h.date)}</span>
      <span>${esc(r.l)} · ${hm(r.h.minutes)}${r.h.note ? `<small>${esc(r.h.note)}</small>` : ''}</span>
      <b class="${r.d > 0 ? 'pos' : 'neg'}">${r.d > 0 ? '+' : '−'}${hm(Math.abs(r.d))}</b>
      <em class="${r.run > 0 ? 'pos' : r.run < 0 ? 'neg' : ''}" title="Solde après cette ligne">${r.run > 0 ? '+' : r.run < 0 ? '−' : ''}${hm(Math.abs(r.run))}</em></li>`).join('')}</ul>
      ${rows.length > 15 && !meHistAll ? `<button class="ghost" id="meHistAll">Tout voir (${rows.length} lignes)</button>` : ''}`
    : '<p class="muted">Rien pour le moment.</p>'}<p class="hint">La dernière colonne est ton solde après chaque ligne.</p></div>`;
}
function meHoursHtml() {
  const me = data.me, ym = me.today.slice(0, 7);
  const first = mondayOf(ym + '-01'), weeks = [];
  for (let w = first; w.slice(0, 7) <= ym; w = addDay(w, 7)) weeks.push(w);
  let sumPlan = 0, sumDone = 0, sumTarget = 0;
  const rows = weeks.map(w => {
    let plan = 0, done = 0, rtt = 0, just = 0, missing = false;
    for (let i = 0; i < 7; i++) {
      const d = addDay(w, i), c = meCell(d);
      if (c === undefined) { missing = true; continue; }
      if (c && c.w) { plan += cellHours(c); if (d < me.today) done += cellHours(c); }
      if (c && c.o === 'RTT') rtt++;
      if (c && ['CONGE', 'MALADIE', 'FORMATION', 'ANC', 'PC', 'PATERNITE', 'AT', 'AJ', 'CS', 'FS', 'MS'].includes(c.o)) just += 8;
    }
    const target = 40 - 8 * rtt, diff = plan + just - target;
    if (!missing) { sumPlan += plan + just; sumDone += done; sumTarget += target; }
    const a = new Date(w + 'T12:00:00'), b = new Date(addDay(w, 6) + 'T12:00:00');
    return `<tr class="${w === mondayOf(me.today) ? 'cur' : ''}"><td>${a.getDate()}/${a.getMonth() + 1} → ${b.getDate()}/${b.getMonth() + 1}</td>
      <td>${missing ? '<span class="muted">pas publié</span>' : plan + 'h' + (just ? ` <small>+${just}h justifiées</small>` : '')}</td>
      <td>${target}h${rtt ? ` <small>(${rtt} RTT)</small>` : ''}</td>
      <td>${missing ? '' : `<span class="me-diff ${diff > 0 ? 'pos' : diff < 0 ? 'neg' : ''}">${diff > 0 ? '+' : ''}${diff}h</span>`}</td></tr>`;
  }).join('');
  const counter = meCounterHtml();
  return `${counter}<div class="hrx-stats me-kpis"><div><span>Prévu ce mois</span><b>${sumPlan}h</b><small>semaines publiées</small></div>
      <div><span>Déjà fait</span><b>${sumDone}h</b><small>jusqu'à hier</small></div>
      <div><span>Objectif</span><b>${sumTarget}h</b><small>40 h / semaine, moins les RTT</small></div>
    </div>
    <div class="card"><h3>Semaine par semaine · ${MONTHS[Number(ym.slice(5)) - 1]} ${ym.slice(0, 4)}</h3>
      <table class="list me-hours"><tr><th>Semaine</th><th>Prévu</th><th>Objectif</th><th>Écart</th></tr>${rows}</table>
      <p class="hint">Les semaines vont du lundi au dimanche. Congé, maladie et formation comptent 8 h ; une récup compte 0 h (elle rattrape des heures déjà faites).</p></div>
    ${meHistoryHtml()}`;
}
$('#meTabs').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { meTab = b.dataset.t; renderMe(); } });
$('#meHero').addEventListener('click', e => { if (e.target.closest('#meCounterGo')) { meTab = 'hours'; renderMe(); $('#meBody').scrollIntoView({ behavior: 'smooth', block: 'start' }); } });
document.addEventListener('click', e => { if (e.target.id === 'meHistAll') { meHistAll = true; renderMe(); } });
$('#meBody').addEventListener('click', e => {
  const s = e.target.closest('[data-ms]');
  if (s) { meScope = s.dataset.ms; try { localStorage.setItem('meScope', meScope); } catch {} return renderMe(); }
  const mm = e.target.closest('[data-mm]');
  if (mm) {
    if (mm.dataset.mm === '0') meYm = data.me.today.slice(0, 7);
    else { const [y, m] = meYm.split('-').map(Number), x = new Date(y, m - 1 + Number(mm.dataset.mm), 1); meYm = `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; }
    return renderMe();
  }
  const b = e.target.closest('[data-mw]'); if (!b) return;
  meWeek = b.dataset.mw === '0' ? mondayOf(data.me.today) : addDay(meWeek, Number(b.dataset.mw)); renderMe();
});

// ----- Notifications sur le téléphone (Web Push, en ligne seulement) -----
// Chaque alerte de la cloche part aussi sur les appareils où la personne a activé les notifications ; elle peut couper
// certains types. Touchée, la notification ouvre l'outil sur la bonne page (#notif=<genre>, ou message du service worker).
let pendingNotif = null, pushState = null;
const PUSH_OK = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const IS_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
const IS_APP = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
// En ligne seulement (la version locale n'a pas de serveur d'envoi).
const pushAvailable = () => !!(backend && data && data.account && data.account.mode === 'cloud');
const PUSH_CATS = {
  emp: [['horaire', 'Mon horaire publié ou changé'], ['echanges', 'Échanges de shift'], ['demandes', 'Réponses à mes demandes'], ['annonces', 'Annonces'], ['documents', 'Documents à approuver'], ['autres', 'Autres alertes']],
  chef: [['demandes', 'Demandes de congé, RTT, récup'], ['echanges', 'Échanges de shift à valider'], ['maladies', 'Maladies signalées'], ['checklists', 'Problèmes dans les checklists'], ['autres', 'Autres alertes']],
};
const b64u = s => { const r = atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, c => c.charCodeAt(0)); };
const pushSub = async () => (await navigator.serviceWorker.ready).pushManager.getSubscription();
async function pushEnable() {
  if (!PUSH_OK()) throw new Error(IS_IOS && !IS_APP() ? "Sur iPhone, ajoute d'abord l'outil à l'écran d'accueil." : 'Ce navigateur ne gère pas les notifications.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error(perm === 'denied' ? 'Les notifications sont bloquées pour ce site : autorise-les dans les réglages du navigateur, puis réessaie.' : 'Notifications pas autorisées.');
  const { publicKey } = await getApi('/api/push/key', { month });
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(publicKey) });
  await invApi('/api/push/subscribe', { sub: sub.toJSON(), app: location.origin + location.pathname, ua: navigator.userAgent.slice(0, 300), month });
}
async function pushDisable() {
  const sub = await pushSub().catch(() => null);
  if (sub) { await invApi('/api/push/unsubscribe', { endpoint: sub.endpoint, month }).catch(() => {}); await sub.unsubscribe().catch(() => {}); }
}
async function pushLoadState() {
  const sub = PUSH_OK() ? await pushSub().catch(() => null) : null;
  let muted = [];
  try {
    const j = await call('/api/push/state', { month }), devices = j.devices || [];
    const mine = devices.find(d => sub && d.endpoint === sub.endpoint) || devices[0]; muted = (mine && mine.muted) || [];
    // Abonné sur le téléphone mais pas enregistré en ligne (ex. erreur à l'activation) : réenregistré sans rien demander.
    if (sub && !j.error && !devices.some(d => d.endpoint === sub.endpoint)) await call('/api/push/subscribe', { sub: sub.toJSON(), app: location.origin + location.pathname, ua: navigator.userAgent.slice(0, 300), month }).catch(() => null);
  } catch {}
  pushState = { on: !!sub, muted, perm: 'Notification' in window ? Notification.permission : 'unsupported' };
  return pushState;
}
function pushDlgHtml(st) {
  const cats = PUSH_CATS[document.body.classList.contains('employee') ? 'emp' : 'chef'];
  const head = '<div class="dlg-head"><h3>Notifications sur ce téléphone</h3><button type="button" class="ghost" data-push="close" aria-label="Fermer">✕</button></div>';
  if (!pushAvailable()) return head + '<p class="muted">Les notifications marchent dans l\'outil en ligne (app.lintel.be).</p>';
  if (!PUSH_OK()) return head + (IS_IOS && !IS_APP()
    ? '<div class="push-howto"><p><b>Sur iPhone, une étape d\'abord :</b></p><ol><li>Touche le bouton <b>Partager</b> de Safari (le carré avec une flèche).</li><li>Choisis <b>« Sur l\'écran d\'accueil »</b>.</li><li>Ouvre l\'outil depuis la nouvelle icône, puis reviens ici pour activer.</li></ol></div>'
    : '<p class="muted">Ce navigateur ne gère pas les notifications. Utilise Chrome, Edge ou Safari à jour.</p>');
  if (!st) return head + '<p class="muted">Chargement…</p>';
  const blocked = st.perm === 'denied';
  return head + `<div class="push-state ${st.on ? 'on' : ''}"><span class="push-dot"></span><div><b>${st.on ? 'Activées sur cet appareil' : 'Pas activées sur cet appareil'}</b>
      <p class="muted">${st.on ? 'Les alertes arrivent ici, même quand l\'outil est fermé.' : blocked ? 'Bloquées dans les réglages du navigateur : autorise les notifications pour ce site, puis réessaie.' : 'Active-les pour recevoir les alertes tout de suite, même téléphone en veille.'}</p></div></div>
    <div class="row push-actions">${st.on ? '<button type="button" data-push="test">Envoyer un essai</button><button type="button" class="ghost danger" data-push="off">Désactiver ici</button>' : `<button type="button" class="primary" data-push="on" ${blocked ? 'disabled' : ''}>Activer les notifications</button>`}</div>
    ${st.on ? `<h4>Ce que tu reçois</h4><div class="push-cats">${cats.map(([k, l]) => `<label class="push-cat"><span>${l}</span><input type="checkbox" role="switch" data-cat="${k}" ${st.muted.includes(k) ? '' : 'checked'}></label>`).join('')}</div>
      <p class="muted small">Ces choix valent pour tous tes appareils.</p>` : ''}`;
}
async function openPushDlg() {
  let d = $('#pushDlg');
  if (!d) {
    d = document.createElement('dialog'); d.id = 'pushDlg'; d.className = 'push-dlg'; document.body.appendChild(d);
    d.addEventListener('click', async e => {
      const b = e.target.closest('[data-push]'); if (!b) return;
      const act = b.dataset.push;
      if (act === 'close') return d.close();
      b.disabled = true;
      try {
        if (act === 'on') { await pushEnable(); toast('Notifications activées sur ce téléphone'); }
        if (act === 'off') { await pushDisable(); toast('Notifications désactivées ici'); }
        if (act === 'test') { const r = await invApi('/api/push/test', { month }); toast(r && r.sent ? 'Essai envoyé : regarde ton téléphone' : 'Essai pas reçu : réessaie'); }
      } catch (err) { if (err && err.message) toast(err.message); }
      d.innerHTML = pushDlgHtml(await pushLoadState()); pushRefreshAsk(); renderSetPush();
    });
    d.addEventListener('change', async e => {
      const c = e.target.closest('[data-cat]'); if (!c) return;
      const muted = [...d.querySelectorAll('[data-cat]')].filter(x => !x.checked).map(x => x.dataset.cat);
      try { await invApi('/api/push/prefs', { muted, month }); pushState.muted = muted; toast('Réglage enregistré'); } catch { c.checked = !c.checked; }
    });
  }
  d.innerHTML = pushDlgHtml(null); d.showModal();
  if (pushAvailable() && PUSH_OK()) d.innerHTML = pushDlgHtml(await pushLoadState());
}
// Bandeau sur l'accueil (chef : tableau de bord ; employé : Mon espace) tant que ce n'est ni activé ni refusé.
function pushAskWanted() {
  if (!pushAvailable()) return false;
  try { if (Date.now() < Number(localStorage.getItem('pushAskLater') || 0)) return false; } catch {}
  if (IS_IOS && !IS_APP() && !PUSH_OK()) return 'ios';
  return PUSH_OK() && Notification.permission === 'default' ? 'ask' : false;
}
function pushAskHtml() {
  const w = pushAskWanted(); if (!w) return '';
  return `<div class="card push-ask"><span class="push-ask-ic">🔔</span><div><b>${w === 'ios' ? 'Recevoir les alertes sur ton iPhone' : 'Recevoir les alertes sur ce téléphone ?'}</b>
    <p class="muted">${w === 'ios' ? 'Ajoute d\'abord l\'outil à l\'écran d\'accueil (Partager › « Sur l\'écran d\'accueil »), puis ouvre-le depuis l\'icône.' : 'Horaire, demandes, échanges, annonces : l\'alerte arrive tout de suite, même téléphone en veille.'}</p></div>
    <div class="push-ask-btns">${w === 'ios' ? '<button type="button" data-push-ask="how">Comment faire</button>' : '<button type="button" class="primary" data-push-ask="on">Activer</button>'}<button type="button" class="ghost" data-push-ask="later">Plus tard</button></div></div>`;
}
function pushRefreshAsk() {
  let box = $('#pushAskBox');
  if (!box) { const dash = document.querySelector('section[data-page="dashboard"]'); if (!dash) return; box = document.createElement('div'); box.id = 'pushAskBox'; dash.prepend(box); }
  box.innerHTML = document.body.classList.contains('employee') ? '' : pushAskHtml();
  const me = $('#mePushAsk'); if (me) me.innerHTML = pushAskHtml();
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-push-ask]'); if (!b) return;
  if (b.dataset.pushAsk === 'later') { try { localStorage.setItem('pushAskLater', String(Date.now() + 7 * 864e5)); } catch {} return pushRefreshAsk(); }
  if (b.dataset.pushAsk === 'how') return openPushDlg();
  b.disabled = true;
  try { await pushEnable(); toast('Notifications activées sur ce téléphone'); } catch (err) { if (err && err.message) toast(err.message); }
  pushRefreshAsk(); renderSetPush();
});
// Paramètres › Notifications : l'état sur cet appareil.
async function renderSetPush() {
  const el = $('#setPushInfo'); if (!el) return;
  if (!pushAvailable()) { el.textContent = 'Seulement dans l\'outil en ligne (app.lintel.be).'; return; }
  if (!PUSH_OK()) { el.textContent = IS_IOS && !IS_APP() ? 'Sur iPhone : ajoute d\'abord l\'outil à l\'écran d\'accueil.' : 'Ce navigateur ne gère pas les notifications.'; return; }
  const sub = await pushSub().catch(() => null);
  el.textContent = sub ? 'Activées : les alertes arrivent ici, même outil fermé.' : Notification.permission === 'denied' ? 'Bloquées dans les réglages du navigateur.' : 'Pas activées sur cet appareil.';
}
// Notification touchée alors que l'outil est ouvert : le service worker demande d'ouvrir la page.
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.notif !== undefined && data) notifOpen({ kind: e.data.notif }); });

// ----- Cloche : notifications (employé : les siennes ; direction : celles de la direction) -----
let bellList = [];
async function loadBell() {
  if (!data) return;
  const j = await call('/api/notifications', { month }).catch(() => null);
  if (!j || j.error) return;
  bellList = j.notifications || []; renderBell();
  if (bellSeen === null) bellSeen = true;
  startLive();
  if (pendingNotif) { const kind = pendingNotif; pendingNotif = null; notifOpen({ kind }); }
  pushRefreshAsk();
}
function renderBell() {
  const n = bellList.filter(x => !x.read_at).length;
  $('#bellCount').hidden = !n; $('#bellCount').textContent = n > 9 ? '9+' : n;
  if (!$('#bellPanel').hidden) renderBellPanel();
}
// Où mène une alerte (selon son genre) : un onglet de Mon espace pour l'employé, une page pour le chef.
function notifTarget(n) {
  if (!n || !data || !data.account) return null;
  if (data.account.role === 'employee') return ({ news: { me: 'news' }, doc: { me: 'docs' }, request: { me: 'req', kind: 'CONGE' }, sick: { me: 'req', kind: 'SICK' }, swap: { me: 'req', kind: 'SWAP' },
    publish: { me: 'mine' }, change: { me: 'mine' }, checklist: { go: 'checklists' } })[n.kind] || { me: 'home' };
  return ({ request: { go: 'requests' }, swap: { go: 'requests' }, sick: { go: 'sick' }, checklist: { go: 'checklists' } })[n.kind] || null;
}
function notifOpen(n) {
  const t = notifTarget(n); if (!t) return;
  $('#bellPanel').hidden = true;
  meFocus = ['news', 'docs'].includes(t.me) ? n.title : null; meFocusCard.at = 0;
  if (t.kind && typeof meReqKind !== 'undefined') meReqKind = t.kind;
  const btn = t.me ? document.querySelector(`.nav[data-me="${t.me}"]`) : document.querySelector(`.side-nav .nav[data-go="${t.go}"]:not([data-me])`);
  if (btn) btn.click(); else if (t.go) go(t.go);
  if (t.me === 'req' && document.body.dataset.page === 'me') renderMe();
}
// Chaque notification a sa croix (effacer) ; « Tout effacer » en haut. Effacée = cachée pour soi seulement.
const BELL_X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
function renderBellPanel() {
  $('#bellPanel').innerHTML = `<div class="bell-head"><span>Notifications</span>${bellList.length > 1 ? '<button type="button" class="bell-clear" data-bclear>Tout effacer</button>' : ''}</div>` + (bellList.length ? bellList.map((x, i) => `<div class="bell-item ${x.read_at ? '' : 'new'} ${notifTarget(x) ? 'link' : ''}" ${notifTarget(x) ? `data-bi="${i}" role="button" tabindex="0"` : ''}>
      <b>${esc(x.title)}</b>${x.body ? `<p>${esc(x.body).replace(/\n/g, '<br>')}</p>` : ''}<small>${hrWhen(x.created_at)}${notifTarget(x) ? '<span class="bell-go">Voir</span>' : ''}</small>
      <button type="button" class="bell-x" data-bdel="${esc(String(x.id))}" aria-label="Effacer cette notification" title="Effacer">${BELL_X}</button></div>`).join('')
    : '<div class="bell-empty">🔔<p>Rien de neuf pour le moment.</p></div>')
    + (pushAvailable() ? '<button type="button" class="bell-push" data-pushopen>Notifications sur ce téléphone ›</button>' : '');
}
async function bellDismiss(ids) {
  const keep = bellList;
  bellList = ids ? bellList.filter(x => !ids.includes(String(x.id))) : [];
  renderBell(); renderBellPanel();
  const j = await call('/api/notifications/dismiss', ids ? { ids, month } : { all: true, month }).catch(() => null);
  if (!j || j.error) { bellList = keep; renderBell(); renderBellPanel(); toast((j && j.error) || 'Effacement impossible, réessaie.'); }
}
$('#bellBtn').onclick = async e => {
  e.stopPropagation();
  const p = $('#bellPanel'); p.hidden = !p.hidden;
  if (p.hidden) return;
  renderBellPanel();
  // Toujours dans l'écran : sous la cloche, calée à gauche ou à droite selon la place (téléphone : toute la largeur).
  const r = $('#bellBtn').getBoundingClientRect(), w = Math.min(360, innerWidth - 24);
  p.style.position = 'fixed'; p.style.top = Math.round(r.bottom + 8) + 'px'; p.style.width = w + 'px'; p.style.right = 'auto';
  p.style.left = Math.round(Math.max(12, Math.min(r.right - w, innerWidth - w - 12))) + 'px';
  if (bellList.some(x => !x.read_at)) {
    await call('/api/notifications/read', { month }).catch(() => null);
    setTimeout(() => { const now = new Date().toISOString(); bellList.forEach(x => { x.read_at = x.read_at || now; }); renderBell(); }, 2500);
  }
};
document.addEventListener('click', e => { if (!e.target.closest('#bellPanel, #bellBtn')) $('#bellPanel').hidden = true; });
$('#bellPanel').addEventListener('click', async e => {
  const x = e.target.closest('[data-bdel]'); if (x) { e.stopPropagation(); bellDismiss([x.dataset.bdel]); return; }
  if (e.target.closest('[data-pushopen]')) { e.stopPropagation(); $('#bellPanel').hidden = true; return openPushDlg(); }
  if (e.target.closest('[data-bclear]')) { e.stopPropagation(); if (await uiOk(`Effacer les ${bellList.length} notifications ?`)) bellDismiss(null); return; }
  const it = e.target.closest('[data-bi]'); if (it) notifOpen(bellList[Number(it.dataset.bi)]);
});
// Alertes sans rafraîchir : en direct (Realtime) quand l'outil tourne dans le navigateur, sinon toutes les minutes
// et à chaque retour sur l'onglet. Une nouvelle alerte = petit message + cloche + la page concernée se met à jour.
let bellSeen = null;
async function bellTick(rec) {
  if (!data || !data.account) return;
  const before = new Set(bellList.map(x => String(x.id))), first = bellSeen === null;
  await loadBell();
  const fresh = first ? [] : bellList.filter(x => !x.read_at && !before.has(String(x.id)));
  const list = rec ? [rec, ...fresh.filter(x => String(x.id) !== String(rec.id))] : fresh;
  if (!list.length) return;
  toast('🔔 ' + list[0].title + (list.length > 1 ? ` (+${list.length - 1})` : ''), notifTarget(list[0]) ? () => notifOpen(list[0]) : null);
  liveRefresh(new Set(list.map(x => x.kind)));
}
// Met à jour ce qui est à l'écran selon le genre d'alerte, sans effacer ce que la personne est en train d'écrire.
let liveBusy = false;
async function liveRefresh(kinds) {
  const emp = data.account.role === 'employee';
  if (emp && kinds.has('news') && typeof loadMeNews === 'function') loadMeNews();
  if (emp && kinds.has('doc') && typeof loadMeDocs === 'function') loadMeDocs();
  if (!emp && kinds.has('checklist') && document.body.dataset.page === 'checklists' && typeof loadChecklists === 'function' && !chkFill) loadChecklists();
  const needState = [...kinds].some(k => ['request', 'sick', 'swap', 'publish', 'schedule', 'info'].includes(k)) || (!emp && kinds.size);
  if (!needState || liveBusy) return;
  liveBusy = true;
  try {
    const j = await call('/api/state', null, { month });
    if (!j || j.error) return;
    const typing = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) || document.activeElement && document.activeElement.isContentEditable;
    data = j;
    if (!typing && !document.querySelector('dialog[open]')) render();
  } finally { liveBusy = false; }
}
setInterval(() => { if (document.visibilityState === 'visible') bellTick(); }, 60e3);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') bellTick(); });
function startLive() {
  if (startLive.on || !backend || !backend.live) return;
  startLive.on = true;
  backend.live(rec => setTimeout(() => bellTick(rec), 400)); // laisse la base finir d'écrire
}

// ----- Publication du mois (Horaire) : l'équipe voit le mois quand il est publié -----
function renderPubBar() {
  const p = data.publish, el = $('#pubBar');
  if (!p || data.account.role === 'viewer') { el.hidden = true; return; }
  el.hidden = false;
  const name = `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;
  if (!p.published) {
    el.className = 'pub-bar draft';
    el.innerHTML = `<span class="ic">👁</span><span><b>L'équipe ne voit pas encore ${name}.</b> Publie-le quand il est prêt : chacun le verra dans son espace et sera prévenu.</span><button class="primary" id="pubGo">Publier ${MONTHS[Number(month.slice(5)) - 1]}</button>`;
  } else if (!p.people.length && !p.students) {
    el.className = 'pub-bar ok';
    el.innerHTML = `<span class="ic">✓</span><span><b>Publié</b> le ${hrWhen(p.at)} : l'équipe voit ce mois à jour.</span><button class="ghost" id="pubUndo">Retirer la publication</button>`;
  } else {
    el.className = 'pub-bar changed';
    const who = p.people.map(x => `<span title="${esc(x.list.map(c => `${fmtDate(c.date)} : ${c.before} → ${c.after}`).join('\n'))}">${esc(x.name)} (${x.count} jour${x.count > 1 ? 's' : ''})</span>`).join(', ');
    el.innerHTML = `<span class="ic">✎</span><span><b>Changements pas encore envoyés à l'équipe :</b> ${who || 'lignes étudiants'}.</span><button class="ghost" id="pubUndo">Retirer la publication</button><button class="primary" id="pubGo">Envoyer les changements</button>`;
  }
}
$('#pubBar').addEventListener('click', async e => {
  const u = e.target.closest('#pubUndo');
  if (u) {
    const name = `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;
    if (!await uiOk(`Retirer la publication de ${name} ? L'équipe ne verra plus ce mois dans son espace jusqu'à ce que tu le publies à nouveau. L'horaire lui-même ne change pas.`)) return;
    u.disabled = true;
    try { await api('/api/unpublish', {}); toast(`${cap(name)} n'est plus visible par l'équipe`); } catch { u.disabled = false; }
    return;
  }
  const b = e.target.closest('#pubGo'); if (!b) return;
  const name = `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;
  if (!data.publish.published && !await uiOk(`Publier ${name} ? Toute l'équipe le verra dans son espace et sera prévenue.`)) return;
  b.disabled = true;
  try {
    const j = await api('/api/publish', {});
    const r = j.publishResult;
    toast(r.notifError ? `Publié, mais les notifications n'ont pas pu partir : ${r.notifError}` : r.first ? `${cap(name)} publié : ${r.notified} personne(s) prévenue(s)` : `Changements envoyés à ${r.notified} personne(s)`);
  } catch {} finally { b.disabled = false; }
});

// ----- Équipe : accès de chacun à son espace (invitation par lien) -----
function renderTeamAccess() {
  const card = $('#teamAccessCard');
  card.hidden = !(data && data.account && data.account.mode === 'cloud' && data.account.role === 'admin');
  if (card.hidden) return;
  if (!access) { $('#teamAccess').innerHTML = '<tr><td class="muted">Chargement…</td></tr>'; return; }
  const emps = data.config.employees.filter(e => !e.end || e.end >= today());
  $('#teamAccess').innerHTML = '<tr><th>Personne</th><th>Adresse e-mail</th><th>État</th><th></th></tr>' + emps.map(e => {
    const m = access.members.find(x => x.role === 'employee' && x.employee_id === e.id);
    const st = !m ? '<span class="muted">Pas encore invité</span>' : m.last_sign_in ? `<span class="tag positive">✓ Connecté le ${hrWhen(m.last_sign_in)}</span>` : '<span class="tag warn">Invité, pas encore connecté</span>';
    return `<tr><td><b>${esc(e.name)}</b></td><td>${m ? esc(m.email) : ''}</td><td>${st}</td>
      <td class="acts">${m ? `<button data-inv="${e.id}" data-email="${esc(m.email)}">Nouveau lien</button><button class="danger" data-rmuser="${m.user_id}">Retirer l'accès</button>` : `<button class="primary" data-inv="${e.id}">Inviter</button>`}</td></tr>`;
  }).join('');
}
$('#teamAccess').addEventListener('click', async e => {
  const inv = e.target.closest('[data-inv]');
  if (inv) {
    const emp = data.config.employees.find(x => x.id === inv.dataset.inv);
    const email = inv.dataset.email || (await uiPrompt(`Adresse e-mail de ${emp.name} (celle qu'il utilisera pour se connecter) :`) || '').trim();
    if (!email) return;
    inv.disabled = true; inv.textContent = 'Création du lien…';
    const j = await call('/api/access/invite', { month, employeeId: emp.id, email }).catch(err => ({ error: err.message }));
    if (j.error) { inv.disabled = false; inv.textContent = inv.dataset.email ? 'Nouveau lien' : 'Inviter'; return toast(j.error); }
    data = j; access = j.access; render(); showInvite(j.invite);
    return;
  }
  const rm = e.target.closest('[data-rmuser]');
  if (rm && await uiOk("Retirer l'accès ? La personne ne pourra plus ouvrir son espace (son compte n'est pas supprimé).")) accessCall('/api/access/remove', { userId: rm.dataset.rmuser }, 'Accès retiré');
});
let inviteMsg = '';
function showInvite(inv) {
  const first = inv.name.split(' ')[0];
  inviteMsg = `Bonjour ${first}, voici ton accès à l'horaire Interparking (Westland). Ouvre ce lien, choisis ton mot de passe, puis ajoute la page à l'écran d'accueil de ton téléphone : ${inv.link}`;
  $('#invDlgTitle').textContent = `Lien pour ${inv.name}`;
  $('#invDlgLink').value = inv.link;
  $('#invDlgEmail').textContent = inv.email;
  $('#inviteDlg').showModal();
}
$('#invDlgWa').onclick = () => window.open('https://wa.me/?text=' + encodeURIComponent(inviteMsg), '_blank', 'noopener');
$('#invDlgCopy').onclick = async () => { try { await navigator.clipboard.writeText(inviteMsg); toast('Message copié avec le lien'); } catch { $('#invDlgLink').select(); toast('Sélectionne le lien et copie-le'); } };
$('#invDlgClose').onclick = () => $('#inviteDlg').close();

// ----- Droits, annuler, historique, accès et sauvegardes -----
let access = null;
const ROLE_LABEL = { admin: 'Administrateur', editor: 'Éditeur', viewer: 'Lecteur' };
const ROLE_ALL = { ...ROLE_LABEL, employee: 'Employé' };
function renderAccount() {
  const acc = data.account, role = acc.role || 'admin';
  document.body.classList.toggle('readonly', role === 'viewer');
  document.body.classList.toggle('not-admin', role !== 'admin');
  $('#roBar').hidden = role !== 'viewer';
  // Annuler : la dernière étape de l'historique.
  const last = (data.history || [])[0];
  $('#undoBtn').hidden = !last || role === 'viewer';
  if (last) $('#undoBtn').title = `Annuler : ${last.label} (${hrWhen(last.at)})`;
  $('#undoBtn2').disabled = !last || role === 'viewer';
  $('#historyList').innerHTML = (data.history || []).length ? '<tr><th>Quand</th><th>Modification</th><th>Par</th><th></th></tr>' + data.history.map((h, k) =>
    `<tr><td>${hrWhen(h.at)}</td><td>${esc(h.label)}</td><td class="muted">${esc(h.author || '')}</td>
      <td>${role === 'viewer' ? '' : `<button data-hist="${h.id}">${k === 0 ? 'Annuler' : 'Revenir avant'}</button>`}</td></tr>`).join('')
    : '<tr><td class="muted">Aucune modification enregistrée pour le moment.</td></tr>';
  // Plusieurs espaces : choix de l'espace.
  $('#wsCard').hidden = !(acc.workspaces && acc.workspaces.length > 1);
  if (acc.workspaces) $('#wsSelect').innerHTML = acc.workspaces.map((w, i) => `<option value="${w.id}" ${w.id === acc.workspaceId ? 'selected' : ''}>${esc(w.name)} ${i + 1} · ${ROLE_LABEL[w.role]}</option>`).join('');
  $('#accessCard').hidden = acc.mode !== 'cloud';
  $('#backupCard').hidden = acc.mode !== 'cloud' || role !== 'admin';
  renderAccess();
}
function renderAccess() {
  renderTeamAccess();
  if (!access) { $('#membersList').innerHTML = '<tr><td class="muted">Chargement…</td></tr>'; $('#backupList').innerHTML = ''; return; }
  const me = data.account.email, admin = data.account.role === 'admin';
  $('#membersList').innerHTML = '<tr><th>Compte</th><th>Rôle</th><th></th></tr>' + access.members.map(m => `<tr><td>${esc(m.email)}${m.email === me ? ' <span class="tag">toi</span>' : ''}</td>
    <td>${m.role === 'employee' ? 'Employé' + ((data.config.employees.find(e => e.id === m.employee_id) || {}).name ? ' · ' + esc(data.config.employees.find(e => e.id === m.employee_id).name) : '') : admin && m.email !== me ? `<select data-role="${esc(m.email)}">${Object.entries(ROLE_LABEL).map(([v, l]) => `<option value="${v}" ${v === m.role ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ROLE_ALL[m.role] || m.role}</td>
    <td>${admin && m.email !== me ? `<button class="danger" data-rmuser="${m.user_id}">Retirer</button>` : ''}</td></tr>`).join('');
  $('#backupList').innerHTML = access.backups.length ? '<tr><th>Date</th><th>Type</th><th></th></tr>' + access.backups.map(b => `<tr><td>${hrWhen(b.created_at)}</td>
    <td>${b.kind === 'hebdo' ? 'Automatique (lundi)' : 'Manuelle'}</td><td><button data-restore="${b.id}">Restaurer</button></td></tr>`).join('') : '<tr><td class="muted">Aucune sauvegarde pour le moment.</td></tr>';
}
async function loadAccess() {
  if (!data || data.account.mode !== 'cloud') return;
  const j = await call('/api/access/list', { month });
  if (j.error) return toast(j.error);
  access = j.access; renderAccess();
}
async function accessCall(path, body, msg) {
  const j = await call(path, { month, ...body });
  if (j.error) return toast(j.error);
  data = j; access = j.access; render(); toast(msg);
}
async function undo(id) {
  const j = await api('/api/undo', id ? { id } : {});
  toast(`Annulé : ${j.undone}`);
}
$('#undoBtn').onclick = async () => { const last = data.history[0]; if (last && await uiOk(`Annuler « ${last.label} » ?`)) undo(); };
$('#undoBtn2').onclick = () => $('#undoBtn').onclick();
$('#historyList').addEventListener('click', async e => {
  const b = e.target.closest('[data-hist]'); if (!b) return;
  const h = data.history.find(x => x.id === b.dataset.hist);
  if (await uiOk(`Revenir à l'état d'avant « ${h.label} » (${hrWhen(h.at)}) ? Les modifications faites après seront aussi annulées.`)) undo(h.id);
});
$('#memberAdd').onclick = () => accessCall('/api/access/add', { email: $('#memberEmail').value, role: $('#memberRole').value }, 'Accès donné');
$('#membersList').addEventListener('change', e => {
  const s = e.target.closest('[data-role]'); if (s) accessCall('/api/access/add', { email: s.dataset.role, role: s.value }, 'Rôle modifié');
});
$('#membersList').addEventListener('click', async e => {
  const b = e.target.closest('[data-rmuser]'); if (b && await uiOk('Retirer l\'accès de ce compte ?')) accessCall('/api/access/remove', { userId: b.dataset.rmuser }, 'Accès retiré');
});
$('#backupNow').onclick = () => accessCall('/api/backup/now', {}, 'Sauvegarde faite');
$('#backupList').addEventListener('click', async e => {
  const b = e.target.closest('[data-restore]');
  if (b && await uiOk('Restaurer cette sauvegarde ? Le planning actuel est d\'abord sauvegardé, puis remplacé.')) accessCall('/api/backup/restore', { id: b.dataset.restore }, 'Sauvegarde restaurée');
});
$('#wsSwitch').onclick = () => api('/api/workspace/switch', { id: $('#wsSelect').value }).then(() => { access = null; loadAccess(); toast('Espace ouvert'); });

// ----- Planning partagé : afficher les modifications faites par l'autre compte -----
// Toutes les 30 secondes (page visible, rien en cours de saisie), on vérifie s'il y a du nouveau.
setInterval(async () => {
  if (!backend || !data || document.visibilityState !== 'visible') return;
  if (!pop.hidden || document.querySelector('dialog[open]')) return;
  const a = document.activeElement;
  if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
  const before = data.reloaded;
  const j = await call('/api/state', null, { month });
  if (j.error || j.reloaded === before) return;
  data = j; render();
  toast('Planning mis à jour : modifications faites par un autre compte');
}, 30000);

// ----- Navigation entre les pages -----
const PAGES = [...document.querySelectorAll('.page')];
// Compte employé (front office) : textes de présentation, sans les consignes du chef terrain.
const isEmpView = () => document.body.classList.contains('employee');
// Auteur d'un élément : un nom (compte employé) ou une adresse e-mail, dont on garde la partie avant @.
const personLabel = s => String(s || '').includes('@') ? String(s).split('@')[0] : String(s || '');
// Pages ouvertes à un compte employé.
const EMP_PAGES = ['me', 'stats', 'zones', 'agenda', 'log', 'photos', 'checklists', 'settings'];
function go(page) {
  if (page === 'fixed') { page = 'zones'; setTimeout(() => { setZTab('fix'); renderZones(); renderFixed(); loadFixed(); }); } // ancienne page, fusionnée dans Zones
  if (typeof ntFlush === 'function' && document.body.dataset.page === 'notes' && page !== 'notes') ntFlush();
  const emp = document.body.classList.contains('employee');
  if (emp && !EMP_PAGES.includes(page)) page = 'me';
  else if (!emp && page === 'me') page = 'dashboard';
  // Employé : Statistiques et Zones en lecture seule ; Agenda et Reporting modifiables.
  if (emp) document.body.classList.toggle('readonly', ['zones', 'stats'].includes(page));
  if (emp && page === 'stats' && data && data.me) renderStatsPage(data.stats ? { stats: data.stats.rows, month: data.stats.month } : null);
  const el = PAGES.find(p => p.dataset.page === page) || PAGES[0];
  if (rfOn() && el.dataset.page === 'dashboard') return openTab(rfTab);
  if (rfOn() && el.dataset.page !== 'me') rfOpen(el);
  document.body.dataset.page = el.dataset.page;
  if (!rfOn() || el.dataset.page === 'me') PAGES.forEach(p => { p.hidden = p !== el; });
  $('#pageTitle').textContent = el.dataset.title;
  // Espace employé : sous-titres de présentation (pas les consignes destinées au chef terrain).
  $('#pageSub').textContent = (emp && el.dataset.subEmp) || el.dataset.sub || '';
  document.querySelectorAll('.nav[data-go]').forEach(b => b.classList.toggle('on', b.dataset.go === el.dataset.page));
  if (typeof navGroupOpenFor === 'function') navGroupOpenFor(el.dataset.page);
  if (typeof meNav === 'function') meNav();
  if (document.body.classList.contains('menu-open')) menuSkipRestore = true; // nouvelle page : on repart du haut
  document.body.classList.remove('menu-open');
  try { localStorage.setItem('page', el.dataset.page); } catch {}
  if (['settings', 'team', 'access'].includes(el.dataset.page)) loadAccess();
  if (!rfOn() || el.dataset.page === 'me') window.scrollTo(0, 0);
  histSync();
}
// Flèche « retour » du navigateur (ou du téléphone) : chaque page ouverte est notée dans l'historique du navigateur,
// le retour rouvre la page d'avant au lieu de quitter l'outil. Même adresse : seul l'état change.
let histBack = false;
function histSync() {
  if (histBack || !document.body.dataset.page) return;
  const page = document.body.dataset.page, me = page === 'me' && typeof meTab !== 'undefined' ? meTab : null, key = page + (me ? ':' + me : '');
  const st = history.state || {};
  if (st.key === key) return;
  if (!st.key) history.replaceState({ ...st, key, page, me }, '');
  else history.pushState({ key, page, me }, '');
}
window.addEventListener('popstate', e => {
  const st = e.state; if (!st || !st.page || !data) return;
  // Une fenêtre ouverte se ferme d'abord.
  document.querySelectorAll('dialog[open]').forEach(d => { try { d.close(); } catch {} });
  histBack = true;
  try {
    // Même chemin qu'un clic dans le menu : la page se recharge comme d'habitude (Agenda, Photos, Documents…).
    const btn = st.page === 'me' && st.me ? document.querySelector(`.nav[data-me="${st.me}"]`) : document.querySelector(`.side-nav .nav[data-go="${st.page}"]:not([data-me])`);
    if (btn && !btn.closest('[hidden]')) btn.click();
    else { if (st.me && typeof meTab !== 'undefined') meTab = st.me; go(st.page); if (st.page === 'me' && typeof renderMe === 'function') renderMe(); }
  } finally { histBack = false; }
});
// ----- Refonte : en-tête (logo, parking, menu en pilules), pages « Overview » d'encadrés, grande fenêtre -----
// Chaque onglet du menu montre des encadrés ; un clic sur un encadré ouvre la page dans une grande fenêtre
// (85 % de l'écran, fond flouté ; plein écran sur téléphone). Les pages d'avant sont rangées dans #rfStore.
const rfOn = () => document.documentElement.classList.contains('refonte');
const RF_TABS = [
  { id: 'accueil', label: 'Accueil', title: 'Overview' },
  { id: 'horaire', label: 'Horaire', title: 'Horaire' },
  { id: 'terrain', label: 'Terrain', title: 'Terrain' },
  { id: 'absences', label: 'Absences', title: 'Absences' },
  { id: 'organisation', label: 'Organisation', title: 'Organisation' },
  { id: 'pointage', label: 'Pointage', title: 'Pointage' },
];
// Encadrés de chaque onglet (dans l'ordre d'affichage).
const RF_LAYOUT = {
  accueil: ['horaire', 'couverture', 'jour', 'avenir', 'absences', 'alertes', 'reporting', 'agenda'],
  horaire: ['horaire', 'publication', 'couverture', 'alertes', 'matchs', 'stats'],
  terrain: ['zones', 'jour', 'fixe', 'reporting', 'agenda'],
  absences: ['maladie', 'formation', 'demandes', 'absences'],
  organisation: ['equipe', 'rh', 'factures', 'etudiants', 'matchs', 'stats', 'parametres'],
  pointage: ['pointage'],
};
let rfTab = (() => { try { return localStorage.getItem('rfTab') || 'accueil'; } catch { return 'accueil'; } })();
if (!RF_TABS.some(t => t.id === rfTab)) rfTab = 'accueil';
const rfMonthNav = document.querySelector('.topbar .monthnav'), rfActions = document.querySelector('.topbar .actions');

// Mise en place : menu, cloche / annuler / compte dans l'en-tête, pages rangées.
(function rfSetup() {
  if (!rfOn()) return;
  $('#rfTabs').innerHTML = RF_TABS.map(t => `<button type="button" data-tab="${t.id}">${t.label}</button>`).join('');
  $('#rfRight').append($('#undoBtn'), document.querySelector('.bell-wrap'), $('#accountBtn'));
  PAGES.forEach(p => { if (p.dataset.page !== 'me') { p.hidden = true; $('#rfStore').appendChild(p); } });
})();
$('#rfTabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) openTab(b.dataset.tab); });
function openTab(id) {
  rfTab = id;
  try { localStorage.setItem('rfTab', id); localStorage.setItem('page', 'dashboard'); } catch {}
  rfClose(true);
  PAGES.forEach(p => { p.hidden = true; });
  document.body.dataset.page = 'overview';
  renderOverview(true);
  window.scrollTo(0, 0);
}
// Ouvre une page dans la grande fenêtre.
function rfOpen(el) {
  const body = $('#rfSheetBody');
  [...body.children].forEach(c => { if (c !== el) { c.hidden = true; $('#rfStore').appendChild(c); } });
  body.appendChild(el); el.hidden = false;
  $('#rfSheetTitle').textContent = el.dataset.title || '';
  $('#rfSheetSub').textContent = el.dataset.sub || '';
  // Mois et boutons « Générer, Excel, Imprimer » pour l'horaire et les statistiques.
  const tools = $('#rfSheetTools');
  if (['planning', 'stats'].includes(el.dataset.page)) tools.append(rfMonthNav, rfActions);
  else { const top = document.querySelector('.topbar'); top.insertBefore(rfMonthNav, top.querySelector('#undoBtn') || null); top.appendChild(rfActions); }
  $('#rfModal').hidden = false;
  document.body.classList.add('rf-open');
  document.querySelector('.app').inert = true;
  body.scrollTop = 0;
}
function rfClose(quiet) {
  if ($('#rfModal').hidden) return;
  const body = $('#rfSheetBody');
  [...body.children].forEach(c => { c.hidden = true; $('#rfStore').appendChild(c); });
  const top = document.querySelector('.topbar'); top.appendChild(rfMonthNav); top.appendChild(rfActions);
  $('#rfModal').hidden = true;
  document.body.classList.remove('rf-open');
  document.querySelector('.app').inert = false;
  document.body.dataset.page = 'overview';
  try { localStorage.setItem('page', 'dashboard'); } catch {}
  if (!quiet || rfDirty) renderOverview();
}
$('#rfClose').onclick = () => rfClose();
$('#rfModal').addEventListener('mousedown', e => { if (e.target === e.currentTarget) rfClose(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#rfModal').hidden && !document.querySelector('dialog[open]')) rfClose(); });
$('#rfPrev').onclick = () => { month = addMonth(month, -1); api('/api/state'); };
$('#rfNext').onclick = () => { month = addMonth(month, 1); api('/api/state'); };

// Choix du parking (Bordet arrive à l'étape suivante).
$('#rfSite').onclick = e => { e.stopPropagation(); $('#rfSiteMenu').hidden = !$('#rfSiteMenu').hidden; };
$('#rfSiteMenu').addEventListener('click', e => {
  const b = e.target.closest('[data-site]'); if (!b) return;
  $('#rfSiteMenu').hidden = true;
  if (b.dataset.site !== 'westland') toast('Bordet arrive à la prochaine étape.');
});
document.addEventListener('click', e => { if (!e.target.closest('#rfSiteMenu, #rfSite')) $('#rfSiteMenu').hidden = true; });

// Logos : club adverse et compétition (ESPN), Westland pour les dimanches d'ouverture.
// Copie du logo du Westland (son site interdit de l'afficher ailleurs), avec l'accord de l'utilisateur.
const WESTLAND_LOGO = 'westland-logo.png';
const logoImg = (src, alt, fallback, cls = '') => src ? `<img class="lg ${cls}" src="${esc(src)}" alt="${esc(alt)}" title="${esc(alt)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.replaceWith(document.createTextNode('${fallback}'))">` : fallback;
const matchIcon = m => logoImg(m.oppLogo, m.opponent, '⚽');
const compIcon = m => m.compLogo ? logoImg(m.compLogo, m.competition || '', '', 'comp') : '';
const westIcon = () => logoImg(WESTLAND_LOGO, 'Westland Shopping', '🛍');
// ----- Encadrés -----
const rfTile = (go, title, body, cls = '') => `<button type="button" class="rf-tile ${cls}" ${go ? `data-go="${go}"` : ''}><span class="rf-tile-head"><b class="rf-t">${title}</b><span class="rf-more">⋯</span></span>${body}</button>`;
const rfMonthLabel = () => `${MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`;
const rfIsAdmin = () => data.account.role === 'admin';
function rfMonthStats() {
  const v = data.view, open = v.days.filter(d => !d.closed && d.need);
  const full = open.filter(d => !d.missing && d.present + d.students.length >= d.need).length;
  const studs = v.days.reduce((n, d) => n + d.studentRows.filter(r => !r.none).length, 0);
  return { v, open, full, studs, pct: open.length ? Math.round(full / open.length * 100) : 0 };
}
const RF_TILES = {
  horaire() {
    const { v, open, full, studs } = rfMonthStats(), td = localDay();
    const max = Math.max(1, ...v.days.map(d => Math.max(d.need || 0, d.present + d.students.length)));
    const bars = v.days.map((d, i) => {
      const val = d.present + d.students.length, cls = d.closed ? 'off' : d.missing ? 'miss' : '';
      return `<span class="b ${cls} ${d.date === td ? 'today' : ''}" data-l="${d.day} · ${val}/${d.need || 0} pers."><i style="height:${Math.max(4, val / max * 100)}%;animation-delay:${i * 14}ms"></i>${d.need ? `<em style="bottom:calc(${d.need / max * 100}% - 2px)"></em>` : ''}</span>`;
    }).join('');
    const last = v.days.length ? v.days[v.days.length - 1].day : 30;
    const body = `<span class="rf-funnel"><span><span>Jours ouverts</span><b>${open.length}</b></span><span class="hl"><span>Jours complets</span><b>${full}</b></span>
        <span><span>À compléter</span><b>${open.length - full}</b></span><span><span>Alertes</span><b>${v.generated ? v.warnings.length : '—'}</b></span><span><span>Jours étudiants</span><b>${studs}</b></span></span>
      ${v.generated ? `<span class="rf-bars">${bars}</span><span class="rf-axis"><span>1</span><span>8</span><span>15</span><span>22</span><span>${last}</span></span>`
        : '<span class="rf-muted">Le mois n\'est pas encore généré : ouvre l\'horaire pour le générer.</span>'}`;
    return rfTile('planning', `Horaire · ${rfMonthLabel()}`, body, 'span3');
  },
  couverture() {
    const { pct, open, full } = rfMonthStats();
    return rfTile('planning', '<span class="rf-tag">✦ Couverture</span>', `<span class="rf-big">${data.view.generated ? pct + '%' : '—'}</span>
      <span class="rf-muted">${data.view.generated ? `des jours ouverts ont assez de monde en ${rfMonthLabel()} (${full} sur ${open.length}).` : 'Génère le mois pour voir la couverture.'}</span>`, 'grad');
  },
  jour() {
    const v = data.view, td = localDay(), d = v.days.find(x => x.date === td);
    let body;
    if (!d) body = '<span class="rf-muted">Aujourd\'hui n\'est pas dans le mois affiché.</span>';
    else if (d.closed) body = '<span class="rf-muted">Parking fermé aujourd\'hui.</span>';
    else {
      const w = v.rows.filter(r => !r.isParkChief).map(r => ({ r, c: r.cells[td] })).filter(x => x.c && x.c.kind === 'work');
      body = `<span class="rf-big">${w.length + d.students.length}<small>personnes</small></span>
        <span class="rf-chips">${w.map(x => `<span><b>${esc(x.c.label)}</b>${esc(x.r.name)}</span>`).join('')}${d.students.length ? `<span><b>${d.students.length}</b>étudiant(s)</span>` : ''}</span>`;
    }
    return rfTile('zones', "Aujourd'hui", body, 'span2');
  },
  avenir() {
    const td = localDay();
    const ev = [...(data.matches || []).filter(m => m.date >= td).map(m => ({ date: m.date, ic: matchIcon(m), t: m.opponent, sub: m.competition || 'Match', comp: compIcon(m), s: m.time })),
      ...(data.openings || []).filter(o => !o.ignored && o.date >= td).map(o => ({ date: o.date, ic: westIcon(), t: "Dimanche d'ouverture", sub: o.label, comp: '', s: o.hours || '' }))]
      .sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
    return rfTile('calendar', 'À venir', ev.length ? `<ul class="rf-list rf-events">${ev.map(e => `<li><span class="rf-ic logo">${e.ic}</span><span class="t"><b>${esc(e.t)}</b><small>${esc(e.sub)}</small></span>${e.comp ? `<span class="rf-comp">${e.comp}</span>` : ''}<span>${fmtDate(e.date)}${e.s ? ' · ' + esc(e.s) : ''}</span></li>`).join('')}</ul>` : '<span class="rf-muted">Rien de prévu.</span>', 'span2');
  },
  absences() {
    const v = data.view, n = v.rows.filter(r => !r.isParkChief).length || 1;
    const row = (l, k, c) => { const x = absentPeople(v, k); return `<span class="r"><span><span>${l}</span><b>${x}</b></span><span class="rf-track"><i style="width:${Math.max(x ? 6 : 0, x / n * 100)}%;--c:${c}"></i></span></span>`; };
    return rfTile('sick', 'Absences du mois', `<span class="rf-big">${absentPeople(v, 'ALL')}<small>personne(s)</small></span>
      <span class="rf-prog">${row('Maladie', 'MALADIE', 'var(--pink)')}${row('Formation', 'FORMATION', 'var(--blue)')}${row('Congé', 'CONGE', 'var(--green)')}</span>`);
  },
  alertes() {
    const v = data.view;
    return rfTile('planning', 'Alertes', !v.generated ? '<span class="rf-muted">Mois pas encore généré.</span>'
      : `<span class="rf-big">${v.warnings.length}<small>${v.warnings.length ? 'à régler' : 'tout est en ordre'}</small></span>
        <ul class="rf-list">${v.warnings.slice(0, 3).map(w => `<li><span class="rf-ic">⚠</span><span class="t">${esc(w)}</span></li>`).join('')}</ul>`);
  },
  reporting: () => rfTile('log', 'Reporting', `<span class="rf-ic" style="width:44px;height:44px;font-size:22px">📝</span>
    <span class="rf-muted">Les événements du jour (accident, client difficile, objet trouvé…), remis au propre par l'IA, et le rapport PDF du soir.</span>`),
  agenda: () => rfTile('agenda', 'Agenda', `<span class="rf-ic" style="width:44px;height:44px;font-size:22px">🗓</span>
    <span class="rf-muted">Tickets PLANON, livraisons, matchs… à ajouter dans l'agenda Outlook EXPLOITATION.</span>`),
  publication() {
    const p = data.publish;
    const body = !p ? '' : !p.published ? `<span class="rf-big">Brouillon</span><span class="rf-muted">L'équipe ne voit pas encore ${rfMonthLabel()}.</span>`
      : p.people.length ? `<span class="rf-big">${p.people.length}<small>à prévenir</small></span><span class="rf-muted">Changements pas encore envoyés : ${esc(p.people.map(x => x.name).join(', '))}.</span>`
        : `<span class="rf-big">Publié</span><span class="rf-muted">Le ${hrWhen(p.at)} : l'équipe voit ce mois à jour.</span>`;
    return rfTile('planning', 'Publication', body, p && p.published && !p.people.length ? '' : 'dark');
  },
  matchs() {
    const ms = (data.allMatches || []).length, os = (data.openings || []).filter(o => !o.ignored && o.date.startsWith(month)).length;
    const dots = [...Array(14)].map((_, i) => `<span class="c ${i % 5 === 2 ? 'hi' : ''}">${'<i></i>'.repeat(1 + ((i * 7) % 4))}</span>`).join('');
    return rfTile('calendar', 'Matchs & dimanches', `<span class="rf-big">${ms}<small>match(s) · ${os} ouverture(s)</small></span><span class="rf-dots">${dots}</span>`);
  },
  stats: () => rfTile('stats', 'Statistiques', `<span class="rf-muted">Roulement des matchs et des dimanches, compteurs de la saison, heures et jours par personne.</span>
    <span class="rf-dots">${[...Array(16)].map((_, i) => `<span class="c ${i === 9 ? 'hi' : ''}">${'<i></i>'.repeat(1 + (i * 3) % 5)}</span>`).join('')}</span>`),
  zones: () => rfTile('zones', 'Zones & dispatch', `<span class="rf-muted">Qui est où maintenant, la journée heure par heure, les imprévus (absent, retard) et les remarques terrain.</span>
    <span class="rf-chips"><span style="background:#e0eaff">Zone 1 · Total-Delhaize</span><span style="background:#dcfae6">Zone 2 · City-Crélan</span><span style="background:#fdead7">Zone 3 · Toit</span><span style="background:#f4ebff">Dispatch</span></span>`, 'span2'),
  fixe: () => rfTile('fixed', 'Horaire fixe', `<span class="rf-ic" style="width:44px;height:44px;font-size:22px">🖨</span><span class="rf-muted">Les feuilles par horaire (8-16, 12-20 A…) à imprimer et plastifier.</span>`),
  maladie() {
    const v = data.view, who = v.rows.filter(r => Object.values(r.cells).some(c => c && c.code === 'MALADIE'));
    return rfTile('sick', 'Maladie', `<span class="rf-big">${who.length}<small>personne(s) ce mois</small></span>${who.length ? `<span class="rf-chips">${who.map(r => `<span>${esc(r.name)}</span>`).join('')}</span>` : '<span class="rf-muted">Personne en maladie ce mois-ci.</span>'}`, 'span2');
  },
  formation() {
    const n = absentPeople(data.view, 'FORMATION');
    return rfTile('formation', 'Formation', `<span class="rf-big">${n}<small>personne(s) ce mois</small></span><span class="rf-muted">La personne n'est pas au parking ce jour-là.</span>`);
  },
  demandes: () => rfTile('requests', 'Demandes', `<span class="rf-ic" style="width:44px;height:44px;font-size:22px">✉️</span><span class="rf-muted">Horaire voulu, congé, repos, RTT… pour un jour précis.</span>`),
  equipe() {
    const emps = data.config.employees.filter(e => !e.end || e.end >= today());
    return rfTile('team', 'Équipe', `<span class="rf-big">${emps.length}<small>employés</small></span>
      <span class="rf-avs">${emps.map(e => `<i class="hrx-av ${hrAv(e.id)}">${esc(initials(e.name))}</i>`).join('')}</span>`, 'span2');
  },
  rh() {
    if (!rfIsAdmin()) return '';
    const notes = (data.hr && data.hr.notes || []).filter(n => (n.createdAt || '').slice(0, 7) === localDay().slice(0, 7));
    const pos = notes.filter(n => n.type === 'positive').length, late = notes.filter(n => n.late).length;
    return rfTile('hr', 'RH', `<span class="rf-big">${notes.length}<small>note(s) ce mois</small></span>
      <span class="rf-prog"><span class="r"><span><span>Positives</span><b>${pos}</b></span><span class="rf-track"><i style="width:${notes.length ? pos / notes.length * 100 : 0}%;--c:var(--green)"></i></span></span>
      <span class="r"><span><span>Retards</span><b>${late}</b></span><span class="rf-track"><i style="width:${notes.length ? late / notes.length * 100 : 0}%;--c:var(--orange)"></i></span></span></span>`);
  },
  factures: () => rfIsAdmin() ? rfTile('invoices', 'Factures', `<span class="rf-ic" style="width:44px;height:44px;font-size:22px">🧾</span><span class="rf-muted">Westland (Delhaize, Big C, Superwash…) et Bordet (Pfizer) : les factures du mois.</span>`) : '',
  etudiants: () => rfTile('students', 'Étudiants', `<span class="rf-big">${rfMonthStats().studs}<small>jours étudiants</small></span><span class="rf-muted">Disponibilités par jour et exceptions.</span>`),
  parametres: () => rfTile('settings', 'Paramètres', `<span class="rf-muted">Roulement des week-ends, semaine du chef terrain, accès, historique et sauvegardes.</span>`),
  pointage: () => `<div class="rf-tile span4 dark rf-soon"><span class="rf-tile-head"><b class="rf-t">Pointage</b><span class="rf-more">⋯</span></span>
    <span class="rf-big">Bientôt</span><span class="rf-muted">La liste des pointages de l'équipe, les alertes (retard, oubli, heures supp), les corrections, les horaires de référence et l'export Excel pour la RH et la paie arrivent à une prochaine étape.</span></div>`,
};
let rfDirty = false;
function renderOverview(animate = false) {
  if (!rfOn() || !data || !data.view || (data.account && data.account.role === 'employee')) return;
  if (!$('#rfModal').hidden) { rfDirty = true; return; }
  rfDirty = false;
  $('#rfGrid').classList.toggle('anim', animate);
  document.querySelectorAll('#rfTabs [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === rfTab));
  const tab = RF_TABS.find(t => t.id === rfTab);
  $('#rfTitle').textContent = tab.title;
  $('#rfMonth').textContent = cap(rfMonthLabel());
  $('#rfGrid').innerHTML = RF_LAYOUT[rfTab].map(k => RF_TILES[k] ? RF_TILES[k]() : '').join('');
  if (data.account.email) $('#accountLabel').textContent = initials(data.account.email.split('@')[0].replace(/[._-]+/g, ' ')) || '?';
}

// Compteurs du mois, roulement foot / dimanches et matchs de la saison (page Statistiques ; aussi pour l'espace employé).
function renderStatsPage(v) {
  if (!v || !v.stats || !v.stats.length) { $('#stats').innerHTML = '<tr><td class="muted">Pas encore de chiffres ce mois-ci.</td></tr>'; $('#footStats').innerHTML = ''; renderDuty(); return; }
  const cols = v.statCols || [['8-16', '8-16'], ['10-18', '10-18'], ['12-20', '12-20'], ['foot', '⚽ mois'], ['footSeason', '⚽ saison'], ['sat8', 'Sam. 8h saison'], ['REPOS', 'Repos'], ['RTT', 'RTT'], ['worked', 'Jours trav.']];
  const spread = k => { const xs = v.stats.map(s => s[k]); return Math.max(...xs) - Math.min(...xs); };
  let s = '<tr><th></th>' + cols.map(c => `<th>${c[1]}</th>`).join('') + '</tr>';
  for (const st of v.stats) {
    s += `<tr><td>${esc(st.name)}</td>` + cols.map(([k]) => {
      const xs = v.stats.map(x => x[k]);
      const hi = ['8-16', '10-18', '12-20'].includes(k) && spread(k) > 1 && st[k] === Math.max(...xs);
      return `<td class="${hi ? 'hi' : ''}">${st[k]}</td>`;
    }).join('') + '</tr>';
  }
  $('#stats').innerHTML = s;
  // Écart du mois d'avant : ce que « Générer le mois » rattrape (+ = en a fait trop, − = pas assez).
  const gq = v.stats.filter(st => st.gapPrev);
  // Pour chaque horaire : nombre le mois d'avant, écart exact avec la moyenne (au prorata des jours), puis ce mois-ci.
  const cur = v.month || month || '';
  const prevYm = cur ? (() => { const [y, m] = cur.split('-').map(Number), d = new Date(y, m - 2, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; })() : '';
  // Une phrase par personne : seulement les horaires où elle était nettement au-dessus ou en dessous des autres.
  const full = ym => ym ? MONTHS[Number(ym.slice(5)) - 1].toLowerCase() : '';
  const line = st => {
    const out = ['8-16', '10-18', '12-20'].filter(k => Math.abs(st.gapPrev.gap[k] || 0) >= 1).map(k => {
      const more = st.gapPrev.gap[k] > 0;
      return `<span class="gap ${more ? 'plus' : 'minus'}">${more ? 'Trop' : 'Pas assez'} de ${k}</span> ${st.gapPrev.count[k]} en ${full(prevYm)} → ${more ? 'moins' : 'plus'} en ${full(cur)} : <b>${st[k]}</b>`;
    });
    return out.length ? out.join('<br>') : '<span class="gap even">✓ Comme les autres</span>';
  };
  $('#gapStats').innerHTML = gq.length ? gq.map(st => `<tr><td>${esc(st.name)}</td><td class="gaps">${line(st)}</td></tr>`).join('')
    : "<tr><td class='muted'>Pas de mois d'avant à comparer.</td></tr>";

  renderDuty();
  // Matchs de la saison, par personne.
  const rot = v.stats.slice().sort((a, b) => a.footSeason - b.footSeason || (a.lastFoot || '').localeCompare(b.lastFoot || ''));
  $('#footStats').innerHTML = '<tr><th>Employé</th><th>Ce mois</th><th>Saison</th><th>Matchs de la saison</th></tr>'
    + rot.map(st => `<tr><td>${esc(st.name)}</td><td>${st.foot}</td><td>${st.footSeason}</td>
      <td class="footlist">${st.footList.length ? st.footList.map(m => `<span>${fmtDate(m.date)}${m.opponent ? ' · ' + esc(m.opponent) : ''}</span>`).join('') : '—'}</td></tr>`).join('');
}

// Les anciennes fenêtres sont devenues des pages : « ouvrir » = aller à la page.
PAGES.forEach(p => { p.showModal = () => go(p.dataset.page); p.close = () => {}; });
document.addEventListener('click', e => {
  const b = e.target.closest('[data-go]'); if (!b) return;
  // Un raccourci (carte, action rapide) passe par le bouton du menu, qui prépare la page.
  const nav = document.querySelector(`.nav[data-go="${b.dataset.go}"]`);
  if (b !== nav && nav && nav.onclick) return nav.click();
  if (!b.onclick) go(b.dataset.go);
});
$('#menuBtn').onclick = () => document.body.classList.toggle('menu-open');
// ----- Menu de gauche : groupes repliables (Planning, Terrain, Absences, Équipe, Gestion), côté chef -----
// Un clic sur le titre (ou sa flèche) ouvre ou ferme le groupe ; choix gardé sur l'appareil. Le groupe de la page
// ouverte s'ouvre tout seul. Groupe fermé : la somme des pastilles (ex. Demandes 2) s'affiche à côté du titre.
const NAV_CHEV = '<svg class="grp-chev" aria-hidden="true" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>';
const navGroups = [];
(function navGroupsInit() {
  const labels = [...document.querySelectorAll('.side-nav .nav-label:not(.me-label)')];
  labels.forEach((lab, i) => {
    const key = lab.textContent.trim(), items = [];
    for (let n = lab.nextElementSibling; n && !(n.classList.contains('nav-label') && !n.classList.contains('me-label')); n = n.nextElementSibling) if (n.classList.contains('nav')) items.push(n);
    lab.classList.add('nav-grp'); lab.setAttribute('role', 'button'); lab.tabIndex = 0;
    lab.innerHTML = `<span>${esc(key)}</span><i class="grp-count" hidden></i>${NAV_CHEV}`;
    const id = 'g' + i; lab.setAttribute('aria-controls', id); items.forEach(it => { it.dataset.grp = id; });
    navGroups.push({ key, lab, items });
  });
})();
const navOpenSaved = () => { try { return JSON.parse(localStorage.getItem('navOpen') || 'null'); } catch { return null; } };
function navGroupsApply() {
  const saved = navOpenSaved(), cur = document.body.dataset.page;
  for (const g of navGroups) {
    const hasCur = g.items.some(it => it.dataset.go === cur && !it.dataset.me);
    const open = saved ? saved.includes(g.key) || hasCur : hasCur;
    g.lab.classList.toggle('open', open); g.lab.setAttribute('aria-expanded', String(open));
    g.items.forEach(it => it.classList.toggle('grp-hide', !open));
  }
  navGroupCounts();
}
function navGroupToggle(g) {
  const open = !g.lab.classList.contains('open');
  const saved = new Set(navOpenSaved() || navGroups.filter(x => x.lab.classList.contains('open')).map(x => x.key));
  if (open) saved.add(g.key); else saved.delete(g.key);
  try { localStorage.setItem('navOpen', JSON.stringify([...saved])); } catch {}
  g.lab.classList.toggle('open', open); g.lab.setAttribute('aria-expanded', String(open));
  g.items.forEach(it => it.classList.toggle('grp-hide', !open));
  navGroupCounts();
}
// Page ouverte (menu, raccourci, alerte) : son groupe s'ouvre et reste ouvert.
function navGroupOpenFor(page) {
  const g = navGroups.find(x => x.items.some(it => it.dataset.go === page && !it.dataset.me));
  if (g && !g.lab.classList.contains('open')) navGroupToggle(g);
}
function navGroupCounts() {
  for (const g of navGroups) {
    const n = g.lab.classList.contains('open') ? 0 : g.items.reduce((s, it) => { const c = it.querySelector('.nav-count'); return s + (c && !c.hidden && !it.hidden && !it.classList.contains('nav-merged') ? Number(c.textContent) || 0 : 0); }, 0);
    // Seulement si ça change : sinon l'observateur des pastilles se relancerait sans fin.
    const b = g.lab.querySelector('.grp-count'), t = n ? String(n) : '';
    if (b.textContent !== t) b.textContent = t;
    if (b.hidden !== !n) b.hidden = !n;
  }
}
document.querySelector('.side-nav').addEventListener('click', e => { const l = e.target.closest('.nav-grp'); if (!l) return; const g = navGroups.find(x => x.lab === l); if (g) navGroupToggle(g); });
document.querySelector('.side-nav').addEventListener('keydown', e => { const l = e.target.closest('.nav-grp'); if (!l || !['Enter', ' '].includes(e.key)) return; e.preventDefault(); l.click(); });
// Pastilles mises à jour ailleurs (demandes, maladies…) : le total du titre suit.
new MutationObserver(list => { if (list.some(m => !(m.target.closest && m.target.closest('.nav-grp')) && !(m.target.parentElement && m.target.parentElement.closest('.nav-grp')))) navGroupCounts(); })
  .observe(document.querySelector('.side-nav'), { subtree: true, childList: true, characterData: true, attributeFilter: ['hidden'] });
navGroupsApply();
// Téléphone : menu ouvert = la page derrière est bloquée (sinon, faire défiler le menu faisait bouger la page derrière,
// surtout sur iPhone) ; à la fermeture, la page revient exactement où elle était.
let menuLockY = 0, menuLocked = false, menuSkipRestore = false;
new MutationObserver(() => {
  const open = document.body.classList.contains('menu-open') && matchMedia('(max-width: 900px)').matches;
  if (open && !menuLocked) {
    menuLockY = window.scrollY; menuLocked = true;
    Object.assign(document.body.style, { position: 'fixed', top: -menuLockY + 'px', left: '0', right: '0', width: '100%' });
  } else if (!open && menuLocked) {
    menuLocked = false;
    Object.assign(document.body.style, { position: '', top: '', left: '', right: '', width: '' });
    window.scrollTo(0, menuSkipRestore ? 0 : menuLockY); menuSkipRestore = false;
  }
}).observe(document.body, { attributes: true, attributeFilter: ['class'] });
$('#scrim').onclick = () => document.body.classList.remove('menu-open');
go('dashboard');

// ----- Vue « jour par jour » (pratique sur téléphone) -----
const DOW_FULL = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const SHIFT_ORDER = ['7-15', '8-16', '10-18', '11-19', '12-20', 'FOOT', 'CHEF'];
function renderDays() {
  const v = data.view;
  const today = new Date().toISOString().slice(0, 10);
  const chip = (r, c, date) => `<button class="chip c-${shiftCls(c, r.isChef)}" data-emp="${r.id}" data-date="${date}">${esc(r.name)}${c.kind === 'off' ? ` · ${SHORT[c.code] || c.code}` : ''}</button>`;
  let h = '';
  for (const d of v.days) {
    const work = {}, off = [], empty = [];
    for (const r of v.rows) {
      const c = r.cells[d.date];
      if (c && c.kind === 'work') { const k = r.isChef ? 'CHEF' : c.shift; (work[k] = work[k] || []).push(chip(r, c, d.date)); }
      else if (c) off.push(chip(r, c, d.date));
      else if (!r.isChef && !r.isParkChief && !d.closed) empty.push(`<button class="chip empty" data-emp="${r.id}" data-date="${d.date}">${esc(r.name)}</button>`);
    }
    const badges = [
      d.openSunday ? '<span class="badge open">Ouvert</span>' : '',
      d.holiday ? `<span class="badge holiday">Férié : ${esc(d.holiday)}${d.closed ? '' : ' (rouvert)'}</span>` : '',
      d.closed && !d.openSunday ? '<span class="badge">Fermé</span>' : '',
      d.match ? `<span class="badge foot">⚽ ${d.match.time} ${esc(d.match.opponent)}</span>` : '',
      d.weGroup.length ? `<span class="badge">Week-end : ${esc(d.weGroup.join(', '))}</span>` : '',
    ].join('');
    const bad = d.missing || d.warnings.length;
    const count = d.need ? `<span class="count ${bad ? 'bad' : ''}">${d.present + d.students.length}/${d.need}</span>` : '';
    const lines = SHIFT_ORDER.filter(t => work[t]).map(t => {
      const label = t === 'FOOT' ? `⚽ ${d.match ? d.match.shift : ''}` : t === 'CHEF' ? `Chef ${esc(data.config.chef.shift)}` : t;
      return `<div class="line"><span class="lbl c-${t}">${label}</span><div>${work[t].join('')}</div></div>`;
    });
    const studs = d.studentRows.filter(r => !r.none).sort((a, b) => a.k - b.k);
    if (studs.length) lines.push(`<div class="line"><span class="lbl">Étudiants</span><div>${studs.map(r =>
      `<button class="chip c-STUDENT ${r.manual ? '' : 'auto'}" data-emp="student-${r.k}" data-date="${d.date}">Student ${r.k} · ${r.shift === 'FOOT' ? '⚽ ' + (d.match ? d.match.shift : '') : r.shift}</button>`).join('')}</div></div>`);
    if (off.length) lines.push(`<div class="line"><span class="lbl">Absents</span><div>${off.join('')}</div></div>`);
    if (empty.length) lines.push(`<div class="line"><span class="lbl">À placer</span><div>${empty.join('')}</div></div>`);
    const quiet = d.closed && !Object.keys(work).length && !off.length;
    const card = `<section class="daycard ${quiet ? 'quiet' : ''} ${d.date === today ? 'today' : ''} ${bad ? 'bad' : ''}" id="day-${d.date}">
      <header><b>${DOW_FULL[d.dow]} ${d.day}</b>${badges}${count}</header>
      ${quiet ? '' : lines.join('')}
      ${d.warnings.length ? `<p class="warn">${d.warnings.map(esc).join(' · ')}</p>` : ''}
    </section>`;
    dayCards[d.date] = card;
    h += card;
  }
  $('#dayView').innerHTML = h;
}
const dayCards = {};

// Tableau ou jour par jour : par défaut « jour par jour » sur téléphone ; le choix est retenu.
let view = (() => { try { if (!localStorage.getItem('viewV2')) { localStorage.setItem('viewV2', '1'); return null; } return localStorage.getItem('view'); } catch { return null; } })() || (innerWidth < 700 ? 'days' : 'week');
let wkStart = null; // lundi de la semaine affichée (vue Semaine)
function applyView(scroll) {
  $('#tableView').hidden = view !== 'table' && view !== 'week';
  $('#dayView').hidden = view !== 'days';
  $('#weekNav').hidden = view !== 'week';
  $('#vWeek').classList.toggle('on', view === 'week');
  $('#vTable').classList.toggle('on', view === 'table');
  $('#vDays').classList.toggle('on', view === 'days');
  try { localStorage.setItem('view', view); } catch {}
  const t = document.getElementById('day-' + new Date().toISOString().slice(0, 10));
  if (scroll && view === 'days' && t) t.scrollIntoView({ block: 'start' });
}
$('#vTable').onclick = () => { view = 'table'; applyView(); if (data) render(); };

// ----- Alertes du mois : un clic ouvre l'horaire sur la case (ou la journée, ou la personne) en cause -----
// Les alertes sont des phrases : « Ve 4 : il manque… » (un jour) ou « Ilario : RTT du 05/12… » (une personne, une date).
function alertTarget(w) {
  const v = data.view, rows = [...v.rows, ...(v.studentRows || [])];
  const year = Number(month.slice(0, 4)), mm = Number(month.slice(5));
  const dateOf = (d, m) => { let y = year; if (m === 12 && mm === 1) y--; if (m === 1 && mm === 12) y++; return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; };
  const t = { date: null, emp: null, week: false };
  let m = /^(Lu|Ma|Me|Je|Ve|Sa|Di) (\d{1,2}) : (.*)$/.exec(w);
  if (m) {
    const d = v.days.find(x => x.day === Number(m[2])); if (d) t.date = d.date;
    const r = rows.find(x => m[3].startsWith(x.name + ' ')); if (r) t.emp = r.id;
    return t;
  }
  m = /^(.+?) : (.*)$/.exec(w);
  if (m) {
    const r = rows.find(x => x.name === m[1]); if (r) t.emp = r.id;
    const dm = /(\d{2})\/(\d{2})/.exec(m[2]); if (dm) t.date = dateOf(Number(dm[1]), Number(dm[2]));
    t.week = /semaine du/.test(m[2]);
  }
  return t;
}
async function goToAlert(t) {
  go('planning');
  if (t.date) {
    view = 'week'; applyView();
    wkStart = addDay(t.date, -((new Date(t.date + 'T12:00:00').getDay() + 6) % 7));
    const all = data.view.allDays || data.view.days;
    if (!all.some(d => d.date === wkStart)) { month = addDay(wkStart, 3).slice(0, 7); await api('/api/state'); } else render();
  } else render();
  setTimeout(() => {
    const q = s => [...document.querySelectorAll(s)];
    const emp = t.emp && CSS.escape(t.emp);
    let els = t.emp && t.date && !t.week ? q(`#grid td.cell[data-emp="${emp}"][data-date="${t.date}"]`)
      : t.emp ? q(`#grid td.cell[data-emp="${emp}"]`) : t.date ? q(`#grid [data-date="${t.date}"]`) : [];
    if (t.emp && t.date && !t.week && !els.length) els = q(`#grid td.cell[data-emp="${emp}"]`);
    if (!els.length) return toast("Impossible de retrouver la case : regarde l'horaire du mois.");
    els[0].scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' });
    els.forEach(e => { e.classList.remove('alert-flash'); void e.offsetWidth; e.classList.add('alert-flash'); });
    setTimeout(() => els.forEach(e => e.classList.remove('alert-flash')), 4000);
  }, 80);
}
$('#warnings').addEventListener('click', e => {
  const li = e.target.closest('[data-alert]'); if (!li || !data) return;
  const w = data.view.warnings[Number(li.dataset.alert)]; if (w) goToAlert(alertTarget(w));
});
$('#vWeek').onclick = () => { view = 'week'; applyView(); if (data) render(); };
// Semaine précédente / suivante (on change de mois quand la semaine en sort).
function weekGo(start) {
  wkStart = start;
  const all = data.view.allDays || data.view.days;
  if (all.some(d => d.date === start)) return render();
  month = addDay(start, 3).slice(0, 7); // le mois du jeudi de la semaine
  api('/api/state');
}
$('#wPrev').onclick = () => weekGo(addDay(wkStart, -7));
$('#wNext').onclick = () => weekGo(addDay(wkStart, 7));
$('#wToday').onclick = () => { const t = localDay(); const mon = addDay(t, -((new Date(t + 'T12:00:00').getDay() + 6) % 7)); month = t.slice(0, 7); wkStart = mon; api('/api/state'); };
$('#vDays').onclick = () => { view = 'days'; applyView(true); };
applyView();

// ----- Édition d'une case -----
const pop = $('#popover');
document.addEventListener('click', async e => {
  const th = e.target.closest('#grid thead th[data-date]');
  if (th) {
    const d = (data.view.allDays || data.view.days).find(x => x.date === th.dataset.date);
    if (d.dow === 0) return;
    const what = d.holiday ? ` (férié : ${d.holiday})` : '';
    if (await uiOk(d.closed ? `Rouvrir le ${fmtDate(d.date)}${what} ?` : `Marquer le ${fmtDate(d.date)}${what} comme jour de fermeture ?`))
      api('/api/config', { toggleClosed: d.date });
    return;
  }
  if (e.target.closest('#grid .add-emp')) { openEmp(null); return; }
  if (e.target.closest('#grid .edit-chef')) { openChef(); return; }
  const ed = e.target.closest('#grid .edit-emp');
  if (ed) { openEmp(ed.dataset.id); return; }
  const td = e.target.closest('#grid td.cell, #dayView .chip');
  if (td) { openPop(td); return; }
  if (!e.target.closest('#popover')) pop.hidden = true;
});
function openPop(td) {
  if (document.body.classList.contains('readonly')) return; // lecteur : consultation seulement
  const { emp, date } = td.dataset;
  const day = (data.view.allDays || data.view.days).find(x => x.date === date);
  const row = data.view.rows.find(r => r.id === emp) || data.view.studentRows.find(r => r.id === emp);
  if (row.isParkChief) {
    // Chef de parc : CP (automatique) du lundi au vendredi, ou une absence.
    let hp = `<div class="ttl">${esc(row.name)} – ${day.dowLabel} ${fmtDate(date)}</div>`;
    for (const k of ['CONGE', 'MALADIE', 'FORMATION', 'REPOS', 'RTT', ...PAY_CODES]) hp += `<button data-v="${k}" class="c-${k}">${OFF[k]}</button>`;
    hp += '<button data-v="auto" class="auto">CP (automatique)</button>';
    return showPop(td, hp, emp, date);
  }
  const opts = data.view.shiftChoices ? data.view.shiftChoices.slice() : row.isChef ? [data.config.chef.shift] : day.openSunday ? ['11-19'] : ['8-16', '10-18', '12-20'];
  if (day.match && !row.isChef) opts.push('FOOT');
  let h = `<div class="ttl">${esc(row.name)} – ${day.dowLabel} ${fmtDate(date)}</div>`;
  if (row.isStudent) {
    for (const o of opts) h += `<button data-v="${o}" class="c-${o === 'FOOT' ? 'FOOT' : 'STUDENT'}">${o === 'FOOT' ? '⚽ ' + day.match.shift : o}</button>`;
    h += `<button data-v="NONE" class="c-NONE">Aucun étudiant</button>`;
    h += `<button data-v="auto" class="auto">Automatique (déverrouiller)</button>`;
    return showPop(td, h, emp, date);
  }
  for (const o of opts) h += `<button data-v="${o}" class="c-${row.isChef ? 'CHEF' : o}">${o === 'FOOT' ? '⚽ ' + day.match.shift : o}</button>`;
  for (const k of Object.keys(OFF)) if (!row.isChef || ['REPOS', 'CONGE', 'MALADIE', 'FORMATION', 'RTT', ...PAY_CODES].includes(k)) h += `<button data-v="${k}" class="c-${k}">${OFF[k]}</button>`;
  const cur = row.cells[date];
  if (cur && !row.isChef) h += cur.pinned ? `<button data-v="unlock" class="auto">🔓 Déverrouiller</button>` : `<button data-v="lock" class="auto">🔒 Verrouiller (garder en régénérant)</button>`;
  h += `<button data-v="auto" class="auto">Automatique (vider la case)</button>`;
  showPop(td, h, emp, date);
}
function showPop(td, h, emp, date) {
  pop.innerHTML = h;
  pop.hidden = false;
  const r = td.getBoundingClientRect();
  const w = pop.offsetWidth;
  pop.style.left = Math.max(8, Math.min(window.scrollX + r.left, window.scrollX + document.documentElement.clientWidth - w - 8)) + 'px';
  pop.style.top = (window.scrollY + r.bottom + 4) + 'px';
  pop.onclick = ev => {
    const b = ev.target.closest('button'); if (!b) return;
    pop.hidden = true;
    api('/api/cell', { empId: emp, date, value: b.dataset.v });
  };
}

// ----- Glisser-déposer par appui long (horaire et zones) -----
// Appui long (0,4 s) sur un élément, puis on le lâche sur une cible permise. Un petit déplacement avant = défilement.
// opts : { root, source(el) → élément à déplacer ou null, targets(src) → cibles permises, drop(src, target) }
// Souris : événements « pointer ». Doigt (téléphone) : événements « touch », car Android et l'iPhone coupent les
// événements « pointer » pendant un appui long (menu, défilement), ce qui annulait le glisser.
const drag = { timer: null, on: false, src: null, opts: null, ghost: null, over: null, x: 0, y: 0, touch: false, justDropped: false };
function dragEnd() {
  clearTimeout(drag.timer); drag.timer = null;
  if (drag.ghost) drag.ghost.remove();
  document.querySelectorAll('.drag-src, .drag-ok, .drag-over').forEach(x => x.classList.remove('drag-src', 'drag-ok', 'drag-over'));
  document.body.classList.remove('dragging');
  Object.assign(drag, { on: false, src: null, opts: null, ghost: null, over: null, touch: false });
}
function dragStart(opts, target, x, y, touch) {
  if (document.body.classList.contains('readonly') || drag.src) return;
  const src = opts.source(target);
  if (!src) return;
  Object.assign(drag, { src, opts, x, y, touch });
  drag.timer = setTimeout(() => {
    drag.on = true; pop.hidden = true; document.querySelector('.zmenu')?.remove();
    document.body.classList.add('dragging');
    src.classList.add('drag-src');
    opts.targets(src).forEach(el => { if (el !== src) el.classList.add('drag-ok'); });
    drag.ghost = (src.firstElementChild || src).cloneNode(true);
    drag.ghost.classList.add('drag-ghost');
    document.body.appendChild(drag.ghost);
    moveGhost(drag.x, drag.y);
    if (navigator.vibrate) try { navigator.vibrate(30); } catch {}
  }, 400);
}
function dragMove(x, y) {
  if (!drag.on) { if (Math.hypot(x - drag.x, y - drag.y) > 8) dragEnd(); return; } // c'est un défilement
  drag.x = x; drag.y = y;
  moveGhost(x, y);
  // La cible la plus précise sous le doigt (une personne dans une case de zone avant la case elle-même).
  const t = document.elementFromPoint(x, y)?.closest('.drag-ok') || null;
  if (t !== drag.over) { drag.over?.classList.remove('drag-over'); t?.classList.add('drag-over'); drag.over = t; }
}
function dragDrop() {
  const { on, src, over, opts } = drag;
  dragEnd();
  if (!on) return;
  drag.justDropped = true; setTimeout(() => { drag.justDropped = false; }, 400);
  if (over) opts.drop(src, over);
}
function longPressDrag(opts) {
  opts.root.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch' || e.button > 0) return; // le doigt passe par touchstart
    dragStart(opts, e.target, e.clientX, e.clientY, false);
  });
  opts.root.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) { if (drag.src) dragEnd(); return; }
    const t = e.touches[0];
    dragStart(opts, e.target, t.clientX, t.clientY, true);
  }, { passive: true });
}
function moveGhost(x, y) { if (drag.ghost) { drag.ghost.style.left = x + 'px'; drag.ghost.style.top = y + 'px'; } }
document.addEventListener('pointermove', e => { if (drag.src && !drag.touch) dragMove(e.clientX, e.clientY); });
document.addEventListener('pointerup', () => { if (drag.src && !drag.touch) dragDrop(); });
document.addEventListener('pointercancel', () => { if (drag.src && !drag.touch) dragEnd(); });
// Doigt : une fois le glisser lancé, la page ne défile plus (preventDefault), et on suit le doigt.
document.addEventListener('touchmove', e => {
  if (!drag.src || !drag.touch) return;
  const t = e.touches[0];
  if (drag.on) e.preventDefault();
  dragMove(t.clientX, t.clientY);
}, { passive: false });
document.addEventListener('touchend', e => { if (drag.src && drag.touch) { if (drag.on) e.preventDefault(); dragDrop(); } }, { passive: false });
document.addEventListener('touchcancel', () => { if (drag.src && drag.touch) dragEnd(); });
// Appui long sur téléphone : pas de menu du navigateur ni de sélection de texte pendant le glisser.
document.addEventListener('contextmenu', e => { if (drag.src) e.preventDefault(); });
document.addEventListener('selectstart', e => { if (drag.src) e.preventDefault(); });
// Le clic qui suit un dépôt n'ouvre pas le menu de la case.
document.addEventListener('click', e => { if (drag.justDropped) { e.stopPropagation(); e.preventDefault(); } }, true);

// Horaire : échange de deux horaires le même jour, seulement entre deux employés (ou deux étudiants) ;
// les jours suivants ne sont pas recalculés.
const swapGroup = td => td.closest('tr.student') ? 'student' : td.closest('tr.chef') ? null : 'emp';
const swappable = td => td && td.matches('#grid td.cell') && swapGroup(td) && !td.querySelector('.c-MALADIE, .c-FORMATION');
longPressDrag({
  root: $('#grid'),
  source: el => { const td = el.closest('td.cell'); return swappable(td) && td.textContent.trim() ? td : null; },
  targets: td => [...document.querySelectorAll(`#grid td.cell[data-date="${td.dataset.date}"]`)].filter(x => swapGroup(x) === swapGroup(td) && swappable(x)),
  drop: (src, over) => api('/api/swap', { date: src.dataset.date, a: src.dataset.emp, b: over.dataset.emp })
    .then(() => toast('Horaires échangés. « Annuler » pour revenir en arrière.')).catch(() => {}),
});

// ----- Matchs -----
function renderOpenings() {
  const info = data.openingsInfo;
  $('#openingsInfo').textContent = (info.lastFetch ? `Lu sur westlandshopping.be le ${new Date(info.lastFetch).toLocaleString('fr-BE')}.` : 'Pas encore lu sur le site.')
    + (info.lastError ? ` Erreur : ${info.lastError}` : '');
  const list = data.openings;
  $('#openList').innerHTML = list.length ? '<tr><th>Dimanche</th><th>Raison</th><th>Heures du centre</th><th></th></tr>' + list.map(o => `
    <tr class="${o.ignored ? 'ign' : ''}">
      <td>${fmtDate(o.date)}/${o.date.slice(0, 4)}</td><td>${esc(o.label)}</td><td>${esc(o.hours || '—')}</td>
      <td>${o.source === 'manuel' ? `<button data-odel="${o.id}">Supprimer</button>` : `<button data-oign="${o.id}" data-val="${o.ignored ? '' : '1'}">${o.ignored ? 'Réactiver' : 'Ignorer'}</button>`}</td>
    </tr>`).join('') : '<tr><td class="muted">Aucun dimanche d\'ouverture à venir.</td></tr>';
}
$('#openList').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.odel) api('/api/openings/delete', { id: b.dataset.odel });
  if (b.dataset.oign) api('/api/openings/override', { id: b.dataset.oign, ignored: !!b.dataset.val });
});
$('#addOpening').onclick = () => {
  const date = $('#oDate').value;
  if (!date) return toast('Choisis un dimanche');
  api('/api/openings/add', { date, label: $('#oLabel').value });
};

function renderMatches() {
  renderOpenings();
  const info = data.matchesInfo;
  $('#matchesInfo').textContent = (info.lastFetch ? `Dernière mise à jour : ${new Date(info.lastFetch).toLocaleString('fr-BE')}.` : 'Jamais mis à jour.')
    + (info.lastError ? ` Erreur : ${info.lastError}` : '') + ` Matchs de ${$('#monthTitle').textContent}.`;
  const list = data.allMatches;
  $('#matchList').innerHTML = list.length ? '<tr><th>Date</th><th>Adversaire</th><th>Compétition</th><th>Heure</th><th></th></tr>' + list.map(m => `
    <tr class="${m.ignored ? 'ign' : ''}">
      <td>${fmtDate(m.date)}</td><td>${esc(m.opponent)}</td>
      <td>${esc(m.competition)} ${m.confirmed === false ? '<span class="tag warn">heure à confirmer</span>' : ''}</td>
      <td><input type="time" value="${m.time}" data-id="${m.id}" class="mtime"></td>
      <td>${m.source === 'manuel' ? `<button data-del="${m.id}">Supprimer</button>` : `<button data-ign="${m.id}" data-val="${m.ignored ? '' : '1'}">${m.ignored ? 'Réactiver' : 'Ignorer'}</button>`}</td>
    </tr>`).join('') : '<tr><td class="muted">Aucun match à domicile ce mois-ci.</td></tr>';
}
$('#openMatches').onclick = () => $('#matchesDlg').showModal();
$('#refreshMatches').onclick = async e => {
  e.target.disabled = true;
  try { await api('/api/matches/refresh', {}); toast('Calendrier mis à jour'); } finally { e.target.disabled = false; }
};
$('#matchList').addEventListener('change', e => {
  if (e.target.matches('.mtime')) api('/api/matches/override', { id: e.target.dataset.id, time: e.target.value });
});
$('#matchList').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.del) api('/api/matches/delete', { id: b.dataset.del });
  if (b.dataset.ign) api('/api/matches/override', { id: b.dataset.ign, ignored: !!b.dataset.val });
});
$('#addMatch').onclick = () => {
  const date = $('#mDate').value, time = $('#mTime').value;
  if (!date || !time) return toast('Indique la date et l\'heure');
  api('/api/matches/add', { date, time, opponent: $('#mOpp').value });
};

// ----- Paramètres -----
// Disponibilités des étudiants (index 0 = dimanche), avec les mêmes valeurs par défaut que le moteur.
function studentAvailConfig() {
  const s = data.config.students || {};
  const a = s.avail || {};
  return {
    normal: a.normal || [0, 1, 2, 3, 4, 5, 6].map(d => (s.days || [3, 5, 6]).includes(d) ? (s.max ?? 3) : 0),
    match: a.match || [2, 2, 2, 2, 2, 2, 4],
    openSunday: a.openSunday ?? 3,
    dates: a.dates || {},
  };
}
function renderAvail() {
  const a = studentAvailConfig();
  const order = [1, 2, 3, 4, 5, 6, 0], lbl = ['Di', 'Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa'];
  const line = (key, title) => `<tr><td>${title}</td>${order.map(d => `<td><input type="number" min="0" max="10" data-k="${key}" data-d="${d}" value="${a[key][d]}"></td>`).join('')}</tr>`;
  $('#availTable').innerHTML = `<tr><th></th>${order.map(d => `<th>${lbl[d]}</th>`).join('')}</tr>` + line('normal', 'Jour normal') + line('match', 'Jour de match');
  $('#footTeamIn').value = (data.config.foot && data.config.foot.team) || 3;
  $('#openSunIn').value = a.openSunday;
  const dates = Object.entries(a.dates).sort();
  $('#availDates').innerHTML = dates.length ? dates.map(([d, n]) => `<li>${fmtDate(d)}/${d.slice(0, 4)} : ${n} étudiant(s) <button class="ghost" data-del="${d}" title="Supprimer">✕</button></li>`).join('') : '';
}
$('#saveAvail').onclick = async () => {
  const get = k => { const arr = Array(7).fill(0); document.querySelectorAll(`#availTable input[data-k="${k}"]`).forEach(i => { arr[+i.dataset.d] = Number(i.value) || 0; }); return arr; };
  await api('/api/config', { students: { normal: get('normal'), match: get('match'), openSunday: $('#openSunIn').value }, footTeam: $('#footTeamIn').value });
  toast('Disponibilités enregistrées');
};
$('#addAvail').onclick = () => {
  if (!$('#availDate').value || $('#availN').value === '') return toast('Indique la date et le nombre d\'étudiants');
  api('/api/config', { studentDate: { date: $('#availDate').value, n: $('#availN').value } });
};
$('#availDates').addEventListener('click', e => {
  const b = e.target.closest('button[data-del]'); if (b) api('/api/config', { studentDate: { date: b.dataset.del, n: null } });
});

function renderSettings() {
  renderAvail();
  $('#accountBtn').hidden = data.account.mode !== 'cloud';
  $('#accEmail').textContent = data.account.email || '';
  $('#accountLabel').textContent = data.account.email || 'Mon compte';
  const c = data.config;
  const ch = c.chef, days = (ch.days || [2, 3, 4, 5, 6]).map(d => DOW_SHORT[d].slice(0, 3).toLowerCase()).join(', ');
  $('#teamChefInfo').innerHTML = `<p><b>${esc(ch.name)}</b> · chef terrain · ${esc(ch.shift)} · ${days}${ch.monthlyWeek === false ? '' : ' (une semaine par mois du lundi au vendredi)'}</p>`
    + `<p>Chef de parc : <b>${c.parkChief && c.parkChief.name ? esc(c.parkChief.name) : 'non renseigné'}</b> (affiché dans l'export Excel)</p>`;
  if (document.body.dataset.page === 'team') loadTeam();
  const name = id => (c.employees.find(e => e.id === id) || {}).name || id;
  $('#refSat').value = c.rotation.refSaturday;
  $('#refGroup').innerHTML = c.rotation.groups.map((g, i) => `<option value="${i}" ${i === c.rotation.refGroup ? 'selected' : ''}>${g.map(name).join(' et ')}</option>`).join('');
  $('#chefName').textContent = c.chef.name;
  setTimeout(renderSetValues);
  $('#chefWeek').innerHTML = data.view.chefWeekOptions.map(mo => {
    const fri = new Date(mo + 'T12:00:00'); fri.setDate(fri.getDate() + 4);
    return `<option value="${mo}" ${mo === data.view.chefWeek ? 'selected' : ''}>Du lundi ${fmtDate(mo)} au vendredi ${String(fri.getDate()).padStart(2, '0')}/${String(fri.getMonth() + 1).padStart(2, '0')}</option>`;
  }).join('');
}
// ----- Paramètres en rubriques (comme les réglages d'une appli) : la liste à gauche, la rubrique à droite ;
// sur téléphone, la liste puis la rubrique en plein écran (« ‹ Paramètres » pour revenir). -----
const SET_INFO = {
  compte: ['Mon compte', 'Ton adresse, ton mot de passe et la déconnexion.'],
  apparence: ['Apparence', 'Clair, sombre ou automatique, pour cet appareil.'],
  notifications: ['Notifications', 'Les alertes sur ton téléphone ou ton ordinateur, même quand l\'outil est fermé.'],
  planning: ['Planning', 'Le roulement des week-ends, la semaine du chef terrain et les outils du mois affiché.'],
  chefs: ['Chef terrain & chef de parc', 'Leur nom, leur horaire et leurs jours de travail.'],
  pointage: ['Pointage', 'Les seuils des alertes de retard, d\'oubli et d\'heures supplémentaires, et la tablette du local.'],
  acces: ['Accès au planning', 'Qui peut voir ou modifier le planning, et l\'espace affiché.'],
  historique: ['Historique', 'Les 12 dernières modifications de l\'horaire : reviens à l\'état d\'avant une étape.'],
  sauvegardes: ['Sauvegardes', 'Les copies complètes du planning, faites chaque lundi à 3 h.'],
};
let setTab = (() => { try { return localStorage.getItem('setTab') || 'compte'; } catch { return 'compte'; } })();
// Une rubrique s'affiche si au moins une de ses cartes est permise (rôle, site, mode en ligne).
const SET_EMP = ['compte', 'apparence', 'notifications'];
function setAvailable(k) {
  if (document.body.classList.contains('employee') && !SET_EMP.includes(k)) return false;
  return [...document.querySelectorAll(`#setLayout [data-in="${k}"]`)].some(c => {
    const was = c.classList.contains('set-off'); c.classList.remove('set-off');
    const ok = getComputedStyle(c).display !== 'none'; if (was) c.classList.add('set-off'); return ok;
  });
}
function renderSetTab(open) {
  const tabs = [...document.querySelectorAll('.set-tab')];
  tabs.forEach(b => { b.hidden = !setAvailable(b.dataset.set); });
  if (!setAvailable(setTab)) setTab = (tabs.find(b => !b.hidden) || { dataset: { set: 'compte' } }).dataset.set;
  tabs.forEach(b => { const on = b.dataset.set === setTab; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  document.querySelectorAll('#setLayout [data-in]').forEach(c => c.classList.toggle('set-off', c.dataset.in !== setTab));
  const [t, sub] = SET_INFO[setTab] || ['', '']; $('#setTitle').textContent = t; $('#setSub').textContent = sub;
  if (open !== undefined) $('#setLayout').classList.toggle('open', !!open);
}
// Thème : '0' clair, '1' sombre, 'auto' = comme l'appareil.
const themeMode = () => { try { return localStorage.getItem('dark') || '0'; } catch { return '0'; } };
function applyThemeMode(m) {
  try { localStorage.setItem('dark', m); } catch {}
  document.documentElement.classList.toggle('dark', m === '1' || (m === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches));
  renderDarkBtn(); renderModePick();
}
function renderModePick() { document.querySelectorAll('.set-theme [data-mode]').forEach(b => { const on = b.dataset.mode === themeMode(); b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }); }
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (themeMode() === 'auto') applyThemeMode('auto'); });
function renderSetValues() {
  if (!data) return;
  const acc = data.account, cloud = acc.mode === 'cloud', c = data.config || {}, ch = c.chef;
  $('#setEmail').textContent = acc.email || (cloud ? '' : 'Version locale');
  document.querySelectorAll('#setAccount .set-cloud').forEach(r => { r.hidden = !cloud; });
  document.querySelector('#setAccount .set-local').hidden = cloud;
  if (ch) {
  const days = (ch.days || [2, 3, 4, 5, 6]).map(d => DOW_SHORT[d].slice(0, 3).toLowerCase()).join(', ');
  $('#setChefInfo').textContent = `${ch.name} · ${ch.shift} · ${days}${ch.monthlyWeek === false ? '' : ' · une semaine par mois du lundi au vendredi'}`;
  $('#setParkInfo').textContent = c.parkChief && c.parkChief.name ? `${c.parkChief.name} · affiché en premier dans l'export Excel` : 'Pas encore renseigné';
  const ps = { late: 5, forgot: 30, extra: 15, ...(c.punch || {}) };
  if (document.activeElement && !/^set(Late|Forgot|Extra)$/.test(document.activeElement.id)) { $('#setLate').value = ps.late; $('#setForgot').value = ps.forgot; $('#setExtra').value = ps.extra; }
  }
  renderModePick();
  renderSetPush();
  renderSetTab();
}
$('#setLayout').addEventListener('click', async e => {
  const t = e.target.closest('.set-tab');
  if (t) { setTab = t.dataset.set; try { localStorage.setItem('setTab', setTab); } catch {} renderSetTab(true); window.scrollTo(0, 0); return; }
  if (e.target.closest('.set-back')) { $('#setLayout').classList.remove('open'); window.scrollTo(0, 0); return; }
  const m = e.target.closest('.set-theme [data-mode]'); if (m) return applyThemeMode(m.dataset.mode);
  if (e.target.closest('.set-chef-edit')) return openChef();
  if (e.target.closest('[data-pushopen]')) return openPushDlg();
  if (e.target.closest('#setKiosk')) return $('#puKioskBtn').click();
  if (e.target.closest('#setPassSave')) {
    try { await authCall('/api/auth/password', { password: $('#setPass').value }); $('#setPass').value = ''; toast('Mot de passe changé'); } catch (err) { toast(err.message); }
    return;
  }
  if (e.target.closest('#setLogout')) { if (!await uiOk('Se déconnecter de cet appareil ?')) return; await authCall('/api/auth/logout', {}); data = null; showLogin(); return; }
  if (e.target.closest('#setPunchSave')) {
    const b = { late: $('#setLate').value, forgot: $('#setForgot').value, extra: $('#setExtra').value };
    try { await invApi('/api/punch/settings', b); data.config.punch = { ...(data.config.punch || {}), late: +b.late, forgot: +b.forgot, extra: +b.extra }; toast('Alertes du pointage enregistrées'); } catch {}
  }
});
$('#openSettings').addEventListener('click', () => { $('#setLayout').classList.remove('open'); renderSetValues(); });
$('#saveRotation').onclick = () => api('/api/config', { rotation: { refSaturday: $('#refSat').value, refGroup: $('#refGroup').value } }).then(() => toast('Roulement enregistré'));
$('#saveChef').onclick = () => api('/api/config', { chefWeek: { month, monday: $('#chefWeek').value } }).then(() => toast('Semaine enregistrée'));
$('#unlock').onclick = () => api('/api/unlock', {}).then(() => toast('Cases déverrouillées'));
$('#clear').onclick = async () => await uiOk('Vider le mois (les cases verrouillées sont gardées) ?') && api('/api/clear', {});

// ----- Maladie et demandes (même fenêtre, plusieurs lignes) -----
const today = () => new Date().toISOString().slice(0, 10);
const REQUEST_CHOICES = [['8-16', '8-16'], ['10-18', '10-18'], ['12-20', '12-20'], ['REPOS', 'X · Repos'], ['CONGE', 'C · Congé légal payé'], ['RTT', 'RTT'],
  ['SS', 'SS · Congé sans solde'], ['ANC', "ANC · Congé d'ancienneté"], ['PC', 'PC · Petit chômage'], ['PATERNITE', 'CP · Congé de paternité'], ['AT', 'AT · Accident de travail'],
  ['AJ', 'AJ · Absence justifiée'], ['RJ', 'RJ · Récup jour férié'], ['CS', 'CS · Congé syndical'], ['RS', 'RS · Récup syndicale'], ['FS', 'FS · Formation syndicale'], ['MS', 'MS · Mission syndicale']];
const activeEmps = () => data.config.employees.filter(e => !e.end || e.end >= today());
// Maladie / formation : aussi le chef terrain et le chef de parc (identifiant fixe « chef-parc »).
const chiefs = () => [{ id: data.config.chef.id, name: `${data.config.chef.name} (chef terrain)` },
  ...(data.config.parkChief && data.config.parkChief.name ? [{ id: 'chef-parc', name: `${data.config.parkChief.name} (chef de parc)` }] : [])];
const personName = id => (activeEmps().concat(data.config.employees, chiefs()).find(e => e.id === id) || {}).name || id;

function entriesDialog({ prefix, endpoint, withValue, describe, withChiefs }) {
  let rows = [];
  const el = id => $('#' + prefix + id);
  function render() {
    const opts = withChiefs ? [...activeEmps(), ...chiefs()] : activeEmps();
    // Formulaire vide au départ : on ajoute une ligne et on choisit l'employé (personne n'est pré-sélectionné).
    if (!rows.length) { el('Rows').innerHTML = '<p class="muted empty-rows">Aucun employé pour le moment. Clique sur le bouton ci-dessous pour en ajouter un.</p>'; return; }
    el('Rows').innerHTML = rows.map((s, i) => `
      <div class="row">
        <label>Employé <select data-i="${i}" data-k="empId"><option value="" ${s.empId ? '' : 'selected'} disabled>— Choisir —</option>${opts.map(e => `<option value="${e.id}" ${e.id === s.empId ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</select></label>
        ${withValue ? `<label>Quoi <select data-i="${i}" data-k="value">${REQUEST_CHOICES.map(([v, l]) => `<option value="${v}" ${v === s.value ? 'selected' : ''}>${l}</option>`).join('')}</select></label>` : ''}
        <label>Du <input type="date" data-i="${i}" data-k="from" value="${s.from}"></label>
        <label>Au <input type="date" data-i="${i}" data-k="to" value="${s.to}"></label>
        ${prefix === 'sick' && data.account.role === 'admin' ? `<label class="cert-pick">Certificat (facultatif) ${s.file ? `<span class="cert-name">📎 ${esc(s.file.name)} <button type="button" class="ghost" data-nofile="${i}" title="Retirer le certificat">✕</button></span>` : `<input type="file" accept="image/*,application/pdf" data-i="${i}" data-k="file">`}</label>` : ''}
        <button data-rm="${i}" class="ghost" title="Retirer cette ligne">✕</button>
      </div>`).join('');
  }
  const blank = from => ({ empId: '', value: '8-16', from, to: from });
  el('Open').onclick = () => {
    rows = [];
    render(); el('Result').innerHTML = ''; el('Dlg').showModal();
  };
  el('Add').onclick = () => {
    const last = rows[rows.length - 1];
    rows.push(last ? { ...last, empId: '' } : blank(today()));
    render();
  };
  el('Rows').addEventListener('change', e => {
    const { i, k } = e.target.dataset; if (i === undefined) return;
    if (k === 'file') { rows[i].file = e.target.files[0] || null; return render(); }
    rows[i][k] = e.target.value;
    if (k === 'from' && rows[i].to < rows[i].from) { rows[i].to = rows[i].from; render(); }
  });
  el('Rows').addEventListener('click', e => {
    const nf = e.target.closest('button[data-nofile]'); if (nf) { rows[Number(nf.dataset.nofile)].file = null; return render(); }
    const b = e.target.closest('button[data-rm]'); if (!b) return;
    rows.splice(Number(b.dataset.rm), 1); render();
  });
  el('Save').onclick = async e => {
    if (!rows.length) return toast('Ajoute au moins un employé');
    if (rows.some(s => !s.empId)) return toast("Choisis l'employé sur chaque ligne");
    if (rows.some(s => !s.from || !s.to)) return toast('Indique les dates');
    e.target.disabled = true; e.target.textContent = 'Calcul en cours…';
    try {
      month = rows.map(s => s.from).sort()[0].slice(0, 7);
      const r = await api(endpoint, { entries: rows.map(({ file, ...s }) => s), regenerate: el('Regen').checked });
      // Certificats choisis sur les lignes : envoyés une fois la maladie enregistrée.
      for (const s of rows.filter(s => s.file)) {
        try { await sendCertificate(s.empId, s.from, s.to, s.file); }
        catch (err) { toast(`Maladie enregistrée, mais certificat non envoyé : ${err.message}`); }
      }
      const { regenerated, changes } = r.result;
      const nameOf = personName;
      const period = s => s.from === s.to ? `le ${fmtDate(s.from)}` : `du ${fmtDate(s.from)} au ${fmtDate(s.to)}`;
      let h = `<div class="ok-box">${rows.map(s => esc(describe(nameOf(s.empId), s, period(s)))).join('<br>')}`;
      h += regenerated.length ? '<br>Horaire recalculé.' : '<br>Horaire non recalculé (mois pas encore généré ou option décochée).';
      h += '</div>';
      el('Result').innerHTML = changesHtml(h, { regenerated, changes });
    } finally { e.target.disabled = false; e.target.textContent = 'Valider'; }
  };
}
// ----- Compteur des maladies (administrateurs) : jours, absences, certificats -----
let sickOpen = null; // personne dont on voit le détail
async function sendCertificate(empId, from, to, file) {
  if (file.size > 10 * 1024 * 1024) throw new Error('fichier trop lourd (10 Mo maximum)');
  const type = file.type || (/\.pdf$/i.test(file.name) ? 'application/pdf' : '');
  const j = await invApi('/api/hr/certificate', { month, empId, from, to, name: file.name, type, data: await readB64(file) });
  data = j; render();
}
function renderSickCounter() {
  const s = data.sick, card = $('#sickCounterCard');
  card.hidden = !s; if (!s) return;
  const people = s.people;
  const tot = people.reduce((n, p) => n + p.yearDays, 0), alerts = people.filter(p => p.alert).length;
  $('#sickCounterInfo').textContent = `${tot} jour${tot > 1 ? 's' : ''} de maladie cette année${alerts ? ` · ${alerts} alerte${alerts > 1 ? 's' : ''}` : ''}`;
  const dd = d => d.split('-').reverse().slice(0, 2).join('/');
  $('#sickCounter').innerHTML = '<div class="scroll-x"><table class="list sick-count"><tr><th>Personne</th><th>Ce mois</th><th>Cette année</th><th>Absences (année)</th><th>6 derniers mois</th><th>Certificats</th><th></th></tr>'
    + people.map(p => `<tr class="${p.alert ? 'alert' : ''}" data-person="${p.id}"><td><b>${esc(p.name)}</b></td>
      <td>${p.monthDays ? p.monthDays + ' j' : '—'}</td><td>${p.yearDays ? '<b>' + p.yearDays + ' j</b>' : '—'}</td><td>${p.yearCount || '—'}</td>
      <td>${p.last6 ? p.last6 : '—'}${p.alert ? ` <span class="tag warn">⚠ ${p.last6} absences en 6 mois</span>` : ''}</td>
      <td>${!p.periods.length ? '—' : p.missing ? `<span class="tag negative">⚠ ${p.missing} manquant${p.missing > 1 ? 's' : ''}</span>` : '<span class="tag positive">✓ tous reçus</span>'}</td>
      <td>${p.periods.length ? `<button class="ghost">${sickOpen === p.id ? 'Fermer' : 'Détail'}</button>` : ''}</td></tr>`
      + (sickOpen === p.id ? `<tr class="sick-detail"><td colspan="7"><ul>${p.periods.map(a => `<li><span class="when">${a.from === a.to ? 'le ' + dd(a.from) : `du ${dd(a.from)} au ${dd(a.to)}`} · ${a.days} jour${a.days > 1 ? 's' : ''}</span>
          ${a.certs.length ? a.certs.map(c => `<span class="cert ok">📎 <a href="#" data-cert="${c.id}">${esc(c.name)}</a> <button class="ghost" data-certdel="${c.id}" title="Retirer ce certificat">✕</button></span>`).join('') : '<span class="cert missing">⚠ certificat manquant</span>'}
          <label class="btn cert-add">+ Certificat<input type="file" accept="image/*,application/pdf" hidden data-certup="${p.id}|${a.from}|${a.to}"></label></li>`).join('')}</ul></td></tr>` : '')).join('')
    + `</table></div><p class="muted small">Alerte à partir de ${s.alertAt} absences sur les 6 derniers mois. Les certificats sont rangés dans le stockage privé (administrateurs seulement).</p>`;
}
$('#sickCounter').addEventListener('click', async e => {
  const cert = e.target.closest('[data-cert]');
  if (cert) {
    e.preventDefault();
    const q = { month, id: cert.dataset.cert };
    if (!backend) { window.open('/api/hr/certificate/file?' + new URLSearchParams(q), '_blank'); return; }
    const w = window.open('', '_blank');
    const out = await backend.handle('GET', '/api/hr/certificate/file', q, {});
    if (!out.file) { if (w) w.close(); return toast((out.json && out.json.error) || 'Ouverture impossible'); }
    const url = URL.createObjectURL(new Blob([out.file], { type: out.type }));
    if (w) w.location.href = url; else saveFile(new File([out.file], out.filename, { type: out.type }));
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return;
  }
  const del = e.target.closest('[data-certdel]');
  if (del) { if (await uiOk('Retirer ce certificat ? Le fichier sera supprimé.')) { const j = await invApi('/api/hr/certificate/delete', { month, id: del.dataset.certdel }).catch(() => null); if (j) { data = j; render(); toast('Certificat retiré'); } } return; }
  if (e.target.closest('label, input')) return;
  const tr = e.target.closest('tr[data-person]');
  if (tr) { sickOpen = sickOpen === tr.dataset.person ? null : tr.dataset.person; renderSickCounter(); }
});
$('#sickCounter').addEventListener('change', async e => {
  const up = e.target.closest('input[data-certup]'); if (!up || !up.files.length) return;
  const [empId, from, to] = up.dataset.certup.split('|');
  try { await sendCertificate(empId, from, to, up.files[0]); toast('Certificat ajouté'); } catch (err) { toast(err.message); }
});
// Maladies / formations déjà dans l'horaire : on peut changer les dates ou les supprimer (l'horaire est recalculé).
const ABSENCE_LISTS = [{ code: 'MALADIE', prefix: 'sick', word: 'maladie' }, { code: 'FORMATION', prefix: 'form', word: 'formation' }];
let absEdit = null; // période en cours de modification : `${code}|${empId}|${from}`
function renderAbsences() {
  renderSickCounter();
  const nameOf = personName;
  for (const { code, prefix, word } of ABSENCE_LISTS) {
    const list = (data.absences || []).filter(a => a.code === code);
    const el = $('#' + prefix + 'List');
    if (!list.length) { el.innerHTML = `<p class="muted">Aucune ${word} en cours ou à venir.</p>`; continue; }
    el.innerHTML = `<div class="abs-wrap"><table class="list"><tr><th>Employé</th><th>Du</th><th>Au</th><th>État</th><th></th></tr>` + list.map(a => {
      const key = `${a.code}|${a.empId}|${a.from}`;
      const state = a.to < today() ? 'Terminée' : a.from > today() ? 'À venir' : 'En cours';
      const past = a.to < today();
      const attrs = `data-code="${a.code}" data-emp="${a.empId}" data-from="${a.from}" data-to="${a.to}"`;
      if (absEdit === key) return `<tr ${attrs}><td>${esc(nameOf(a.empId))}</td>
        <td><input type="date" class="abs-from" value="${a.from}"></td><td><input type="date" class="abs-to" value="${a.to}"></td><td>${state}</td>
        <td class="abs-actions"><button class="primary abs-save">Enregistrer</button> <button class="ghost abs-cancel">Annuler</button></td></tr>`;
      return `<tr ${attrs}><td>${esc(nameOf(a.empId))}</td><td>${fmtDate(a.from)}</td><td>${fmtDate(a.to)}</td><td>${state}</td>
        <td class="abs-actions">${past ? '' : `<button class="abs-edit">Modifier</button> <button class="ghost danger abs-del">Supprimer</button>`}</td></tr>`;
    }).join('') + '</table></div><p class="muted small">Les jours déjà passés ne sont pas modifiés. Après un changement, l\'horaire des autres est recalculé.</p>';
  }
}
for (const { prefix, word } of ABSENCE_LISTS) $('#' + prefix + 'List').addEventListener('click', async e => {
  const tr = e.target.closest('tr[data-code]'); if (!tr) return;
  const a = { code: tr.dataset.code, empId: tr.dataset.emp, from: tr.dataset.from, to: tr.dataset.to };
  const name = personName(a.empId);
  const send = async (body, msg) => {
    e.target.disabled = true;
    try {
      const r = await api('/api/absence/edit', { ...a, ...body, regenerate: true });
      absEdit = null; renderAbsences(); toast(msg);
      $('#' + prefix + 'Result').innerHTML = changesHtml(`<div class="ok-box">${esc(msg)}</div>`, r.result);
    } finally { e.target.disabled = false; }
  };
  if (e.target.closest('.abs-edit')) { absEdit = `${a.code}|${a.empId}|${a.from}`; renderAbsences(); }
  else if (e.target.closest('.abs-cancel')) { absEdit = null; renderAbsences(); }
  else if (e.target.closest('.abs-del')) {
    if (await uiOk(`Supprimer la ${word} de ${name} (${fmtDate(a.from)} → ${fmtDate(a.to)}) ? Son horaire sera recalculé.`))
      await send({ remove: true }, `${word[0].toUpperCase() + word.slice(1)} de ${name} supprimée.`);
  } else if (e.target.closest('.abs-save')) {
    const newFrom = tr.querySelector('.abs-from').value, newTo = tr.querySelector('.abs-to').value;
    if (!newFrom || !newTo || newTo < newFrom) return toast('Dates invalides');
    await send({ newFrom, newTo }, `${word[0].toUpperCase() + word.slice(1)} de ${name} : du ${fmtDate(newFrom)} au ${fmtDate(newTo)}.`);
  }
});
function changesHtml(head, { regenerated, changes }) {
  let h = head;
  if (changes.length) {
    h += `<h4>Changements à prévenir (${changes.length})</h4><div class="changes"><table class="list"><tr><th>Date</th><th>Qui</th><th>Avant</th><th>Après</th></tr>`
      + changes.map(c => `<tr><td>${fmtDate(c.date)}</td><td>${esc(c.name)}</td><td>${esc(c.before)}</td><td><b>${esc(c.after)}</b></td></tr>`).join('')
      + '</table></div>';
  } else if (regenerated.length) h += '<p class="muted">Aucun autre horaire ne change.</p>';
  return h;
}

entriesDialog({ prefix: 'sick', endpoint: '/api/sick', withValue: false, withChiefs: true,
  describe: (name, s, period) => `${name} est en maladie ${period}.` });
entriesDialog({ prefix: 'form', endpoint: '/api/formation', withValue: false, withChiefs: true,
  describe: (name, s, period) => `${name} est en formation ${period}.` });
entriesDialog({ prefix: 'req', endpoint: '/api/requests', withValue: true,
  describe: (name, s, period) => `${name} : ${(REQUEST_CHOICES.find(c => c[0] === s.value) || [, s.value])[1]} ${period}.` });

// ----- Zones & dispatch : tournantes d'un jour (calculées par le serveur à partir de l'horaire) -----
const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDay = (date, n) => { const d = new Date(date + 'T12:00:00'); d.setDate(d.getDate() + n); return localDay(d); };
const Z_LABEL = { Z1: 'Zone 1', Z2: 'Zone 2', Z3: 'Zone 3', D: 'Dispatch', T: 'Toutes les zones' };
const Z_PLACE = { Z1: 'Total-Delhaize', Z2: 'City-Crélan', Z3: 'Toit & sous-terrain', D: 'Bureau', T: 'Seul sur le terrain' };
const DAY_NAMES = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
let zDate = localDay(), zView = 'people', zData = null, zTab = 'now', zCounts = null;
// Onglet « Maintenant » : créneau choisi avec ‹ › (n'importe quel jour) ; null = créneau en cours (ou le premier).
let zPick = null;
try { zView = localStorage.getItem('zView') || zView; } catch {}

async function loadZones() {
  const j = await call('/api/zones', null, { month: zDate.slice(0, 7), date: zDate });
  if (j.error) return toast(j.error);
  zData = j.zones; zCounts = j.fieldCounts || null; syncZTeam(); renderZones();
}
function renderZones() {
  setZTab(zTab);
  const d = new Date(zDate + 'T12:00:00');
  $('#zTitle').textContent = `${DAY_NAMES[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  $('#zDate').value = zDate;
  $('#zvPeople').classList.toggle('on', zView === 'people');
  $('#zvZones').classList.toggle('on', zView === 'zones');
  if (data) renderZTeam();
  if (zTab === 'now') renderNow();
  if (zTab === 'me') renderMyDay();
  $('#zLegend').innerHTML = ['Z1', 'Z2', 'Z3', 'D', 'T'].map(z => `<span><i class="z-${z}"></i>${Z_LABEL[z]} · ${Z_PLACE[z]}</span>`).join('') + '<span>☕ Pause 30 min</span>' + (isEmpView() ? '' : '<span>🔒 Changé à la main</span>');
  const z = zData;
  if (!z || z.date !== zDate) { $('#zBox').innerHTML = '<p class="muted pad">Chargement…</p>'; return; }
  if (z.closed) { $('#zBox').innerHTML = "<p class=\"muted pad\">Westland fermé ce jour-là. Si vous travaillez quand même, ajoute les personnes dans « Équipe du jour » ci-dessus.</p>"; return; }
  if (!z.people.length) { $('#zBox').innerHTML = isEmpView() ? "<p class='muted pad'>Pas d'équipe prévue ce jour-là.</p>" : "<p class=\"muted pad\">Pas encore d'équipe pour ce jour. Ajoute les personnes et leur horaire dans « Équipe du jour » ci-dessus, puis enregistre.</p>"; return; }
  if (isPhone()) { $('#zBox').innerHTML = zonesCards(z); return; }
  const head = `<tr><th class="name">${zView === 'people' ? 'Personne' : 'Zone'}</th>${zView === 'people' ? '<th>Horaire</th>' : ''}${z.slots.map(s => `<th>${s.label}</th>`).join('')}${zView === 'people' ? '<th>Pause</th>' : ''}</tr>`;
  let body = '';
  if (zView === 'people') {
    for (const p of z.people) {
      body += `<tr><td class="name"><b>${esc(p.name)}</b></td><td class="muted">${esc((z.plan && z.plan.roleOf[p.id]) || p.shift)}</td>`;
      p.cells.forEach((c, s) => {
        const pause = p.pause && p.pause.slot === s ? `<small class="z-pause">☕ ${p.pause.start}</small>` : '';
        if (!c) { body += `<td class="zcell off">${pause}</td>`; return; }
        body += `<td class="zcell ${c.manual ? 'lock' : ''}" data-person="${p.id}" data-slot="${s}">`
          + (c.code ? `<span class="z-${c.code}"><b>${c.code === 'D' ? 'Dispatch' : c.code === 'T' ? 'Toutes zones' : c.code}</b><small>${Z_PLACE[c.code]}</small></span>` : '') + pause + '</td>';
      });
      body += `<td>${p.pause ? `${p.pause.start}-${p.pause.end}` : '<span class="muted">—</span>'}</td></tr>`;
    }
  } else {
    // Une personne seule sur le terrain : une seule case sur les 3 zones, elle choisit où aller.
    // Chaque nom peut être glissé (appui long) sur un collègue du même créneau (échange) ou dans une autre zone.
    const inZone = (code, s) => z.people.filter(p => p.cells[s] && p.cells[s].code === code);
    const who = (p, s) => `<div class="zp ${p.cells[s].manual ? 'lock' : ''}" data-person="${p.id}" data-slot="${s}"><span>${esc(p.name)}</span></div>`;
    const list = (code, s) => { const ps = inZone(code, s); return ps.length ? ps.map(p => who(p, s)).join('') : '<span class="muted">—</span>'; };
    for (const code of ['Z1', 'Z2', 'Z3', 'D'])
      body += `<tr><td class="name"><span class="zname z-${code}"><b>${Z_LABEL[code]}</b><small>${Z_PLACE[code]}</small></span></td>`
        + z.byZone.map((b, s) => {
          if (code === 'D' || !b.T.length) return `<td class="zlist" data-zone="${code}" data-slot="${s}">${list(code, s)}</td>`;
          if (code !== 'Z1') return '';
          return `<td class="zlist zalone" rowspan="3"><span class="z-T">${inZone('T', s).map(p => `<div class="zp" data-person="${p.id}" data-slot="${s}"><b>${esc(p.name)}</b></div>`).join('')}<small>Seul sur le terrain : couvre les 3 zones, il choisit où aller</small></span></td>`;
        }).join('') + '</tr>';
    body += '<tr><td class="name"><b>Pauses</b></td>' + z.slots.map((_, s) => `<td class="zlist">${z.people.filter(p => p.pause && p.pause.slot === s)
      .sort((a, b) => a.pause.start.localeCompare(b.pause.start)).map(p => `<div>☕ ${p.pause.start} ${esc(p.name)}</div>`).join('') || '<span class="muted">—</span>'}</td>`).join('') + '</tr>';
  }
  $('#zBox').innerHTML = `<table class="ztable">${head}${body}</table>`;
}
// Téléphone : des cartes au lieu du grand tableau (une par personne, ou une par créneau).
const isPhone = () => matchMedia('(max-width: 700px)').matches;
matchMedia('(max-width: 700px)').addEventListener('change', () => { if (zData) renderZones(); });
const zCode = c => `<span class="zs-code z-${c}"><b>${c === 'D' ? 'Dispatch' : c === 'T' ? 'Toutes zones' : Z_LABEL[c]}</b><small>${Z_PLACE[c]}</small></span>`;
function zonesCards(z) {
  if (zView === 'people') return '<div class="zcards">' + z.people.map(p => `
    <div class="zcard">
      <div class="zcard-head"><b>${esc(p.name)}</b><span class="muted">${esc(p.shift)}${p.pause ? ` · ☕ ${p.pause.start}-${p.pause.end}` : ''}</span></div>
      ${p.cells.map((c, s) => c ? `<div class="zslot zcell ${c.manual ? 'lock' : ''}" data-person="${p.id}" data-slot="${s}">
        <span class="zs-time">${z.slots[s].label}</span>${c.code ? zCode(c.code) : ''}</div>` : '').join('')}
    </div>`).join('') + '</div>';
  const names = list => list.length ? list.map(esc).join(', ') : '<span class="muted">—</span>';
  return '<div class="zcards">' + z.slots.map((sl, s) => {
    const b = z.byZone[s];
    const pauses = z.people.filter(p => p.pause && p.pause.slot === s).map(p => `☕ ${p.pause.start} ${esc(p.name)}`);
    const zones = b.T.length
      ? `<div class="zline">${zCode('T')}<span>${names(b.T)}</span></div>`
      : ['Z1', 'Z2', 'Z3'].map(c => `<div class="zline">${zCode(c)}<span>${names(b[c])}</span></div>`).join('');
    return `<div class="zcard"><div class="zcard-head"><b>${sl.label}</b></div>${zones}
      <div class="zline">${zCode('D')}<span>${names(b.D)}</span></div>
      ${pauses.length ? `<p class="muted small">${pauses.join(' · ')}</p>` : ''}</div>`;
  }).join('') + '</div>';
}
// Équipe du jour : modifiable avant d'enregistrer (zTeamDirty) ; sinon recopiée de ce que le serveur utilise.
const Z_SHIFTS = [['8-16', '8-16'], ['10-18', '10-18'], ['12-20', '12-20'], ['11-19', '11-19'], ['FOOT', 'Horaire foot']];
let zTeam = [], zTeamDirty = false;
function syncZTeam() {
  if (zTeamDirty || !zData) return;
  zTeam = zData.people.map(p => ({ id: p.id, name: p.name, shift: p.raw }));
}
function renderZTeam() {
  const z = zData;
  $('#zTeamSrc').textContent = !z ? '' : z.custom ? 'Enregistrée' : z.people.length ? 'Horaire du jour' : 'À faire';
  $('#zTeamSrc').className = 'chip ' + (z && z.custom ? 'z-D' : 'empty');
  $('#zTeamCount').textContent = zTeam.length ? `· ${zTeam.length} personne${zTeam.length > 1 ? 's' : ''}` : '';
  // Repliée par défaut ; ouverte s'il n'y a personne ou si une modification n'est pas enregistrée.
  if (zTeamDirty || (z && !z.people.length)) $('#zTeamCard').open = true;
  $('#zTeamUse').hidden = !(z && z.custom);
  $('#zTeamSave').classList.toggle('pulse', zTeamDirty);
  const emps = data.config.employees.filter(e => !e.end || e.end >= zDate);
  const studs = Array.from({ length: 6 }, (_, k) => `student-${k + 1}`);
  const taken = zTeam.map(t => t.id);
  if (!zTeam.length) { $('#zTeamRows').innerHTML = '<p class="muted empty-rows">Personne pour le moment. Clique sur « + Ajouter une personne ».</p>'; return; }
  $('#zTeamRows').innerHTML = zTeam.map((t, i) => {
    // id '' : pas encore choisi ; 'x-…' : renfort avec un nom libre.
    const other = t.id.startsWith('x-');
    const opt = (v, l) => `<option value="${v}" ${t.id === v ? 'selected' : ''} ${t.id !== v && taken.includes(v) ? 'disabled' : ''}>${esc(l)}</option>`;
    const shifts = Z_SHIFTS.some(s => s[0] === t.shift) ? Z_SHIFTS : [...Z_SHIFTS, [t.shift, t.shift]];
    return `<div class="row">
      <label>Personne <select data-i="${i}" data-k="who">${t.id ? '' : '<option value="" selected disabled>— Choisir —</option>'}
        <optgroup label="Employés">${emps.map(e => opt(e.id, e.name)).join('')}</optgroup>
        <optgroup label="Chef terrain">${opt(data.config.chef.id, data.config.chef.name)}</optgroup>
        <optgroup label="Étudiants">${studs.map(s => opt(s, 'Student ' + s.slice(8))).join('')}</optgroup>
        <option value="__other" ${other ? 'selected' : ''}>Autre (renfort)…</option></select></label>
      ${other ? `<label>Nom <input data-i="${i}" data-k="name" value="${esc(t.name || '')}" placeholder="Nom et prénom" maxlength="40"></label>` : ''}
      <label>Horaire <select data-i="${i}" data-k="shift">${shifts.map(([v, l]) => `<option value="${v}" ${v === t.shift ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      <button data-rm="${i}" class="ghost" title="Retirer de l'équipe du jour">✕</button>
    </div>`;
  }).join('');
}
$('#zTeamRows').addEventListener('change', e => {
  const { i, k } = e.target.dataset; if (i === undefined) return;
  const t = zTeam[i];
  if (k === 'who') {
    if (e.target.value === '__other') { t.id = 'x-'; t.name = ''; }
    else {
      t.id = e.target.value; delete t.name;
      // Chef terrain : son horaire habituel par défaut.
      if (t.id === data.config.chef.id && Z_SHIFTS.some(s => s[0] === data.config.chef.shift)) t.shift = data.config.chef.shift;
    }
  } else t[k] = e.target.value;
  zTeamDirty = true; renderZTeam();
  if (k === 'who' && t.id === 'x-') document.querySelector(`#zTeamRows input[data-i="${i}"]`)?.focus();
});
$('#zTeamRows').addEventListener('input', e => { if (e.target.dataset.k === 'name') { zTeam[e.target.dataset.i].name = e.target.value; zTeamDirty = true; } });
$('#zTeamRows').addEventListener('click', e => {
  const b = e.target.closest('button[data-rm]'); if (!b) return;
  zTeam.splice(Number(b.dataset.rm), 1); zTeamDirty = true; renderZTeam();
});
$('#zTeamAdd').onclick = () => { zTeam.push({ id: '', shift: '12-20' }); zTeamDirty = true; renderZTeam(); };
$('#zTeamSave').onclick = async () => {
  if (zTeam.some(t => !t.id)) return toast('Choisis la personne sur chaque ligne');
  if (zTeam.some(t => t.id.startsWith('x-') && !(t.name || '').trim())) return toast('Indique le nom de chaque renfort');
  const team = zTeam.map(t => t.id.startsWith('x-') ? { id: t.id === 'x-' ? '' : t.id, name: t.name.trim(), shift: t.shift } : { id: t.id, shift: t.shift });
  const j = await api('/api/zones/team', { date: zDate, team });
  zTeamDirty = false; zData = j.zones; syncZTeam(); renderZones(); toast('Équipe du jour enregistrée');
};
$('#zTeamUse').onclick = async () => {
  if (!await uiOk("Effacer l'équipe enregistrée et reprendre l'horaire du jour de l'outil ?")) return;
  const j = await api('/api/zones/team', { date: zDate, team: null });
  zTeamDirty = false; zData = j.zones; syncZTeam(); renderZones(); toast("Horaire du jour repris");
};
// Reprend les personnes et les horaires de la veille (à enregistrer ensuite, après d'éventuels changements).
$('#zTeamCopy').onclick = async () => {
  const prev = addDay(zDate, -1);
  const j = await call('/api/zones', null, { month: prev.slice(0, 7), date: prev });
  if (j.error) return toast(j.error);
  if (!j.zones.people.length) return toast("Personne au travail la veille");
  if (zTeam.length && !await uiOk("Remplacer l'équipe actuelle par celle de la veille ?")) return;
  zTeam = j.zones.people.map(p => ({ id: p.id, name: p.name, shift: p.raw }));
  zTeamDirty = true; renderZTeam(); toast("Équipe de la veille copiée : vérifie puis enregistre");
};

async function zonesCell(body) {
  const j = await api('/api/zones/cell', { date: zDate, ...body });
  zData = j.zones; renderZones();
}
async function zGo(date) {
  if (!date) return;
  if (zTeamDirty && !await uiOk("L'équipe du jour n'est pas enregistrée. Changer de jour quand même ?")) return renderZones();
  zTeamDirty = false; zTeam = []; zDate = date; zData = null; renderZones(); loadZones();
}
$('#zonesOpen').onclick = () => { go('zones'); if (zDate === localDay()) zTab = 'now'; renderZones(); loadZones(); };
$('#zPrev').onclick = () => zGo(addDay(zDate, -1));
$('#zNext').onclick = () => zGo(addDay(zDate, 1));
$('#zToday').onclick = () => { zTab = 'now'; zGo(localDay()); };
$('#zDate').onchange = e => zGo(e.target.value);
$('#zvPeople').onclick = () => { zView = 'people'; try { localStorage.setItem('zView', zView); } catch {} renderZones(); };
$('#zvZones').onclick = () => { zView = 'zones'; try { localStorage.setItem('zView', zView); } catch {} renderZones(); };
$('#zExport').onclick = () => downloadXlsx('/api/export-zones.xlsx', { month: zDate.slice(0, 7), date: zDate });
$('#zReset').onclick = async () => {
  if (!await uiOk('Enlever tous les changements faits à la main ce jour-là et tout recalculer ?')) return;
  const j = await api('/api/zones/reset', { date: zDate });
  zData = j.zones; renderZones(); toast('Zones remises en automatique');
};
// Clic sur une case : petit menu pour choisir la zone (ou revenir en automatique).
$('#zBox').addEventListener('click', e => {
  const td = e.target.closest('.zcell[data-person], .zp[data-person]');
  if (!td || document.body.classList.contains('readonly')) return;
  document.querySelector('.zmenu')?.remove();
  const m = document.createElement('div');
  m.className = 'zmenu';
  m.innerHTML = ['Z1', 'Z2', 'Z3', 'D', 'T'].map(z => `<button data-z="${z}"><i class="z-${z}"></i>${Z_LABEL[z]} <small>${Z_PLACE[z]}</small></button>`).join('')
    + '<button data-z="">↺ Automatique</button>';
  const r = td.getBoundingClientRect();
  m.style.left = Math.min(r.left + window.scrollX, window.scrollX + document.documentElement.clientWidth - 230) + 'px';
  m.style.top = (r.bottom + window.scrollY + 4) + 'px';
  document.body.appendChild(m);
  m.onclick = ev => {
    const b = ev.target.closest('button'); if (!b) return;
    m.remove();
    zonesCell({ personId: td.dataset.person, slot: Number(td.dataset.slot), code: b.dataset.z || null });
  };
  setTimeout(() => document.addEventListener('click', function off(ev) { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener('click', off); } }), 0);
});

// Glisser-déposer dans les zones (appui long), dans le même créneau :
// sur un collègue = les deux échangent leur place ; sur une zone (vue « Par zone ») = la personne y va.
longPressDrag({
  root: $('#zBox'),
  source: el => el.closest('.zcell[data-person], .zp[data-person]'),
  targets: src => [...document.querySelectorAll(`#zBox [data-person][data-slot="${src.dataset.slot}"], #zBox td.zlist[data-zone][data-slot="${src.dataset.slot}"]`)]
    .filter(x => x.dataset.person !== src.dataset.person && !(x.dataset.zone && x.contains(src))),
  drop: async (src, over) => {
    const body = { date: zDate, slot: Number(src.dataset.slot), a: src.dataset.person };
    if (over.dataset.person) body.b = over.dataset.person; else body.zone = over.dataset.zone;
    const j = await api('/api/zones/swap', body).catch(() => null);
    if (j) { zData = j.zones; renderZones(); toast(body.b ? 'Places échangées.' : 'Personne déplacée.'); }
  },
});

// ----- Zones : onglet « Maintenant » (le créneau en cours, sur le terrain) -----
// Heure du téléphone / du PC (en Belgique) : créneau en cours, rotation, pauses, zones vides.
const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const hhmm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const toMin = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const isAdmin = () => data && data.account && data.account.role === 'admin';
const canRemark = id => isAdmin() && data.config.employees.some(e => e.id === id);
function setZTab(t) {
  if (t === 'team' && document.body.classList.contains('employee')) t = 'now'; // pas d'onglet « Équipe » pour un employé
  if (t === 'fix' && isEmpView()) t = 'now'; // les feuilles de l'horaire fixe : pas pour l'employé
  if (t !== 'now') zmStop();
  zTab = t;
  for (const [k, pane] of [['now', '#zNowPane'], ['day', '#zDayPane'], ['team', '#zTeamPane'], ['me', '#zMePane'], ['fix', '#zFixPane']]) {
    $(pane).hidden = k !== t;
    document.querySelector(`.ztabs [data-ztab="${k}"]`).classList.toggle('on', k === t);
  }
}
document.querySelector('.ztabs').addEventListener('click', e => {
  const b = e.target.closest('[data-ztab]'); if (!b) return;
  setZTab(b.dataset.ztab); renderZones();
  if (zTab === 'fix') { renderFixed(); loadFixed(); }
});

// « Ma journée » : la journée d'une seule personne. Un employé ne voit que lui ; le chef choisit la personne.
let zMeWho = (() => { try { return localStorage.getItem('zMeWho') || ''; } catch { return ''; } })();
function renderMyDay() {
  const z = zData, box = $('#zMe');
  if (!z || z.date !== zDate) { box.innerHTML = '<p class="muted pad">Chargement…</p>'; return; }
  const emp = document.body.classList.contains('employee');
  const myId = emp ? data.me.id : (z.people.some(p => p.id === zMeWho) ? zMeWho : (data && data.config && data.config.chef.id));
  const p = z.people.find(x => x.id === myId);
  const pick = emp ? '' : `<div class="row zme-pick"><label>Personne <select id="zMeSel">${z.people.map(x => `<option value="${x.id}" ${x.id === myId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}${p ? '' : '<option selected>—</option>'}</select></label></div>`;
  if (z.closed) { box.innerHTML = pick + '<div class="card hrx-empty"><span>🔒</span><p>Westland fermé ce jour-là</p></div>'; return; }
  if (!p) { box.innerHTML = pick + `<div class="card hrx-empty"><span>🙂</span><p>${emp ? 'Tu ne travailles pas ce jour-là' : 'Personne choisie absente ce jour-là'}</p></div>`; return; }
  const today = zDate === localDay(), m = nowMin();
  const zc = code => code === 'D' ? 'zD' : code === 'T' ? 'zT' : 'z' + String(code).slice(1);
  const name = code => (Z_LABEL[code] || code) + (Z_PLACE[code] ? ' · ' + Z_PLACE[code] : '');
  const rows = z.slots.map((s, i) => {
    const c = p.cells[i]; if (!c || !c.code) return '';
    const cls = today && m >= s.start * 60 && m < s.end * 60 ? 'now' : today && m >= s.end * 60 ? 'past' : '';
    return `<li class="${cls}"><span class="t">${s.start}h – ${s.end}h</span><span class="zn ${zc(c.code)}">${esc(name(c.code))}</span>${p.pause && p.pause.slot === i ? `<span class="tag">☕ Pause ${esc(p.pause.start)} – ${esc(p.pause.end)}</span>` : ''}</li>`;
  }).join('');
  const count = code => p.cells.filter(c => c && c.code === code).length;
  const sum = ['Z1', 'Z2', 'Z3', 'D', 'T'].filter(k => count(k)).map(k => `<span class="zn ${zc(k)}">${Z_LABEL[k]} : ${count(k)} h</span>`).join('');
  box.innerHTML = `${pick}<div class="card zme">
      <div class="zme-head"><i class="hrx-av ${hrAv(p.id)}">${esc(initials(p.name))}</i>
        <div><h3>${esc(p.name)}</h3><p class="muted">${esc($('#zTitle').textContent)} · ${esc(p.raw || p.shift || '')}${p.arrive ? ` · arrive à ${esc(p.arrive)}` : ''}${p.pause ? ` · pause ${esc(p.pause.start)} – ${esc(p.pause.end)}` : ''}</p></div></div>
      ${sum ? `<div class="zme-sum">${sum}</div>` : ''}
      <ol class="me-path">${rows}</ol></div>`;
}
$('#zMe').addEventListener('change', e => {
  if (e.target.id !== 'zMeSel') return;
  zMeWho = e.target.value; try { localStorage.setItem('zMeWho', zMeWho); } catch {}
  renderMyDay();
});

// ----- Carte des zones (onglet Maintenant) : plan simplifié du parking, une pastille par personne qui glisse
// vers sa zone quand l'heure change (curseur des heures + ▶ lecture de la journée). Les pastilles restent dans
// la page d'un rendu à l'autre, sinon elles ne pourraient pas glisser.
// Emplacements sur le plan, en % (x, y, largeur, hauteur) : Zone 1 à gauche, Zone 2 à droite, Zone 3 en haut, bureau en bas.
const ZM_AREAS = {
  Z1: { x: 2, y: 12, w: 25, h: 74 }, Z2: { x: 73, y: 12, w: 25, h: 74 }, Z3: { x: 30, y: 2, w: 40, h: 24 },
  D: { x: 34, y: 72, w: 24, h: 25 }, P: { x: 60, y: 72, w: 11, h: 25 },
};
// Seul sur le terrain (« Toutes les zones ») : jamais dans la galerie (interdit) ; il fait la ronde sur la route
// autour de la galerie, devant la Zone 1, la Zone 3 puis la Zone 2.
const ZM_RONDE = [{ x: 29.4, y: 48 }, { x: 50, y: 29.2 }, { x: 70.6, y: 48 }];
let zmStep = 0, zmPatrol = null;
const zmRondeAt = i => { const p = ZM_RONDE[(zmStep + i) % ZM_RONDE.length]; return { x: p.x + (i % 2 ? 2.5 : 0) * (i ? 1 : 0), y: p.y + Math.floor(i / 2) * 6 }; };
const ZM_IN = { x: 13, y: 94 }; // entrée : d'où arrivent et où repartent les pastilles
const zmKey = raw => { const s = String(raw || '').replace(/\s/g, ''); return ['8-16', '10-18', '12-20', '11-19'].includes(s) ? s : /FOOT|⚽|16-00|15-23/.test(s) ? 'FOOT' : 'OTHER'; };
function zmBase(z) {
  const a = (k, cls, title, sub) => { const r = ZM_AREAS[k]; return `<div class="zm-area ${cls}" style="left:${r.x}%;top:${r.y}%;width:${r.w}%;height:${r.h}%"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div>`; };
  return `<div class="zm-plan" role="img" aria-label="Plan du parking : où est chacun à l'heure choisie">
      <div class="zm-road"></div>
      ${a('Z1', 'z-Z1', 'Zone 1', 'Total-Delhaize')}${a('Z2', 'z-Z2', 'Zone 2', 'City-Crélan')}${a('Z3', 'z-Z3', 'Zone 3', 'Toit & sous-terrain')}
      <div class="zm-mall" style="left:30%;top:30%;width:40%;height:37%"><b>Westland Shopping</b><small>galerie</small></div>
      ${a('D', 'z-D', 'Dispatch', 'Bureau')}${a('P', 'zm-pause', '☕', 'Pause')}
      <div class="zm-gate" style="left:2%;top:89%"><span>↘ Entrée / sortie</span></div>
      <div class="zm-alone" hidden><span></span></div>
      <div class="zm-dots"></div>
    </div>
    <div class="zm-time">
      <button type="button" class="icon-btn zm-play" aria-label="Lire la journée heure par heure">▶</button>
      <div class="zm-range"><input type="range" id="zmRange" min="0" max="${z.slots.length - 1}" step="1" aria-label="Heure affichée sur le plan">
        <div class="zm-ticks">${z.slots.map(s => `<span>${s.start}h</span>`).join('')}<span>${z.slots[z.slots.length - 1].end}h</span></div></div>
      <b class="zm-label"></b>
    </div>
    <p class="zm-off muted small"></p>`;
}
// Place chaque pastille : dans sa zone, en pause, ou hors du plan (pas là à cette heure).
// pausedNow(p) : en pause à cet instant (vraie demi-heure) ; pauseAt(p) : heure de sa pause dans ce créneau, affichée sous la pastille.
function zmUpdate(wrap, z, k, pausedNow, pauseAt = () => '') {
  if (wrap.dataset.date !== z.date || wrap.dataset.n !== String(z.slots.length)) {
    wrap.innerHTML = zmBase(z); wrap.dataset.date = z.date; wrap.dataset.n = String(z.slots.length);
  }
  const dots = wrap.querySelector('.zm-dots'), me = document.body.classList.contains('employee') && data.me ? data.me.id : null;
  const groups = { Z1: [], Z2: [], Z3: [], D: [], P: [], T: [] }, off = [];
  for (const p of z.people) {
    const c = p.cells[k];
    if (!c || !c.code) { off.push(p); continue; }
    (pausedNow(p) ? groups.P : groups[c.code] || groups.T).push(p);
  }
  const pos = new Map();
  for (const [g, list] of Object.entries(groups)) {
    if (g === 'T') { list.forEach((p, i) => pos.set(p.id, zmRondeAt(i))); continue; }
    const r = ZM_AREAS[g], cols = g === 'P' ? 1 : r.w >= 30 ? 4 : 2, rows = Math.max(1, Math.ceil(list.length / cols));
    // Sous le titre de la zone : les petites zones (toit, bureau, pause) gardent leurs pastilles dans le bas.
    const small = r.h <= 30, top = g === 'P' ? r.y + 9 : small ? r.y + r.h * .42 : r.y + Math.min(11, r.h * .3), usable = r.y + r.h - top;
    list.forEach((p, i) => {
      const cl = i % cols, rw = Math.floor(i / cols), n = Math.min(cols, list.length - rw * cols);
      pos.set(p.id, { x: r.x + r.w * ((cl + .5 + (cols - n) / 2) / cols), y: top + usable * ((rw + .5) / (small ? rows : Math.max(rows, 2))) });
    });
  }
  for (const p of z.people) {
    let el = dots.querySelector(`[data-person="${CSS.escape(p.id)}"]`);
    if (!el) {
      el = document.createElement('button'); el.type = 'button'; el.className = 'zm-dot'; el.dataset.person = p.id;
      el.style.left = ZM_IN.x + '%'; el.style.top = ZM_IN.y + '%'; dots.appendChild(el);
    }
    const at = pos.get(p.id), c = p.cells[k];
    const ri = groups.T.indexOf(p);
    el.className = `zm-dot${p.id === me ? ' me' : ''}${at ? '' : ' gone'}${groups.P.includes(p) ? ' paused' : ''}${ri >= 0 ? ' ronde' : ''}`;
    if (ri >= 0) el.dataset.ri = ri; else delete el.dataset.ri;
    const pt = groups.P.includes(p) ? '' : pauseAt(p);
    el.innerHTML = `<i class="c-${zmKey(p.raw || p.shift)}">${esc(initials(p.name))}</i><span>${p.id === me ? 'Toi' : esc(String(p.name).split(' ')[0])}</span>${pt ? `<em class="zm-pt">☕ ${esc(pt)}</em>` : ''}`;
    el.title = `${p.name} · ${p.raw || p.shift || ''}${c && c.code ? ' · ' + zoneName(c.code, z) : ''}`;
    el.setAttribute('aria-label', el.title);
    el.style.left = (at ? at.x : ZM_IN.x) + '%'; el.style.top = (at ? at.y : ZM_IN.y) + '%';
  }
  dots.querySelectorAll('.zm-dot').forEach(el => { if (!z.people.some(p => p.id === el.dataset.person)) el.remove(); });
  // Zone sans personne : pas assez de monde (orange), personne alors qu'il faudrait (rouge), vide pendant une pause (rouge).
  const field = z.people.filter(p => p.cells[k] && p.cells[k].code && p.cells[k].code !== 'D').length;
  const zoneAreas = wrap.querySelectorAll('.zm-area.z-Z1, .zm-area.z-Z2, .zm-area.z-Z3, .zm-area.z-D');
  zoneAreas.forEach(el => {
    const code = ['Z1', 'Z2', 'Z3', 'D'].find(c => el.classList.contains('z-' + c));
    const all = z.people.filter(p => p.cells[k] && p.cells[k].code === code), here = groups[code];
    const st = groups.T.length && code !== 'D' ? '' : !all.length ? (code !== 'D' && field < 3 ? 'short' : 'empty') : !here.length ? 'pauseonly' : '';
    el.classList.remove('short', 'empty', 'pauseonly'); if (st) el.classList.add(st);
    let w = el.querySelector('.zm-warn'); if (!w) { w = document.createElement('em'); w.className = 'zm-warn'; el.appendChild(w); }
    w.textContent = st === 'short' ? 'Pas assez de monde' : st === 'empty' ? 'Personne ici' : st === 'pauseonly' ? 'Vide pendant la pause' : '';
  });
  wrap.querySelector('.zm-alone').hidden = !groups.T.length;
  wrap.querySelector('.zm-alone span').textContent = groups.T.length ? `${groups.T.map(p => String(p.name).split(' ')[0]).join(' et ')} : ronde des 3 zones (personne d'autre sur le terrain)` : '';
  // La ronde avance toute seule (sauf si l'appareil demande moins d'animations).
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (groups.T.length && !calm && !zmPatrol) zmPatrol = setInterval(() => {
    const live = document.querySelectorAll('#zMapWrap:not([hidden]) .zm-dot.ronde');
    if (!live.length || document.body.dataset.page !== 'zones' || zTab !== 'now') { clearInterval(zmPatrol); zmPatrol = null; return; }
    zmStep++;
    live.forEach(el => { const at = zmRondeAt(Number(el.dataset.ri) || 0); el.style.left = at.x + '%'; el.style.top = at.y + '%'; });
  }, 2600);
  if (!groups.T.length && zmPatrol) { clearInterval(zmPatrol); zmPatrol = null; }
  wrap.classList.toggle('alone', !!groups.T.length);
  const range = wrap.querySelector('#zmRange'); if (Number(range.value) !== k) range.value = k;
  range.style.setProperty('--p', z.slots.length > 1 ? (k / (z.slots.length - 1) * 100) + '%' : '0%');
  wrap.querySelector('.zm-label').textContent = z.slots[k].label;
  wrap.querySelector('.zm-off').textContent = off.length ? `Pas là à cette heure : ${off.map(p => String(p.name).split(' ')[0]).join(', ')}` : '';
  wrap.querySelector('.zm-play').textContent = zmTimer ? '⏸' : '▶';
  wrap.querySelector('.zm-play').setAttribute('aria-label', zmTimer ? 'Arrêter la lecture' : 'Lire la journée heure par heure');
}
let zmTimer = null;
function zmStop() { clearInterval(zmTimer); zmTimer = null; const b = document.querySelector('.zm-play'); if (b) { b.textContent = '▶'; b.setAttribute('aria-label', 'Lire la journée heure par heure'); } }
function zmShow(k) { if (!zData) return; zPick = { date: zDate, k: Math.max(0, Math.min(zData.slots.length - 1, k)) }; renderNow(); }
document.addEventListener('input', e => { if (e.target.id === 'zmRange') { zmStop(); zmShow(Number(e.target.value)); } });
document.addEventListener('click', e => {
  if (!e.target.closest('.zm-play') || !zData) return;
  if (zmTimer) return zmStop();
  const last = zData.slots.length - 1, cur = zPick && zPick.date === zDate ? zPick.k : Number(($('#zmRange') || {}).value || 0);
  zmShow(cur >= last ? 0 : cur + 1);
  zmTimer = setInterval(() => {
    if (document.body.dataset.page !== 'zones' || zTab !== 'now' || !zData) return zmStop();
    const k = (zPick ? zPick.k : 0) + 1;
    if (k > zData.slots.length - 1) return zmStop();
    zmShow(k); if (k >= zData.slots.length - 1) zmStop();
  }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 1600 : 1300);
  const b = document.querySelector('.zm-play'); if (b) { b.textContent = '⏸'; b.setAttribute('aria-label', 'Arrêter la lecture'); }
});
// Les trois parties de l'onglet : le haut (heure, outils), la carte (gardée d'un rendu à l'autre), le bas (prochain créneau, pauses).
function zNowParts() {
  const box = $('#zNow');
  if (!box.querySelector(':scope > #zMapWrap')) box.innerHTML = '<div id="zNowTop"></div><div id="zMapWrap" class="zm" hidden></div><div id="zNowRest"></div>';
  return { top: $('#zNowTop'), map: $('#zMapWrap'), rest: $('#zNowRest') };
}

function renderNow() {
  const z = zData, parts = zNowParts();
  const box = { set innerHTML(h) { parts.top.innerHTML = h; parts.map.hidden = true; parts.rest.innerHTML = ''; } };
  if (!z || z.date !== zDate) { box.innerHTML = '<p class="muted pad">Chargement…</p>'; return; }
  const today = zDate === localDay();
  const absents = (z.absent || []).map(a => `<span class="znow-chip">🚫 ${esc(a.name)} absent <button class="link" data-clear="${a.id}">annuler</button></span>`);
  const lates = z.people.filter(p => p.arrive).map(p => `<span class="znow-chip">⏰ ${esc(p.name)} arrive à ${p.arrive} <button class="link" data-clear="${p.id}">annuler</button></span>`);
  const tools = `<div class="znow-tools">
      <button class="primary" id="znEvent">⚠️ Imprévu (absent, retard)</button>
      ${isAdmin() ? '<button id="znRemark">✍️ Faire une remarque</button>' : ''}
      <button id="znMsg">💬 Message du jour</button>
    </div>${absents.length || lates.length ? `<div class="znow-events">${[...absents, ...lates].join('')}</div>` : ''}`;
  if (z.closed || !z.people.length) {
    box.innerHTML = `<div class="card"><p class="muted">${z.closed ? 'Westland fermé ce jour-là.' : isEmpView() ? "Pas d'équipe prévue ce jour-là." : "Personne dans l'équipe de ce jour."}${isEmpView() ? '' : " Regarde l'onglet « Équipe » pour ajouter du monde."}</p></div>` + (z.people.length || (z.absent || []).length ? tools : '');
    return;
  }
  // Créneau affiché : celui en cours aujourd'hui ; avant l'ouverture le premier ; un autre jour, le premier aussi.
  const m = nowMin(), slots = z.slots;
  let k = today ? slots.findIndex(s => m >= s.start * 60 && m < s.end * 60) : 0;
  const before = today && m < slots[0].start * 60, after = today && m >= slots[slots.length - 1].end * 60;
  if (k < 0) k = after ? slots.length - 1 : 0;
  const picked = zPick && zPick.date === zDate && zPick.k < slots.length ? zPick.k : null;
  if (picked !== null) k = picked;
  const sl = slots[k], end = sl.end * 60;
  // Flèches pour voir les autres créneaux de la journée (aujourd'hui comme un autre jour).
  const slotNav = `<span class="zslot-nav"><button class="icon-btn" data-zk="-1" ${k ? '' : 'disabled'} aria-label="Créneau précédent">‹</button><b>${sl.label}</b><button class="icon-btn" data-zk="1" ${k < slots.length - 1 ? '' : 'disabled'} aria-label="Créneau suivant">›</button>${picked !== null && today ? '<button class="ghost" data-zk="0">Maintenant</button>' : ''}</span>`;
  let head;
  if (!today || picked !== null) head = `${today ? '' : `<b>${esc($('#zTitle').textContent)}</b> · `}Créneau ${slotNav}`;
  else if (before) head = `Pas encore commencé · premier créneau <b>${sl.label}</b> dans <b>${fmtDelay(slots[0].start * 60 - m)}</b>`;
  else if (after) head = 'Journée terminée · dernier créneau affiché.';
  else head = `Créneau <b>${sl.label}</b> · ${k < slots.length - 1 ? 'rotation' : 'fermeture'} dans <b class="${end - m <= 10 ? 'soon' : ''}">${fmtDelay(end - m)}</b>`;
  if (today && picked === null) head += ` ${slotNav.replace(`<b>${sl.label}</b>`, '')}`;

  const onPause = p => today && !before && !after && p.pause && m >= toMin(p.pause.start) && m < toMin(p.pause.end);

  // Prochain créneau : qui change de place, qui arrive, qui part.
  let next = '';
  if (k < slots.length - 1) {
    const n = k + 1, place = c => c ? (c.code === 'D' ? 'Dispatch' : c.code === 'T' ? 'Toutes zones' : Z_LABEL[c.code]) : null;
    const rows = z.people.map(p => {
      const a = place(p.cells[k]), b = place(p.cells[n]);
      if (!a && !b) return '';
      if (a && !b) return `<li><b>${esc(p.name)}</b> : termine</li>`;
      if (!a && b) return `<li><b>${esc(p.name)}</b> : arrive → <b>${b}</b></li>`;
      return a === b ? `<li class="muted">${esc(p.name)} : reste ${a}</li>` : `<li><b>${esc(p.name)}</b> : ${a} → <b>${b}</b></li>`;
    }).filter(Boolean);
    next = `<div class="card znow-next"><h3>À ${slots[n].start}h (${slots[n].label})</h3><ul>${rows.join('')}</ul></div>`;
  }
  // Pauses : en cours, puis les suivantes de la journée.
  const pauses = z.people.filter(p => p.pause).sort((a, b) => a.pause.start.localeCompare(b.pause.start));
  const pNow = pauses.filter(onPause), pNext = pauses.filter(p => !today || toMin(p.pause.start) > m);
  const pauseCard = `<div class="card znow-pauses"><h3>☕ Pauses</h3>
    ${pNow.length ? `<p><b>En pause :</b> ${pNow.map(p => `${esc(p.name)} jusqu'à ${p.pause.end}`).join(', ')}</p>` : ''}
    ${pNext.length ? `<p><b>${today ? 'Ensuite' : 'Pauses du jour'} :</b> ${pNext.map(p => `${p.pause.start} ${esc(p.name)}`).join(' · ')}</p>` : (pNow.length ? '' : '<p class="muted">Plus de pause aujourd\'hui.</p>')}
  </div>`;
  const sheetInfo = isEmpView() ? '' : z.plan ? `<p class="znow-plan">📋 Feuille <b>« ${esc(z.plan.title)} »</b> de l'horaire fixe</p>` : '<p class="znow-plan muted">Pas de feuille de l\'horaire fixe pour cette équipe : tournantes calculées pour le jour.</p>';
  // Carte : en direct, la case Pause montre qui est en pause à cette minute (vraie demi-heure). Pour une heure choisie
  // (curseur, ▶), chacun reste dans sa zone avec l'heure de sa pause sous sa pastille : deux pauses de la même heure
  // (16:00 et 16:30) ne se chevauchent pas, la zone n'est pas vide.
  const live = today && picked === null && !before && !after;
  parts.top.innerHTML = `<div class="znow-head">${head}</div>${sheetInfo}${tools}`;
  parts.map.hidden = false;
  zmUpdate(parts.map, z, k, p => live && !!onPause(p), p => p.pause && p.pause.slot === k && !(live && toMin(p.pause.end) <= m) ? p.pause.start : '');
  parts.rest.innerHTML = `<div class="znow-side">${next}${pauseCard}</div>
    ${isAdmin() ? '<p class="muted small">Touche une pastille pour faire une remarque.</p>' : ''}`;
}
const fmtDelay = n => n >= 60 ? `${Math.floor(n / 60)} h ${String(n % 60).padStart(2, '0')}` : `${n} min`;
// Mise à jour de l'heure toutes les 20 secondes quand l'onglet « Maintenant » est ouvert.
setInterval(() => { if (document.body.dataset.page === 'zones' && zTab === 'now' && zData && !$('#zSheet').open) renderNow(); }, 20000);

$('#zNow').addEventListener('click', e => {
  const zk = e.target.closest('[data-zk]');
  if (zk && zData) {
    const d = Number(zk.dataset.zk);
    if (!d) zPick = null;
    else {
      const m = nowMin(), slots = zData.slots, today = zDate === localDay();
      let k = zPick && zPick.date === zDate ? zPick.k : today ? slots.findIndex(s => m >= s.start * 60 && m < s.end * 60) : 0;
      if (k < 0) k = today && m >= slots[slots.length - 1].end * 60 ? slots.length - 1 : 0;
      zPick = { date: zDate, k: Math.max(0, Math.min(slots.length - 1, k + d)) };
    }
    return renderNow();
  }
  const c = e.target.closest('[data-clear]');
  if (c) return clearEvent(c.dataset.clear);
  if (e.target.closest('#znEvent')) return openEventSheet();
  if (e.target.closest('#znRemark')) return openRemarkSheet(null);
  if (e.target.closest('#znMsg')) return shareDayMessage();
  // Pastille de la carte : remarque (administrateurs) ; sinon rien (le nom et la zone sont dans l'info-bulle).
  const p = e.target.closest('.znow-person, .zm-dot');
  if (p && isAdmin()) openRemarkSheet(p.dataset.person);
});
async function clearEvent(id) {
  const name = (zData.absent || []).concat(zData.people).find(p => p.id === id)?.name || id;
  if (!await uiOk(`Annuler l'imprévu de ${name} ? Les créneaux pas encore passés seront recalculés.`)) return;
  const j = await api('/api/zones/event', { date: zDate, personId: id, kind: 'clear' }).catch(() => null);
  if (j) { zData = j.zones; zCounts = j.fieldCounts; renderZones(); toast('Imprévu annulé'); }
}

// ----- Message du jour : qui suit quelle ligne de la feuille (ou la journée de chacun), à envoyer au groupe -----
function dayMessage() {
  const z = zData, d = new Date(zDate + 'T12:00:00');
  const place = c => c.code === 'D' ? 'Dispatch' : c.code === 'T' ? 'Toutes zones' : Z_LABEL[c.code];
  const lines = [`📍 Zones & dispatch · ${DAY_NAMES[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()].toLowerCase()}`];
  if (z.plan) {
    lines.push(`Feuille : « ${z.plan.title} » (horaire fixe)`, '');
    const order = Object.entries(z.plan.roleOf).sort((a, b) => a[1].localeCompare(b[1], 'fr', { numeric: true }));
    for (const [id, role] of order) {
      const p = z.people.find(x => x.id === id);
      if (p) lines.push(`• ${role} : ${p.name}${p.arrive ? ` (arrive à ${p.arrive})` : ''}`);
    }
  } else {
    lines.push('');
    for (const p of z.people) {
      const route = p.cells.map((c, s) => c && c.code ? `${z.slots[s].start}h ${place(c)}` : null).filter(Boolean).join(' · ');
      if (route) lines.push(`• ${p.name} (${p.shift}) : ${route}`);
    }
  }
  const pauses = z.people.filter(p => p.pause).sort((a, b) => a.pause.start.localeCompare(b.pause.start));
  if (pauses.length) lines.push('', '☕ Pauses : ' + pauses.map(p => `${p.pause.start} ${p.name}`).join(' · '));
  if ((z.absent || []).length) lines.push('', '🚫 Absent : ' + z.absent.map(p => p.name).join(', '));
  // Changements par rapport à la feuille (cases changées à la main, retards) : à suivre en priorité.
  const changed = z.plan ? z.people.filter(p => p.cells.some(c => c && c.manual)) : [];
  if (changed.length) lines.push('', '⚠️ Changé aujourd\'hui : ' + changed.map(p => p.name + ' (' + p.cells.map((c, s) => c && c.manual ? `${z.slots[s].start}h ${place(c)}` : null).filter(Boolean).join(', ') + ')').join(' · '));
  return lines.join('\n');
}
async function shareDayMessage() {
  if (!zData || !zData.people.length) return toast("Pas d'équipe ce jour-là");
  const text = dayMessage();
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ text }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(text); toast('Message copié : colle-le dans le groupe WhatsApp'); }
  catch { await uiPrompt('Copie ce message :', text); }
}

// ----- Remarque terrain : motif en 2 touches, texte libre (ou dicté), « dit oralement », récidive -----
const sheet = $('#zSheet');
let remark = null; // { personId, motif, colleague, text, told, time, slot }
function currentSlot() {
  if (zDate !== localDay()) return null;
  const m = nowMin(), k = zData.slots.findIndex(s => m >= s.start * 60 && m < s.end * 60);
  return k < 0 ? null : k;
}
function openRemarkSheet(personId, motif = null, time = null) {
  if (!isAdmin()) return toast('Les remarques sont réservées aux administrateurs.');
  if (personId && !canRemark(personId)) return toast('Remarque possible seulement pour un employé (pas un étudiant ni un renfort).');
  remark = { personId, motif, colleague: '', text: '', told: false, time: time || hhmm(nowMin()), slot: currentSlot() };
  renderRemark(); sheet.showModal();
}
function renderRemark() {
  const r = remark, z = zData;
  const emps = z.people.filter(p => canRemark(p.id));
  const p = z.people.find(x => x.id === r.personId);
  const cnt = r.personId && zCounts ? zCounts[r.personId] : null;
  const cell = p && r.slot !== null ? p.cells[r.slot] : null;
  const motifs = [['zone', 'Pas à sa place / mauvaise zone'], ['talk', "Dans la zone d'un collègue à discuter (pas visible des clients)"], ['late', 'Retard']];
  const others = z.people.filter(x => x.id !== r.personId && (r.slot === null || x.cells[r.slot]));
  $('#zSheetBody').innerHTML = `
    <div class="dlg-head"><h3>✍️ Remarque terrain</h3><button class="ghost" data-close>✕</button></div>
    <label class="zs-field">Personne <select data-r="personId"><option value="">— Choisir —</option>${emps.map(e => `<option value="${e.id}" ${e.id === r.personId ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</select></label>
    ${p ? `<p class="muted small">${cell && cell.code ? `Prévu maintenant : <b>${cell.code === 'D' ? 'Dispatch' : Z_LABEL[cell.code]}</b> (${z.slots[r.slot].label})` : 'Pas dans un créneau en ce moment.'}</p>` : ''}
    ${cnt && (cnt.week || cnt.month) ? `<p class="zs-recid">🔁 Déjà <b>${cnt.week}</b> fois cette semaine, <b>${cnt.month}</b> fois ce mois-ci</p>` : ''}
    <div class="zs-motifs">${motifs.map(([v, l]) => `<button type="button" data-motif="${v}" class="${r.motif === v ? 'on' : ''}">${l}</button>`).join('')}</div>
    ${r.motif === 'talk' ? `<label class="zs-field">Avec qui ? <select data-r="colleague"><option value="">— Un collègue —</option>${others.map(o => `<option value="${o.id}" ${o.id === r.colleague ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select></label>
      <p class="muted small">La remarque ne concerne que la personne qui a quitté sa zone.</p>` : ''}
    ${r.motif === 'late' ? `<label class="zs-field">Arrivé à <input type="time" data-r="time" value="${r.time}"></label>` : ''}
    <label class="zs-field">Détail (facultatif) <textarea class="zs-text" data-r="text" rows="5" placeholder="Ce que tu as vu, comme ça vient…">${esc(r.text)}</textarea></label>
    <p class="zs-ai">✨ Écris comme ça vient : l'IA met ton texte au propre pour la RH et le Reporting. Ce que tu as écrit reste dans « Mon texte ».</p>
    <div class="row"><button type="button" class="mic" id="zsMic">${zDict ? '■ Arrêter' : '🎤 Dicter'}</button>
      <label class="check"><input type="checkbox" data-r="told" ${r.told ? 'checked' : ''}> Dit oralement à la personne</label></div>
    <div class="row zs-actions"><button class="primary" id="zsSave" ${r.personId && r.motif ? '' : 'disabled'}>Enregistrer la remarque</button><button class="ghost" data-close>Annuler</button></div>
    <p class="muted small">Elle va dans la RH de la personne et dans le Reporting du jour. Seuls les administrateurs la voient.</p>`;
}
// Dictée pour le détail de la remarque.
let zDict = null;
function zDictate() {
  if (zDict) { try { zDict.stop(); } catch {} return; }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return toast('Dictée pas disponible ici : utilise le micro 🎤 du clavier du téléphone.');
  const rec = new SR(); rec.lang = 'fr-BE'; rec.continuous = true; rec.interimResults = true;
  const before = remark.text.trim(); let done = '';
  rec.onresult = e2 => {
    let live = '';
    for (let i = e2.resultIndex; i < e2.results.length; i++) { if (e2.results[i].isFinal) done += e2.results[i][0].transcript + ' '; else live += e2.results[i][0].transcript; }
    remark.text = [before, (done + live).replace(/\s+/g, ' ').trim()].filter(Boolean).join(' ');
    const ta = document.querySelector('#zSheetBody textarea[data-r="text"]'); if (ta) ta.value = remark.text;
  };
  rec.onerror = e2 => { if (e2.error === 'not-allowed') toast('Autorise le micro pour dicter, ou utilise le micro 🎤 du clavier.'); };
  rec.onend = () => { zDict = null; const b = $('#zsMic'); if (b) b.textContent = '🎤 Dicter'; };
  zDict = rec;
  try { rec.start(); $('#zsMic').textContent = '■ Arrêter'; } catch { zDict = null; }
}
sheet.addEventListener('close', () => { if (zDict) try { zDict.stop(); } catch {} remark = null; zEv = null; });
$('#zSheetBody').addEventListener('input', e => {
  const k = e.target.dataset.r;
  if (remark && k === 'text') remark.text = e.target.value;
  if (zEv && e.target.dataset.e === 'time') zEv.time = e.target.value;
});
$('#zSheetBody').addEventListener('change', e => {
  const k = e.target.dataset.r;
  if (remark && k) {
    remark[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    if (k === 'personId') renderRemark();
  }
  const ke = e.target.dataset.e;
  if (zEv && ke) { zEv[ke] = e.target.value; zEv.preview = null; renderEvent(); }
});
$('#zSheetBody').addEventListener('click', async e => {
  if (e.target.closest('[data-close]')) return sheet.close();
  if (remark) {
    const mo = e.target.closest('[data-motif]');
    if (mo) { remark.motif = mo.dataset.motif; return renderRemark(); }
    if (e.target.closest('#zsMic')) return zDictate();
    if (e.target.closest('#zsSave')) {
      const r = remark;
      if (r.motif === 'talk' && !r.colleague && !await uiOk('Aucun collègue choisi. Enregistrer quand même ?')) return;
      const btn = e.target.closest('#zsSave'); btn.disabled = true; btn.textContent = String(r.text || '').trim() ? '✨ Mise au propre…' : 'Enregistrement…';
      const j = await api('/api/hr/field', { date: zDate, personId: r.personId, motif: r.motif, colleague: r.colleague, text: r.text, told: r.told, time: r.time, slot: r.slot }).catch(() => null);
      if (j) { zData = j.zones; zCounts = j.fieldCounts; sheet.close(); renderZones(); toast(j.reformError ? 'Remarque enregistrée (texte gardé tel quel : ' + j.reformError + ')' : 'Remarque enregistrée et mise au propre (RH et Reporting du jour)'); }
      else if (btn.isConnected) { btn.disabled = false; btn.textContent = 'Enregistrer la remarque'; }
    }
    return;
  }
  if (zEv) {
    const k = e.target.closest('[data-kind]');
    if (k) { zEv.kind = k.dataset.kind; zEv.preview = null; return renderEvent(); }
    if (e.target.closest('#zeSee')) return previewEvent();
    if (e.target.closest('#zeApply')) return applyEvent();
  }
});

// ----- Imprévu : absent ou arrive en retard → avant / après, puis on valide -----
let zEv = null; // { personId, kind, time, preview }
function openEventSheet() {
  zEv = { personId: '', kind: 'absent', time: hhmm(nowMin()), preview: null };
  renderEvent(); sheet.showModal();
}
function eventDiff(before, after) {
  const today = zDate === localDay(), m = nowMin(), out = [];
  const place = c => c && c.code ? (c.code === 'D' ? 'Dispatch' : c.code === 'T' ? 'Toutes zones' : Z_LABEL[c.code]) : '—';
  before.slots.forEach((s, k) => {
    if (today && s.end * 60 <= m) return; // créneau déjà passé : il ne bouge pas
    const lines = [];
    for (const p of before.people) {
      const q = after.people.find(x => x.id === p.id);
      const a = place(p.cells[k]), b = place(q ? q.cells[k] : null);
      if (a !== b) lines.push(`${esc(p.name)} : ${a} → <b>${b}</b>`);
    }
    for (const q of after.people) if (!before.people.some(p => p.id === q.id) && q.cells[k]) lines.push(`${esc(q.name)} : — → <b>${place(q.cells[k])}</b>`);
    const empty = ['Z1', 'Z2', 'Z3'].filter(c => !after.people.some(q => q.cells[k] && (q.cells[k].code === c || q.cells[k].code === 'T')));
    if (lines.length || empty.length) out.push(`<li><b>${s.label}</b>${lines.length ? ' · ' + lines.join(' · ') : ''}${empty.length ? ` <span class="znow-warn-inline">⚠️ ${empty.map(c => Z_LABEL[c]).join(', ')} sans personne</span>` : ''}</li>`);
  });
  return out.length ? `<ul class="ze-diff">${out.join('')}</ul>` : '<p class="muted">Aucun changement dans les créneaux à venir.</p>';
}
function renderEvent() {
  const z = zData, e = zEv;
  const team = z.people.filter(p => !p.arrive);
  $('#zSheetBody').innerHTML = `
    <div class="dlg-head"><h3>⚠️ Imprévu</h3><button class="ghost" data-close>✕</button></div>
    <label class="zs-field">Qui ? <select data-e="personId"><option value="">— Choisir —</option>${team.map(p => `<option value="${p.id}" ${p.id === e.personId ? 'selected' : ''}>${esc(p.name)} (${esc(p.shift)})</option>`).join('')}</select></label>
    <div class="zs-motifs two"><button type="button" data-kind="absent" class="${e.kind === 'absent' ? 'on' : ''}">🚫 Absent / pas venu</button><button type="button" data-kind="late" class="${e.kind === 'late' ? 'on' : ''}">⏰ Arrive en retard</button></div>
    ${e.kind === 'late' ? `<label class="zs-field">Arrive (ou est arrivé) à <input type="time" data-e="time" value="${e.time}"></label>` : ''}
    ${e.preview ? `<h4>Ce qui change</h4>${e.preview}<p class="muted small">Les créneaux déjà passés ne bougent pas.</p>` : ''}
    <div class="row zs-actions">${e.preview
      ? '<button class="primary" id="zeApply">Valider le changement</button>'
      : `<button class="primary" id="zeSee" ${e.personId ? '' : 'disabled'}>Voir ce qui change</button>`}<button class="ghost" data-close>Annuler</button></div>`;
}
async function previewEvent() {
  const j = await call('/api/zones/event/preview', { month: zDate.slice(0, 7), date: zDate, personId: zEv.personId, kind: zEv.kind, time: zEv.time });
  if (j.error) return toast(j.error);
  zEv.preview = eventDiff(j.before, j.after); renderEvent();
}
async function applyEvent() {
  const e = zEv;
  const j = await api('/api/zones/event', { date: zDate, personId: e.personId, kind: e.kind, time: e.time }).catch(() => null);
  if (!j) return;
  zData = j.zones; zCounts = j.fieldCounts; sheet.close(); renderZones();
  toast(e.kind === 'absent' ? 'Absent enregistré : tournantes mises à jour' : 'Retard enregistré : tournantes mises à jour');
  // Retard d'un employé : proposer la remarque « Retard » (avec l'heure d'arrivée).
  if (e.kind === 'late' && canRemark(e.personId) && await uiOk('Faire aussi une remarque « Retard » (RH et Reporting) ?')) openRemarkSheet(e.personId, 'late', e.time);
}

// ----- Horaire fixe : un tableau par type de journée, par horaire (8-16, 10-18, 12-20 A…), à imprimer -----
let fxType = 'jour4', fxData = null;
try { fxType = localStorage.getItem('fxType') || fxType; } catch {}
async function loadFixed() {
  const j = await call('/api/fixed', null, { month });
  if (j.error) return toast(j.error);
  fxData = j.fixed; renderFixed();
}
function renderFixed() {
  if (!fxData) { $('#fxBox').innerHTML = '<p class="muted pad">Chargement…</p>'; return; }
  const z = fxData.find(p => p.id === fxType) || fxData[0];
  fxType = z.id;
  $('#fxTypes').innerHTML = fxData.map(p => `<button role="tab" data-fx="${p.id}" class="${p.id === z.id ? 'on' : ''}">${p.custom ? '✏️ ' : ''}${esc(p.title.split(' (')[0])}</button>`).join('');
  $('#fxCustomBar').hidden = !z.custom || !!fxForm;
  renderFxForm();
  $('#fxLegend').innerHTML = ['Z1', 'Z2', 'Z3', 'D', 'T'].map(c => `<span><i class="z-${c}"></i>${Z_LABEL[c]} · ${Z_PLACE[c]}</span>`).join('') + '<span>☕ Pause 30 min</span><span>🔒 Changé à la main</span>';
  $('#fxNote').textContent = z.roles.some(r => / [A-C]$/.test(r)) ? "Même horaire à plusieurs (A, B, C) : ils se mettent d'accord en arrivant sur qui prend quelle ligne." : '';
  let h = `<h3 class="fx-title">${esc(z.title)}</h3><table class="ztable"><tr><th class="name">Horaire</th>${z.slots.map(s => `<th>${s.label}</th>`).join('')}<th>Pause</th></tr>`;
  z.people.forEach((p, k) => {
    h += `<tr><td class="name"><b>${esc(p.name)}</b></td>`;
    p.cells.forEach((c, s) => {
      const pause = p.pause && p.pause.slot === s ? `<small class="z-pause">☕ ${p.pause.start}</small>` : '';
      if (!c) { h += `<td class="zcell off">${pause}</td>`; return; }
      h += `<td class="zcell ${c.manual ? 'lock' : ''}" data-role="${k}" data-slot="${s}">`
        + (c.code ? `<span class="z-${c.code}"><b>${c.code === 'D' ? 'Dispatch' : c.code === 'T' ? 'Toutes zones' : c.code}</b><small>${Z_PLACE[c.code]}</small></span>` : '') + pause + '</td>';
    });
    h += `<td>${p.pause ? `${p.pause.start}-${p.pause.end}` : '<span class="muted">—</span>'}</td></tr>`;
  });
  $('#fxBox').innerHTML = h + '</table>';
}
async function fixedCell(body) {
  const j = await api('/api/fixed/cell', { plan: fxType, ...body });
  fxData = j.fixed; renderFixed();
}
// Horaire fixe : fusionné dans Zones (onglet « Feuilles à imprimer »).
$('#fixedOpen').onclick = () => { go('zones'); setZTab('fix'); renderZones(); renderFixed(); loadFixed(); loadZones(); };
$('#fxTypes').addEventListener('click', e => {
  const b = e.target.closest('[data-fx]'); if (!b) return;
  fxType = b.dataset.fx; try { localStorage.setItem('fxType', fxType); } catch {}
  renderFixed();
});
$('#fxReset').onclick = async () => {
  if (!await uiOk('Enlever les changements faits à la main sur ce tableau et tout recalculer ?')) return;
  const j = await api('/api/fixed/reset', { plan: fxType });
  fxData = j.fixed; renderFixed(); toast('Tableau remis en automatique');
};
$('#fxExport').onclick = () => downloadXlsx('/api/export-fixed.xlsx', {});

// Jour créé à la main : nom, nombre de personnes par horaire (horaires connus, ou écrits à la main comme 9-17),
// dimanche d'ouverture, ligne du chef terrain.
const FX_SHIFTS = [['8-16', '8-16'], ['10-18', '10-18'], ['12-20', '12-20'], ['11-19', '11-19'], ['FOOT', 'Horaire foot (16h-fermeture)']];
let fxForm = null; // { id, title, counts: {…}, extra: [{ shift, n }], sunday, chef }
function openFxForm(plan) {
  const counts = { ...((plan && plan.counts) || {}) };
  const known = FX_SHIFTS.map(s => s[0]);
  fxForm = {
    id: plan ? plan.id : null, title: plan ? plan.title : '', sunday: plan ? plan.sunday : false, chef: plan ? plan.chef : true,
    counts: Object.fromEntries(known.map(s => [s, counts[s] || 0])),
    extra: Object.keys(counts).filter(s => !known.includes(s)).map(s => ({ shift: s, n: counts[s] })),
  };
  renderFixed();
  $('#fxForm').scrollIntoView({ block: 'start', behavior: 'smooth' });
}
function renderFxForm() {
  const f = fxForm, box = $('#fxForm');
  box.hidden = !f;
  if (!f) return;
  const num = (k, v, i) => `<input type="number" min="0" max="8" value="${v}" data-fx-n="${k}" ${i !== undefined ? `data-i="${i}"` : ''}>`;
  const total = Object.values(f.counts).reduce((a, x) => a + Number(x || 0), 0) + f.extra.reduce((a, x) => a + Number(x.n || 0), 0);
  box.innerHTML = `<div class="card-head"><h3>${f.id ? 'Modifier le jour' : 'Créer un jour'}</h3><span class="chip">${total} personne${total > 1 ? 's' : ''}</span></div>
    <label class="zs-field">Nom du jour <input data-fx-k="title" value="${esc(f.title)}" placeholder="ex. Samedi chargé" maxlength="50"></label>
    <div class="fx-counts">${FX_SHIFTS.map(([s, l]) => `<label><span>${l}</span>${num(s, f.counts[s])}</label>`).join('')}
      ${f.extra.map((x, i) => `<label class="fx-extra"><input data-fx-x="${i}" value="${esc(x.shift)}" placeholder="ex. 9-17" maxlength="5">${num('x', x.n, i)}<button class="ghost" data-fx-rm="${i}" title="Retirer">✕</button></label>`).join('')}
    </div>
    <button class="ghost" id="fxAddShift">+ Autre horaire (écrit à la main)</button>
    <div class="row">
      <label class="check"><input type="checkbox" data-fx-k="sunday" ${f.sunday ? 'checked' : ''}> Dimanche d'ouverture (11h-19h)</label>
      <label class="check"><input type="checkbox" data-fx-k="chef" ${f.chef && !f.sunday ? 'checked' : ''} ${f.sunday ? 'disabled' : ''}> Ligne chef terrain (un bloc de dispatch)</label>
    </div>
    ${f.id ? '<p class="muted small">Si tu changes les horaires, les cases changées à la main sur ce tableau repartent en automatique.</p>' : ''}
    <div class="row"><button class="primary" id="fxSave">Enregistrer</button><button class="ghost" id="fxCancel">Annuler</button></div>
    <p class="muted small">Un vrai jour qui a exactement cette équipe suivra ce tableau dans « Zones & dispatch ».</p>`;
}
$('#fxNew').onclick = () => openFxForm(null);
$('#fxEdit').onclick = () => openFxForm(fxData.find(p => p.id === fxType));
$('#fxDelete').onclick = async () => {
  const p = fxData.find(x => x.id === fxType);
  if (!p || !await uiOk(`Supprimer le jour « ${p.title} » ? (« Annuler » en haut permet de revenir en arrière)`)) return;
  const j = await api('/api/fixed/custom/delete', { id: p.id });
  fxData = j.fixed; fxType = 'jour4'; renderFixed(); toast('Jour supprimé');
};
$('#fxForm').addEventListener('input', e => {
  const f = fxForm; if (!f) return;
  const t = e.target;
  if (t.dataset.fxK === 'title') f.title = t.value;
  if (t.dataset.fxN) { const v = Math.max(0, Math.min(8, Number(t.value) || 0)); if (t.dataset.fxN === 'x') f.extra[t.dataset.i].n = v; else f.counts[t.dataset.fxN] = v; }
  if (t.dataset.fxX !== undefined) f.extra[t.dataset.fxX].shift = t.value.trim();
});
$('#fxForm').addEventListener('change', e => {
  const f = fxForm; if (!f) return;
  const k = e.target.dataset.fxK;
  if (k === 'sunday' || k === 'chef') { f[k] = e.target.checked; renderFxForm(); }
  if (e.target.dataset.fxN) renderFxForm();
});
$('#fxForm').addEventListener('click', async e => {
  const f = fxForm; if (!f) return;
  if (e.target.closest('#fxAddShift')) { f.extra.push({ shift: '', n: 1 }); renderFxForm(); return document.querySelector(`#fxForm [data-fx-x="${f.extra.length - 1}"]`)?.focus(); }
  const rm = e.target.closest('[data-fx-rm]');
  if (rm) { f.extra.splice(Number(rm.dataset.fxRm), 1); return renderFxForm(); }
  if (e.target.closest('#fxCancel')) { fxForm = null; return renderFixed(); }
  if (e.target.closest('#fxSave')) {
    const counts = { ...f.counts };
    for (const x of f.extra) if (x.shift && x.n) counts[x.shift] = (counts[x.shift] || 0) + Number(x.n);
    const j = await api('/api/fixed/custom', { id: f.id, title: f.title, counts, sunday: f.sunday, chef: f.chef && !f.sunday }).catch(() => null);
    if (!j) return;
    fxForm = null; fxData = j.fixed; fxType = j.planId; try { localStorage.setItem('fxType', fxType); } catch {}
    renderFixed(); toast(f.id ? 'Jour modifié' : 'Jour créé');
  }
});
// Clic sur une case : choisir la zone (ou revenir en automatique).
$('#fxBox').addEventListener('click', e => {
  const td = e.target.closest('.zcell[data-role]');
  if (!td || document.body.classList.contains('readonly')) return;
  document.querySelector('.zmenu')?.remove();
  const m = document.createElement('div');
  m.className = 'zmenu';
  m.innerHTML = ['Z1', 'Z2', 'Z3', 'D', 'T'].map(c => `<button data-z="${c}"><i class="z-${c}"></i>${Z_LABEL[c]} <small>${Z_PLACE[c]}</small></button>`).join('')
    + '<button data-z="">↺ Automatique</button>';
  const r = td.getBoundingClientRect();
  m.style.left = Math.min(r.left + window.scrollX, window.scrollX + document.documentElement.clientWidth - 230) + 'px';
  m.style.top = (r.bottom + window.scrollY + 4) + 'px';
  document.body.appendChild(m);
  m.onclick = ev => {
    const b = ev.target.closest('button'); if (!b) return;
    m.remove();
    fixedCell({ role: Number(td.dataset.role), slot: Number(td.dataset.slot), code: b.dataset.z || null });
  };
  setTimeout(() => document.addEventListener('click', function off(ev) { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener('click', off); } }), 0);
});
// Appui long puis lâcher sur un autre horaire du même créneau : les deux échangent leur place.
longPressDrag({
  root: $('#fxBox'),
  source: el => el.closest('.zcell[data-role]'),
  targets: src => [...document.querySelectorAll(`#fxBox .zcell[data-role][data-slot="${src.dataset.slot}"]`)].filter(x => x !== src),
  drop: (src, over) => fixedCell({ role: Number(src.dataset.role), slot: Number(src.dataset.slot), swap: Number(over.dataset.role) })
    .then(() => toast('Places échangées.')).catch(() => {}),
});

// ----- Reporting : événements du jour et rapport PDF de fin de journée -----
const LOG_ICONS = { accident: '🚗', client: '🗣️', panne: '🔧', objet: '🔑', securite: '🚓', proprete: '🧹', autre: '📝' };
let logDate = localDay(), logData = null, logForm = null; // logForm : événement en cours d'écriture (id = null si nouveau)
const nowHM = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const lbl = (list, id) => (list.find(x => x.id === id) || {}).label || id;

async function loadLog() {
  const j = await call('/api/log', null, { month: logDate.slice(0, 7), date: logDate });
  if (j.error) return toast(j.error);
  logData = j.log; renderLog();
}
async function logCall(path, body) {
  const j = await call(path, { month: logDate.slice(0, 7), date: logDate, ...body });
  if (j.error) { toast(j.error); throw new Error(j.error); }
  logData = j.log; renderLog(); return j;
}
function renderLog() {
  const d = new Date(logDate + 'T12:00:00');
  $('#lTitle').textContent = `${DAY_NAMES[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  try { if (!$('#logChief').value) $('#logChief').value = localStorage.getItem('logChief') || (data && data.config.chef.name) || ''; } catch {}
  const L = logData;
  if (!L || L.date !== logDate) { $('#logList').innerHTML = '<p class="muted">Chargement…</p>'; return; }
  const ro = document.body.classList.contains('readonly');
  const edit = L.editable && !ro;
  $('#lState').textContent = !L.editable ? 'Journée figée' : L.date === L.today ? "Aujourd'hui · modifiable" : 'Jour passé · modifiable (administrateur)';
  $('#lState').className = 'chip ' + (L.editable ? 'z-Z2' : 'empty');
  $('#logNew').hidden = !edit;
  $('#logTypes').innerHTML = L.types.map(t => `<button data-type="${t.id}" class="${logForm && logForm.type === t.id ? 'on' : ''}"><span>${LOG_ICONS[t.id] || '📝'}</span>${esc(t.label)}</button>`).join('');
  renderLogForm();
  $('#logReformRow').hidden = document.body.classList.contains('readonly') || !L.entries.some(e => !e.textPro);
  $('#logCount').textContent = L.entries.length ? `${L.entries.length} événement${L.entries.length > 1 ? 's' : ''}` : '';
  $('#logList').innerHTML = L.entries.length ? L.entries.map(e => {
    const sev = L.severities.find(s => s.id === e.severity) || {};
    return `<div class="log-item sev-${e.severity}" data-id="${e.id}">
      <div class="log-head"><b class="log-time">${esc(e.time)}</b><b>${LOG_ICONS[e.type] || ''} ${esc(lbl(L.types, e.type))}</b>
        <span class="log-sev" style="background:#${sev.fill};color:#${sev.ink}">${esc(sev.label || '')}</span></div>
      <div class="muted small">${esc(lbl(L.places, e.place))}${e.plate ? ' · Plaque ' + esc(e.plate) : ''}</div>
      ${(() => {
        // Version reformulée (celle du rapport) ; « Mon texte » montre ce qui a été écrit ou dicté.
        const br = s => esc(s).replace(/\n/g, '<br>');
        const block = (t, a) => `<p>${br(t)}</p>${a ? `<p class="log-action"><b>Action prise :</b> ${br(a)}</p>` : ''}`;
        if (!e.textPro) return block(e.text, e.action);
        return `<div class="log-pro">${block(e.textPro, e.actionPro || e.action)}</div>
          <details class="log-orig"><summary>✨ Reformulé pour le rapport · voir mon texte</summary>${block(e.text, e.action)}</details>`;
      })()}
      ${e.followUp ? '<p class="log-follow">► Suivi nécessaire</p>' : ''}
      ${e.author || e.updatedBy ? `<p class="muted small log-by">${e.author ? 'Noté par ' + esc(personLabel(e.author)) : ''}${e.updatedBy && e.updatedBy !== e.author ? (e.author ? ' · ' : '') + 'modifié par ' + esc(personLabel(e.updatedBy)) + (e.updatedAt ? ' à ' + new Date(e.updatedAt).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' }) : '') : ''}</p>` : ''}
      ${edit ? `<div class="row"><button class="log-edit">Modifier</button> <button class="ghost danger log-del">Supprimer</button></div>` : ''}
    </div>`;
  }).join('') : `<p class="muted">${L.editable ? 'Aucun événement pour le moment. Choisis un type ci-dessus pour en noter un.' : 'Aucun événement ce jour-là.'}</p>`;
}
// Dictée : on parle, le texte s'écrit dans le champ (reconnaissance vocale du navigateur, en français).
let dict = null, dictK = null;
const micButton = k => `<button type="button" class="mic ${dictK === k ? 'on' : ''}" data-mic="${k}">${dictK === k ? '■ Arrêter' : '🎤 Dicter'}</button>`;
const refreshMics = () => document.querySelectorAll('#logForm .mic').forEach(b => { b.outerHTML = micButton(b.dataset.mic); });
function stopDictation() { if (dict) try { dict.stop(); } catch {} }
function startDictation(k) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return toast("Dictée pas disponible ici : utilise le micro 🎤 du clavier du téléphone.");
  stopDictation();
  const rec = new SR();
  rec.lang = 'fr-BE'; rec.continuous = true; rec.interimResults = true;
  const before = (logForm[k] || '').trim();
  let done = '';
  rec.onresult = ev => {
    let live = '';
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      if (ev.results[i].isFinal) done += ev.results[i][0].transcript + ' '; else live += ev.results[i][0].transcript;
    }
    let said = (done + live).replace(/\s+/g, ' ').trim();
    if (said && !before) said = said[0].toUpperCase() + said.slice(1);
    const value = [before, said].filter(Boolean).join(' ');
    if (!logForm) return;
    logForm[k] = value;
    const ta = document.querySelector(`#logForm textarea[data-k="${k}"]`);
    if (ta) { ta.value = value; ta.scrollTop = ta.scrollHeight; }
  };
  rec.onerror = ev => {
    if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') toast('Autorise le micro pour dicter (Réglages › Safari › Microphone), ou utilise le micro 🎤 du clavier.');
    else if (ev.error !== 'aborted' && ev.error !== 'no-speech') toast('Dictée interrompue (' + ev.error + ')');
  };
  rec.onend = () => { if (dict === rec) { dict = null; dictK = null; refreshMics(); } };
  dict = rec; dictK = k;
  try { rec.start(); } catch { dict = null; dictK = null; toast('Impossible de lancer la dictée'); }
  refreshMics();
}
function renderLogForm() {
  const L = logData, f = logForm;
  $('#logForm').hidden = !f;
  if (!f) { $('#logForm').innerHTML = ''; return; }
  const chips = (k, list, styled) => `<div class="log-chips">${list.map(x => `<button data-k="${k}" data-v="${x.id}" class="${f[k] === x.id ? 'on' : ''}"${styled && f[k] === x.id ? ` style="background:#${x.fill};color:#${x.ink};border-color:#${x.ink}"` : ''}>${esc(x.label)}</button>`).join('')}</div>`;
  $('#logForm').innerHTML = `
    <h4>${f.id ? 'Modifier' : 'Nouveau'} : ${LOG_ICONS[f.type] || ''} ${esc(lbl(L.types, f.type))}</h4>
    <div class="row"><label>Heure <input type="time" data-k="time" value="${esc(f.time)}"></label>
      <label>Plaque <input data-k="plate" value="${esc(f.plate)}" placeholder="1-ABC-234" maxlength="20" autocapitalize="characters"></label></div>
    <label class="block">Lieu</label>${chips('place', L.places)}
    <label class="block">Gravité</label>${chips('severity', L.severities, true)}
    <div class="log-field"><div class="log-field-head"><span>Ce qui s'est passé</span>${micButton('text')}</div>
      <textarea data-k="text" rows="3" maxlength="3000" placeholder="Écris ou touche « Dicter » et parle. Ex. accrochage entre deux voitures près de l'ascenseur, pas de blessé">${esc(f.text)}</textarea></div>
    <div class="log-field"><div class="log-field-head"><span>Action prise</span>${micButton('action')}</div>
      <textarea data-k="action" rows="2" maxlength="2000" placeholder="Ex. constat amiable, zone balisée, technicien appelé">${esc(f.action)}</textarea></div>
    <label class="check"><input type="checkbox" data-k="followUp" ${f.followUp ? 'checked' : ''}> Suivi nécessaire (à régler plus tard)</label>
    <div class="row"><button id="logSave" class="primary">Enregistrer</button> <button id="logCancel" class="ghost">Annuler</button></div>`;
}
$('#logTypes').addEventListener('click', e => {
  const b = e.target.closest('button[data-type]'); if (!b) return;
  if (logForm && !logForm.id) logForm.type = b.dataset.type;
  else logForm = { id: null, type: b.dataset.type, time: nowHM(), place: '', severity: 'faible', plate: '', text: '', action: '', followUp: false };
  renderLog();
  $('#logForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
});
$('#logForm').addEventListener('input', e => {
  const k = e.target.dataset.k; if (!k || !logForm) return;
  logForm[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
});
$('#logForm').addEventListener('click', async e => {
  const mic = e.target.closest('button[data-mic]');
  if (mic) { if (dictK === mic.dataset.mic) stopDictation(); else startDictation(mic.dataset.mic); return; }
  const chip = e.target.closest('button[data-k]');
  if (chip) { logForm[chip.dataset.k] = chip.dataset.v; renderLogForm(); return; }
  if (e.target.id === 'logCancel') { stopDictation(); logForm = null; renderLog(); return; }
  if (e.target.id !== 'logSave') return;
  stopDictation();
  const f = logForm;
  if (!f.place) return toast('Choisis le lieu');
  if (!f.text.trim()) return toast("Décris ce qui s'est passé");
  e.target.disabled = true;
  try {
    e.target.textContent = 'Enregistrement…';
    const j = await logCall('/api/log/save', { id: f.id, entry: f });
    logForm = null; renderLog();
    toast(j.reformError ? `Événement enregistré (texte gardé tel quel : ${j.reformError})` : 'Événement enregistré');
  } catch { e.target.disabled = false; e.target.textContent = 'Enregistrer'; }
});
$('#logList').addEventListener('click', async e => {
  const item = e.target.closest('.log-item'); if (!item) return;
  const entry = logData.entries.find(x => x.id === item.dataset.id); if (!entry) return;
  if (e.target.closest('.log-edit')) {
    logForm = { ...entry };
    renderLog(); $('#logForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else if (e.target.closest('.log-del') && await uiOk(`Supprimer l'événement de ${entry.time} (${lbl(logData.types, entry.type)}) ?`)) {
    await logCall('/api/log/delete', { id: entry.id }); toast('Événement supprimé');
  }
});
async function logGo(date) {
  if (!date) return;
  if (logForm && !await uiOk("L'événement en cours n'est pas enregistré. Changer de jour quand même ?")) return;
  logForm = null; logDate = date; logData = null; renderLog(); loadLog();
}
$('#logOpen').onclick = () => { go('log'); renderLog(); loadLog(); };
$('#lPrev').onclick = () => logGo(addDay(logDate, -1));
$('#lNext').onclick = () => logGo(addDay(logDate, 1));
$('#lToday').onclick = () => logGo(localDay());
$('#logChief').onchange = e => { try { localStorage.setItem('logChief', e.target.value.trim()); } catch {} };
// Rapport PDF : fabriqué dans la page (en ligne) ou par le serveur local.
async function logPdf() {
  const q = { month: logDate.slice(0, 7), date: logDate, chief: $('#logChief').value.trim() };
  if (backend) {
    const out = await backend.handle('GET', '/api/log-report.pdf', q, {});
    if (!out.pdf) throw new Error((out.json && out.json.error) || 'Rapport impossible');
    return new File([out.pdf], out.filename, { type: 'application/pdf' });
  }
  const r = await fetch('/api/log-report.pdf?' + new URLSearchParams(q));
  if (!r.ok) throw new Error('Rapport impossible');
  return new File([await r.arrayBuffer()], `reporting-${logDate}.pdf`, { type: 'application/pdf' });
}
function saveFile(file) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$('#logReform').onclick = async e => {
  const b = e.target; b.disabled = true; b.textContent = 'Reformulation en cours…';
  try {
    const j = await logCall('/api/log/reformulate', {});
    toast(j.reformError ? 'Reformulation impossible : ' + j.reformError : 'Événements reformulés');
  } catch {} finally { b.disabled = false; b.textContent = '✨ Reformuler les événements pas encore reformulés'; }
};
$('#logDownload').onclick = async () => { try { saveFile(await logPdf()); } catch (e) { toast(e.message); } };
$('#logShare').onclick = async () => {
  try {
    const file = await logPdf();
    const d = new Date(logDate + 'T12:00:00');
    const title = `Reporting du ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
    // Menu « Partager » du téléphone (mail, WhatsApp, Teams…) ; sinon le PDF est téléchargé.
    if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title, text: `${title} — Interparking Westland` });
    else { saveFile(file); toast('Partage non disponible ici : le PDF est téléchargé.'); }
  } catch (e) { if (e.name !== 'AbortError') toast(e.message); }
};

// ----- Chef terrain : nom, horaire, jours -----
const DOW_SHORT = ['', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
function openChef() {
  const ch = data.config.chef;
  const days = ch.days || [2, 3, 4, 5, 6];
  $('#chefNameIn').value = ch.name;
  $('#chefNoteIn').value = ch.note || '';
  $('#chefShiftIn').value = ch.shift;
  $('#chefDaysIn').innerHTML = [1, 2, 3, 4, 5, 6].map(d => `<label class="check"><input type="checkbox" value="${d}" ${days.includes(d) ? 'checked' : ''}> ${DOW_SHORT[d]}</label>`).join('');
  $('#chefMonthlyIn').checked = ch.monthlyWeek !== false;
  $('#parkChiefIn').value = (data.config.parkChief && data.config.parkChief.name) || '';
  $('#chefDlg').showModal();
}
$('#chefSave').onclick = async () => {
  const days = [...document.querySelectorAll('#chefDaysIn input:checked')].map(i => Number(i.value));
  await api('/api/chef', { name: $('#chefNameIn').value, note: $('#chefNoteIn').value, shift: $('#chefShiftIn').value, days, monthlyWeek: $('#chefMonthlyIn').checked, parkChief: $('#parkChiefIn').value });
  $('#chefDlg').close(); toast('Chef terrain enregistré');
};

// ----- Une personne : ajouter / modifier / départ / supprimer -----
let empId = null;
function openEmp(id) {
  const c = data.config;
  const e = id && c.employees.find(x => x.id === id);
  empId = id;
  const label = g => c.rotation.groups[g].map(x => (c.employees.find(y => y.id === x) || {}).name).filter(Boolean).join(', ');
  $('#empGroup').innerHTML = c.rotation.groups.map((_, g) => `<option value="${g}">Groupe ${g + 1}${label(g) ? ' (' + esc(label(g)) + ')' : ''}</option>`).join('') + `<option value="${c.rotation.groups.length}">+ Nouveau groupe</option>`;
  $('#empGroup').value = e ? Math.max(0, c.rotation.groups.findIndex(g => g.includes(id))) : 0;
  $('#empTitle').textContent = e ? `Modifier ${e.name}` : 'Ajouter un employé';
  $('#empName').value = e ? e.name : '';
  $('#empNote').value = e ? (e.note || '') : '';
  $('#empStartRow').hidden = !!e;
  $('#empStart').value = today();
  $('#empLeaveBox').hidden = !e;
  $('#empEnd').value = e && e.end ? e.end : today();
  $('#empRejoin').hidden = !(e && e.end);
  $('#empDlg').showModal();
  $('#empName').focus();
}
async function empAction(body, msg) {
  await api('/api/employee', { ...body, id: empId, regenerate: $('#empRegen').checked });
  $('#empDlg').close(); toast(msg);
}
$('#empSave').onclick = () => {
  const name = $('#empName').value.trim();
  if (!name) return toast('Indique un nom');
  const body = { name, note: $('#empNote').value, group: $('#empGroup').value };
  if (empId) empAction({ action: 'update', ...body }, 'Modifications enregistrées');
  else empAction({ action: 'add', start: $('#empStart').value, ...body }, `${name} ajouté à l'équipe`);
};
$('#empLeave').onclick = async () => {
  const end = $('#empEnd').value;
  if (!end) return toast('Indique le dernier jour de travail');
  if (await uiOk(`${$('#empName').value} ne sera plus dans le planning après le ${fmtDate(end)}. Continuer ?`))
    empAction({ action: 'leave', end }, 'Départ enregistré');
};
$('#empRejoin').onclick = () => empAction({ action: 'rejoin' }, 'Départ annulé');
$('#empDelete').onclick = async () => {
  if (await uiOk(`Supprimer définitivement ${$('#empName').value} et tout son historique ? Cette action est irréversible.`))
    empAction({ action: 'delete' }, 'Employé supprimé');
};

// ----- Agenda : éléments pour l'agenda partagé Outlook (titre composé automatiquement, bouton « Ajouter à Outlook ») -----
let agMonth = localDay().slice(0, 7), agData = null, agForm = null; // agForm : élément en cours (id = null si nouveau)
async function loadAgenda() {
  const j = await call('/api/agenda', null, { month: agMonth });
  if (j.error) { $('#agBox').innerHTML = `<p class="muted pad">${esc(j.error)}</p>`; return; }
  agData = j.agenda; renderAgenda();
}
async function agApi(path, body) {
  const j = await call(path, { month: agMonth, ...body });
  if (j.needLogin) { showLogin(); throw new Error(j.error); }
  if (j.error) { toast(j.error); throw new Error(j.error); }
  agData = j.agenda; return j;
}
const agTitle = (type, fields) => {
  const T = { planon: f => ['PLANON ' + (f.numero || ''), f.equipement, '2411 ' + agData.place], materiel: f => ['MATERIEL', 'FOURNISSEUR', '2411', f.detail],
    livraison: f => ['LIVRAISON', '2411', f.detail], evenement: f => ['EVENEMENT', '2411', f.detail], foot: f => ['FOOT', 'RSCA', f.detail], dagomzet: f => ['DAGOMZET', '2411', f.detail], tache: f => [f.detail] }[type];
  return T ? T(fields || {}).map(x => String(x || '').trim()).filter(Boolean).join(' - ').toUpperCase() : '';
};
const agWhen = it => it.allDay ? 'Toute la journée' : `${it.start} – ${it.end}`;
// Lien Outlook (web) qui ouvre un nouveau rendez-vous déjà rempli ; il reste à choisir l'agenda EXPLOITATION et enregistrer.
// Outlook sur le web est à l'adresse outlook.cloud.microsoft (celle du compte Interparking) ; outlook.office365.com
// reste en lien de secours.
function outlookLink(it, host = 'outlook.cloud.microsoft') {
  const p = new URLSearchParams({ subject: it.title, location: it.location || '', body: it.notes || '' });
  if (it.allDay) { p.set('startdt', it.date); p.set('enddt', addDay(it.date, 1)); p.set('allday', 'true'); }
  else { p.set('startdt', new Date(`${it.date}T${it.start}:00`).toISOString()); p.set('enddt', new Date(`${it.date}T${it.end}:00`).toISOString()); p.set('allday', 'false'); }
  return `https://${host}/calendar/deeplink/compose?` + p.toString();
}
// Fichier .ics (Outlook sur PC, iPhone…) : même rendez-vous, à ouvrir puis enregistrer dans l'agenda partagé.
function icsFile(it) {
  const z = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const txt = s => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, m => '\\' + m);
  const when = it.allDay ? [`DTSTART;VALUE=DATE:${it.date.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${addDay(it.date, 1).replace(/-/g, '')}`]
    : [`DTSTART:${z(new Date(`${it.date}T${it.start}:00`))}`, `DTEND:${z(new Date(`${it.date}T${it.end}:00`))}`];
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Planning Interparking//FR', 'BEGIN:VEVENT', `UID:${it.id}@planning-interparking`,
    `DTSTAMP:${z(new Date())}`, ...when, `SUMMARY:${txt(it.title)}`, `LOCATION:${txt(it.location)}`, `DESCRIPTION:${txt(it.notes)}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  return new File([ics], `${it.title.slice(0, 40).replace(/[^\w-]+/g, '_')}.ics`, { type: 'text/calendar' });
}
function renderAgenda() {
  const [y, m] = agMonth.split('-').map(Number);
  $('#agTitle').textContent = `${MONTHS[m - 1]} ${y}`;
  const d = agData;
  if (!d || d.month !== agMonth) { $('#agBox').innerHTML = '<p class="muted pad">Chargement…</p>'; return; }
  const ro = document.body.classList.contains('readonly');
  const typeOf = id => d.types.find(t => t.id === id) || { icon: '•', label: id };
  // Une ligne : type, titre, quand, statut, bouton Outlook ; le reste dans le menu « ⋯ ».
  const row = it => `<li class="ag-item ${it.sentAt ? 'sent' : ''}">
      <span class="ag-ico t-${it.type}" title="${esc(typeOf(it.type).label)}">${typeOf(it.type).icon}</span>
      <div class="ag-main">
        <b>${esc(it.title)}</b>
        <span class="ag-meta"><span>${agWhen(it)}</span>${it.location ? `<span>${esc(it.location)}</span>` : ''}${it.notes ? `<span>${esc(it.notes.split('\n')[0]).slice(0, 70)}</span>` : ''}</span>
        ${it.by || it.updatedBy ? `<small class="ag-by">${it.by ? 'Ajouté par ' + esc(personLabel(it.by)) : ''}${it.updatedBy && it.updatedBy !== it.by ? (it.by ? ' · ' : '') + 'modifié par ' + esc(personLabel(it.updatedBy)) + (it.updatedAt ? ' le ' + hrWhen(it.updatedAt) : '') : ''}</small>` : ''}
      </div>
      <span class="ag-status ${it.sentAt ? 'ok' : ''}">${it.sentAt ? '✓ Dans Outlook' : 'À ajouter'}</span>
      <button class="${it.sentAt ? 'ghost' : 'primary'} ag-out" data-ag-out="${it.id}">📅 ${it.sentAt ? 'Rouvrir' : 'Ajouter à Outlook'}</button>
      <details class="ag-more"><summary title="Plus d'actions">⋯</summary><div class="ag-menu">
        <button data-ag-ics="${it.id}">⬇️ Fichier .ics</button>
        <button data-ag-out2="${it.id}">🔗 Autre lien Outlook</button>
        ${ro ? '' : `<button data-ag-edit="${it.id}">✏️ Modifier</button>`}
        ${it.sentAt && !ro ? `<button data-ag-unsent="${it.id}">↩️ Remettre « À ajouter »</button>` : ''}
        ${ro ? '' : `<button class="danger" data-ag-del="${it.id}">🗑️ Supprimer</button>`}
      </div></details></li>`;
  const todo = d.upcoming.filter(it => !it.sentAt);
  const dayHead = date => { const dd = new Date(date + 'T12:00:00'); return `${date === d.today ? "Aujourd'hui · " : ''}${DAY_NAMES[dd.getDay()]} ${dd.getDate()} ${MONTHS[dd.getMonth()].toLowerCase()}`; };
  let h = agForm ? agFormHtml() : '';
  if (todo.length) h += `<div class="card ag-todo"><div class="card-head"><h3>À mettre dans Outlook</h3><span class="chip empty">${todo.length} en attente</span></div>
    <ul class="ag-list">${todo.map(it => row(it).replace('<div class="ag-main">', `<div class="ag-main"><small class="ag-date">${dayHead(it.date)}</small>`)).join('')}</ul></div>`;
  const byDay = {};
  for (const it of d.items) (byDay[it.date] = byDay[it.date] || []).push(it);
  h += `<div class="card"><div class="card-head"><h3>${esc($('#agTitle').textContent)}</h3><span class="chip">${d.items.length} élément${d.items.length > 1 ? 's' : ''}</span></div>
    ${d.items.length ? Object.entries(byDay).map(([date, its]) => `<div class="ag-day ${date === d.today ? 'today' : ''}">${dayHead(date)}</div><ul class="ag-list">${its.map(row).join('')}</ul>`).join('')
      : `<div class="ag-empty"><span>📅</span><p>Rien dans l'agenda ce mois-ci.</p>${ro ? '' : '<button class="primary" data-ag-new="1">+ Nouvel élément</button>'}</div>`}</div>`;
  $('#agBox').innerHTML = h;
}
function agFormHtml() {
  const f = agForm, d = agData, t = d.types.find(x => x.id === f.type);
  const field = (label, input, cls = '') => `<label class="ag-f ${cls}"><span>${label}</span>${input}</label>`;
  return `<div class="card ag-form">
    <div class="card-head"><h3>${f.id ? "Modifier l'élément" : 'Nouvel élément'}</h3><button class="ghost ag-x" id="agCancel" title="Fermer">✕</button></div>
    <div class="log-types ag-types">${d.types.map(x => `<button type="button" data-ag-type="${x.id}" class="${x.id === f.type ? 'on' : ''}"><span>${x.icon}</span>${x.label}</button>`).join('')}</div>
    <div class="ag-fields">
      ${field('Date', `<input type="date" data-ag="date" value="${f.date}">`)}
      <div class="ag-f"><span>Horaire</span><div class="viewswitch ag-when">
        <button type="button" data-ag-allday="1" class="${f.allDay ? 'on' : ''}">Toute la journée</button>
        <button type="button" data-ag-allday="0" class="${f.allDay ? '' : 'on'}">Avec heures</button></div></div>
      ${f.allDay ? '' : field('De', `<input type="time" data-ag="start" value="${f.start}">`) + field('À', `<input type="time" data-ag="end" value="${f.end}">`)}
      ${t.fields.map(([k, l, ph]) => field(esc(l), `<input data-ag-f="${k}" value="${esc(f.fields[k] || '')}" placeholder="${esc(ph)}" maxlength="120">`, t.fields.length === 1 ? 'ag-wide' : '')).join('')}
      ${field('Lieu', `<input data-ag="location" value="${esc(f.location)}" maxlength="120">`, 'ag-wide')}
      ${field('Commentaire <i>(facultatif)</i>', `<textarea data-ag="notes" rows="3" placeholder="Commentaire">${esc(f.notes)}</textarea>`, 'ag-full')}
    </div>
    <div class="ag-foot">
      <div class="ag-preview"><span>Titre dans Outlook</span><b id="agPreview">${esc(agTitle(f.type, f.fields)) || '—'}</b></div>
      <div class="ag-btns"><button class="ghost" id="agCancel2">Annuler</button><button class="primary" id="agSave">${f.id ? 'Enregistrer' : 'Ajouter'}</button></div>
    </div></div>`;
}
function openAgForm(it) {
  const type = it ? it.type : 'planon';
  agForm = it ? { id: it.id, type, date: it.date, allDay: it.allDay, start: it.start || '09:00', end: it.end || '10:00', fields: { ...it.fields }, location: it.location || '', notes: it.notes || '' }
    : { id: null, type, date: agMonth === localDay().slice(0, 7) ? localDay() : agMonth + '-01', allDay: true, start: '09:00', end: '10:00', fields: {}, location: agData.place, notes: '' };
  renderAgenda(); $('#agBox').scrollIntoView({ block: 'start', behavior: 'smooth' });
}
$('#agBox').addEventListener('input', e => {
  const f = agForm; if (!f) return;
  const k = e.target.dataset.ag, kf = e.target.dataset.agF;
  if (kf) f.fields[kf] = e.target.value;
  else if (k && k !== 'allDay') f[k] = e.target.value;
  const p = $('#agPreview'); if (p) p.textContent = agTitle(f.type, f.fields) || '—';
});
$('#agBox').addEventListener('change', e => { if (agForm && e.target.dataset.ag === 'allDay') { agForm.allDay = e.target.checked; renderAgenda(); } });
$('#agBox').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  const find = id => [...agData.items, ...agData.upcoming].find(x => x.id === id);
  b.closest('details.ag-more')?.removeAttribute('open');
  if (b.dataset.agType) {
    const was = agForm.type; agForm.type = b.dataset.agType;
    // DAGOMZET : toujours de 07:30 à 08:00 (nouvel élément) ; en quittant DAGOMZET, on revient à « Toute la journée ».
    if (!agForm.id && agForm.type === 'dagomzet') Object.assign(agForm, { allDay: false, start: '07:30', end: '08:00' });
    else if (!agForm.id && was === 'dagomzet' && agForm.start === '07:30' && agForm.end === '08:00') Object.assign(agForm, { allDay: true, start: '09:00', end: '10:00' });
    return renderAgenda();
  }
  if (b.dataset.agAllday) { agForm.allDay = b.dataset.agAllday === '1'; return renderAgenda(); }
  if (b.dataset.agNew) return openAgForm(null);
  if (b.id === 'agCancel' || b.id === 'agCancel2') { agForm = null; return renderAgenda(); }
  if (b.id === 'agSave') {
    const { id, type, date, allDay, start, end, fields, location, notes } = agForm;
    const j = await agApi('/api/agenda/save', { item: { id, type, date, allDay, start, end, fields, location, notes } }).catch(() => null);
    if (j) { agForm = null; renderAgenda(); toast(id ? 'Modifié' : 'Ajouté : clique sur « Ajouter à Outlook »'); }
    return;
  }
  if (b.dataset.agEdit) return openAgForm(find(b.dataset.agEdit));
  if (b.dataset.agDel) {
    const it = find(b.dataset.agDel);
    if (!await uiOk(`Supprimer « ${it.title} » de l'outil ?${it.sentAt ? " (Il reste dans l'agenda Outlook : supprime-le aussi là-bas.)" : ''}`)) return;
    await agApi('/api/agenda/delete', { id: it.id }).catch(() => null); return renderAgenda();
  }
  if (b.dataset.agOut) {
    const it = find(b.dataset.agOut);
    window.open(outlookLink(it), '_blank');
    if (!it.sentAt && !document.body.classList.contains('readonly')) { await agApi('/api/agenda/sent', { id: it.id }).catch(() => null); renderAgenda(); }
    toast("Outlook s'ouvre : choisis l'agenda EXPLOITATION puis « Enregistrer »");
    return;
  }
  if (b.dataset.agIcs) { saveFile(icsFile(find(b.dataset.agIcs))); return; }
  if (b.dataset.agOut2) { window.open(outlookLink(find(b.dataset.agOut2), 'outlook.office365.com'), '_blank'); return; }
  if (b.dataset.agUnsent) { await agApi('/api/agenda/sent', { id: b.dataset.agUnsent, undo: true }).catch(() => null); return renderAgenda(); }
});
function agGo(m) { agMonth = m; agData = null; agForm = null; renderAgenda(); loadAgenda(); }
$('#agOpen').onclick = () => { go('agenda'); renderAgenda(); loadAgenda(); };
$('#agPrev').onclick = () => agGo(addMonth(agMonth, -1));
$('#agNext').onclick = () => agGo(addMonth(agMonth, 1));
$('#agNew').onclick = () => { if (agData) openAgForm(null); };

// ----- Factures (administrateurs) : stockage des factures envoyées chaque mois, par site et par magasin -----
let invMonth = addMonth(localDay().slice(0, 7), -1), invData = null, invMemoOpen = null;
async function loadInvoices() {
  const j = await call('/api/invoices', null, { month: invMonth });
  if (j.error) { $('#invBox').innerHTML = `<p class="muted pad">${esc(j.error)}</p>`; return; }
  invData = j.invoices; renderInvoices();
}
const invIcon = f => f.type === 'application/pdf' ? '📄' : /spreadsheet/.test(f.type || '') ? '🧾' : '🖼️';
const eurc = n => Number(n || 0).toLocaleString('fr-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
const kb = n => n >= 1048576 ? `${(n / 1048576).toFixed(1)} Mo` : `${Math.max(1, Math.round(n / 1024))} Ko`;
// Pfizer : le récapitulatif du dernier rapport transformé (jours comptés, TVAC, TVA, HTVA), sans ouvrir Excel.
function pfizerRecap(files) {
  const f = [...files].reverse().find(x => x.pfizer); if (!f) return '<p class="muted small pf-hint">Mets ici le fichier Excel « Validation » reçu : il est transformé tout seul (jours comptés, montant journalier à 6 € par jour et récapitulatif).</p>';
  const s = f.pfizer, d = x => x ? x.split('-').reverse().join('/') : '';
  return `<div class="pf-recap"><p class="pf-title">Récapitulatif${s.from ? ` du ${d(s.from)} au ${d(s.to)}` : ''}</p>
    <dl><div><dt>Tickets</dt><dd>${s.tickets}</dd></div><div><dt>Jours comptés</dt><dd>${s.jours}</dd></div><div><dt>Total d'origine</dt><dd>${eurc(s.totalOrigine)}</dd></div>
    <div class="pf-main"><dt>Total journalier TVAC</dt><dd>${eurc(s.totalTVAC)}</dd></div><div><dt>TVA ${Math.round(s.vat * 100)} %</dt><dd>${eurc(s.tva)}</dd></div><div class="pf-main"><dt>Total HTVA</dt><dd>${eurc(s.htva)}</dd></div></dl>
    <button class="primary" data-open="pfizer|${f.id}">Télécharger le fichier transformé</button></div>`;
}
// Westland › Valideurs SHOPIMMO : l'Excel « TOTAL RAPPORT VALIDEUR » (mis une fois) + le scan du mois lu par l'IA → colonne du mois remplie.
let shopReading = false;
const nfr = (n, dec = 0) => Number(n).toLocaleString('fr-BE', { minimumFractionDigits: dec, maximumFractionDigits: dec });
function shopBlock(sh) {
  sh = sh || {};
  const ex = sh.excel, run = sh.run, mname = $('#invTitle').textContent;
  const day = iso => new Date(iso).toLocaleDateString('fr-BE');
  const excelRow = ex
    ? `<div class="shop-file"><span>🧾 <b>${esc(ex.name)}</b><span class="muted small"> · à jour le ${day(ex.at)}${ex.filled.length ? ' · ' + ex.filled.length + ' mois rempli' + (ex.filled.length > 1 ? 's' : '') + ' par l\'outil' : ''}</span></span>
        <span class="inv-actions"><button class="ghost" data-shop-dl="excel">Télécharger</button>
        <label class="btn ghost">Remplacer<input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" data-shop-up="excel" hidden></label></span></div>`
    : `<div class="shop-file empty"><span class="muted">Mets ici ton Excel « TOTAL RAPPORT VALIDEUR POUR SHOPIMMO » : une seule fois, l'outil le garde ensuite à jour.</span>
        <label class="btn primary">Choisir l'Excel<input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" data-shop-up="excel" hidden></label></div>`;
  if (!ex) return `<div class="inv-store shop">${shopHead(null)}${excelRow}</div>`;
  const scanBtn = `<label class="btn ${run ? 'ghost' : 'primary'}">${run ? 'Remettre un scan' : 'Mettre le scan (PDF)'}<input type="file" accept="application/pdf,.pdf" data-shop-up="pdf" hidden></label>`;
  let body;
  if (shopReading) body = '<p class="shop-reading">Lecture du scan par l\'IA… (jusqu\'à une minute)</p>';
  else if (!run) body = `<div class="shop-file empty"><span class="muted">Mets le scan de ${esc(mname)} : les dernières pages des rapports « Turnover Reduction by Validation » (G04, G06, G08…).</span>${scanBtn}</div>`;
  else {
    const wrongMonth = run.month && run.month !== invMonth;
    const st = { ok: ['✓', 'ok'], warn: ['À vérifier', 'warn'], bad: ['À corriger', 'bad'], skip: ['Ignoré', 'skip'] };
    const cell = (k, r, key, dec) => `<td><input type="number" step="${dec ? '0.01' : '1'}" inputmode="decimal" data-shop-i="${k}" data-k="${key}" value="${r[key] === -1 || !isFinite(r[key]) ? '' : r[key]}"></td>`;
    body = `<div class="shop-file"><span>📄 <button class="link" data-shop-dl="pdf">${esc(run.pdf.name)}</button><span class="muted small"> · lu le ${day(run.at)}</span></span>${scanBtn}</div>
      ${wrongMonth ? `<p class="shop-alert">Le scan semble être celui de ${esc(MONTHS[+run.month.slice(5) - 1] + ' ' + run.month.slice(0, 4))}, pas de ${esc(mname)}. Vérifie le mois en haut de la page.</p>` : ''}
      ${run.noYear ? `<p class="shop-alert">Pas d'onglet « ${run.noYear} » dans l'Excel : ajoute-le (copie de l'année d'avant), puis remplace l'Excel ici.</p>` : ''}
      <p class="muted small">Chiffres lus par l'IA : compare-les avec le papier et corrige une case si besoin. Montant validé = le « Amount » avec le signe −.</p>
      <div class="shop-scroll"><table class="list shop-table"><thead><tr><th>GAT</th><th>Nombre</th><th>Montant</th><th>Montant validé (−)</th><th>Payé</th><th></th></tr></thead><tbody>
      ${run.rows.map((r, k) => `<tr class="shop-${st[r.status][1]}"><td><b>${esc(r.gat)}</b>${r.label && r.label !== r.gat ? `<div class="muted small">${esc(r.label)}</div>` : ''}</td>
        ${cell(k, r, 'anzahl')}${cell(k, r, 'amountBrut', 1)}${cell(k, r, 'reduction', 1)}${cell(k, r, 'payed', 1)}
        <td><span class="shop-st ${st[r.status][1]}">${st[r.status][0]}</span>${r.why ? `<div class="muted small">${esc(r.why)}</div>` : ''}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="shop-bill" id="shopBill">${shopBillHtml(run, run.rows)}</div>
      ${run.missing.length ? `<p class="shop-alert">Pas trouvé dans le scan : ${run.missing.map(x => esc(x.name) + ' (' + x.gats.join(', ') + ')').join(' · ')}. Ces cases ne seront pas remplies.</p>` : ''}
      <div class="row shop-go"><button class="primary" data-shop-fill ${run.rows.some(r => r.status === 'bad' && !/double/.test(r.why)) || run.noYear ? 'disabled' : ''}>${run.filled ? 'Remplir à nouveau' : 'Remplir l\'Excel'} pour ${esc(mname)}</button></div>
      ${run.filled ? `<div class="shop-done"><p><b>✓ Excel rempli le ${day(run.filled.at)}</b> (colonne ${esc(run.filled.column)})</p>
        <ul>${run.filled.lines.map(l => `<li><b>${esc(l.name)}</b> : ${nfr(l.count)} validations${l.amount != null ? ' · ' + eurc(l.amount) : ''}${l.derived.map(x => ` · <span class="muted">${esc(String(x.label).split(/ max /i)[0])} : ${eurc(x.v)}</span>`).join('')}</li>`).join('')}</ul>
        <button class="primary" data-shop-dl="excel">Télécharger l'Excel à jour</button></div>` : ''}`;
  }
  return `<div class="inv-store shop ${run && run.filled ? 'done' : ''}">${shopHead(run)}${excelRow}${body}</div>`;
}
// Montants à facturer (lignes « Facturation » de l'Excel) : TVAC et HTVA (TVA 21 %), recalculés à chaque chiffre corrigé.
function shopBillHtml(run, pages) {
  const r2 = n => Math.round(n * 100) / 100, lines = [];
  for (const b of run.blocks || []) {
    if (!b.bill) continue;
    let count = 0, amount = 0, found = false;
    for (const g of b.gats) {
      const p = pages.find(x => parseInt(String(x.gat).replace(/\D/g, ''), 10) === g);
      if (!p || !(p.anzahl >= 0)) continue;
      found = true; count += Number(p.anzahl) || 0; amount += Math.abs(Number(p.reduction) || 0);
    }
    if (!found) continue;
    const tvac = r2(b.bill.kind === 'x2' ? count * 2 : b.bill.kind === 'div5' ? amount / 5 : amount / 2);
    lines.push(`<tr><td><b>${esc(b.name)}</b><div class="muted small">${esc(b.bill.label.split(/ max /i)[0])}</div></td><td>${eurc(tvac)}</td><td class="shop-htva">${eurc(r2(tvac / 1.21))}</td></tr>`);
  }
  return lines.length ? `<p class="pf-title">À facturer</p><table class="list shop-bill-t"><thead><tr><th></th><th>TVAC</th><th>HTVA (TVA 21 %)</th></tr></thead><tbody>${lines.join('')}</tbody></table>` : '';
}
function shopHead(run) {
  return `<div class="inv-head"><b>Valideurs SHOPIMMO</b><span class="chip ${run && run.filled ? 'z-D' : 'empty'}">${run && run.filled ? '✓ Excel rempli' : 'À faire'}</span></div>`;
}
// Les chiffres du tableau (avec les corrections à la main).
function shopPages() {
  const run = invData.shop.run;
  return run.rows.map((r, k) => {
    const p = { gat: r.gat, label: r.label };
    for (const key of ['anzahl', 'amountBrut', 'reduction', 'payed']) {
      const v = document.querySelector(`[data-shop-i="${k}"][data-k="${key}"]`).value.trim().replace(',', '.');
      p[key] = v === '' ? -1 : Number(v);
    }
    return p;
  });
}
async function shopDownload(kind) {
  const q = { month: invMonth, kind };
  if (!backend) { window.open('/api/invoices/shop/file?' + new URLSearchParams(q), '_blank'); return; }
  const out = await backend.handle('GET', '/api/invoices/shop/file', q, {});
  if (!out.file) return toast((out.json && out.json.error) || 'Ouverture impossible');
  if (kind === 'pdf') {
    const url = URL.createObjectURL(new Blob([out.file], { type: out.type }));
    window.open(url, '_blank') || saveFile(new File([out.file], out.filename, { type: out.type }));
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } else saveFile(new File([out.file], out.filename, { type: out.type }));
}
function renderInvoices() {
  const [y, m] = invMonth.split('-').map(Number);
  $('#invTitle').textContent = `${MONTHS[m - 1]} ${y}`;
  const d = invData;
  if (!d || d.month !== invMonth) { $('#invBox').innerHTML = '<p class="muted pad">Chargement…</p>'; return; }
  $('#invBox').innerHTML = d.sites.map(site => {
    const done = site.stores.filter(st => (d.files[st.id] || []).length).length;
    return `<div class="card inv-site"><div class="card-head"><h3>${esc(site.name)}</h3><span class="chip">${done} / ${site.stores.length} magasins</span></div>
      ${site.stores.map(st => {
        const files = d.files[st.id] || [];
        // Modèle du magasin (numéros SAP, règles…) et fiche du mois, pré-remplie avec le modèle : on complète les chiffres.
        const memo = d.memos[st.id] || '', note = (d.notes || {})[st.id] || '';
        const open = invMemoOpen && invMemoOpen.split('|')[0] === st.id ? invMemoOpen.split('|')[1] : null;
        const lines = s => s.split('\n').filter(x => x.trim());
        return `<div class="inv-store ${files.length ? 'done' : ''}">
          <div class="inv-head">
            <b>${esc(st.name)}</b>
            <span class="chip ${files.length ? 'z-D' : 'empty'}">${files.length ? `✓ ${files.length} fichier${files.length > 1 ? 's' : ''}` : 'À faire'}</span>
            ${note ? '<span class="chip z-Z2">📝 fiche remplie</span>' : ''}
            <span class="inv-actions">
              <button class="ghost" data-memo="${st.id}|note">${open === 'note' ? 'Fermer' : note ? '📝 Fiche du mois' : '📝 Remplir la fiche'}</button>
              <button class="ghost" data-memo="${st.id}|tpl" title="Le modèle repris chaque mois">${open === 'tpl' ? 'Fermer' : memo ? '⚙️ Modèle' : '⚙️ Créer le modèle'}</button>
              <label class="btn primary inv-add">+ Ajouter<input type="file" accept="image/*,application/pdf${st.id === 'pfizer' ? ',.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : ''}" multiple data-up="${st.id}" ${st.other ? 'data-other="1"' : ''} hidden></label>
            </span>
          </div>
          ${open === 'note' ? `<div class="inv-memo"><p class="muted small">Fiche de ${esc(st.name)} pour ${esc($('#invTitle').textContent)}${note ? '' : memo ? ' : pré-remplie avec le modèle, complète les chiffres' : ''}.</p>
              <textarea data-memo-text="${st.id}" rows="12" placeholder="Validations, réductions, montant à facturer…">${esc(note || memo)}</textarea>
              <div class="row"><button class="primary" data-note-save="${st.id}">Enregistrer la fiche du mois</button></div></div>`
            : open === 'tpl' ? `<div class="inv-memo"><p class="muted small">Modèle de ${esc(st.name)} : repris automatiquement dans la fiche de chaque mois.</p>
              <textarea data-memo-text="${st.id}" rows="12" placeholder="Numéros SAP, règles de facturation, à qui envoyer…">${esc(memo)}</textarea>
              <div class="row"><button class="primary" data-memo-save="${st.id}">Enregistrer le modèle</button></div></div>`
            : note ? `<p class="inv-memo-preview muted small">📝 ${esc(lines(note).slice(0, 2).join(' · '))}${lines(note).length > 2 ? '…' : ''}</p>` : ''}
          ${st.id === 'pfizer' ? pfizerRecap(files) : ''}
          ${files.length ? `<ul class="inv-files">${files.map(f => `<li class="${f.phase ? 'pf-' + f.phase : ''}">
              <button class="link" data-open="${st.id}|${f.id}">${invIcon(f)} ${esc(f.label ? f.label + ' · ' : '')}${esc(f.name)}</button>${f.phase === 'finale' ? '<span class="pf-tag">Transformé</span>' : f.phase === 'origine' ? '<span class="pf-tag muted">Reçu</span>' : ''}
              <span class="muted small">${kb(f.size)} · ${new Date(f.at).toLocaleDateString('fr-BE')}${f.by ? ' · ' + esc(f.by) : ''}</span>
              <button class="ghost danger" data-del="${st.id}|${f.id}" title="Supprimer ce fichier">✕</button></li>`).join('')}</ul>` : ''}
        </div>`;
      }).join('')}${site.id === 'westland' ? shopBlock(d.shop) : ''}</div>`;
  }).join('');
}
// Appels des factures : ne redessinent pas le planning (réponse = les factures du mois seulement).
async function invApi(path, body) {
  const j = await call(path, body);
  if (j.needLogin) { showLogin(); throw new Error(j.error); }
  if (j.error) { toast(j.error); throw new Error(j.error); }
  return j;
}
// Lecture d'un fichier choisi : en base64 pour l'envoyer.
const readB64 = file => new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => ko(new Error('Lecture du fichier impossible')); r.readAsDataURL(file); });
$('#invBox').addEventListener('input', e => {
  if (!e.target.closest('[data-shop-i]') || !invData || !invData.shop || !invData.shop.run) return;
  const box = $('#shopBill'); if (box) box.innerHTML = shopBillHtml(invData.shop.run, shopPages());
});
$('#invBox').addEventListener('change', async e => {
  const shopIn = e.target.closest('input[data-shop-up]');
  if (shopIn && shopIn.files.length) {
    const f = shopIn.files[0], kind = shopIn.dataset.shopUp; shopIn.value = '';
    if (f.size > 10 * 1024 * 1024) return toast(`${f.name} : trop lourd (10 Mo maximum)`);
    if (kind === 'excel') {
      toast('Envoi de l\'Excel…');
      const j = await invApi('/api/invoices/shop/excel', { month: invMonth, name: f.name, data: await readB64(f) }).catch(() => null);
      if (j) { invData = j.invoices; renderInvoices(); toast('Excel enregistré'); }
    } else {
      shopReading = true; renderInvoices();
      const j = await invApi('/api/invoices/shop/read', { month: invMonth, name: f.name, data: await readB64(f) }).catch(() => null);
      shopReading = false;
      if (j) invData = j.invoices;
      renderInvoices();
      if (j) { const r = j.invoices.shop.run; toast(r && r.rows.length ? `${r.rows.length} page${r.rows.length > 1 ? 's' : ''} lue${r.rows.length > 1 ? 's' : ''} : vérifie les chiffres` : 'Aucun total trouvé dans le scan'); }
    }
    return;
  }
  const input = e.target.closest('input[data-up]'); if (!input || !input.files.length) return;
  const store = input.dataset.up, files = [...input.files];
  let label = '';
  if (input.dataset.other) { label = (await uiPrompt('Facture pour qui ? (ex. nom du client)') || '').trim(); if (!label) { input.value = ''; return; } }
  for (const [k, f] of files.entries()) {
    if (f.size > 10 * 1024 * 1024) { toast(`${f.name} : trop lourd (10 Mo maximum)`); continue; }
    toast(`Envoi ${files.length > 1 ? `${k + 1}/${files.length} ` : ''}: ${f.name}…`);
    try {
      const j = await invApi('/api/invoices/upload', { month: invMonth, store, name: f.name, type: f.type || (/\.pdf$/i.test(f.name) ? 'application/pdf' : ''), data: await readB64(f), label });
      invData = j.invoices; renderInvoices();
      if (j.pfizer && j.pfizer.error) toast(j.pfizer.error);
      else if (j.pfizer) toast(`Transformé : ${j.pfizer.jours} jours comptés, ${eurc(j.pfizer.totalTVAC)} TVAC`);
    } catch { input.value = ''; return; }
  }
  input.value = '';
  toast(files.length > 1 ? 'Fichiers ajoutés' : 'Fichier ajouté');
});
$('#invBox').addEventListener('click', async e => {
  const shopDl = e.target.closest('[data-shop-dl]');
  if (shopDl) return shopDownload(shopDl.dataset.shopDl);
  const shopFill = e.target.closest('[data-shop-fill]');
  if (shopFill) {
    shopFill.disabled = true;
    const run = invData.shop.run;
    if (run.filled && !await uiOk(`Remplir à nouveau ${$('#invTitle').textContent} ? Les cases de ce mois seront remplacées dans l'Excel.`)) { shopFill.disabled = false; return; }
    let j = await invApi('/api/invoices/shop/pages', { month: invMonth, pages: shopPages() }).catch(() => null);
    if (j) { invData = j.invoices; if (j.invoices.shop.run.rows.some(r => r.status === 'bad' && !/double/.test(r.why))) { renderInvoices(); return toast('Corrige d\'abord les chiffres illisibles'); } }
    if (j) j = await invApi('/api/invoices/shop/fill', { month: invMonth }).catch(() => null);
    if (j) { invData = j.invoices; toast('Excel rempli'); }
    renderInvoices();
    return;
  }
  const memo = e.target.closest('[data-memo]');
  if (memo) { invMemoOpen = invMemoOpen === memo.dataset.memo ? null : memo.dataset.memo; renderInvoices(); return; }
  const save = e.target.closest('[data-memo-save]');
  if (save) {
    const id = save.dataset.memoSave, text = document.querySelector(`[data-memo-text="${id}"]`).value;
    const j = await invApi('/api/invoices/memo', { month: invMonth, store: id, text }).catch(() => null);
    if (j) { invData = j.invoices; invMemoOpen = null; renderInvoices(); toast('Modèle enregistré'); }
    return;
  }
  const noteSave = e.target.closest('[data-note-save]');
  if (noteSave) {
    const id = noteSave.dataset.noteSave, text = document.querySelector(`[data-memo-text="${id}"]`).value;
    const j = await invApi('/api/invoices/note', { month: invMonth, store: id, text }).catch(() => null);
    if (j) { invData = j.invoices; invMemoOpen = null; renderInvoices(); toast('Fiche du mois enregistrée'); }
    return;
  }
  const del = e.target.closest('[data-del]');
  if (del) {
    const [store, id] = del.dataset.del.split('|');
    const f = (invData.files[store] || []).find(x => x.id === id);
    if (!await uiOk(`Supprimer définitivement « ${f ? f.name : 'ce fichier'} » ? Il ne pourra pas être récupéré.`)) return;
    const j = await invApi('/api/invoices/delete', { month: invMonth, store, id }).catch(() => null);
    if (j) { invData = j.invoices; renderInvoices(); toast('Fichier supprimé'); }
    return;
  }
  const open = e.target.closest('[data-open]');
  if (open) {
    const [store, id] = open.dataset.open.split('|');
    const q = { month: invMonth, store, id };
    if (!backend) { window.open('/api/invoices/file?' + new URLSearchParams(q), '_blank'); return; }
    const w = window.open('', '_blank'); // ouverte tout de suite (sinon le navigateur bloque la fenêtre)
    const out = await backend.handle('GET', '/api/invoices/file', q, {});
    if (!out.file) { if (w) w.close(); return toast((out.json && out.json.error) || 'Ouverture impossible'); }
    const url = URL.createObjectURL(new Blob([out.file], { type: out.type }));
    if (w) w.location.href = url; else saveFile(new File([out.file], out.filename, { type: out.type }));
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
});
function invGo(m) { invMonth = m; invData = null; invMemoOpen = null; renderInvoices(); loadInvoices(); }
$('#invOpen').onclick = () => { go('invoices'); renderInvoices(); loadInvoices(); };
$('#invPrev').onclick = () => invGo(addMonth(invMonth, -1));
$('#invNext').onclick = () => invGo(addMonth(invMonth, 1));

// ----- Roulement foot et dimanches d'ouverture (tour de rôle fixe, compteurs de la saison) -----
function renderDuty() {
  const du = data.duty;
  if (!du) return;
  $('#dutySeason').textContent = `· saison ${du.season}`;
  const row = id => du.rows.find(r => r.id === id) || { name: id, foot: 0, sunday: 0, holiday: 0 };
  const ro = document.body.classList.contains('readonly') || document.body.classList.contains('employee');
  const table = (kind, head, cells) => `<tr><th>#</th><th>${head}</th>${cells.map(c => `<th>${c[0]}</th>`).join('')}${ro ? '' : '<th></th>'}</tr>`
    + du.order[kind].map((id, k) => `<tr class="${du.next[kind] === id ? 'next' : ''}"><td>${k + 1}</td><td>${esc(row(id).name)}${du.next[kind] === id ? ' <span class="badge foot">prochain</span>' : ''}</td>
      ${cells.map(c => `<td>${row(id)[c[1]]}</td>`).join('')}
      ${ro ? '' : `<td class="duty-move"><button class="ghost" data-duty="${kind}" data-i="${k}" data-d="-1" ${k ? '' : 'disabled'} title="Monter">↑</button><button class="ghost" data-duty="${kind}" data-i="${k}" data-d="1" ${k < du.order[kind].length - 1 ? '' : 'disabled'} title="Descendre">↓</button></td>`}</tr>`).join('');
  $('#dutyFoot').innerHTML = table('foot', 'Ordre foot ⚽', [['Matchs', 'foot']]);
  $('#dutySunday').innerHTML = table('sunday', 'Ordre dimanches', [['Dim. ouverture', 'sunday'], ['Fériés travaillés', 'holiday']]);
}
for (const id of ['#dutyFoot', '#dutySunday']) $(id).addEventListener('click', e => {
  const b = e.target.closest('button[data-duty]'); if (!b) return;
  const kind = b.dataset.duty, i = Number(b.dataset.i), j = i + Number(b.dataset.d);
  const order = data.duty.order[kind].slice();
  [order[i], order[j]] = [order[j], order[i]];
  api('/api/config', { dutyOrder: { [kind]: order } }).then(() => toast('Ordre enregistré : régénère le mois pour l\'appliquer')).catch(() => {});
});

// ----- Apparence : nouveau thème (inspiré de Shyfter) ou classique, gardé sur cet appareil -----
function renderThemePick() {
  const cur = document.documentElement.classList.contains('theme-new') ? 'new' : 'classic';
  document.querySelectorAll('#themePick [data-theme]').forEach(b => b.classList.toggle('on', b.dataset.theme === cur));
}
$('#themePick').addEventListener('click', e => {
  const b = e.target.closest('[data-theme]'); if (!b) return;
  document.documentElement.classList.toggle('theme-new', b.dataset.theme === 'new');
  try { localStorage.setItem('theme', b.dataset.theme); } catch {}
  renderThemePick();
});
renderThemePick();

// ----- Équipe -----
let team = [];
// Groupes de week-end : 2 personnes (encore en poste) maximum ; « Nouveau groupe » en crée un.
const activeMember = t => !t.end || t.end >= today();
function groupCount() { return Math.max(data.config.rotation.groups.length, ...team.map(t => Number(t.group) + 1)); }
function groupOptions(i) {
  const n = groupCount(), me = team[i];
  let h = '';
  for (let g = 0; g < n; g++) {
    const others = team.filter((t, k) => k !== i && Number(t.group) === g && activeMember(t));
    const names = team.filter(t => Number(t.group) === g && activeMember(t)).map(t => t.name || '…');
    const full = others.length >= 2 && activeMember(me);
    h += `<option value="${g}" ${Number(me.group) === g ? 'selected' : ''} ${full && Number(me.group) !== g ? 'disabled' : ''}>Groupe ${g + 1}${names.length ? ' (' + esc(names.join(', ')) + ')' : ' (vide)'}${full && Number(me.group) !== g ? ' — complet' : ''}</option>`;
  }
  return h + `<option value="${n}">+ Nouveau groupe</option>`;
}
// Prénom et nom séparés à l'écran ; l'outil garde « Prénom Nom ».
const firstOf = n => String(n || '').trim().split(/\s+/)[0] || '';
const lastOf = n => String(n || '').trim().split(/\s+/).slice(1).join(' ');
let teamRemove = null; // ligne dont on choisit comment la retirer
function renderTeam() {
  const gone = t => t.end && t.end < today();
  const order = team.map((t, i) => i).sort((a, b) => (gone(team[a]) ? 1 : 0) - (gone(team[b]) ? 1 : 0));
  $('#teamList').innerHTML = order.map(i => {
    const t = team[i], f = t.first !== undefined ? t.first : firstOf(t.name), l = t.last !== undefined ? t.last : lastOf(t.name);
    const ask = teamRemove === i && t.id;
    return `<div class="emp-row ${gone(t) ? 'gone' : ''}">
      <i class="hrx-av ${t.id ? hrAv(t.id) : 'c0'}">${esc(initials(`${f} ${l}`) || '+')}</i>
      <label>Prénom<input type="text" data-i="${i}" data-k="first" value="${esc(f)}" placeholder="Prénom"></label>
      <label>Nom<input type="text" data-i="${i}" data-k="last" value="${esc(l)}" placeholder="Nom de famille"></label>
      <div class="emp-act">${gone(t) ? `<span class="tag">Parti le ${fmtDate(t.end)}</span>` : ''}<button type="button" class="ghost emp-rm" data-rm="${i}" title="Retirer ${esc(f)} de l'équipe">Retirer</button></div>
      ${ask ? `<div class="emp-ask">
        <b>Retirer ${esc(f)} de l'équipe ?</b>
        <div class="row"><label>Dernier jour de travail <input type="date" id="empLastDay" value="${t.end || today()}"></label>
          <button type="button" class="primary" data-leave="${i}">Il part (garde son historique)</button></div>
        <div class="row"><button type="button" class="danger" data-del="${i}">Supprimer définitivement (efface aussi son historique)</button>
          <button type="button" class="ghost" data-cancel="1">Annuler</button></div>
      </div>` : ''}
    </div>`;
  }).join('') || '<p class="muted">Personne dans l\'équipe pour le moment.</p>';
}
// Modifications pas encore enregistrées : on ne les écrase pas quand la page se redessine.
let teamDirty = false;
function loadTeam(force) {
  if (teamDirty && !force) return;
  const c = data.config;
  team = c.employees.map(e => ({ ...e, group: c.rotation.groups.findIndex(g => g.includes(e.id)) }));
  $('#chefNameInput').value = c.chef.name;
  teamDirty = false; $('#teamErr').hidden = true;
  renderTeam();
}
$('#openTeam').onclick = () => { loadTeam(true); $('#teamDlg').showModal(); };
$('#grpOpen').onclick = () => { loadGroups(true); go('groups'); };
$('#accessOpen').onclick = () => { go('access'); renderTeamAccess(); };
$('#payOpen').onclick = () => { go('salaires'); renderPayPage(); };
$('#teamChefBtn').onclick = () => openChef();
$('#teamList').addEventListener('change', e => {
  const { i, k } = e.target.dataset; if (i === undefined) return;
  const t = team[i]; teamDirty = true;
  if (k === 'first' || k === 'last') {
    if (t.first === undefined) { t.first = firstOf(t.name); t.last = lastOf(t.name); }
    t[k] = e.target.value.trim();
    t.name = `${t.first} ${t.last}`.trim();
  } else t[k] = e.target.value;
  renderTeam();
});
$('#teamList').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.cancel) { teamRemove = null; return renderTeam(); }
  if (b.dataset.rm !== undefined) {
    const i = Number(b.dataset.rm);
    // Pas encore enregistré : on enlève simplement la ligne ; sinon on demande comment.
    if (!team[i].id) { team.splice(i, 1); teamRemove = null; return renderTeam(); }
    teamRemove = teamRemove === i ? null : i; return renderTeam();
  }
  const leave = b.dataset.leave, del = b.dataset.del;
  if (leave === undefined && del === undefined) return;
  const t = team[Number(leave !== undefined ? leave : del)];
  const body = leave !== undefined ? { action: 'leave', end: $('#empLastDay').value } : { action: 'delete' };
  if (leave !== undefined && !body.end) return toast('Indique le dernier jour de travail');
  if (del !== undefined && !await uiOk(`Supprimer définitivement ${t.name} et tout son historique ? C'est irréversible.`)) return;
  b.disabled = true;
  try {
    await api('/api/employee', { ...body, id: t.id, regenerate: true });
    teamRemove = null; teamDirty = false; loadTeam(true); loadGroups(true);
    toast(leave !== undefined ? `${firstOf(t.name)} ne sera plus dans le planning après le ${fmtDate(body.end)}.` : `${t.name} supprimé.`);
  } catch { b.disabled = false; }
});
// Nouvelle personne : dans le premier groupe qui a encore de la place, sinon dans un nouveau groupe.
$('#teamAdd').onclick = () => {
  const n = groupCount();
  let g = 0;
  while (g < n && team.filter(t => Number(t.group) === g && activeMember(t)).length >= 2) g++;
  team.push({ name: '', note: '', group: g, start: today() }); teamDirty = true;
  renderTeam(); $('#teamList tr:last-child input').focus();
};
$('#teamSave').onclick = async () => {
  $('#teamErr').hidden = true;
  try {
    if (team.some(t => !String(t.name || '').trim())) throw new Error('il manque un prénom');
    await api('/api/team', { employees: team.map(({ first, last, ...t }) => t), chefName: $('#chefNameInput').value });
  } catch (err) {
    $('#teamErr').textContent = `Pas enregistré : ${err.message}`; $('#teamErr').hidden = false;
    return;
  }
  loadTeam(true); loadGroups(true); toast('Équipe enregistrée');
};

// ----- Fiche salaires : infos par personne (nom de famille, statut, catégorie, heures) et téléchargement -----
function renderPay() {
  if (!data || data.account.role !== 'admin') return;
  const pi = data.config.payInfo || {};
  const people = [...(data.config.parkChief && data.config.parkChief.name ? [{ id: 'chef-parc', name: data.config.parkChief.name, role: 'Chef de parc' }] : []),
    { id: data.config.chef.id, name: data.config.chef.name, role: 'Chef terrain' }, ...activeEmps().map(e => ({ id: e.id, name: e.name, role: e.note || '' }))];
  $('#payList').innerHTML = '<tr><th>Prénom</th><th>Nom de famille</th><th>Statut</th><th>Catégorie</th><th>Heures</th></tr>' + people.map(p => {
    const x = pi[p.id] || {};
    return `<tr data-pid="${p.id}"><td><b>${esc(p.name.split(' ')[0])}</b> <small class="muted">${esc(p.role)}</small></td>
      <td><input data-k="lastName" value="${esc(x.lastName || p.name.split(' ').slice(1).join(' ').toUpperCase())}"></td>
      <td><select data-k="statut">${[['E', 'E · Employé'], ['O', 'O · Ouvrier']].map(([v, l]) => `<option value="${v}" ${(x.statut || 'E') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
      <td><input data-k="categorie" value="${esc(x.categorie || '')}" style="width:70px"></td>
      <td><input data-k="heures" value="${esc(x.heures || '40h')}" style="width:70px"></td></tr>`;
  }).join('');
}
$('#paySave').onclick = async () => {
  const people = {};
  document.querySelectorAll('#payList tr[data-pid]').forEach(tr => { people[tr.dataset.pid] = Object.fromEntries([...tr.querySelectorAll('[data-k]')].map(i => [i.dataset.k, i.value])); });
  await api('/api/hr/payinfo', { people }).then(() => toast('Infos de la fiche salaires enregistrées')).catch(() => {});
};
const payDownload = () => downloadXlsx('/api/export-salaires.xlsx', {});
// Envois à la RH : liste des envois du mois, mail prêt pour Outlook, « Marquer comme envoyée ».
function renderPaySend() {
  if (!data || data.account.role !== 'admin' || !data.hr) return;
  const list = (data.hr.payroll || {})[month] || [], n = list.length + 1;
  const [y, m] = month.split('-').map(Number);
  $('#payMonth').textContent = `${MONTHS[m - 1]} ${y}`;
  if (document.activeElement !== $('#payEmail')) $('#payEmail').value = data.hr.payrollEmail || '';
  const when = iso => new Date(iso).toLocaleDateString('fr-BE', { day: '2-digit', month: '2-digit' }) + ' à ' + new Date(iso).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' });
  $('#payHistory').innerHTML = list.length ? `<ul class="pay-hist">${list.slice().reverse().map(e => `<li><b>Envoi n°${e.n}</b><span>${when(e.at)}${e.by ? ' · ' + esc(personLabel(e.by)) : ''}</span>
      <span class="muted">${e.n === 1 ? 'premier envoi' : e.changes ? e.changes + ' case' + (e.changes > 1 ? 's' : '') + ' changée' + (e.changes > 1 ? 's' : '') : 'aucun changement'}</span>
      <button class="ghost" data-payv="${e.n}" title="Re-télécharger cette version">⬇ Fiche</button></li>`).join('')}</ul>`
    : '<p class="muted">Pas encore envoyée ce mois-ci.</p>';
  $('#payMail').textContent = `📧 Préparer le mail · envoi n°${n}`;
  $('#paySent').textContent = `✓ Marquer l'envoi n°${n} comme envoyé`;
  if (document.body.dataset.page === 'salaires' && !list.length) $('#payHistory').innerHTML = '<p class="muted">Pas encore envoyée ce mois-ci.</p>';
  $('#payHint').textContent = list.length ? `La prochaine fiche (envoi n°${n}) montre ce qui a changé depuis l'envoi n°${list.length}.` : "Une fois le mail envoyé, clique sur « Marquer comme envoyé » : la fiche suivante montrera ce qui a changé.";
}
let payReq = 0;
async function renderPayPage() {
  renderPay(); renderPaySend();
  const list = (data.hr && data.hr.payroll || {})[month] || [];
  const st = $('#payStatus');
  st.className = 'chip ' + (list.length ? 'sent' : 'todo');
  st.textContent = list.length ? `Envoyée ${list.length} fois` : 'Pas encore envoyée';
  const ask = ++payReq;
  $('#payChanges').innerHTML = '';
  if (!list.length) return;
  const m = await invApi('/api/payroll/mail', { month }).catch(() => null);
  if (!m || ask !== payReq) return;
  $('#payChanges').innerHTML = `<div class="pay-changes"><h4>Changements depuis l'envoi n°${m.prev.n}</h4>${m.lines.length
    ? `<ul>${m.lines.map(l => `<li>${esc(l.replace(/^- /, ''))}</li>`).join('')}</ul><p class="hint">Ils seront en orange dans la fiche (envoi n°${m.n}).</p>`
    : '<p class="muted">Rien n\'a changé : pas besoin de renvoyer la fiche.</p>'}</div>`;
}
$('#payHistory').addEventListener('click', e => { const b = e.target.closest('[data-payv]'); if (b) downloadXlsx('/api/export-salaires.xlsx', { version: b.dataset.payv }); });
$('#payEmailSave').onclick = () => api('/api/payroll/email', { email: $('#payEmail').value }).then(() => { renderPaySend(); toast('Adresse de la RH enregistrée'); }).catch(() => {});
$('#paySent').onclick = async () => {
  const n = ((data.hr.payroll || {})[month] || []).length + 1;
  if (!await uiOk(`Marquer la fiche de ${$('#payMonth').textContent} comme envoyée à la RH (envoi n°${n}) ?\nLa prochaine fiche montrera en orange ce qui a changé depuis.`)) return;
  try { await api('/api/payroll/sent', {}); renderPayPage(); toast(`Envoi n°${n} enregistré`); } catch {}
};
// Mail : sur ordinateur, un nouveau message dans Outlook sur le web (adresse de la RH, objet et texte déjà remplis)
// et la fiche téléchargée à côté, à glisser dans le message (Outlook ne permet pas de joindre un fichier par un lien) ;
// sur téléphone, le partage du téléphone (choisir Outlook) avec la fiche, l'objet et le texte.
$('#payMail').onclick = async () => {
  const b = $('#payMail'); b.disabled = true;
  const phone = matchMedia('(pointer: coarse)').matches && navigator.canShare;
  // L'onglet Outlook s'ouvre tout de suite (sinon le navigateur bloque la fenêtre), puis reçoit l'adresse du message.
  const w = phone ? null : window.open('about:blank', '_blank');
  try {
    if (!phone) {
      const m = await invApi('/api/payroll/mail', { month });
      const p = new URLSearchParams({ to: m.to || '', subject: m.subject, body: m.body });
      const url = 'https://outlook.cloud.microsoft/mail/deeplink/compose?' + p.toString().replace(/\+/g, '%20');
      if (w) w.location.href = url; else window.open(url, '_blank');
      await downloadXlsx('/api/export-salaires.xlsx', {});
      toast("Outlook est ouvert avec le mail prêt : glisse la fiche qui vient d'être téléchargée dans le message, puis Envoyer. Ensuite, clique « Marquer comme envoyé ».");
      if (!m.to) toast("Pense à enregistrer l'adresse de la RH : elle sera mise dans « À » toute seule.");
      return;
    }
    if (phone && backend) {
      const m = await invApi('/api/payroll/mail', { month });
      const out = await backend.handle('GET', '/api/export-salaires.xlsx', { month }, {});
      const file = new File([out.xlsx], out.filename, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      if (navigator.canShare({ files: [file] })) {
        if (m.to) { try { await navigator.clipboard.writeText(m.to); toast("Adresse de la RH copiée : colle-la dans « À »"); } catch {} }
        await navigator.share({ files: [file], title: m.subject, text: m.body });
        return;
      }
    }
    if (!backend) { location.href = '/api/payroll/mail.eml?' + new URLSearchParams({ month }); }
    else {
      const out = await backend.handle('GET', '/api/payroll/mail.eml', { month }, {});
      if (!out.file) throw new Error((out.json && out.json.error) || 'Mail impossible');
      saveFile(new File([out.file], out.filename, { type: 'message/rfc822' }));
    }
    toast("Ouvre le fichier .eml téléchargé : le mail s'ouvre dans Outlook avec la fiche jointe. Après l'envoi, clique « Marquer comme envoyé ».");
    if (!data.hr.payrollEmail) toast("Pense à enregistrer l'adresse de la RH : elle sera mise dans « À » toute seule.");
  } catch (err) { if (w && !w.closed && w.location.href === 'about:blank') w.close(); if (err && err.name !== 'AbortError') toast(err.message || 'Mail impossible'); }
  finally { b.disabled = false; }
};
// Mon agenda Outlook : un rendez-vous « Fiche salaires … envoyée à la RH (envoi n°X) » aujourd'hui, avec la liste des changements.
$('#payCal').onclick = async () => {
  const w = window.open('about:blank', '_blank');
  try {
    const m = await invApi('/api/payroll/mail', { month });
    const start = new Date(); start.setSeconds(0, 0); start.setMinutes(Math.ceil(start.getMinutes() / 15) * 15);
    const end = new Date(start.getTime() + 15 * 60000);
    const title = m.subject.replace(/^Salaires /, 'Fiche salaires ').replace(/ – envoi n°\d+ \(modifications\)$/, '') + ` envoyée à la RH (envoi n°${m.n})`;
    const body = m.body.split('\n').filter(l => !/^(Bonjour,|Bonne journée,|Vous trouverez en pièce jointe.*)$/.test(l)).join('\n').trim();
    const p = new URLSearchParams({ subject: title, body, startdt: start.toISOString(), enddt: end.toISOString(), allday: 'false' });
    const url = 'https://outlook.cloud.microsoft/calendar/deeplink/compose?' + p.toString().replace(/\+/g, '%20');
    if (w) w.location.href = url; else window.open(url, '_blank');
  } catch (err) { if (w) w.close(); }
};
$('#payDownload').onclick = payDownload;
$('#payXlsx').onclick = payDownload;

// ----- Groupes de week-end : une colonne par groupe, on déplace les prénoms -----
let grp = null, grpSel = null, grpDirty = false;
const grpName = id => (data.config.employees.find(e => e.id === id) || {}).name || id;
const grpActive = id => { const e = data.config.employees.find(x => x.id === id); return !!e && (!e.end || e.end >= today()); };
function loadGroups(force) {
  if (grpDirty && !force) return;
  const c = data.config;
  grp = c.rotation.groups.map(g => g.slice());
  // Une personne active sans groupe va dans le premier groupe qui a de la place.
  for (const e of c.employees) if (grpActive(e.id) && !grp.some(g => g.includes(e.id))) {
    let k = grp.findIndex(g => g.filter(grpActive).length < 2); if (k < 0) { grp.push([]); k = grp.length - 1; }
    grp[k].push(e.id);
  }
  grpDirty = false; grpSel = null; renderGroups();
}
// Prochain samedi de week-end obligatoire de chaque groupe (roulement actuel).
function grpNextWeekend(k) {
  const r = data.config.rotation, n = grp.length; if (!n) return null;
  let sat = localDay(); while (new Date(sat + 'T12:00:00').getDay() !== 6) sat = addDay(sat, 1);
  for (let w = 0; w < n * 2; w++) {
    const d = addDay(sat, 7 * w), weeks = Math.round((new Date(d + 'T12:00:00') - new Date(r.refSaturday + 'T12:00:00')) / 6048e5);
    if ((((r.refGroup + weeks) % n) + n) % n === k) return d;
  }
  return null;
}
function renderGroups() {
  if (!grp) return;
  const actives = data.config.employees.filter(e => grpActive(e.id));
  const groupOf = id => grp.findIndex(g => g.includes(id));
  const rows = grp.map((g, k) => {
    const people = g.filter(grpActive), nw = grpNextWeekend(k), nd = nw && new Date(nw + 'T12:00:00');
    const sel = s => `<select data-g="${k}" data-s="${s}" class="${s >= people.length ? 'grp-add' : ''}"><option value="">${s >= people.length ? '+ ajouter une personne' : '— retirer —'}</option>${actives.map(e => {
      const o = groupOf(e.id);
      return `<option value="${e.id}" ${people[s] === e.id ? 'selected' : ''}>${esc(e.name)}${o >= 0 && o !== k ? ` (Groupe ${o + 1})` : ''}</option>`;
    }).join('')}</select>`;
    return `<div class="grp-row"><div class="grp-name"><b>Groupe ${k + 1}</b>${nd ? `<small>week-end le ${nd.getDate()}/${nd.getMonth() + 1}</small>` : ''}</div>
      <div class="grp-people">${people.map((_, s) => sel(s)).join('')}${sel(people.length)}</div><button type="button" class="ghost grp-del" data-del="${k}" title="Supprimer le Groupe ${k + 1}">✕</button></div>`;
  }).join('');
  const alone = actives.filter(e => groupOf(e.id) < 0);
  $('#grpBoard').innerHTML = rows + `<button type="button" id="grpAdd">+ Créer un groupe</button>`
    + (alone.length ? `<p class="grp-warn">Sans groupe : ${alone.map(e => esc(e.name)).join(', ')}. Choisis-leur un groupe avant d'enregistrer.</p>` : '');
  const used = grp.filter(g => g.some(grpActive)).length;
  $('#grpInfo').textContent = `${used} groupe${used > 1 ? 's' : ''} : week-end obligatoire toutes les ${used} semaines`;
  $('#grpSave').disabled = !grpDirty; $('#grpReset').hidden = !grpDirty;
}
// Choisir une personne pour un groupe : elle quitte son ancien groupe.
$('#grpBoard').addEventListener('change', e => {
  const s = e.target.closest('select[data-g]'); if (!s) return;
  const k = Number(s.dataset.g), slot = Number(s.dataset.s), id = s.value;
  const people = grp[k].filter(grpActive), gone = grp[k].filter(x => !grpActive(x));
  if (id) grp.forEach(g => { const i = g.indexOf(id); if (i >= 0) g.splice(i, 1); });
  const now = people.filter(x => x !== id);
  if (id) now.splice(Math.min(slot, now.length), 0, id); else now.splice(slot, 1);
  grp[k] = [...gone, ...now];
  grpDirty = true; $('#grpErr').hidden = true; renderGroups();
});
$('#grpBoard').addEventListener('click', async e => {
  if (e.target.closest('#grpAdd')) { grp.push([]); grpDirty = true; return renderGroups(); }
  const d = e.target.closest('[data-del]'); if (!d) return;
  const k = Number(d.dataset.del), names = grp[k].filter(grpActive).map(grpName);
  if (names.length && !await uiOk(`Supprimer le Groupe ${k + 1} ? ${names.join(' et ')} n'auront plus de groupe.`)) return;
  grp.splice(k, 1); grpDirty = true; renderGroups();
});
$('#grpReset').onclick = () => loadGroups(true);
$('#grpSave').onclick = async () => {
  $('#grpErr').hidden = true;
  const alone = data.config.employees.filter(e => grpActive(e.id) && !grp.some(g => g.includes(e.id)));
  if (alone.length) { $('#grpErr').textContent = 'Sans groupe : ' + alone.map(e => e.name).join(', '); $('#grpErr').hidden = false; return; }
  if (grp.some(g => g.filter(grpActive).length === 0)) grp = grp.filter(g => g.some(grpActive) || g.length);
  try { await api('/api/groups', { groups: grp }); }
  catch (err) { $('#grpErr').textContent = 'Pas enregistré : ' + err.message; $('#grpErr').hidden = false; return; }
  grpDirty = false; loadGroups(true); loadTeam(true);
  toast("Groupes enregistrés. L'horaire déjà fait ne change pas : ils s'appliqueront au prochain « Générer le mois ».");
};

// Semaine figée : un clic dans l'horaire ne fait que prévenir.
$('#grid').addEventListener('click', e => {
  const c = e.target.closest('td.frozen, th.frozen'); if (!c) return;
  e.stopImmediatePropagation(); e.preventDefault();
  toast('Semaine figée (horaire reçu) : impossible de la modifier.');
}, true);
// ----- Actions -----
$('#prev').onclick = () => { month = addMonth(month, -1); api('/api/state'); };
$('#next').onclick = () => { month = addMonth(month, 1); api('/api/state'); };
$('#print').onclick = () => window.print();
$('#generate').onclick = async e => {
  if (data.view.generated && !await uiOk('Régénérer le mois ? Les cases non verrouillées seront remplacées.')) return;
  const b = $('#generate');
  b.disabled = true; b.textContent = 'Calcul en cours…';
  try { await api('/api/generate', {}); toast('Planning généré'); } finally { b.disabled = false; b.innerHTML = 'Générer<span class="long"> le mois</span>'; }
};

// ----- Pointage : QR code de la tablette du local (employés), page du chef (alertes, corrections, Excel) -----
// Lecture sans redessiner le planning.
async function getApi(path, q) { const j = await call(path, null, q); if (j.needLogin) { showLogin(); throw new Error(j.error); } if (j.error) { toast(j.error); throw new Error(j.error); } return j; }
let puMonth = null, puData = null, puEdit = null, myPunch = null;
// Un seul jour à la fois (puDay), choisi avec ‹ › ou dans le calendrier (puCalMonth) ; les mois déjà lus sont gardés (puCache).
let puDay = null, puCalMonth = null, puCache = {};
const puToday = () => new Date().toLocaleDateString('sv', { timeZone: 'Europe/Brussels' });
async function puGet(month) { if (!puCache[month]) puCache[month] = await getApi('/api/punches', { month }); return puCache[month]; }
const PU_KIND = { in: 'Arrivée', out: 'Départ' };
const puDate = d => { const x = new Date(d + 'T12:00:00'); return `${DOW_LONG[x.getDay()]} ${x.getDate()} ${MONTHS[x.getMonth()]}`; };
const appBase = () => location.origin + location.pathname.replace(/[^/]*$/, '');
async function loadPunches() {
  if (!puDay) puDay = puToday();
  puMonth = puDay.slice(0, 7);
  $('#puMonth').textContent = puDate(puDay);
  $('#puNext').disabled = puDay >= puToday();
  if (!puData || puData.month !== puMonth) $('#puDays').innerHTML = '<p class="muted">Chargement…</p>';
  delete puCache[puMonth]; // toujours relu : corrections, nouveaux pointages
  try { puData = await puGet(puMonth); } catch (e) { $('#puDays').innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  renderPunches();
  if (!$('#puCal').hidden) renderPuCal();
}
function puGo(day) { puDay = day > puToday() ? puToday() : day; puCalClose(); loadPunches(); }
const puShift = (day, n) => { const d = new Date(day + 'T12:00:00'); d.setDate(d.getDate() + n); return localDay(d); };
// Calendrier : un point rouge = des alertes ce jour-là, vert = tout est en ordre.
function renderPuCal() {
  const m = puCalMonth, [y, mo] = m.split('-').map(Number), data = puCache[m], today = puToday();
  const first = new Date(y, mo - 1, 1), lead = (first.getDay() + 6) % 7, n = new Date(y, mo, 0).getDate();
  const byDay = Object.fromEntries(((data && data.days) || []).map(d => [d.date, d.rows.some(r => r.alerts.length) ? 'alert' : 'ok']));
  let cells = '';
  for (let k = 0; k < lead; k++) cells += '<span></span>';
  for (let d = 1; d <= n; d++) {
    const date = `${m}-${String(d).padStart(2, '0')}`, st = byDay[date] || '';
    cells += `<button type="button" class="${st} ${date === puDay ? 'sel' : ''} ${date === today ? 'tdy' : ''}" data-day="${date}" ${date > today ? 'disabled' : ''}
      aria-label="${puDate(date)}${st === 'alert' ? ', alertes' : st === 'ok' ? ', en ordre' : ''}">${d}${st ? '<i></i>' : ''}</button>`;
  }
  $('#puCal').innerHTML = `<div class="pu-cal-head"><button type="button" class="icon-btn" data-cal="-1" aria-label="Mois précédent">‹</button><b>${MONTHS[mo - 1]} ${y}</b>
      <button type="button" class="icon-btn" data-cal="1" aria-label="Mois suivant" ${m >= today.slice(0, 7) ? 'disabled' : ''}>›</button></div>
    <div class="pu-cal-grid">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(x => `<small>${x}</small>`).join('')}${cells}</div>
    <p class="pu-cal-legend"><span class="alert"><i></i>Alertes</span><span class="ok"><i></i>En ordre</span></p>`;
  if (!data) puGet(m).then(() => { if (puCalMonth === m && !$('#puCal').hidden) renderPuCal(); }).catch(() => {});
}
function puCalClose() { $('#puCal').hidden = true; $('#puDayBtn').setAttribute('aria-expanded', 'false'); }
$('#puDayBtn').onclick = e => {
  e.stopPropagation();
  if (!$('#puCal').hidden) return puCalClose();
  puCalMonth = puDay.slice(0, 7); renderPuCal();
  $('#puCal').hidden = false; $('#puDayBtn').setAttribute('aria-expanded', 'true');
};
$('#puCal').addEventListener('click', e => {
  e.stopPropagation();
  const day = e.target.closest('[data-day]'); if (day) return puGo(day.dataset.day);
  const nav = e.target.closest('[data-cal]'); if (nav) { puCalMonth = addMonth(puCalMonth, +nav.dataset.cal); renderPuCal(); }
});
document.addEventListener('click', e => { if (!$('#puCal').hidden && !e.target.closest('.pu-nav')) puCalClose(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#puCal').hidden) puCalClose(); });
$('#puToday').onclick = () => puGo(puToday());
function puCell(r, kind, date) {
  const p = r[kind];
  if (!p) return `<button class="pu-time empty" data-add="${kind}" data-emp="${esc(r.empId)}" data-date="${date}" title="Ajouter ce pointage">+ ajouter</button>`;
  const fixed = p.fixed;
  return `<button class="pu-time ${fixed ? 'fixed' : ''}" data-edit="${p.id}" data-kind="${kind}" data-emp="${esc(r.empId)}" data-date="${date}" data-time="${p.time}" data-note="${esc(p.note)}"
    title="${fixed ? `Corrigé${p.by ? ' par ' + esc(personLabel(p.by)) : ''}${p.original ? ' (pointé à ' + p.original + ')' : ''}${p.note ? ' : ' + esc(p.note) : ''}` : 'Pointé avec le QR code'}">${p.time}${fixed ? '<small>✎</small>' : ''}</button>`;
}
function renderPunches() {
  const v = puData; if (!v) return;
  const s = v.settings;
  $('#puPeople').innerHTML = v.people.length ? `<div class="pu-people">${v.people.map(p => `<div class="card pu-person"><i class="hrx-av ${hrAv(p.id)}">${esc(initials(p.name))}</i>
      <div><b>${esc(p.name)}</b><small>${p.days ? `${p.days} jour${p.days > 1 ? 's' : ''} pointé${p.days > 1 ? 's' : ''} · ${hm(p.worked)}` : 'Pas de journée complète pointée'}</small></div>
      <div class="pu-kpis">${p.late ? `<span class="pu-a late">${p.late} retard${p.late > 1 ? 's' : ''} · ${p.lateMin} min</span>` : ''}${p.forgot ? `<span class="pu-a forgot">${p.forgot} oubli${p.forgot > 1 ? 's' : ''}</span>` : ''}${p.extraMin ? `<span class="pu-a extra">+${hm(p.extraMin)} supp</span>` : ''}${!p.late && !p.forgot && !p.extraMin ? '<span class="pu-a ok">Rien à signaler</span>' : ''}</div></div>`).join('')}</div>` : '';
  const day = v.days.filter(d => d.date === puDay);
  $('#puDays').innerHTML = day.length ? day.map(d => `<div class="card pu-day ${d.today ? 'today' : ''}">
      <div class="card-head"><h3>${puDate(d.date)}${d.today ? ' <span class="chip">Aujourd\'hui</span>' : ''}</h3><span class="muted small">${d.rows.filter(r => r.alerts.length).length ? d.rows.filter(r => r.alerts.length).length + ' alerte(s)' : 'Tout est en ordre'}</span></div>
      <table class="list pu-table"><tr><th>Personne</th><th>Horaire</th><th>Arrivée</th><th>Départ</th><th>Durée</th><th>Alertes</th></tr>
      ${d.rows.map(r => `<tr><td><b>${esc(r.name)}</b></td><td>${r.planned ? esc(r.planned.label) : `<span class="muted">${esc(r.off || '—')}</span>`}</td>
        <td>${puCell(r, 'in', d.date)}</td><td>${puCell(r, 'out', d.date)}</td><td>${r.worked ? hm(r.worked) : ''}${r.extra ? ` <small class="muted">(+${r.extra} pointage${r.extra > 1 ? 's' : ''})</small>` : ''}</td>
        <td>${r.alerts.map(a => `<span class="pu-a ${a.kind}">${esc(a.text)}</span>`).join(' ') || '<span class="pu-a ok">OK</span>'}</td></tr>`).join('')}</table></div>`).join('')
    : v.days.length ? `<div class="card hrx-empty"><span>📅</span><p>Rien à vérifier le ${esc(puDate(puDay).toLowerCase())}.</p><p class="muted">Personne n'était prévu ce jour-là, ou c'était avant l'installation de la tablette. Choisis un autre jour dans le calendrier.</p></div>`
    : `<div class="card hrx-empty"><span>📱</span><p>Pas encore de pointage ce mois-ci.</p><p class="muted">Installe la tablette au local (bouton « Tablette ») : les employés scannent son QR code avec leur téléphone à l'arrivée et au départ.</p></div>`;
  $('#puLate').value = s.late; $('#puForgot').value = s.forgot; $('#puExtra').value = s.extra;
}
$('#punchOpen').onclick = () => { go('pointage'); loadPunches(); };
$('#puPrev').onclick = () => puGo(puShift(puDay, -1));
$('#puNext').onclick = () => puGo(puShift(puDay, 1));
$('#puXlsx').onclick = () => downloadXlsx('/api/export-pointage.xlsx', { month: puMonth });
$('#puDays').addEventListener('click', e => {
  const b = e.target.closest('[data-add],[data-edit]'); if (!b) return;
  const name = (puData.days.flatMap(d => d.rows).find(r => r.empId === b.dataset.emp) || {}).name || '';
  const kind = b.dataset.add || b.dataset.kind;
  puEdit = { id: b.dataset.edit || null, kind, empId: b.dataset.emp, date: b.dataset.date };
  $('#puDlgTitle').textContent = `${b.dataset.edit ? 'Corriger' : 'Ajouter'} : ${PU_KIND[kind].toLowerCase()} de ${name.split(' ')[0]}, ${puDate(b.dataset.date).toLowerCase()}`;
  $('#puTime').value = b.dataset.time || ''; $('#puNote').value = b.dataset.note || '';
  $('#puDel').hidden = !b.dataset.edit;
  $('#puDlg').showModal(); $('#puTime').focus();
});
$('#puCancel').onclick = () => $('#puDlg').close();
$('#puForm').onsubmit = async e => {
  e.preventDefault();
  const body = { date: puEdit.date, time: $('#puTime').value, note: $('#puNote').value };
  try {
    if (puEdit.id) await invApi('/api/punch/edit', { ...body, id: puEdit.id });
    else await invApi('/api/punch/add', { ...body, empId: puEdit.empId, kind: puEdit.kind });
    $('#puDlg').close(); toast('Pointage enregistré'); loadPunches();
  } catch {}
};
$('#puDel').onclick = async () => {
  if (!await uiOk('Enlever ce pointage ? (il reste gardé dans l\'historique, marqué « enlevé »)')) return;
  try { await invApi('/api/punch/delete', { id: puEdit.id }); $('#puDlg').close(); toast('Pointage enlevé'); loadPunches(); } catch {}
};
$('#puSetBtn').onclick = () => $('#puSetDlg').showModal();
$('#puSetCancel').onclick = () => $('#puSetDlg').close();
$('#puSetForm').onsubmit = async e => {
  e.preventDefault();
  try { await invApi('/api/punch/settings', { late: $('#puLate').value, forgot: $('#puForgot').value, extra: $('#puExtra').value }); $('#puSetDlg').close(); toast('Alertes enregistrées'); loadPunches(); } catch {}
};
// Tablette : lien d'installation (avec son jeton) à ouvrir sur la tablette du local, ou à scanner avec elle.
$('#puKioskBtn').onclick = () => {
  $('#puKioskBody').innerHTML = `<p class="muted">La tablette du local affiche un QR code qui change toutes les 5 secondes. Les employés le scannent avec l'appareil photo de leur téléphone : impossible de pointer depuis chez soi.</p>
    <p class="muted">Pour l'installer (ou la remplacer), appuie sur le bouton, puis scanne le code qui s'affiche avec la tablette, ou envoie-lui le lien.</p>
    <div class="row"><button class="primary" id="puKioskGo">Installer la tablette</button></div>`;
  $('#puKioskDlg').showModal();
};
$('#puKioskClose').onclick = () => $('#puKioskDlg').close();
$('#puKioskBody').addEventListener('click', async e => {
  if (e.target.id === 'puKioskCopy') { try { await navigator.clipboard.writeText($('#puKioskLink').value); toast('Lien copié'); } catch { $('#puKioskLink').select(); } return; }
  if (e.target.id !== 'puKioskGo') return;
  if (!await uiOk("Installer une nouvelle tablette ? Si une tablette était déjà installée, elle ne marchera plus (il faudra l'installer à nouveau avec ce lien).")) return;
  try {
    const { token } = await invApi('/api/punch/kiosk', {});
    // &app= : l'adresse exacte de l'outil (ex. app.lintel.be/interparking), où le QR code de la tablette doit renvoyer.
    const link = appBase() + 'pointage.html#t=' + token + '&app=' + encodeURIComponent(location.origin + location.pathname);
    let img = '';
    try { const qr = qrcode(0, 'M'); qr.addData(link); qr.make(); img = qr.createImgTag(5, 8); } catch {}
    $('#puKioskBody').innerHTML = `<p><b>1.</b> Avec la tablette, scanne ce code (ou ouvre le lien ci-dessous sur la tablette).</p>
      <div class="pu-kqr">${img}</div>
      <input id="puKioskLink" readonly value="${esc(link)}"><div class="row"><button id="puKioskCopy">Copier le lien</button></div>
      <p class="muted"><b>2.</b> Sur la tablette, appuie sur « Plein écran » et laisse la page ouverte (branchée au chargeur). Elle reste reconnue même après un redémarrage.</p>
      <p class="muted">Garde ce lien pour toi : il sert à installer la tablette.</p>`;
  } catch {}
});

// Employé : arrivée par le QR code (#pointer=<code>). Le code est vérifié tout de suite (il ne vit que quelques secondes) ;
// le pointage est enregistré dès que la personne est connectée, à l'heure du scan.
function punchSplash(ok, title, text) {
  let el = $('#punchDone');
  if (!el) { el = document.createElement('div'); el.id = 'punchDone'; document.body.appendChild(el); }
  // ok = null : en cours (rond qui tourne, pas de bouton).
  el.className = 'punch-done ' + (ok === null ? 'wait' : ok ? 'ok' : 'ko');
  el.innerHTML = `<div class="pd-box"><div class="pd-ico">${ok === null ? '<i class="pd-spin"></i>' : ok ? '✓' : '!'}</div><h2>${esc(title)}</h2><p>${esc(text)}</p>${ok === null ? '' : '<button class="primary" id="pdOk">OK</button>'}</div>`;
  el.hidden = false;
  if (ok === null) return;
  $('#pdOk').onclick = () => { el.hidden = true; if (data && data.me) { meTab = 'punch'; go('me'); renderMe(); } };
}
async function claimPunch(code) {
  try {
    const r = await authCall('/api/punch/claim', { code });
    try { localStorage.setItem('punchTicket', JSON.stringify({ ticket: r.ticket, at: Date.now() })); } catch {}
    return true;
  } catch (e) { punchSplash(false, 'Pointage refusé', e.message); return false; }
}
async function finishPunch() {
  let t = null; try { t = JSON.parse(localStorage.getItem('punchTicket') || 'null'); localStorage.removeItem('punchTicket'); } catch {}
  if (!t || Date.now() - t.at > 9.5 * 60e3) return;
  try {
    const r = await authCall('/api/punch/now', { ticket: t.ticket });
    const time = new Date(r.at).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Brussels' });
    const first = data && data.me ? data.me.name.split(' ')[0] : '';
    punchSplash(true, `${PU_KIND[r.kind]} enregistrée${r.again ? ' (déjà fait)' : ''}`, (first ? first + ', ' : '') + ((t => first ? t : t[0].toUpperCase() + t.slice(1))(r.kind === 'in' ? 'bon travail' : 'bonne fin de journée')) + ` ! Pointé à ${time}.`);
    myPunch = null;
  } catch (e) { punchSplash(false, 'Pointage pas enregistré', e.message); }
}
// Mon pointage : scanner le QR code de la tablette sans quitter l'outil (caméra du téléphone).
// BarcodeDetector quand le navigateur l'a (Android, Chrome), sinon jsQR (iPhone), chargé seulement au premier scan.
let scanStream = null, scanTimer = null;
const loadJsQR = () => window.jsQR ? Promise.resolve() : new Promise((ok, ko) => {
  const sc = document.createElement('script'); sc.src = 'vendor/jsQR.js'; sc.onload = ok;
  sc.onerror = () => ko(new Error('Lecteur de QR code introuvable : vérifie la connexion.')); document.head.appendChild(sc);
});
function scanStop() {
  clearTimeout(scanTimer); scanTimer = null;
  if (scanStream) scanStream.getTracks().forEach(t => t.stop());
  scanStream = null;
  const d = $('#scanDlg'); if (d && d.open) d.close();
}
async function scanStart() {
  let d = $('#scanDlg');
  if (!d) {
    d = document.createElement('dialog'); d.id = 'scanDlg'; d.className = 'scan-dlg';
    d.innerHTML = `<h3>Scanner le QR code</h3><div class="scan-view"><video playsinline muted autoplay></video><i class="scan-frame"></i></div>
      <p class="scan-msg"></p><div class="row"><span style="flex:1"></span><button type="button" class="ghost" id="scanCancel">Annuler</button></div>`;
    document.body.appendChild(d);
    d.querySelector('#scanCancel').onclick = scanStop;
    d.addEventListener('close', () => { if (scanStream) scanStop(); });
  }
  const msg = t => { d.querySelector('.scan-msg').textContent = t; };
  msg('Vise le QR code de la tablette du local.');
  d.showModal();
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Object.assign(new Error('pas de caméra'), { name: 'NoCam' });
    scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
  } catch (e) {
    msg(e.name === 'NotAllowedError' ? "L'appareil photo est bloqué pour ce site : autorise-le dans les réglages du navigateur, puis réessaie." : "Pas d'appareil photo disponible sur cet appareil.");
    return;
  }
  if (!d.open) { scanStop(); return; }
  const video = d.querySelector('video');
  video.srcObject = scanStream; await video.play().catch(() => {});
  let detector = null;
  try { if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) detector = new BarcodeDetector({ formats: ['qr_code'] }); } catch {}
  if (!detector) { try { await loadJsQR(); } catch (e) { msg(e.message); return; } }
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  const tick = async () => {
    if (!scanStream) return;
    let text = null;
    try {
      if (video.readyState >= 2 && video.videoWidth) {
        if (detector) { const r = await detector.detect(video); text = r[0] && r[0].rawValue; }
        else {
          const k = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
          canvas.width = Math.round(video.videoWidth * k); canvas.height = Math.round(video.videoHeight * k);
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height), r = window.jsQR(img.data, img.width, img.height, { inversionAttempts: 'attemptBoth' });
          text = r && r.data;
        }
      }
    } catch { /* image suivante */ }
    if (!scanStream) return;
    if (text) {
      const m = String(text).match(/[#&?]pointer=([^&\s]+)/);
      if (m) { scanStop(); scanPunch(decodeURIComponent(m[1])); return; }
      msg("Ce n'est pas le QR code du pointage : vise celui de la tablette du local.");
    }
    scanTimer = setTimeout(tick, 150);
  };
  tick();
}
// Même chemin que le scan avec l'appareil photo du téléphone (#pointer=) : code vérifié, puis enregistré tout de suite.
async function scanPunch(code) {
  punchSplash(null, 'Pointage…', 'Un instant, on enregistre ton heure.');
  if (await claimPunch(code)) await finishPunch();
}
document.addEventListener('click', e => { if (e.target.closest('[data-scan]')) scanStart(); });
// Mon espace › Pointage : aujourd'hui et le mois.
function mePunchHtml() {
  if (!myPunch) { getApi('/api/my-punches', { month: data.me.today.slice(0, 7) }).then(j => { myPunch = j; if (meTab === 'punch') renderMe(); }).catch(() => {}); return '<p class="muted">Chargement…</p>'; }
  const today = myPunch.days.find(d => d.date === data.me.today);
  const last = today && today.punches[today.punches.length - 1];
  const line = p => `<span class="pu-a ${p.kind === 'in' ? 'ok' : 'out'}">${PU_KIND[p.kind]} ${p.time}</span>`;
  return `<div class="card pu-me"><h3>Aujourd'hui</h3>
      <button class="primary pu-scan" data-scan>📷 Scanner le QR code</button>
      ${today ? `<div class="pu-line">${today.punches.map(line).join(' ')}</div>` : '<p class="muted">Pas encore pointé aujourd\'hui.</p>'}
      <p class="hint">${last && last.kind === 'in' ? 'En partant, appuie à nouveau sur « Scanner le QR code » et vise la tablette pour ton départ.' : 'Pour pointer, appuie sur « Scanner le QR code » et vise la tablette du local (l\'appareil photo du téléphone marche aussi).'}</p></div>
    <div class="card"><h3>Ce mois-ci</h3>${myPunch.days.length ? `<ul class="me-hlist">${myPunch.days.map(d => `<li><span>${puDate(d.date)}</span><span class="pu-line">${d.punches.map(line).join(' ')}</span></li>`).join('')}</ul>` : '<p class="muted">Rien pour le moment.</p>'}</div>`;
}

// ----- Espace Lintel (propriétaire de l'outil) : tous les clients en cartes, leurs réglages, demandes du site, contenu, chiffres -----
// Menus de l'outil qu'on allume ou éteint par entreprise (workspaces.modules ; null = tous, comme le Westland avant Lintel).
const MODULES = [
  { id: 'absences', label: 'Absences', desc: 'Maladie, formation, demandes', pages: ['sick', 'formation', 'requests'] },
  { id: 'hr', label: 'RH', desc: 'Dossier de chaque personne', pages: ['hr'] },
  { id: 'employee', label: 'Espace employé', desc: 'Comptes des employés sur téléphone', pages: ['access'] },
  { id: 'reporting', label: 'Reporting', desc: 'Journal du jour et rapport PDF', pages: ['log'] },
  { id: 'agenda', label: 'Agenda', desc: 'Tâches, livraisons, événements', pages: ['agenda'] },
  { id: 'pointage', label: 'Pointage', desc: 'QR code de la tablette', pages: ['pointage'] },
  { id: 'photos', label: 'Photos', desc: 'Dossiers de photos du site', pages: ['photos'] },
  { id: 'checklists', label: 'Checklists', desc: 'Tâches du début et de la fin de service', pages: ['checklists'] },
  { id: 'notes', label: 'Note', desc: 'Carnets de notes (comme OneNote)', pages: ['notes'] },
  { id: 'weekends', label: 'Groupes de week-end', desc: 'Roulement des week-ends', pages: ['groups'] },
  { id: 'students', label: 'Étudiants', desc: 'Remplaçants et disponibilités', pages: ['students'] },
  { id: 'stats', label: 'Statistiques', desc: 'Compteurs par personne', pages: ['stats'] },
  { id: 'invoices', label: 'Factures', desc: 'Pièces jointes par mois', pages: ['invoices'] },
  { id: 'zones', label: 'Zones & dispatch', desc: 'Tournantes par zone', pages: ['zones'], custom: 'Interparking' },
  { id: 'fixed', label: 'Horaire fixe', desc: 'Feuilles à imprimer', pages: ['fixed'], custom: 'Interparking' },
  { id: 'events', label: 'Matchs & dimanches', desc: 'Foot et ouvertures du centre', pages: ['calendar'], custom: 'Interparking' },
  { id: 'salaires', label: 'Fiche salaires', desc: 'Modèle SALAIRES Interparking', pages: ['salaires'], custom: 'Interparking' },
];
const DEFAULT_MODULES = ['absences', 'hr', 'employee', 'reporting', 'agenda', 'pointage', 'photos', 'checklists', 'notes', 'weekends', 'stats'];
// « Société Démo SA » → « societe-demo-sa » (adresse app.lintel.be/…).
const slugify = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
const offPages = mods => mods ? MODULES.filter(m => !mods.includes(m.id)).flatMap(m => m.pages) : [];
// Dans l'outil : menus éteints cachés, apparence de l'entreprise (nom, logo, couleur).
function applyWorkspace() {
  const acc = (data && data.account) || {}, off = offPages(acc.modules);
  document.querySelectorAll('.side-nav .nav[data-go]').forEach(b => b.classList.toggle('mod-off', off.includes(b.dataset.go)));
  document.querySelectorAll('.side-nav .nav-label').forEach(l => {
    let n = l.nextElementSibling, any = false;
    while (n && !n.classList.contains('nav-label')) { if (n.matches('.nav') && !n.classList.contains('mod-off')) any = true; n = n.nextElementSibling; }
    l.classList.toggle('mod-off', !any);
  });
  // Autres boutons liés à un menu (ex. « Salaires » en haut de l'horaire).
  document.querySelectorAll('[data-module]').forEach(el => el.classList.toggle('mod-off', !!acc.modules && !acc.modules.includes(el.dataset.module)));
  if (off.includes(document.body.dataset.page)) go('dashboard');
  const br = acc.branding || {}, img = document.querySelector('.side-brand .logo');
  let txt = document.querySelector('.side-brand .brand-name');
  if (!txt) { txt = document.createElement('b'); txt.className = 'brand-name'; img.after(txt); }
  img.hidden = !br.logo && !!br.name; if (br.logo) img.src = br.logo; else img.src = 'logo.svg';
  img.alt = br.name || 'Interparking';
  txt.hidden = !(br.name && !br.logo); txt.textContent = br.name || '';
  if (br.name) $('#sideSub').textContent = 'Planning';
  const root = document.documentElement.style;
  if (br.color) { root.setProperty('--accent', br.color); root.setProperty('--mint', br.color); } else { root.removeProperty('--accent'); root.removeProperty('--mint'); }
  $('#supportBar').hidden = !acc.support;
  if (acc.support) $('#supportName').textContent = acc.workspaceName || '';
}

let liTab = 'clients', li = null, liLeadFilter = 'open';
let liSel = null, liPTab = 'infos', liPWs = null, liMembers = null, liLinkOut = null, liNewLead = null;
const LI_STATUS = { trial: 'Essai', active: 'Actif', suspended: 'Suspendu', ended: 'Terminé' };
const LI_LEAD = { new: 'Nouvelle', contacted: 'Contactée', demo: 'Démo faite', quote: 'Devis envoyé', won: 'Signée', lost: 'Perdue' };
const LI_ROLE = { admin: 'Administrateur', editor: 'Planning (modifie)', viewer: 'Lecture seule', employee: 'Employé' };
const eur = n => (Number(n) || 0).toLocaleString('fr-BE', { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + ' €';
const dmyIso = d => d ? new Date(String(d).length === 10 ? d + 'T12:00:00' : d).toLocaleDateString('fr-BE') : '';
const liToday = () => new Date().toLocaleDateString('sv', { timeZone: 'Europe/Brussels' });
const liContent = key => { const c = li && li.content.find(x => x.key === key); return c ? c.value : undefined; };
const usageOf = ws => (li.usage || []).find(u => u.workspace_id === ws);
const wsOf = id => (li.workspaces || []).find(w => w.id === id);
const sitesOf = c => (li.workspaces || []).filter(w => c.workspace_id && (w.id === c.workspace_id || w.group_id === c.workspace_id));
function liMrr() { return li.clients.filter(c => c.status === 'active').reduce((s, c) => s + Number(c.monthly_price) * (c.sites || 1), 0); }

// Ouvrir / fermer l'espace Lintel (écran à part, par-dessus l'outil).
function openLintel(on) {
  // Compte qui n'est pas le propriétaire : pas d'accès au tableau de bord Lintel.
  if (on && LINTEL_ONLY && data && !data.account.platformAdmin) { $('#lintelApp').hidden = false; document.body.classList.add('in-lintel'); $('#liTabs').hidden = true; $('#liBody').innerHTML = '<div class="card hrx-empty"><span>🔒</span><p>Accès réservé</p><p class="muted">Ce tableau de bord est réservé à Lintel. Connecte-toi avec le compte du propriétaire.</p></div>'; return; }
  $('#lintelApp').hidden = !on;
  document.body.classList.toggle('in-lintel', on);
  try { localStorage.setItem('lintel', on ? '1' : '0'); } catch {}
  if (on) { renderLintel(); loadLintel(); window.scrollTo(0, 0); }
}
async function loadLintel() {
  try { li = await getApi('/api/lintel', {}); } catch (e) { $('#liBody').innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  renderLintel();
  if (liSel && $('#liPanel').open && !$('#liPanel').contains(document.activeElement)) renderPanel();
}
function renderLintel() {
  document.querySelectorAll('#liTabs [data-lt]').forEach(b => b.classList.toggle('on', b.dataset.lt === liTab));
  if (!li) { $('#liBody').innerHTML = '<p class="muted">Chargement…</p>'; return; }
  const n = li.leads.filter(l => l.status === 'new').length;
  $('#liLeadCount').textContent = n || ''; $('#liLeadCount').hidden = !n;
  $('#liBody').innerHTML = liTab === 'clients' ? liClientsHtml() : liTab === 'leads' ? liLeadsHtml() : liStatsHtml();
}
function liClientsHtml() {
  const today = liToday();
  const active = li.clients.filter(c => c.status === 'active').length, trial = li.clients.filter(c => c.status === 'trial').length;
  const late = li.clients.filter(c => c.status === 'active' && c.paid_until && c.paid_until < today).length;
  const card = c => {
    const u = usageOf(c.workspace_id), w = wsOf(c.workspace_id) || {}, br = w.branding || {}, sites = sitesOf(c);
    const lateC = c.status === 'active' && c.paid_until && c.paid_until < today, mods = w.modules ? w.modules.length : MODULES.length;
    return `<button class="li-card ${c.status}" data-client="${c.id}" style="${br.color ? `--brand:${esc(br.color)}` : ''}">
      <div class="li-card-top">${br.logo ? `<img src="${esc(br.logo)}" alt="">` : `<i class="li-ini">${esc(initials(c.company))}</i>`}<span class="li-st ${c.status}">${LI_STATUS[c.status] || c.status}</span></div>
      <b class="li-name">${esc(c.company)}</b>${w.slug ? `<span class="li-url">app.lintel.be/${esc(w.slug)}</span>` : ''}<span class="li-sector">${esc(c.sector || '')}${sites.length > 1 ? ` · ${sites.length} sites` : ''}</span>
      <div class="li-card-nums"><span><b>${Number(c.monthly_price) ? eur(c.monthly_price * (c.sites || 1)) : '—'}</b><small>par mois</small></span>
        <span><b>${u ? u.team : 0}</b><small>personnes</small></span><span><b>${mods}</b><small>menus</small></span></div>
      <div class="li-card-foot">${lateC ? `<span class="li-late">Paiement en retard · ${dmyIso(c.paid_until)}</span>` : c.paid_until ? `Payé jusqu'au ${dmyIso(c.paid_until)}` : 'Pas de date de paiement'}
        <span class="muted">${u && u.last_change ? 'actif le ' + dmyIso(u.last_change) : 'jamais ouvert'}</span></div></button>`;
  };
  return `<div class="hrx-stats li-kpis"><div><span>Clients actifs</span><b>${active}</b><small>${trial ? trial + ' en essai' : 'abonnement en cours'}</small></div>
      <div><span>Revenu mensuel</span><b>${eur(liMrr())}</b><small>abonnements actifs, HTVA</small></div>
      <div class="${late ? 'neg' : ''}"><span>Paiements en retard</span><b>${late}</b><small>« payé jusqu'au » dépassé</small></div></div>
    <div class="li-cards">${li.clients.map(card).join('')}<button class="li-card li-add" id="liNew"><span>+</span><b>Nouveau client</b><small>Espace vierge + lien de connexion</small></button></div>`;
}

// ----- Réglages d'un client (grande fenêtre) -----
const liMemberCache = {};
function openPanel(c, tab = 'infos') {
  liSel = c; liPTab = tab; liLinkOut = null; liPWs = c && c.workspace_id;
  liMembers = liPWs ? liMemberCache[liPWs] || null : null;
  renderPanel();
  if (liPWs && !liMembers) liLoadMembers();
  if (!$('#liPanel').open) $('#liPanel').showModal();
}
function renderPanel() {
  const c = liSel ? li.clients.find(x => x.id === liSel.id) || liSel : null;
  const sites = c ? sitesOf(c) : [];
  const tabs = c ? [['infos', 'Infos et abonnement'], ['accounts', 'Comptes et invitations'], ['menus', 'Menus'], ['look', 'Apparence']] : [];
  const siteSel = sites.length > 1 && ['accounts', 'menus', 'look'].includes(liPTab)
    ? `<div class="me-scope li-sites">${sites.map(w => `<button class="${w.id === liPWs ? 'on' : ''}" data-pws="${w.id}">${esc(w.name)}</button>`).join('')}</div>` : '';
  $('#liPanelBody').innerHTML = `<div class="li-p-head"><div><span class="tag">${c ? esc(LI_STATUS[c.status] || c.status) : 'Nouveau'}</span><h2>${c ? esc(c.company) : 'Nouveau client'}</h2></div>
      <button class="ghost" id="liPClose" aria-label="Fermer">✕</button></div>
    ${tabs.length ? `<div class="viewswitch li-ptabs">${tabs.map(([k, l]) => `<button data-pt="${k}" class="${liPTab === k ? 'on' : ''}">${l}</button>`).join('')}</div>` : ''}
    ${siteSel}
    <div class="li-p-body">${!c || liPTab === 'infos' ? liInfosHtml(c) : liPTab === 'accounts' ? liAccountsHtml(c) : liPTab === 'menus' ? liMenusHtml() : liLookHtml()}</div>
    ${c && c.workspace_id ? `<div class="li-p-foot"><span class="muted small">Dépannage : ouvre l'outil de l'entreprise comme son administrateur.</span><button id="liSupport">🛠 Ouvrir son outil</button></div>` : ''}`;
  if (c && liPTab === 'accounts' && !liMembers) liLoadMembers();
  if (c && liPTab === 'look') liPreview();
}
// Seulement le contenu de l'onglet (après le chargement des comptes).
function renderPanelBody() {
  const c = liSel && li.clients.find(x => x.id === liSel.id), body = $('#liPanelBody .li-p-body');
  if (!c || !body || liPTab !== 'accounts') return renderPanel();
  body.innerHTML = liAccountsHtml(c);
}
function liInfosHtml(c) {
  const lead = !c ? liNewLead : null;
  const v = k => esc(c ? c[k] ?? '' : '');
  const price = c ? c.monthly_price : (liContent('price') ?? 149), setup = c ? c.setup_price : (liContent('setup') ?? 990);
  if (liLinkOut && !c) return liLinkHtml(liLinkOut);
  return `<form id="liClientForm" class="li-form">
      <label class="wide">Entreprise<input name="company" required maxlength="120" value="${c ? v('company') : esc(lead ? lead.company : '')}"></label>
      <label>Contact<input name="contact_name" maxlength="120" value="${c ? v('contact_name') : esc(lead ? lead.name : '')}"></label>
      <label>E-mail ${c ? '' : '(son identifiant)'}<input name="contact_email" type="email" required maxlength="200" value="${c ? v('contact_email') : esc(lead ? lead.email : '')}"></label>
      <label>Téléphone<input name="phone" maxlength="40" value="${c ? v('phone') : esc(lead ? lead.phone : '')}"></label>
      <label>Secteur<input name="sector" maxlength="80" value="${c ? v('sector') : esc(lead ? lead.sector : '')}"></label>
      ${!c ? `<label class="wide">Adresse de connexion<span class="li-slug"><span>app.lintel.be/</span><input name="slug" maxlength="40" pattern="[a-z0-9][a-z0-9-]{1,39}" value="${esc(slugify(lead ? lead.company : ''))}" placeholder="nom-de-l-entreprise"></span></label>` : ''}
      <label>Formule<input name="plan" maxlength="40" value="${c ? v('plan') : 'standard'}"></label>
      <label>Prix / mois / site (€ HTVA)<input name="monthly_price" type="number" min="0" step="0.01" value="${esc(price)}"></label>
      <label>Nombre de sites<input name="sites" type="number" min="1" max="99" value="${c ? v('sites') : 1}"></label>
      <label>Mise en place (€ HTVA)<input name="setup_price" type="number" min="0" step="0.01" value="${esc(setup)}"></label>
      <label>Statut<select name="status">${Object.entries(LI_STATUS).map(([k, l]) => `<option value="${k}" ${(c ? c.status : 'active') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      ${c ? `<label>Client depuis<input name="started_on" type="date" value="${v('started_on')}"></label>` : ''}
      <label>Payé jusqu'au<input name="paid_until" type="date" value="${c ? v('paid_until') : ''}"></label>
      ${c && c.paid_until ? `<div class="wide li-pay"><span class="muted small">Paiement reçu ?</span><button type="button" class="ghost" data-addm="1">+ 1 mois</button><button type="button" class="ghost" data-addm="12">+ 1 an</button></div>` : ''}
      <label class="wide">Notes<textarea name="notes" rows="3" maxlength="4000">${c ? v('notes') : esc(lead ? [lead.size && 'Taille : ' + lead.size, lead.interests && 'Intérêts : ' + lead.interests, lead.message].filter(Boolean).join('\n') : '')}</textarea></label>
      ${!c ? `<p class="hint wide">L'espace est créé vierge, avec les menus de base (${DEFAULT_MODULES.length}) : tu pourras en allumer d'autres dans « Menus ».</p>` : ''}
      <div class="row wide"><span style="flex:1"></span><button class="primary">${c ? 'Enregistrer' : 'Créer son espace'}</button></div>
    </form>`;
}
function liLinkHtml(r) {
  const msg = `Bonjour,\n\nVotre espace Lintel${r.company ? ' pour ' + r.company : ''} est prêt. Ouvrez ce lien pour choisir votre mot de passe :\n${r.link}\n\nVous vous connecterez ensuite avec ${r.email} et ce mot de passe.\n\nÀ bientôt !`;
  liLinkOut.msg = msg;
  return `<div class="li-linkbox"><h3>✓ Lien de connexion pour ${esc(r.email)}</h3>
    <p class="muted">En l'ouvrant, la personne choisit son mot de passe et arrive dans son espace. Le lien ne sert qu'une fois.${r.existing ? ' Ce compte existait déjà : le lien lui fait choisir un nouveau mot de passe.' : ''}</p>
    <input readonly value="${esc(r.link)}">
    <div class="row"><a class="btn primary" href="mailto:${encodeURIComponent(r.email)}?subject=${encodeURIComponent('Votre espace Lintel')}&body=${encodeURIComponent(msg)}">📧 Préparer l'e-mail</a>
      <a class="btn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(msg)}">WhatsApp</a>
      <button type="button" id="liCopy">Copier le message</button></div></div>`;
}
async function liLoadMembers() {
  const ws = liPWs;
  if (liLoadMembers.busy === ws) return; liLoadMembers.busy = ws;
  let list = [];
  try { list = (await invApi('/api/lintel/members', { ws })).members; } catch {}
  liLoadMembers.busy = null; liMemberCache[ws] = list;
  if (ws === liPWs) { liMembers = list; if (liPTab === 'accounts') renderPanelBody(); }
}
function liAccountsHtml(c) {
  const people = Object.fromEntries(((data && data.account && data.account.workspaceId === liPWs && data.config) ? data.config.employees : []).map(e => [e.id, e.name]));
  const list = liMembers;
  return `${liLinkOut ? liLinkHtml(liLinkOut) : ''}
    <form id="liInvite" class="li-invite"><b>Inviter quelqu'un</b>
      <input name="email" type="email" required placeholder="adresse e-mail" maxlength="200">
      <select name="role"><option value="admin">Administrateur (tout)</option><option value="editor">Planning (modifie l'horaire)</option><option value="viewer">Lecture seule</option></select>
      <button class="primary">Créer le lien</button></form>
    <p class="hint">Les employés s'invitent depuis l'outil de l'entreprise (Équipe › Espace employé), ou avec « Ouvrir son outil ».</p>
    ${!list ? '<p class="muted">Chargement des comptes…</p>' : list.length ? `<table class="list li-table"><tr><th>Compte</th><th>Rôle</th><th>Dernière connexion</th><th></th></tr>
      ${list.map(m => `<tr><td>${esc(m.email)}${m.employee_id ? `<small class="muted">${esc(people[m.employee_id] || m.employee_id)}</small>` : ''}</td>
        <td>${m.role === 'employee' ? LI_ROLE.employee : `<select data-mrole="${m.user_id}">${['admin', 'editor', 'viewer'].map(r => `<option value="${r}" ${m.role === r ? 'selected' : ''}>${LI_ROLE[r]}</option>`).join('')}</select>`}</td>
        <td>${m.last_sign_in ? dmyIso(m.last_sign_in) : '<span class="muted">jamais</span>'}</td>
        <td class="li-act"><button class="ghost danger" data-mdel="${m.user_id}" data-email="${esc(m.email)}">Retirer</button></td></tr>`).join('')}</table>` : '<p class="muted">Aucun compte pour le moment.</p>'}`;
}
function liMenusHtml() {
  const w = wsOf(liPWs) || {}, mods = w.modules, on = id => !mods || mods.includes(id);
  const row = m => `<label class="li-mod"><input type="checkbox" data-mod="${m.id}" ${on(m.id) ? 'checked' : ''}><span class="li-sw"></span><span><b>${esc(m.label)}</b><small>${esc(m.desc)}</small></span></label>`;
  return `<p class="muted">Toujours là : Tableau de bord, Horaire, Employés, Paramètres.${!mods ? ' <b>Tous les menus sont allumés</b> (réglage d\'avant Lintel).' : ''}</p>
    <h4>Menus à la carte</h4><div class="li-mods">${MODULES.filter(m => !m.custom).map(row).join('')}</div>
    <h4>Sur mesure</h4><div class="li-mods">${MODULES.filter(m => m.custom).map(m => row({ ...m, desc: `${m.desc} · fait pour ${m.custom}` })).join('')}</div>
    <div class="row"><button class="ghost" id="liModsAll">Tout allumer</button><button class="ghost" id="liModsBase">Menus de base</button><span style="flex:1"></span><button class="primary" id="liModsSave">Enregistrer les menus</button></div>`;
}
function liLookHtml() {
  const w = wsOf(liPWs) || {}, br = w.branding || {};
  return `<form id="liSlugForm" class="li-form li-slugform"><label class="wide">Adresse de connexion de l'entreprise<span class="li-slug"><span>app.lintel.be/</span><input name="slug" maxlength="40" pattern="[a-z0-9][a-z0-9-]{1,39}" value="${esc(w.slug || '')}" placeholder="nom-de-l-entreprise"><button class="primary">Enregistrer</button></span></label>
      ${w.slug ? `<p class="hint wide">Lien à donner à l'entreprise : <a href="https://app.lintel.be/${esc(w.slug)}" target="_blank" rel="noopener">app.lintel.be/${esc(w.slug)}</a> (son logo s'affiche dès la connexion).</p>` : '<p class="hint wide">Pas encore d\'adresse : choisis-en une (ex. le nom de l\'entreprise).</p>'}</form>
    <form id="liLook" class="li-form">
      <label class="wide">Nom affiché dans l'outil<input name="name" maxlength="80" value="${esc(br.name || '')}" placeholder="vide = logo Interparking (réglage d'avant Lintel)"></label>
      <label>Logo (PNG, JPG ou SVG)<input name="logo" type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp"></label>
      <label>Couleur principale<input name="color" type="color" value="${esc(br.color || '#22e58a')}"></label>
      <label class="check wide"><input type="checkbox" name="nocolor" ${br.color ? '' : 'checked'}> Garder le vert Lintel</label>
      <div class="wide li-preview"><span class="muted small">Aperçu du menu</span><div class="li-prev-brand" id="liPrev"></div></div>
      ${br.logo ? '<label class="check wide"><input type="checkbox" name="nologo"> Enlever le logo</label>' : ''}
      <div class="row wide"><span style="flex:1"></span><button class="primary">Enregistrer l'apparence</button></div>
    </form>`;
}
function liPreview() {
  const f = $('#liLook'); if (!f) return;
  const w = wsOf(liPWs) || {}, br = w.branding || {};
  const logo = liPreview.logo !== undefined ? liPreview.logo : (f.nologo && f.nologo.checked ? '' : br.logo);
  const color = f.nocolor.checked ? '#22e58a' : f.color.value;
  $('#liPrev').innerHTML = `${logo ? `<img src="${esc(logo)}" alt="">` : `<b>${esc(f.name.value || 'Interparking')}</b>`}<small>Planning</small><span class="li-prev-nav" style="background:${esc(color)}">Tableau de bord</span>`;
}
// Logo réduit (400 px de large au plus) pour rester léger.
const shrinkLogo = file => new Promise((ok, ko) => {
  if (file.type === 'image/svg+xml') { if (file.size > 250000) return ko(new Error('Logo trop lourd')); const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsDataURL(file); return; }
  const img = new Image(); img.onload = () => {
    const k = Math.min(1, 400 / img.width, 160 / img.height), cv = document.createElement('canvas');
    cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); ok(cv.toDataURL('image/png'));
  }; img.onerror = () => ko(new Error('Image illisible')); img.src = URL.createObjectURL(file);
});

// ----- Demandes, contenu du site, chiffres -----
function liLeadsHtml() {
  const open = l => !['won', 'lost'].includes(l.status);
  const list = li.leads.filter(l => liLeadFilter === 'all' || (liLeadFilter === 'open' ? open(l) : l.status === liLeadFilter));
  const n = li.leads.filter(l => l.status === 'new').length;
  return `<div class="row li-filter">${[['open', 'À suivre'], ['new', 'Nouvelles' + (n ? ` (${n})` : '')], ['won', 'Signées'], ['lost', 'Perdues'], ['all', 'Toutes']].map(([k, l]) => `<button class="${liLeadFilter === k ? 'primary' : 'ghost'}" data-lf="${k}">${l}</button>`).join('')}</div>
    ${list.length ? list.map(l => `<div class="card li-lead ${l.status}">
      <div class="card-head"><h3>${esc(l.company || l.name || l.email)}${l.status === 'new' ? ' <span class="chip">Nouvelle</span>' : ''}</h3><span class="muted small">${new Date(l.created_at).toLocaleString('fr-BE', { dateStyle: 'short', timeStyle: 'short' })}${l.lang && l.lang !== 'fr' ? ' · ' + esc(l.lang.toUpperCase()) : ''}</span></div>
      <div class="li-lead-grid"><div>${l.name ? `<b>${esc(l.name)}</b><br>` : ''}<a href="mailto:${esc(l.email)}">${esc(l.email)}</a>${l.phone ? ` · <a href="tel:${esc(l.phone)}">${esc(l.phone)}</a>` : ''}
          <div class="li-tags">${[l.sector, l.size && l.size + ' personnes', ...(l.interests || '').split(/\s*,\s*/)].filter(Boolean).map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>
          ${l.message ? `<p class="li-msg">${esc(l.message)}</p>` : ''}</div>
        <div class="li-lead-side"><label>Suivi<select data-lstatus="${l.id}">${Object.entries(LI_LEAD).map(([k, t]) => `<option value="${k}" ${l.status === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          <label>Notes<textarea data-lnotes="${l.id}" rows="2" placeholder="Rappelé le…, démo prévue le…">${esc(l.notes || '')}</textarea></label>
          ${l.client_id ? '<span class="li-st active">Client créé</span>' : `<button class="ghost" data-lclient="${l.id}">→ Créer le client</button>`}</div></div></div>`).join('')
      : `<div class="card hrx-empty"><span>📨</span><p>Aucune demande ici.</p><p class="muted">Les demandes envoyées par le formulaire de lintel.be arrivent ici.</p></div>`}`;
}
function liStatsHtml() {
  const mrr = liMrr(), y = liToday().slice(0, 4), ym = liToday().slice(0, 7);
  const setupYear = li.clients.filter(c => String(c.started_on || '').startsWith(y)).reduce((s, c) => s + Number(c.setup_price), 0);
  const leadsM = li.leads.filter(l => l.created_at.slice(0, 7) === ym), won = li.leads.filter(l => l.status === 'won').length, closed = li.leads.filter(l => ['won', 'lost'].includes(l.status)).length;
  const byStatus = Object.entries(LI_LEAD).map(([k, t]) => [t, li.leads.filter(l => l.status === k).length]).filter(x => x[1]);
  return `<div class="hrx-stats li-kpis"><div><span>Revenu mensuel</span><b>${eur(mrr)}</b><small>abonnements actifs, HTVA</small></div>
      <div><span>Sur un an</span><b>${eur(mrr * 12)}</b><small>au rythme actuel</small></div>
      <div><span>Mises en place ${y}</span><b>${eur(setupYear)}</b><small>clients arrivés cette année</small></div>
      <div><span>Demandes ce mois</span><b>${leadsM.length}</b><small>${closed ? Math.round(100 * won / closed) + ' % signées (sur les demandes clôturées)' : 'pas encore de demande clôturée'}</small></div></div>
    <div class="card"><h3>Demandes par étape</h3>${byStatus.length ? `<div class="li-tags">${byStatus.map(([t, n]) => `<span class="tag">${t} : <b>${n}</b></span>`).join('')}</div>` : '<p class="muted">Pas encore de demande.</p>'}</div>
    <div class="card"><h3>Utilisation de l'outil</h3><div class="li-scroll"><table class="list li-table"><tr><th>Espace</th><th>Client</th><th>Équipe</th><th>Comptes</th><th>Employés invités</th><th>Dernière modification</th></tr>
      ${(li.usage || []).map(u => { const w = wsOf(u.workspace_id) || {}, c = li.clients.find(x => x.workspace_id === u.workspace_id || x.workspace_id === w.group_id); return `<tr><td><b>${esc(u.name)}</b></td><td>${c ? esc(c.company) : '<span class="muted">—</span>'}</td><td>${u.team}</td><td>${u.members}</td><td>${u.employees}</td><td>${u.last_change ? dmyIso(u.last_change) : '<span class="muted">jamais</span>'}</td></tr>`; }).join('')}</table></div></div>`;
}

// ----- Événements de l'espace Lintel -----
$('#liLogout').onclick = async () => { try { await authCall('/api/auth/logout', {}); } catch {} location.reload(); };
$('#liTabs').addEventListener('click', e => { const b = e.target.closest('[data-lt]'); if (b) { liTab = b.dataset.lt; renderLintel(); } });
$('#liBody').addEventListener('click', async e => {
  const t = e.target, card = t.closest('[data-client]');
  if (t.closest('#liNew')) { liNewLead = null; liLinkOut = null; return openPanel(null); }
  if (card) return openPanel(li.clients.find(c => String(c.id) === card.dataset.client));
  if (t.dataset.lf) { liLeadFilter = t.dataset.lf; return renderLintel(); }
  if (t.dataset.lclient) { liNewLead = li.leads.find(l => String(l.id) === t.dataset.lclient); liLinkOut = null; return openPanel(null); }
});
$('#liBody').addEventListener('change', async e => {
  const t = e.target;
  try {
    if (t.dataset.lstatus) { await invApi('/api/lintel/lead/save', { id: t.dataset.lstatus, status: t.value }); li.leads.find(l => String(l.id) === t.dataset.lstatus).status = t.value; toast('Suivi enregistré'); }
    if (t.dataset.lnotes) { await invApi('/api/lintel/lead/save', { id: t.dataset.lnotes, notes: t.value }); li.leads.find(l => String(l.id) === t.dataset.lnotes).notes = t.value; toast('Note enregistrée'); }
  } catch {}
});
// Grande fenêtre d'un client.
$('#liPanel').addEventListener('click', async e => {
  const t = e.target;
  if (t.id === 'liPClose') return $('#liPanel').close();
  if (t.dataset.pt) { liPTab = t.dataset.pt; liLinkOut = null; liPreview.logo = undefined; renderPanel(); return; }
  if (t.dataset.pws) { liPWs = t.dataset.pws; liMembers = liMemberCache[liPWs] || null; liLinkOut = null; liPreview.logo = undefined; renderPanel(); return; }
  if (t.id === 'liCopy') { try { await navigator.clipboard.writeText(liLinkOut.msg); toast('Message copié'); } catch {} return; }
  if (t.dataset.addm) {
    const f = $('#liClientForm'), d = new Date((f.paid_until.value || liToday()) + 'T12:00:00');
    d.setMonth(d.getMonth() + Number(t.dataset.addm)); f.paid_until.value = d.toISOString().slice(0, 10); return;
  }
  if (t.dataset.mdel) {
    if (!await uiOk(`Retirer l'accès de ${t.dataset.email} à cet espace ? (le compte n'est pas supprimé)`)) return;
    try { await invApi('/api/lintel/member/set', { ws: liPWs, member: t.dataset.mdel }); toast('Accès retiré'); liMembers = null; renderPanel(); } catch {}
    return;
  }
  if (t.id === 'liModsAll' || t.id === 'liModsBase') { document.querySelectorAll('#liPanel [data-mod]').forEach(x => { x.checked = t.id === 'liModsAll' || DEFAULT_MODULES.includes(x.dataset.mod); }); return; }
  if (t.id === 'liModsSave') {
    const mods = [...document.querySelectorAll('#liPanel [data-mod]')].filter(x => x.checked).map(x => x.dataset.mod), w = wsOf(liPWs);
    try { await invApi('/api/lintel/settings', { ws: liPWs, modules: mods.length === MODULES.length ? null : mods, branding: w.branding || {}, name: w.name }); toast('Menus enregistrés'); await loadLintel(); } catch {}
    return;
  }
  if (t.id === 'liSupport') {
    const ws = liPWs || liSel.workspace_id;
    // Nouvel onglet : le planning de ce client, ouvert en dépannage (Lintel reste ouvert ici).
    try { localStorage.setItem('supportReq', JSON.stringify({ ws, at: Date.now() })); } catch {}
    window.open(clientUrl((wsOf(ws) || {}).slug) + '#support=' + encodeURIComponent(ws), '_blank');
  }
});
$('#liPanel').addEventListener('change', async e => {
  const t = e.target;
  if (t.dataset.mrole) { try { await invApi('/api/lintel/member/set', { ws: liPWs, member: t.dataset.mrole, role: t.value }); toast('Rôle changé'); } catch {} return; }
  if ($('#liLook') && t.form && t.form.id === 'liLook') {
    if (t.name === 'logo' && t.files[0]) { try { liPreview.logo = await shrinkLogo(t.files[0]); } catch (err) { toast(err.message); t.value = ''; } }
    if (t.name === 'nologo') liPreview.logo = t.checked ? '' : undefined;
    liPreview();
  }
});
$('#liPanel').addEventListener('input', e => {
  const t = e.target, f = t.form;
  if (f && f.id === 'liLook') liPreview();
  // Nouveau client : l'adresse suit le nom de l'entreprise, tant qu'on ne l'a pas changée soi-même.
  if (f && f.id === 'liClientForm' && f.slug) { if (t.name === 'slug') f.slug.dataset.touched = '1'; else if (t.name === 'company' && !f.slug.dataset.touched) f.slug.value = slugify(t.value); }
});
$('#liPanel').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target;
  if (f.id === 'liClientForm') {
    const client = Object.fromEntries(new FormData(f));
    try {
      if (liSel) { await invApi('/api/lintel/client/save', { id: liSel.id, client }); toast('Client enregistré'); }
      else {
        const r = await invApi('/api/lintel/client/create', { leadId: liNewLead ? liNewLead.id : null, client: { company: client.company, contactName: client.contact_name, email: client.contact_email, phone: client.phone, sector: client.sector,
          plan: client.plan, monthlyPrice: client.monthly_price, sites: client.sites, setupPrice: client.setup_price, status: client.status, paidUntil: client.paid_until, notes: client.notes, slug: client.slug, modules: DEFAULT_MODULES } });
        liLinkOut = { ...r, company: client.company }; liNewLead = null; renderPanel();
      }
      await loadLintel();
    } catch {}
  }
  if (f.id === 'liInvite') {
    try { const r = await invApi('/api/lintel/client/link', { id: liSel.id, ws: liPWs, slug: (wsOf(liSel.workspace_id) || {}).slug, email: f.email.value, role: f.role.value }); liLinkOut = { ...r, company: liSel.company }; liMembers = null; renderPanel(); } catch {}
  }
  if (f.id === 'liSlugForm') {
    try { await invApi('/api/lintel/slug', { ws: liPWs, slug: f.slug.value }); toast('Adresse enregistrée'); await loadLintel(); } catch {}
    return;
  }
  if (f.id === 'liLook') {
    const w = wsOf(liPWs) || {}, br = w.branding || {};
    const logo = liPreview.logo !== undefined ? liPreview.logo : br.logo || '';
    try { await invApi('/api/lintel/settings', { ws: liPWs, modules: w.modules || null, branding: { name: f.name.value.trim(), logo, color: f.nocolor.checked ? '' : f.color.value }, name: w.name }); liPreview.logo = undefined; toast('Apparence enregistrée'); await loadLintel(); } catch {}
  }
});
// Dépannage : revenir à son propre outil, puis à Lintel.
$('#supportBack').onclick = async () => { try { await api('/api/lintel/support/leave', {}); } catch {} location.href = lintelUrl(); };

// ----- Petites fenêtres de l'outil (à la place des fenêtres du navigateur en haut de l'écran) -----
// uiDialog({ title, text, input: { value, placeholder }, colors: { list, value }, ok, danger, extra: { label, value } })
//   → null (Annuler) | { action: 'ok' | extra.value, value, color }
function uiDialog(o) {
  return new Promise(done => {
    let d = $('#uiDlg');
    if (!d) { d = document.createElement('dialog'); d.id = 'uiDlg'; d.className = 'ui-dlg'; document.body.appendChild(d); }
    d.innerHTML = `<form method="dialog" class="ui-form">
      <h3>${esc(o.title || '')}</h3>${o.text ? `<p class="muted">${esc(o.text)}</p>` : ''}
      ${o.input ? `<input class="ui-in" maxlength="${o.input.max || 80}" value="${esc(o.input.value || '')}" placeholder="${esc(o.input.placeholder || '')}">` : ''}
      ${o.colors ? `<div class="ui-colors">${o.colors.list.map(c => `<button type="button" class="ui-color ${c === o.colors.value ? 'on' : ''}" data-c="${c}" style="--c:${c}" aria-label="Couleur"></button>`).join('')}</div>` : ''}
      <div class="ui-row">${o.extra ? `<button type="button" class="ghost danger ui-extra">${esc(o.extra.label)}</button>` : ''}<span style="flex:1"></span>
        <button type="button" class="ghost ui-cancel">Annuler</button><button class="${o.danger ? 'danger' : 'primary'} ui-ok">${esc(o.ok || 'OK')}</button></div></form>`;
    let color = o.colors ? o.colors.value : null, finished = false;
    const end = r => { if (finished) return; finished = true; d.close(); done(r); };
    const inp = d.querySelector('.ui-in');
    d.querySelector('.ui-cancel').onclick = () => end(null);
    d.querySelectorAll('.ui-color').forEach(b => b.onclick = () => { color = b.dataset.c; d.querySelectorAll('.ui-color').forEach(x => x.classList.toggle('on', x === b)); });
    if (o.extra) d.querySelector('.ui-extra').onclick = () => end({ action: o.extra.value, value: inp ? inp.value.trim() : '', color });
    d.querySelector('form').onsubmit = e => { e.preventDefault(); if (inp && !inp.value.trim() && !(o.input && o.input.optional)) return inp.focus(); end({ action: 'ok', value: inp ? inp.value.trim() : '', color }); };
    d.oncancel = e => { e.preventDefault(); end(null); };
    d.showModal();
    if (inp) { inp.focus(); inp.select(); } else d.querySelector('.ui-ok').focus();
  });
}
const uiAsk = async (title, value, placeholder) => { const r = await uiDialog({ title, input: { value, placeholder }, ok: 'OK' }); return r ? r.value : ''; };
const uiConfirm = async (title, text, ok = 'Supprimer') => !!(await uiDialog({ title, text, ok, danger: true }));
// À la place de confirm( ) : la question (jusqu'au « ? ») en titre, la suite en petit ; bouton rouge pour supprimer / retirer.
const UI_VERBS = ['Supprimer', 'Retirer', 'Vider', 'Enlever', 'Effacer', 'Remplacer', 'Restaurer', 'Publier', 'Marquer', 'Régénérer', 'Installer', 'Rouvrir', 'Revenir', 'Annuler', 'Faire', 'Enregistrer', 'Changer'];
async function uiOk(msg) {
  msg = String(msg || '');
  const i = msg.indexOf('?'), title = i > 0 ? msg.slice(0, i + 1) : msg, text = i > 0 ? msg.slice(i + 1).trim() : '';
  const verb = UI_VERBS.find(v => title.startsWith(v)), danger = /^(Supprimer|Retirer|Vider|Enlever|Effacer)/.test(title);
  return !!(await uiDialog({ title, text, ok: verb === 'Annuler' ? 'Oui, annuler' : verb || 'OK', danger }));
}
// À la place de prompt( ) : renvoie le texte tapé, ou null si on annule.
async function uiPrompt(msg, value = '') {
  const r = await uiDialog({ title: String(msg || ''), input: { value, max: 2000 }, ok: 'OK' });
  return r ? r.value : null;
}

// ----- Photos : dossiers (créés par les chefs), photos ajoutées par toute l'équipe -----
let phFolder = null, ph = null, phIdx = 0;
async function loadPhotos() {
  try { ph = await getApi('/api/photos', phFolder ? { folder: phFolder } : {}); } catch (e) { $('#phBody').innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  if (phFolder && !ph.folders.some(f => f.id === phFolder)) { phFolder = null; return loadPhotos(); }
  renderPhotos();
}
const phDate = d => new Date(d).toLocaleDateString('fr-BE', { day: 'numeric', month: 'long', year: 'numeric' });
function renderPhotos() {
  if (!ph) return;
  const f = phFolder && ph.folders.find(x => x.id === phFolder);
  $('#phBack').hidden = !f; $('#phTitle').textContent = f ? f.name : 'Dossiers';
  $('#phNewFolder').hidden = !!f || !ph.admin;
  $('#phAddBtn').hidden = !f; $('#phRename').hidden = !f || !ph.admin; $('#phDelFolder').hidden = !f || !ph.admin;
  if (!f) {
    $('#phBody').innerHTML = ph.folders.length ? `<div class="ph-folders">${ph.folders.map(x => `<button class="ph-folder" data-folder="${x.id}">
        <span class="ph-cover">${x.cover ? `<img src="${esc(x.cover)}" alt="" loading="lazy">` : '<span>📁</span>'}</span>
        <b>${esc(x.name)}</b><small>${x.count} photo${x.count > 1 ? 's' : ''}</small></button>`).join('')}</div>`
      : `<div class="card hrx-empty"><span>📷</span><p>Pas encore de dossier.</p><p class="muted">${ph.admin ? 'Crée un premier dossier (ex. « Dégâts », « Travaux », « Objets trouvés »), puis ajoute des photos dedans.' : 'Les chefs n\'ont pas encore créé de dossier.'}</p></div>`;
    return;
  }
  $('#phBody').innerHTML = ph.photos.length ? `<div class="ph-grid">${ph.photos.map((p, i) => `<button class="ph-thumb" data-i="${i}" title="${esc(p.commentPro || p.comment || (personLabel(p.by) + ' · ' + phDate(p.at)))}"><img src="${esc(p.thumb)}" alt="" loading="lazy">${p.comment ? '<i class="ph-has">💬</i>' : ''}</button>`).join('')}</div>`
    : '<div class="card hrx-empty ph-drop"><span>📷</span><p>Ce dossier est vide.</p><p class="muted">Appuie sur « Ajouter des photos » ou glisse des photos ici.</p></div>';
}
// Photo réduite (bord le plus long : max px) en JPEG, dans le bon sens.
function phShrink(file, max, quality) {
  return new Promise((ok, ko) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), cv = document.createElement('canvas');
      cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); URL.revokeObjectURL(url);
      ok({ data: cv.toDataURL('image/jpeg', quality).split(',')[1], w: cv.width, h: cv.height });
    };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error(`${file.name} : image illisible`)); };
    img.src = url;
  });
}
async function phUpload(files, comment = '') {
  files = [...files].filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic)$/i.test(f.name));
  if (!files.length || !phFolder) return;
  let done = 0, pro = '';
  const folder = (ph.folders.find(x => x.id === phFolder) || {}).name || '';
  if (comment) { toast('Mise au propre du commentaire…'); try { pro = (await invApi('/api/photos/pro', { folder, comment })).pro || ''; } catch {} }
  for (const [k, file] of files.entries()) {
    toast(`Envoi de la photo ${k + 1}/${files.length}…`);
    try {
      const full = await phShrink(file, 1920, .82), thumb = await phShrink(file, 480, .7);
      await invApi('/api/photos/upload', { folderId: phFolder, data: full.data, thumb: thumb.data, w: full.w, h: full.h, comment, pro });
      done++;
    } catch (e) { toast(e.message); }
  }
  if (done) toast(`${done} photo${done > 1 ? 's' : ''} ajoutée${done > 1 ? 's' : ''}`);
  loadPhotos();
}
function phShow(i) {
  const p = ph.photos[i]; if (!p) return;
  phIdx = i;
  $('#phImg').src = p.url; $('#phOpenFull').href = p.url;
  $('#phMeta').textContent = `Ajoutée par ${personLabel(p.by) || '—'} le ${phDate(p.at)} · ${i + 1}/${ph.photos.length}`;
  $('#phDel').hidden = !ph.admin;
  phCommentShow(p, false);
  $('#phPrev').hidden = i === 0; $('#phNext').hidden = i === ph.photos.length - 1;
  $('#phView').hidden = false;
}
$('#photosOpen').addEventListener('click', () => { phDock(false); go('photos'); loadPhotos(); });
// Mon espace › Photos : les dossiers et photos s'affichent dans l'onglet (mêmes éléments que la page Photos, déplacés).
function phDock(inMe) {
  const host = inMe ? $('#meBody') : document.querySelector('.page[data-page="photos"]'), top = document.querySelector('.ph-top'), body = $('#phBody');
  if (top.parentElement !== host) host.appendChild(top);
  if (body.parentElement !== host) host.appendChild(body);
}
$('#phBack').onclick = () => { phFolder = null; renderPhotos(); loadPhotos(); };
$('#phBody').addEventListener('click', e => {
  const f = e.target.closest('[data-folder]'); if (f) { phFolder = Number(f.dataset.folder); ph.photos = []; renderPhotos(); return loadPhotos(); }
  const t = e.target.closest('[data-i]'); if (t) phShow(Number(t.dataset.i));
});
$('#phNewFolder').onclick = async () => {
  const name = await uiAsk('Nouveau dossier', '', 'ex. Dégâts, Travaux, Objets trouvés'); if (!name) return;
  try { await invApi('/api/photos/folder', { name }); toast('Dossier créé'); loadPhotos(); } catch {}
};
$('#phRename').onclick = async () => {
  const f = ph.folders.find(x => x.id === phFolder), name = await uiAsk('Renommer le dossier', f ? f.name : ''); if (!name) return;
  try { await invApi('/api/photos/folder', { id: phFolder, name }); toast('Dossier renommé'); loadPhotos(); } catch {}
};
$('#phDelFolder').onclick = async () => {
  if (!(await uiConfirm('Supprimer ce dossier ?', 'Seulement s\'il est vide : les photos ne sont jamais effacées avec le dossier.'))) return;
  try { await invApi('/api/photos/folder/delete', { id: phFolder }); phFolder = null; toast('Dossier supprimé'); loadPhotos(); } catch {}
};
// Avant l'envoi : un commentaire facultatif (le même pour toutes les photos choisies).
let phPending = null;
function phAsk(files) {
  files = [...files].filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic)$/i.test(f.name));
  if (!files.length || !phFolder) return;
  phPending = files;
  $('#phSendTitle').textContent = files.length > 1 ? `Ajouter ${files.length} photos` : 'Ajouter une photo';
  $('#phSendText').value = ''; $('#phSendDlg').showModal(); $('#phSendText').focus();
}
$('#phSendCancel').onclick = () => { phPending = null; $('#phSendDlg').close(); };
$('#phSendForm').onsubmit = e => { e.preventDefault(); const files = phPending, text = $('#phSendText').value.trim(); phPending = null; $('#phSendDlg').close(); phUpload(files, text); };
$('#phInput').addEventListener('change', e => { phAsk(e.target.files); e.target.value = ''; });
// Glisser-déposer des photos sur la page d'un dossier.
const phPage = document.querySelector('.page[data-page="photos"]');
phPage.addEventListener('dragover', e => { if (phFolder && e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); phPage.classList.add('ph-over'); } });
phPage.addEventListener('dragleave', e => { if (!phPage.contains(e.relatedTarget)) phPage.classList.remove('ph-over'); });
phPage.addEventListener('drop', e => { if (!phFolder) return; e.preventDefault(); phPage.classList.remove('ph-over'); phAsk(e.dataTransfer.files); });
// Grande photo.
$('#phClose').onclick = () => { $('#phView').hidden = true; $('#phImg').removeAttribute('src'); };
$('#phPrev').onclick = () => phShow(phIdx - 1);
$('#phNext').onclick = () => phShow(phIdx + 1);
$('#phView').addEventListener('click', e => { if (e.target.id === 'phView') $('#phClose').click(); });
document.addEventListener('keydown', e => {
  if ($('#phView').hidden || /^(TEXTAREA|INPUT)$/.test((document.activeElement || {}).tagName)) return;
  if (e.key === 'Escape') $('#phClose').click(); else if (e.key === 'ArrowLeft' && phIdx > 0) phShow(phIdx - 1); else if (e.key === 'ArrowRight' && phIdx < ph.photos.length - 1) phShow(phIdx + 1);
});
// Glisser du doigt à gauche / à droite sur téléphone.
let phX = null;
$('#phView').addEventListener('touchstart', e => { phX = e.touches[0].clientX; }, { passive: true });
$('#phView').addEventListener('touchend', e => { if (phX == null) return; const d = e.changedTouches[0].clientX - phX; phX = null; if (d > 60 && phIdx > 0) phShow(phIdx - 1); else if (d < -60 && phIdx < ph.photos.length - 1) phShow(phIdx + 1); });
// Commentaire sur la grande photo : texte remis au propre (« Mon texte » montre l'original), modifiable par son auteur ou un chef.
let phOrig = false;
function phCommentShow(p, edit) {
  const can = ph.admin || p.by === ph.me, el = $('#phComment');
  if (edit) {
    el.innerHTML = `<textarea id="phCText" rows="2" maxlength="1000" placeholder="Commentaire (ex. barrière abîmée entrée Delhaize)">${esc(p.comment)}</textarea>
      <div class="row"><button class="ghost" id="phCCancel">Annuler</button><button id="phCRaw">Enregistrer tel quel</button><button class="primary" id="phCPro">Enregistrer et mettre au propre</button></div>`;
    $('#phCText').focus(); return;
  }
  const shown = p.commentPro && !phOrig ? p.commentPro : p.comment;
  el.innerHTML = (shown ? `<p>${esc(shown)}</p>${p.commentPro && p.commentPro !== p.comment ? `<button class="link" id="phCOrig">${phOrig ? 'Texte remis au propre' : 'Mon texte'}</button>` : ''}` : '')
    + (can ? `<button class="link" id="phCEdit">${p.comment ? '✎ Modifier le commentaire' : '💬 Ajouter un commentaire'}</button>` : '');
}
$('#phComment').addEventListener('click', async e => {
  const p = ph.photos[phIdx]; if (!p) return;
  if (e.target.id === 'phCOrig') { phOrig = !phOrig; return phCommentShow(p, false); }
  if (e.target.id === 'phCEdit') return phCommentShow(p, true);
  if (e.target.id === 'phCCancel') return phCommentShow(p, false);
  if (e.target.id === 'phCRaw' || e.target.id === 'phCPro') {
    const comment = $('#phCText').value.trim(), raw = e.target.id === 'phCRaw';
    e.target.disabled = true; if (!raw) e.target.textContent = 'Mise au propre…';
    try {
      const r = await invApi('/api/photos/comment', { id: p.id, comment, raw, folder: (ph.folders.find(x => x.id === phFolder) || {}).name || '' });
      p.comment = comment; p.commentPro = r.pro || '';
      if (r.error) toast('Commentaire enregistré, mise au propre impossible : ' + r.error); else toast('Commentaire enregistré');
      phOrig = false; phCommentShow(p, false); renderPhotos();
    } catch { e.target.disabled = false; }
  }
});
$('#phDel').onclick = async () => {
  const p = ph.photos[phIdx]; if (!p || !(await uiConfirm('Supprimer cette photo ?', 'Elle sera effacée pour tout le monde.'))) return;
  try { await invApi('/api/photos/delete', { id: p.id }); $('#phClose').click(); toast('Photo supprimée'); loadPhotos(); } catch {}
};

// ----- Note (comme OneNote) : carnets → sections (onglets de couleur) → pages ; réservé aux chefs, enregistrement automatique -----
const NT_COLORS = ['#22e58a', '#7aa2ff', '#ffb547', '#ff7a90', '#b98cff', '#3fd0d4', '#f4d03f', '#9aa197'];
let nt = null, ntBook = null, ntSection = null, ntPageId = null, ntDirty = false, ntTimer = null, ntSaving = null, ntSearchRes = null;
const ntStore = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem('nt.' + k) || 'null'); localStorage.setItem('nt.' + k, JSON.stringify(v)); } catch { return null; } };
// Nettoyage du contenu (seulement la mise en forme permise) : à l'affichage et avant l'enregistrement.
const NT_TAGS = new Set(['P', 'DIV', 'BR', 'H2', 'H3', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'SPAN', 'FONT', 'UL', 'OL', 'LI', 'IMG', 'A', 'BLOCKQUOTE']);
function ntClean(html, keepSrc) {
  const doc = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html'), root = doc.body.firstChild;
  const walk = el => {
    for (const c of [...el.children]) {
      if (!NT_TAGS.has(c.tagName)) { if (/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED)$/.test(c.tagName)) c.remove(); else { walk(c); c.replaceWith(...c.childNodes); } continue; }
      for (const a of [...c.attributes]) {
        const n = a.name, v = a.value;
        const ok = (n === 'style' && /^[\s\w#(),.%:;-]*$/.test(v) && !/url|expression/i.test(v)) || (n === 'data-done' && c.tagName === 'LI') || (n === 'class' && /^nt-todo$/.test(v))
          || (n === 'data-path' && c.tagName === 'IMG' && /^\d+\/[\w-]+\.jpg$/.test(v)) || (n === 'color' && c.tagName === 'FONT') || (n === 'href' && c.tagName === 'A' && /^(https?:|mailto:)/i.test(v))
          || (n === 'src' && keepSrc && c.tagName === 'IMG');
        if (!ok) c.removeAttribute(n);
      }
      if (c.tagName === 'A') { c.setAttribute('target', '_blank'); c.setAttribute('rel', 'noopener'); }
      if (c.tagName === 'IMG' && !c.getAttribute('data-path')) { c.remove(); continue; }
      walk(c);
    }
  };
  walk(root);
  return root.innerHTML;
}
async function loadNotes(keep) {
  try { nt = await getApi('/api/notes', {}); } catch (e) { $('#ntEmpty').hidden = false; $('#ntEmpty').innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  if (!keep) { ntBook = ntStore('book'); ntSection = ntStore('section'); ntPageId = ntStore('page'); }
  if (!nt.books.some(b => b.id === ntBook)) ntBook = nt.books[0] ? nt.books[0].id : null;
  const secs = nt.sections.filter(s => s.book_id === ntBook);
  if (!secs.some(s => s.id === ntSection)) ntSection = secs[0] ? secs[0].id : null;
  const pages = nt.pages.filter(p => p.section_id === ntSection);
  if (!pages.some(p => p.id === ntPageId)) ntPageId = pages[0] ? pages[0].id : null;
  renderNotes();
  if (!keep) openNotePage(ntPageId);
}
function renderNotes() {
  if (!nt) return;
  const book = nt.books.find(b => b.id === ntBook);
  $('#ntBook').innerHTML = nt.books.map(b => `<option value="${b.id}" ${b.id === ntBook ? 'selected' : ''}>${esc(b.name)}</option>`).join('') || '<option value="">Aucun carnet</option>';
  $('#ntBookDot').style.background = book ? book.color : 'transparent';
  $('#ntBookEdit').hidden = !book;
  const secs = nt.sections.filter(s => s.book_id === ntBook);
  $('#ntTabs').innerHTML = book ? secs.map(s => `<button class="nt-tab ${s.id === ntSection ? 'on' : ''}" data-sec="${s.id}" style="--c:${esc(s.color)}">${esc(s.name)}${s.id === ntSection ? '<i class="nt-tab-edit" title="Renommer, couleur, supprimer">⋯</i>' : ''}</button>`).join('') + '<button class="nt-tab nt-tab-add" id="ntNewSec" title="Nouvelle section">+ Section</button>' : '';
  const pages = nt.pages.filter(p => p.section_id === ntSection);
  const sec = secs.find(s => s.id === ntSection);
  $('#ntPageList').innerHTML = ntSearchRes
    ? `<p class="nt-res-h">${ntSearchRes.length} résultat${ntSearchRes.length > 1 ? 's' : ''}</p>` + ntSearchRes.map(r => `<button class="nt-pi" data-goto="${r.id}"><b>${esc(r.title || 'Sans titre')}</b><small>${esc(r.snippet)}</small></button>`).join('')
    : pages.map(p => `<button class="nt-pi ${p.id === ntPageId ? 'on' : ''}" data-page="${p.id}"><b>${esc(p.title || 'Sans titre')}</b><small>${new Date(p.updated_at).toLocaleDateString('fr-BE', { day: 'numeric', month: 'short' })}</small></button>`).join('');
  $('#ntNewPage').hidden = !sec || !!ntSearchRes;
  if (sec) $('.nt-pages').style.setProperty('--c', sec.color);
  // Écrans vides
  const empty = !book ? ['📓', 'Pas encore de carnet', 'Crée ton premier carnet (ex. « Westland », « Réunions », « Procédures »).', 'ntEmptyBook', '+ Créer un carnet']
    : !sec ? ['📑', 'Ce carnet est vide', 'Ajoute une section (un onglet de couleur), par exemple « Réunions » ou « Consignes ».', 'ntEmptySec', '+ Créer une section']
    : !pages.length && !ntSearchRes ? ['📝', 'Pas encore de page', 'Ajoute une page dans cette section.', 'ntEmptyPage', '+ Nouvelle page'] : null;
  $('#ntEmpty').hidden = !empty; $('#ntPage').hidden = !!empty || !ntPageId;
  if (empty) $('#ntEmpty').innerHTML = `<div class="card hrx-empty"><span>${empty[0]}</span><p>${empty[1]}</p><p class="muted">${empty[2]}</p><button class="primary" id="${empty[3]}">${empty[4]}</button></div>`;
  $('#ntMain').classList.toggle('nt-open', !!ntPageId && !empty);
}
async function openNotePage(id) {
  await ntFlush();
  ntPageId = id; ntStore('book', ntBook); ntStore('section', ntSection); ntStore('page', id);
  renderNotes();
  if (!id) return;
  $('#ntEditor').innerHTML = '<p class="muted">Chargement…</p>'; $('#ntEditor').contentEditable = 'false';
  try {
    const r = await getApi('/api/notes/page', { id });
    if (ntPageId !== id) return;
    $('#ntTitle').value = r.page.title || '';
    const ed = $('#ntEditor');
    ed.innerHTML = ntClean(r.page.html || '');
    ed.querySelectorAll('img[data-path]').forEach(img => { img.src = r.urls[img.dataset.path] || ''; });
    ed.contentEditable = 'true';
    ntMeta(r.page);
    if (!r.page.title) $('#ntTitle').focus();
  } catch (e) { $('#ntEditor').innerHTML = `<p class="muted">${esc(e.message)}</p>`; }
}
function ntMeta(p) { $('#ntMeta').textContent = p ? `Modifiée le ${new Date(p.updated_at).toLocaleString('fr-BE', { dateStyle: 'long', timeStyle: 'short' })}${p.updated_by ? ' · ' + personLabel(p.updated_by) : ''}` : ''; }
// Enregistrement automatique (0,8 s après la dernière frappe).
function ntChanged() { ntDirty = true; $('#ntMeta').textContent = 'Modifications…'; clearTimeout(ntTimer); ntTimer = setTimeout(ntFlush, 800); }
async function ntFlush() {
  clearTimeout(ntTimer);
  if (ntSaving) await ntSaving;
  if (!ntDirty || !ntPageId) return;
  ntDirty = false;
  const html = ntClean($('#ntEditor').innerHTML), title = $('#ntTitle').value.trim(), id = ntPageId;
  ntSaving = invApi('/api/notes/page', { id, title, html }).then(r => {
    const i = nt.pages.findIndex(p => p.id === id); if (i >= 0) nt.pages[i] = { ...nt.pages[i], ...r.page };
    if (id === ntPageId) { ntMeta(r.page); $('#ntMeta').textContent = 'Enregistré ✓ · ' + $('#ntMeta').textContent; }
    const it = document.querySelector(`.nt-pi[data-page="${id}"] b`); if (it) it.textContent = r.page.title || 'Sans titre';
  }).catch(() => { ntDirty = true; }).finally(() => { ntSaving = null; });
  await ntSaving;
}
window.addEventListener('beforeunload', e => { if (ntDirty) { ntFlush(); e.preventDefault(); } });
const ntPick = (title, def, placeholder) => uiAsk(title, def || '', placeholder);
async function ntNewBook() {
  const d = await uiDialog({ title: 'Nouveau carnet', input: { placeholder: 'ex. Westland, Réunions, Procédures' }, colors: { list: NT_COLORS, value: NT_COLORS[nt.books.length % NT_COLORS.length] }, ok: 'Créer' }); if (!d) return;
  const name = d.value;
  try { const r = await invApi('/api/notes/book', { name, color: d.color, position: nt.books.length }); ntBook = r.book.id; ntSection = null; ntPageId = null; await loadNotes(true); } catch {}
}
async function ntNewSection() {
  if (!ntBook) return;
  const n = nt.sections.filter(s => s.book_id === ntBook).length;
  const d = await uiDialog({ title: 'Nouvelle section', input: { placeholder: 'ex. Réunions, Consignes' }, colors: { list: NT_COLORS, value: NT_COLORS[(n + 1) % NT_COLORS.length] }, ok: 'Créer' }); if (!d) return;
  const name = d.value;
  try { const r = await invApi('/api/notes/section', { bookId: ntBook, name, color: d.color, position: n }); ntSection = r.section.id; ntPageId = null; await loadNotes(true); } catch {}
}
async function ntNewPage() {
  if (!ntSection) return;
  await ntFlush();
  const n = nt.pages.filter(p => p.section_id === ntSection).length;
  try { const r = await invApi('/api/notes/page', { sectionId: ntSection, title: '', html: '', position: n }); nt.pages.push(r.page); await openNotePage(r.page.id); $('#ntTitle').focus(); } catch {}
}
// Images : réduites (1600 px), envoyées, puis placées dans la page à l'endroit du curseur.
async function ntImages(files) {
  files = [...files].filter(f => /^image\//.test(f.type)); if (!files.length || !ntPageId) return;
  $('#ntEditor').focus();
  for (const f of files) {
    try {
      toast('Ajout de l\'image…');
      const img = await phShrink(f, 1600, .85);
      const r = await invApi('/api/notes/image', { pageId: ntPageId, data: img.data });
      document.execCommand('insertHTML', false, `<img data-path="${esc(r.path)}" src="${esc(r.url)}" alt=""><br>`);
      ntChanged();
    } catch (e) { toast(e.message); }
  }
}
$('#notesOpen').addEventListener('click', () => { go('notes'); loadNotes(); });
$('#ntBook').addEventListener('change', async e => { await ntFlush(); ntBook = Number(e.target.value); ntSection = null; ntPageId = null; ntSearchRes = null; await loadNotes(true); const p = nt.pages.find(x => x.section_id === ntSection); if (p) openNotePage(p.id); });
$('#ntNewBook').onclick = ntNewBook;
$('#ntBookEdit').onclick = async () => {
  const b = nt.books.find(x => x.id === ntBook); if (!b) return;
  const r = await uiDialog({ title: 'Carnet', input: { value: b.name }, colors: { list: NT_COLORS, value: b.color }, ok: 'Enregistrer', extra: { label: 'Supprimer le carnet', value: 'delete' } }); if (!r) return;
  try {
    if (r.action === 'delete') { if (!(await uiConfirm(`Supprimer le carnet « ${b.name} » ?`, 'Seulement s\'il est vide (sans section).'))) return; await invApi('/api/notes/book/delete', { id: b.id }); ntBook = null; }
    else await invApi('/api/notes/book', { id: b.id, name: r.value, color: r.color });
    await loadNotes(true);
  } catch {}
};
$('#ntTabs').addEventListener('click', async e => {
  if (e.target.closest('#ntNewSec')) return ntNewSection();
  const t = e.target.closest('[data-sec]'); if (!t) return;
  const id = Number(t.dataset.sec), s = nt.sections.find(x => x.id === id);
  if (e.target.classList.contains('nt-tab-edit')) {
    const r = await uiDialog({ title: 'Section', input: { value: s.name }, colors: { list: NT_COLORS, value: s.color }, ok: 'Enregistrer', extra: { label: 'Supprimer la section', value: 'delete' } }); if (!r) return;
    try {
      if (r.action === 'delete') { if (!(await uiConfirm(`Supprimer la section « ${s.name} » ?`, 'Seulement si elle est vide (sans page).'))) return; await invApi('/api/notes/section/delete', { id }); ntSection = null; }
      else await invApi('/api/notes/section', { id, name: r.value, color: r.color });
      await loadNotes(true);
    } catch {}
    return;
  }
  if (id === ntSection) return;
  await ntFlush(); ntSection = id; ntSearchRes = null; $('#ntSearch').value = '';
  const p = nt.pages.find(x => x.section_id === id); ntPageId = null; renderNotes(); openNotePage(p ? p.id : null);
});
$('#ntPageList').addEventListener('click', async e => {
  const p = e.target.closest('[data-page]'); if (p) return openNotePage(Number(p.dataset.page));
  const g = e.target.closest('[data-goto]'); if (!g) return;
  const page = nt.pages.find(x => x.id === Number(g.dataset.goto)); if (!page) return;
  const sec = nt.sections.find(s => s.id === page.section_id); ntBook = sec.book_id; ntSection = sec.id; ntSearchRes = null; $('#ntSearch').value = '';
  openNotePage(page.id);
});
$('#ntNewPage').onclick = ntNewPage;
$('#ntEmpty').addEventListener('click', e => { if (e.target.id === 'ntEmptyBook') ntNewBook(); if (e.target.id === 'ntEmptySec') ntNewSection(); if (e.target.id === 'ntEmptyPage') ntNewPage(); });
$('#ntBack').onclick = async () => { await ntFlush(); $('#ntMain').classList.remove('nt-open'); };
$('#ntDelPage').onclick = async () => {
  const p = nt.pages.find(x => x.id === ntPageId); if (!p || !(await uiConfirm(`Supprimer la page « ${p.title || 'Sans titre'} » ?`, 'Elle sera effacée.'))) return;
  ntDirty = false; clearTimeout(ntTimer);
  try { await invApi('/api/notes/page/delete', { id: p.id }); nt.pages = nt.pages.filter(x => x.id !== p.id); const next = nt.pages.find(x => x.section_id === ntSection); ntPageId = null; openNotePage(next ? next.id : null); toast('Page supprimée'); } catch {}
};
// Recherche dans toutes les notes
let ntQ = null;
$('#ntSearch').addEventListener('input', e => {
  clearTimeout(ntQ); const q = e.target.value.trim();
  if (!q) { ntSearchRes = null; return renderNotes(); }
  ntQ = setTimeout(async () => { try { ntSearchRes = (await getApi('/api/notes/search', { q })).results; renderNotes(); } catch {} }, 300);
});
// Éditeur
$('#ntTitle').addEventListener('input', ntChanged);
$('#ntTitle').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('#ntEditor').focus(); } });
const ed = () => $('#ntEditor');
ed().addEventListener('input', () => {
  ed().querySelectorAll('.nt-todo > li:not([data-done])').forEach(li => li.setAttribute('data-done', '0'));
  ntChanged();
});
ed().addEventListener('click', e => {
  const li = e.target.closest('.nt-todo > li');
  if (li && e.offsetX < 26) { li.setAttribute('data-done', li.getAttribute('data-done') === '1' ? '0' : '1'); ntChanged(); }
});
ed().addEventListener('paste', e => {
  const files = [...(e.clipboardData && e.clipboardData.files || [])];
  if (files.length) { e.preventDefault(); return ntImages(files); }
  // Texte collé : sans la mise en forme d'ailleurs (polices, tailles…), mais en gardant les paragraphes.
  const html = e.clipboardData && e.clipboardData.getData('text/html');
  if (html) { e.preventDefault(); document.execCommand('insertHTML', false, ntClean(html).replace(/ style="[^"]*"/g, '')); }
});
ed().addEventListener('dragover', e => { if ([...(e.dataTransfer && e.dataTransfer.types || [])].includes('Files')) e.preventDefault(); });
ed().addEventListener('drop', e => { const f = [...(e.dataTransfer && e.dataTransfer.files || [])]; if (f.length) { e.preventDefault(); ntImages(f); } });
$('#ntImgIn').addEventListener('change', e => { ntImages(e.target.files); e.target.value = ''; });
$('#ntTools').addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); }); // garde la sélection dans la page
$('#ntTools').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  document.execCommand('styleWithCSS', false, true);
  if (b.dataset.cmd) document.execCommand(b.dataset.cmd);
  else if (b.dataset.color) document.execCommand('foreColor', false, b.dataset.color);
  else if (b.dataset.mark) document.execCommand('hiliteColor', false, b.dataset.mark);
  else if (b.id === 'ntTodo') {
    document.execCommand('insertUnorderedList');
    const sel = getSelection(), ul = sel.anchorNode && (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement).closest('ul');
    if (ul && ed().contains(ul)) { ul.classList.add('nt-todo'); ul.querySelectorAll(':scope > li').forEach(li => li.hasAttribute('data-done') || li.setAttribute('data-done', '0')); }
  } else return;
  ntChanged();
});
$('#ntBlock').addEventListener('change', e => { ed().focus(); document.execCommand('formatBlock', false, e.target.value); ntChanged(); });
document.addEventListener('selectionchange', () => {
  const s = getSelection(); if (!s.anchorNode || !ed().contains(s.anchorNode)) return;
  const el = (s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement).closest('h2,h3,p,div,li');
  $('#ntBlock').value = el && /^H[23]$/.test(el.tagName) ? el.tagName.toLowerCase() : 'p';
});

// ----- Demandes des employés (congé, RTT, récup) : envoyées depuis Mon espace, acceptées ou refusées par un chef -----
const REQ_KIND = { CONGE: 'Congé', RTT: 'RTT', RECUP: 'Récup' };
const REQ_STATUS = { pending: ['En attente', 'wait'], accepted: ['Acceptée', 'ok'], refused: ['Refusée', 'ko'], cancelled: ['Annulée', 'off'] };
const reqWhen = r => { const f = d => new Date(d + 'T12:00:00').toLocaleDateString('fr-BE', { weekday: 'short', day: 'numeric', month: 'short' }); return r.date_from === r.date_to ? f(r.date_from) : `${f(r.date_from)} → ${f(r.date_to)}`; };
const reqDays = r => Math.round((new Date(r.date_to) - new Date(r.date_from)) / 864e5) + 1;
let meReqKind = 'CONGE';
// Maladies signalées par l'employé (+ certificat).
function meSickHtml() {
  const t = data.me.today, min = new Date(new Date(t + 'T12:00:00').getTime() - 7 * 864e5).toISOString().slice(0, 10), list = data.me.sickReports || [];
  return `<div class="card me-req-form"><h3>Nouvelle demande</h3>
      ${meReqKinds()}
      <p class="me-sick-intro">Préviens ton chef dès que possible. Envoie aussi ton certificat (photo ou PDF) : maintenant, ou plus tard depuis cette page.</p>
      <div class="me-req-dates"><label>Du<input type="date" id="meSickFrom" min="${min}" value="${t}"></label><label>Au (dernier jour malade)<input type="date" id="meSickTo" min="${min}" value="${t}"></label></div>
      <label class="me-sick-file"><input type="file" id="meSickFile" accept="image/*,application/pdf" hidden><span class="btn" id="meSickFileBtn">📎 Joindre le certificat (facultatif)</span></label>
      <label class="me-req-com">Message pour ton chef (facultatif)<textarea id="meSickCom" rows="2" maxlength="500" placeholder="ex. grippe, je préviens dès que j'ai vu le médecin"></textarea></label>
      <button class="primary" id="meSickSend">Prévenir mon chef</button>
      <p class="hint">Ton chef est prévenu tout de suite (cloche 🔔) et met la maladie dans l'horaire.</p></div>
    <div class="card"><h3>Mes maladies signalées</h3>${list.length ? `<ul class="req-list">${list.map(r => `<li>
        <div><b>🤒 Maladie</b> · ${reqWhen(r)} <small>(${reqDays(r)} j)</small>${r.comment ? `<p class="muted">« ${esc(r.comment)} »</p>` : ''}
          <p>${r.cert_path ? `📎 <a href="#" data-sickfile="${r.id}">${esc(r.cert_name || 'certificat')}</a>` : '<span class="cert missing">⚠ certificat pas encore envoyé</span>'}</p></div>
        <div class="req-right"><span class="req-st ${r.status === 'handled' ? 'ok' : 'wait'}">${r.status === 'handled' ? 'Notée ✓' : 'Envoyée'}</span>
          ${r.cert_path ? '' : `<label class="btn primary">+ Certificat<input type="file" accept="image/*,application/pdf" hidden data-sickcert="${r.id}"></label>`}</div></li>`).join('')}</ul>` : '<p class="muted">Rien de signalé.</p>'}</div>`;
}
// Type de demande : 5 tuiles égales (icône + mot), sur une seule ligne même sur téléphone ; la choisie en vert doux.
const REQ_KIND_UI = [['CONGE', 'Congé', 'calendar'], ['RTT', 'RTT', 'clock'], ['RECUP', 'Récup', 'undo'], ['SICK', 'Malade', 'thermo'], ['SWAP', 'Échange', 'repeat']];
const meReqKinds = () => `<div class="req-kinds" role="radiogroup" aria-label="Type de demande">${REQ_KIND_UI.map(([k, l, ic]) => {
  const n = k === 'SWAP' ? swapForMe().length : 0;
  return `<button type="button" role="radio" aria-checked="${meReqKind === k}" data-rk="${k}" class="req-kind ${meReqKind === k ? 'on' : ''}"><svg class="i" aria-hidden="true"><use href="#i-${ic}"/></svg><span>${l}</span>${n ? `<i class="me-count" aria-label="${n} proposé${n > 1 ? 's' : ''}">${n}</i>` : ''}</button>`;
}).join('')}</div>`;
// Mon horaire un jour donné (« 08:00 – 16:00 », ou le congé), pour l'échange proposé.
const myShiftOn = date => { const c = meCell(date); return c === undefined ? null : c && c.w ? { w: c.w, s: c.s, label: niceTimes(c.w) } : { off: true, label: c ? (ME_OFF[c.o] || c.o) : 'pas de travail' }; };
// ----- Échange de shift (même jour) : proposer à un collègue ou à toute l'équipe, répondre, suivre -----
const SWAP_STATUS = { open: ['En attente du collègue', 'wait'], accepted: ['En attente du chef', 'wait'], approved: ['Validé ✓', 'ok'], refused: ['Refusé par le chef', 'ko'], declined: ['Refusé par le collègue', 'ko'], cancelled: ['Annulé', 'off'] };
const swapDay = d => new Date(d + 'T12:00:00').toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long' });
const swapName = id => (((data.config.employees || []).find(e => e.id === id) || {}).name || 'Un collègue').split(' ')[0];
// Propositions auxquelles je peux répondre (à moi, ou à toute l'équipe).
const swapForMe = () => !data || !data.me ? [] : (data.me.swaps || []).filter(r => r.status === 'open' && r.from_employee !== data.me.id && (!r.to_employee || r.to_employee === data.me.id) && r.swap_date >= data.me.today);
let swapOpts = null;
function meSwapHtml() {
  const me = data.me, t = me.today, forMe = swapForMe();
  const mine = (me.swaps || []).filter(r => r.from_employee === me.id || (r.to_employee === me.id && r.status !== 'open'));
  // Échange proposé : montré comme un échange (ce que tu fais ⇄ ce que tu ferais), avec le message du collègue.
  const offer = r => {
    const who = swapName(r.from_employee), mineDay = myShiftOn(r.swap_date), give = shiftKey({ s: String(r.from_shift || '').replace(/\s/g, '') });
    const side = (lbl, cls, txt) => `<div class="swo-side"><small>${lbl}</small><span class="swo-shift ${cls}">${esc(txt)}</span></div>`;
    return `<article class="card swo">
      <header class="swo-head"><i class="hrx-av ${hrAv(r.from_employee)}">${esc(initials(who))}</i>
        <div><h3>${esc(who)} te propose un échange</h3><p class="muted">${esc(swapDay(r.swap_date))}${r.to_employee ? '' : ' · proposé à toute l\'équipe'}</p></div></header>
      <div class="swo-trade">
        ${side('Tu fais', mineDay && !mineDay.off ? 'c-' + shiftKey(mineDay) : 'off', mineDay ? mineDay.label : 'ton horaire du jour')}
        <span class="swo-arrow" aria-label="échangé contre"><svg class="i" aria-hidden="true"><use href="#i-repeat"/></svg></span>
        ${side('Tu ferais', 'c-' + give, niceTimes(r.from_shift || ''))}
      </div>
      ${r.comment ? `<blockquote class="swo-msg"><small>Son message</small>${esc(r.comment)}</blockquote>` : ''}
      <div class="swo-actions">${r.to_employee ? `<button class="ghost danger" data-swno="${r.id}">Refuser</button>` : ''}<button class="primary" data-swyes="${r.id}">Accepter l'échange</button></div>
      <p class="hint">Si tu acceptes, ton chef doit encore valider. Tu verras sa réponse dans la cloche 🔔.</p></article>`;
  };
  return `${forMe.map(offer).join('')}
    <div class="card me-req-form"><h3>Nouvelle demande</h3>
      ${meReqKinds()}
      <p class="me-sick-intro">Tu échanges ton horaire avec un collègue <b>le même jour</b> (ex. ton 12-20 contre son 8-16). Ton collègue accepte, puis le chef valide.</p>
      <div class="me-req-dates"><label>Jour<input type="date" id="meSwapDate" min="${t}" value="${swapOpts ? swapOpts.date : ''}"></label><span></span></div>
      <div id="meSwapPick">${swapPickHtml()}</div>
      <label class="me-req-com">Message (facultatif)<textarea id="meSwapCom" rows="2" maxlength="500" placeholder="ex. j'ai un rendez-vous le matin"></textarea></label>
      <button class="primary" id="meSwapSend" ${swapOpts && swapOpts.shift ? '' : 'disabled'}>Proposer l'échange</button></div>
    <div class="card"><h3>Mes échanges</h3>${mine.length ? `<ul class="req-list">${mine.map(r => { const [st, cls] = SWAP_STATUS[r.status] || [r.status, '']; const out = r.from_employee === me.id; return `<li>
        <div><b>🔁 ${swapDay(r.swap_date)}</b><p>${out ? `Ton <b>${esc(r.from_shift)}</b> ${r.to_employee ? `avec ${esc(swapName(r.to_employee))}${r.to_shift ? ` (son <b>${esc(r.to_shift)}</b>)` : ''}` : 'proposé à toute l\'équipe'}` : `Ton <b>${esc(r.to_shift || '')}</b> avec ${esc(swapName(r.from_employee))} (son <b>${esc(r.from_shift)}</b>)`}</p>${r.answer ? `<p class="req-answer">Chef : ${esc(r.answer)}</p>` : ''}</div>
        <div class="req-right"><span class="req-st ${cls}">${st}</span>${out && ['open', 'accepted'].includes(r.status) ? `<button class="ghost danger" data-swcancel="${r.id}">Annuler</button>` : ''}</div></li>`; }).join('')}</ul>` : '<p class="muted">Pas encore d\'échange.</p>'}</div>`;
}
function swapPickHtml() {
  const o = swapOpts;
  if (!o) return '<p class="muted small">Choisis le jour : tu verras qui peut échanger avec toi.</p>';
  if (o.loading) return '<p class="muted small">Recherche…</p>';
  if (o.error) return `<p class="swap-err">${esc(o.error)}</p>`;
  const sel = o.to === undefined ? null : o.to;
  return `<p class="swap-mine">Ce jour-là tu fais <b>${esc(o.shift)}</b>. Avec qui ?</p><div class="swap-people">
    <button type="button" class="swap-p ${sel === '' ? 'on' : ''}" data-swto=""><b>👥 Toute l'équipe</b><small>le premier qui accepte</small></button>
    ${o.people.map(p => `<button type="button" class="swap-p ${sel === p.id ? 'on' : ''}" data-swto="${p.id}" ${p.reason ? 'disabled' : ''}><b>${esc(p.name.split(' ')[0])}</b><small>${p.shift ? esc(p.shift) : 'ne travaille pas'}${p.reason && p.shift ? ' · ' + esc(p.reason.replace(/^Échange impossible : /, '')) : ''}</small></button>`).join('')}</div>`;
}
async function loadSwapOpts(date) {
  swapOpts = { date, loading: true }; if ($('#meSwapPick')) $('#meSwapPick').innerHTML = swapPickHtml();
  try { const o = await getApi('/api/swaps/options', { date }); swapOpts = { ...o, date }; } catch (e) { swapOpts = { date, error: e.message }; }
  if ($('#meSwapPick')) $('#meSwapPick').innerHTML = swapPickHtml();
  if ($('#meSwapSend')) $('#meSwapSend').disabled = !(swapOpts.shift && swapOpts.to !== undefined);
}
document.addEventListener('change', e => { if (e.target.id === 'meSwapDate' && e.target.value) loadSwapOpts(e.target.value); });
document.addEventListener('click', async e => {
  const p = e.target.closest('[data-swto]');
  if (p && swapOpts) { swapOpts.to = p.dataset.swto; $('#meSwapPick').innerHTML = swapPickHtml(); $('#meSwapSend').disabled = false; return; }
  if (e.target.id === 'meSwapSend') {
    if (!swapOpts || swapOpts.to === undefined) return toast('Choisis avec qui.');
    const to = swapOpts.to || null, who = to ? swapName(to) : 'toute l\'équipe';
    e.target.disabled = true;
    try { await api('/api/swaps/propose', { date: swapOpts.date, to, comment: $('#meSwapCom').value }); swapOpts = null; meTab = 'req'; renderMe(); toast(`Proposé à ${who} ✓`); } catch { e.target.disabled = false; }
    return;
  }
  const y = e.target.closest('[data-swyes]'), n = e.target.closest('[data-swno]');
  if (y || n) {
    const r = (data.me.swaps || []).find(x => String(x.id) === (y || n).dataset[y ? 'swyes' : 'swno']); if (!r) return;
    const mineDay = myShiftOn(r.swap_date);
    if (!await uiOk(y ? `Accepter l'échange avec ${swapName(r.from_employee)} le ${swapDay(r.swap_date)} ? Tu feras ${niceTimes(r.from_shift || '')}${mineDay && !mineDay.off ? ` au lieu de ${mineDay.label}` : ''} (le chef doit encore valider).` : `Refuser l'échange proposé par ${swapName(r.from_employee)} ?`)) return;
    try { await api('/api/swaps/answer', { id: r.id, accept: !!y }); meTab = 'req'; renderMe(); toast(y ? 'Accepté ✓ — en attente du chef' : 'Refusé — ton collègue est prévenu'); } catch {}
    return;
  }
  const c = e.target.closest('[data-swcancel]');
  if (c && await uiOk('Annuler cet échange ?')) { try { await api('/api/swaps/cancel', { id: c.dataset.swcancel }); meTab = 'req'; renderMe(); toast('Échange annulé'); } catch {} }
});
// Chef : échanges à valider, en haut de la page Demandes (sous les demandes de congé).
function renderSwapInbox() {
  const box = $('#swapInbox'); if (!box || !data || !data.swaps) return;
  const name = id => ((data.config.employees || []).find(e => e.id === id) || {}).name || id;
  const todo = data.swaps.filter(r => r.status === 'accepted'), open = data.swaps.filter(r => r.status === 'open'), done = data.swaps.filter(r => ['approved', 'refused'].includes(r.status)).slice(0, 10);
  const nav = document.querySelector('.side-nav .nav[data-go="requests"]');
  if (nav) { const n = (data.empRequests || []).filter(r => r.status === 'pending').length + todo.length; let i = nav.querySelector('.nav-count'); if (!i) { i = document.createElement('i'); i.className = 'nav-count'; nav.appendChild(i); } i.textContent = n || ''; i.hidden = !n; }
  if (!todo.length && !open.length && !done.length) { box.innerHTML = ''; return; }
  box.innerHTML = `<div class="card req-inbox"><div class="card-head"><h3>Échanges de shift</h3>${todo.length ? `<span class="chip">${todo.length} à valider</span>` : ''}</div>
    ${todo.length ? `<ul class="req-list">${todo.map(r => `<li><div><b>🔁 ${swapDay(r.swap_date)}</b>
        <p><b>${esc(name(r.from_employee))}</b> ${esc(r.from_shift)} ⇄ <b>${esc(name(r.to_employee))}</b> ${esc(r.to_shift || '')}</p>
        <p class="muted small">Après l'échange : ${esc(name(r.from_employee).split(' ')[0])} fait ${esc(r.to_shift || '')}, ${esc(name(r.to_employee).split(' ')[0])} fait ${esc(r.from_shift)}. Les règles sont déjà vérifiées.</p>${r.comment ? `<p class="muted">« ${esc(r.comment)} »</p>` : ''}</div>
        <div class="req-right"><button class="ghost danger" data-swdec="${r.id}" data-ok="0">Refuser</button><button class="primary" data-swdec="${r.id}" data-ok="1">Valider</button></div></li>`).join('')}</ul>` : '<p class="muted">Aucun échange à valider.</p>'}
    ${open.length ? `<details class="req-done"><summary>En attente d'un collègue (${open.length})</summary><ul class="req-list">${open.map(r => `<li><div><b>${esc(name(r.from_employee))}</b> · ${swapDay(r.swap_date)} · son ${esc(r.from_shift)} → ${r.to_employee ? esc(name(r.to_employee)) : 'toute l\'équipe'}</div></li>`).join('')}</ul></details>` : ''}
    ${done.length ? `<details class="req-done"><summary>Réponses récentes (${done.length})</summary><ul class="req-list">${done.map(r => { const [st, cls] = SWAP_STATUS[r.status]; return `<li><div><b>${esc(name(r.from_employee))} ⇄ ${esc(name(r.to_employee))}</b> · ${swapDay(r.swap_date)}${r.answer ? `<p class="muted">${esc(r.answer)}</p>` : ''}</div><div class="req-right"><span class="req-st ${cls}">${r.status === 'approved' ? 'Validé ✓' : 'Refusé'}</span><small class="muted">${esc(personLabel(r.decided_by))}</small></div></li>`; }).join('')}</ul></details>` : ''}</div>`;
}
$('#swapInbox') && $('#swapInbox').addEventListener('click', async e => {
  const b = e.target.closest('[data-swdec]'); if (!b) return;
  const r = data.swaps.find(x => String(x.id) === b.dataset.swdec); if (!r) return;
  const ok = b.dataset.ok === '1', a = swapName(r.from_employee), c = swapName(r.to_employee);
  const d = await uiDialog({ title: `${ok ? 'Valider' : 'Refuser'} l'échange ${a} ⇄ ${c}, ${swapDay(r.swap_date)}`,
    text: ok ? `${a} fera ${r.to_shift}, ${c} fera ${r.from_shift}. Ce sera mis dans l'horaire (et dans l'horaire publié) ; tous les deux sont prévenus.` : 'Tous les deux reçoivent ta réponse dans leur cloche.',
    input: { placeholder: ok ? 'Message (facultatif)' : 'Raison du refus (facultatif)', optional: true, max: 500 }, ok: ok ? 'Valider' : 'Refuser', danger: !ok });
  if (!d) return;
  try { const j = await invApi('/api/swaps/decide', { id: r.id, approve: ok, answer: d.value, month }); data = j; render(); toast(ok ? 'Échange validé ✓ — mis dans l\'horaire' : 'Échange refusé'); } catch {}
});
// Certificat : une photo est réduite (2000 px, lisible) ; un PDF part tel quel.
async function sickFilePayload(file) {
  if (file.size > 25e6) throw Object.assign(new Error('Fichier trop lourd.'), { local: true });
  if (/^image\//.test(file.type) && !/hei[cf]/i.test(file.type)) {
    try { const s = await phShrink(file, 2000, 0.85); return { name: file.name.replace(/\.[a-z0-9]+$/i, '') + '.jpg', type: 'image/jpeg', data: s.data }; } catch {}
  }
  try { return { name: file.name, type: file.type || 'application/pdf', data: await readB64(file) }; } catch (e) { throw Object.assign(e, { local: true }); }
}
async function openSickFile(id) {
  const q = { id };
  if (!backend) { window.open('/api/sick/file?' + new URLSearchParams(q), '_blank'); return; }
  const w = window.open('', '_blank');
  const out = await backend.handle('GET', '/api/sick/file', q, {});
  if (!out.file) { if (w) w.close(); return toast((out.json && out.json.error) || 'Ouverture impossible'); }
  const url = URL.createObjectURL(new Blob([out.file], { type: out.type }));
  if (w) w.location.href = url; else saveFile(new File([out.file], out.filename, { type: out.type }));
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function meReqHtml() {
  if (meReqKind === 'SICK') return meSickHtml();
  if (meReqKind === 'SWAP') return meSwapHtml();
  const list = data.me.requests || [], t = data.me.today;
  return `<div class="card me-req-form"><h3>Nouvelle demande</h3>
      ${meReqKinds()}
      <div class="me-req-dates"><label>Du<input type="date" id="meReqFrom" min="${t}" value="${t}"></label><label>Au<input type="date" id="meReqTo" min="${t}" value="${t}"></label></div>
      <label class="me-req-com">Message pour ton chef (facultatif)<textarea id="meReqCom" rows="2" maxlength="500" placeholder="ex. mariage de ma sœur"></textarea></label>
      <button class="primary" id="meReqSend">Envoyer la demande</button>
      <p class="hint">Ton chef reçoit la demande tout de suite ; tu verras sa réponse ici et dans la cloche 🔔.</p></div>
    <div class="card"><h3>Mes demandes</h3>${list.length ? `<ul class="req-list">${list.map(r => { const [st, cls] = REQ_STATUS[r.status] || [r.status, '']; return `<li>
        <div><b>${REQ_KIND[r.kind] || r.kind}</b> · ${reqWhen(r)} <small>(${reqDays(r)} j)</small>${r.comment ? `<p class="muted">« ${esc(r.comment)} »</p>` : ''}${r.answer ? `<p class="req-answer">Réponse : ${esc(r.answer)}</p>` : ''}</div>
        <div class="req-right"><span class="req-st ${cls}">${st}</span>${r.status === 'pending' ? `<button class="ghost danger" data-rcancel="${r.id}">Annuler</button>` : ''}</div></li>`; }).join('')}</ul>` : '<p class="muted">Pas encore de demande.</p>'}</div>`;
}
document.addEventListener('click', async e => {
  const k = e.target.closest('[data-rk]'); if (k) { const was = meReqKind; meReqKind = k.dataset.rk; if (was !== meReqKind && [was, meReqKind].some(x => x === 'SICK' || x === 'SWAP')) { meTab = 'req'; renderMe(); return; } document.querySelectorAll('[data-rk]').forEach(b => { b.classList.toggle('on', b === k); b.setAttribute('aria-checked', String(b === k)); }); return; }
  const sf = e.target.closest('[data-sickfile]'); if (sf) { e.preventDefault(); openSickFile(sf.dataset.sickfile); return; }
  if (e.target.id === 'meSickSend') {
    const from = $('#meSickFrom').value, to = $('#meSickTo').value || from, f = $('#meSickFile').files[0];
    if (!from) return toast('Choisis la date.');
    if (to < from) return toast('La date de fin est avant la date de début.');
    e.target.disabled = true; e.target.textContent = f ? 'Envoi du certificat…' : 'Envoi…';
    try {
      const file = f ? await sickFilePayload(f) : null;
      await api('/api/sick/report', { from, to, comment: $('#meSickCom').value, file }); meTab = 'req'; renderMe(); toast('Ton chef est prévenu ✓ Bon rétablissement !');
    } catch (err) { if (err && err.local) toast(err.message); e.target.disabled = false; e.target.textContent = 'Prévenir mon chef'; }
    return;
  }
  if (e.target.id === 'meReqSend') {
    const from = $('#meReqFrom').value, to = $('#meReqTo').value || from;
    if (!from) return toast('Choisis la date.');
    if (to < from) return toast('La date de fin est avant la date de début.');
    e.target.disabled = true;
    try { await api('/api/emp-requests/add', { kind: meReqKind, from, to, comment: $('#meReqCom').value }); meTab = 'req'; renderMe(); toast('Demande envoyée ✓'); } catch { e.target.disabled = false; }
    return;
  }
  const c = e.target.closest('[data-rcancel]');
  if (c && await uiOk('Annuler cette demande ?')) { try { await api('/api/emp-requests/cancel', { id: c.dataset.rcancel }); meTab = 'req'; renderMe(); toast('Demande annulée'); } catch {} }
});
document.addEventListener('change', async e => {
  if (e.target.id === 'meReqFrom' && $('#meReqTo') && $('#meReqTo').value < e.target.value) $('#meReqTo').value = e.target.value;
  if (e.target.id === 'meSickFrom' && $('#meSickTo') && $('#meSickTo').value < e.target.value) $('#meSickTo').value = e.target.value;
  if (e.target.id === 'meSickFile') { const f = e.target.files[0]; $('#meSickFileBtn').textContent = f ? '📎 ' + f.name : '📎 Joindre le certificat (facultatif)'; $('#meSickFileBtn').classList.toggle('on', !!f); }
  const up = e.target.closest && e.target.closest('input[data-sickcert]');
  if (up && up.files.length) {
    const lab = up.closest('label'); if (lab) lab.classList.add('busy');
    try {
      const j = await api('/api/sick/cert', { id: up.dataset.sickcert, file: await sickFilePayload(up.files[0]) });
      if (j && j.account && j.account.role !== 'employee') { data = j; render(); } else { meTab = 'req'; renderMe(); }
      toast('Certificat envoyé ✓');
    } catch (err) { if (lab) lab.classList.remove('busy'); if (err && err.local) toast(err.message); }
  }
});
// Chef : maladies signalées par l'équipe, en haut de la page Maladie (+ pastille dans le menu).
function renderSickInbox() {
  const box = $('#sickInbox'); if (!box || !data || !data.sickReports) return;
  const all = data.sickReports, fresh = all.filter(r => r.status === 'new'), done = all.filter(r => r.status === 'handled').slice(0, 10);
  const name = id => (absentPeopleUi().find(e => e.id === id) || {}).name || id;
  const nav = document.querySelector('.side-nav .nav[data-go="sick"]');
  if (nav) { let i = nav.querySelector('.nav-count'); if (!i) { i = document.createElement('i'); i.className = 'nav-count'; nav.appendChild(i); } i.textContent = fresh.length || ''; i.hidden = !fresh.length; }
  if (!fresh.length && !done.length) { box.innerHTML = ''; return; }
  const cert = r => r.cert_path ? `📎 <a href="#" data-sickfile="${r.id}">${esc(r.cert_name || 'certificat')}</a>` : `<span class="cert missing">⚠ certificat pas encore envoyé</span> <label class="btn cert-add">+ Certificat<input type="file" accept="image/*,application/pdf" hidden data-sickcert="${r.id}"></label>`;
  box.innerHTML = `<div class="card req-inbox"><div class="card-head"><h3>Maladies signalées par l'équipe</h3>${fresh.length ? `<span class="chip">${fresh.length} à mettre dans l'horaire</span>` : ''}</div>
    ${fresh.length ? `<ul class="req-list">${fresh.map(r => `<li><div><b>🤒 ${esc(name(r.employee_id))}</b> · ${reqWhen(r)} <small>(${reqDays(r)} j)</small>
        ${r.comment ? `<p class="muted">« ${esc(r.comment)} »</p>` : ''}<p>${cert(r)}</p><small class="muted">Signalée le ${new Date(r.created_at).toLocaleDateString('fr-BE')} à ${new Date(r.created_at).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' })}</small></div>
        <div class="req-right"><button class="primary" data-sickapply="${r.id}">Mettre dans l'horaire</button></div></li>`).join('')}</ul>`
      : '<p class="muted">Rien de nouveau.</p>'}
    ${done.length ? `<details class="req-done"><summary>Déjà dans l'horaire (${done.length})</summary><ul class="req-list">${done.map(r => `<li><div><b>${esc(name(r.employee_id))}</b> · ${reqWhen(r)}<p>${cert(r)}</p></div><div class="req-right"><span class="req-st ok">Posée ✓</span><small class="muted">${esc(personLabel(r.handled_by))}</small></div></li>`).join('')}</ul></details>` : ''}</div>`;
}
const absentPeopleUi = () => [...(data.config.employees || []), data.config.chef, data.config.parkChief].filter(Boolean);
$('#sickInbox') && $('#sickInbox').addEventListener('click', async e => {
  const sf = e.target.closest('[data-sickfile]'); if (sf) { e.preventDefault(); openSickFile(sf.dataset.sickfile); return; }
  const b = e.target.closest('[data-sickapply]'); if (!b) return;
  const r = data.sickReports.find(x => String(x.id) === b.dataset.sickapply); if (!r) return;
  const who = ((absentPeopleUi().find(x => x.id === r.employee_id) || {}).name || '').split(' ')[0];
  if (!await uiOk(`Mettre la maladie de ${who} dans l'horaire (${reqWhen(r)}) ? Les jours sont marqués « M » et l'horaire des autres est recalculé pour le remplacer.${r.cert_path ? ' Le certificat va dans le compteur des maladies.' : ''}`)) return;
  b.disabled = true;
  try { const j = await invApi('/api/sick/apply', { id: r.id, month }); data = j; render(); toast(`Maladie de ${who} mise dans l'horaire ✓ — ${who} est prévenu(e)`); } catch { b.disabled = false; }
});
// Chef : boîte « Demandes de l'équipe » en haut de la page Demandes + pastille dans le menu.
function renderReqInbox() {
  const box = $('#reqInbox'); if (!box || !data || !data.empRequests) return;
  const all = data.empRequests, pend = all.filter(r => r.status === 'pending'), done = all.filter(r => r.status !== 'pending' && r.status !== 'cancelled').slice(0, 10);
  const name = id => (data.config.employees.find(e => e.id === id) || {}).name || id;
  const nav = document.querySelector('.side-nav .nav[data-go="requests"]');
  if (nav) { let i = nav.querySelector('.nav-count'); if (!i) { i = document.createElement('i'); i.className = 'nav-count'; nav.appendChild(i); } i.textContent = pend.length || ''; i.hidden = !pend.length; }
  box.innerHTML = `<div class="card req-inbox"><div class="card-head"><h3>Demandes de l'équipe</h3>${pend.length ? `<span class="chip">${pend.length} à valider</span>` : ''}</div>
    ${pend.length ? `<ul class="req-list">${pend.map(r => `<li><div><b>${esc(name(r.employee_id))}</b> · ${REQ_KIND[r.kind]} · ${reqWhen(r)} <small>(${reqDays(r)} j)</small>
        ${r.comment ? `<p class="muted">« ${esc(r.comment)} »</p>` : ''}<small class="muted">Envoyée le ${new Date(r.created_at).toLocaleDateString('fr-BE')}</small></div>
        <div class="req-right"><button class="ghost danger" data-rno="${r.id}">Refuser</button><button class="primary" data-ryes="${r.id}">Accepter</button></div></li>`).join('')}</ul>`
      : '<p class="muted">Aucune demande en attente. Les employés envoient leurs demandes de congé, RTT ou récup depuis leur téléphone (Mon espace › Demandes).</p>'}
    ${done.length ? `<details class="req-done"><summary>Réponses récentes (${done.length})</summary><ul class="req-list">${done.map(r => { const [st, cls] = REQ_STATUS[r.status]; return `<li><div><b>${esc(name(r.employee_id))}</b> · ${REQ_KIND[r.kind]} · ${reqWhen(r)}${r.answer ? `<p class="muted">${esc(r.answer)}</p>` : ''}</div><div class="req-right"><span class="req-st ${cls}">${st}</span><small class="muted">${esc(personLabel(r.decided_by))}</small></div></li>`; }).join('')}</ul></details>` : ''}</div>`;
}
$('#reqInbox') && $('#reqInbox').addEventListener('click', async e => {
  const yes = e.target.closest('[data-ryes]'), no = e.target.closest('[data-rno]'); if (!yes && !no) return;
  const r = data.empRequests.find(x => String(x.id) === (yes || no).dataset[yes ? 'ryes' : 'rno']); if (!r) return;
  const who = (data.config.employees.find(x => x.id === r.employee_id) || {}).name || '';
  const d = await uiDialog({ title: `${yes ? 'Accepter' : 'Refuser'} : ${REQ_KIND[r.kind]} de ${who.split(' ')[0]}, ${reqWhen(r)}`, text: yes ? 'Ce sera mis dans son horaire (verrouillé). L\'horaire des autres ne bouge pas : si l\'équipe devient trop petite ces jours-là, les alertes du mois te le diront.' : 'La personne reçoit ta réponse dans sa cloche.',
    input: { placeholder: yes ? 'Message (facultatif)' : 'Raison du refus (facultatif)', optional: true, max: 500 }, ok: yes ? 'Accepter' : 'Refuser', danger: !yes });
  if (!d) return;
  try {
    const j = await invApi('/api/emp-requests/decide', { id: r.id, accept: !!yes, answer: d.value, month });
    data = j; render();
    const ch = j.result && j.result.changes ? j.result.changes.length : 0;
    toast(yes ? 'Accepté ✓ — mis dans son horaire, la personne est prévenue' : 'Refusé — la personne est prévenue');
  } catch {}
});

// ----- Checklists de service : remplir étape par étape (téléphone), suivi par les chefs -----
let chk = null, chkFill = null, chkView = null;
const chkTime = d => new Date(d).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Brussels' });
const chkDay = d => new Date(d + 'T12:00:00').toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long' });
async function loadChecklists() {
  try { chk = await getApi('/api/checklists', {}); } catch (e) { $('#chkBody').innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  renderChecklists();
}
const chkShown = (it, ans) => !it.showIf || (ans[it.showIf.item] && it.showIf.in.includes(ans[it.showIf.item].v));
function renderChecklists() {
  if (!chk) return;
  if (chkFill) return renderChkFill();
  if (chkView) return renderChkView();
  const todayRuns = k => chk.runs.filter(r => r.template_key === k && r.run_date === chk.today);
  const cards = chk.templates.map(t => { const rs = todayRuns(t.key), last = rs[0];
    return `<div class="card chk-card ${last ? (last.problems ? 'warn' : 'done') : ''}"><div><b>${esc(t.title)}</b><small>${esc(t.when_text)}</small>
      <p class="chk-state">${last ? `✓ Faite par ${esc(personLabel(last.by_name))} à ${chkTime(last.created_at)}${last.problems ? ` · <span class="chk-bad">${last.problems} problème${last.problems > 1 ? 's' : ''}</span>` : ' · tout est en ordre'}` : 'Pas encore faite aujourd\'hui'}</p></div>
      <div class="chk-acts">${last ? `<button class="ghost" data-chkrun="${last.id}">Voir</button>` : ''}<button class="primary" data-chkfill="${esc(t.key)}">${last ? 'Refaire' : 'Remplir'}</button></div></div>`; }).join('');
  // Historique : un jour par ligne, chaque checklist faite ou non.
  const days = [...new Set(chk.runs.map(r => r.run_date))].sort().reverse();
  const hist = days.map(d => `<div class="chk-day"><b>${cap(chkDay(d))}</b><div class="chk-day-runs">${chk.templates.map(t => { const rs = chk.runs.filter(r => r.run_date === d && r.template_key === t.key);
      return rs.length ? rs.map(r => `<button class="chk-pill ${r.problems ? 'warn' : 'done'}" data-chkrun="${r.id}">${esc(t.title)} · ${esc(personLabel(r.by_name))} ${chkTime(r.created_at)}${r.problems ? ` · ${r.problems} ⚠` : ' ✓'}</button>`).join('') : `<span class="chk-pill none">${esc(t.title)} · pas faite</span>`; }).join('')}</div></div>`).join('');
  $('#chkBody').innerHTML = (chk.templates.length ? `<div class="chk-cards">${cards}</div>` : '<div class="card hrx-empty"><span>☑️</span><p>Pas encore de checklist pour ce parking.</p></div>')
    + `<div class="card"><h3>${chk.admin ? 'Historique' : 'Les derniers jours'}</h3>${hist || '<p class="muted">Rien pour le moment.</p>'}</div>`;
}
// Remplir : une étape (section) à la fois, gros boutons ; « Pourquoi ? » quand la réponse n'est pas bonne.
function renderChkFill() {
  const f = chkFill, t = f.t, s = t.sections[f.step], last = f.step === t.sections.length - 1;
  const items = s.items.filter(it => chkShown(it, f.answers)).map(it => { const a = f.answers[it.id] || {}, bad = a.v && (it.bad || []).includes(a.v);
    return `<div class="chk-q ${bad ? 'bad' : ''}" data-q="${esc(it.id)}"><p class="chk-label">${esc(it.label)}</p>${it.help ? `<small class="chk-help">${esc(it.help)}</small>` : ''}
      <div class="chk-opts">${it.options.map(o => `<button type="button" class="chk-opt ${a.v === o ? 'on' : ''} ${(it.bad || []).includes(o) ? 'is-bad' : ''}" data-opt="${esc(o)}">${esc(o)}</button>`).join('')}</div>
      ${bad && it.why ? `<textarea class="chk-why" rows="2" maxlength="1000" placeholder="${esc(it.whyLabel || (it.why === true ? 'Pourquoi ? (obligatoire)' : 'Pourquoi ? (facultatif)'))}">${esc(a.why || '')}</textarea>` : ''}</div>`; }).join('');
  $('#chkBody').innerHTML = `<div class="card chk-fill">
    <div class="chk-fill-head"><button class="ghost" id="chkQuit">✕ Quitter</button><span class="muted small">${esc(t.title)} · étape ${f.step + 1}/${t.sections.length}</span></div>
    <div class="chk-progress"><i style="width:${Math.round(100 * (f.step + 1) / t.sections.length)}%"></i></div>
    <h2>${esc(s.title)}</h2>${s.help ? `<p class="muted">${esc(s.help)}</p>` : ''}
    ${f.step === 0 ? `<label class="chk-with">Avec qui commences-tu / termines-tu le service ? (facultatif)<input id="chkWith" maxlength="300" value="${esc(f.with || '')}" placeholder="prénoms des collègues"></label>` : ''}
    ${items}
    ${s.comment ? `<label class="chk-com">Commentaire sur un des points ? (facultatif)<textarea id="chkSecCom" rows="2" maxlength="1000">${esc(f.secCom[f.step] || '')}</textarea></label>` : ''}
    ${last ? `<label class="chk-com">Commentaire général (facultatif)<textarea id="chkCom" rows="3" maxlength="2000">${esc(f.comment || '')}</textarea></label>` : ''}
    <div class="chk-nav">${f.step ? '<button class="ghost" id="chkPrev">‹ Précédent</button>' : '<span></span>'}<button class="primary" id="chkNext">${last ? 'Envoyer ✓' : 'Suivant ›'}</button></div></div>`;
}
// Réponse à une question : mise à jour sur place (pas de redessin de toute l'étape, l'écran ne saute pas).
// On ne redessine que si une autre question dépend de cette réponse (« showIf »). Le clavier ne s'ouvre pas tout seul sur téléphone.
function chkAnswer(opt) {
  const box = opt.closest('[data-q]'), q = box.dataset.q, f = chkFill, s = f.t.sections[f.step];
  const it = s.items.find(x => x.id === q); if (!it) return;
  const a = (f.answers[q] = f.answers[q] || {});
  if (a.v === opt.dataset.opt) return;
  const w0 = box.querySelector('.chk-why'); if (w0) a.why = w0.value;
  a.v = opt.dataset.opt;
  if (s.items.some(x => x.showIf && x.showIf.item === q)) { chkKeep(); const y = window.scrollY; renderChkFill(); window.scrollTo(0, y); return; }
  box.querySelectorAll('[data-opt]').forEach(b => b.classList.toggle('on', b === opt));
  const bad = (it.bad || []).includes(a.v);
  box.classList.toggle('bad', bad);
  let w = box.querySelector('.chk-why');
  if (bad && it.why && !w) {
    w = document.createElement('textarea'); w.className = 'chk-why'; w.rows = 2; w.maxLength = 1000;
    w.placeholder = it.whyLabel || (it.why === true ? 'Pourquoi ? (obligatoire)' : 'Pourquoi ? (facultatif)'); w.value = a.why || '';
    box.appendChild(w);
    if (matchMedia('(hover: hover)').matches) w.focus({ preventScroll: true });
  } else if (!bad && w) { a.why = w.value; w.remove(); }
}
function chkKeep() {
  const f = chkFill; if (!f) return;
  document.querySelectorAll('.chk-q').forEach(q => { const w = q.querySelector('.chk-why'); if (w) (f.answers[q.dataset.q] = f.answers[q.dataset.q] || {}).why = w.value; });
  if ($('#chkWith')) f.with = $('#chkWith').value;
  if ($('#chkSecCom')) f.secCom[f.step] = $('#chkSecCom').value;
  if ($('#chkCom')) f.comment = $('#chkCom').value;
}
function chkCheckStep() {
  const f = chkFill, s = f.t.sections[f.step];
  for (const it of s.items.filter(it => chkShown(it, f.answers))) {
    const a = f.answers[it.id] || {};
    if (!a.v) return `Réponds à : « ${it.label} »`;
    if ((it.bad || []).includes(a.v) && it.why === true && !String(a.why || '').trim()) return `Dis pourquoi : « ${it.label} »`;
  }
  return null;
}
function renderChkView() {
  const r = chk.runs.find(x => x.id === chkView), t = r && chk.templates.find(x => x.key === r.template_key);
  if (!r || !t) { chkView = null; return renderChecklists(); }
  const a = r.answers || {};
  $('#chkBody').innerHTML = `<div class="card chk-view"><div class="chk-fill-head"><button class="ghost" id="chkBack">‹ Retour</button><span class="muted small">${cap(chkDay(r.run_date))} · ${chkTime(r.created_at)}</span></div>
    <h2>${esc(t.title)}</h2><p>Par <b>${esc(personLabel(r.by_name))}</b>${r.with_names ? ` avec ${esc(r.with_names)}` : ''} · ${r.problems ? `<span class="chk-bad">${r.problems} problème${r.problems > 1 ? 's' : ''}</span>` : '<span class="chk-ok">tout est en ordre</span>'}</p>
    ${t.sections.map((s, si) => { const rows = s.items.filter(it => a[it.id]).map(it => `<li class="${a[it.id].bad ? 'bad' : ''}"><span>${esc(it.label)}</span><b>${esc(a[it.id].v)}</b>${a[it.id].why ? `<em>${esc(a[it.id].why)}</em>` : ''}</li>`).join('');
      return rows || (a['#' + si]) ? `<h3>${esc(s.title)}</h3><ul class="chk-answers">${rows}</ul>${a['#' + si] ? `<p class="chk-note">💬 ${esc(a['#' + si].comment)}</p>` : ''}` : ''; }).join('')}
    ${r.comment ? `<h3>Commentaire général</h3><p class="chk-note">${esc(r.comment)}</p>` : ''}</div>`;
}
$('#chkOpen').addEventListener('click', () => { chkFill = null; chkView = null; go('checklists'); loadChecklists(); });
$('#chkBody').addEventListener('click', async e => {
  const t = e.target;
  if (t.dataset.chkfill) { const tp = chk.templates.find(x => x.key === t.dataset.chkfill); chkFill = { t: tp, step: 0, answers: {}, secCom: {}, with: '', comment: '' }; renderChecklists(); window.scrollTo(0, 0); return; }
  if (t.dataset.chkrun) { chkView = Number(t.dataset.chkrun) || t.dataset.chkrun; chkView = chk.runs.find(x => String(x.id) === String(t.dataset.chkrun)).id; renderChecklists(); window.scrollTo(0, 0); return; }
  if (t.id === 'chkBack') { chkView = null; return renderChecklists(); }
  if (t.id === 'chkQuit') { if (await uiOk('Quitter la checklist ? Tes réponses ne seront pas envoyées.')) { chkFill = null; renderChecklists(); } return; }
  const opt = t.closest('[data-opt]');
  if (opt && chkFill) { chkAnswer(opt); return; }
  if (t.id === 'chkPrev') { chkKeep(); chkFill.step--; renderChkFill(); window.scrollTo(0, 0); return; }
  if (t.id === 'chkNext') {
    chkKeep(); const err = chkCheckStep(); if (err) return toast(err);
    if (chkFill.step < chkFill.t.sections.length - 1) { chkFill.step++; renderChkFill(); window.scrollTo(0, 0); return; }
    t.disabled = true; t.textContent = 'Envoi…';
    const f = chkFill, answers = {};
    for (const [k, v] of Object.entries(f.answers)) answers[k] = { v: v.v, why: v.why || '' };
    try {
      const r = await invApi('/api/checklists/submit', { key: f.t.key, answers, sectionComments: f.secCom, comment: f.comment, with: f.with });
      chkFill = null; toast(r.problems ? `Checklist envoyée — ${r.problems} problème${r.problems > 1 ? 's' : ''} signalé${r.problems > 1 ? 's' : ''} au chef` : 'Checklist envoyée ✓ — tout est en ordre');
      await loadChecklists(); window.scrollTo(0, 0);
    } catch { t.disabled = false; t.textContent = 'Envoyer ✓'; }
  }
});

// ----- Annonces du chef : page des chefs (publier, qui a lu) et onglet de l'employé (lire, « J'ai lu ») -----
let news = null, newsEdit = null, meNews = null;
const newsWhen = d => new Date(d).toLocaleString('fr-BE', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const newsBody = t => esc(t).replace(/\n/g, '<br>');
async function loadNews() {
  try { news = await getApi('/api/news', {}); } catch (e) { $('#newsList').innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  renderNews();
}
// Date et auteur d'une annonce : « 3 décembre à 19:44, par Ilario » (sans points médians).
const newsMeta = (n, edited) => `${newsWhen(n.at)}${n.by ? ', par ' + esc(personLabel(n.by).split(' ')[0]) : ''}${edited && n.edited ? ' (modifiée)' : ''}`;
// Chef : une carte par annonce, avec la barre « 3 sur 5 ont lu » et une pastille par personne (verte = lu, grise = pas encore).
function renderNews() {
  if (!news) return;
  const team = news.team, ini = p => esc(initials(p.name));
  $('#newsCount').textContent = news.items.length ? `${news.items.length} annonce${news.items.length > 1 ? 's' : ''}, de la plus récente à la plus ancienne` : '';
  $('#newsList').innerHTML = news.items.length ? news.items.map(n => {
    const read = n.reads || [], at = new Map(read.map(r => [r.id, r.at])), done = team.filter(p => at.has(p.id)).length, pct = team.length ? Math.round(100 * done / team.length) : 0, all = done === team.length;
    return `<article class="card nw-item ${n.important ? 'imp' : ''}">
      ${n.important ? '<p class="nw-band">Important</p>' : ''}
      <header class="nw-head"><h3>${esc(n.title)}</h3><p class="nw-meta">${newsMeta(n, true)}</p></header>
      ${n.body ? `<p class="nw-text">${newsBody(n.body)}</p>` : ''}
      <div class="nw-reads">
        <div class="nw-progress"><span class="nw-count"><b>${done}</b> sur ${team.length} ${done > 1 ? 'ont lu' : 'a lu'}</span><span class="nw-track" role="progressbar" aria-valuemin="0" aria-valuemax="${team.length}" aria-valuenow="${done}" aria-label="Lu par ${done} sur ${team.length}"><i style="width:${pct}%"></i></span></div>
        <ul class="nw-people">${team.map(p => `<li class="${at.has(p.id) ? 'ok' : ''}" title="${esc(p.name)} : ${at.has(p.id) ? 'lu le ' + esc(newsWhen(at.get(p.id))) : 'pas encore lu'}"><i>${ini(p)}</i><span>${esc(p.name.split(' ')[0])}</span></li>`).join('')}</ul>
      </div>
      <footer class="nw-acts">${all ? '<span class="nw-all">Tout le monde l\'a lue</span>' : `<button data-nremind="${n.id}">Relancer les ${team.length - done}</button>`}<span class="nw-sp"></span><button class="ghost" data-nedit="${n.id}">Modifier</button><button class="ghost danger" data-ndel="${n.id}">Supprimer</button></footer>
    </article>`; }).join('')
    : '<div class="card hrx-empty"><span>📣</span><p>Pas encore d\'annonce.</p><p class="muted">Avec « Nouvelle annonce », toute l\'équipe la reçoit sur son téléphone et confirme « J\'ai lu ».</p></div>';
}
function newsForm(n) {
  newsEdit = n ? n.id : null;
  $('#newsFormTitle').textContent = n ? 'Modifier l\'annonce' : 'Nouvelle annonce';
  $('#newsTitle').value = n ? n.title : ''; $('#newsText').value = n ? n.body : ''; $('#newsImp').checked = !!(n && n.important);
  $('#newsSend').textContent = n ? 'Enregistrer' : 'Publier à l\'équipe';
  $('#newsDlg').showModal(); $('#newsTitle').focus();
}
$('#newsOpen').addEventListener('click', () => { go('news'); loadNews(); });
$('#newsNew').onclick = () => newsForm(null);
$('#newsCancel').onclick = () => $('#newsDlg').close();
$('#newsSend').onclick = async () => {
  const title = $('#newsTitle').value.trim(); if (!title) { $('#newsTitle').focus(); return toast('Donne un titre à l\'annonce.'); }
  const b = $('#newsSend'); b.disabled = true;
  try { await invApi('/api/news/save', { id: newsEdit, title, body: $('#newsText').value, important: $('#newsImp').checked }); $('#newsDlg').close(); toast(newsEdit ? 'Annonce modifiée' : 'Annonce publiée : l\'équipe est prévenue'); loadNews(); } catch {} finally { b.disabled = false; }
};
$('#newsList').addEventListener('click', async e => {
  const ed = e.target.closest('[data-nedit]'), del = e.target.closest('[data-ndel]'), rm = e.target.closest('[data-nremind]');
  if (ed) newsForm(news.items.find(n => String(n.id) === ed.dataset.nedit));
  if (rm) { rm.disabled = true; try { const j = await invApi('/api/news/remind', { id: rm.dataset.nremind }); toast(`Rappel envoyé à ${j.sent} personne${j.sent > 1 ? 's' : ''}`); } catch {} rm.disabled = false; }
  if (del && await uiOk('Supprimer cette annonce ? L\'équipe ne la verra plus.')) { try { await invApi('/api/news/delete', { id: del.dataset.ndel }); toast('Annonce supprimée'); loadNews(); } catch {} }
});
// Employé : les annonces (onglet), le bandeau des annonces pas encore lues sur l'accueil, la pastille du menu.
// Carte à mettre en avant à l'ouverture depuis une alerte (titre de l'alerte).
let meFocus = null;
const meSkeleton = n => Array.from({ length: n }, () => '<div class="card me-skel" aria-hidden="true"><i></i><i></i><i></i></div>').join('') + '<p class="sr-only" role="status">Chargement…</p>';
function meFocusCard() {
  if (!meFocus) return;
  const want = meFocus.replace(/^[^\p{L}\p{N}]+/u, '').replace(/^(Important : |À lire et approuver : |Rappel : « )/, '').replace(/ » à lire et approuver$/, '').trim().toLowerCase();
  const card = [...document.querySelectorAll('#meBody .news-item')].find(c => { const h = c.querySelector('h3'); return h && want && h.textContent.replace(/^📌 /, '').trim().toLowerCase() === want; });
  if (!card) return;
  // La mise en avant tient 3 s, même si la liste est redessinée entre-temps ; on ne fait défiler qu'une fois.
  if (!meFocusCard.at) { meFocusCard.at = Date.now(); card.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  if (Date.now() - meFocusCard.at > 3000) { meFocus = null; meFocusCard.at = 0; return; }
  card.classList.add('me-focus');
  clearTimeout(meFocusCard.t); meFocusCard.t = setTimeout(() => { document.querySelectorAll('.me-focus').forEach(c => c.classList.remove('me-focus')); meFocus = null; meFocusCard.at = 0; }, 3000 - (Date.now() - meFocusCard.at));
}
let meNewsLoading = null;
function loadMeNews() { return meNewsLoading || (meNewsLoading = loadMeNewsNow().finally(() => { meNewsLoading = null; })); }
async function loadMeNewsNow() {
  if (meTab === 'news' && document.body.dataset.page === 'me' && (!meNews || !meNews.length)) { meNews = null; renderMe(); }
  try { meNews = (await getApi('/api/news', {})).items; } catch { meNews = meNews || []; }
  const unread = meNews.filter(n => !n.readAt).length, c = $('#meNewsCount');
  if (c) { c.textContent = unread || ''; c.hidden = !unread; }
  if (document.body.dataset.page === 'me' && ['home', 'news'].includes(meTab)) { renderMe(); if (meTab === 'news') meFocusCard(); }
}
function meNewsBanner() {
  const un = (meNews || []).filter(n => !n.readAt); if (!un.length) return '';
  return `<button class="card me-news-banner ${un.some(n => n.important) ? 'imp' : ''}" data-me-go="news"><span>📣</span><div><b>${un.length > 1 ? un.length + ' nouvelles annonces' : esc(un[0].title)}</b><small>${un.length > 1 ? un.map(n => esc(n.title)).slice(0, 3).join(', ') : 'Appuie pour la lire'}</small></div><span class="me-news-go">Lire</span></button>`;
}
// Employé : les nouvelles en haut (importantes d'abord, avec un gros « J'ai lu »), les déjà lues plus discrètes en dessous.
function meNewsHtml() {
  if (!meNews) { loadMeNews(); return meSkeleton(2); }
  if (!meNews.length) return '<div class="card hrx-empty"><span>📣</span><p>Pas d\'annonce pour le moment.</p><p class="muted">Les messages de ton chef arrivent ici.</p></div>';
  const fresh = meNews.filter(n => !n.readAt), old = meNews.filter(n => n.readAt);
  const card = n => `<article class="card nw-item news-item ${n.important ? 'imp' : ''} ${n.readAt ? 'read' : 'unread'}">
      ${n.important ? '<p class="nw-band">Important</p>' : ''}
      <header class="nw-head">${n.readAt ? '' : '<span class="nw-new">Nouveau</span>'}<h3>${esc(n.title)}</h3><p class="nw-meta">${newsMeta(n)}</p></header>
      ${n.body ? `<p class="nw-text">${newsBody(n.body)}</p>` : ''}
      ${n.readAt ? `<p class="nw-done">Lu le ${newsWhen(n.readAt)}</p>` : `<button class="primary nw-read" data-nread="${n.id}">J'ai lu</button>`}
    </article>`;
  return (fresh.length ? `<h2 class="nw-sec">À lire <span>${fresh.length}</span></h2>${fresh.map(card).join('')}` : '<p class="nw-uptodate">Tu as tout lu.</p>')
    + (old.length ? `<h2 class="nw-sec muted">Déjà lues</h2>${old.map(card).join('')}` : '');
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-nread]'); if (!b) return;
  b.disabled = true;
  try { await invApi('/api/news/read', { id: b.dataset.nread }); const n = meNews.find(x => String(x.id) === b.dataset.nread); if (n) n.readAt = new Date().toISOString(); toast('Merci, c\'est noté'); loadMeNews(); } catch { b.disabled = false; }
});

// ----- Documents « lu et approuvé » -----
let docs = null, docsEdit = null, docsTo = null, meDocs = null;
const docsSize = n => n > 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' Mo' : Math.max(1, Math.round(n / 1024)) + ' ko';
const docsIcon = t => /pdf/.test(t || '') ? '📄' : '🖼';
// Ouvre un fichier servi par le cœur (dans le navigateur : sans serveur).
async function openApiFile(path, q) {
  if (!backend) { window.open(path + '?' + new URLSearchParams(q), '_blank'); return; }
  const w = window.open('', '_blank');
  const out = await backend.handle('GET', path, q, {});
  if (!out.file) { if (w) w.close(); return toast((out.json && out.json.error) || 'Ouverture impossible'); }
  const url = URL.createObjectURL(new Blob([out.file], { type: out.type }));
  if (w) w.location.href = url; else saveFile(new File([out.file], out.filename, { type: out.type }));
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
async function loadDocs() {
  try { docs = await getApi('/api/docs', {}); } catch (e) { $('#docsList').innerHTML = `<p class="muted">${esc(e.message)}</p>`; return; }
  renderDocsPeople(); renderDocs();
}
function renderDocsPeople() {
  if (!docs) return;
  $('#docsToAll').classList.toggle('on', !docsTo); $('#docsToSome').classList.toggle('on', !!docsTo);
  $('#docsPeople').hidden = !docsTo;
  $('#docsPeople').innerHTML = docs.team.map(p => `<label class="check"><input type="checkbox" value="${p.id}" ${docsTo && docsTo.includes(p.id) ? 'checked' : ''}> ${esc(p.name)}</label>`).join('');
}
function renderDocs() {
  if (!docs) return;
  const nm = id => (docs.team.find(p => p.id === id) || { name: id }).name.split(' ')[0];
  $('#docsList').innerHTML = docs.items.length ? docs.items.map(d => {
    const forWho = d.recipients ? docs.team.filter(p => d.recipients.includes(p.id)) : docs.team, ok = d.approvals || [], okIds = new Set(ok.map(a => a.id));
    const not = forWho.filter(p => !okIds.has(p.id)), okIn = ok.filter(a => forWho.some(p => p.id === a.id));
    return `<div class="card news-item doc-item"><div class="card-head"><h3>${esc(d.title)}</h3><span class="muted small">${newsWhen(d.at)}${d.by ? ' · ' + esc(personLabel(d.by)) : ''}${d.edited ? ' · modifié' : ''}</span></div>
      <button class="doc-file" data-dopen="${d.id}"><span>${docsIcon(d.file.type)}</span><b>${esc(d.file.name || 'Document')}</b><small>${docsSize(d.file.size || 0)} · ouvrir</small></button>
      ${d.body ? `<p class="news-text">${newsBody(d.body)}</p>` : ''}
      <p class="muted small">Pour : ${d.recipients ? forWho.map(p => esc(p.name.split(' ')[0])).join(', ') : 'toute l\'équipe'}</p>
      <div class="news-reads"><span class="chip ${not.length ? '' : 'ok'}">Approuvé par ${okIn.length}/${forWho.length}</span>
        ${okIn.length ? `<span class="muted small">✓ ${okIn.map(a => `<span title="le ${esc(newsWhen(a.at))}">${esc(nm(a.id))}</span>`).join(', ')}</span>` : ''}
        ${not.length ? `<span class="news-not small">Pas encore : ${not.map(p => esc(p.name.split(' ')[0])).join(', ')}</span>` : ''}</div>
      <div class="news-acts">${not.length ? `<button class="ghost" data-dremind="${d.id}">⏰ Relancer (${not.length})</button>` : ''}<button class="ghost" data-dedit="${d.id}">✎ Modifier</button><button class="ghost danger" data-ddel="${d.id}">Supprimer</button></div></div>`; }).join('')
    : '<div class="card hrx-empty"><span>📄</span><p>Pas encore de document. Ajoute le règlement, une consigne ou une procédure : chacun le lira et l\'approuvera depuis son téléphone.</p></div>';
}
function docsForm(d) {
  docsEdit = d ? d.id : null; docsTo = d && d.recipients ? [...d.recipients] : null;
  $('#docsFormTitle').textContent = d ? 'Modifier le document' : 'Nouveau document';
  $('#docsTitle').value = d ? d.title : ''; $('#docsText').value = d ? d.body : ''; $('#docsFile').value = '';
  $('#docsFileRow').hidden = !!d; $('#docsFileBtn').textContent = '📎 Choisir le PDF ou la photo'; $('#docsFileBtn').classList.remove('on');
  $('#docsSend').textContent = d ? 'Enregistrer' : 'Envoyer'; $('#docsCancel').hidden = !d;
  renderDocsPeople();
  if (d) { $('#docsTitle').focus(); window.scrollTo(0, 0); }
}
$('#docsOpen').addEventListener('click', () => { docsForm(null); go('docs'); loadDocs(); });
$('#docsCancel').onclick = () => docsForm(null);
$('#docsToAll').onclick = () => { docsTo = null; renderDocsPeople(); };
$('#docsToSome').onclick = () => { docsTo = docsTo || []; renderDocsPeople(); };
$('#docsPeople').addEventListener('change', () => { docsTo = [...$('#docsPeople').querySelectorAll('input:checked')].map(i => i.value); });
$('#docsFile').addEventListener('change', e => {
  const f = e.target.files[0]; $('#docsFileBtn').textContent = f ? '📎 ' + f.name : '📎 Choisir le PDF ou la photo'; $('#docsFileBtn').classList.toggle('on', !!f);
  if (f && !$('#docsTitle').value.trim()) $('#docsTitle').value = f.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ');
});
$('#docsSend').onclick = async () => {
  const title = $('#docsTitle').value.trim(); if (!title) return toast('Donne un titre au document.');
  const f = $('#docsFile').files[0];
  if (!docsEdit && !f) return toast('Choisis le PDF ou la photo.');
  if (docsTo && !docsTo.length) return toast('Coche au moins une personne.');
  if (f && f.size > 10 * 1024 * 1024) return toast('Fichier trop lourd (10 Mo maximum).');
  const who = docsTo ? docsTo.length + ' personne' + (docsTo.length > 1 ? 's' : '') : 'toute l\'équipe';
  if (!docsEdit && !(await uiOk(`Envoyer « ${title} » à ${who} ? Chacun le reçoit dans sa cloche et doit confirmer « J'ai lu et j'approuve ».`))) return;
  const btn = $('#docsSend'); btn.disabled = true;
  try {
    let file = null;
    if (f) file = /^image\//.test(f.type) && !/hei[cf]/i.test(f.type) ? await phShrink(f, 2400, 0.86).then(s => ({ name: f.name.replace(/\.[a-z0-9]+$/i, '') + '.jpg', type: 'image/jpeg', data: s.data })).catch(async () => ({ name: f.name, type: f.type, data: await readB64(f) })) : { name: f.name, type: f.type || 'application/pdf', data: await readB64(f) };
    await invApi('/api/docs/save', { id: docsEdit, title, body: $('#docsText').value, recipients: docsTo, file });
    toast(docsEdit ? 'Document modifié' : 'Document envoyé 📄'); docsForm(null); loadDocs();
  } catch {} finally { btn.disabled = false; }
};
$('#docsList').addEventListener('click', async e => {
  const o = e.target.closest('[data-dopen]'); if (o) return openApiFile('/api/docs/file', { id: o.dataset.dopen });
  const ed = e.target.closest('[data-dedit]'); if (ed) return docsForm(docs.items.find(d => String(d.id) === ed.dataset.dedit));
  const rm = e.target.closest('[data-dremind]');
  if (rm) { rm.disabled = true; try { const j = await invApi('/api/docs/remind', { id: rm.dataset.dremind }); toast(`Rappel envoyé à ${j.sent} personne${j.sent > 1 ? 's' : ''} ⏰`); } catch {} rm.disabled = false; return; }
  const del = e.target.closest('[data-ddel]');
  if (del && await uiOk('Supprimer ce document ? L\'équipe ne le verra plus (les approbations restent gardées).')) { try { await invApi('/api/docs/delete', { id: del.dataset.ddel }); toast('Document supprimé'); loadDocs(); } catch {} }
});
// Employé : ses documents, à ouvrir puis approuver.
let meDocsLoading = null;
function loadMeDocs() { return meDocsLoading || (meDocsLoading = loadMeDocsNow().finally(() => { meDocsLoading = null; })); }
async function loadMeDocsNow() {
  if (meTab === 'docs' && document.body.dataset.page === 'me' && (!meDocs || !meDocs.length)) { meDocs = null; renderMe(); }
  try { meDocs = (await getApi('/api/docs', {})).items; } catch { meDocs = meDocs || []; }
  const todo = meDocs.filter(d => !d.approvedAt).length, c = $('#meDocsCount');
  if (c) { c.textContent = todo || ''; c.hidden = !todo; }
  if (document.body.dataset.page === 'me' && ['home', 'docs'].includes(meTab)) { renderMe(); if (meTab === 'docs') meFocusCard(); }
}
function meDocsBanner() {
  const todo = (meDocs || []).filter(d => !d.approvedAt); if (!todo.length) return '';
  return `<button class="card me-news-banner imp" data-me-go="docs"><span>📄</span><div><b>${todo.length > 1 ? todo.length + ' documents à lire et approuver' : 'À lire et approuver : ' + esc(todo[0].title)}</b><small>${todo.length > 1 ? todo.map(d => esc(d.title)).slice(0, 3).join(', ') : 'Appuie pour l\'ouvrir'}</small></div><span class="me-news-go">Ouvrir</span></button>`;
}
function meDocsHtml() {
  if (!meDocs) { loadMeDocs(); return meSkeleton(2); }
  const list = [...meDocs].sort((a, b) => !!a.approvedAt - !!b.approvedAt || b.at.localeCompare(a.at));
  return list.length ? list.map(d => `<div class="card news-item doc-item ${d.approvedAt ? 'read' : 'unread'}"><div class="card-head"><h3>${esc(d.title)}</h3><span class="muted small">${newsWhen(d.at)}${d.by ? ' · ' + esc(personLabel(d.by)) : ''}</span></div>
      <button class="doc-file" data-dopen="${d.id}"><span>${docsIcon(d.file.type)}</span><b>${esc(d.file.name || 'Document')}</b><small>${docsSize(d.file.size || 0)} · appuie pour l'ouvrir</small></button>
      ${d.body ? `<p class="news-text">${newsBody(d.body)}</p>` : ''}
      ${d.approvedAt ? `<p class="news-done">✓ Lu et approuvé le ${newsWhen(d.approvedAt)}</p>`
        : `<div class="doc-approve"><label class="check"><input type="checkbox" data-dcheck="${d.id}"> J'ai lu et j'approuve ce document</label><button class="primary" data-dok="${d.id}" disabled>Valider</button></div>`}</div>`).join('')
    : '<div class="card hrx-empty"><span>📄</span><p>Pas de document à lire pour le moment.</p></div>';
}
document.addEventListener('change', e => { const c = e.target.closest && e.target.closest('[data-dcheck]'); if (c) { const b = document.querySelector(`[data-dok="${c.dataset.dcheck}"]`); if (b) b.disabled = !c.checked; } });
document.addEventListener('click', async e => {
  if (!document.body.classList.contains('employee')) return;
  const o = e.target.closest('[data-dopen]'); if (o) return openApiFile('/api/docs/file', { id: o.dataset.dopen });
  const b = e.target.closest('[data-dok]'); if (!b) return;
  const c = document.querySelector(`[data-dcheck="${b.dataset.dok}"]`); if (!c || !c.checked) return toast('Coche « J\'ai lu et j\'approuve ».');
  b.disabled = true;
  try { await invApi('/api/docs/approve', { id: b.dataset.dok, read: true }); toast('Merci, c\'est noté ✓'); loadMeDocs(); } catch { b.disabled = false; }
});

// ----- Connexion -----
// Sur app.lintel.be (l'outil vendu par Lintel), la connexion est aux couleurs de Lintel ; le nom et le logo
// de l'entreprise n'apparaissent qu'une fois connecté. L'ancienne adresse d'Interparking garde son logo.
const LINTEL_HOST = /(^|\.)lintel\.be$/.test(location.hostname);
if (LINTEL_HOST && !LINTEL_ONLY) {
  document.title = 'Lintel';
  $('#login .logo-wrap').innerHTML = '<svg viewBox="0 0 32 32" class="li-logo" width="44" height="44" aria-label="Lintel"><rect x="3" y="7" width="26" height="6" rx="1.5" fill="#22e58a"/><rect x="6" y="13" width="5" height="13" rx="1" fill="#f4f1ea"/><rect x="21" y="13" width="5" height="13" rx="1" fill="#f4f1ea"/></svg>';
  $('#login h2').textContent = 'Connexion à votre espace';
}
if (window.CLIENT_SLUG) {
  authCall('/api/brand', { slug: window.CLIENT_SLUG }).then(r => {
    const b = r && r.brand; if (!b) return;
    document.title = b.name || 'Lintel';
    // Espace d'avant Lintel (Interparking) : son logo habituel.
    if (b.legacy) { document.title = 'Planning ' + (b.name || ''); $('#login h2').textContent = 'Planning du parking'; $('#login .logo-wrap').innerHTML = '<img src="logo.svg" alt="Interparking" class="logo">'; return; }
    $('#login .logo-wrap').innerHTML = b.logo ? `<img src="${esc(b.logo)}" alt="${esc(b.name)}" class="client-logo">` : `<b class="client-name">${esc(b.name)}</b>`;
    $('#login .logo-wrap').classList.add('client');
    $('#login h2').textContent = 'Planning';
    if (b.color) document.documentElement.style.setProperty('--accent', b.color);
  }).catch(() => {});
}
if (LINTEL_ONLY) {
  document.title = 'Lintel';
  $('#login .logo-wrap').innerHTML = '<svg viewBox="0 0 32 32" class="li-logo" width="44" height="44" aria-label="Lintel"><rect x="3" y="7" width="26" height="6" rx="1.5" fill="#22e58a"/><rect x="6" y="13" width="5" height="13" rx="1" fill="#f4f1ea"/><rect x="21" y="13" width="5" height="13" rx="1" fill="#f4f1ea"/></svg>';
  $('#login h2').textContent = 'Lintel · Tableau de bord';
}
const loginMsg = (text, ok) => { $('#lMsg').textContent = text || ''; $('#lMsg').classList.toggle('ok', !!ok); };
function showLogin() {
  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  $('#login').hidden = false;
  $('#loginForm').hidden = false; $('#forgotForm').hidden = true; $('#resetForm').hidden = true;
  $('#lPass').value = '';
  $('#lEmail').focus();
}
async function busy(btn, fn) {
  const label = btn.textContent;
  btn.disabled = true; btn.textContent = 'Un instant…';
  try { await fn(); } catch (e) { loginMsg(e.message); } finally { btn.disabled = false; btn.textContent = label; }
}
$('#loginForm').onsubmit = e => {
  e.preventDefault(); loginMsg('');
  busy($('#lSubmit'), async () => {
    await authCall('/api/auth/login', { email: $('#lEmail').value, password: $('#lPass').value });
    $('#login').hidden = true;
    await api('/api/state');
    // Lien du PDF RH ouvert avant la connexion : on y va maintenant.
    try { if (sessionStorage.getItem('deepLink')) restorePage(); } catch {}
    finishPunch();
  });
};
$('#lForgot').onclick = () => {
  loginMsg('');
  $('#loginForm').hidden = true; $('#forgotForm').hidden = false;
  $('#fEmail').value = $('#lEmail').value;
  $('#fEmail').focus();
};
$('#fBack').onclick = () => { loginMsg(''); $('#forgotForm').hidden = true; $('#loginForm').hidden = false; };
$('#forgotForm').onsubmit = e => {
  e.preventDefault(); loginMsg('');
  busy($('#fSend'), async () => {
    await authCall('/api/auth/forgot', { email: $('#fEmail').value });
    loginMsg('Si cette adresse a un compte, un email vient d\'être envoyé (regarde aussi dans les spams). Clique sur « Reset password » dans l\'email.', true);
  });
};
// Arrivée depuis le lien de l'email : choisir le nouveau mot de passe.
let activation = null; // lien d'invitation en attente : { token, type }
$('#resetForm').onsubmit = e => {
  e.preventDefault(); loginMsg('');
  if ($('#rPass').value !== $('#rPass2').value) return loginMsg('Les deux mots de passe ne sont pas identiques.');
  busy($('#rSave'), async () => {
    if (activation) { await authCall('/api/auth/activate', { ...activation, password: $('#rPass').value }); activation = null; }
    else await authCall('/api/auth/password', { password: $('#rPass').value });
    history.replaceState(null, '', location.pathname);
    $('#login').hidden = true;
    await api('/api/state');
    toast('Mot de passe changé');
  });
};
// « Mon compte » (bas du menu) : ouvre Paramètres › Mon compte.
$('#accountBtn').onclick = () => { setTab = 'compte'; go('settings'); renderSetValues(); renderSetTab(true); window.scrollTo(0, 0); };
$('#accSave').onclick = async () => {
  try {
    await authCall('/api/auth/password', { password: $('#accPass').value });
    $('#accPass').value = ''; $('#accountDlg').close(); toast('Mot de passe changé');
  } catch (e) { toast(e.message); }
};
$('#accLogout').onclick = async () => {
  await authCall('/api/auth/logout', {});
  data = null;
  showLogin();
};

// ----- Mises à jour (seulement dans l'application Windows) -----
if (window.planningApp) {
  window.planningApp.version().then(v => { $('#appVersion').hidden = false; $('#appVersion').textContent = `Planning Interparking, version ${v}`; });
  window.planningApp.onUpdateReady(v => {
    $('#updateText').textContent = `Une nouvelle version (${v}) est prête.`;
    $('#updateBar').hidden = false;
  });
  $('#updateNow').onclick = () => window.planningApp.installUpdate();
  $('#updateLater').onclick = () => { $('#updateBar').hidden = true; toast('La mise à jour s\'installera à la fermeture du planning'); };
}

// Version web : export Excel fabriqué dans la page.
if (backend) $('#csv').addEventListener('click', async e => {
  e.preventDefault();
  const out = await backend.handle('GET', '/api/export.xlsx', { month }, {});
  if (!out.xlsx) return toast((out.json && out.json.error) || 'Export impossible');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([out.xlsx], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  a.download = out.filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
// Version web : icône installable (application sur le bureau).
if (backend && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

(async () => {
  const params = new URLSearchParams(location.search);
  const here = location.pathname;
  // Version web : retour du lien « mot de passe oublié » (#access_token=…&type=recovery, ou #error=…).
  const hash = location.hash.slice(1);
  // Lien du PDF du dossier RH (#rh=<personne>&note=… ou &fichier=…) : gardé le temps de se connecter.
  if (/(^|&)rh=/.test(hash)) {
    const p = new URLSearchParams(hash);
    try { sessionStorage.setItem('deepLink', JSON.stringify({ emp: p.get('rh'), note: p.get('note') || null, file: p.get('fichier') || null })); } catch {}
    history.replaceState(null, '', here + location.search);
  }
  // Notification touchée sur le téléphone (#notif=<genre>) : la page concernée s'ouvre une fois l'outil chargé.
  if (/(^|&)notif=/.test(hash)) { pendingNotif = new URLSearchParams(hash).get('notif'); history.replaceState(null, '', here + location.search); }
  // Dépannage demandé depuis Lintel (#support=<espace>).
  if (/(^|&)support=/.test(hash)) { try { sessionStorage.setItem('support', new URLSearchParams(hash).get('support')); } catch {} history.replaceState(null, '', here); }
  // QR code de la tablette de pointage (#pointer=<code>) : vérifié tout de suite, enregistré une fois connecté.
  if (/(^|&)pointer=/.test(hash)) {
    const code = new URLSearchParams(hash).get('pointer');
    history.replaceState(null, '', here);
    punchSplash(null, 'Pointage…', 'Un instant, on enregistre ton heure.');
    if (await claimPunch(code)) {
      const st = await authCall('/api/auth/status').catch(() => ({}));
      if (st.mode === 'cloud' && !st.loggedIn) { $('#punchDone').hidden = true; showLogin(); loginMsg('Scan reçu : connecte-toi pour enregistrer ton pointage.', true); return; }
      // Connecté : enregistré tout de suite, le planning se charge ensuite.
      await finishPunch();
    }
  }
  // Lien d'invitation de l'outil : on garde le code, la personne choisit son mot de passe (le code sert à ce moment-là).
  if (backend && /(^|&)activer=/.test(hash)) {
    const p = new URLSearchParams(hash);
    activation = { token: p.get('activer'), type: p.get('type') || 'invite' };
    history.replaceState(null, '', here);
    showLogin();
    $('#loginForm').hidden = true; $('#resetForm').hidden = false;
    $('#resetForm p.muted').textContent = 'Bienvenue ! Choisis ton mot de passe (6 caractères minimum). Tu te connecteras ensuite avec ton adresse e-mail et ce mot de passe.';
    $('#rSave').textContent = 'Enregistrer et ouvrir mon espace';
    $('#rPass').focus();
    return;
  }
  if (backend && /type=(recovery|invite)|error_description=/.test(hash)) {
    history.replaceState(null, '', here);
    if (/type=invite/.test(hash)) params.set('invite', '1');
    try { await backend.recoverFromLink(hash); params.set('reset', '1'); } catch (e) { params.set('resetError', e.message); }
  }
  const s = await authCall('/api/auth/status');
  if (params.has('reset') && s.loggedIn) {
    showLogin();
    $('#loginForm').hidden = true; $('#resetForm').hidden = false;
    if (params.has('invite')) {
      $('#resetForm p.muted').textContent = 'Bienvenue ! Choisis ton mot de passe (6 caractères minimum). Tu te connecteras ensuite avec ton adresse e-mail et ce mot de passe.';
      $('#rSave').textContent = 'Enregistrer et ouvrir mon espace';
    }
    $('#rPass').focus();
  } else if (s.mode === 'cloud' && !s.loggedIn) {
    showLogin();
    if (params.has('resetError')) loginMsg(params.get('resetError'));
    history.replaceState(null, '', here);
  } else api('/api/state').then(restorePage).then(loadBell).then(finishPunch);
})();
function restorePage() {
  if (data && data.account.role === 'employee') return go('me');
  let deep = null;
  try { deep = JSON.parse(sessionStorage.getItem('deepLink') || 'null'); sessionStorage.removeItem('deepLink'); } catch {}
  if (deep && openDeepLink(deep)) return;
  if (rfOn()) return openTab(rfTab);
  let p = 'dashboard';
  try { p = localStorage.getItem('page') || p; } catch {}
  const nav = document.querySelector(`.nav[data-go="${p}"]`);
  if (nav && nav.onclick) nav.click(); else go(p);
}
