import {
  addDays,
  addMonths,
  addYears,
  differenceInCalendarDays,
  endOfMonth,
  endOfYear,
  format,
  parseISO,
  startOfMonth,
  startOfYear,
} from 'date-fns'
import type { DetalleReporte, Productor, Reporte } from '../types'
import { computeDailyTotals, getWeekRange, rendimientoGlobal } from '../utils/report'

/**
 * Cálculo de métricas del dashboard a partir de los datos REALES de Supabase
 * (reportes + detalle_reporte). Función pura: sin efectos ni datos inventados.
 * Los filtros se aplican sobre la fecha real de cada captura diaria.
 */

export type PeriodoDashboard = 'hoy' | 'semana' | 'mes' | 'anio' | 'personalizado'
export type Rango = { desde: string; hasta: string }
export type Entrada = { rep: Reporte; det: DetalleReporte }

const fmt = (d: Date) => format(d, 'yyyy-MM-dd')

export const ETIQUETAS_PERIODO: Record<PeriodoDashboard, string> = {
  hoy: 'Hoy',
  semana: 'Semana actual',
  mes: 'Mes actual',
  anio: 'Año en curso',
  personalizado: 'Personalizado',
}

export const calcularRango = (periodo: PeriodoDashboard, hoy: string, desde?: string, hasta?: string): Rango => {
  const h = parseISO(hoy)
  if (periodo === 'hoy') return { desde: hoy, hasta: hoy }
  if (periodo === 'semana') {
    const r = getWeekRange(hoy)
    return { desde: r.weekStart, hasta: r.weekEnd }
  }
  if (periodo === 'mes') return { desde: fmt(startOfMonth(h)), hasta: fmt(endOfMonth(h)) }
  if (periodo === 'anio') return { desde: fmt(startOfYear(h)), hasta: fmt(endOfYear(h)) }
  const a = desde || hoy
  const b = hasta || hoy
  return a <= b ? { desde: a, hasta: b } : { desde: b, hasta: a }
}

/**
 * Período anterior COMPARABLE: cubre el mismo tramo de días transcurridos.
 * Ej.: si hoy es domingo y la semana empezó el jueves, se compara jueves–domingo contra
 * jueves–domingo de la semana anterior (no contra la semana completa).
 */
export const calcularRangoPrevio = (periodo: PeriodoDashboard, rango: Rango): Rango => {
  const ini = parseISO(rango.desde)
  const fin = parseISO(rango.hasta)
  if (periodo === 'mes') {
    const mesAnterior = addMonths(ini, -1)
    const finAnterior = addMonths(fin, -1)
    const tope = endOfMonth(mesAnterior)
    return { desde: fmt(startOfMonth(mesAnterior)), hasta: fmt(finAnterior > tope ? tope : finAnterior) }
  }
  if (periodo === 'anio') return { desde: fmt(startOfYear(addYears(ini, -1))), hasta: fmt(addYears(fin, -1)) }
  const desplazamiento = periodo === 'semana' ? 7 : periodo === 'hoy' ? 1 : differenceInCalendarDays(fin, ini) + 1
  return { desde: fmt(addDays(ini, -desplazamiento)), hasta: fmt(addDays(fin, -desplazamiento)) }
}

export type Totales = {
  cajas: number
  americana: number
  hindu: number
  cestasA: number
  cestasH: number
  cestas: number
  rendimiento: number
  rendimientoA: number
  rendimientoH: number
  reportes: number
  productoresConCaptura: number
  diasConCaptura: number
  registros: number
}

export const totalizar = (entradas: Entrada[]): Totales => {
  let cajas = 0, americana = 0, hindu = 0, cestasA = 0, cestasH = 0
  const reportes = new Set<string>()
  const productores = new Set<string>()
  const dias = new Set<string>()
  entradas.forEach(({ rep, det }) => {
    const t = computeDailyTotals(det)
    cajas += t.totalBoxes
    americana += t.totalAmericana
    hindu += t.totalHindu
    cestasA += det.cestas_a
    cestasH += det.cestas_h
    reportes.add(rep.id)
    productores.add(rep.productor_id)
    dias.add(det.fecha)
  })
  return {
    cajas,
    americana,
    hindu,
    cestasA,
    cestasH,
    cestas: cestasA + cestasH,
    rendimiento: rendimientoGlobal(cajas, cestasA + cestasH),
    rendimientoA: rendimientoGlobal(americana, cestasA),
    rendimientoH: rendimientoGlobal(hindu, cestasH),
    reportes: reportes.size,
    productoresConCaptura: productores.size,
    diasConCaptura: dias.size,
    registros: entradas.length,
  }
}

export const variacion = (actual: number, anterior: number): number | null =>
  anterior > 0 ? ((actual - anterior) / anterior) * 100 : null

export type FilaSemana = {
  clave: string
  etiqueta: string
  desde: string
  cajas: number
  americana: number
  hindu: number
  cestas: number
  rendimiento: number
}

export type FilaProductor = {
  id: string
  nombre: string
  codigo: string
  activo: boolean
  cajas: number
  americana: number
  hindu: number
  cestas: number
  rendimiento: number
  reportes: number
  ultimaFecha: string | null
}

