import { supabase } from '../lib/supabase'
import type { NotificacionSistema } from '../types'

/**
 * Notificaciones reales desde la tabla `notificaciones`.
 * Se eliminaron las notificaciones de ejemplo que se generaban en el navegador.
 */
export const obtenerNotificaciones = async (userId?: string): Promise<NotificacionSistema[]> => {
  if (!supabase || !userId) return []
  const { data, error } = await supabase
    .from('notificaciones')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50)

  if (error) {
    // La tabla puede no existir en instalaciones antiguas: se muestra vacío, sin inventar datos.
    return []
  }
  return (data ?? []) as NotificacionSistema[]
}

export const marcarNotificacionLeida = async (notificacionId: string): Promise<void> => {
  if (!supabase) return
  await supabase.from('notificaciones').update({ leida: true }).eq('id', notificacionId)
}

export const marcarTodasLeidas = async (userId?: string): Promise<void> => {
  if (!supabase || !userId) return
  await supabase.from('notificaciones').update({ leida: true }).eq('user_id', userId).eq('leida', false)
}
