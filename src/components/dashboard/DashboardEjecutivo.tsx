import { useMemo, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  CalendarRange,
  ClipboardCheck,
  Eye,
  FileText,
  Gauge,
  History,
  Layers,
  Plus,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { normalizarEventoAuditoria, type EventoAuditoria } from '../../services/auditoria'
import type { Productor, Reporte, RolUsuario } from '../../types'
import { calcularMetricasDashboard, ETIQUETAS_PERIODO, type PeriodoDashboard } from '../../lib/metricas'
import { fechaCorta, fechaHora, fechaLarga, numero } from '../../lib/formato'
import { fechaEnHonduras, saludoSegunHora } from '../../lib/temporada'
import { Drawer } from '../ui/Drawer'
import { EstadoVacio, Segmentado, SkeletonFilas, Variacion } from '../ui/primitivos'
import { GraficoProduccionSemanal, GraficoProductores, GraficoRendimiento, GraficoVariedad, Sparkline } from './graficos'
import { DetalleActividad, DetalleCapturas, DetalleProduccion, DetalleProductores, DetalleRendimiento } from './DetallesDashboard'
import { BannerNavidad } from '../navidad/BannerNavidad'

type VistaDestino = 'productores' | 'captura' | 'reportes' | 'historial' | 'usuarios' | 'auditoria'
type DetalleAbierto = null | 'productores' | 'produccion' | 'capturas' | 'acumulado' | 'rendimiento' | 'actividad'

export type DashboardProps = {
  usuarioNombre: string
  usuarioId: string
  rol: RolUsuario
  navidad: boolean
  puedeEditar: boolean
  puedeVerAuditoriaCompleta: boolean
  esSuperAdmin: boolean
  productores: Productor[]
  reportes: Reporte[]
  cargando: boolean
  error: string | null
  onNavegar: (v: VistaDestino) => void
  onAbrirReporte: (r: Reporte) => void
  onAbrirProductor: (p: Productor) => void
  onNuevaCaptura: () => void
}

function TarjetaKpi({
  icono,
  titulo,
  valor,
  unidad,
  pie,
  extra,
  destacada,
  onClick,
}: {
  icono: ReactNode
  titulo: string
  valor: string
  unidad?: string
  pie?: ReactNode
  extra?: ReactNode
  destacada?: boolean
  onClick: () => void
}) {
  return (
    <button type="button" className={`dm-kpi ${destacada ? 'dm-kpi-destacada' : ''}`} onClick={onClick} aria-haspopup="dialog">
      <span className="dm-kpi-cabecera">
        <span className="dm-kpi-icono" aria-hidden="true">{icono}</span>
        <span className="dm-kpi-titulo">{titulo}</span>
        <ArrowUpRight size={15} className="dm-kpi-ir" aria-hidden="true" />
      </span>
      <span className="dm-kpi-valor">
        {valor}
        {unidad && <small>{unidad}</small>}
      </span>
      {extra}
      {pie && <span className="dm-kpi-pie">{pie}</span>}
    </button>
  )
}

export default function DashboardEjecutivo(props: DashboardProps) {
  const {
    usuarioNombre, usuarioId, rol, navidad, puedeEditar, puedeVerAuditoriaCompleta, esSuperAdmin,
    productores, reportes, cargando, error, onNavegar, onAbrirReporte, onAbrirProductor, onNuevaCaptura,
  } = props
  const hoy = fechaEnHonduras()
  const [periodo, setPeriodo] = useState<PeriodoDashboard>('semana')
  const [desde, setDesde] = useState(`${hoy.slice(0, 7)}-01`)
  const [hasta, setHasta] = useState(hoy)
  const [detalle, setDetalle] = useState<DetalleAbierto>(null)

  const m = useMemo(
    () => calcularMetricasDashboard(reportes, productores, periodo, hoy, desde, hasta),
    [reportes, productores, periodo, hoy, desde, hasta],
  )

  // Actividad real desde auditoria_eventos (RLS: Super Admin/Supervisor ven todo; el resto, su propia actividad).
  const qActividad = useQuery<EventoAuditoria[]>({
    queryKey: ['dashboard-actividad', usuarioId],
    queryFn: async () => {
      const { data, error: err } = await supabase
        .from('auditoria_eventos')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(150)
      if (err) throw new Error(err.message)
      return (data ?? []).map((r) => normalizarEventoAuditoria(r as Record<string, unknown>))
    },
  })
  const eventos = qActividad.data ?? []
  const eventos7 = useMemo(() => {
    const hace7 = new Date(new Date().getTime() - 7 * 86_400_000).toISOString()
    return eventos.filter((e) => e.createdAt >= hace7).length
  }, [eventos])
  const nombrePila = usuarioNombre.split(' ')[0]

  const cerrar = () => setDetalle(null)

  const configDetalle: Record<Exclude<DetalleAbierto, null>, { titulo: string; descripcion: string; icono: ReactNode }> = {
    productores: { titulo: 'Productores', descripcion: 'Directorio, estado y desempeño histórico de cada productor.', icono: <Users size={18} /> },
    produccion: { titulo: 'Producción registrada', descripcion: 'Cajas empacadas por semana, productor y variedad.', icono: <BarChart3 size={18} /> },
    acumulado: { titulo: 'Producción acumulada del año', descripcion: `Desde el 1 de enero de ${m.rango.hasta.slice(0, 4)} hasta hoy.`, icono: <Layers size={18} /> },
    capturas: { titulo: 'Capturas semanales', descripcion: 'Reportes y registros diarios capturados en el período.', icono: <ClipboardCheck size={18} /> },
    rendimiento: { titulo: 'Rendimiento', descripcion: 'Cajas empacadas por cesta recibida.', icono: <Gauge size={18} /> },
    actividad: { titulo: 'Actividad reciente', descripcion: 'Eventos registrados en la auditoría del sistema.', icono: <Activity size={18} /> },
  }

  return (
    <section className="dm-dashboard" aria-labelledby="dm-saludo">
      {/* Encabezado */}
      <header className="dm-dash-cabecera">
        <div>
          <p className="dm-fecha">{fechaLarga()}</p>
          <h1 id="dm-saludo" className="dm-saludo">
            {saludoSegunHora()}, {nombrePila}.
            {navidad && <span className="destello-titulo" aria-hidden="true"> ✦</span>}
          </h1>
          <p className="dm-subtitulo">Este es el resumen de actividad de DeereMax.</p>
        </div>
        <div className="dm-dash-controles">
          {rol === 'Supervisor' && (
            <span className="dm-chip dm-chip-neutro"><Eye size={13} aria-hidden="true" /> Modo supervisor · Solo lectura</span>
          )}
          <Segmentado
            etiqueta="Período del resumen"
            valor={periodo}
            onCambio={setPeriodo}
            opciones={(Object.keys(ETIQUETAS_PERIODO) as PeriodoDashboard[]).map((p) => ({ valor: p, texto: ETIQUETAS_PERIODO[p] }))}
          />
        </div>
      </header>

      {periodo === 'personalizado' && (
        <div className="dm-rango-personalizado">
          <label>Desde<input type="date" value={desde} max={hoy} onChange={(e) => setDesde(e.target.value)} /></label>
          <label>Hasta<input type="date" value={hasta} max={hoy} onChange={(e) => setHasta(e.target.value)} /></label>
        </div>
      )}

      {navidad && <BannerNavidad />}

      {error && (
        <div className="dm-alerta" role="alert">No se pudieron cargar los datos de producción: {error}</div>
      )}

      {/* Tarjetas */}
      {cargando ? (
        <div className="dm-kpis"><SkeletonFilas filas={3} /><SkeletonFilas filas={3} /></div>
      ) : (
        <div className="dm-kpis">
          <TarjetaKpi
            icono={<Users size={17} />}
            titulo="Productores registrados"
            valor={numero(m.productores.total)}
            pie={<span>{numero(m.productores.activos)} {m.productores.activos === 1 ? 'activo' : 'activos'} · {numero(m.productores.inactivos)} {m.productores.inactivos === 1 ? 'inactivo' : 'inactivos'}</span>}
            onClick={() => setDetalle('productores')}
          />
          <TarjetaKpi
            destacada
            icono={<BarChart3 size={17} />}
            titulo="Producción registrada"
            valor={numero(m.totales.cajas)}
            unidad="cajas"
            extra={<Sparkline datos={m.semanal} />}
            pie={<Variacion valor={m.deltas.cajas} />}
            onClick={() => setDetalle('produccion')}
          />
          <TarjetaKpi
            icono={<ClipboardCheck size={17} />}
            titulo="Capturas semanales"
            valor={numero(m.totales.reportes)}
            unidad="reportes"
            pie={<Variacion valor={m.deltas.reportes} />}
            onClick={() => setDetalle('capturas')}
          />
          <TarjetaKpi
            icono={<Gauge size={17} />}
            titulo="Rendimiento"
            valor={m.totales.cestas > 0 ? m.totales.rendimiento.toFixed(2) : '—'}
            unidad="cajas/cesta"
            pie={<Variacion valor={m.deltas.rendimiento} />}
            onClick={() => setDetalle('rendimiento')}
          />
          <TarjetaKpi
            icono={<Layers size={17} />}
            titulo="Producción acumulada"
            valor={numero(m.acumuladoAnio.cajas)}
            unidad="cajas"
            pie={<span>Año {m.rango.hasta.slice(0, 4)} · {numero(m.acumuladoAnio.reportes)} reportes</span>}
            onClick={() => setDetalle('acumulado')}
          />
          <TarjetaKpi
            icono={<Activity size={17} />}
            titulo="Actividad reciente"
            valor={qActividad.isPending ? '…' : qActividad.isError ? '—' : numero(eventos7)}
            unidad="eventos · 7 días"
            pie={<span className="dm-truncar">{eventos[0] ? `Último: ${eventos[0].descripcion}` : 'Sin eventos registrados'}</span>}
            onClick={() => setDetalle('actividad')}
          />
        </div>
      )}

      {/* Gráficos */}
      <div className="dm-rejilla-graficos">
        <article className="dm-panel dm-panel-ancho">
          <header className="dm-panel-cabecera">
            <div>
              <h2>Producción semanal</h2>
              <p>¿Cómo evoluciona el volumen empacado? Últimas 12 semanas.</p>
            </div>
            <ul className="dm-leyenda dm-leyenda-linea">
              <li><i className="dm-punto dm-punto-verde" />Americana</li>
              <li><i className="dm-punto dm-punto-amarillo" />Hindú</li>
            </ul>
          </header>
          {cargando ? <SkeletonFilas filas={4} /> : m.semanal.length === 0 ? <EstadoVacio titulo="Aún no hay capturas registradas" /> : <GraficoProduccionSemanal datos={m.semanal} />}
        </article>

        <article className="dm-panel">
          <header className="dm-panel-cabecera">
            <div>
              <h2>Distribución por variedad</h2>
              <p>{ETIQUETAS_PERIODO[periodo]} · {fechaCorta(m.rango.desde)} – {fechaCorta(m.rango.hasta)}</p>
            </div>
          </header>
          {m.totales.cajas === 0 ? (
            <EstadoVacio titulo="Sin producción en el período" />
          ) : (
            <div className="dm-variedad">
              <GraficoVariedad americana={m.totales.americana} hindu={m.totales.hindu} alto={180} />
              <ul className="dm-variedad-lista">
                <li><i className="dm-punto dm-punto-verde" /><span>Americana</span><strong>{numero(m.totales.americana)}</strong><em>{((m.totales.americana / m.totales.cajas) * 100).toFixed(0)}%</em></li>
                <li><i className="dm-punto dm-punto-amarillo" /><span>Hindú</span><strong>{numero(m.totales.hindu)}</strong><em>{((m.totales.hindu / m.totales.cajas) * 100).toFixed(0)}%</em></li>
              </ul>
            </div>
          )}
        </article>

        <article className="dm-panel">
          <header className="dm-panel-cabecera">
            <div>
              <h2>Productores con mayor producción</h2>
              <p>¿Quién aporta más volumen en el período?</p>
            </div>
            <button type="button" className="dm-enlace" onClick={() => setDetalle('produccion')}>Ver detalle</button>
          </header>
          {m.porProductor.length === 0 ? <EstadoVacio titulo="Sin producción en el período" /> : <GraficoProductores datos={m.porProductor} alto={260} />}
        </article>

        <article className="dm-panel">
          <header className="dm-panel-cabecera">
            <div>
              <h2>Rendimiento semanal</h2>
              <p>¿La eficiencia de empaque mejora o empeora?</p>
            </div>
            <button type="button" className="dm-enlace" onClick={() => setDetalle('rendimiento')}>Ver detalle</button>
          </header>
          {m.semanal.length === 0 ? <EstadoVacio titulo="Sin datos suficientes" /> : <GraficoRendimiento datos={m.semanal} alto={260} />}
        </article>
      </div>

      {/* Actividad y accesos */}
      <div className="dm-rejilla-inferior">
        <article className="dm-panel">
          <header className="dm-panel-cabecera">
            <div>
              <h2>Actividad reciente</h2>
              <p>{puedeVerAuditoriaCompleta ? 'Movimientos de todos los usuarios.' : 'Tus movimientos recientes.'}</p>
            </div>
            <button type="button" className="dm-enlace" onClick={() => setDetalle('actividad')}>Ver todo</button>
          </header>
          {qActividad.isPending ? (
            <SkeletonFilas filas={4} />
          ) : qActividad.isError ? (
            <EstadoVacio titulo="No se pudo cargar la actividad" />
          ) : eventos.length === 0 ? (
            <EstadoVacio titulo="Sin actividad registrada" />
          ) : (
            <ol className="dm-lista-tiempo">
              {eventos.slice(0, 6).map((e) => (
                <li key={e.id}>
                  <span className="dm-lista-fecha">{fechaHora(e.createdAt)}</span>
                  <span className="dm-lista-texto">
                    <strong>{e.usuarioNombre || e.usuarioEmail || 'Usuario'}</strong> · {e.descripcion}
                    <small>{e.modulo}</small>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </article>

        <article className="dm-panel">
          <header className="dm-panel-cabecera">
            <div>
              <h2>Accesos rápidos</h2>
              <p>{puedeEditar ? 'Operaciones frecuentes.' : 'Consultas disponibles para tu rol.'}</p>
            </div>
          </header>
          <div className="dm-accesos">
            {puedeEditar && (
              <button type="button" className="dm-acceso dm-acceso-primario" onClick={onNuevaCaptura}>
                <Plus size={18} aria-hidden="true" /><span><strong>Nueva captura</strong><small>Registrar producción diaria</small></span>
              </button>
            )}
            <button type="button" className="dm-acceso" onClick={() => onNavegar('productores')}>
              <Users size={18} aria-hidden="true" /><span><strong>Productores</strong><small>{numero(m.productores.activos)} activos</small></span>
            </button>
            <button type="button" className="dm-acceso" onClick={() => onNavegar('reportes')}>
              <FileText size={18} aria-hidden="true" /><span><strong>Reportes ejecutivos</strong><small>Individual y general semanal</small></span>
            </button>
            <button type="button" className="dm-acceso" onClick={() => onNavegar('historial')}>
              <History size={18} aria-hidden="true" /><span><strong>Historial</strong><small>Todas las semanas capturadas</small></span>
            </button>
            {puedeVerAuditoriaCompleta && (
              <button type="button" className="dm-acceso" onClick={() => onNavegar('auditoria')}>
                <CalendarRange size={18} aria-hidden="true" /><span><strong>Auditoría</strong><small>Trazabilidad completa</small></span>
              </button>
            )}
            {esSuperAdmin && (
              <button type="button" className="dm-acceso" onClick={() => onNavegar('usuarios')}>
                <ShieldCheck size={18} aria-hidden="true" /><span><strong>Usuarios</strong><small>Roles y accesos</small></span>
              </button>
            )}
          </div>
        </article>
      </div>

      {/* Detalles específicos por tarjeta */}
      {detalle && (
        <Drawer abierto titulo={configDetalle[detalle].titulo} descripcion={configDetalle[detalle].descripcion} icono={configDetalle[detalle].icono} onCerrar={cerrar}>
          {detalle === 'productores' && (
            <DetalleProductores
              productores={productores}
              reportes={reportes}
              onAbrirProductor={(p) => {
                cerrar()
                onAbrirProductor(p)
              }}
            />
          )}
          {detalle === 'produccion' && <DetalleProduccion reportes={reportes} productores={productores} periodoInicial={periodo} hoy={hoy} />}
          {detalle === 'acumulado' && <DetalleProduccion reportes={reportes} productores={productores} periodoInicial="anio" hoy={hoy} />}
          {detalle === 'capturas' && (
            <DetalleCapturas
              reportes={reportes}
              productores={productores}
              periodoInicial={periodo}
              hoy={hoy}
              onAbrirReporte={(r) => {
                cerrar()
                onAbrirReporte(r)
              }}
            />
          )}
          {detalle === 'rendimiento' && <DetalleRendimiento reportes={reportes} productores={productores} periodoInicial={periodo} hoy={hoy} />}
          {detalle === 'actividad' && (
            <DetalleActividad
              eventos={eventos}
              cargando={qActividad.isPending}
              error={qActividad.isError ? (qActividad.error as Error).message : null}
              soloPropia={!puedeVerAuditoriaCompleta}
            />
          )}
        </Drawer>
      )}
    </section>
  )
}
