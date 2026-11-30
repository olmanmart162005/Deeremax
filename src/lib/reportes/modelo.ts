import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import type { Productor, Reporte } from '../../types'
import { computeDailyTotals, computeWeeklyTotals, rendimientoGlobal, weeklyRendimiento } from '../../utils/report'

/**
 * Modelo único de reporte (idea tomada de WATER 7): la vista previa, el PDF, la imagen,
 * el Excel y el CSV se generan TODOS desde esta misma estructura, así nunca difieren.
 * Las celdas guardan el valor real (número o texto); el formato se aplica al exportar.
 */
export type TipoCelda = 'texto' | 'entero' | 'decimal'
export type Celda = string | number

export type ColumnaReporte = {
  clave: string
  titulo: string
  /** Encabezado de grupo superior (p. ej. "CAJAS DE AMERICANA"); columnas consecutivas con el mismo grupo se combinan. */
  grupo?: string
  tipo: TipoCelda
  /** Peso relativo de ancho para PDF/imagen. */
  ancho: number
  /** Se muestra destacado en la cabecera de cada ficha móvil (p. ej. total de cajas). */
  destacar?: boolean
}

export type ReporteDocumento = {
  titulo: string
  /** Líneas de identificación bajo el título (productor, código, período…). */
  encabezado: Array<{ etiqueta: string; valor: string }>
  cifras: Array<{ titulo: string; valor: string }>
  columnas: ColumnaReporte[]
  filas: Celda[][]
  totales: Celda[] | null
  notas: string[]
  emitido: string
  nombreArchivo: string
}

const n = (v: number) => (Number.isFinite(v) ? v : 0)

export const formatearCelda = (valor: Celda, tipo: TipoCelda): string => {
  if (typeof valor === 'string') return valor
  if (tipo === 'decimal') return n(valor).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  if (tipo === 'entero') return Math.round(n(valor)).toLocaleString('en-US')
  return String(valor)
}

const slug = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 60) || 'reporte'

