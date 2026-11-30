import { supabase } from '../lib/supabase'
import type { FormUsuarioSistema, UsuarioSistema, RolUsuario } from '../types'
import { normalizarRol, validarPermisoAdmin } from './permisos'

/**
 * Administración de usuarios (solo Super Admin).
 *
 * - Lectura/edición de perfiles: directa a `perfiles_usuario`, protegida por RLS
 *   y por el trigger `dm_proteger_perfil` (solo un Super Admin cambia rol/estado).
 * - Creación de cuentas y bloqueo de inicio de sesión: Edge Function
 *   `admin-usuarios`, que usa la service_role en el servidor.
 *
 * Ya no existen usuarios de demostración ni copias en localStorage.
 */

type ResultadoOperacion = { exitoso: boolean; error?: string }

const mapearUsuario = (item: Record<string, unknown>): UsuarioSistema => ({
  id: String(item.id),
  email: String(item.email || ''),
  nombre: String(item.nombre || String(item.email || '').split('@')[0] || 'Usuario'),
  telefono: item.telefono ? String(item.telefono) : null,
  cargo: item.cargo ? String(item.cargo) : null,
  rol: normalizarRol(item.rol as string) ?? 'Supervisor',
  rolPendiente: normalizarRol(item.rol as string) === null,
  activo: item.estado !== 'inactivo',
  biometria_activa: Boolean(item.biometria_activa),
  ultimo_acceso: item.ultimo_acceso ? String(item.ultimo_acceso) : null,
  foto_url: item.foto_url ? String(item.foto_url) : null,
  created_at: String(item.created_at || ''),
})

export const obtenerUsuariosSistema = async (rolSolicitante: RolUsuario | null): Promise<UsuarioSistema[]> => {
  validarPermisoAdmin(rolSolicitante, 'consultar la lista de usuarios')
  const { data, error } = await supabase.from('perfiles_usuario').select('*').order('nombre', { ascending: true })
  if (error) throw new Error(`No se pudo consultar usuarios: ${error.message}`)
  return (data ?? []).map((row) => mapearUsuario(row as Record<string, unknown>))
}

const invocarAdmin = async (body: Record<string, unknown>): Promise<ResultadoOperacion & { id?: string }> => {
  const { data, error } = await supabase.functions.invoke('admin-usuarios', { body })
  if (error) {
    const contexto = (error as { context?: Response }).context
    let detalle = error.message
    if (contexto && typeof contexto.json === 'function') {
      try {
        const cuerpo = await contexto.json()
        if (cuerpo?.error) detalle = cuerpo.error
      } catch {
        // respuesta sin JSON
      }
    }
    if (/failed to send|not found|404/i.test(detalle)) {
      detalle = 'La función de servidor "admin-usuarios" no está desplegada. Consulta docs/INFORME_AUDITORIA_2026-11.md.'
    }
    return { exitoso: false, error: detalle }
  }
  return { exitoso: true, id: (data as { id?: string } | null)?.id }
}

export const guardarUsuarioSistema = async (
  rolSolicitante: RolUsuario | null,
  datos: FormUsuarioSistema,
): Promise<ResultadoOperacion> => {
  validarPermisoAdmin(rolSolicitante, datos.id ? 'modificar usuarios' : 'crear usuarios')

  const nombre = datos.nombre.trim()
  if (!nombre) return { exitoso: false, error: 'El nombre es obligatorio.' }

  if (!datos.id) {
    const email = datos.email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { exitoso: false, error: 'Correo electrónico inválido.' }
    if (!datos.password || datos.password.length < 10) {
      return { exitoso: false, error: 'La contraseña inicial debe tener al menos 10 caracteres.' }
    }
    return invocarAdmin({
      accion: 'crear',
      email,
      password: datos.password,
      nombre,
      rol: datos.rol,
      cargo: datos.cargo.trim(),
      telefono: datos.telefono.trim(),
    })
  }

  const { error } = await supabase
    .from('perfiles_usuario')
    .update({
      nombre,
      telefono: datos.telefono.trim() || null,
      cargo: datos.cargo.trim() || null,
      rol: datos.rol,
    })
    .eq('id', datos.id)

  if (error) return { exitoso: false, error: error.message }
  return { exitoso: true }
}

/** Activa o desactiva una cuenta. El perfil inactivo pierde acceso a los datos (RLS) de inmediato. */
export const alternarEstadoUsuario = async (
  rolSolicitante: RolUsuario | null,
  usuarioId: string,
  activo: boolean,
): Promise<ResultadoOperacion & { advertencia?: string }> => {
  validarPermisoAdmin(rolSolicitante, 'activar o desactivar usuarios')

  const { error } = await supabase
    .from('perfiles_usuario')
    .update({ estado: activo ? 'activo' : 'inactivo' })
    .eq('id', usuarioId)
  if (error) return { exitoso: false, error: error.message }

  // Bloqueo adicional del inicio de sesión en Auth (requiere la Edge Function).
  const res = await invocarAdmin({ accion: 'estado', userId: usuarioId, activo })
  if (!res.exitoso) {
    return { exitoso: true, advertencia: `Estado actualizado. Bloqueo de inicio de sesión no aplicado: ${res.error}` }
  }
  return { exitoso: true }
}
