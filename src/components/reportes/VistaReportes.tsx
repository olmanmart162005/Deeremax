import { useMemo, useState, type ReactNode } from 'react'
import { addDays, format, getWeek, getWeekYear, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { ChevronLeft, ChevronRight, FileSpreadsheet, FileText, FileType2, ImageDown, Loader2, Share2, Users } from 'lucide-react'
import type { Productor, Reporte } from '../../types'
import { getWeekRange } from '../../utils/report'
import { armarReporteGeneral, armarReporteProductor, formatearCelda, type FilaGeneral, type ReporteDocumento } from '../../lib/reportes/modelo'
import type { FormatoReporte } from '../../lib/reportes/exportar'
import { EstadoVacio, MiniStat, Segmentado, SkeletonFilas } from '../ui/primitivos'

type Pestana = 'productor' | 'general'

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
  filasGeneral: FilaGeneral[]
  metaGeneral: { semana: number; anio: number; fechaInicio: string; fechaFin: string }
  cargandoGeneral: boolean
  generalDisponible: boolean
  onExportado: (formato: FormatoReporte | 'compartir', doc: ReporteDocumento) => void
  onError: (mensaje: string) => void
  onExito: (mensaje: string) => void
}

const ETIQUETA: Record<FormatoReporte, string> = { pdf: 'PDF', xlsx: 'Excel', png: 'Imagen', csv: 'CSV' }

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