const fechaLarga = (iso: string) => format(parseISO(iso), "d 'de' MMMM 'de' yyyy", { locale: es })
const emitidoAhora = () =>
  new Date().toLocaleString('es-HN', {
    timeZone: 'America/Tegucigalpa',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

/* ------------------------- Reporte semanal por productor ------------------------- */
export const armarReporteProductor = (reporte: Reporte, productor: Productor | null | undefined): ReporteDocumento => {
  const t = computeWeeklyTotals(reporte)
  const r = weeklyRendimiento(reporte)
  const cal = reporte.detalle_reporte.reduce(
    (a, d) => ({
      a4: a.a4 + d.americana_4, a5: a.a5 + d.americana_5, a7: a.a7 + d.americana_7,
      h4: a.h4 + d.hindu_4, h5: a.h5 + d.hindu_5, h7: a.h7 + d.hindu_7,
    }),
    { a4: 0, a5: 0, a7: 0, h4: 0, h5: 0, h7: 0 },
  )
  const nombre = (productor?.nombre ?? 'Productor').toUpperCase()

  return {
    titulo: 'Reporte de empaque',
    encabezado: [
      { etiqueta: 'Productor', valor: nombre },
      { etiqueta: 'Código', valor: (productor?.codigo ?? '—').toUpperCase() },
      { etiqueta: 'Semana', valor: `${reporte.semana} del año ${reporte.anio}` },
      { etiqueta: 'Período', valor: `${fechaLarga(reporte.fecha_inicio)} al ${fechaLarga(reporte.fecha_fin)}` },
    ],
    cifras: [
      { titulo: 'Total cajas', valor: formatearCelda(t.totalBoxes, 'entero') },
      { titulo: 'Cestas A / H', valor: `${formatearCelda(t.cestasA, 'entero')} / ${formatearCelda(t.cestasH, 'entero')}` },
      { titulo: 'Rendimiento A / H', valor: `${r.rendimientoA.toFixed(2)} / ${r.rendimientoH.toFixed(2)}` },
      { titulo: 'Rendimiento global', valor: rendimientoGlobal(t.totalBoxes, t.cestasA + t.cestasH).toFixed(2) },
    ],
    columnas: [
      { clave: 'fecha', titulo: 'Fecha', tipo: 'texto', ancho: 1.5 },
      { clave: 'ca', titulo: 'A', grupo: 'Cestas', tipo: 'entero', ancho: 0.9 },
      { clave: 'ch', titulo: 'H', grupo: 'Cestas', tipo: 'entero', ancho: 0.9 },
      { clave: 'a4', titulo: 'A-4kg', grupo: 'Cajas de Americana', tipo: 'entero', ancho: 1 },
      { clave: 'a5', titulo: 'A-5kg', grupo: 'Cajas de Americana', tipo: 'entero', ancho: 1 },
      { clave: 'a7', titulo: 'A-7kg', grupo: 'Cajas de Americana', tipo: 'entero', ancho: 1 },
      { clave: 'h4', titulo: 'H-4kg', grupo: 'Cajas de Hindú', tipo: 'entero', ancho: 1 },
      { clave: 'h5', titulo: 'H-5kg', grupo: 'Cajas de Hindú', tipo: 'entero', ancho: 1 },
      { clave: 'h7', titulo: 'H-7kg', grupo: 'Cajas de Hindú', tipo: 'entero', ancho: 1 },
      { clave: 'tot', titulo: 'Total cajas', tipo: 'entero', ancho: 1.1, destacar: true },
      { clave: 'ra', titulo: 'A', grupo: 'Rendimiento', tipo: 'decimal', ancho: 0.9 },
      { clave: 'rh', titulo: 'H', grupo: 'Rendimiento', tipo: 'decimal', ancho: 0.9 },
    ],
    filas: reporte.detalle_reporte.map((d) => {
      const c = computeDailyTotals(d)
      return [
        format(parseISO(d.fecha), 'EEE dd-MMM-yy', { locale: es }),
        d.cestas_a, d.cestas_h, d.americana_4, d.americana_5, d.americana_7, d.hindu_4, d.hindu_5, d.hindu_7,
        c.totalBoxes, c.rendimientoA, c.rendimientoH,
      ]
    }),
    totales: ['TOTAL', t.cestasA, t.cestasH, cal.a4, cal.a5, cal.a7, cal.h4, cal.h5, cal.h7, t.totalBoxes, r.rendimientoA, r.rendimientoH],
    notas: reporte.detalle_reporte
      .filter((d) => d.observaciones?.trim())
      .map((d) => `${format(parseISO(d.fecha), 'dd-MMM-yy', { locale: es })}: ${d.observaciones!.trim()}`),
    emitido: emitidoAhora(),
    nombreArchivo: `reporte-${slug(nombre)}-semana-${reporte.semana}-${reporte.anio}`,
  }
}

/* ------------------------- Reporte general semanal ------------------------- */
export type FilaGeneral = {
  productor: string
  totalCestasAmericanasEnviadas: number
  totalCestasHinduEnviadas: number
  totalAmericanasEmpacadas: number
  totalHinduEmpacadas: number
  totalCestasEnviadas: number
  totalCajasEmpacadas: number
}

export const armarReporteGeneral = (
  filas: FilaGeneral[],
  meta: { semana: number; anio: number; fechaInicio: string; fechaFin: string },
): ReporteDocumento => {
  const s = filas.reduce(
    (a, f) => ({
      ca: a.ca + f.totalCestasAmericanasEnviadas,
      ch: a.ch + f.totalCestasHinduEnviadas,
      aa: a.aa + f.totalAmericanasEmpacadas,
      hh: a.hh + f.totalHinduEmpacadas,
      tc: a.tc + f.totalCestasEnviadas,
      tj: a.tj + f.totalCajasEmpacadas,
    }),
    { ca: 0, ch: 0, aa: 0, hh: 0, tc: 0, tj: 0 },
  )
  return {
    titulo: 'Reporte general semanal de productores',
    encabezado: [
      { etiqueta: 'Semana', valor: `${meta.semana} del año ${meta.anio}` },
      { etiqueta: 'Período', valor: `${fechaLarga(meta.fechaInicio)} al ${fechaLarga(meta.fechaFin)}` },
    ],
    cifras: [
      { titulo: 'Productores', valor: formatearCelda(filas.length, 'entero') },
      { titulo: 'Total cestas', valor: formatearCelda(s.tc, 'entero') },
      { titulo: 'Total cajas', valor: formatearCelda(s.tj, 'entero') },
      { titulo: 'Rendimiento global', valor: rendimientoGlobal(s.tj, s.tc).toFixed(2) },
    ],
    columnas: [
      { clave: 'prod', titulo: 'Productor', tipo: 'texto', ancho: 2.6 },
      { clave: 'ca', titulo: 'Americana', grupo: 'Cestas enviadas', tipo: 'entero', ancho: 1 },
      { clave: 'ch', titulo: 'Hindú', grupo: 'Cestas enviadas', tipo: 'entero', ancho: 1 },
      { clave: 'aa', titulo: 'Americana', grupo: 'Cajas empacadas', tipo: 'entero', ancho: 1 },
      { clave: 'hh', titulo: 'Hindú', grupo: 'Cajas empacadas', tipo: 'entero', ancho: 1 },
      { clave: 'tc', titulo: 'Total cestas', tipo: 'entero', ancho: 1.1 },
      { clave: 'tj', titulo: 'Total cajas', tipo: 'entero', ancho: 1.1, destacar: true },
      { clave: 'rd', titulo: 'Rendimiento', tipo: 'decimal', ancho: 1.1 },
    ],
    filas: filas.map((f) => [
      f.productor,
      f.totalCestasAmericanasEnviadas,
      f.totalCestasHinduEnviadas,
      f.totalAmericanasEmpacadas,
      f.totalHinduEmpacadas,
      f.totalCestasEnviadas,
      f.totalCajasEmpacadas,
      rendimientoGlobal(f.totalCajasEmpacadas, f.totalCestasEnviadas),
    ]),
    totales: filas.length ? ['TOTAL', s.ca, s.ch, s.aa, s.hh, s.tc, s.tj, rendimientoGlobal(s.tj, s.tc)] : null,
    notas: [],
    emitido: emitidoAhora(),
    nombreArchivo: `reporte-general-semana-${meta.semana}-${meta.anio}`,
  }
}
