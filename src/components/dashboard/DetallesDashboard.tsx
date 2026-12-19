import { useMemo, useState } from 'react'
import { AlertTriangle, ArrowRight, Info, Search } from 'lucide-react'
import type { Productor, Reporte } from '../../types'
import type { EventoAuditoria } from '../../services/auditoria'
import {
  calcularMetricasDashboard,
  type Entrada,
  type FilaProductor,
  type PeriodoDashboard,
} from '../../lib/metricas'
import { computeDailyTotals, computeWeeklyTotals, rendimientoGlobal, weeklyRendimiento } from '../../utils/report'
import { fechaCorta, fechaHora, hora, numero } from '../../lib/formato'
import { EstadoVacio, MiniStat, Segmentado, SkeletonFilas, TablaDatos, Variacion } from '../ui/primitivos'
import { GraficoProduccionSemanal, GraficoProductores, GraficoRendimiento, GraficoVariedad } from './graficos'

const PERIODOS: Array<{ valor: PeriodoDashboard; texto: string }> = [
  { valor: 'semana', texto: 'Semana' },
  { valor: 'mes', texto: 'Mes' },
  { valor: 'anio', texto: 'Año' },
]

const estadoReporte = (rep: Reporte) => {
  const r = weeklyRendimiento(rep)
  return r.rendimientoA > 0.5 || r.rendimientoH > 0.5
    ? { texto: 'Bueno', clase: 'dm-chip-ok' }
    : { texto: 'Bajo rendimiento', clase: 'dm-chip-alerta' }
}

const usePeriodoLocal = (inicial: PeriodoDashboard) => {
  const [p, setP] = useState<PeriodoDashboard>(inicial === 'hoy' || inicial === 'personalizado' ? 'semana' : inicial)
  return [p, setP] as const
}

/* =========================== PRODUCTORES =========================== */
export function DetalleProductores({
  productores,
  reportes,
  filtroInicial = 'todos',
  onAbrirProductor,
}: {
  productores: Productor[]
  reportes: Reporte[]
  filtroInicial?: 'todos' | 'activos' | 'inactivos'
  onAbrirProductor: (p: Productor) => void
}) {
  const [busqueda, setBusqueda] = useState('')
  const [estado, setEstado] = useState(filtroInicial)

  const resumen = useMemo(() => {
    const mapa = new Map<string, { cajas: number; cestas: number; ultima: string | null; semanas: number }>()
    reportes.forEach((rep) => {
      const t = computeWeeklyTotals(rep)
      const acc = mapa.get(rep.productor_id) ?? { cajas: 0, cestas: 0, ultima: null, semanas: 0 }
      acc.cajas += t.totalBoxes
      acc.cestas += t.cestasA + t.cestasH
      acc.semanas += 1
      const ult = rep.detalle_reporte.at(-1)?.fecha ?? rep.fecha_inicio
      if (!acc.ultima || ult > acc.ultima) acc.ultima = ult
      mapa.set(rep.productor_id, acc)
    })
    return mapa
  }, [reportes])

  const activos = productores.filter((p) => p.activo !== false).length
  const q = busqueda.trim().toLowerCase()
  const filas = productores.filter((p) => {
    if (estado === 'activos' && p.activo === false) return false
    if (estado === 'inactivos' && p.activo !== false) return false
    return !q || [p.nombre, p.codigo, p.finca, p.sector].some((v) => (v ?? '').toLowerCase().includes(q))
  })

  return (
    <div className="dm-detalle">
      <div className="dm-ministats">
        <MiniStat etiqueta="Total registrados" valor={numero(productores.length)} />
        <MiniStat etiqueta="Activos" valor={numero(activos)} />
        <MiniStat etiqueta="Inactivos" valor={numero(productores.length - activos)} />
      </div>
      <div className="dm-barra-filtros">
        <label className="dm-buscador">
          <Search size={16} aria-hidden="true" />
          <span className="sr-only">Buscar productor</span>
          <input type="search" placeholder="Buscar por nombre, código, cuenta o sector" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
        </label>
        <Segmentado
          etiqueta="Estado"
          valor={estado}
          onCambio={setEstado}
          opciones={[
            { valor: 'todos', texto: 'Todos' },
            { valor: 'activos', texto: 'Activos' },
            { valor: 'inactivos', texto: 'Inactivos' },
          ]}
        />
      </div>
      <TablaDatos
        filas={filas}
        claveFila={(p) => p.id}
        onFila={onAbrirProductor}
        etiquetaFila={(p) => `Abrir historial de ${p.nombre}`}
        ordenInicial={{ clave: 'nombre', dir: 'asc' }}
        vacio={<EstadoVacio titulo="No hay productores que coincidan" detalle="Ajusta la búsqueda o el filtro de estado." />}
        columnas={[
          { clave: 'nombre', titulo: 'Productor', valorOrden: (p) => p.nombre, render: (p) => (
            <div className="dm-celda-titulo"><strong>{p.nombre}</strong><span>{p.codigo ?? '—'}{p.finca ? ` · Cta. ${p.finca}` : ''}</span></div>
          ) },
          { clave: 'estado', titulo: 'Estado', valorOrden: (p) => (p.activo === false ? 1 : 0), render: (p) => (
            <span className={`dm-chip ${p.activo === false ? 'dm-chip-neutro' : 'dm-chip-ok'}`}>{p.activo === false ? 'Inactivo' : 'Activo'}</span>
          ) },
          { clave: 'cajas', titulo: 'Cajas históricas', alinear: 'der', valorOrden: (p) => resumen.get(p.id)?.cajas ?? 0, render: (p) => numero(resumen.get(p.id)?.cajas ?? 0) },
          { clave: 'rend', titulo: 'Rendimiento', alinear: 'der', ocultarMovil: true, valorOrden: (p) => { const r = resumen.get(p.id); return r ? rendimientoGlobal(r.cajas, r.cestas) : 0 }, render: (p) => { const r = resumen.get(p.id); return r ? rendimientoGlobal(r.cajas, r.cestas).toFixed(2) : '—' } },
          { clave: 'ultima', titulo: 'Última captura', valorOrden: (p) => resumen.get(p.id)?.ultima ?? '', render: (p) => fechaCorta(resumen.get(p.id)?.ultima) },
          { clave: 'ir', titulo: '', render: () => <ArrowRight size={16} className="dm-fila-flecha" aria-hidden="true" /> },
        ]}
      />
    </div>
  )
}