/* -------- Ficha móvil: columnas agrupadas en una línea por categoría -------- */
function Ficha({ doc, valores, total = false }: { doc: ReporteDocumento; valores: Array<string | number>; total?: boolean }) {
  const idxDestacada = doc.columnas.findIndex((c) => c.destacar)
  const filas: Array<{ titulo: string; partes: Array<{ sub?: string; valor: string }> }> = []
  doc.columnas.forEach((c, i) => {
    if (i === 0 || i === idxDestacada) return
    const valor = formatearCelda(valores[i], c.tipo)
    const ultima = filas[filas.length - 1]
    if (c.grupo && ultima && ultima.titulo === c.grupo) ultima.partes.push({ sub: c.titulo, valor })
    else filas.push({ titulo: c.grupo ?? c.titulo, partes: [{ sub: c.grupo ? c.titulo : undefined, valor }] })
  })
  return (
    <article className={`dm-ficha ${total ? 'dm-ficha-total' : ''}`}>
      <header>
        <h3>{total ? 'Total de la semana' : formatearCelda(valores[0], doc.columnas[0].tipo)}</h3>
        {idxDestacada > 0 && (
          <span className="dm-ficha-destacado">
            <strong>{formatearCelda(valores[idxDestacada], doc.columnas[idxDestacada].tipo)}</strong>
            <small>{doc.columnas[idxDestacada].titulo.toLowerCase()}</small>
          </span>
        )}
      </header>
      <dl>
        {filas.map((fila) => (
          <div key={fila.titulo}>
            <dt>{fila.titulo}</dt>
            <dd>
              {fila.partes.map((p, k) => (
                <span key={k} className="dm-ficha-parte">
                  {p.sub && <small>{p.sub}</small>}
                  <b>{p.valor}</b>
                </span>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </article>
  )
}

/* -------- Vista previa desde el modelo (idéntica a lo exportado) -------- */
function VistaPrevia({ doc }: { doc: ReporteDocumento }) {
  const grupos = useMemo(() => {
    const out: Array<{ titulo: string; span: number }> = []
    doc.columnas.forEach((c) => {
      const ult = out[out.length - 1]
      if (ult && c.grupo && ult.titulo === c.grupo) ult.span++
      else out.push({ titulo: c.grupo ?? '', span: 1 })
    })
    return out
  }, [doc.columnas])
  const hayGrupos = doc.columnas.some((c) => c.grupo)

  return (
    <div className="dm-hoja">
      <div className="dm-hoja-franja" aria-hidden="true" />
      <div className="dm-hoja-cuerpo">
        <header className="dm-hoja-cabecera">
          <img src="/logoDeereMax.jpeg" alt="DeereMax" className="dm-hoja-logo" />
          <div className="dm-hoja-titulos">
            <span>DEEREMAX</span>
            <h2>{doc.titulo}</h2>
          </div>
          <p className="dm-hoja-emitido">Emitido el <br /><strong>{doc.emitido}</strong></p>
        </header>
        <dl className="dm-hoja-datos">
          {doc.encabezado.map((e) => (
            <div key={e.etiqueta}><dt>{e.etiqueta}</dt><dd>{e.valor}</dd></div>
          ))}
        </dl>

        {/* Escritorio / tablet: tabla formal */}
        <div className="dm-hoja-tabla-wrap">
          <table className="dm-hoja-tabla">
            <thead>
              {hayGrupos && (
                <tr className="dm-hoja-grupos">
                  {grupos.map((g, i) => <th key={i} colSpan={g.span}>{g.titulo}</th>)}
                </tr>
              )}
              <tr>
                {doc.columnas.map((c) => <th key={c.clave} className={c.tipo !== 'texto' ? 'der' : undefined}>{c.titulo}</th>)}
              </tr>
            </thead>
            <tbody>
              {doc.filas.map((f, r) => (
                <tr key={r}>
                  {f.map((v, i) => <td key={i} className={doc.columnas[i].tipo !== 'texto' ? 'der' : undefined}>{formatearCelda(v, doc.columnas[i].tipo)}</td>)}
                </tr>
              ))}
            </tbody>
            {doc.totales && (
              <tfoot>
                <tr>
                  {doc.totales.map((v, i) => <td key={i} className={doc.columnas[i].tipo !== 'texto' ? 'der' : undefined}>{formatearCelda(v, doc.columnas[i].tipo)}</td>)}
                </tr>
              </tfoot>
            )}
          </table>
        </div>

        {/* Celular: cada fila como ficha compacta, agrupada por categoría */}
        <div className="dm-hoja-fichas">
          {doc.filas.map((f, r) => <Ficha key={r} doc={doc} valores={f} />)}
          {doc.totales && <Ficha doc={doc} valores={doc.totales} total />}
        </div>

        {doc.notas.length > 0 && (
          <section className="dm-hoja-notas">
            <h3>Observaciones</h3>
            <ul>{doc.notas.map((n) => <li key={n}>{n}</li>)}</ul>
          </section>
        )}
      </div>
    </div>
  )
}

/* -------- Barra de exportación (fija abajo en el celular) -------- */
function BarraExportar({
  doc,
  onExportado,
  onError,
  onExito,
}: {
  doc: ReporteDocumento | null
  onExportado: VistaReportesProps['onExportado']
  onError: (m: string) => void
  onExito: (m: string) => void
}) {
  const [ocupado, setOcupado] = useState<FormatoReporte | 'compartir' | null>(null)
  const [compartible] = useState(() => {
    if (typeof navigator === 'undefined' || !navigator.canShare) return false
    try {
      return navigator.canShare({ files: [new File([new Blob(['x'])], 'x.pdf', { type: 'application/pdf' })] })
    } catch {
      return false
    }
  })
  const deshabilitado = !doc || doc.filas.length === 0 || ocupado !== null

  const ejecutar = async (formato: FormatoReporte | 'compartir') => {
    if (!doc) return
    setOcupado(formato)
    try {
      const mod = await import('../../lib/reportes/exportar')
      if (formato === 'compartir') {
        await mod.compartirReporte(doc, 'pdf')
      } else {
        await mod.exportarReporte(doc, formato)
        onExito(`${ETIQUETA[formato]} descargado.`)
      }
      onExportado(formato, doc)
    } catch (err) {
      const e = err as Error
      if (e?.name !== 'AbortError') onError(`No se pudo ${formato === 'compartir' ? 'compartir' : 'exportar'}: ${e?.message ?? String(err)}`)
    } finally {
      setOcupado(null)
    }
  }

  const boton = (formato: FormatoReporte | 'compartir', icono: ReactNode, texto: string, primario = false) => (
    <button key={formato} type="button" className={`dm-exportar-btn ${primario ? 'primario' : ''}`} onClick={() => void ejecutar(formato)} disabled={deshabilitado} aria-busy={ocupado === formato}>
      {ocupado === formato ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : icono}
      <span>{texto}</span>
    </button>
  )

  return (
    <div className="dm-exportar" role="toolbar" aria-label="Exportar reporte">
      {boton('pdf', <FileText size={17} aria-hidden="true" />, 'PDF', true)}
      {boton('xlsx', <FileSpreadsheet size={17} aria-hidden="true" />, 'Excel')}
      {boton('png', <ImageDown size={17} aria-hidden="true" />, 'Imagen')}
      {boton('csv', <FileType2 size={17} aria-hidden="true" />, 'CSV')}
      {compartible && boton('compartir', <Share2 size={17} aria-hidden="true" />, 'Compartir')}
    </div>
  )
}

export function VistaReportes(p: VistaReportesProps) {
  const [pestana, setPestana] = useState<Pestana>('productor')

  const docProductor = useMemo(
    () => (p.reporteProductor ? armarReporteProductor(p.reporteProductor, p.productor) : null),
    [p.reporteProductor, p.productor],
  )
  const docGeneral = useMemo(() => armarReporteGeneral(p.filasGeneral, p.metaGeneral), [p.filasGeneral, p.metaGeneral])
  const doc = pestana === 'productor' ? docProductor : docGeneral
  const cargando = pestana === 'productor' ? p.cargandoProductor : p.cargandoGeneral

  return (
    <section className="dm-vista dm-reportes" aria-labelledby="titulo-reportes">
      <header className="dm-vista-cabecera dm-reportes-cabecera">
        <div>
          <h1 id="titulo-reportes"><FileText size={20} aria-hidden="true" /> Reportes ejecutivos</h1>
          <p>Consulta la semana y descárgala en PDF, Excel, imagen o CSV. Todos los formatos muestran exactamente lo mismo.</p>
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
        ) : !doc || doc.filas.length === 0 ? (
          <EstadoVacio
            titulo="No hay capturas en esta semana"
            detalle={pestana === 'productor' ? `${p.productor?.nombre ?? 'El productor'} no tiene registros en la semana seleccionada. Usa las flechas para cambiar de semana.` : 'Ningún productor tiene capturas en la semana seleccionada.'}
          />
        ) : (
          <>
            <div className="dm-ministats">
              {doc.cifras.map((c) => <MiniStat key={c.titulo} etiqueta={c.titulo} valor={c.valor} />)}
            </div>
            <VistaPrevia doc={doc} />
          </>
        )}
      </article>

      <BarraExportar doc={doc} onExportado={p.onExportado} onError={p.onError} onExito={p.onExito} />
    </section>
  )
}
