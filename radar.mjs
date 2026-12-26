// RADAR en la nube: corre solo cada hora en GitHub (gratis), busca y analiza productos, aprende y se mejora.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { usarConfig, evaluar, rentabWeb, num, ars, pct } from './lib/calc.mjs';
import { crearIA, usarMock } from './lib/ia.mjs';
import { encriptar, desencriptar } from './lib/cripto.mjs';
import { validarEstrategia } from './test/prueba.mjs';
import { mejorLink, candidatosProducto, imagenExacta, buscarEnML, DIAG } from './lib/links.mjs';

const RAIZ = path.dirname(fileURLToPath(import.meta.url));
const R = p => path.join(RAIZ, p);
const env = process.env;
const CLAVE = env.RADAR_CLAVE;
const INICIO = Date.now(), LIMITE_MS = (+env.LIMITE_MIN || 30) * 60000;
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const esperar = ms => new Promise(r => setTimeout(r, env.MOCK ? 0 : ms));
const ahora = () => new Date().toISOString();
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const hayTiempo = () => Date.now() - INICIO < LIMITE_MS;

if (!CLAVE || CLAVE.length < 6) { console.error('Falta el secreto RADAR_CLAVE (tu contraseña, mínimo 6 caracteres).'); process.exit(1) }
if (!env.GEMINI_KEY && !env.GROQ_KEY && !env.MOCK) { console.error('Falta al menos un secreto: GEMINI_KEY o GROQ_KEY.'); process.exit(1) }

// ------------------------------------------------------------ estado (encriptado)
const ARCH = R('data/estado.enc');
let E = { productos: {}, conocimiento: {}, actividad: [], ultimos: {}, cola_wa: [], ia: {}, vuelta: 0 };
if (fs.existsSync(ARCH)) {
  try { E = { ...E, ...desencriptar(fs.readFileSync(ARCH, 'utf8'), CLAVE) } }
  catch (e) { console.error('No se pudo abrir data/estado.enc: la contraseña RADAR_CLAVE no coincide con la que se usó antes.'); process.exit(1) }
}
const config = JSON.parse(fs.readFileSync(R('config.json'), 'utf8'));
let CFG = usarConfig({ ...config, dolar_oficial: E.dolar || 1450 });
const ia = crearIA(E, { gemini: env.GEMINI_KEY, groq: env.GROQ_KEY });
if (env.MOCK) usarMock((await import(pathToFileURL(R('test/mock.mjs')).href)).respuesta);
let EST = await import(pathToFileURL(R('lib/estrategia.mjs')).href + '?v=' + Date.now());

function registrar(tipo, detalle) { E.actividad.unshift({ tipo, detalle, fecha: ahora() }); E.actividad = E.actividad.slice(0, 80); log(tipo, '-', detalle) }
const horasDesde = k => E.ultimos[k] ? (Date.now() - new Date(E.ultimos[k])) / 36e5 : 1e9;
const marcar = k => { E.ultimos[k] = ahora() };
const cupo = () => ia.usadas() < (config.max_consultas_ia_por_dia || 160) && hayTiempo();
const prods = () => Object.entries(E.productos).map(([k, p]) => ({ id: k, ...p, ev: evaluar(p) }));
const slug = t => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || id();
const hoyAR = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' });
function contarHoy(ev) { if (!E.hoy || E.hoy.dia !== hoyAR()) E.hoy = { dia: hoyAR(), analizados: 0, aprobados: 0 }; E.hoy.analizados++; if (ev?.veredicto === 'VENDER') E.hoy.aprobados++ }
const analizadosHoy = () => (E.hoy && E.hoy.dia === hoyAR()) ? E.hoy.analizados : 0;
const conoc = tipo => Object.values(E.conocimiento).filter(c => c.tipo === tipo).sort((a, b) => a.fecha < b.fecha ? 1 : -1);

// ------------------------------------------------------------ criterios y prompts
const CRITERIOS = () => {
  const ps = prods();
  return `CRITERIOS DEL VENDEDOR (Argentina). Vende en Mercado Libre y en su propia página web.
1) Lo más importante: VENTAS ASEGURADAS. "ventas_comprobadas": true solo con evidencia concreta encontrada hoy ("+X vendidos" en Mercado Libre, ventas en Amazon/AliExpress/Temu, rankings de más vendidos, varios vendedores con ventas). Poné la evidencia con URL exacta en "prueba_de_ventas". Nunca inventes.
2) MERCADO LIBRE (después de comisión, costo fijo, envío, IVA, publicidad, impuestos e importación) tiene que cumplir al menos una: A) precio de venta ≥ ${CFG.margen_minimo_pct}% sobre el precio del proveedor y con ganancia; o B) ganancia limpia ≥ ${CFG.ml_ganancia_min_pct_costo}% del costo del producto puesto en Argentina.
3) PÁGINA WEB propia: ganancia limpia ≥ ${CFG.web.margen_min_pct_precio}% del precio de venta, después de producto, plataforma, pasarela de pago, publicidad, envío e impuestos.
4) Los productos de menos de $30.000 casi nunca cumplen en Mercado Libre: priorizá precio medio o alto, kits, combos y productos livianos con proveedor barato.
5) El capital y la condición fiscal NO importan. Evitá ANMAT/ENACOM y marcas registradas.
6) Compará en TODAS las plataformas: Mercado Libre Argentina, Amazon, AliExpress, Temu, Shein, eBay, Alibaba, 1688, DHgate, Made-in-China, CJ Dropshipping, Global Sources y proveedores/mayoristas LOCALES de Argentina.
Notas del vendedor: ${CFG.perfil.notas || '—'}. Dólar oficial: ${CFG.dolar_oficial}.
Indicaciones que el vendedor le dio a RADAR (respetarlas siempre): ${(E.notas || []).map(n => n.texto).slice(-30).join(' | ') || '—'}
${textoPreferencias()}
${E.plan_busqueda && Date.now() - new Date(E.plan_busqueda.fecha) < 48 * 36e5 ? `PLAN ACTUAL (por diagnóstico propio: ${E.plan_busqueda.diagnostico || ''}): ${(E.plan_busqueda.plan || []).join(' | ')}. Dejar de buscar: ${(E.plan_busqueda.evitar || []).join(', ')}` : ''}
Ya analizados (no repetir): ${ps.map(p => p.nombre).slice(-150).join(' | ') || 'ninguno'}
Aprobados hasta ahora: ${ps.filter(p => p.ev.veredicto === 'VENDER').map(p => p.nombre).slice(-30).join(' | ') || '—'}
Reglas aprendidas: ${conoc('regla').slice(0, 20).map(c => c.titulo).join(' | ') || '—'}`;
};
const ESQUEMA = `{"nombre","categoria","descripcion","peso_kg":número,"derecho_importacion_pct":número,
"imagen_url":"URL DIRECTA de la foto del producto (jpg/png/webp, por ejemplo de http2.mlstatic.com o ae01.alicdn.com) tomada de la publicación encontrada; vacío si no la tenés",
"fuente_principal":{"plataforma":"dónde lo encontraste","url":"link EXACTO de la publicación del producto (por ejemplo https://articulo.mercadolibre.com.ar/MLA-123456789-... o https://www.aliexpress.com/item/123456.html); NUNCA un link de búsqueda, categoría o portada"},
"costo_proveedor_usd":número,"precio_venta_sugerido_ars":número (precio para Mercado Libre),"precio_venta_web_ars":número (precio para la página web propia),
"proveedores":[{"proveedor","plataforma","tipo":"internacional|local","precio_usd":número,"precio_ars":número (solo locales),"moq":número,"url":"link exacto"}],
"precios_mercados":[{"mercado":"Argentina - Mercado Libre","precio":número,"moneda":"ARS","vendidos":"ej. +5mil vendidos","url":"link exacto"},{"mercado":"Amazon","precio","moneda","vendidos","url"},{"mercado":"AliExpress","precio","moneda","vendidos","url"},{"mercado":"Temu","precio","moneda","vendidos","url"}],
"demanda":{"nivel":"alta|media|baja","puntaje":0-100,"ventas_comprobadas":true/false,"unidades_vendidas_aprox":número,"prueba_de_ventas","tendencia","estacionalidad","meses_pico":[],"busquedas":"qué y cuánto busca la gente"},
"competencia":{"nivel","puntaje":0-100,"lider","como_diferenciarse"},"cliente_ideal","quejas_frecuentes":[],"riesgos_regulatorios":["ninguno" o lista],
"por_que_si":[],"por_que_no":[],"como_abaratar":[],"maxima_ganancia":["pasos concretos para ganar lo máximo"],
"alternativas_mejoradas":[{"nombre","mejora":"qué mejora en calidad o precio","proveedor","url","costo_usd":número,"precio_web_sugerido_ars":número}],
"plan_venta":{"titulo_ml","fotos","kit_o_combo","web"},"plan_publicidad":{"mercado_ads","meta_ads","tiktok","google","organico"},
"ventas_estimadas_mes":{"pesimista":número,"esperado":número,"optimista":número},"resumen"}`;

