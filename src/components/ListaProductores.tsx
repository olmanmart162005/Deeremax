import { useEffect, useMemo, useRef, useState } from 'react'
import { FileText, ImageDown, Loader2, X } from 'lucide-react'
import type { Productor } from '../types'
import { fechaCorta } from '../lib/formato'
import { estaActivo } from '../services/productores'
import { construirLista } from '../services/listaProductores'
import { Logo } from './Logo'
import { ImagenLista } from './reportes/VistaReportes'
import { Segmentado } from './ui/primitivos'

type Alcance = 'todos' | 'activos' | 'inactivos'
type Formato = 'pdf' | 'png'

const TITULO: Record<Alcance, string> = {
  todos: 'Lista de productores',
  activos: 'Lista de productores activos',
  inactivos: 'Lista de productores inactivos',
}

/** Vista previa de la lista de productores, con descarga en PDF o imagen. */
export function ListaProductores({
  productores,
  onCerrar,
  onExito,
  onError,
  onExportado,
}: {
  productores: Productor[]
  onCerrar: () => void
  onExito: (m: string) => void
  onError: (m: string) => void
  onExportado: (formato: Formato, archivo: string, total: number) => void
}) {
  const [alcance, setAlcance] = useState<Alcance>('todos')
  const [ocupado, setOcupado] = useState<Formato | null>(null)
  const [imagenPendiente, setImagenPendiente] = useState<File | null>(null)
  const hoja = useRef<HTMLElement>(null)

  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar()
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [onCerrar])

  const elegidos = useMemo(
    () => productores.filter((p) => alcance === 'todos' || estaActivo(p) === (alcance === 'activos')),
    [productores, alcance],
  )
  const { columnas, filas } = useMemo(() => construirLista(elegidos), [elegidos])
  const ahora = new Date()
  const fecha = fechaCorta(ahora.toISOString())
  const dia = ahora.toLocaleDateString('en-CA', { timeZone: 'America/Tegucigalpa' })
  const base = `lista-productores${alcance === 'todos' ? '' : `-${alcance}`}-${dia}`

  const exportar = async (formato: Formato) => {
    setOcupado(formato)
    const archivo = `${base}.${formato}`
    try {
      if (formato === 'pdf') {
        const { exportarListaProductoresPdf } = await import('../services/listaProductores')
        await exportarListaProductoresPdf(elegidos, { titulo: TITULO[alcance], fecha }, archivo)
        onExito('PDF exportado con éxito.')
      } else {
        if (!hoja.current) throw new Error('La lista no está visible en pantalla.')
        const { generarArchivoPng, compartirODescargar } = await import('../services/exportPng')
        const imagen = await generarArchivoPng(hoja.current, archivo, { format: 'a4-landscape', maxPixeles: 16_000_000 })
        const resultado = await compartirODescargar(imagen, TITULO[alcance])
        if (resultado === 'cancelado') return
        if (resultado === 'requiere-toque') setImagenPendiente(imagen)
        else onExito(resultado === 'compartido' ? 'Imagen compartida.' : 'Imagen descargada.')
      }
      onExportado(formato, archivo, elegidos.length)
    } catch (err) {
      onError(`No se pudo exportar: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setOcupado(null)
    }
  }

  if (imagenPendiente) {
    return <ImagenLista archivo={imagenPendiente} onCerrar={() => setImagenPendiente(null)} onResultado={onExito} />
  }

  const bloqueado = ocupado !== null || filas.length === 0

  return (
    <div className="overlay-modal print-hidden" onClick={onCerrar}>
      <div
        className="modal dm-lista-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-lista-productores"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h3 id="titulo-lista-productores" className="font-bold text-base">Imprimir lista de productores</h3>
          <button type="button" className="ghost" onClick={onCerrar} aria-label="Cerrar"><X size={16} /></button>
        </div>

        <Segmentado
          etiqueta="Productores a incluir"
          valor={alcance}
          onCambio={setAlcance}
          opciones={[
            { valor: 'todos', texto: 'Todos' },
            { valor: 'activos', texto: 'Activos' },
            { valor: 'inactivos', texto: 'Inactivos' },
          ]}
        />

        <div className="dm-lista-previa" tabIndex={0} role="region" aria-label="Vista previa de la lista">
          <article ref={hoja} className="dm-lista-hoja">
            <header>
              <Logo />
              <h4>{TITULO[alcance]}</h4>
              <p>Total: {filas.length} · Fecha de generación: {fecha}</p>
            </header>
            <table>
              <thead>
                <tr>{columnas.map((c) => <th key={c.clave} className={c.centrada ? 'centro' : undefined}>{c.titulo}</th>)}</tr>
              </thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={f.id}>
                    {columnas.map((c) => (
                      <td
                        key={c.clave}
                        className={[c.centrada && 'centro', c.clave === 'nombre' && 'nombre', f[c.clave] === 'Sin registrar' && 'falta'].filter(Boolean).join(' ') || undefined}
                      >
                        {f[c.clave]}
                      </td>
                    ))}
                  </tr>
                ))}
                {filas.length === 0 && <tr><td colSpan={columnas.length} className="centro">No hay productores en esta selección.</td></tr>}
              </tbody>
            </table>
          </article>
        </div>

        <div className="dm-lista-acciones">
          <button type="button" className="dm-exportar-btn primario" onClick={() => void exportar('pdf')} disabled={bloqueado} aria-busy={ocupado === 'pdf'}>
            {ocupado === 'pdf' ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : <FileText size={17} aria-hidden="true" />}
            <span>{ocupado === 'pdf' ? 'Generando...' : 'PDF'}</span>
          </button>
          <button type="button" className="dm-exportar-btn" onClick={() => void exportar('png')} disabled={bloqueado} aria-busy={ocupado === 'png'}>
            {ocupado === 'png' ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : <ImageDown size={17} aria-hidden="true" />}
            <span>{ocupado === 'png' ? 'Generando...' : 'Imagen'}</span>
          </button>
        </div>
      </div>
    </div>
  )
}
