// RADAR · Links exactos de productos
// Las IA a veces devuelven links genéricos (búsquedas, portadas) o publicaciones que ya no existen.
// Este módulo reconoce si un link es una publicación exacta, lo verifica abriéndolo y, si no hay ninguno
// válido, arma links de búsqueda que siempre funcionan (Mercado Libre, AliExpress, Amazon, Google Shopping).

// diagnóstico de cada fuente (se guarda en docs/diagnostico.json para revisar qué funciona desde la nube)
export const DIAG = {};
const anotar = (k, v) => { DIAG[k] ||= {}; DIAG[k][v] = (DIAG[k][v] || 0) + 1 };
const UA_NAV = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36';

const EXACTOS = [
  ['Mercado Libre', /mercadolibre\.com\.ar\/(?:.*\/p\/MLA\d+|.*MLA-?\d{6,})|articulo\.mercadolibre\.com\.ar\/MLA-?\d+/i],
  ['AliExpress', /aliexpress\.[a-z.]+\/item\/\d+/i],
  ['Amazon', /amazon\.[a-z.]+\/(?:[^?]*\/)?(?:dp|gp\/product)\/[A-Z0-9]{10}/i],
  ['Temu', /temu\.com\/[^?]*-g-\d+\.html/i],
  ['Alibaba', /alibaba\.com\/product-detail\//i],
  ['Shein', /shein\.com\/[^?]*-p-\d+/i],
  ['CJ Dropshipping', /cjdropshipping\.com\/product\//i],
  ['DHgate', /dhgate\.com\/product\//i],
];
const GENERICO = /\/(search|buscar|busqueda|listado|wholesale|s\?|w\/|category|categoria|c\/)|[?&](q|k|keyword|SearchText)=|listado\.mercadolibre|vertexaisearch|google\.[a-z.]+\/search/i;

export function plataformaExacta(url) {
  const u = String(url || '');
  if (!/^https?:\/\//i.test(u)) return null;
  for (const [n, re] of EXACTOS) if (re.test(u)) return n;
  // otras tiendas: aceptar páginas de producto con ruta propia (no búsquedas ni portadas)
  try { const x = new URL(u); if (!GENERICO.test(u) && x.pathname.split('/').filter(Boolean).length >= 1 && x.pathname.length > 8) return x.hostname.replace(/^www\./, '') } catch { }
  return null;
}

// Abre el link y confirma que sigue siendo una publicación (si redirige a una búsqueda, no sirve)
export async function verificar(url, nombre = '') {
  try {
    const r = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(12000), headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36', 'Accept-Language': 'es-AR,es;q=0.9' } });
    const final = r.url || url;
    try { anotar('pagina ' + new URL(url).hostname.replace(/^www\./, ''), r.status) } catch { }
    if (r.status === 403 || r.status === 429 || r.status === 503) return { ok: null, final }; // el sitio no deja verificar: se acepta si el formato es de publicación
    if (r.status >= 400) return { ok: false, final };
    if (GENERICO.test(final) && !GENERICO.test(url)) return { ok: false, final }; // la publicación ya no existe y mandó a una búsqueda
    const t = (await r.text()).slice(0, 400000);
    // publicación inexistente, pausada o finalizada (Mercado Libre igual responde 200 y muestra recomendados)
    if (/publicaci[oó]n no disponible|ya no est[aá] disponible|publicaci[oó]n (pausada|finalizada)|VIP37-|no encontramos la publicaci/i.test(t)) { anotar('pagina no disponible', 1); return { ok: false, final } }
    const titulo = ((t.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) || t.match(/<title>([^<]+)<\/title>/i) || [])[1] || '').replace(/\s*\|\s*Mercado\s*Libre.*$/i, '').trim();
    // la página tiene que ser del MISMO producto
    if (nombre && titulo && parecido(nombre, titulo) < 0.4) { anotar('pagina de otro producto', 1); return { ok: false, final, titulo } }
    // foto: solo la principal de la publicación (og:image), nunca imágenes sueltas de la página
    const im = (t.match(/<meta[^>]+(?:property|name)=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i) || t.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']og:image["']/i) || [])[1];
    const elegida = im && /^https?:\/\//.test(im) && !/no-?photo|placeholder|logo/i.test(im) ? im.replace(/&amp;/g, '&') : null;
    try { anotar('foto en ' + new URL(url).hostname.replace(/^www\./, ''), elegida ? 'encontrada' : 'sin foto') } catch { }
    return { ok: true, final, imagen: elegida, titulo };
  } catch { return { ok: null, final: url } }
}

// Foto oficial de una publicación de Mercado Libre usando su API pública (cuando la página no deja leer la foto)
// Token de la aplicación de Mercado Libre (gratis, se crea en developers.mercadolibre.com.ar) para usar la API oficial
let TOKEN_ML = null;
async function tokenML() {
  const id = process.env.ML_CLIENT_ID, sec = process.env.ML_CLIENT_SECRET;
  if (!id || !sec) return null;
  if (TOKEN_ML && TOKEN_ML.vence > Date.now()) return TOKEN_ML.t;
  try {
    const r = await fetch('https://api.mercadolibre.com/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: `grant_type=client_credentials&client_id=${encodeURIComponent(id)}&client_secret=${encodeURIComponent(sec)}`, signal: AbortSignal.timeout(15000) });
    anotar('token mercadolibre', r.status);
    const j = await r.json(); if (j.access_token) { TOKEN_ML = { t: j.access_token, vence: Date.now() + ((j.expires_in || 21600) - 300) * 1000 }; return TOKEN_ML.t }
  } catch { anotar('token mercadolibre', 'error') }
  return null;
}
export async function imagenML(url) {
  const id = (String(url).match(/MLA-?(\d{6,})/i) || [])[1]; if (!id) return null;
  const tk = await tokenML(), hdr = tk ? { Authorization: 'Bearer ' + tk } : {};
  const catalogo = /\/p\/MLA/i.test(url);
  for (const u of catalogo ? [`https://api.mercadolibre.com/products/MLA${id}`, `https://api.mercadolibre.com/items/MLA${id}`] : [`https://api.mercadolibre.com/items/MLA${id}`, `https://api.mercadolibre.com/products/MLA${id}`]) {
    try { const r = await fetch(u, { headers: hdr, signal: AbortSignal.timeout(10000) }); anotar('api mercadolibre', r.status); if (!r.ok) continue; const j = await r.json(); const f = j.pictures?.[0]; const im = f?.secure_url || f?.url; if (im) return im.replace(/^http:/, 'https:') } catch { }
  }
  return null;
}

// Foto EXACTA de una publicación cuando la página bloquea la lectura directa:
// 1) API de Mercado Libre; 2) lector de páginas r.jina.ai (lee la publicación desde otro servidor);
// 3) buscador de imágenes, aceptando SOLO imágenes que provienen de esa misma publicación.
export async function imagenExacta(url, nombre = '') {
  if (!url) return null;
  if (/mercadolibre/i.test(url)) { const im = await imagenML(url); if (im) return im }
  if ((imagenExacta.usos = (imagenExacta.usos || 0) + 1) <= 25) try {
    const r = await fetch('https://r.jina.ai/' + url, { headers: { 'X-With-Images-Summary': 'true', 'X-Return-Format': 'markdown' }, signal: AbortSignal.timeout(15000) });
    anotar('lector jina', r.status);
    if (r.ok) {
      const t = await r.text();
      if (/publicaci[oó]n no disponible|ya no est[aá] disponible|VIP37-/i.test(t)) return null;
      const tit = (t.match(/^Title:\s*(.+)$/m) || [])[1] || '';
      if (nombre && tit && parecido(nombre, tit) < 0.4) return null;
      const urls = [...t.matchAll(/!\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/g)].map(m => m[1]).filter(u => !/\.svg|logo|icon|sprite|avatar|badge|banner|placeholder|no-?photo/i.test(u));
      const ml = urls.find(u => /mlstatic\.com\/.*D_(?:NQ_)?(?:Q_)?NP/i.test(u));
      const ali = urls.find(u => /alicdn\.com\/kf\//i.test(u));
      const am = urls.find(u => /m\.media-amazon\.com\/images\/I\//i.test(u));
      const im = ml || ali || am || urls[0];
      if (im) return im.replace(/-(?:I|V|O)\.(webp|jpg)$/i, '-O.$1');
    }
  } catch { anotar('lector jina', 'error') }
  const id = (String(url).match(/MLA-?(\d{6,})/i) || String(url).match(/item\/(\d{8,})/) || String(url).match(/dp\/([A-Z0-9]{10})/) || [])[1];
  if (id) { const b = await buscarImagen(id, id); if (b) return b.imagen }
  return null;
}

// Foto de referencia por búsqueda de imágenes (DuckDuckGo y, si falla, Bing), eligiendo la de título más parecido.
const palabras = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !['para', 'con', 'kit', 'set', 'los', 'las', 'del'].includes(w));
const parecido = (a, b) => { const x = palabras(a), y = palabras(b); if (!x.length || !y.length) return 0; return x.filter(w => y.includes(w)).length / Math.min(x.length, y.length) };
export async function buscarImagen(nombre, idExacto = null) {
  const q = String(nombre).slice(0, 90);
  const ok = x => !idExacto || String(x.fuente || '').includes(idExacto);
  try {
    const h = await (await fetch(`https://duckduckgo.com/?q=${encodeURIComponent(q)}&iax=images&ia=images`, { headers: { 'User-Agent': UA_NAV }, signal: AbortSignal.timeout(12000) })).text();
    const vqd = (h.match(/vqd=["']?([\d-]+)["']?/) || [])[1];
    if (vqd) {
      const r = await fetch(`https://duckduckgo.com/i.js?l=ar-es&o=json&q=${encodeURIComponent(q)}&vqd=${vqd}&f=,,,,,&p=1`, { headers: { 'User-Agent': UA_NAV, Referer: 'https://duckduckgo.com/' }, signal: AbortSignal.timeout(12000) });
      anotar('imagenes duckduckgo', r.status);
      if (r.ok) {
        const lista = ((await r.json()).results || []).map(x => ({ imagen: x.image, miniatura: x.thumbnail, titulo: x.title, fuente: x.url, sc: parecido(nombre, x.title) + (/mercadolibre|aliexpress|amazon/i.test(x.url) ? 0.2 : 0) }));
        const mejor = (idExacto ? lista.filter(ok) : lista).sort((a, b) => b.sc - a.sc)[0];
        if (mejor && (idExacto || mejor.sc >= 0.5)) return { imagen: mejor.imagen, miniatura: mejor.miniatura, fuente: mejor.fuente, origen: 'DuckDuckGo' };
      }
    } else anotar('imagenes duckduckgo', 'sin token');
  } catch (e) { anotar('imagenes duckduckgo', 'error') }
  try {
    const r = await fetch(`https://www.bing.com/images/search?q=${encodeURIComponent(q)}&form=HDRSC2&first=1`, { headers: { 'User-Agent': UA_NAV, 'Accept-Language': 'es-AR' }, signal: AbortSignal.timeout(12000) });
    anotar('imagenes bing', r.status);
    if (r.ok) {
      const html = await r.text();
      const lista = [...html.matchAll(/m="(\{[^"]+\})"/g)].map(m => { try { return JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&')) } catch { return null } }).filter(Boolean)
        .map(x => ({ imagen: x.murl, miniatura: x.turl, titulo: x.t, fuente: x.purl, sc: parecido(nombre, x.t) + (/mercadolibre|aliexpress|amazon/i.test(x.purl) ? 0.2 : 0) }));
      const mejor = (idExacto ? lista.filter(ok) : lista).sort((a, b) => b.sc - a.sc)[0];
      if (mejor && (idExacto || mejor.sc >= 0.5)) return { imagen: mejor.imagen, miniatura: mejor.miniatura, fuente: mejor.fuente, origen: 'Bing' };
    }
  } catch { anotar('imagenes bing', 'error') }
  return null;
}

// Busca la publicación REAL del producto en el listado de Mercado Libre: toma el resultado cuyo título más se parece
// y devuelve su link y su foto (la foto del listado lleva el mismo título del producto en el texto alternativo).
export async function buscarEnML(nombre) {
  // búsqueda con las palabras principales (los nombres muy largos no dan resultados)
  const b = busquedas(palabras(nombre).slice(0, 6).join(' ') || nombre).mercadolibre;
  const pares = (html) => {
    const imgs = [...html.matchAll(/<img\b[^>]*>/gi)].map(m => m[0]).map(tag => ({ alt: (tag.match(/\balt=["']([^"']+)["']/i) || [])[1] || '', src: (tag.match(/\b(?:data-src|src)=["'](https:\/\/http2\.mlstatic\.com\/[^"']+)["']/i) || [])[1] || '' })).filter(x => x.alt && x.src);
    const links = [...html.matchAll(/<a\b[^>]*href=["'](https:\/\/(?:articulo\.|www\.)mercadolibre\.com\.ar\/[^"'#?]*(?:MLA-?\d+|\/p\/MLA\d+)[^"'#]*)["'][^>]*>([\s\S]{0,400}?)<\/a>/gi)].map(m => ({ url: m[1], txt: m[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() }));
    return { imgs, links };
  };
  const elegir = ({ imgs, links }) => {
    const img = imgs.map(x => ({ ...x, sc: parecido(nombre, x.alt) })).sort((a, c) => c.sc - a.sc)[0];
    const lnk = links.map(x => ({ ...x, sc: parecido(nombre, x.txt) + (img && parecido(img.alt, x.txt) > 0.8 ? 0.5 : 0) })).sort((a, c) => c.sc - a.sc)[0];
    if (!lnk || lnk.sc < 0.6) return null;
    return { url: lnk.url, imagen: img && img.sc >= 0.6 ? img.src.replace(/-[IV]\.(webp|jpg)$/i, '-O.$1') : null, titulo: lnk.txt };
  };
  try {
    const r = await fetch(b, { headers: { 'User-Agent': UA_NAV, 'Accept-Language': 'es-AR' }, signal: AbortSignal.timeout(15000) });
    anotar('listado mercadolibre', r.status);
    if (r.ok) { const e = elegir(pares(await r.text())); if (e) return e }
  } catch { anotar('listado mercadolibre', 'error') }
  try {
    const r = await fetch('https://r.jina.ai/' + b, { headers: { 'X-Return-Format': 'html' }, signal: AbortSignal.timeout(20000) });
    anotar('listado por jina', r.status);
    if (r.ok) { const e = elegir(pares(await r.text())); if (e) return e }
  } catch { anotar('listado por jina', 'error') }
  // Mercado Libre bloquea a los servidores de GitHub: se usa Bing Imágenes, aceptando solo fotos que vienen de una
  // publicación real de Mercado Libre (link MLA) y cuyo título coincide con el producto.
  return await buscarEnBing(nombre, /mercadolibre\.com\.ar\/.*(MLA-?\d+|\/p\/MLA\d+)/i, 'mercadolibre.com.ar');
}

export async function buscarEnBing(nombre, patronPagina, extra = '') {
  const q = (palabras(nombre).slice(0, 7).join(' ') || String(nombre).slice(0, 80)) + (extra ? ' site:' + extra : '');
  try {
    const r = await fetch(`https://www.bing.com/images/search?q=${encodeURIComponent(q)}&form=HDRSC2&first=1`, { headers: { 'User-Agent': UA_NAV, 'Accept-Language': 'es-AR' }, signal: AbortSignal.timeout(12000) });
    anotar('bing ' + (extra || 'general'), r.status);
    if (!r.ok) return null;
    const html = await r.text();
    const lista = [...html.matchAll(/m="(\{[^"]+\})"/g)].map(m => { try { return JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&')) } catch { return null } }).filter(Boolean)
      .filter(x => x.murl && x.purl && (!patronPagina || patronPagina.test(x.purl))).map(x => ({ url: x.purl.split('#')[0], imagen: x.murl, miniatura: x.turl, titulo: x.t, sc: parecido(nombre, x.t) }));
    const mejor = lista.sort((a, c) => c.sc - a.sc)[0];
    if (mejor && mejor.sc >= 0.7) { anotar('bing ' + (extra || 'general'), 'coincide'); return { url: mejor.url, imagen: mejor.imagen, miniatura: mejor.miniatura, titulo: mejor.titulo, origen: 'Bing (publicación real)' } }
    anotar('bing ' + (extra || 'general'), 'sin coincidencia');
  } catch { anotar('bing ' + (extra || 'general'), 'error') }
  return null;
}

export function busquedas(nombre) {
  const q = String(nombre || '').replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();
  const guiones = q.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, '-');
  return {
    mercadolibre: `https://listado.mercadolibre.com.ar/${guiones}`,
    aliexpress: `https://www.aliexpress.com/w/wholesale-${encodeURIComponent(q).replace(/%20/g, '-')}.html`,
    amazon: `https://www.amazon.com/s?k=${encodeURIComponent(q)}`,
    google: `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(q)}`,
  };
}

// Elige el mejor link de un producto: primero una publicación exacta y verificada; si no hay, búsquedas
export async function mejorLink(nombre, candidatos, verificarLinks = true) {
  const vistos = new Set();
  const lista = candidatos.filter(c => c?.url && !vistos.has(c.url) && vistos.add(c.url));
  let dudoso = null;
  for (const c of lista) {
    const plat = plataformaExacta(c.url);
    if (!plat) continue;
    if (!verificarLinks) return { url: c.url, plataforma: c.plataforma || plat, exacto: true, verificado: false, busquedas: busquedas(nombre), v: 2 };
    const v = await verificar(c.url, nombre);
    if (v.ok === true) return { url: v.final || c.url, plataforma: c.plataforma || plat, exacto: true, verificado: true, imagen: v.imagen || await imagenExacta(v.final || c.url, nombre), busquedas: busquedas(nombre), v: 2 };
    if (v.ok === null && !dudoso) dudoso = { url: c.url, plataforma: c.plataforma || plat, exacto: true, verificado: false, imagen: await imagenExacta(c.url, nombre), busquedas: busquedas(nombre), v: 2 };
  }
  if (dudoso && !/mercadolibre/i.test(dudoso.url)) return dudoso;
  // ninguno de los links sirve (o no se pudo comprobar): buscar la publicación real en Mercado Libre
  if (verificarLinks) { const m = await buscarEnML(nombre); if (m) return { url: m.url, plataforma: 'Mercado Libre', exacto: true, verificado: true, imagen: m.imagen, busquedas: busquedas(nombre), v: 2 } }
  if (dudoso) return dudoso;
  const b = busquedas(nombre);
  return { url: b.mercadolibre, plataforma: 'Búsqueda en Mercado Libre', exacto: false, verificado: false, busquedas: b, v: 2 };
}

// Candidatos de un producto de RADAR (orden de preferencia: Mercado Libre, fuente principal, proveedores, otros mercados)
export function candidatosProducto(p) {
  const pm = p.precios_mercados || [];
  return [
    ...pm.filter(m => /mercado ?libre/i.test(m.mercado || '')).map(m => ({ url: m.url, plataforma: 'Mercado Libre' })),
    { url: p.fuente_principal?.url, plataforma: p.fuente_principal?.plataforma },
    ...(p.proveedores || []).map(x => ({ url: x.url, plataforma: x.plataforma || x.proveedor })),
    ...pm.map(m => ({ url: m.url, plataforma: m.mercado })),
  ];
}