/* =========================== PRODUCCIÓN =========================== */
export function DetalleProduccion({
  reportes,
  productores,
  periodoInicial,
  hoy,
}: {
  reportes: Reporte[]
  productores: Productor[]
  periodoInicial: PeriodoDashboard
  hoy: string
}) {
  const [periodo, setPeriodo] = usePeriodoLocal(periodoInicial)
  const m = useMemo(() => calcularMetricasDashboard(reportes, productores, periodo, hoy), [reportes, productores, periodo, hoy])
  const nombre = useMemo(() => new Map(productores.map((p) => [p.id, p.nombre])), [productores])
  const registros = useMemo(() => [...m.entradas].sort((a, b) => b.det.fecha.localeCompare(a.det.fecha)), [m.entradas])

  return (
    <div className="dm-detalle">
      <div className="dm-barra-filtros">
        <Segmentado etiqueta="Período" valor={periodo} onCambio={setPeriodo} opciones={PERIODOS} />
        <span className="dm-rango">{fechaCorta(m.rango.desde)} – {fechaCorta(m.rango.hasta)}</span>
      </div>
      <div className="dm-ministats">
        <MiniStat etiqueta="Producción total" valor={numero(m.totales.cajas)} unidad="cajas" nota={<Variacion valor={m.deltas.cajas} />} />
        <MiniStat etiqueta="Americana" valor={numero(m.totales.americana)} unidad="cajas" />
        <MiniStat etiqueta="Hindú" valor={numero(m.totales.hindu)} unidad="cajas" />
        <MiniStat etiqueta="Días con captura" valor={numero(m.totales.diasConCaptura)} />
      </div>

      <section className="dm-bloque">
        <h3>Producción por semana</h3>
        <p className="dm-bloque-ayuda">Últimas 12 semanas hasta el cierre del período · Americana (verde) y Hindú (amarillo).</p>
        {m.semanal.length === 0 ? <EstadoVacio titulo="Sin capturas registradas" /> : <GraficoProduccionSemanal datos={m.semanal} />}
      </section>

      <div className="dm-rejilla-2">
        <section className="dm-bloque">
          <h3>Por productor</h3>
          {m.porProductor.length === 0 ? <EstadoVacio titulo="Sin producción en el período" /> : <GraficoProductores datos={m.porProductor} />}
        </section>
        <section className="dm-bloque">
          <h3>Distribución por variedad</h3>
          {m.totales.cajas === 0 ? (
            <EstadoVacio titulo="Sin producción en el período" />
          ) : (
            <>
              <GraficoVariedad americana={m.totales.americana} hindu={m.totales.hindu} />
              <ul className="dm-leyenda">
                <li><i className="dm-punto dm-punto-verde" />Americana <strong>{((m.totales.americana / m.totales.cajas) * 100).toFixed(1)}%</strong></li>
                <li><i className="dm-punto dm-punto-amarillo" />Hindú <strong>{((m.totales.hindu / m.totales.cajas) * 100).toFixed(1)}%</strong></li>
              </ul>
            </>
          )}
        </section>
      </div>

      <section className="dm-bloque">
        <h3>Registros diarios del período</h3>
        <TablaDatos<Entrada>
          filas={registros}
          claveFila={(e) => e.det.id}
          vacio={<EstadoVacio titulo="No hay registros en este período" />}
          columnas={[
            { clave: 'fecha', titulo: 'Fecha', valorOrden: (e) => e.det.fecha, render: (e) => fechaCorta(e.det.fecha) },
            { clave: 'prod', titulo: 'Productor', valorOrden: (e) => nombre.get(e.rep.productor_id) ?? '', render: (e) => nombre.get(e.rep.productor_id) ?? '—' },
            { clave: 'a', titulo: 'Americana', alinear: 'der', valorOrden: (e) => computeDailyTotals(e.det).totalAmericana, render: (e) => numero(computeDailyTotals(e.det).totalAmericana) },
            { clave: 'h', titulo: 'Hindú', alinear: 'der', valorOrden: (e) => computeDailyTotals(e.det).totalHindu, render: (e) => numero(computeDailyTotals(e.det).totalHindu) },
            { clave: 't', titulo: 'Total cajas', alinear: 'der', valorOrden: (e) => computeDailyTotals(e.det).totalBoxes, render: (e) => <strong>{numero(computeDailyTotals(e.det).totalBoxes)}</strong> },
          ]}
        />
      </section>
    </div>
  )
}

