import { useEffect, useMemo, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  Activity, ChevronLeft, ChevronRight, ClipboardList, Download, FileSpreadsheet, FileType2, Loader2,
  LockKeyhole, Pencil, Plus, Power, Search, Settings, SlidersHorizontal, Trash2, Users, X,
} from 'lucide-react'
import type { EventoAuditoria, TipoEventoAuditoria } from '../../services/auditoria'
import { FILTROS_VACIOS, leerOpciones, leerPagina, leerTodo, POR_PAGINA, type FiltrosBitacora } from '../../services/bitacora'
import { fechaLarga, numero } from '../../lib/formato'
import { EstadoVacio, SkeletonFilas } from '../ui/primitivos'

const TIPOS: Record<TipoEventoAuditoria, { texto: string; icono: typeof Plus; tono: string }> = {
  create: { texto: 'Creación', icono: Plus, tono: 'verde' },
  update: { texto: 'Edición', icono: Pencil, tono: 'verde' },
  delete: { texto: 'Eliminación', icono: Trash2, tono: 'rojo' },
  auth: { texto: 'Acceso', icono: LockKeyhole, tono: 'dorado' },
  export: { texto: 'Exportación', icono: Download, tono: 'neutro' },
  user: { texto: 'Usuarios', icono: Users, tono: 'dorado' },
  permission: { texto: 'Permisos', icono: Power, tono: 'dorado' },
  config: { texto: 'Configuración', icono: Settings, tono: 'neutro' },
  system: { texto: 'Sistema', icono: Activity, tono: 'neutro' },
}

const ZONA = 'America/Tegucigalpa'
const diaDe = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: ZONA })
const horaDe = (iso: string) => new Date(iso).toLocaleTimeString('es-HN', { timeZone: ZONA, hour: 'numeric', minute: '2-digit' })
const tituloDia = (dia: string) => {
  const hoy = new Date()
  if (dia === diaDe(hoy)) return 'Hoy'
  if (dia === diaDe(new Date(hoy.getTime() - 86_400_000))) return 'Ayer'
  return fechaLarga(new Date(`${dia}T12:00:00-06:00`))
}

/** Páginas visibles: primera, última y las vecinas de la actual; 0 representa los puntos suspensivos. */
const paginasVisibles = (actual: number, total: number): number[] => {
  const n = [...new Set([1, actual - 1, actual, actual + 1, total])].filter((x) => x >= 1 && x <= total).sort((a, b) => a - b)
  return n.flatMap((x, i) => (i > 0 && x - n[i - 1] > 1 ? [0, x] : [x]))
}

