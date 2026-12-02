// CAMBIOS: Incrementé la versión a 21, ajusté los umbrales de costos de origen a menos de 12 USD y amplié la diversificación a kits de alta rotación en ferretería especializada, pequeños electrodomésticos y tecnología para maximizar el margen neto en Argentina.
export const VERSION = 21;

export const categorias = [
  'kits de herramientas avanzadas para diagnóstico y reparación de inyección diésel y nafta',
  'instrumental de medición digital para climatización, termografía y sistemas de refrigeración',
  'equipamiento de audio profesional, interfaces para streaming y accesorios de microfonía',
  'combos de bazar de especialidad, cafetería para baristas y pequeños electrodomésticos premium',
  'kits de herramientas para mantenimiento automotriz, frenos y sistemas neumáticos',
  'accesorios y herramientas de precisión para carpintería fina y encastres de madera',
  'combos de organización avanzada, valijas, mochilas y accesorios de viaje de alta demanda',
  'herramientas eléctricas especializadas, estaciones de soldadura y diagnóstico electrónico'
];

export const temas = [
  'cálculo exacto del landed cost por courier privado en Argentina',
  'optimización del margen neto en Mercado Libre ajustando comisiones e impuestos localizados',
  'estrategias de armado de combos de alto valor percibido para elevar el ticket promedio',
  'filtrado de productos por relación precio y peso para reducción de flete internacional',
  'validación de rotación con volumen de ventas reales en AliExpress, Amazon y Mercado Libre',
  'negociación de compras al por mayor en 1688 y Alibaba con bajo costo unitario',
  'reducción de costos publicitarios en Meta Ads enfocado en productos de especialidad',
  'estrategias de pricing en Tiendanube y Shopify para ventas directas sin comisiones de marketplace'
];

export const temasVideo = [
  'cómo calcular la rentabilidad real de importaciones courier en Argentina',
  'productos ganadores de alto margen en herramientas y bazar para e-commerce',
  'estrategias de pricing para duplicar la ganancia neta en Mercado Libre',
  'técnicas para armar kits comerciales con costo de origen inferior a 12 dólares',
  'validación de demanda comprobada antes de realizar la primera compra'
];

export const productosPorVuelta = 5;

export function instruccionesBusqueda(ctx) {
  const indice = (ctx.vuelta || 0) % categorias.length;
  const categoriaObjetivo = categorias[indice];
  const cantidadAprobados = (ctx.aprobados && ctx.aprobados.length) || 0;

  return `Concentrate en la categoría "${categoriaObjetivo}".
Buscá productos que cumplan estrictamente los siguientes requisitos:
1. Presentación en formato de kit completo, combo organizador o pack de varias unidades que eleve el valor percibido, evitando productos individuales de bajo valor.
2. Peso físico menor a 1.5 kg y tamaño compacto para optimizar el flete por courier.
3. Precio de venta al público en Argentina comprendido entre $60.000 ARS y $350.000 ARS.
4. Costo de compra con proveedor en origen menor a 12 USD, que represente como máximo el 18% del precio de venta final.
5. Libres de homologaciones complejas (sin certificaciones ENACOM ni registros ANMAT) y sin infracción de marcas registradas.
6. Demanda comprobada en plataformas de origen o mercado local con ventas reales verificables. Mes de análisis: ${ctx.mes}. Cantidad acumulada de productos aprobados: ${cantidadAprobados}.`;
}
