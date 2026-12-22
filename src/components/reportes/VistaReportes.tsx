import { useEffect, useState, type ReactNode } from 'react'
import { addDays, format, getWeek, getWeekYear, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { ChevronLeft, ChevronRight, Download, FileSpreadsheet, FileText, FileType2, ImageDown, Loader2, Share2, Users, X } from 'lucide-react'
import type { Productor, Reporte } from '../../types'
import { computeDailyTotals, getWeekRange } from '../../utils/report'
import { ReporteEmpaque } from '../ReporteEmpaque'
import { Logo } from '../Logo'
import { EstadoVacio, Segmentado, SkeletonFilas } from '../ui/primitivos'

/**
 * Reportes ejecutivos.
 * La PANTALLA tiene el diseño nuevo (pestañas, semanas, barra de botones), pero el CUADRO
 * del reporte y los ARCHIVOS exportados son exactamente los originales de DeereMax:
 *  - Productor: hoja "Reporte de empaque" (PDF / imagen capturados de la hoja; Excel original).
 *  - General: cuadro "Reporte general semanal de productores".
 */
type Pestana = 'productor' | 'general'
export type FormatoExportacion = 'pdf' | 'xlsx' | 'png' | 'csv'

export type FilaGeneralSemanal = {
  productorId: string
  productor: string
  totalCestasAmericanasEnviadas: number
  totalCestasHinduEnviadas: number
  totalAmericanasEmpacadas: number
  totalHinduEmpacadas: number
  totalCestasEnviadas: number
  totalCajasEmpacadas: number
}

export type MetaGeneral = {
  semana: number
  anio: number
  periodoTexto: string
  fechaGeneracion: string
  totalCestasAmericanasEnviadas: number
  totalCestasHinduEnviadas: number
  totalAmericanasEmpacadas: number
  totalHinduEmpacadas: number
  totalCestasEnviadas: number
  totalCajasEmpacadas: number
}

export type VistaReportesProps = {
  productores: Productor[]
  productorId: string
  onProductorId: (id: string) => void
  fechaProductor: string
  onFechaProductor: (f: string) => void
  reporteProductor: Reporte | null
  productor: Productor | null
  cargandoProductor: boolean
  fechaGeneral: string
  onFechaGeneral: (f: string) => void
  filasGeneral: FilaGeneralSemanal[]
  metaGeneral: MetaGeneral
  cargandoGeneral: boolean
  generalDisponible: boolean
  onExportado: (formato: FormatoExportacion, tipo: 'productor' | 'general', archivo: string) => void
  onError: (mensaje: string) => void
  onExito: (mensaje: string) => void
}

const ETIQUETA: Record<FormatoExportacion, string> = { pdf: 'PDF', xlsx: 'Excel', png: 'PNG', csv: 'CSV' }
const llaveSemana = (semana: number, anio: number) => `${anio}-${String(semana).padStart(2, '0')}`
const n = (v: number) => v.toLocaleString('en-US')
const slug = (t: string) =>
  t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 50) || 'reporte'

/* -------- Vista previa cuando el navegador pide un toque extra para compartir -------- */
export function ImagenLista({ archivo, onCerrar, onResultado }: { archivo: File; onCerrar: () => void; onResultado: (m: string) => void }) {
  const [url] = useState(() => URL.createObjectURL(archivo))
  useEffect(() => () => URL.revokeObjectURL(url), [url])
  const compartir = async () => {
    const { compartirODescargar } = await import('../../services/exportPng')
    const r = await compartirODescargar(archivo, 'DeereMax · Reporte')
    if (r === 'compartido' || r === 'descargado') {
      onResultado(r === 'compartido' ? 'Imagen compartida.' : 'Imagen descargada.')
      onCerrar()
    }
  }
  const descargar = async () => {
    const { descargarArchivo } = await import('../../services/exportPng')
    descargarArchivo(archivo)
    onResultado('Imagen descargada.')
    onCerrar()
  }
  return (
    <div className="overlay-modal print-hidden" onClick={onCerrar}>
      <div className="modal dm-imagen-lista" role="dialog" aria-modal="true" aria-labelledby="titulo-imagen-lista" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h3 id="titulo-imagen-lista" className="font-bold text-base">Imagen lista</h3>
          <button className="ghost" onClick={onCerrar} aria-label="Cerrar"><X size={16} /></button>
        </div>
        <img src={url} alt="Vista previa del reporte" className="dm-imagen-lista-preview" />
        <div className="acciones-linea mt-3">
          <button type="button" onClick={() => void compartir()}><Share2 size={16} /> Compartir</button>
          <button type="button" className="ghost" onClick={() => void descargar()}><Download size={16} /> Descargar</button>
        </div>
      </div>
    </div>
  )
}

