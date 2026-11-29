import { useMemo, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Inbox, Minus } from 'lucide-react'

/* ---------- Variación vs. período anterior ---------- */
export function Variacion({ valor, sufijo = 'vs. mismo tramo anterior' }: { valor: number | null; sufijo?: string }) {
  if (valor === null || !Number.isFinite(valor)) {
    return <span className="dm-delta dm-delta-neutro" title="Sin datos del período anterior para comparar">Sin comparación</span>
  }
  const plano = Math.abs(valor) < 0.05
  const sube = valor > 0
  const Icono = plano ? Minus : sube ? ArrowUp : ArrowDown
  return (
    <span className={`dm-delta ${plano ? 'dm-delta-neutro' : sube ? 'dm-delta-sube' : 'dm-delta-baja'}`}>
      <Icono size={12} aria-hidden="true" />
      {Math.abs(valor).toFixed(1)}%<span className="dm-delta-sufijo"> {sufijo}</span>
    </span>
  )
}

/* ---------- Mini indicador dentro de drawers ---------- */
export function MiniStat({ etiqueta, valor, unidad, nota }: { etiqueta: string; valor: string; unidad?: string; nota?: ReactNode }) {
  return (
    <div className="dm-ministat">
      <span className="dm-ministat-etiqueta">{etiqueta}</span>
      <span className="dm-ministat-valor">
        {valor}
        {unidad && <small> {unidad}</small>}
      </span>
      {nota && <span className="dm-ministat-nota">{nota}</span>}
    </div>
  )
}

/* ---------- Estado vacío ---------- */
export function EstadoVacio({ titulo, detalle, icono }: { titulo: string; detalle?: string; icono?: ReactNode }) {
  return (
    <div className="dm-vacio" role="status">
      <span className="dm-vacio-icono" aria-hidden="true">{icono ?? <Inbox size={22} />}</span>
      <strong>{titulo}</strong>
      {detalle && <p>{detalle}</p>}
    </div>
  )
}

export function SkeletonFilas({ filas = 4 }: { filas?: number }) {
  return (
    <div className="skeleton-lista" aria-busy="true" aria-label="Cargando">
      {Array.from({ length: filas }).map((_, i) => (
        <div key={i} className="skeleton-fila" />
      ))}
    </div>
  )
}

/* ---------- Tabla con orden, paginación y vista de tarjetas en móvil ---------- */
export type Columna<T> = {
  clave: string
  titulo: string
  render: (fila: T) => ReactNode
  valorOrden?: (fila: T) => string | number
  alinear?: 'izq' | 'der'
  ocultarMovil?: boolean
}

export function TablaDatos<T>({
  filas,
  columnas,
  claveFila,
  porPagina = 10,
  ordenInicial,
  onFila,
  vacio,
  etiquetaFila,
}: {
  filas: T[]
  columnas: Columna<T>[]
  claveFila: (f: T) => string
  porPagina?: number
  ordenInicial?: { clave: string; dir: 'asc' | 'desc' }
  onFila?: (f: T) => void
  vacio?: ReactNode
  etiquetaFila?: (f: T) => string
}) {
  const [orden, setOrden] = useState(ordenInicial ?? null)
  const [pagina, setPagina] = useState(1)

  const ordenadas = useMemo(() => {
    if (!orden) return filas
    const col = columnas.find((c) => c.clave === orden.clave)
    if (!col?.valorOrden) return filas
    const f = col.valorOrden
    return [...filas].sort((a, b) => {
      const va = f(a)
      const vb = f(b)
      const r = typeof va === 'number' && typeof vb === 'number' ? va - vb : String(va).localeCompare(String(vb), 'es')
      return orden.dir === 'asc' ? r : -r
    })
  }, [filas, columnas, orden])

  const totalPaginas = Math.max(1, Math.ceil(ordenadas.length / porPagina))
  const paginaSegura = Math.min(pagina, totalPaginas)
  const visibles = ordenadas.slice((paginaSegura - 1) * porPagina, paginaSegura * porPagina)

  if (filas.length === 0) return <>{vacio ?? <EstadoVacio titulo="Sin registros" />}</>

  return (
    <div className="dm-tabla-contenedor">
      <div className="dm-tabla-scroll">
        <table className="dm-tabla">
          <thead>
            <tr>
              {columnas.map((c) => {
                const activa = orden?.clave === c.clave
                return (
                  <th
                    key={c.clave}
                    className={c.alinear === 'der' ? 'der' : undefined}
                    aria-sort={activa ? (orden?.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                  >
                    {c.valorOrden ? (
                      <button
                        type="button"
                        className="dm-th-orden"
                        onClick={() => {
                          setPagina(1)
                          setOrden((o) => (o?.clave === c.clave ? { clave: c.clave, dir: o.dir === 'asc' ? 'desc' : 'asc' } : { clave: c.clave, dir: 'desc' }))
                        }}
                      >
                        {c.titulo}
                        {activa && (orden?.dir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
                      </button>
                    ) : (
                      c.titulo
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {visibles.map((f) => (
              <tr
                key={claveFila(f)}
                className={onFila ? 'dm-fila-clic' : undefined}
                onClick={onFila ? () => onFila(f) : undefined}
                onKeyDown={
                  onFila
                    ? (e) => {
                        if (e.key === 'Enter') onFila(f)
                      }
                    : undefined
                }
                tabIndex={onFila ? 0 : undefined}
                aria-label={onFila && etiquetaFila ? etiquetaFila(f) : undefined}
              >
                {columnas.map((c) => (
                  <td key={c.clave} data-label={c.titulo} className={[c.alinear === 'der' ? 'der' : '', c.ocultarMovil ? 'ocultar-movil' : ''].join(' ').trim() || undefined}>
                    {c.render(f)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {totalPaginas > 1 && (
        <nav className="dm-paginacion" aria-label="Paginación">
          <span>
            {(paginaSegura - 1) * porPagina + 1}–{Math.min(paginaSegura * porPagina, ordenadas.length)} de {ordenadas.length}
          </span>
          <div>
            <button type="button" className="dm-icon-btn" disabled={paginaSegura <= 1} onClick={() => setPagina(paginaSegura - 1)} aria-label="Página anterior">
              <ChevronLeft size={16} />
            </button>
            <button type="button" className="dm-icon-btn" disabled={paginaSegura >= totalPaginas} onClick={() => setPagina(paginaSegura + 1)} aria-label="Página siguiente">
              <ChevronRight size={16} />
            </button>
          </div>
        </nav>
      )}
    </div>
  )
}

/* ---------- Selector segmentado ---------- */
export function Segmentado<V extends string>({
  opciones,
  valor,
  onCambio,
  etiqueta,
}: {
  opciones: Array<{ valor: V; texto: string }>
  valor: V
  onCambio: (v: V) => void
  etiqueta: string
}) {
  return (
    <div className="dm-segmentado" role="radiogroup" aria-label={etiqueta}>
      {opciones.map((o) => (
        <button
          key={o.valor}
          type="button"
          role="radio"
          aria-checked={o.valor === valor}
          className={o.valor === valor ? 'activo' : ''}
          onClick={() => onCambio(o.valor)}
        >
          {o.texto}
        </button>
      ))}
    </div>
  )
}