const mesActual = () => new Date().toLocaleDateString('es-AR', { month: 'long', timeZone: 'America/Argentina/Buenos_Aires' });

async function proponer(n, cond, segundo) {
  const extra = EST.instruccionesBusqueda({ vuelta: E.vuelta, mes: mesActual(), aprobados: prods().filter(p => p.ev.veredicto === 'VENDER').map(p => p.nombre) });
  const { datos } = await ia.json(`Hacé una búsqueda EXHAUSTIVA y GLOBAL en internet de ${n} productos DISTINTOS para vender en Argentina (Mercado Libre y página web propia) que cumplan estos criterios. Mirá los más vendidos de Mercado Libre por categoría, Amazon Best Sellers y Movers & Shakers, AliExpress y Temu, TikTok Shop, tendencias de Google y lo que la gente busca en esta temporada (hoy es ${new Date().toLocaleDateString('es-AR')}). Incluí productos que venden más de 1000 unidades para los que se pueda conseguir una versión mejor o más barata.
${cond ? 'Pedido del vendedor: ' + cond : extra}
${CRITERIOS()}
Devolvé SOLO un JSON: lista de objetos {"producto":"nombre específico","motivo":"prueba de ventas encontrada"}.`, true);
  const ya = new Set(Object.values(E.productos).map(p => String(p.nombre).toLowerCase()));
  // acepta cualquier forma de lista que devuelva la IA
  let lista = Array.isArray(datos) ? datos : (datos.productos || datos.items || datos.lista || datos.resultados || Object.values(datos).find(v => Array.isArray(v)) || []);
  lista = lista.map(x => typeof x === 'string' ? { producto: x } : { ...x, producto: x.producto || x.nombre || x.name || x.titulo || x.product || x.title }).filter(x => x && x.producto);
  const nuevos = lista.filter(x => !ya.has(String(x.producto).toLowerCase()));
  if (!nuevos.length && !segundo) { log('Búsqueda vacía, reintento de otra forma'); return proponer(Math.min(n, 8), (cond ? cond + '. ' : '') + 'Respondé SOLO con la lista JSON, sin texto antes ni después, sin citas entre corchetes. Si no encontrás evidencia exacta, igual proponé los productos más prometedores con ventas visibles en Mercado Libre.', true) }
  if (!nuevos.length) registrar('exploracion', `La búsqueda devolvió ${lista.length} productos y ninguno nuevo`);
  return nuevos;
}
async function analizar(nombre, origen) {
  const { datos, fuentes, web } = await ia.json(`Hacé un análisis MINUCIOSO del producto "${nombre}" para venderlo en Argentina en Mercado Libre y en una página web propia, comprándolo al proveedor más conveniente (internacional o local).
Buscá en internet y COMPARÁ en todas las plataformas: publicaciones reales de Mercado Libre Argentina con "+X vendidos", Amazon, AliExpress, Temu, Shein, eBay; proveedores en Alibaba, 1688, DHgate, Made-in-China, CJ Dropshipping y mayoristas/fabricantes ARGENTINOS (con precio en pesos). Para cada uno: precio, unidades vendidas, MOQ y el LINK EXACTO de la publicación. Conseguí la URL directa de la FOTO del producto.
Incluí tendencia, estacionalidad y meses pico, qué busca la gente, quejas, regulaciones, cómo obtener la MÁXIMA ganancia y, si vende mucho (más de 1000 unidades), alternativas de mejor calidad o menor costo para la página web con su costo y precio sugerido.
${CRITERIOS()}
Devolvé SOLO un JSON con esta forma (números como números, sin texto extra):
${ESQUEMA}`, true);
  // acepta el análisis aunque venga envuelto o con otros nombres de campo
  let p = Array.isArray(datos) ? datos[0] : datos;
  if (p && typeof p === 'object' && !p.nombre && !p.precio_venta_sugerido_ars) {
    const dentro = Object.values(p).filter(v => v && typeof v === 'object' && !Array.isArray(v)).sort((a, b) => Object.keys(b).length - Object.keys(a).length)[0];
    if (dentro && Object.keys(dentro).length >= 5) p = dentro;
  }
  if (!p || typeof p !== 'object') throw new Error('análisis vacío');
  p.nombre = p.nombre || p.producto || p.name || p.titulo || nombre;
  if (!p.costo_proveedor_usd && !(p.proveedores || []).length) throw new Error('el análisis no trajo precio de proveedor');
  Object.assign(p, { fuentes: [...(p.fuentes || []), ...(fuentes || [])].slice(0, 15), origen, creado: ahora(), busqueda_web: web });
  // link exacto y verificado de la publicación (o búsqueda en Mercado Libre si no hay uno válido)
  try { p.link = await mejorLink(p.nombre, candidatosProducto(p)) } catch { }
  try { const f = await fotoDe(p); if (f) { p.foto = { ...f, fecha: ahora(), v: 2 }; p.imagen_url = f.imagen; p.imagen_ok = true } } catch { }
  let k = slug(p.nombre); if (E.productos[k]) k += '-' + id().slice(-4);
  E.productos[k] = p;
  const ev = evaluar(p); contarHoy(ev);
  if (ev.veredicto === 'VENDER') { encolarWhatsApp(k, p, ev); registrar('oportunidad', 'Producto encontrado: ' + p.nombre) }
  return { k, ev };
}

