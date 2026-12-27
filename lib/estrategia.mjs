// CAMBIOS: Actualicé la versión a 32, reordené las categorías para priorizar instrumental de metrología avanzada y equipos de diagnóstico industrial con alta rotación, y afiné las instrucciones de búsqueda para optimizar los márgenes netos en Argentina.
export const VERSION = 32;

export const categorias = [
  'equipos de diagnóstico electrónico automotriz, escáneres OBD2 avanzados y probadores de sensores',
  'instrumental de metrología dimensional, calibres digitales y micrómetros de precisión con certificación',
  'equipos de medición eléctrica, pinzas amperométricas True RMS y telurómetros digitales',
  'herramientas de inspección visual, boroscopios articulados y cámaras térmicas de alta resolución',
  'instrumentos para climatización y refrigeración, manifolds digitales y detectores de fuga de gas',
  'instrumental para redes de fibra óptica, fusionadoras portátiles y medidores de potencia óptica',
  'instrumentos de medición ambiental, medidores de calidad de aire, ruido y luz con datalogger',
  'equipos de pesaje industrial, balanzas de precisión y dinamómetros de tracción con maletín'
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
2. Peso: Neto menor a 2.0 kg para optimizar el flete aéreo internacional.
3. Precio: Venta estimada en Argentina entre $150.000 y $3.500.000 ARS. Excluí tajantemente productos de consumo masivo, alimentos y artículos sin perfil técnico.
4. Rentabilidad: Costo de adquisición internacional (FOB + flete) menor al 20% del precio final en Argentina, garantizando margen neto superior al 40%.
5. Regulación: Sin restricciones ANMAT, ENACOM o licencias de importación no automáticas complejas.
6. Validación: Ventas comprobadas con registros reales (ej. "+50 vendidos", reseñas recientes) en Mercado Libre, Amazon o AliExpress. Mes evaluado: ${ctx.mes}. Cantidad acumulada de aprobados: ${cantidadAprobados}.
7. Priorizá artículos con alta demanda demostrada en el sector industrial, automotriz pesado y de mantenimiento HVAC.
8. Evitá productos con márgenes negativos o muy ajustados detectados en rondas anteriores.
9. Buscá herramientas que permitan venta cruzada y paquetes complementarios entre sí.`;
}