/* =========================== CAPTURAS =========================== */
export function DetalleCapturas({
  reportes,
  productores,
  periodoInicial,
  hoy,
  onAbrirReporte,
}: {
  reportes: Reporte[]
  productores: Productor[]
  periodoInicial: PeriodoDashboard
  hoy: string
  onAbrirReporte: (r: Reporte) => void
}) {
  const [periodo, setPeriodo] = usePeriodoLocal(periodoInicial)
  const m = useMemo(() => calcularMetricasDashboard(reportes, productores, periodo, hoy), [reportes, productores, periodo, hoy])
  const nombre = useMemo(() => new Map(productores.map((p) => [p.id, p.nombre])), [productores])
  const ids = new Set(m.entradas.map((e) => e.rep.id))
  const delPeriodo = reportes.filter((r) => ids.has(r.id))
  const ultimas = [...m.entradas]
    .sort((a, b) => (b.det.updated_at || b.det.created_at).localeCompare(a.det.updated_at || a.det.created_at))
    .slice(0, 8)
  const bajos = delPeriodo.filter((r) => estadoReporte(r).clase === 'dm-chip-alerta').length

  return (
    <div className="dm-detalle">
      <div className="dm-barra-filtros">
        <Segmentado etiqueta="Período" valor={periodo} onCambio={setPeriodo} opciones={PERIODOS} />
        <span className="dm-rango">{fechaCorta(m.rango.desde)} – {fechaCorta(m.rango.hasta)}</span>
      </div>
      <div className="dm-ministats">
        <MiniStat etiqueta="Reportes semanales" valor={numero(m.totales.reportes)} nota={<Variacion valor={m.deltas.reportes} />} />
        <MiniStat etiqueta="Registros diarios" valor={numero(m.totales.registros)} />
        <MiniStat etiqueta="Productores con captura" valor={numero(m.totales.productoresConCaptura)} unidad={`de ${m.productores.activos} activos`} />
        <MiniStat etiqueta="Con bajo rendimiento" valor={numero(bajos)} />
      </div>

      <section className="dm-bloque">
        <h3>Reportes del período</h3>
        <TablaDatos<Reporte>
          filas={delPeriodo}
          claveFila={(r) => r.id}
          onFila={onAbrirReporte}
          etiquetaFila={(r) => `Abrir reporte de ${nombre.get(r.productor_id) ?? ''}`}
          ordenInicial={{ clave: 'semana', dir: 'desc' }}
          vacio={<EstadoVacio titulo="No hay capturas en este período" />}
          columnas={[
            { clave: 'semana', titulo: 'Semana', valorOrden: (r) => r.anio * 100 + r.semana, render: (r) => (
              <div className="dm-celda-titulo"><strong>Semana {r.semana}</strong><span>{fechaCorta(r.fecha_inicio)} – {fechaCorta(r.fecha_fin)}</span></div>
            ) },
            { clave: 'prod', titulo: 'Productor', valorOrden: (r) => nombre.get(r.productor_id) ?? '', render: (r) => nombre.get(r.productor_id) ?? '—' },
            { clave: 'dias', titulo: 'Días', alinear: 'der', valorOrden: (r) => r.detalle_reporte.length, render: (r) => `${r.detalle_reporte.length}/7` },
            { clave: 'cajas', titulo: 'Cajas', alinear: 'der', valorOrden: (r) => computeWeeklyTotals(r).totalBoxes, render: (r) => numero(computeWeeklyTotals(r).totalBoxes) },
            { clave: 'estado', titulo: 'Estado', render: (r) => { const e = estadoReporte(r); return <span className={`dm-chip ${e.clase}`}>{e.texto}</span> } },
          ]}
        />
      </section>

      <section className="dm-bloque">
        <h3>Últimas capturas registradas</h3>
        {ultimas.length === 0 ? (
          <EstadoVacio titulo="Sin capturas recientes" />
        ) : (
          <ol className="dm-lista-tiempo">
            {ultimas.map((e) => (
              <li key={e.det.id}>
                <span className="dm-lista-fecha">{fechaCorta(e.det.fecha)}</span>
                <span className="dm-lista-texto">
                  <strong>{nombre.get(e.rep.productor_id) ?? '—'}</strong> · {numero(computeDailyTotals(e.det).totalBoxes)} cajas
                  <small>Registrado {fechaHora(e.det.updated_at || e.det.created_at)}</small>
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  )
}

/* =========================== RENDIMIENTO =========================== */
export function DetalleRendimiento({
  reportes,
  productores,
  periodoInicial,
  hoy,
}: {
  reportes: Reporte[]
  productores: Productor[]
  periodoInicial: PeriodoDashboard
  hoy: string
}) {
  const [periodo, setPeriodo] = usePeriodoLocal(periodoInicial)
  const m = useMemo(() => calcularMetricasDashboard(reportes, productores, periodo, hoy), [reportes, productores, periodo, hoy])
  const ranking = m.porProductor.filter((p) => p.cestas > 0)

  return (
    <div className="dm-detalle">
      <div className="dm-barra-filtros">
        <Segmentado etiqueta="Período" valor={periodo} onCambio={setPeriodo} opciones={PERIODOS} />
        <span className="dm-rango">{fechaCorta(m.rango.desde)} – {fechaCorta(m.rango.hasta)}</span>
      </div>
      <div className="dm-ministats">
        <MiniStat etiqueta="Rendimiento global" valor={m.totales.rendimiento.toFixed(2)} unidad="cajas/cesta" nota={<Variacion valor={m.deltas.rendimiento} />} />
        <MiniStat etiqueta="Americana" valor={m.totales.rendimientoA.toFixed(2)} unidad="cajas/cesta" />
        <MiniStat etiqueta="Hindú" valor={m.totales.rendimientoH.toFixed(2)} unidad="cajas/cesta" />
        <MiniStat etiqueta="Período anterior" valor={m.totalesPrevios.rendimiento.toFixed(2)} unidad="cajas/cesta" nota={`${fechaCorta(m.rangoPrevio.desde)} – ${fechaCorta(m.rangoPrevio.hasta)}`} />
      </div>

      <aside className="dm-nota">
        <Info size={16} aria-hidden="true" />
        <p>
          <strong>Cómo se calcula:</strong> total de cajas empacadas ÷ total de cestas recibidas en el período
          ({numero(m.totales.cajas)} ÷ {numero(m.totales.cestas)}). Por variedad: cajas Americana ÷ cestas Americana y
          cajas Hindú ÷ cestas Hindú. Se pondera por volumen, así un productor que solo envía una variedad no queda subestimado.
        </p>
      </aside>

      <section className="dm-bloque">
        <h3>Evolución semanal del rendimiento</h3>
        {m.semanal.length === 0 ? <EstadoVacio titulo="Sin datos suficientes" /> : <GraficoRendimiento datos={m.semanal} />}
      </section>

      <section className="dm-bloque">
        <h3>Rendimiento por productor</h3>
        <TablaDatos<FilaProductor>
          filas={ranking}
          claveFila={(p) => p.id}
          ordenInicial={{ clave: 'rend', dir: 'desc' }}
          vacio={<EstadoVacio titulo="Sin capturas con cestas en el período" />}
          columnas={[
            { clave: 'nombre', titulo: 'Productor', valorOrden: (p) => p.nombre, render: (p) => <strong>{p.nombre}</strong> },
            { clave: 'rend', titulo: 'Rendimiento', alinear: 'der', valorOrden: (p) => p.rendimiento, render: (p) => p.rendimiento.toFixed(2) },
            { clave: 'cajas', titulo: 'Cajas', alinear: 'der', valorOrden: (p) => p.cajas, render: (p) => numero(p.cajas) },
            { clave: 'cestas', titulo: 'Cestas', alinear: 'der', valorOrden: (p) => p.cestas, render: (p) => numero(p.cestas) },
          ]}
        />
      </section>
    </div>
  )
}

/* =========================== ACTIVIDAD =========================== */
export function DetalleActividad({
  eventos,
  cargando,
  error,
  soloPropia,
}: {
  eventos: EventoAuditoria[]
  cargando: boolean
  error: string | null
  soloPropia: boolean
}) {
  const [busqueda, setBusqueda] = useState('')
  const [modulo, setModulo] = useState('todos')
  const modulos = Array.from(new Set(eventos.map((e) => e.modulo))).sort((a, b) => a.localeCompare(b, 'es'))
  const q = busqueda.trim().toLowerCase()
  const filas = eventos.filter(
    (e) =>
      (modulo === 'todos' || e.modulo === modulo) &&
      (!q || [e.descripcion, e.accion, e.usuarioNombre, e.usuarioEmail].some((v) => (v ?? '').toLowerCase().includes(q))),
  )

  if (cargando) return <SkeletonFilas filas={6} />
  if (error) return <EstadoVacio icono={<AlertTriangle size={22} />} titulo="No se pudo cargar la actividad" detalle={error} />

  return (
    <div className="dm-detalle">
      {soloPropia && (
        <aside className="dm-nota">
          <Info size={16} aria-hidden="true" />
          <p>Se muestra tu propia actividad. El historial completo es visible para el Super Admin y el Supervisor.</p>
        </aside>
      )}
      <div className="dm-barra-filtros">
        <label className="dm-buscador">
          <Search size={16} aria-hidden="true" />
          <span className="sr-only">Buscar en la actividad</span>
          <input type="search" placeholder="Buscar usuario, acción o detalle" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
        </label>
        <label className="dm-select-compacto">
          <span className="sr-only">Módulo</span>
          <select value={modulo} onChange={(e) => setModulo(e.target.value)}>
            <option value="todos">Todos los módulos</option>
            {modulos.map((mod) => <option key={mod} value={mod}>{mod}</option>)}
          </select>
        </label>
      </div>
      <TablaDatos<EventoAuditoria>
        filas={filas}
        claveFila={(e) => e.id}
        porPagina={12}
        vacio={<EstadoVacio titulo="Sin actividad registrada" />}
        columnas={[
          { clave: 'fecha', titulo: 'Fecha', valorOrden: (e) => e.createdAt, render: (e) => (
            <div className="dm-celda-titulo"><strong>{fechaCorta(e.createdAt)}</strong><span>{hora(e.createdAt)}</span></div>
          ) },
          { clave: 'usuario', titulo: 'Usuario', valorOrden: (e) => e.usuarioNombre || e.usuarioEmail || '', render: (e) => e.usuarioNombre || e.usuarioEmail || 'Usuario' },
          { clave: 'modulo', titulo: 'Módulo', valorOrden: (e) => e.modulo, render: (e) => <span className="dm-chip dm-chip-neutro">{e.modulo}</span> },
          { clave: 'accion', titulo: 'Acción', valorOrden: (e) => e.accion, render: (e) => <code className="dm-codigo">{e.accion}</code>, ocultarMovil: true },
          { clave: 'detalle', titulo: 'Detalle', render: (e) => <span className="dm-detalle-texto">{e.descripcion}</span> },
        ]}
      />
      <p className="dm-bloque-ayuda">Se consultan los {eventos.length} eventos más recientes registrados en la auditoría.</p>
    </div>
  )
}