/* -------- Navegación de semanas (operativa jueves–miércoles) -------- */
function NavegadorSemana({ fecha, onFecha, id }: { fecha: string; onFecha: (f: string) => void; id: string }) {
  const d = parseISO(fecha)
  const semana = getWeek(d, { weekStartsOn: 4 })
  const anio = getWeekYear(d, { weekStartsOn: 4 })
  const r = getWeekRange(fecha)
  const corto = (iso: string) => format(parseISO(iso), 'd MMM', { locale: es })
  const mover = (dias: number) => onFecha(format(addDays(d, dias), 'yyyy-MM-dd'))
  return (
    <div className="dm-semana" role="group" aria-label="Semana del reporte">
      <button type="button" className="dm-icon-btn" onClick={() => mover(-7)} aria-label="Semana anterior">
        <ChevronLeft size={18} />
      </button>
      <label className="dm-semana-centro" htmlFor={id}>
        <strong>Semana {semana} · {anio}</strong>
        <span>{corto(r.weekStart)} – {corto(r.weekEnd)}</span>
        <input id={id} type="date" value={fecha} onChange={(e) => e.target.value && onFecha(e.target.value)} aria-label="Elegir una fecha de la semana" />
      </label>
      <button type="button" className="dm-icon-btn" onClick={() => mover(7)} aria-label="Semana siguiente">
        <ChevronRight size={18} />
      </button>
    </div>
  )
}

/* -------- Cuadro original del reporte general semanal -------- */
function CuadroGeneral({ filas, meta }: { filas: FilaGeneralSemanal[]; meta: MetaGeneral }) {
  return (
    <section id="zona-reporte-general" className="tarjeta-panel reporte-general-ejecutivo">
      <header className="reporte-general-head text-center mb-6">
        <Logo alt="DeereMax" className="mx-auto mb-2" />
        <h3 className="font-extrabold text-base tracking-wider text-slate-900 dark:text-white">DEEREMAX</h3>
        <h4 className="font-bold text-sm text-slate-700 dark:text-slate-200">REPORTE GENERAL SEMANAL DE PRODUCTORES</h4>
        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">SEMANA {meta.semana} DEL AÑO {meta.anio}</p>
        <p className="text-xs text-slate-600 dark:text-slate-300">{meta.periodoTexto}</p>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Fecha de generación: {meta.fechaGeneracion}</p>
      </header>
      <div className="tabla-wrap">
        <table className="responsive-table tabla-general-ejecutiva">
          <thead>
            <tr>
              <th>Productor</th>
              <th>Cestas Americanas</th>
              <th>Cestas Hindú</th>
              <th>Americanas Empacadas</th>
              <th>Hindú Empacadas</th>
              <th>Total Cestas</th>
              <th>Total Cajas</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.productorId}>
                <td data-label="Productor">{f.productor}</td>
                <td data-label="Cestas Americanas">{n(f.totalCestasAmericanasEnviadas)}</td>
                <td data-label="Cestas Hindú">{n(f.totalCestasHinduEnviadas)}</td>
                <td data-label="Americanas Empacadas">{n(f.totalAmericanasEmpacadas)}</td>
                <td data-label="Hindú Empacadas">{n(f.totalHinduEmpacadas)}</td>
                <td data-label="Total Cestas">{n(f.totalCestasEnviadas)}</td>
                <td data-label="Total Cajas">{n(f.totalCajasEmpacadas)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th>TOTAL</th>
              <th>{n(meta.totalCestasAmericanasEnviadas)}</th>
              <th>{n(meta.totalCestasHinduEnviadas)}</th>
              <th>{n(meta.totalAmericanasEmpacadas)}</th>
              <th>{n(meta.totalHinduEmpacadas)}</th>
              <th>{n(meta.totalCestasEnviadas)}</th>
              <th>{n(meta.totalCajasEmpacadas)}</th>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  )
}