export function Bitacora({
  usuarioId,
  onExportar,
  onError,
}: {
  usuarioId: string
  onExportar: (formato: 'xlsx' | 'csv', eventos: EventoAuditoria[]) => void | Promise<void>
  onError: (msg: string) => void
}) {
  const [filtros, setFiltros] = useState<FiltrosBitacora>(FILTROS_VACIOS)
  const [texto, setTexto] = useState('')
  const [pagina, setPagina] = useState(1)
  const [masFiltros, setMasFiltros] = useState(false)
  const [exportando, setExportando] = useState<'xlsx' | 'csv' | null>(null)

  const cambiar = (x: Partial<FiltrosBitacora>) => {
    setFiltros((f) => ({ ...f, ...x }))
    setPagina(1)
  }

  // La búsqueda espera a que se deje de escribir.
  useEffect(() => {
    if (texto === filtros.texto) return
    const t = window.setTimeout(() => {
      setFiltros((f) => ({ ...f, texto }))
      setPagina(1)
    }, 350)
    return () => window.clearTimeout(t)
  }, [texto, filtros.texto])

  const q = useQuery({
    queryKey: ['bitacora', usuarioId, filtros, pagina],
    queryFn: () => leerPagina(filtros, pagina),
    placeholderData: keepPreviousData,
    staleTime: 5_000,
  })
  const opciones = useQuery({ queryKey: ['bitacora-opciones', usuarioId], queryFn: leerOpciones, staleTime: 300_000 })

  const total = q.data?.total ?? 0
  const totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA))
  const porDia = useMemo(() => {
    const grupos: Array<{ dia: string; eventos: EventoAuditoria[] }> = []
    for (const e of q.data?.eventos ?? []) {
      const dia = diaDe(new Date(e.createdAt))
      const ultimo = grupos[grupos.length - 1]
      if (ultimo?.dia === dia) ultimo.eventos.push(e)
      else grupos.push({ dia, eventos: [e] })
    }
    return grupos
  }, [q.data])

  const secundarios = [filtros.usuario, filtros.modulo, filtros.desde, filtros.hasta].filter(Boolean).length
  const hayFiltros = secundarios > 0 || filtros.tipo !== 'todos' || Boolean(filtros.texto)

  const limpiar = () => {
    setTexto('')
    setFiltros(FILTROS_VACIOS)
    setPagina(1)
  }

  const irA = (p: number) => {
    setPagina(p)
    document.getElementById('titulo-bitacora')?.scrollIntoView({ block: 'center' })
  }

  const exportar = async (formato: 'xlsx' | 'csv') => {
    setExportando(formato)
    try {
      await onExportar(formato, await leerTodo(filtros))
    } catch (err) {
      onError(`No se pudo exportar: ${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setExportando(null)
    }
  }

  return (
    <section className="dm-vista dm-bitacora" aria-labelledby="titulo-bitacora">
      <header className="dm-vista-cabecera">
        <div>
          <h1 id="titulo-bitacora"><ClipboardList size={20} aria-hidden="true" /> Bitácora</h1>
          <p>Quién hizo qué y cuándo. Los registros no se pueden editar ni borrar.</p>
        </div>
        <div className="dm-bitacora-exportar">
          {([['xlsx', 'Excel', FileSpreadsheet], ['csv', 'CSV', FileType2]] as const).map(([f, t, Icono]) => (
            <button key={f} type="button" className="ghost" onClick={() => void exportar(f)} disabled={exportando !== null || total === 0} aria-label={`Exportar a ${t}`}>
              {exportando === f ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Icono size={16} aria-hidden="true" />} {t}
            </button>
          ))}
        </div>
      </header>

      <article className="dm-panel">
        <div className="dm-bitacora-filtros">
          <label className="dm-buscador">
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">Buscar en la bitácora</span>
            <input type="search" placeholder="Buscar persona, productor o módulo" value={texto} onChange={(e) => setTexto(e.target.value)} />
          </label>
          <label>
            <span className="sr-only">Tipo de evento</span>
            <select value={filtros.tipo} onChange={(e) => cambiar({ tipo: e.target.value as FiltrosBitacora['tipo'] })}>
              <option value="todos">Todos los eventos</option>
              {Object.entries(TIPOS).map(([v, t]) => <option key={v} value={v}>{t.texto}</option>)}
            </select>
          </label>
          <button type="button" className="ghost" aria-expanded={masFiltros} aria-controls="bitacora-mas-filtros" onClick={() => setMasFiltros((v) => !v)}>
            <SlidersHorizontal size={16} aria-hidden="true" /> Filtros{secundarios > 0 && <b className="dm-bitacora-cuenta">{secundarios}</b>}
          </button>
        </div>

        {masFiltros && (
          <div className="dm-bitacora-mas" id="bitacora-mas-filtros">
            <label>Persona
              <select value={filtros.usuario} onChange={(e) => cambiar({ usuario: e.target.value })}>
                <option value="">Todas</option>
                {(opciones.data?.usuarios ?? []).map((u) => <option key={u}>{u}</option>)}
              </select>
            </label>
            <label>Módulo
              <select value={filtros.modulo} onChange={(e) => cambiar({ modulo: e.target.value })}>
                <option value="">Todos</option>
                {(opciones.data?.modulos ?? []).map((m) => <option key={m}>{m}</option>)}
              </select>
            </label>
            <label>Desde
              <input type="date" value={filtros.desde} max={filtros.hasta || undefined} onChange={(e) => cambiar({ desde: e.target.value })} />
            </label>
            <label>Hasta
              <input type="date" value={filtros.hasta} min={filtros.desde || undefined} onChange={(e) => cambiar({ hasta: e.target.value })} />
            </label>
          </div>
        )}

        {q.isPending ? (
          <SkeletonFilas filas={6} />
        ) : q.isError ? (
          <div className="dm-bitacora-error">
            <EstadoVacio titulo="No se pudo cargar la bitácora" detalle="Revisa tu conexión e intenta otra vez." />
            <button type="button" className="ghost" onClick={() => void q.refetch()}>Reintentar</button>
          </div>
        ) : total === 0 ? (
          <EstadoVacio titulo={hayFiltros ? 'Ningún evento coincide' : 'Aún no hay eventos'} detalle={hayFiltros ? 'Cambia o limpia los filtros.' : undefined} />
        ) : (
          <div className="dm-bitacora-dias" aria-busy={q.isPlaceholderData} data-cargando={q.isPlaceholderData || undefined}>
            {porDia.map((g) => (
              <section key={g.dia}>
                <h2>{tituloDia(g.dia)}</h2>
                <ol>
                  {g.eventos.map((e) => {
                    const t = TIPOS[e.tipo]
                    return (
                      <li key={e.id}>
                        <span className={`dm-bitacora-icono tono-${t.tono}`} aria-hidden="true"><t.icono size={16} /></span>
                        <div>
                          <p>{e.descripcion}</p>
                          <small>{e.usuarioNombre || e.usuarioEmail || 'Usuario'} · {e.modulo}</small>
                        </div>
                        <span className="dm-bitacora-tipo">{t.texto}</span>
                        <time dateTime={e.createdAt}>{horaDe(e.createdAt)}</time>
                      </li>
                    )
                  })}
                </ol>
              </section>
            ))}
          </div>
        )}

        {!q.isPending && !q.isError && (total > 0 || hayFiltros) && (
          <footer className="dm-bitacora-pie">
            <span role="status">
              {total > 0 && `${numero((pagina - 1) * POR_PAGINA + 1)}–${numero(Math.min(pagina * POR_PAGINA, total))} de ${numero(total)}`}
              {hayFiltros && <button type="button" className="dm-enlace" onClick={limpiar}><X size={13} aria-hidden="true" /> Limpiar filtros</button>}
            </span>
            {totalPaginas > 1 && (
              <nav aria-label="Páginas de la bitácora">
                <button type="button" className="dm-icon-btn" disabled={pagina <= 1} onClick={() => irA(pagina - 1)} aria-label="Página anterior"><ChevronLeft size={17} /></button>
                {paginasVisibles(pagina, totalPaginas).map((p, i) =>
                  p === 0 ? (
                    <span key={`s${i}`} aria-hidden="true">…</span>
                  ) : (
                    <button key={p} type="button" className={`dm-icon-btn ${p === pagina ? 'activo' : ''}`} aria-current={p === pagina ? 'page' : undefined} aria-label={`Página ${p}`} onClick={() => irA(p)}>{p}</button>
                  ),
                )}
                <button type="button" className="dm-icon-btn" disabled={pagina >= totalPaginas} onClick={() => irA(pagina + 1)} aria-label="Página siguiente"><ChevronRight size={17} /></button>
              </nav>
            )}
          </footer>
        )}
      </article>
    </section>
  )
}
