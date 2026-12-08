// CAMBIOS: Incrementé la versión a 25, incorporé nuevas categorías enfocadas en instrumental de medición industrial avanzado, sistemas de energía solar de respaldo y herramientas de diagnóstico especializado, y ajusté los parámetros de rentabilidad y peso para optimizar la selección.
export const VERSION = 25;

export const categorias = [
  'instrumental de medición ambiental y calidad del aire, sonómetros digitales y anemómetros profesionales',
  'equipos y herramientas para instalación y mantenimiento de sistemas de energía solar fotovoltaica',
  'instrumental de diagnóstico eléctrico automotriz avanzado, multímetros automotrices CAT III y osciloscopios portátiles',
  'equipamiento gastronómico compacto y accesorios de alta gama para cafetería de especialidad',
  'herramientas especializadas para climatización, recuperadores de refrigerante y manifolds digitales',
  'instrumental de redes, certificadores de cableado estructurado y equipos de inspección de fibra óptica',
  'kits de detallado vehicular profesional, pulidoras orbitales compactas y equipos de extracción',
  'instrumental de laboratorio portátil, refractómetros digitales y medidores de calidad de agua'
];

export const temas = [
  'cálculo preciso de aranceles de importación y flete courier para instrumental técnico en Argentina',
  'estrategias para maximizar el margen operativo en Mercado Libre mediante publicaciones en catálogo',
  'optimización de conversiones en Tiendanube con financiación y promociones bancarias',
  'análisis de peso volumétrico y reducción de costos logísticos internacionales',
  'validación de demanda real mediante historial de ventas en plataformas globales',
  'técnicas de negociación con fabricantes en Alibaba para compras mayoristas con descuento',
  'segmentación avanzada en Meta Ads para venta B2B de instrumental técnico',
  'estrategias de retención de clientes y venta cruzada en e-commerce de nicho'
];

export const temasVideo = [
  'cómo importar instrumental técnico a Argentina por courier sin complicaciones',
  'productos de alta rentabilidad para vender en Mercado Libre y tiendas online',
  'estrategias de pricing para proteger el margen neto frente a la inflación',
  'cómo armar kits y combos técnicos de alta percepción de valor',
  'métodos efectivos para validar la demanda antes de invertir en stock'
];

export const productosPorVuelta = 5;

export function instruccionesBusqueda(ctx) {
  const indice = (ctx.vuelta || 0) % categorias.length;
  const categoriaObjetivo = categorias[indice];
  const cantidadAprobados = (ctx.aprobados && ctx.aprobados.length) || 0;

  return `Concentrate en la categoría "${categoriaObjetivo}".
Buscá productos que cumplan estrictamente los siguientes requisitos:
1. Presentación exclusiva en formato de kit completo, combo de taller, set organizador o pack de alto valor percibido.
2. Peso físico menor a 1.8 kg y diseño compacto para optimizar costos de envío por courier internacional.
3. Precio de venta al público en Argentina comprendido entre $95.000 ARS y $2.000.000 ARS. Descartá productos de menor valor.
4. Costo de compra con proveedor en origen en Alibaba o 1688 que no supere el 18% del precio final de venta.
5. Libres de certificaciones complejas (sin requerimientos ENACOM ni ANMAT) y sin infracción de marcas comerciales.
6. Demanda comprobada en plataformas de comercio electrónico con volumen de ventas verificado. Mes de análisis: ${ctx.mes}. Cantidad acumulada de productos aprobados: ${cantidadAprobados}.`;
}
