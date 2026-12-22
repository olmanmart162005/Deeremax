import { supabase } from '../lib/supabase'
import { normalizarEventoAuditoria, type EventoAuditoria, type TipoEventoAuditoria } from './auditoria'

/** La bitácora se pagina en el servidor: el historial completo no cabe en una sola consulta. */
export const POR_PAGINA = 10
const LOTE = 1000

export type FiltrosBitacora = {
  texto: string
  tipo: 'todos' | TipoEventoAuditoria
  usuario: string
  modulo: string
  desde: string
  hasta: string
}

export const FILTROS_VACIOS: FiltrosBitacora = { texto: '', tipo: 'todos', usuario: '', modulo: '', desde: '', hasta: '' }

const diaSiguiente = (iso: string) => {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

/** Quita los caracteres con significado en la sintaxis de filtros de PostgREST. */
export const limpiarBusqueda = (texto: string) => texto.replace(/[,()"\\%*:]/g, ' ').replace(/\s+/g, ' ').trim()

const consultar = (f: FiltrosBitacora, desde: number, hasta: number, contar: boolean) => {
  let q = supabase.from('auditoria_eventos').select('*', contar ? { count: 'exact' } : undefined)
  if (f.tipo !== 'todos') q = q.eq('tipo', f.tipo)
  if (f.usuario) q = q.eq('usuario_nombre', f.usuario)
  if (f.modulo) q = q.eq('modulo', f.modulo)
  // Los días se cuentan en hora de Honduras (UTC-6, sin horario de verano).
  if (f.desde) q = q.gte('created_at', `${f.desde}T00:00:00-06:00`)
  if (f.hasta) q = q.lt('created_at', `${diaSiguiente(f.hasta)}T00:00:00-06:00`)
  const texto = limpiarBusqueda(f.texto)
  if (texto) q = q.or(['descripcion', 'usuario_nombre', 'modulo'].map((c) => `${c}.ilike.%${texto}%`).join(','))
  return q.order('created_at', { ascending: false }).order('id', { ascending: false }).range(desde, hasta)
}

const aEventos = (filas: unknown[] | null) => (filas ?? []).map((r) => normalizarEventoAuditoria(r as Record<string, unknown>))

export const leerPagina = async (f: FiltrosBitacora, pagina: number): Promise<{ eventos: EventoAuditoria[]; total: number }> => {
  const inicio = (pagina - 1) * POR_PAGINA
  const { data, error, count } = await consultar(f, inicio, inicio + POR_PAGINA - 1, true)
  if (error) throw new Error(error.message)
  return { eventos: aEventos(data), total: count ?? 0 }
}

/** Todos los eventos que cumplen los filtros, para exportar. */
export const leerTodo = async (f: FiltrosBitacora): Promise<EventoAuditoria[]> => {
  const todos: EventoAuditoria[] = []
  for (let i = 0; ; i += LOTE) {
    const { data, error } = await consultar(f, i, i + LOTE - 1, false)
    if (error) throw new Error(error.message)
    todos.push(...aEventos(data))
    if ((data ?? []).length < LOTE) return todos
  }
}

/** Personas y módulos que aparecen en los eventos recientes, para los filtros. */
export const leerOpciones = async (): Promise<{ usuarios: string[]; modulos: string[] }> => {
  const { data, error } = await supabase
    .from('auditoria_eventos')
    .select('usuario_nombre,modulo')
    .order('created_at', { ascending: false })
    .limit(LOTE)
  if (error) throw new Error(error.message)
  const unicos = (valores: unknown[]) =>
    [...new Set(valores.map((v) => String(v ?? '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'))
  const filas = (data ?? []) as Array<{ usuario_nombre?: string; modulo?: string }>
  return { usuarios: unicos(filas.map((x) => x.usuario_nombre)), modulos: unicos(filas.map((x) => x.modulo)) }
}