export const aplanarEntradas = (reportes: Reporte[]): Entrada[] =>
  reportes.flatMap((rep) => rep.detalle_reporte.map((det) => ({ rep, det })))

export const filtrarEntradas = (entradas: Entrada[], rango: Rango) =>
  entradas.filter(({ det }) => det.fecha >= rango.desde && det.fecha <= rango.hasta)

export const agruparPorSemana = (entradas: Entrada[], hasta: string, semanas = 12): FilaSemana[] => {
  const mapa = new Map<string, FilaSemana & { orden: number; ca: number }>()
  entradas.forEach(({ rep, det }) => {
    if (det.fecha > hasta) return
    const clave = `${rep.anio}-${String(rep.semana).padStart(2, '0')}`
    const t = computeDailyTotals(det)
    const acc = mapa.get(clave) ?? {
      clave,
      etiqueta: `S${rep.semana}`,
      desde: rep.fecha_inicio,
      cajas: 0,
      americana: 0,
      hindu: 0,
      cestas: 0,
      rendimiento: 0,
      orden: rep.anio * 100 + rep.semana,
      ca: 0,
    }
    acc.cajas += t.totalBoxes
    acc.americana += t.totalAmericana
    acc.hindu += t.totalHindu
    acc.cestas += det.cestas_a + det.cestas_h
    mapa.set(clave, acc)
  })
  return Array.from(mapa.values())
    .sort((a, b) => a.orden - b.orden)
    .slice(-semanas)
    .map((f): FilaSemana => ({
      clave: f.clave,
      etiqueta: f.etiqueta,
      desde: f.desde,
      cajas: f.cajas,
      americana: f.americana,
      hindu: f.hindu,
      cestas: f.cestas,
      rendimiento: rendimientoGlobal(f.cajas, f.cestas),
    }))
}

export const agruparPorProductor = (entradas: Entrada[], productores: Productor[]): FilaProductor[] => {
  const info = new Map(productores.map((p) => [p.id, p]))
  const mapa = new Map<string, FilaProductor & { ids: Set<string> }>()
  entradas.forEach(({ rep, det }) => {
    const p = info.get(rep.productor_id)
    const t = computeDailyTotals(det)
    const acc = mapa.get(rep.productor_id) ?? {
      id: rep.productor_id,
      nombre: p?.nombre ?? 'Productor sin nombre',
      codigo: p?.codigo ?? '—',
      activo: p?.activo !== false,
      cajas: 0,
      americana: 0,
      hindu: 0,
      cestas: 0,
      rendimiento: 0,
      reportes: 0,
      ultimaFecha: null,
      ids: new Set<string>(),
    }
    acc.cajas += t.totalBoxes
    acc.americana += t.totalAmericana
    acc.hindu += t.totalHindu
    acc.cestas += det.cestas_a + det.cestas_h
    acc.ids.add(rep.id)
    if (!acc.ultimaFecha || det.fecha > acc.ultimaFecha) acc.ultimaFecha = det.fecha
    mapa.set(rep.productor_id, acc)
  })
  return Array.from(mapa.values())
    .map(({ ids, ...f }) => ({ ...f, reportes: ids.size, rendimiento: rendimientoGlobal(f.cajas, f.cestas) }))
    .sort((a, b) => b.cajas - a.cajas)
}

export type MetricasDashboard = ReturnType<typeof calcularMetricasDashboard>

export const calcularMetricasDashboard = (
  reportes: Reporte[],
  productores: Productor[],
  periodo: PeriodoDashboard,
  hoy: string,
  desde?: string,
  hasta?: string,
) => {
  const rango = calcularRango(periodo, hoy, desde, hasta)
  // Para comparar solo se consideran los días ya transcurridos del período.
  const rangoTranscurrido = { desde: rango.desde, hasta: rango.hasta > hoy ? hoy : rango.hasta }
  const rangoPrevio = calcularRangoPrevio(periodo, rangoTranscurrido)
  const todas = aplanarEntradas(reportes)
  const actuales = filtrarEntradas(todas, rango)
  const previas = filtrarEntradas(todas, rangoPrevio)
  const actualesComparables = filtrarEntradas(todas, rangoTranscurrido)
  const totales = totalizar(actuales)
  const totalesPrevios = totalizar(previas)
  const totalesComparables = totalizar(actualesComparables)
  const anioDesde = `${rango.hasta.slice(0, 4)}-01-01`
  const acumuladoAnio = totalizar(filtrarEntradas(todas, { desde: anioDesde, hasta: rango.hasta }))
  const activos = productores.filter((p) => p.activo !== false).length

  return {
    rango,
    rangoPrevio,
    entradas: actuales,
    totales,
    totalesPrevios,
    acumuladoAnio,
    deltas: {
      cajas: variacion(totalesComparables.cajas, totalesPrevios.cajas),
      reportes: variacion(totalesComparables.reportes, totalesPrevios.reportes),
      rendimiento: variacion(totalesComparables.rendimiento, totalesPrevios.rendimiento),
    },
    productores: { total: productores.length, activos, inactivos: productores.length - activos },
    semanal: agruparPorSemana(todas, rango.hasta),
    porProductor: agruparPorProductor(actuales, productores),
  }
}
