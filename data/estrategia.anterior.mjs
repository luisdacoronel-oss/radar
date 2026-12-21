// CAMBIOS: Incrementé la versión a 26, refiné las categorías hacia instrumental técnico de alto valor y bajo peso, incorporé nichos de metrología óptica y mantenimiento industrial, y optimicé el filtro de precios mínimos.
export const VERSION = 26;

export const categorias = [
  'instrumental de metrología dimensional y control de calidad industrial, micrómetros y calibres especiales en estuche',
  'instrumental óptico y diagnóstico para redes de fibra óptica, reflectómetros OTDR y medidores de potencia compactos',
  'equipos de medición eléctrica avanzada, telurómetros portátiles, microóhmetros y pinzas de fuga para mantenimiento',
  'instrumentos para climatización y refrigeración HVAC comercial, manifolds digitales y detectores de fuga de gas',
  'herramientas de diagnóstico automotriz electrónico, medidores de compresión con sensor digital y osciloscopios de mano',
  'instrumental de ensayo de materiales, durómetros portátiles tipo Leeb, rugosímetros y medidores de adherencia',
  'sensores e instrumentos de medición ambiental y seguridad laboral, detectores multigas y luxómetros calibrables',
  'equipos de pesaje y dinamometría industrial compacta, dinamómetros de tracción digital y celdas de carga portátiles'
];

export const temas = [
  'gestión aduanera y régimen de courier puerta a puerta para instrumental de medición en Argentina',
  'técnicas de pricing en Mercado Libre para mantener márgenes operativos frente a las retenciones impositivas',
  'posicionamiento orgánico de productos técnicos especializados en Mercado Libre y tiendas online',
  'análisis de rentabilidad bruta y cálculo de flete aéreo según relación peso y volumen',
  'estrategias de venta consultiva para clientes corporativos y talleres especializados',
  'evaluación de proveedores en origen y control de garantías en plataformas mayoristas internacionales',
  'configuración de canales de atención y post-venta para reducir devoluciones y reclamos',
  'políticas de stock de seguridad para productos importados de alta rotación y alto margen'
];

export const temasVideo = [
  'cinco herramientas técnicas con alta rentabilidad para importar a Argentina en 2025',
  'cómo calcular con precisión el costo final de importación por courier con todos los impuestos',
  'método comprobado para validar la demanda de instrumental industrial en Mercado Libre',
  'estrategias de publicación técnica y diferenciación frente a competidores mayoristas',
  'cómo asegurar un margen neto superior al 40 por ciento vendiendo equipamiento técnico'
];

export const productosPorVuelta = 5;

export function instruccionesBusqueda(ctx) {
  const indice = (ctx.vuelta || 0) % categorias.length;
  const categoriaObjetivo = categorias[indice];
  const cantidadAprobados = (ctx.aprobados && ctx.aprobados.length) || 0;

  return `Concentrate en la categoría "${categoriaObjetivo}".
Buscá productos que cumplan estrictamente las siguientes condiciones:
1. Formato obligatorio: kit completo, valija de diagnóstico, maletín rígido con accesorios o set profesional listo para trabajar.
2. Peso físico neto menor a 2.0 kg y empaque compacto para no encarecer el flete aéreo de importación.
3. Precio de venta en Argentina entre $120.000 ARS y $2.500.000 ARS. Descartá de inmediato artículos de bajo valor y consumo masivo.
4. Costo de adquisición con fabricante internacional menor o igual al 18% del precio final en Argentina.
5. Sin requerimientos regulatorios complejos de ANMAT ni homologaciones de telecomunicaciones con radiofrecuencia (sin ENACOM).
6. Ventas comprobadas con registros reales en Mercado Libre, Amazon o AliExpress. Mes evaluado: ${ctx.mes}. Cantidad acumulada de aprobados: ${cantidadAprobados}.`;
}