async function enParalelo(items, f, n = 3) { const res = []; for (let i = 0; i < items.length; i += n) { if (!cupo()) break; res.push(...await Promise.all(items.slice(i, i + n).map(x => f(x).catch(e => ({ error: e }))))); guardar() } return res }
// ------------------------------------------------------------ WhatsApp (solo de 10 a 13 y de 17 a 22, hora de Argentina)
function encolarWhatsApp(k, p, ev) {
  if (E.productos[k]?.descartado || afinidad(p) <= -20) return; // no avisar lo que el vendedor no quiere
  const link = p.link?.url || p.fuente_principal?.url || (p.precios_mercados || []).find(m => m.url)?.url || '';
  const txt = `Producto encontrado: ${p.nombre}\nConviene en: ${(ev.canales || []).join(' y ')}\nMercado Libre: precio ${ars(ev.r.precio)}, ganancia ${ars(ev.r.ganancia)} por unidad\nTu web: precio ${ars(ev.w.precio)}, ganancia ${ars(ev.w.ganancia)} por unidad\nVentas: ${String(p.demanda?.prueba_de_ventas || '').slice(0, 150)}\n${link}${PAGINA ? '\nDetalle: ' + PAGINA : ''}`;
  E.cola_wa.push({ k, txt, creado: ahora() });
}
function horaArgentina() {
  const f = new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
  const h = +f.find(x => x.type === 'hour').value, m = +f.find(x => x.type === 'minute').value; return h * 60 + m;
}
const enHorario = () => { const t = horaArgentina(); return (config.whatsapp_horarios || [[10, 13], [17, 22]]).some(([a, b]) => t >= a * 60 && t <= b * 60) };
async function enviarWhatsApp(txt) {
  if (!env.WA_TELEFONO || !env.WA_APIKEY) throw new Error('faltan WA_TELEFONO o WA_APIKEY');
  // Opción GREEN-API (gratis, plan Developer): WA_APIKEY = green:ID_INSTANCIA:TOKEN  (o green:ID:TOKEN:https://xxxx.api.greenapi.com)
  const g = String(env.WA_APIKEY).trim().match(/^green:(\d+):([^:]+)(?::(https?:\/\/.+))?$/i);
  if (g) {
    const base = (g[3] || 'https://api.green-api.com').replace(/\/$/, '');
    const chatId = env.WA_TELEFONO.replace(/\D/g, '') + '@c.us';
    if (env.MOCK) { E.wa_enviados = (E.wa_enviados || 0) + 1; return }
    const r = await fetch(`${base}/waInstance${g[1]}/sendMessage/${g[2]}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chatId, message: txt }) });
    const t = await r.text(); if (!r.ok || !/idMessage/.test(t)) throw new Error('Green-API respondió: ' + t.slice(0, 160));
    return;
  }
  const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(env.WA_TELEFONO.replace(/[^\d+]/g, ''))}&text=${encodeURIComponent(txt)}&apikey=${encodeURIComponent(env.WA_APIKEY)}`;
  if (env.MOCK) { E.wa_enviados = (E.wa_enviados || 0) + 1; return }
  const r = await fetch(url); const t = await r.text();
  if (!r.ok || /error|invalid|not/i.test(t) && !/queued|sent|enviado/i.test(t)) throw new Error('CallMeBot respondió: ' + t.replace(/<[^>]+>/g, ' ').slice(0, 140));
}
async function despacharWhatsApp() {
  if (!E.cola_wa.length) return;
  if (!enHorario()) { log(`WhatsApp: ${E.cola_wa.length} avisos esperando el horario (10-13 y 17-22)`); return }
  if (!env.WA_TELEFONO || !env.WA_APIKEY) { log('WhatsApp no configurado'); return }
  let n = 0;
  while (E.cola_wa.length && n < 6) {
    const m = E.cola_wa[0];
    try { await enviarWhatsApp(m.txt); E.cola_wa.shift(); n++; registrar('whatsapp', 'Aviso enviado: ' + m.txt.split('\n')[0]); await esperar(8000) }
    catch (e) { registrar('error', 'WhatsApp: ' + e.message); break }
  }
}

// ------------------------------------------------------------ pedidos (formulario de la página → "issue" de GitHub)
const NUMS = { un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, quince: 15, veinte: 20 };
async function procesarPedido(texto) {
  texto = String(texto || '').replace(/^\s*pedido\s*:?\s*/i, '').trim();
  const an = texto.match(/^(?:analiz[aá]|analizame|investig[aá])\s+(?:el |la |los |las |un |una )?(.+)/i);
  // un link de publicación: se lee el título y las ventas de la página y se analiza ese producto
  const url = texto.match(/https?:\/\/\S+/)?.[0];
  if (url) {
    const html = await leerPagina(url);
    const titulo = (html.match(/<meta[^>]+property="og:title"[^>]+content="([^"]+)"/i) || html.match(/<title>([^<]+)<\/title>/i) || [])[1]?.replace(/\s*\|\s*Mercado\s*Libre.*$/i, '').trim();
    const vendidos = (textoPagina(html).match(/\+?\s*\d+(?:[.,]\d+)?\s*(?:mil)?\s*vendidos/i) || [])[0] || '';
    const nombre = titulo || texto.replace(url, '').replace(/^(?:analiz[aá]|analizame|investig[aá])\s*/i, '').trim() || url;
    const { k, ev } = await analizar(`${nombre} (publicación: ${url}${vendidos ? ', ' + vendidos : ''})`, 'pedido');
    E.productos[k].superventas = { vendidos, url_ml: url, fecha: ahora() };
    if (ev.veredicto !== 'VENDER' && (vendidosNum(E.productos[k]) >= MUCHAS_VENTAS || vendidos)) await alternativas(k);
    return ev.veredicto === 'VENDER' || E.productos[k].alternativas?.some(a => a.cumple) ? 1 : 0;
  }
  if (an) { const { k, ev } = await analizar(an[1], 'pedido'); if (ev.veredicto !== 'VENDER' && vendidosNum(E.productos[k]) >= MUCHAS_VENTAS) await alternativas(k); return ev.veredicto === 'VENDER' || E.productos[k].alternativas?.some(a => a.cumple) ? 1 : 0 }
  const m = texto.match(/(\d+|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|quince|veinte)\s+productos?/i);
  const N = Math.min(15, m ? (parseInt(m[1]) || NUMS[m[1].toLowerCase()] || 5) : 5);
  let buenos = 0, ronda = 0;
  while (buenos < N && ronda < 5 && cupo()) {
    ronda++;
    const cands = (await proponer(Math.min(N - buenos + 4, 12), texto)).slice(0, N - buenos + 4);
    if (!cands.length) break;
    const rs = await enParalelo(cands, async c => { try { return await analizar(c.producto, 'pedido') } catch (e) { registrar('error', c.producto + ': ' + e.message); return {} } });
    buenos += rs.filter(r => r?.ev?.veredicto === 'VENDER').length;
  }
  registrar('pedido', `Pedido "${texto}": ${buenos} productos para vender`);
  return buenos;
}
async function github(ruta, metodo, cuerpo) {
  if (!env.GITHUB_TOKEN || !env.GITHUB_REPOSITORY || env.MOCK) return;
  await fetch(`https://api.github.com/repos/${env.GITHUB_REPOSITORY}${ruta}`, { method: metodo, headers: { Authorization: 'Bearer ' + env.GITHUB_TOKEN, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }).catch(() => { });
}

// ------------------------------------------------------------ aprendizaje continuo
async function aprender() {
  const temas = EST.temas, tema = temas[(E.i_tema || 0) % temas.length]; E.i_tema = (E.i_tema || 0) + 1;
  const { datos, fuentes } = await ia.json(`Investigá en internet (información actual) el tema: "${tema}", para un vendedor de Argentina que vende en Mercado Libre y en su web. SOLO JSON: {"lecciones":[{"titulo","contenido":"concreto y accionable","confianza":1-5}]} (máximo 4).`, true);
  (datos.lecciones || []).forEach(l => E.conocimiento[id()] = { tipo: 'leccion', ...l, fuente: 'Investigación: ' + tema, url: fuentes?.[0]?.url || '', fecha: ahora() });
  registrar('aprendizaje', `Investigué "${tema}"`);
  const lec = Object.values(E.conocimiento).filter(c => c.tipo === 'leccion' || c.tipo === 'regla');
  if (lec.length >= 6 && cupo()) {
    const { datos: d2 } = await ia.json(`Resumí estas lecciones y reglas en un máximo de 25 reglas prácticas para vender en Argentina, sin duplicados ni contradicciones.
${JSON.stringify(lec.slice(-80).map(c => ({ t: c.titulo, c: c.contenido })))}
SOLO JSON: {"reglas":[{"titulo","contenido","confianza":1-5}]}`, false);
    if ((d2.reglas || []).length >= 4) {
      for (const [k, c] of Object.entries(E.conocimiento)) if (c.tipo === 'regla') delete E.conocimiento[k];
      d2.reglas.forEach(r => E.conocimiento[id()] = { tipo: 'regla', ...r, fuente: 'Resumen de lo aprendido', fecha: ahora() });
    }
  }
  // no guardar más de 300 lecciones
  const todas = Object.entries(E.conocimiento).filter(([, c]) => c.tipo === 'leccion').sort((a, b) => a[1].fecha < b[1].fecha ? 1 : -1);
  todas.slice(300).forEach(([k]) => delete E.conocimiento[k]);
}
async function videos() {
  const t = EST.temasVideo, tema = t[(E.i_yt || 0) % t.length]; E.i_yt = (E.i_yt || 0) + 1;
  const { datos } = await ia.json(`Buscá en internet 2 videos de YouTube recientes, con muchas vistas y de canales serios, sobre "${tema}" (preferentemente en español). SOLO JSON: {"videos":[{"titulo","canal","url":"https://www.youtube.com/watch?v=..."}]}`, true);
  for (const v of (datos.videos || []).filter(v => /youtu\.?be/.test(v.url || '')).slice(0, 2)) {
    if (!cupo()) break;
    const pedido = `Extraé las enseñanzas prácticas de este video sobre "${tema}" para un vendedor de Argentina. SOLO JSON: {"lecciones":[{"titulo","contenido":"concreto y accionable","confianza":1-5}]} (máximo 4).`;
    let texto; try { texto = await ia.video(v.url, pedido) } catch (e) { texto = (await ia.pedir(`Buscá en internet el contenido o resumen del video de YouTube ${v.url} ("${v.titulo}"). ${pedido}`, { web: true })).text }
    const d = ia.extraerJSON(texto);
    (d.lecciones || []).forEach(l => E.conocimiento[id()] = { tipo: 'leccion', ...l, fuente: 'YouTube: ' + (v.titulo || v.url) + (v.canal ? ' (' + v.canal + ')' : ''), url: v.url, fecha: ahora() });
    registrar('aprendizaje', `Estudié el video "${v.titulo || v.url}"`);
  }
}
async function capital() {
  const { datos, fuentes } = await ia.json(`Investigá en internet las tasas y rendimientos ACTUALES en Argentina (hoy ${new Date().toLocaleDateString('es-AR')}) para hacer rendir el capital ganado por un vendedor: plazo fijo, cuentas remuneradas, fondos money market, cauciones, bonos (CER, dólar linked, hard dollar), CEDEARs, acciones argentinas, obligaciones negociables, dólar MEP, y reinvertir en mercadería. Para cada una: rendimiento aproximado anual, riesgo, liquidez y cómo empezar. Datos reales y con fecha; no inventes.
SOLO JSON: {"resumen":"2 o 3 frases","inflacion_esperada":"dato y fuente","opciones":[{"nombre","rendimiento_aprox","riesgo":"bajo|medio|alto","liquidez","como_empezar","conviene_si"}],"estrategia_sugerida":"cómo repartir: parte para stock, parte para liquidez, parte para inversión"}`, true);
  for (const [k, c] of Object.entries(E.conocimiento)) if (c.tipo === 'capital') delete E.conocimiento[k];
  E.conocimiento['capital'] = { tipo: 'capital', titulo: 'Capital ' + new Date().toLocaleDateString('es-AR'), datos, fuentes: (fuentes || []).slice(0, 8), fecha: ahora() };
  registrar('capital', 'Actualicé las alternativas de inversión');
}
async function informe() {
  const top = prods().filter(p => p.ev.veredicto === 'VENDER').sort((a, b) => b.ev.puntaje - a.ev.puntaje).slice(0, 8)
    .map(p => ({ n: p.nombre, conviene_en: p.ev.canales, ganancia_ml: Math.round(p.ev.r.ganancia), ganancia_web: Math.round(p.ev.w.ganancia) }));
  const r = await ia.pedir(`Escribí el informe diario (markdown breve) para el vendedor. Hablá SOLO de los productos que conviene vender; NO menciones productos descartados ni problemas técnicos. Si no hay productos todavía, decilo en una frase y explicá qué vas a buscar. Escribí el nombre de cada producto EXACTAMENTE como figura en los datos (campo n), en negrita, para que el vendedor pueda tocarlo y ver su análisis. Secciones: 1) productos para vender hoy, con ganancia por unidad, 2) qué aprendí del mercado, 3) UNA acción concreta para hoy. Datos: ${JSON.stringify(top)}. Reglas aprendidas: ${conoc('regla').slice(0, 10).map(c => c.titulo).join(' | ')}`);
  E.conocimiento['informe'] = { tipo: 'informe', titulo: 'Informe del ' + new Date().toLocaleDateString('es-AR'), contenido: r.text, fecha: ahora() };
}

// ------------------------------------------------------------ auto-mejora: RADAR reescribe su propia estrategia y la prueba antes de usarla
async function autoMejora() {
  const ps = prods(), actual = fs.readFileSync(R('lib/estrategia.mjs'), 'utf8');
  const resumen = ps.slice(-150).map(p => ({ n: p.nombre, cat: p.categoria, v: p.ev.veredicto, precio: Math.round(p.ev.precio || 0), costo_usd: p.ev.costo, ml: p.ev.r ? Math.round(p.ev.r.ganancia) : null, web: p.ev.w ? Math.round(p.ev.w.ganancia) : null, ventas: p.ev.ventas }));
  const r = await ia.pedir(`Sos el sistema RADAR y te estás auto-mejorando. Este es tu archivo de estrategia actual (JavaScript, módulo ES):
\`\`\`js
${actual}
\`\`\`
Estos son tus resultados (v = veredicto; ml y web = ganancia por unidad en pesos): ${JSON.stringify(resumen)}
${textoPreferencias()}
Tené en cuenta las preferencias del vendedor: priorizá lo que le interesa y no busques lo que descartó.
${CRITERIOS()}
Analizá qué categorías, precios y tipos de producto dieron productos aprobados y cuáles fallaron. Reescribí el archivo COMPLETO para encontrar MÁS productos que cumplan. MUY IMPORTANTE: no te encierres en un solo rubro ni en un rango de precio angosto; mantené al menos 8 categorías variadas (podés reordenarlas por resultados) y explorá también rubros nuevos, porque el objetivo es analizar más de 50 productos por día con buena variedad: reordená y cambiá categorías, temas de estudio y de video, y mejorá instruccionesBusqueda(ctx) (ctx tiene: vuelta, mes, aprobados). Reglas obligatorias: mismo formato y mismos nombres exportados (VERSION, categorias, temas, temasVideo, productosPorVuelta, instruccionesBusqueda); VERSION = ${(EST.VERSION || 1) + 1}; productosPorVuelta entre 3 y 6; sin import, fetch, process, eval ni temporizadores; solo texto y lógica simple. En la PRIMERA línea poné un comentario: // CAMBIOS: (resumen en una frase de lo que mejoraste).
Devolvé SOLO el archivo dentro de un bloque \`\`\`js.`);
  const m = r.text.match(/```(?:js|javascript)?\s*([\s\S]*?)```/); if (!m) throw new Error('no devolvió código');
  const nuevo = m[1].trim() + '\n', tmp = R('lib/estrategia.nueva.mjs');
  fs.writeFileSync(tmp, nuevo);
  try {
    await validarEstrategia(tmp);
    fs.copyFileSync(R('lib/estrategia.mjs'), R('data/estrategia.anterior.mjs'));
    fs.renameSync(tmp, R('lib/estrategia.mjs'));
    EST = await import(pathToFileURL(R('lib/estrategia.mjs')).href + '?v=' + Date.now());
    const cambios = (nuevo.match(/^\/\/\s*CAMBIOS:\s*(.*)$/m) || [])[1] || 'Ajusté mi estrategia de búsqueda.';
    E.conocimiento['mejora-' + ahora().slice(0, 10)] = { tipo: 'mejora', titulo: `Auto-mejora v${EST.VERSION} · ${new Date().toLocaleDateString('es-AR')}`, contenido: cambios, fecha: ahora() };
    registrar('mejora', `Me reprogramé (versión ${EST.VERSION}): ${cambios}`);
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    registrar('mejora', 'Probé una mejora pero no pasó las pruebas; sigo con la versión anterior (' + e.message + ')');
  }
}

// ------------------------------------------------------------ página de resultados
const [OWNER, REPO] = String(env.GITHUB_REPOSITORY || '/').split('/');
const PAGINA = OWNER && REPO ? `https://${OWNER.toLowerCase()}.github.io/${REPO}/` : '';
function publicar() {
  const ps = prods().filter(p => !p.descartado && afinidad(p) > -40), vend = ps.filter(p => p.ev.veredicto === 'VENDER').map(p => ({ ...p, afinidad: afinidad(p) })).sort((a, b) => (b.favorito - a.favorito) || (b.ev.puntaje + b.afinidad) - (a.ev.puntaje + a.afinidad));
  const salida = {
    generado: ahora(), version_estrategia: EST.VERSION, dolar: CFG.dolar_oficial, ia_hoy: ia.usadas(),
    criterios: { ml_a: CFG.margen_minimo_pct, ml_b: CFG.ml_ganancia_min_pct_costo, web: CFG.web.margen_min_pct_precio, whatsapp: config.whatsapp_horarios },
    totales: { analizados: ps.length, aprobados: vend.length, en_cola_whatsapp: E.cola_wa.length }, hoy: { analizados: analizadosHoy(), aprobados: (E.hoy && E.hoy.dia === hoyAR()) ? E.hoy.aprobados : 0, objetivo: config.objetivo_productos_dia || 60 },
    productos: vend.map(p => { const { ev, ...resto } = p; return { ...resto, ev: { veredicto: ev.veredicto, puntaje: ev.puntaje, canales: ev.canales, ventas: ev.ventas, costo: ev.costo, precio: ev.precio, r: ev.r, w: ev.w, ms: ev.ms } } }),
    // superventas que no conviene comprar directo (para mostrar sus alternativas en la página)
    superventas: ps.filter(p => p.ev.veredicto !== 'VENDER' && (p.superventas || p.alternativas?.length || vendidosNum(p) >= MUCHAS_VENTAS)).sort((a, b) => vendidosNum(b) - vendidosNum(a)).slice(0, 80)
      .map(p => { const { ev, ...resto } = p; return { ...resto, ev: { veredicto: ev.veredicto, puntaje: ev.puntaje, canales: ev.canales, ventas: ev.ventas, costo: ev.costo, precio: ev.precio, r: ev.r, w: ev.w, ms: ev.ms } } }),
    preferencias: { descartados: Object.values(E.pref?.descartados || {}).slice(-300), favoritos: Object.values(E.pref?.favoritos || {}).slice(-100), aprendido: E.pref?.aprendido || null },
    reglas: conoc('regla').slice(0, 30), lecciones: conoc('leccion').slice(0, 80), mejoras: conoc('mejora').slice(0, 30),
    capital: E.conocimiento.capital || null, informe: E.conocimiento.informe || null, actividad: E.actividad.slice(0, 40),
    tarifas: { ml: CFG.ml, importacion: CFG.importacion, web: CFG.web, perfil: CFG.perfil, margen_minimo_pct: CFG.margen_minimo_pct, ml_ganancia_min_pct_costo: CFG.ml_ganancia_min_pct_costo, dolar_oficial: CFG.dolar_oficial },
    repo: env.GITHUB_REPOSITORY || '', notas: (E.notas || []).slice(-60),
    ia_claves: { g: env.GEMINI_KEY || '', q: env.GROQ_KEY || '' }
  };
  fs.mkdirSync(R('docs'), { recursive: true });
  fs.writeFileSync(R('docs/datos.enc'), encriptar(salida, CLAVE));
  try { fs.writeFileSync(R('docs/diagnostico.json'), JSON.stringify({ fecha: ahora(), fuentes: DIAG, con_foto: Object.values(E.productos).filter(p => p.foto).length, aprobados_sin_foto: Object.values(E.productos).filter(p => !p.descartado && !p.foto && evaluar(p).veredicto === 'VENDER').length }, null, 1)) } catch { }
}
function guardar() { fs.mkdirSync(R('data'), { recursive: true }); fs.writeFileSync(ARCH, encriptar(E, CLAVE)); publicar() }

// ------------------------------------------------------------ vuelta de trabajo

// ------------------------------------------------------------ preferencias: lo que el vendedor descarta o marca como favorito, y lo que RADAR aprende de eso
const normN = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
function claveDe(nombre) {
  const n = normN(nombre); if (!n) return null;
  for (const [k, p] of Object.entries(E.productos)) if (normN(p.nombre) === n) return k;
  const w = n.split(' ').filter(x => x.length > 2); let mejor = null, pm = 0;
  for (const [k, p] of Object.entries(E.productos)) { const q = normN(p.nombre).split(' ').filter(x => x.length > 2); const sc = q.filter(x => w.includes(x)).length / Math.max(q.length, w.length, 1); if (sc > pm) { pm = sc; mejor = k } }
  return pm >= 0.7 ? mejor : null;
}
function textoPreferencias() {
  const P = E.pref || {}, d = Object.values(P.descartados || {}), f = Object.values(P.favoritos || {}), a = P.aprendido || {};
  if (!d.length && !f.length) return '';
  return `PREFERENCIAS DEL VENDEDOR (aprendidas de sus decisiones; respetarlas siempre):
- Productos que DESCARTÓ (no proponerlos ni proponer parecidos): ${d.slice(-80).map(x => x.nombre + (x.motivo ? ' [' + x.motivo + ']' : '')).join(' | ')}
- Productos que le INTERESAN (buscar más como estos): ${f.slice(-40).map(x => x.nombre).join(' | ') || '—'}
- Lo que aprendí de sus gustos: evitar ${(a.evitar || []).join(', ') || '—'}; preferir ${(a.preferir || []).join(', ') || '—'}. ${a.resumen || ''}`;
}
// afinidad: cuánto se parece un producto a lo que le gusta o no le gusta al vendedor (se usa para ordenar y decidir)
function afinidad(p) {
  const a = E.pref?.aprendido || {}, txt = normN(`${p.nombre} ${p.categoria || ''}`);
  let s = 0;
  for (const x of a.evitar || []) if (normN(x).split(' ').filter(w => w.length > 3).some(w => txt.includes(w))) s -= 20;
  for (const x of a.preferir || []) if (normN(x).split(' ').filter(w => w.length > 3).some(w => txt.includes(w))) s += 10;
  return Math.max(-40, Math.min(20, s));
}
async function aprenderPreferencias() {
  const P = E.pref || {}, d = Object.values(P.descartados || {}), f = Object.values(P.favoritos || {});
  if (d.length + f.length < 2) return;
  const { datos } = await ia.json(`Sos el cerebro de RADAR. El vendedor descartó estos productos (con su motivo) y marcó estos como favoritos. Deducí sus gustos para no volver a mostrarle lo que no le interesa y buscarle más de lo que sí.
Descartados: ${JSON.stringify(d.slice(-120).map(x => ({ n: x.nombre, cat: x.categoria, motivo: x.motivo })))}
Favoritos: ${JSON.stringify(f.slice(-60).map(x => ({ n: x.nombre, cat: x.categoria })))}
SOLO JSON: {"evitar":["categorías, tipos o características concretas a evitar (máximo 15)"],"preferir":["categorías, tipos o características a priorizar (máximo 15)"],"reglas":["reglas de decisión concretas, ej. 'evitar productos de más de 5 kg'"],"resumen":"2 oraciones sobre sus gustos"}`, false);
  E.pref.aprendido = { evitar: (datos.evitar || []).slice(0, 15), preferir: (datos.preferir || []).slice(0, 15), reglas: (datos.reglas || []).map(r => typeof r === 'string' ? r : (r?.contenido || r?.titulo || '')).filter(Boolean).slice(0, 10), resumen: datos.resumen || '', fecha: ahora() };
  for (const r of E.pref.aprendido.reglas) E.conocimiento['pref-' + normN(r).slice(0, 40)] = { tipo: 'regla', titulo: 'Preferencia del vendedor', contenido: r, confianza: 5, fuente: 'Aprendido de tus descartes y favoritos', fecha: ahora() };
  registrar('aprendizaje', 'Aprendí de tus decisiones: ' + (datos.resumen || ''));
}
async function aplicarPreferencias(texto) {
  let j = null; try { j = JSON.parse(String(texto).match(/\{[\s\S]*\}/)?.[0] || '{}') } catch { }
  if (!j) return 0;
  E.pref = E.pref || { descartados: {}, favoritos: {} }; E.pref.descartados ||= {}; E.pref.favoritos ||= {};
  let n = 0;
  for (const x of j.descartar || []) {
    const k = claveDe(x.nombre) || 'x-' + normN(x.nombre).slice(0, 60);
    const p = E.productos[k];
    E.pref.descartados[k] = { nombre: x.nombre, categoria: p?.categoria || x.categoria || '', motivo: x.motivo || '', fecha: ahora() };
    delete E.pref.favoritos[k]; if (p) p.descartado = true;
    E.cola_wa = (E.cola_wa || []).filter(m => m.k !== k); n++;
  }
  for (const x of j.favoritos || []) {
    const k = claveDe(x.nombre) || 'x-' + normN(x.nombre).slice(0, 60);
    const p = E.productos[k];
    E.pref.favoritos[k] = { nombre: x.nombre, categoria: p?.categoria || x.categoria || '', fecha: ahora() };
    delete E.pref.descartados[k]; if (p) { p.favorito = true; p.descartado = false } n++;
  }
  for (const x of j.restaurar || []) { const k = claveDe(x.nombre); if (k) { delete E.pref.descartados[k]; E.productos[k].descartado = false; n++ } }
  registrar('aprendizaje', `Recibí tus decisiones: ${(j.descartar || []).length} descartados, ${(j.favoritos || []).length} favoritos`);
  if (cupo()) { try { await aprenderPreferencias() } catch (e) { registrar('error', 'preferencias: ' + e.message) } }
  return n;
}

async function resolverEstancamiento() {
  const ult = prods().filter(p => p.creado && Date.now() - new Date(p.creado) < 3 * 864e5).slice(-60)
    .map(p => ({ n: p.nombre, cat: p.categoria, v: p.ev.veredicto, costo_usd: p.ev.costo, precio: Math.round(p.ev.precio || 0), ml: p.ev.r ? Math.round(p.ev.r.ganancia) : null, web: p.ev.w ? Math.round(p.ev.w.ganancia) : null, ventas: p.ev.ventas }));
  const { datos } = await ia.json(`Sos el cerebro de RADAR. En las últimas vueltas analicé estos productos y NINGUNO cumplió las reglas del vendedor: ${JSON.stringify(ult)}
${CRITERIOS()}
Diagnosticá la causa principal (por ejemplo: costos de importación altos, precios de venta bajos, poca evidencia de ventas, categorías saturadas) y proponé un plan concreto para las próximas 48 horas: qué categorías, rangos de precio, proveedores y tipos de producto buscar para que SÍ cumplan.
SOLO JSON: {"diagnostico":"2 oraciones","plan":["5 a 8 instrucciones de búsqueda concretas"],"evitar":["qué dejar de buscar"]}`, false);
  E.plan_busqueda = { ...datos, fecha: ahora() };
  registrar('aprendizaje', 'Diagnóstico: ' + (datos.diagnostico || '') + ' Cambio de plan: ' + (datos.plan || []).slice(0, 3).join('; '));
}


// ------------------------------------------------------------ ChatGPT gratis (GitHub Models) como segundo cerebro
// Usa el modelo de OpenAI que GitHub ofrece sin costo dentro de GitHub Actions. Si no responde, usa Gemini/Groq.
async function chatgpt(prompt, json = true) {
  const tk = env.GITHUB_TOKEN;
  if (tk && !env.MOCK) for (const modelo of ['openai/gpt-4.1-mini', 'openai/gpt-4o-mini']) {
    try {
      const r = await fetch('https://models.github.ai/inference/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tk },
        body: JSON.stringify({ model: modelo, temperature: 0.4, messages: [{ role: 'system', content: 'Sos el socio de e-commerce de un vendedor argentino. Respondé en español rioplatense neutro, formal y sencillo, sin modismos. Nunca inventes datos, reseñas, certificaciones, cantidad de clientes ni precios sin fuente: si falta un dato escribí [CONFIRMAR: qué falta].' + (json ? ' Respondé SOLO con JSON válido.' : '') }, { role: 'user', content: prompt }] }),
        signal: AbortSignal.timeout(90000) });
      const t = await r.text(); if (!r.ok) { log(`ChatGPT (${modelo}): HTTP ${r.status}`); continue }
      const c = JSON.parse(t).choices?.[0]?.message?.content || '';
      if (!json) return { datos: c, motor: 'ChatGPT' };
      const m = c.match(/\{[\s\S]*\}/); if (m) return { datos: JSON.parse(m[0]), motor: 'ChatGPT' };
    } catch (e) { log('ChatGPT: ' + e.message) }
  }
  const r = await ia.json(prompt, false); return { datos: r.datos, motor: 'Gemini/Groq' };
}

// ------------------------------------------------------------ Plan de lanzamiento DTC de un producto (a pedido)
// 1) investigación real con links (Gemini con búsqueda web); 2) ficha, ángulos de venta, texto de la página, preguntas
// frecuentes y prompts de fotos (ChatGPT). Los números de ofertas se calculan en la página, con la calculadora.
async function lanzar(k) {
  const p = E.productos[k]; if (!p) return false;
  const ev = evaluar(p), hoy = new Date().toLocaleDateString('es-AR');
  const base = { nombre: p.nombre, categoria: p.categoria, descripcion: p.resumen || p.descripcion || '', caracteristicas: p.caracteristicas || p.especificaciones || null, peso_kg: p.peso_kg,
    proveedores: (p.proveedores || []).slice(0, 5).map(x => ({ proveedor: x.proveedor, plataforma: x.plataforma, precio_usd: x.precio_usd, precio_ars: x.precio_ars, url: x.url })),
    precio_ml: Math.round(ev.precio || 0), precio_web: ev.w ? Math.round(ev.w.precio) : null, costo_puesto: ev.r?.cp?.unit ? Math.round(ev.r.cp.unit) : null, demanda: p.demanda, competencia: p.competencia };
  let inv = {}, fuentes = [];
  try { ({ datos: inv, fuentes } = await ia.json(`Investigá en internet HOY (${hoy}) en Argentina el producto "${p.nombre}". Probá también con los nombres alternativos que usaría un comprador.
Armá 3 listas cortas (5 a 8 filas si hay resultados suficientes; si no, menos):
1) productos similares en los marketplaces más usados (Mercado Libre, Tiendanube, Falabella, etc.): nombre, precio en ARS, link exacto, diferencial y si es equivalente o solo parecido;
2) tiendas online o marcas que lo venden: nombre, link, precio, oferta o cuotas y puntos débiles de su página;
3) proveedores, importadores o mayoristas en Argentina: nombre, web o contacto, si venden por bulto o por unidad y compra mínima.
Reglas: cada dato tiene que salir de una página consultada, con su link. Si no encontrás un dato escribí "no encontrado". No estimes ni completes filas de relleno.
Cerrá con el rango de precios (mínimo, máximo y más habitual), un precio sugerido de venta individual con el motivo, y las 3 objeciones principales de un comprador argentino.
SOLO JSON: {"marketplaces":[{"nombre","precio","link","diferencial","equivalente":true/false}],"tiendas":[{"nombre","link","precio","oferta","puntos_debiles"}],"proveedores":[{"nombre","contacto","modalidad","compra_minima"}],"rango":{"minimo","maximo","habitual"},"precio_sugerido":{"precio","motivo"},"objeciones":["..."]}`, true)); } catch (e) { log('investigación de lanzamiento: ' + e.message) }
  const { datos: dtc, motor } = await chatgpt(`Datos del producto (salen de RADAR, son reales): ${JSON.stringify(base)}
Investigación de mercado (con links): ${JSON.stringify(inv).slice(0, 6000)}
País: Argentina. Moneda: pesos argentinos ($). Tono: claro, directo, formal y sin palabras infladas (nada de "revolucionario" ni "increíble").
Armá el plan de lanzamiento de una tienda propia para este producto. No inventes reseñas, certificaciones, cantidad de ventas, urgencia ni propiedades de salud o seguridad. No menciones marcas de terceros. Si falta un dato, escribí [CONFIRMAR: qué falta].
JSON con esta forma exacta:
{"resumen":["5 líneas que resuman el producto y la propuesta"],"faltantes":["datos importantes que faltan en la ficha"],
"angulos":[{"nombre","a_quien","problema","frase"}] (3 ángulos, los más fuertes para Argentina),
"respuestas_objeciones":[{"objecion","respuesta"}] (para las 3 objeciones de la investigación, solo con datos reales),
"pagina":{"titular":"máx 8 palabras, enfocado en el resultado","subtitulo":"una frase: qué es y para quién","anuncio":"barra de anuncio corta","problema":"2 o 3 líneas","beneficios":[{"titulo":"3 a 5 palabras","texto":"una línea"}] (4 a 6),"pasos":["3 pasos de uso"],"materiales":[{"caracteristica","por_que_importa"}],"comparativa":[{"punto","nosotros":true/false,"genericos":true/false}] (5 a 7 hechos reales),"usos":["3 o 4 usos reales"],"garantia":"texto simple o [CONFIRMAR]","historia":"80 a 120 palabras, sin inventar fundadores ni fechas","faq":[{"pregunta","respuesta"}] (6 a 8, con las objeciones reales),"botones":["3 textos de botón con el nombre del producto o el ahorro"],"cta_final":"una frase"},
"fotos":{"principal":"prompt completo de foto de estudio 1:1, respetando la foto de referencia del producto","estilo_vida":["4 prompts: manos usándolo; beneficio en situación cotidiana; guardado u ordenado; primer plano del detalle diferencial"]},
"seo":{"title":"máx 60 caracteres","description":"máx 155 caracteres"}}`);
  p.lanzamiento = { fecha: ahora(), investigacion: { ...(inv || {}), fecha: hoy, fuentes: (fuentes || []).slice(0, 12) }, ...(dtc || {}), motor };
  registrar('lanzamiento', `Armé el plan de lanzamiento de ${p.nombre} (investigación con Gemini y textos con ${motor})`);
  return true;
}

// ------------------------------------------------------------ superventas: lo que más se vende → proveedores con margen o alternativas
// Si un producto vende mucho y comprándolo a los proveedores encontrados no deja el margen pedido, RADAR busca cómo ganar igual:
// proveedor más barato (fábrica por volumen, mayoristas argentinos), equivalente genérico o marca blanca, kits, accesorios y versión premium.
const MUCHAS_VENTAS = 1000;
function vendidosNum(p) {
  const d = p.demanda || {}, n = num(d.unidades_vendidas_aprox); if (n) return n;
  const t = [p.superventas?.vendidos, d.prueba_de_ventas, ...(p.precios_mercados || []).map(m => m.vendidos)].join(' ');
  const m = t.match(/\+?\s*(\d+(?:[.,]\d+)?)\s*(mil|k)?\s*(?:vendid|ventas)/i);
  return m ? parseFloat(m[1].replace(',', '.')) * (m[2] ? 1000 : 1) : 0;
}
const textoPagina = h => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, '\n').replace(/&[a-z#0-9]+;/g, ' ').split('\n').map(x => x.trim()).filter(x => x.length > 2 && x.length < 120).join(' | ');
async function leerPagina(url) { try { const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131 Safari/537.36', 'Accept-Language': 'es-AR' }, signal: AbortSignal.timeout(20000) }); return r.ok ? await r.text() : '' } catch { return '' } }

async function alternativas(k) {
  const p = E.productos[k]; if (!p) return;
  const ev = evaluar(p), vend = vendidosNum(p);
  const { datos, fuentes } = await ia.json(`El producto "${p.nombre}" se vende muchísimo en Argentina (${vend ? Math.round(vend).toLocaleString('es-AR') + ' vendidos' : p.demanda?.prueba_de_ventas || 'muchas ventas'}) a $${Math.round(ev.precio || 0).toLocaleString('es-AR')} en Mercado Libre, pero comprándolo a los proveedores encontrados (mejor costo: US$${ev.costo ?? '?'}) NO deja el margen pedido.
${CRITERIOS()}
Encontrá formas REALES de ganar con esa demanda. Buscá en internet:
1) proveedores MÁS BARATOS del MISMO producto: fábrica en Alibaba o 1688 con precio por volumen (MOQ), mayoristas e importadores argentinos (Once, Flores, distribuidores oficiales), liquidaciones;
2) modelos EQUIVALENTES genéricos o de marca blanca con las mismas funciones, que se puedan vender con marca propia;
3) KITS o combos que aumenten el valor percibido;
4) ACCESORIOS y complementos que compran los mismos clientes (repuestos, fundas, mallas, cargadores, consumibles);
5) versión PREMIUM o mejorada para la página web propia.
Para cada alternativa poné el LINK EXACTO de la publicación del proveedor (nunca una búsqueda) y el precio real. No inventes precios ni proveedores.
SOLO JSON: {"alternativas":[{"tipo":"proveedor más barato | equivalente genérico | kit | accesorio | premium","nombre","descripcion","proveedor","plataforma","origen":"internacional | local","url","precio_usd":número o null,"precio_ars":número o null (si es local, en pesos),"moq":número,"peso_kg":número,"precio_venta_ars":número (precio realista en Mercado Libre),"precio_venta_web_ars":número,"por_que":"por qué lo comprarían","riesgos":["..."]}]} con hasta 8 alternativas.`, true);
  let lista = datos?.alternativas || (Array.isArray(datos) ? datos : Object.values(datos || {}).find(Array.isArray)) || [];
  lista = lista.filter(a => a?.nombre && (num(a.precio_usd) || num(a.precio_ars)) && num(a.precio_venta_ars));
  const res = [];
  for (const a of lista.slice(0, 8)) {
    const local = /local|nacional|argentin/i.test(a.origen || '') || (!num(a.precio_usd) && num(a.precio_ars));
    const pseudo = { nombre: a.nombre, peso_kg: num(a.peso_kg) || p.peso_kg, derecho_importacion_pct: p.derecho_importacion_pct, demanda: p.demanda, competencia: p.competencia, ventas_estimadas_mes: p.ventas_estimadas_mes,
      costo_proveedor_usd: local ? (num(a.precio_ars) / (CFG.dolar_oficial || E.dolar || 1450)) : num(a.precio_usd),
      proveedores: [{ proveedor: a.proveedor, plataforma: a.plataforma, tipo: local ? 'local' : 'internacional', precio_usd: num(a.precio_usd) || null, precio_ars: num(a.precio_ars) || null, moq: num(a.moq) || 1, url: a.url }],
      precio_venta_sugerido_ars: num(a.precio_venta_ars), precio_venta_web_ars: num(a.precio_venta_web_ars) || num(a.precio_venta_ars) };
    let e; try { e = evaluar(pseudo) } catch { continue }
    if (!e?.r) continue;
    let link = null; try { link = await mejorLink(a.nombre, [{ url: a.url, plataforma: a.plataforma || a.proveedor }]) } catch { }
    res.push({ imagen: link?.imagen || null, tipo: a.tipo, nombre: a.nombre, descripcion: a.descripcion || '', proveedor: a.proveedor || '', plataforma: a.plataforma || '', origen: local ? 'local' : 'internacional',
      precio_usd: num(a.precio_usd) || null, precio_ars: num(a.precio_ars) || null, moq: num(a.moq) || 1, por_que: a.por_que || '', riesgos: a.riesgos || [], link,
      cumple: e.canales.length > 0, canales: e.canales,
      ml: { precio: Math.round(e.r.precio), ganancia: Math.round(e.r.ganancia), cumple: e.r.cumple, costo: Math.round(e.r.cp?.unit || 0) },
      web: e.w ? { precio: Math.round(e.w.precio), ganancia: Math.round(e.w.ganancia), cumple: e.w.cumple } : null });
  }
  res.sort((a, b) => (b.cumple - a.cumple) || (Math.max(b.ml.ganancia, b.web?.ganancia || 0) - Math.max(a.ml.ganancia, a.web?.ganancia || 0)));
  Object.assign(p, { alternativas: res, alternativas_fecha: ahora(), alternativas_fuentes: (fuentes || []).slice(0, 8) });
  const buena = res.find(a => a.cumple);
  registrar('superventas', buena ? `${p.nombre}: encontré cómo ganar → ${buena.tipo}: ${buena.nombre} (gana ${ars(Math.max(buena.ml.ganancia, buena.web?.ganancia || 0))} por unidad)` : `${p.nombre}: analicé ${res.length} alternativas; ninguna cumple tus reglas todavía`);
  if (buena && !p.aviso_alternativa) {
    p.aviso_alternativa = ahora();
    encolarWhatsApp(k, { ...p, nombre: `${buena.nombre} (alternativa a ${p.nombre}, que vende mucho)`, link: buena.link }, { canales: buena.canales, r: { precio: buena.ml.precio, ganancia: buena.ml.ganancia }, w: { precio: buena.web?.precio, ganancia: buena.web?.ganancia } });
  }
}

async function superventas() {
  // 1) los más vendidos de Mercado Libre que todavía no se analizaron
  const texto = textoPagina(await leerPagina('https://www.mercadolibre.com.ar/mas-vendidos')).slice(0, 7000);
  const ya = new Set(Object.values(E.productos).map(p => String(p.nombre).toLowerCase()));
  const { datos } = await ia.json(`Listá los productos MÁS VENDIDOS de Mercado Libre Argentina en este momento: la sección "Más vendidos" y publicaciones con +10mil vendidos de todas las categorías.
${texto ? 'Texto leído hoy de mercadolibre.com.ar/mas-vendidos (usalo como fuente principal):\n' + texto + '\n' : ''}No incluyas estos, ya analizados: ${[...ya].slice(-120).join(' | ') || 'ninguno'}.
SOLO JSON: {"productos":[{"producto":"nombre exacto del producto","vendidos":"tal cual figura, ej. +50mil vendidos","precio_ars":número,"url":"link EXACTO de la publicación"}]} con 15 productos.`, true);
  const lista = (datos?.productos || Object.values(datos || {}).find(Array.isArray) || []).filter(x => x?.producto && !ya.has(String(x.producto).toLowerCase()));
  for (const x of lista.slice(0, config.superventas_por_vuelta || 2)) {
    if (!cupo()) break;
    try {
      const { k, ev } = await analizar(x.producto, 'superventas');
      E.productos[k].superventas = { vendidos: x.vendidos || '', precio_ml: num(x.precio_ars) || null, url_ml: x.url || '', fecha: ahora() };
      if (ev.veredicto !== 'VENDER' && cupo()) await alternativas(k);
    } catch (e) { registrar('error', x.producto + ': ' + e.message) }
  }
  // 2) productos ya guardados que venden mucho y no cumplen: buscar alternativas (se renuevan cada 14 días)
  // también los que casi cumplen (EVALUAR) con demanda alta: RADAR intenta resolver cómo hacerlos rentables
  const pend = Object.entries(E.productos).filter(([, p]) => !p.descartado && afinidad(p) > -20 && (vendidosNum(p) >= MUCHAS_VENTAS || (evaluar(p).veredicto === 'EVALUAR' && /alta/i.test(p.demanda?.nivel || ''))) && evaluar(p).veredicto !== 'VENDER' && (!p.alternativas_fecha || Date.now() - new Date(p.alternativas_fecha) > 14 * 864e5))
    .sort((a, b) => vendidosNum(b[1]) - vendidosNum(a[1])).slice(0, config.alternativas_por_vuelta || 2);
  for (const [k] of pend) { if (!cupo()) break; try { await alternativas(k) } catch (e) { registrar('error', 'alternativas: ' + e.message) } }
}

// revisa y corrige los links de productos ya guardados (hasta 25 por vuelta)

// foto del producto: 1) la de la publicación verificada; 2) la de otra publicación del mismo producto (proveedores, otros mercados);
// siempre la foto EXACTA de una publicación real del producto. Se guarda de dónde salió.
async function fotoDe(p) {
  if (p.link?.imagen) return { imagen: p.link.imagen, origen: 'publicación' };
  if (p.link?.exacto) { const im = await imagenExacta(p.link.url, p.nombre); if (im) return { imagen: im, origen: 'publicación', fuente: p.link.url } }
  for (const c of candidatosProducto(p).filter(c => c?.url && c.url !== p.link?.url).slice(0, 4)) {
    try { const l = await mejorLink(p.nombre, [c]); if (l?.imagen) return { imagen: l.imagen, origen: c.plataforma || 'proveedor', fuente: l.url } } catch { }
  }
  const m = await buscarEnML(p.nombre); if (m?.imagen) return { imagen: m.imagen, origen: 'publicación de Mercado Libre', fuente: m.url };
  return null; // solo fotos de una publicación del mismo producto (nunca fotos aproximadas)
}
async function repararLinks() {
  // revisión v2: se vuelve a comprobar que cada link y cada foto sean del MISMO producto (primero los aprobados)
  const viejo = (p, h) => Date.now() - new Date(p.foto_intento || 0) > h * 36e5;
  const pend = Object.values(E.productos).filter(p => !p.descartado && (p.link?.v !== 2 || (!p.foto && viejo(p, 6))))
    .sort((a, b) => (evaluar(b).veredicto === 'VENDER') - (evaluar(a).veredicto === 'VENDER')).slice(0, 60);
  for (const p of pend) {
    p.foto_intento = ahora();
    try { p.link = { imagen: null, ...(await mejorLink(p.nombre, candidatosProducto(p))), revisado: ahora(), v: 2 } } catch { }
    try { const f = await fotoDe(p); if (f) { p.foto = { ...f, fecha: ahora(), v: 2 }; p.imagen_url = f.imagen; p.imagen_ok = true } else { p.foto = null; p.imagen_ok = false } } catch { }
  }
  if (pend.length) log(`Links y fotos revisados: ${pend.length}`);
}
async function vuelta() {
  log(`RADAR v${EST.VERSION} · evento: ${env.EVENTO || 'manual'} · productos guardados: ${Object.keys(E.productos).length}`);
  try { await repararLinks() } catch (e) { log('links: ' + e.message) }
  for (const k of String(env.FORZAR || '').split(',').filter(Boolean)) delete E.ultimos[k.trim()];
  if (horasDesde('dolar') > 6) { try { const r = await fetch('https://dolarapi.com/v1/dolares/oficial'); const j = await r.json(); if (j.venta) { E.dolar = j.venta; CFG = usarConfig({ ...config, dolar_oficial: j.venta }) } } catch (e) { } marcar('dolar') }

  if (env.EVENTO === 'issues' && env.PEDIDO_TITULO) {
    const cuerpo = String(env.PEDIDO_TEXTO || ''), texto = env.PEDIDO_TITULO + (/^Pedido enviado desde/i.test(cuerpo) ? '' : ' ' + cuerpo);
    if (/^\s*lanzar\s*:/i.test(env.PEDIDO_TITULO)) {
      const nombre = env.PEDIDO_TITULO.replace(/^\s*lanzar\s*:\s*/i, '').trim();
      let k = claveDe(nombre), ok = false;
      if (!k) { try { k = (await analizar(nombre, 'pedido')).k } catch (e) { registrar('error', e.message) } }
      try { ok = await lanzar(k) } catch (e) { registrar('error', 'lanzamiento: ' + e.message) }
      await github(`/issues/${env.PEDIDO_NUM}/comments`, 'POST', { body: ok ? `✅ Listo: el plan de lanzamiento de "${E.productos[k]?.nombre}" ya está en RADAR. Abrí el producto y tocá "🚀 Plan de lanzamiento".` : `No pude armar el plan de "${nombre}". Probá de nuevo en un rato.` });
      await github(`/issues/${env.PEDIDO_NUM}`, 'PATCH', { state: 'closed' });
      publicar(); guardar(); return;
    }
    if (/^\s*preferencias/i.test(env.PEDIDO_TITULO)) {
      let n = 0; try { n = await aplicarPreferencias(cuerpo) } catch (e) { registrar('error', 'preferencias: ' + e.message) }
      await github(`/issues/${env.PEDIDO_NUM}/comments`, 'POST', { body: `✅ Listo. Apliqué ${n} decisiones. Los productos descartados ya no se muestran y RADAR aprendió de tus gustos: ${E.pref?.aprendido?.resumen || ''}` });
      await github(`/issues/${env.PEDIDO_NUM}`, 'PATCH', { state: 'closed' });
      await despacharWhatsApp(); guardar(); return;
    }
    if (/^\s*nota\s*:/i.test(env.PEDIDO_TITULO)) {
      const nota = env.PEDIDO_TITULO.replace(/^\s*nota\s*:\s*/i, '').trim().slice(0, 400);
      E.notas = [...(E.notas || []), { texto: nota, fecha: ahora() }].slice(-60);
      registrar('aprendizaje', 'Anoté tu indicación: ' + nota);
      await github(`/issues/${env.PEDIDO_NUM}/comments`, 'POST', { body: '✅ Anotado. RADAR lo va a tener en cuenta en todas sus búsquedas.' });
      await github(`/issues/${env.PEDIDO_NUM}`, 'PATCH', { state: 'closed' });
      await despacharWhatsApp(); guardar(); return;
    }
    let n = 0; try { n = await procesarPedido(texto) } catch (e) { registrar('error', 'pedido: ' + e.message) }
    await github(`/issues/${env.PEDIDO_NUM}/comments`, 'POST', { body: `✅ Listo. Encontré **${n}** producto(s) que conviene vender. Miralos en tu página: ${PAGINA}\n\n(Los detalles están encriptados: solo se ven con tu contraseña.)` });
    await github(`/issues/${env.PEDIDO_NUM}`, 'PATCH', { state: 'closed' });
  } else {
    E.vuelta = (E.vuelta || 0) + 1;
    const tareas = [
      ['explorar', 0, async () => {
        const objetivo = config.objetivo_productos_dia || 60, tope = Date.now() + (config.minutos_por_vuelta || 20) * 60000;
        // reparte el objetivo del día entre las vueltas que quedan; si GitHub saltea vueltas, las siguientes trabajan más
        const horaAR = horaArgentina() / 60, vueltasQuedan = Math.max(1, Math.ceil((24 - horaAR) * 2 * 0.6));
        let meta = Math.max(EST.productosPorVuelta, Math.ceil((objetivo - analizadosHoy()) / vueltasQuedan)), n = 0, ok = 0, vacias = 0;
        while (n < meta && analizadosHoy() < objetivo && Date.now() < tope && cupo() && vacias < 2) {
          const c = await proponer(Math.min(8, meta - n + 2)); if (!c.length) { vacias++; continue }
          const rs = await enParalelo(c.slice(0, Math.min(6, meta - n)), async x => { try { return await analizar(x.producto, 'exploracion') } catch (e) { registrar('error', x.producto + ': ' + e.message); return {} } });
          n += rs.filter(r => r?.ev).length; ok += rs.filter(r => r?.ev?.veredicto === 'VENDER').length;
        }
        if (n) registrar('exploracion', `Analicé ${n} productos nuevos; ${ok} cumplen tus reglas (hoy: ${analizadosHoy()} de ${objetivo})`);
        // resolución de problemas: si varias vueltas seguidas no aparece nada que cumpla, RADAR diagnostica por qué y cambia de plan
        E.vueltas_sin_aprobar = n && !ok ? (E.vueltas_sin_aprobar || 0) + 1 : ok ? 0 : (E.vueltas_sin_aprobar || 0);
        if (E.vueltas_sin_aprobar >= 3 && cupo()) { try { await resolverEstancamiento() } catch (e) { registrar('error', 'diagnóstico: ' + e.message) } E.vueltas_sin_aprobar = 0 }
      }],
      ['superventas', 2, superventas], ['aprender', 4, aprender], ['videos', 12, videos], ['capital', 20, capital], ['informe', 20, informe], ['automejora', 24, autoMejora]
    ];
    for (const [k, h, f] of tareas) {
      if (!cupo()) break;
      if (k === 'automejora' && Object.keys(E.productos).length < 5) continue;
      if (horasDesde(k) >= h) { try { await f() } catch (e) { registrar('error', k + ': ' + e.message) } marcar(k); guardar() }
    }
  }
  await despacharWhatsApp();
  guardar();
  log(`Terminé. Consultas a la IA hoy: ${ia.usadas()} · aprobados: ${prods().filter(p => p.ev.veredicto === 'VENDER').length} · avisos en espera: ${E.cola_wa.length}`);
}
await vuelta();
