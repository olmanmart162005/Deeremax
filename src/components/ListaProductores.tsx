import { useEffect, useMemo, useState } from 'react'
import { Loader2, Share, X } from 'lucide-react'
import type { Productor } from '../types'
import { fechaCorta } from '../lib/formato'
import { estaActivo } from '../services/productores'
import { entregarArchivo } from '../services/entregarArchivo'
import { generarListaPdf, type ListaPdf, type Trazo } from '../services/listaProductores'
import { LOGO_SRC } from './Logo'
import { EstadoVacio, Segmentado } from './ui/primitivos'

type Alcance = 'todos' | 'activos' | 'inactivos'

const TITULO: Record<Alcance, string> = {
  todos: 'Lista de productores',
  activos: 'Lista de productores activos',
  inactivos: 'Lista de productores inactivos',
}

/** Una hoja del PDF, pintada con los mismos trazos que lleva el archivo. */
function HojaPdf({ trazos, ancho, alto, etiqueta }: { trazos: Trazo[]; ancho: number; alto: number; etiqueta: string }) {
  return (
    <svg className="dm-lista-hoja" viewBox={`0 0 ${ancho} ${alto}`} role="img" aria-label={etiqueta}>
      <rect width={ancho} height={alto} fill="#fff" />
      {trazos.map((t, i) => {
        if (t.tipo === 'caja') return <rect key={i} x={t.x} y={t.y} width={t.ancho} height={t.alto} fill={t.relleno ?? 'none'} stroke={t.borde} strokeWidth={0.2} />
        if (t.tipo === 'logo') return <image key={i} href={LOGO_SRC} x={t.x} y={t.y} width={t.ancho} height={t.alto} />
        return (
          <text key={i} y={t.y} fontSize={t.cuerpo} fontWeight={t.negrita ? 700 : 400} fill={t.color} textAnchor={t.ancla}>
            {t.lineas.map((l, j) => <tspan key={j} x={t.x} dy={j ? t.interlineado : 0}>{l}</tspan>)}
          </text>
        )
      })}
    </svg>
  )
}

/** Vista previa del PDF de productores. Al tocar el botón se descarga y se abre el menú de compartir. */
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
  onExportado: (archivo: string, total: number) => void
}) {
  const [alcance, setAlcance] = useState<Alcance>('todos')
  const [pdf, setPdf] = useState<{ alcance: Alcance; lista: ListaPdf } | null>(null)
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar()
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [onCerrar])

  // La lista se fija al abrir: la vista previa no cambia mientras se está viendo.
  const [base] = useState(productores)
  const elegidos = useMemo(() => base.filter((p) => alcance === 'todos' || estaActivo(p) === (alcance === 'activos')), [base, alcance])

  // El PDF queda listo antes de tocar el botón: el menú de compartir solo se abre como respuesta directa al toque.
  useEffect(() => {
    let vivo = true
    const ahora = new Date()
    const dia = ahora.toLocaleDateString('en-CA', { timeZone: 'America/Tegucigalpa' })
    generarListaPdf(elegidos, {
      titulo: TITULO[alcance],
      fecha: fechaCorta(ahora.toISOString()),
      archivo: `lista-productores${alcance === 'todos' ? '' : `-${alcance}`}-${dia}.pdf`,
    }).then(
      (lista) => vivo && setPdf({ alcance, lista }),
      (err) => vivo && onError(`No se pudo preparar el PDF: ${err instanceof Error ? err.message : String(err)}`),
    )
    return () => {
      vivo = false
    }
  }, [elegidos, alcance, onError])

  const lista = pdf?.alcance === alcance ? pdf.lista : null

  const enviar = async () => {
    if (!lista) return
    setEnviando(true)
    try {
      const r = await entregarArchivo(lista.archivo, TITULO[alcance])
      if (r === 'cancelado') return
      onExito(r === 'compartido' ? 'PDF listo.' : 'PDF descargado.')
      onExportado(lista.archivo.name, elegidos.length)
    } catch (err) {
      onError(`No se pudo exportar: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="overlay-modal print-hidden" onClick={onCerrar}>
      <div className="modal dm-lista-modal" role="dialog" aria-modal="true" aria-labelledby="titulo-lista-productores" onClick={(e) => e.stopPropagation()}>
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

        <div className="dm-lista-previa" tabIndex={0} role="region" aria-label="Vista previa del PDF" aria-busy={!lista}>
          {elegidos.length === 0 ? (
            <EstadoVacio titulo="No hay productores en esta selección" />
          ) : lista ? (
            lista.paginas.map((trazos, i) => (
              <HojaPdf key={i} trazos={trazos} ancho={lista.ancho} alto={lista.alto} etiqueta={`Página ${i + 1} de ${lista.paginas.length}`} />
            ))
          ) : (
            <Loader2 size={26} className="animate-spin" aria-label="Preparando el PDF" />
          )}
        </div>

        <button type="button" className="dm-lista-pdf" onClick={() => void enviar()} disabled={!lista || enviando || elegidos.length === 0}>
          <Share size={18} aria-hidden="true" /> Descargar y compartir PDF
        </button>
      </div>
    </div>
  )
}
