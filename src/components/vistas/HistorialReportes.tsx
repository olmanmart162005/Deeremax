import { useMemo, useState } from 'react'
import { History, Search } from 'lucide-react'
import type { Productor, Reporte } from '../../types'
import { computeWeeklyTotals, rendimientoGlobal, weeklyRendimiento } from '../../utils/report'
import { fechaCorta, numero } from '../../lib/formato'
import { EstadoVacio, MiniStat, SkeletonFilas, TablaDatos } from '../ui/primitivos'

type Fila = {
  rep: Reporte
  productor: string
  cajas: number
  cestas: number
  rendimiento: number
  bueno: boolean
}

/** Historial consolidado de todas las semanas capturadas (datos reales de `reportes` + `detalle_reporte`). */
export function HistorialReportes({
  reportes,
  productores,
  cargando,
  onAbrirReporte,
}: {
  reportes: Reporte[]
  productores: Productor[]
  cargando: boolean
  onAbrirReporte: (r: Reporte) => void
}) {
  const [busqueda, setBusqueda] = useState('')
  const [productorId, setProductorId] = useState('todos')
  const [anio, setAnio] = useState('todos')
  const [estado, setEstado] = useState<'todos' | 'bueno' | 'bajo'>('todos')

  const nombre = useMemo(() => new Map(productores.map((p) => [p.id, p.nombre])), [productores])
  const filas: Fila[] = useMemo(
    () =>
      reportes.map((rep) => {
        const t = computeWeeklyTotals(rep)
        const r = weeklyRendimiento(rep)
        return {
          rep,
          productor: nombre.get(rep.productor_id) ?? 'Productor sin nombre',
          cajas: t.totalBoxes,
          cestas: t.cestasA + t.cestasH,
          rendimiento: rendimientoGlobal(t.totalBoxes, t.cestasA + t.cestasH),
          bueno: r.rendimientoA > 0.5 || r.rendimientoH > 0.5,
        }
      }),
    [reportes, nombre],
  )
  const anios = Array.from(new Set(reportes.map((r) => r.anio))).sort((a, b) => b - a)

  const q = busqueda.trim().toLowerCase()
  const filtradas = filas.filter(
    (f) =>
      (productorId === 'todos' || f.rep.productor_id === productorId) &&
      (anio === 'todos' || String(f.rep.anio) === anio) &&
      (estado === 'todos' || (estado === 'bueno' ? f.bueno : !f.bueno)) &&
      (!q || f.productor.toLowerCase().includes(q) || `semana ${f.rep.semana}`.includes(q)),
  )
  const totalCajas = filtradas.reduce((a, f) => a + f.cajas, 0)
  const totalCestas = filtradas.reduce((a, f) => a + f.cestas, 0)

  return (
    <section className="dm-vista" aria-labelledby="titulo-historial">
      <header className="dm-vista-cabecera">
        <div>
          <h1 id="titulo-historial"><History size={20} aria-hidden="true" /> Historial de capturas</h1>
          <p>Todas las semanas registradas por productor. Selecciona una fila para abrir su reporte.</p>
        </div>
      </header>

      <div className="dm-ministats">
        <MiniStat etiqueta="Semanas en la selección" valor={numero(filtradas.length)} />
        <MiniStat etiqueta="Cajas empacadas" valor={numero(totalCajas)} />
        <MiniStat etiqueta="Rendimiento" valor={rendimientoGlobal(totalCajas, totalCestas).toFixed(2)} unidad="cajas/cesta" />
      </div>

      <article className="dm-panel">
        <div className="dm-barra-filtros">
          <label className="dm-buscador">
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">Buscar</span>
            <input type="search" placeholder="Buscar productor o semana" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
          </label>
          <label className="dm-select-compacto">
            <span className="sr-only">Productor</span>
            <select value={productorId} onChange={(e) => setProductorId(e.target.value)}>
              <option value="todos">Todos los productores</option>
              {[...productores].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map((p) => (
                <option key={p.id} value={p.id}>{p.nombre}</option>
              ))}
            </select>
          </label>
          <label className="dm-select-compacto">
            <span className="sr-only">Año</span>
            <select value={anio} onChange={(e) => setAnio(e.target.value)}>
              <option value="todos">Todos los años</option>
              {anios.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </label>
          <label className="dm-select-compacto">
            <span className="sr-only">Estado</span>
            <select value={estado} onChange={(e) => setEstado(e.target.value as typeof estado)}>
              <option value="todos">Todos los estados</option>
              <option value="bueno">Bueno</option>
              <option value="bajo">Bajo rendimiento</option>
            </select>
          </label>
        </div>

        {cargando ? (
          <SkeletonFilas filas={6} />
        ) : (
          <TablaDatos<Fila>
            filas={filtradas}
            claveFila={(f) => f.rep.id}
            porPagina={15}
            onFila={(f) => onAbrirReporte(f.rep)}
            etiquetaFila={(f) => `Abrir reporte de ${f.productor}, semana ${f.rep.semana}`}
            ordenInicial={{ clave: 'semana', dir: 'desc' }}
            vacio={<EstadoVacio titulo="No hay semanas que coincidan" detalle="Ajusta los filtros para ver más resultados." />}
            columnas={[
              { clave: 'semana', titulo: 'Semana', valorOrden: (f) => f.rep.anio * 100 + f.rep.semana, render: (f) => (
                <div className="dm-celda-titulo"><strong>Semana {f.rep.semana} · {f.rep.anio}</strong><span>{fechaCorta(f.rep.fecha_inicio)} – {fechaCorta(f.rep.fecha_fin)}</span></div>
              ) },
              { clave: 'prod', titulo: 'Productor', valorOrden: (f) => f.productor, render: (f) => f.productor },
              { clave: 'dias', titulo: 'Días', alinear: 'der', valorOrden: (f) => f.rep.detalle_reporte.length, render: (f) => `${f.rep.detalle_reporte.length}/7` },
              { clave: 'cajas', titulo: 'Cajas', alinear: 'der', valorOrden: (f) => f.cajas, render: (f) => <strong>{numero(f.cajas)}</strong> },
              { clave: 'rend', titulo: 'Rendimiento', alinear: 'der', valorOrden: (f) => f.rendimiento, render: (f) => f.rendimiento.toFixed(2) },
              { clave: 'estado', titulo: 'Estado', valorOrden: (f) => (f.bueno ? 1 : 0), render: (f) => (
                <span className={`dm-chip ${f.bueno ? 'dm-chip-ok' : 'dm-chip-alerta'}`}>{f.bueno ? 'Bueno' : 'Bajo rendimiento'}</span>
              ) },
            ]}
          />
        )}
      </article>
    </section>
  )
}
