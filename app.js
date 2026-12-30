'use strict';
/* Todos los datos se guardan en el propio celular (localStorage). */
const KEY = 'stock-servicios-v1', DRAFT = KEY + '-borrador';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const fold = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const LOCAL = '2M de Matías Gonzalez';
const PAGOS = ['Efectivo', 'Transferencia', 'Tarjeta', 'Otro'];

/* ---------- números y fechas ---------- */
// Acepta 15000, 15.000, 15,000, 1.234,50 y 12,5. Devuelve NaN si no es un número válido.
function num(t) {
  let s = String(t).replace(/[\s$]/g, '');
  if (!s) return NaN;
  const dec = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  if (s.includes('.') && s.includes(',')) s = s.slice(0, dec).replace(/[.,]/g, '') + '.' + s.slice(dec + 1);
  else if (/^[1-9]\d{0,2}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, '');
  else s = s.replace(',', '.');
  return /^\d+(\.\d*)?$|^\.\d+$/.test(s) ? r2(+s) : NaN;
}
const fmt = n => n.toLocaleString('es-AR', { maximumFractionDigits: 2 });
const money = n => `Gs. ${Math.round(n).toLocaleString('es-AR')}`;
const dollars = n => `US$ ${n.toLocaleString('es-AR', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => iso(new Date());
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const shift = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
const show = (s, o) => parse(s).toLocaleDateString('es-AR', o);
function range(kind, ref) {
  if (kind === 'dia') return [ref, ref];
  const d = parse(ref);
  if (kind === 'semana') { const a = shift(ref, -((d.getDay() + 6) % 7)); return [a, shift(a, 6)]; }
  return [iso(new Date(d.getFullYear(), d.getMonth(), 1)), iso(new Date(d.getFullYear(), d.getMonth() + 1, 0))];
}

/* ---------- datos ---------- */
const blank = () => ({
  version: 1, negocio: LOCAL, cambio: 0, cambioAuto: true, cambioFecha: 0, cambioVisto: 0, ultimaCopia: null,
  categorias: ['Audio y multimedia', 'Alarmas y seguridad', 'Polarizado', 'Iluminación', 'Accesorios', 'Instalación'].map(nombre => ({ id: uid(), nombre })),
  productos: [], operaciones: []
});
function normalize(o) {
  if (!o || !Array.isArray(o.categorias) || !Array.isArray(o.productos) || !Array.isArray(o.operaciones)) throw Error('formato');
  const n = v => (Number.isFinite(+v) ? r2(+v) : 0), t = v => String(v ?? '');
  return {
    version: 1, negocio: !o.negocio || o.negocio === 'Stock y Servicios' ? LOCAL : t(o.negocio), cambio: n(o.cambio),
    cambioAuto: o.cambioAuto !== false, cambioFecha: n(o.cambioFecha), cambioVisto: n(o.cambioVisto), ultimaCopia: o.ultimaCopia || null,
    categorias: o.categorias.map(c => ({ id: t(c.id), nombre: t(c.nombre) })),
    productos: o.productos.map(p => ({ id: t(p.id), nombre: t(p.nombre), cat: t(p.cat), mon: p.mon === 'USD' ? 'USD' : 'PYG', precio: n(p.precio), stock: n(p.stock), min: n(p.min) })),
    operaciones: o.operaciones.map(p => {
      if (!/^\d{4}-\d\d-\d\d$/.test(p.fecha) || !Array.isArray(p.items)) throw Error('formato');
      return { id: t(p.id), fecha: p.fecha, creado: n(p.creado), cliente: t(p.cliente), vehiculo: t(p.vehiculo), patente: t(p.patente), pago: t(p.pago),
        items: p.items.map(i => ({ tipo: i.tipo === 'servicio' ? 'servicio' : 'producto', prod: t(i.prod), nombre: t(i.nombre), cat: t(i.cat), cant: n(i.cant), precio: Math.round(n(i.precio)), usd: i.usd == null ? null : n(i.usd), cambio: n(i.cambio) })) };
    })
  };
}
function load() {
  const raw = localStorage.getItem(KEY);
  if (!raw) return blank();
  try { return normalize(JSON.parse(raw)); }
  catch { localStorage.setItem(KEY + '-danado-' + Date.now(), raw); return blank(); }
}
let db = load();
// Aplica un cambio y lo guarda; si el celular no puede guardar, lo deshace.
function commit(fn) {
  const before = JSON.stringify(db);
  try { fn(); localStorage.setItem(KEY, JSON.stringify(db)); return true; }
  catch (e) { console.error(e); db = JSON.parse(before); alert('No se pudo guardar. Revisá el espacio disponible en el celular.'); return false; }
}
const newDraft = () => ({ id: null, fecha: null, cliente: '', vehiculo: '', patente: '', pago: PAGOS[0], items: [] });
let draft; try { draft = JSON.parse(localStorage.getItem(DRAFT)) || newDraft(); } catch { draft = newDraft(); }
const saveDraft = () => { try { localStorage.setItem(DRAFT, JSON.stringify(draft)); } catch { /* el borrador es prescindible */ } };

const catName = id => db.categorias.find(c => c.id === id)?.nombre || 'Sin categoría';
const prod = id => db.productos.find(p => p.id === id);
const sub = i => Math.round(Math.max(0, i.cant) * Math.max(0, i.precio));
// Los productos en dólares valen según la cotización actual; lo ya registrado conserva la suya.
const toGs = (usd, cambio = db.cambio) => Math.round(usd * cambio);
const priceGs = p => p.mon === 'USD' ? toGs(p.precio) : Math.round(p.precio);
const priceText = p => p.mon === 'USD' ? `${dollars(p.precio)} = ${money(priceGs(p))}` : money(p.precio);
const priced = (mon, v) => mon === 'USD' ? { precio: toGs(v), usd: v, cambio: db.cambio } : { precio: Math.round(v), usd: null, cambio: 0 };
const rateSource = () => db.cambioAuto && db.cambioFecha ? `internet, ${new Date(db.cambioFecha).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}` : 'puesto a mano';
const rateBtn = () => `<button class="btn" data-act="rate">${db.cambio ? `Dólar: ${money(db.cambio)} · ${rateSource()}` : 'Cargar cotización del dólar'}</button>`;
const total = items => r2(items.reduce((a, i) => a + sub(i), 0));
const inRange = ([a, b]) => db.operaciones.filter(o => o.fecha >= a && o.fecha <= b);
const sumOps = ops => r2(ops.reduce((a, o) => a + total(o.items), 0));
// Unidades disponibles para el registro actual (si se edita uno viejo, cuenta lo que ya había descontado).
function available(id) {
  const old = draft.id && db.operaciones.find(o => o.id === draft.id);
  return r2((prod(id)?.stock ?? 0) + (old ? old.items.filter(i => i.prod === id).reduce((a, i) => a + i.cant, 0) : 0));
}
function moveStock(items, sign) {
  for (const i of items) { const p = i.tipo === 'producto' && prod(i.prod); if (p) p.stock = r2(p.stock + sign * i.cant); }
}

/* ---------- pantallas ---------- */
const ui = { tab: 'totales', kind: 'dia', ref: null, q: '', cat: '' };
const views = { totales: vTotales, registrar: vRegistrar, stock: vStock, ajustes: vAjustes };
function render() {
  $('#biz').textContent = db.negocio;
  document.querySelectorAll('nav button').forEach(b => b.dataset.id === ui.tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  $('#view').innerHTML = views[ui.tab]();
}
const go = t => { ui.tab = t; render(); scrollTo(0, 0); };

function vTotales() {
  const t = today(), ref = ui.ref || t, rg = range(ui.kind, ref), ops = inRange(rg);
  const items = ops.flatMap(o => o.items), of = k => items.filter(i => i.tipo === k);
  const group = (list, key, val) => { const m = {}; for (const x of list) m[key(x)] = r2((m[key(x)] || 0) + val(x)); return Object.entries(m).sort((a, b) => b[1] - a[1]); };
  const kv = l => l.map(([k, v]) => `<div class="kv"><span class="grow">${esc(k)}</span><span>${money(v)}</span></div>`).join('');
  const label = ui.kind === 'dia' ? show(ref, { weekday: 'long', day: 'numeric', month: 'long' })
    : ui.kind === 'semana' ? `${show(rg[0], { day: 'numeric', month: 'short' })} al ${show(rg[1], { day: 'numeric', month: 'short', year: 'numeric' })}`
    : show(ref, { month: 'long', year: 'numeric' });
  const low = db.productos.filter(p => p.stock <= p.min).length;
  const stale = db.operaciones.length && (!db.ultimaCopia || Date.now() - db.ultimaCopia > 7 * 864e5);
  return `${stale ? `<div class="warn">Hace más de una semana que no guardás una copia de tus datos, o todavía no hiciste ninguna. <button class="btn d" style="margin:10px 0 0" data-act="export">Guardar copia</button></div>` : ''}
  <div class="tiles">${[['dia', 'Hoy'], ['semana', 'Esta semana'], ['mes', 'Este mes']].map(([k, n]) =>
    `<button data-act="kind" data-id="${k}" aria-pressed="${ui.kind === k}"><span>${n}</span><b>${money(sumOps(inRange(range(k, t))))}</b></button>`).join('')}</div>
  ${low ? `<button class="btn d" style="margin-top:12px" data-act="low">${low === 1 ? '1 producto con poco stock' : low + ' productos con poco stock'}</button>` : ''}
  <div class="period"><button class="icon" data-act="step" data-id="-1" aria-label="Anterior">‹</button><strong>${esc(label)}</strong><button class="icon" data-act="step" data-id="1" aria-label="Siguiente">›</button></div>
  <div class="card"><div class="kv"><span class="p">Productos vendidos</span><span>${money(total(of('producto')))}</span></div>
  <div class="kv"><span class="s">Servicios realizados</span><span>${money(total(of('servicio')))}</span></div>
  <div class="kv t"><b>Total</b><b>${money(sumOps(ops))}</b></div></div>
  ${ops.length ? `<h2>Por categoría</h2><div class="card">${kv(group(items, i => catName(i.cat), sub))}</div>
  <h2>Por forma de pago</h2><div class="card">${kv(group(ops, o => o.pago, o => total(o.items)))}</div>
  <h2>Registros (${ops.length})</h2><div class="card">${[...ops].sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado - a.creado).map(o => `
    <button class="row" data-act="op" data-id="${esc(o.id)}"><span class="grow">${esc(o.items.map(i => i.nombre).join(', '))}<br>
    <span class="soft">${show(o.fecha, { day: 'numeric', month: 'short' })}${[o.cliente, o.vehiculo].filter(Boolean).map(x => ' · ' + esc(x)).join('')}</span> ${o.patente ? `<span class="plate">${esc(o.patente)}</span>` : ''}</span><b>${money(total(o.items))}</b></button>`).join('')}</div>`
    : `<div class="empty">No hay ventas ni servicios en este período.</div><button class="btn f" data-act="tab" data-id="registrar">Registrar venta o servicio</button>`}`;
}

function vRegistrar() {
  const d = draft, f = (k, n, extra = '') => `<label>${n}<input data-d="${k}" value="${esc(d[k])}" autocomplete="off" ${extra}></label>`;
  return `<h2>${d.id ? 'Editar registro' : 'Nueva venta o servicio'}</h2>
  <div class="two"><button class="btn" data-act="pick">+ Producto</button><button class="btn sv" data-act="serv">+ Servicio</button></div>
  <div class="card">${d.items.length ? d.items.map((i, n) => `<div class="line"><div class="row" style="padding:0"><span class="grow"><b>${esc(i.nombre)}</b><br>
    <span class="${i.tipo === 'producto' ? 'p' : 's'} soft">${i.tipo === 'producto' ? 'Producto' : 'Servicio'}</span> <span class="soft">· ${esc(catName(i.cat))}${i.tipo === 'producto' && prod(i.prod) ? ` · hay ${fmt(available(i.prod))}` : ''}</span></span>
    <button class="icon" data-act="rm" data-id="${n}" aria-label="Quitar ${esc(i.nombre)}">×</button></div>
    <div class="two"><label>Cantidad<input inputmode="decimal" data-l="cant" data-n="${n}" value="${i.cant >= 0 ? fmt(i.cant) : ''}"></label>
    <label>Precio unitario (${i.usd != null ? 'US$' : 'Gs.'})<input inputmode="decimal" data-l="${i.usd != null ? 'usd' : 'precio'}" data-n="${n}" value="${(i.usd ?? i.precio) >= 0 ? fmt(i.usd ?? i.precio) : ''}"></label></div>
    ${i.usd != null ? `<div class="soft" style="margin-top:6px"><span id="gs${n}">${money(Math.max(0, i.precio))}</span> por unidad, dólar a ${money(i.cambio)}</div>` : ''}</div>`).join('')
    : '<div class="empty">Agregá los productos vendidos y los servicios realizados.</div>'}</div>
  ${d.id ? '' : rateBtn()}
  <div class="total"><span>Total</span><b id="tot">${money(total(d.items))}</b></div>
  ${f('cliente', 'Cliente (opcional)')}
  <div class="two">${f('vehiculo', 'Vehículo (opcional)', 'placeholder="Marca y modelo"')}${f('patente', 'Chapa (opcional)', 'autocapitalize="characters"')}</div>
  <div class="two"><label>Fecha<input type="date" data-d="fecha" value="${d.fecha || today()}"></label>
  <label>Forma de pago<select data-d="pago">${[...new Set([...PAGOS, d.pago])].map(p => `<option ${p === d.pago ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></label></div>
  <button class="btn f" data-act="save">${d.id ? 'Guardar cambios' : 'Guardar registro'}</button>
  ${d.id || d.items.length ? `<button class="btn" data-act="discard">${d.id ? 'Cancelar edición' : 'Vaciar'}</button>` : ''}`;
}

function stockList() {
  const q = fold(ui.q), list = db.productos.filter(p => (!q || fold(p.nombre).includes(q)) && (!ui.cat || (ui.cat === '!' ? p.stock <= p.min : p.cat === ui.cat)))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  return list.length ? list.map(p => `<div class="row"><button class="open grow" data-act="prod" data-id="${esc(p.id)}"><b>${esc(p.nombre)}</b><br><span class="soft">${esc(catName(p.cat))} · ${priceText(p)}</span></button>
    <span class="qty ${p.stock <= p.min ? 'low' : ''}">${fmt(p.stock)}<small>${p.stock <= 0 ? 'agotado' : p.stock <= p.min ? 'poco' : 'en stock'}</small></span>
    <button class="icon" data-act="entry" data-id="${esc(p.id)}" aria-label="Sumar stock a ${esc(p.nombre)}">+</button></div>`).join('')
    : `<div class="empty">${db.productos.length ? 'Ningún producto coincide con la búsqueda.' : 'Todavía no cargaste productos.'}</div>`;
}
function vStock() {
  return `<button class="btn f" data-act="prod">Agregar producto</button>${rateBtn()}
  <div class="two"><label>Buscar<input type="search" data-q value="${esc(ui.q)}"></label><label>Categoría<select data-cat><option value="">Todas</option><option value="!" ${ui.cat === '!' ? 'selected' : ''}>Poco stock</option>${catOptions(ui.cat)}</select></label></div>
  <div class="card" id="list">${stockList()}</div>`;
}

function vAjustes() {
  return `<h2>Categorías</h2><div class="card">${db.categorias.map(c => `<div class="row"><span class="grow">${esc(c.nombre)}</span><button class="icon" data-act="cat" data-id="${esc(c.id)}" aria-label="Editar ${esc(c.nombre)}">✎</button></div>`).join('')}</div>
  <button class="btn" data-act="cat">Agregar categoría</button>
  <h2>Copia de seguridad</h2><p class="soft">Tus datos están solo en este celular. Guardá una copia cada semana en Drive, WhatsApp o tu correo. También sirve para pasar todo a otro celular.</p>
  <p class="soft">Última copia: ${db.ultimaCopia ? new Date(db.ultimaCopia).toLocaleDateString('es-AR') : 'ninguna'}</p>
  <button class="btn f" data-act="export">Guardar copia</button><button class="btn" data-act="import">Recuperar una copia</button>
  <h2>Cotización del dólar</h2><p class="soft">Al cambiarla se actualizan los precios de los productos cargados en dólares. Las ventas ya guardadas no cambian.</p>${rateBtn()}
  <p class="soft">La cotización de internet es de referencia y se actualiza una vez por día. Fuente: <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">Rates By Exchange Rate API</a>.</p>
  <h2>Negocio</h2><label>Nombre<input data-s="negocio" value="${esc(db.negocio)}"></label>`;
}

/* ---------- ventanas ---------- */
const dlg = $('#dlg');
let onSubmit = null;
function modal(html, submit) { dlg.innerHTML = `<form method="dialog">${html}</form>`; onSubmit = submit; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0; }
const closeBtn = '<button type="button" class="btn" data-act="close">Cancelar</button>';
const catOptions = sel => [...db.categorias].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map(c => `<option value="${esc(c.id)}" ${c.id === sel ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('');
const catField = sel => `<label>Categoría<select name="cat"><option value="">Sin categoría</option>${catOptions(sel)}<option value="+">Nueva categoría…</option></select></label><label id="newcat" hidden>Nombre de la categoría<input name="newcat" autocomplete="off"></label>`;
function addCat(nombre) {
  nombre = nombre.trim();
  const old = db.categorias.find(c => fold(c.nombre) === fold(nombre));
  if (old) return old.id;
  const id = uid(); db.categorias.push({ id, nombre }); return id;
}
// Precio con elección de moneda. Pide la cotización solo si todavía no está cargada.
const priceField = (label, p) => `<div class="two"><label>${label}<input name="precio" inputmode="decimal" autocomplete="off" value="${p ? fmt(p.precio) : ''}"></label>
  <label>Moneda<select name="mon"><option value="PYG">Guaraníes</option><option value="USD" ${p?.mon === 'USD' ? 'selected' : ''}>Dólares</option></select></label></div>
  <label id="ratebox" ${p?.mon === 'USD' && !db.cambio ? '' : 'hidden'}>Cotización: guaraníes por 1 dólar<input name="cambio" inputmode="decimal" autocomplete="off"></label>
  <p id="conv" class="soft" style="margin:-4px 0 12px">${p?.mon === 'USD' && db.cambio ? convText(p.precio, db.cambio) : ''}</p>`;
const convText = (v, c) => v >= 0 && c > 0 ? `Son ${money(toGs(v, c))}, dólar a ${money(c)}` : '';
function showConv(f) {
  const usd = f.mon.value === 'USD';
  $('#ratebox').hidden = !usd || !!db.cambio;
  $('#conv').textContent = usd ? convText(num(f.precio.value), db.cambio || num(f.cambio.value)) : '';
}
// Devuelve { mon, precio, cambio } o null si falta algo.
function readPrice(f, need) {
  const precio = field(f.precio, need); if (precio === null) return null;
  const mon = f.mon.value; let cambio = db.cambio;
  if (mon === 'USD' && !cambio) { cambio = field(f.cambio, true); if (cambio === null) return null; if (!cambio) { bad(f.cambio, 'Escribí cuántos guaraníes vale un dólar'); return null; } }
  return { mon, precio: mon === 'USD' ? precio : Math.round(precio), cambio };
}
const readCat = f => f.cat.value === '+' ? (f.newcat.value.trim() ? addCat(f.newcat.value) : '') : f.cat.value;
let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2600); }
const bad = (el, m) => { el.setCustomValidity(m); el.reportValidity(); el.addEventListener('input', () => el.setCustomValidity(''), { once: true }); return false; };
// Lee un campo numérico; vacío vale 0 salvo que sea obligatorio.
function field(el, need) { const v = el.value.trim() ? num(el.value) : need ? NaN : 0; if (Number.isNaN(v)) { bad(el, 'Escribí un número, por ejemplo 1500'); return null; } return v; }

function pickList() {
  const q = fold($('#pq')?.value || '');
  const l = db.productos.filter(p => fold(p.nombre).includes(q)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  return l.map(p => { const a = available(p.id); return `<button type="button" class="row" data-act="add" data-id="${esc(p.id)}"><span class="grow"><b>${esc(p.nombre)}</b><br><span class="soft ${a <= 0 ? 'low' : ''}">${a <= 0 ? 'Agotado' : 'Hay ' + fmt(a)}</span></span><span>${money(priceGs(p))}</span></button>`; }).join('') || '<div class="empty">No hay productos con ese nombre.</div>';
}

const acts = {
  tab: id => go(id),
  kind: id => { ui.kind = id; ui.ref = null; render(); },
  step: n => {
    const ref = ui.ref || today(), [a, b] = range(ui.kind, ref);
    ui.ref = +n < 0 ? shift(a, -1) : shift(b, 1); render();
  },
  low: () => { ui.cat = '!'; ui.q = ''; go('stock'); },
  close: () => dlg.close(),

  prod: id => {
    const p = prod(id);
    modal(`<h2>${p ? 'Editar producto' : 'Agregar producto'}</h2><label>Nombre<input name="nombre" required autocomplete="off" value="${esc(p?.nombre)}"></label>${catField(p?.cat)}
      ${priceField('Precio de venta', p)}
      <div class="two"><label>Cantidad en stock<input name="stock" inputmode="decimal" value="${p ? fmt(p.stock) : ''}"></label><label>Avisar cuando queden<input name="min" inputmode="decimal" value="${p ? fmt(p.min) : '2'}"></label></div>
      <button class="btn f">Guardar producto</button>${closeBtn}${p ? `<button type="button" class="btn d" data-act="delprod" data-id="${esc(id)}">Eliminar producto</button>` : ''}`, f => {
      const nombre = f.nombre.value.trim(); if (!nombre) return bad(f.nombre, 'Escribí el nombre');
      if (db.productos.some(x => x.id !== id && fold(x.nombre) === fold(nombre))) return bad(f.nombre, 'Ya hay un producto con ese nombre');
      const pr = readPrice(f); if (!pr) return false;
      const stock = field(f.stock); if (stock === null) return false;
      const min = field(f.min); if (min === null) return false;
      return commit(() => { const v = { nombre, cat: readCat(f), mon: pr.mon, precio: pr.precio, stock, min }; setTyped(pr.cambio); p ? Object.assign(prod(id), v) : db.productos.push({ id: uid(), ...v }); }) && (toast('Producto guardado'), true);
    });
  },
  delprod: id => {
    if (!confirm(`¿Eliminar "${prod(id).nombre}" del stock? Las ventas ya registradas se conservan.`)) return;
    if (commit(() => { db.productos = db.productos.filter(p => p.id !== id); })) { draft.items = draft.items.filter(i => i.prod !== id || draft.id); saveDraft(); dlg.close(); render(); toast('Producto eliminado'); }
  },
  entry: id => {
    const p = prod(id);
    modal(`<h2>Sumar stock</h2><p>${esc(p.nombre)}: hay ${fmt(p.stock)}</p><label>Cantidad que entró<input name="n" inputmode="decimal" required autofocus></label><button class="btn f">Sumar al stock</button>${closeBtn}`, f => {
      const n = field(f.n, true); if (n === null) return false; if (!n) return bad(f.n, 'Tiene que ser mayor que cero');
      return commit(() => { prod(id).stock = r2(prod(id).stock + n); }) && (toast(`${p.nombre}: ahora hay ${fmt(prod(id).stock)}`), true);
    });
  },

  cat: id => {
    const c = db.categorias.find(x => x.id === id);
    modal(`<h2>${c ? 'Editar categoría' : 'Agregar categoría'}</h2><label>Nombre<input name="nombre" required autocomplete="off" value="${esc(c?.nombre)}"></label><button class="btn f">Guardar categoría</button>${closeBtn}${c ? `<button type="button" class="btn d" data-act="delcat" data-id="${esc(id)}">Eliminar categoría</button>` : ''}`, f => {
      const nombre = f.nombre.value.trim(); if (!nombre) return bad(f.nombre, 'Escribí el nombre');
      if (db.categorias.some(x => x.id !== id && fold(x.nombre) === fold(nombre))) return bad(f.nombre, 'Esa categoría ya existe');
      return commit(() => { c ? db.categorias.find(x => x.id === id).nombre = nombre : addCat(nombre); }) && (toast('Categoría guardada'), true);
    });
  },
  delcat: id => {
    if (!confirm(`¿Eliminar la categoría "${catName(id)}"? Sus productos y servicios quedan como "Sin categoría".`)) return;
    if (commit(() => { db.categorias = db.categorias.filter(c => c.id !== id); })) { if (ui.cat === id) ui.cat = ''; dlg.close(); render(); toast('Categoría eliminada'); }
  },

  rate: () => modal(`<h2>Cotización del dólar</h2><button type="button" class="btn f" data-act="online">Usar la de internet</button>
    <p class="soft">Se actualiza sola cada día. Si preferís la de tu casa de cambio, escribila acá y queda fija:</p>
    <label>Guaraníes por 1 dólar<input name="n" inputmode="decimal" required autocomplete="off" value="${db.cambio ? fmt(db.cambio) : ''}"></label><button class="btn">Dejar fija esta cotización</button>${closeBtn}`, f => {
    const n = field(f.n, true); if (n === null) return false; if (!n) return bad(f.n, 'Tiene que ser mayor que cero');
    if (!commit(() => { db.cambio = n; db.cambioAuto = false; })) return false;
    repriceDraft(); toast(`Dólar fijo a ${money(n)}`); return true;
  }),
  online: async () => {
    toast('Buscando cotización…');
    const r = await fetchRate();
    if (!r) return toast('No se pudo buscar. Revisá la conexión a internet.');
    if (!commit(() => { db.cambioAuto = true; applyRate(r); })) return;
    repriceDraft(); if (dlg.open) dlg.close(); render(); toast(`Dólar a ${money(db.cambio)}`);
  },

  pick: () => {
    if (!db.productos.length) { toast('Primero cargá tus productos'); return go('stock'); }
    modal(`<h2>Elegir producto</h2><label>Buscar<input id="pq" type="search" autocomplete="off"></label><div id="pl">${pickList()}</div>${closeBtn}`, () => false);
  },
  add: id => {
    const p = prod(id), line = draft.items.find(i => i.prod === id), want = Math.max(0, line?.cant || 0) + 1;
    if (want > available(id)) return toast(available(id) <= 0 ? `${p.nombre} está agotado` : `Solo hay ${fmt(available(id))} de ${p.nombre}`);
    line ? line.cant = want : draft.items.push({ tipo: 'producto', prod: id, nombre: p.nombre, cat: p.cat, cant: 1, ...priced(p.mon, p.precio) });
    saveDraft(); dlg.close(); render();
  },
  serv: () => {
    const past = pastServices();
    modal(`<h2>Agregar servicio</h2><label>Servicio realizado<input name="nombre" list="servs" required autocomplete="off" placeholder="Ej.: instalación de alarma"></label><datalist id="servs">${[...past.values()].map(s => `<option value="${esc(s.nombre)}">`).join('')}</datalist>${catField('')}${priceField('Precio')}<button class="btn f">Agregar servicio</button>${closeBtn}`, f => {
      const nombre = f.nombre.value.trim(); if (!nombre) return bad(f.nombre, 'Escribí el servicio');
      const pr = readPrice(f, true); if (!pr) return false;
      let cat; if (!commit(() => { cat = readCat(f); setTyped(pr.cambio); })) return false;
      draft.items.push({ tipo: 'servicio', prod: '', nombre, cat, cant: 1, ...priced(pr.mon, pr.precio) }); saveDraft(); return true;
    });
  },
  rm: n => { draft.items.splice(+n, 1); saveDraft(); render(); },
  discard: () => { if (!confirm(draft.id ? '¿Cancelar la edición? El registro queda como estaba.' : '¿Vaciar este registro?')) return; const e = draft.id; draft = newDraft(); saveDraft(); e ? go('totales') : render(); },
  save: () => {
    if (!draft.items.length) return toast('Agregá al menos un producto o servicio');
    const need = {};
    for (const [n, i] of draft.items.entries()) {
      if (!(i.cant > 0)) return bad($(`[data-l=cant][data-n="${n}"]`), 'La cantidad tiene que ser mayor que cero');
      if (!((i.usd ?? i.precio) >= 0) || !(i.precio >= 0)) return bad($(`[data-l=${i.usd != null ? 'usd' : 'precio'}][data-n="${n}"]`), 'Escribí un precio, por ejemplo 1500');
      if (i.tipo === 'producto' && prod(i.prod)) {
        need[i.prod] = r2((need[i.prod] || 0) + i.cant);
        if (need[i.prod] > available(i.prod)) return bad($(`[data-l=cant][data-n="${n}"]`), `Solo hay ${fmt(available(i.prod))} en stock`);
      }
    }
    const { id, ...d } = structuredClone(draft), sum = total(d.items);
    const ok = commit(() => {
      const old = id && db.operaciones.find(o => o.id === id);
      if (old) moveStock(old.items, 1);
      moveStock(d.items, -1);
      Object.assign(d, { fecha: d.fecha || today(), cliente: d.cliente.trim(), vehiculo: d.vehiculo.trim(), patente: d.patente.trim().toUpperCase() });
      old ? Object.assign(old, d) : db.operaciones.push({ id: uid(), creado: Date.now(), ...d });
    });
    if (!ok) return;
    if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
    draft = newDraft(); saveDraft(); ui.kind = 'dia'; ui.ref = d.fecha === today() ? null : d.fecha; go('totales'); toast(`Guardado: ${money(sum)}`);
  },

  op: id => {
    const o = db.operaciones.find(x => x.id === id);
    modal(`<h2>${esc(show(o.fecha, { day: 'numeric', month: 'long', year: 'numeric' }))}</h2>${[['Cliente', o.cliente], ['Vehículo', o.vehiculo], ['Chapa', o.patente], ['Pago', o.pago]].filter(x => x[1]).map(x => `<div class="kv"><span class="soft">${x[0]}</span><span style="white-space:normal">${esc(x[1])}</span></div>`).join('')}<hr style="border:0;border-top:1px solid var(--line)">
      ${o.items.map(i => `<div class="kv"><span class="grow">${i.cant !== 1 ? fmt(i.cant) + ' × ' : ''}${esc(i.nombre)}<br><span class="soft">${i.tipo === 'producto' ? 'Producto' : 'Servicio'} · ${esc(catName(i.cat))}${i.usd != null ? `<br>${dollars(i.usd)} c/u, dólar a ${money(i.cambio)}` : ''}</span></span><span>${money(sub(i))}</span></div>`).join('')}
      <div class="kv t" style="margin-bottom:14px"><b>Total</b><b>${money(total(o.items))}</b></div>
      <button type="button" class="btn f" data-act="close">Cerrar</button><button type="button" class="btn" data-act="editop" data-id="${esc(id)}">Editar</button><button type="button" class="btn d" data-act="delop" data-id="${esc(id)}">Eliminar</button>`, () => true);
  },
  editop: id => {
    if (draft.items.length && draft.id !== id && !confirm('Tenés un registro sin guardar. ¿Descartarlo y editar este?')) return;
    draft = structuredClone(db.operaciones.find(o => o.id === id)); saveDraft(); dlg.close(); go('registrar');
  },
  delop: id => {
    if (!confirm('¿Eliminar este registro? Los productos vuelven al stock.')) return;
    if (commit(() => { moveStock(db.operaciones.find(o => o.id === id).items, 1); db.operaciones = db.operaciones.filter(o => o.id !== id); })) {
      if (draft.id === id) { draft = newDraft(); saveDraft(); }
      dlg.close(); render(); toast('Registro eliminado');
    }
  },

  export: async () => {
    const now = Date.now(), name = `copia-stock-${today()}.json`, text = JSON.stringify({ ...db, ultimaCopia: now });
    const file = new File([text], name, { type: 'application/json' });
    let shared = false;
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); shared = true; } catch (e) { if (e.name === 'AbortError') return; }
    }
    if (!shared) {
      const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
    }
    commit(() => { db.ultimaCopia = now; }); render(); toast(shared ? 'Copia guardada' : 'Copia guardada en Descargas');
  },
  import: () => $('#file').click()
};
function pastServices() {
  const m = new Map();
  for (const o of db.operaciones) for (const i of o.items) if (i.tipo === 'servicio') m.set(fold(i.nombre), i);
  return m;
}

/* ---------- cotización por internet ---------- */
async function fetchRate() {
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(10000), cache: 'no-store' });
    const j = await res.json(), v = Math.round(j.rates.PYG);
    return res.ok && j.result === 'success' && v > 1000 && v < 100000 ? { v, fecha: j.time_last_update_unix * 1000 } : null;
  } catch { return null; }
}
const applyRate = r => Object.assign(db, { cambio: r.v, cambioFecha: r.fecha, cambioVisto: Date.now() });
// Cotización escrita dentro de un producto o servicio: queda fija, como la puesta a mano.
const setTyped = v => { if (v !== db.cambio) { db.cambio = v; db.cambioAuto = false; } };
// Un registro nuevo sin guardar usa siempre la cotización actual.
function repriceDraft() {
  if (draft.id) return;
  for (const i of draft.items) if (i.usd != null) Object.assign(i, { cambio: db.cambio, precio: i.usd >= 0 ? toGs(i.usd) : -1 });
  saveDraft();
}
let rateBusy = false;
async function autoRate() {
  if (rateBusy || !db.cambioAuto || !navigator.onLine || Date.now() - db.cambioVisto < 6 * 36e5) return;
  rateBusy = true;
  const r = await fetchRate();
  // No tocar la pantalla mientras se está escribiendo.
  while (r && (dlg.open || document.activeElement?.matches('input,select'))) await new Promise(k => setTimeout(k, 1000));
  rateBusy = false;
  if (r && db.cambioAuto && commit(() => applyRate(r))) { repriceDraft(); render(); }
}
addEventListener('online', autoRate);

/* ---------- eventos ---------- */
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) acts[b.dataset.act](b.dataset.id); else if (e.target === dlg) { const r = dlg.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) dlg.close(); } });
dlg.addEventListener('submit', e => { e.preventDefault(); if (onSubmit(e.target)) { dlg.close(); render(); } });
document.addEventListener('input', e => {
  const t = e.target, s = t.dataset;
  if (s.d) { draft[s.d] = t.value; saveDraft(); }
  else if (s.l) {
    const i = draft.items[s.n], v = num(t.value);
    // NaN no se puede guardar como borrador: se usa -1 para marcar "sin completar".
    i[s.l] = Number.isNaN(v) ? -1 : s.l === 'precio' ? Math.round(v) : v;
    if (s.l === 'usd') { i.precio = v >= 0 ? toGs(v, i.cambio) : -1; $('#gs' + s.n).textContent = money(Math.max(0, i.precio)); }
    saveDraft(); $('#tot').textContent = money(total(draft.items)); }
  else if ('q' in s) { ui.q = t.value; $('#list').innerHTML = stockList(); }
  else if ('cat' in s) { ui.cat = t.value; $('#list').innerHTML = stockList(); }
  else if (t.id === 'pq') $('#pl').innerHTML = pickList();
  else if (['mon', 'precio', 'cambio'].includes(t.name)) showConv(t.form);
  else if (t.name === 'cat') { $('#newcat').hidden = t.value !== '+'; if (t.value === '+') $('#newcat input').focus(); }
  else if (t.name === 'nombre' && t.list) {
    const p = pastServices().get(fold(t.value)), f = t.form;
    if (p) { f.mon.value = p.usd != null ? 'USD' : 'PYG'; f.precio.value = fmt(p.usd ?? p.precio); showConv(f); if (db.categorias.some(c => c.id === p.cat)) { f.cat.value = p.cat; $('#newcat').hidden = true; } }
  }
});
document.addEventListener('change', e => {
  const t = e.target, k = t.dataset.s;
  if (k) { commit(() => { db[k] = t.value.trim() || blank()[k]; }); render(); toast('Cambio guardado'); }
});
$('#file').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  let next; try { next = normalize(JSON.parse(await f.text())); } catch { return alert('Ese archivo no es una copia válida de esta app. No se cambió nada.'); }
  if (!confirm(`La copia tiene ${next.productos.length} productos y ${next.operaciones.length} registros. Va a reemplazar todo lo que hay ahora en este celular. ¿Continuar?`)) return;
  if (commit(() => { db = next; })) { draft = newDraft(); saveDraft(); go('totales'); toast('Datos recuperados'); }
});
// Otra pestaña abierta cambió los datos: usar los nuevos.
addEventListener('storage', e => { if (e.key === KEY && e.newValue) { db = load(); if (dlg.open) dlg.close(); render(); } });
// Al volver a la app otro día, "Hoy" se actualiza.
document.addEventListener('visibilitychange', () => { if (!document.hidden) autoRate(); if (!document.hidden && !dlg.open && ui.tab === 'totales') render(); });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
render();
autoRate();