/* -------- Exportaciones originales -------- */
const exportarProductor = async (formato: FormatoExportacion, reporte: Reporte, productor: Productor | null) => {
  const base = `reporte-productor-${llaveSemana(reporte.semana, reporte.anio)}`
  if (formato === 'csv') {
    const { exportRowsToCsv } = await import('../../services/exporters')
    const filas: Array<Array<string | number>> = [
      ['Productor', 'Semana inicio', 'Semana fin', 'Fecha', 'Cestas A', 'Cestas H', 'A 4kg', 'A 5kg', 'A 7kg', 'H 4kg', 'H 5kg', 'H 7kg', 'Total cajas', 'Rend A', 'Rend H', 'Estado'],
    ]
    reporte.detalle_reporte.forEach((d) => {
      const c = computeDailyTotals(d)
      filas.push([
        productor?.nombre ?? 'N/A', reporte.fecha_inicio, reporte.fecha_fin, d.fecha,
        String(d.cestas_a), String(d.cestas_h), String(d.americana_4), String(d.americana_5), String(d.americana_7),
        String(d.hindu_4), String(d.hindu_5), String(d.hindu_7), String(c.totalBoxes),
        c.rendimientoA.toFixed(2), c.rendimientoH.toFixed(2),
        c.rendimientoA > 0.5 || c.rendimientoH > 0.5 ? 'BUENO' : 'BAJO RENDIMIENTO',
      ])
    })
    exportRowsToCsv(filas, `${base}.csv`)
    return `${base}.csv`
  }
  const mod = await import('../../services/reporteEmpaque')
  if (formato === 'xlsx') {
    await mod.exportarReporteEmpaqueExcel(reporte, productor, `${base}.xlsx`)
    return `${base}.xlsx`
  }
  const el = document.getElementById('reporte-empaque-productor')
  if (!el) throw new Error('El reporte no está visible en pantalla.')
  if (formato === 'pdf') await mod.exportarReporteEmpaquePDF(el, `${base}.pdf`)
  else await mod.exportarReporteEmpaquePNG(el, `${base}.png`)
  return `${base}.${formato}`
}

const exportarGeneral = async (formato: FormatoExportacion, filas: FilaGeneralSemanal[], meta: MetaGeneral) => {
  const base = `reporte-general-${llaveSemana(meta.semana, meta.anio)}`
  const ex = await import('../../services/exporters')
  if (formato === 'csv') {
    ex.exportRowsToCsv(
      [
        ['Productor', 'Total de Cestas Americanas Enviadas', 'Total de Cestas Hindú Enviadas', 'Total de Americanas Empacadas', 'Total de Hindú Empacadas', 'Total de Cestas Enviadas', 'Total de Cajas Empacadas'],
        ...filas.map((f) => [f.productor, String(f.totalCestasAmericanasEnviadas), String(f.totalCestasHinduEnviadas), String(f.totalAmericanasEmpacadas), String(f.totalHinduEmpacadas), String(f.totalCestasEnviadas), String(f.totalCajasEmpacadas)]),
      ],
      `${base}.csv`,
    )
    return `${base}.csv`
  }
  if (formato === 'xlsx') {
    await ex.exportRowsToExcel(
      filas.map((f) => ({
        Productor: f.productor,
        TotalCestasAmericanasEnviadas: f.totalCestasAmericanasEnviadas,
        TotalCestasHinduEnviadas: f.totalCestasHinduEnviadas,
        TotalAmericanasEmpacadas: f.totalAmericanasEmpacadas,
        TotalHinduEmpacadas: f.totalHinduEmpacadas,
        TotalCestasEnviadas: f.totalCestasEnviadas,
        TotalCajasEmpacadas: f.totalCajasEmpacadas,
      })),
      `${base}.xlsx`,
      'Reporte General Semanal',
    )
    return `${base}.xlsx`
  }
  const el = document.getElementById('zona-reporte-general')
  if (!el) throw new Error('El reporte no está visible en pantalla.')
  if (formato === 'pdf') await ex.exportElementToPdf(el, `${base}.pdf`)
  else await ex.exportElementToImage(el, `${base}.png`)
  return `${base}.${formato}`
}

