// CAMBIOS: Ajusté el enfoque hacia instrumental de alta precisión y herramientas de diagnóstico especializado con mayor margen, refinando los filtros para maximizar la rentabilidad en el mercado local.
export const VERSION = 27;

export const categorias = [
  'instrumental de metrología dimensional de alta precisión, rugosímetros y durómetros portátiles con certificación',
  'equipos de diagnóstico electrónico automotriz, osciloscopios portátiles y escáneres de inyección con maletín',
  'instrumental para redes de fibra óptica, fusionadoras de núcleo y reflectómetros OTDR compactos',
  'equipos de medición eléctrica industrial, analizadores de calidad de energía y microóhmetros de precisión',
  'instrumentos para climatización HVAC, manifolds digitales inteligentes y detectores de fuga por ultrasonido',
  'herramientas de inspección visual, boroscopios articulados de alta definición y cámaras térmicas industriales',
  'instrumentos de medición ambiental, detectores de gases industriales y medidores de calidad de aire NDIR',
  'equipos de pesaje y dinamometría industrial, celdas de carga digitales y dinamómetros de tracción'
];

export const temas = [
  'optimización de costos logísticos en importaciones courier para instrumental de alta gama',
  'estrategias de pricing dinámico en Mercado Libre para productos de nicho técnico',
  'técnicas de venta consultiva para el sector industrial y talleres de alta complejidad',
  'gestión de garantías y servicio técnico post-venta como factor de diferenciación',
  'análisis de rentabilidad neta considerando la carga impositiva en Argentina',
  'posicionamiento SEO para productos técnicos en tiendas propias y marketplaces',
  'gestión de stock de seguridad para productos importados de alta rotación',
  'análisis de competencia y diferenciación técnica en el mercado de herramientas'
];

export const temasVideo = [
  'cómo identificar herramientas industriales con margen neto superior al 40 por ciento',
  'guía práctica para importar instrumental técnico sin complicaciones aduaneras',
  'método para validar demanda de productos de nicho en Mercado Libre Argentina',
  'estrategias de publicación para equipos de medición de alta precisión',
  'cálculo preciso del costo de importación puerta a puerta para PYMES'
];

export const productosPorVuelta = 6;

export function instruccionesBusqueda(ctx) {
  const indice = (ctx.vuelta || 0) % categorias.length;
  const categoriaObjetivo = categorias[indice];
  const cantidadAprobados = (ctx.aprobados && ctx.aprobados.length) || 0;

  return `Concentrate en la categoría "${categoriaObjetivo}".
Buscá productos que cumplan estrictamente las siguientes condiciones:
1. Formato: Kit completo en maletín rígido, valija de transporte o set profesional listo para uso inmediato.
2. Peso: Neto menor a 2.5 kg para optimizar el flete aéreo.
3. Precio: Venta en Argentina entre $250.000 y $3.500.000 ARS. Descartá productos de consumo masivo o bajo valor.
4. Rentabilidad: Costo de adquisición internacional (FOB + flete) menor al 20% del precio final en Argentina.
5. Regulación: Sin restricciones ANMAT, ENACOM o licencias de importación complejas.
6. Validación: Ventas comprobadas con registros reales en Mercado Libre, Amazon o AliExpress. Mes evaluado: ${ctx.mes}. Cantidad acumulada de aprobados: ${cantidadAprobados}.
7. Priorizá artículos con alta demanda en el sector industrial y automotriz.`;
}
