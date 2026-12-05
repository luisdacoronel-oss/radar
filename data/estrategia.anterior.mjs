// CAMBIOS: Incrementé la versión a 22, ajusté las categorías priorizando diagnóstico automotriz avanzado, instrumental industrial y combos gastronómicos de alto margen, e incorporé límites de precio de venta desde $90.000 ARS.
export const VERSION = 22;

export const categorias = [
  'kits de diagnóstico automotriz avanzado, probadores de sensores y actuadores con bajo peso de flete',
  'instrumental de medición digital e industrial sin certificación ENACOM para control de calidad y HVAC',
  'equipamiento especializado y combos de bazar de alta gama para gastronomía y cafetería',
  'herramientas de diagnóstico para sistemas neumáticos, frenos e inyección electrónica',
  'instrumental de telecomunicaciones, localización de cables y fibra óptica de precisión',
  'equipos de inspección visual, boroscopios y medidores ultrasónicos de espesor de capa',
  'kits de mantenimiento para estética vehicular, reparación de carrocería y saca bollos por inducción',
  'instrumental electrónico portátil, osciloscopios de taller y medidores de rotación de fase'
];

export const temas = [
  'cálculo exacto del landed cost por courier privado en Argentina',
  'optimización del margen neto en Mercado Libre ajustando comisiones e impuestos localizados',
  'estrategias de armado de combos de alto valor percibido para elevar el ticket promedio',
  'filtrado de productos por relación precio y peso para reducción de flete internacional',
  'validación de rotación con volumen de ventas reales en AliExpress, Amazon y Mercado Libre',
  'negociación de compras al por mayor en 1688 y Alibaba con descuentos por volumen superiores al 15%',
  'reducción de costos publicitarios en Meta Ads enfocado en productos de especialidad',
  'estrategias de pricing en Tiendanube y Shopify para ventas directas sin comisiones de marketplace'
];

export const temasVideo = [
  'cómo calcular la rentabilidad real de importaciones courier en Argentina',
  'productos ganadores de alto margen en herramientas e instrumental técnico para e-commerce',
  'estrategias de pricing para duplicar la ganancia neta en Mercado Libre',
  'técnicas para armar kits comerciales con costo de origen inferior a 45 dólares',
  'validación de demanda comprobada antes de realizar la primera compra'
];

export const productosPorVuelta = 5;

export function instruccionesBusqueda(ctx) {
  const indice = (ctx.vuelta || 0) % categorias.length;
  const categoriaObjetivo = categorias[indice];
  const cantidadAprobados = (ctx.aprobados && ctx.aprobados.length) || 0;

  return `Concentrate en la categoría "${categoriaObjetivo}".
Buscá productos que cumplan estrictamente los siguientes requisitos:
1. Presentación en formato de kit completo, combo organizador o pack de alto valor percibido, evitando artículos individuales o sin diferenciación.
2. Peso físico menor a 1.5 kg y formato compacto para optimizar los costos de flete por courier.
3. Precio de venta al público en Argentina comprendido entre $90.000 ARS y $1.500.000 ARS. Excluí productos con precio inferior a $50.000 ARS.
4. Costo de compra con proveedor en origen en Alibaba o 1688 que no supere el 20% del precio final de venta.
5. Libres de homologaciones complejas (sin certificaciones ENACOM ni registros ANMAT) y sin infracción de marcas registradas.
6. Demanda comprobada en Mercado Libre con más de 300 ventas concretas registradas o volumen verificado en plataformas de origen. Mes de análisis: ${ctx.mes}. Cantidad acumulada de productos aprobados: ${cantidadAprobados}.`;
}