export function VistaReportes(p: VistaReportesProps) {
  const [pestana, setPestana] = useState<Pestana>('productor')
  const [ocupado, setOcupado] = useState<FormatoExportacion | null>(null)
  const [imagenPendiente, setImagenPendiente] = useState<File | null>(null)

  const hayDatos = pestana === 'productor' ? Boolean(p.reporteProductor) : p.filasGeneral.length > 0
  const cargando = pestana === 'productor' ? p.cargandoProductor : p.cargandoGeneral

  /** PNG estilo comprobante bancario: genera, comparte (o descarga en PC). */
  const exportarComprobante = async () => {
    const { generarArchivoPng, compartirODescargar } = await import('../../services/exportPng')
    const esProductor = pestana === 'productor'
    const el = document.getElementById(esProductor ? 'reporte-empaque-productor' : 'zona-reporte-general')
    if (!el) throw new Error('El reporte no está visible en pantalla.')
    const referencia = esProductor
      ? `${slug(p.productor?.nombre ?? 'productor')}-semana-${p.reporteProductor?.semana}-${p.reporteProductor?.anio}`
      : `reporte-general-semana-${p.metaGeneral.semana}-${p.metaGeneral.anio}`
    const archivo = await generarArchivoPng(el, `comprobante-${referencia}.png`, { format: esProductor ? 'a4-landscape' : 'natural' })
    const resultado = await compartirODescargar(archivo, esProductor ? `Reporte de empaque · ${p.productor?.nombre ?? ''}` : 'Reporte general semanal')
    if (resultado === 'requiere-toque') setImagenPendiente(archivo)
    else if (resultado === 'compartido') p.onExito('Imagen lista para compartir.')
    else if (resultado === 'descargado') p.onExito('Imagen descargada.')
    return archivo.name
  }

  const exportar = async (formato: FormatoExportacion) => {
    setOcupado(formato)
    try {
      if (formato === 'png') {
        const nombre = await exportarComprobante()
        p.onExportado('png', pestana, nombre)
        return
      }
      const archivo =
        pestana === 'productor'
          ? await exportarProductor(formato, p.reporteProductor as Reporte, p.productor)
          : await exportarGeneral(formato, p.filasGeneral, p.metaGeneral)
      p.onExito(`${ETIQUETA[formato]} exportado con éxito.`)
      p.onExportado(formato, pestana, archivo)
    } catch (err) {
      p.onError(`No se pudo exportar: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setOcupado(null)
    }
  }

  const boton = (formato: FormatoExportacion, icono: ReactNode, texto: string, primario = false) => (
    <button
      key={formato}
      type="button"
      className={`dm-exportar-btn ${primario ? 'primario' : ''}`}
      onClick={() => void exportar(formato)}
      disabled={!hayDatos || cargando || ocupado !== null}
      aria-busy={ocupado === formato}
    >
      {ocupado === formato ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : icono}
      <span>{ocupado === formato ? 'Generando...' : texto}</span>
    </button>
  )

  return (
    <section className="dm-vista dm-reportes" aria-labelledby="titulo-reportes">
      <header className="dm-vista-cabecera dm-reportes-cabecera">
        <div>
          <h1 id="titulo-reportes"><FileText size={20} aria-hidden="true" /> Reportes ejecutivos</h1>
          <p>Elige el reporte y la semana; luego descárgalo en el formato que necesites.</p>
        </div>
        <Segmentado
          etiqueta="Tipo de reporte"
          valor={pestana}
          onCambio={setPestana}
          opciones={[
            { valor: 'productor', texto: 'Por productor' },
            { valor: 'general', texto: 'General semanal' },
          ]}
        />
      </header>

      <article className="dm-panel dm-reporte-panel">
        <div className="dm-reporte-filtros">
          {pestana === 'productor' ? (
            <>
              <label className="dm-reporte-productor">
                <span><Users size={14} aria-hidden="true" /> Productor</span>
                <select value={p.productorId} onChange={(e) => p.onProductorId(e.target.value)}>
                  {p.productores.map((pr) => <option key={pr.id} value={pr.id}>{pr.nombre}</option>)}
                </select>
              </label>
              <NavegadorSemana id="semana-productor" fecha={p.fechaProductor} onFecha={p.onFechaProductor} />
            </>
          ) : (
            <NavegadorSemana id="semana-general" fecha={p.fechaGeneral} onFecha={p.onFechaGeneral} />
          )}
        </div>

        {cargando ? (
          <SkeletonFilas filas={5} />
        ) : pestana === 'general' && !p.generalDisponible ? (
          <EstadoVacio titulo="El reporte general no está disponible" detalle="Falta la función reporte_general_semanal_productores en la base de datos." />
        ) : !hayDatos ? (
          <EstadoVacio
            titulo="No hay datos registrados para esta semana"
            detalle={pestana === 'productor' ? `${p.productor?.nombre ?? 'El productor'} no tiene capturas en la semana seleccionada. Usa las flechas para cambiar de semana.` : 'Ningún productor tiene capturas en la semana seleccionada.'}
          />
        ) : pestana === 'productor' ? (
          <div className="dm-cuadro-original">
            <ReporteEmpaque id="reporte-empaque-productor" reporte={p.reporteProductor as Reporte} productor={p.productor} />
          </div>
        ) : (
          <div className="dm-cuadro-original">
            <CuadroGeneral filas={p.filasGeneral} meta={p.metaGeneral} />
          </div>
        )}
      </article>

      <div className="dm-exportar" role="toolbar" aria-label="Exportar reporte">
        {boton('pdf', <FileText size={17} aria-hidden="true" />, 'PDF', true)}
        {boton('xlsx', <FileSpreadsheet size={17} aria-hidden="true" />, 'Excel')}
        {boton('png', <ImageDown size={17} aria-hidden="true" />, 'PNG')}
        {boton('csv', <FileType2 size={17} aria-hidden="true" />, 'CSV')}
      </div>

      {imagenPendiente && <ImagenLista archivo={imagenPendiente} onCerrar={() => setImagenPendiente(null)} onResultado={p.onExito} />}
    </section>
  )
}
