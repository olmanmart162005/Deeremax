import type { RolUsuario, PermisosUsuario } from '../types'

/**
 * Normaliza el rol almacenado en `perfiles_usuario.rol`.
 *
 * Importante: el rol se obtiene EXCLUSIVAMENTE de la base de datos. Antes se
 * deducía del correo electrónico en el navegador (por ejemplo, cualquier correo
 * que contuviera "olman" obtenía Super Admin), lo que permitía escalar
 * privilegios. La autorización real la aplica RLS en Supabase; este valor solo
 * decide qué se muestra en la interfaz.
 *
 * Devuelve `null` cuando la cuenta no tiene un rol autorizado (perfil
 * inexistente, 'Pendiente' o valor desconocido).
 */
export const normalizarRol = (rolRaw?: string | null): RolUsuario | null => {
  const r = (rolRaw || '').trim().toLowerCase()
  if (!r || r === 'pendiente') return null
  // IMPORTANTE: "supervisor" contiene "super"; por eso Supervisor se evalúa ANTES que Super Admin.
  if (r.includes('supervis') || r.includes('lectura') || r.includes('auditor')) return 'Supervisor'
  if (r === 'super admin' || r.includes('superadmin') || r.includes('super-admin') || r.includes('admin') || r.includes('propietario')) return 'Super Admin'
  if (r.includes('operador') || r.includes('operac')) return 'Operador'
  return null
}

const SIN_PERMISOS: PermisosUsuario = {
  canManageUsers: false,
  canConfigureSystem: false,
  canManageSecurity: false,
  canEditProducers: false,
  canEditReports: false,
  canDeleteRecords: false,
  canDeleteProducers: false,
  canViewAll: false,
  canViewAudit: false,
  isReadOnly: true,
}

/**
 * Permisos efectivos por rol. Deben coincidir con las políticas RLS de
 * supabase/migrations/20261129_seguridad_integral.sql.
 */
export const obtenerPermisos = (rol: RolUsuario | null): PermisosUsuario => {
  switch (rol) {
    case 'Super Admin':
      return {
        canManageUsers: true,
        canConfigureSystem: true,
        canManageSecurity: true,
        canEditProducers: true,
        canEditReports: true,
        canDeleteRecords: true,
        canDeleteProducers: true,
        canViewAll: true,
        canViewAudit: true,
        isReadOnly: false,
      }
    case 'Operador':
      return {
        ...SIN_PERMISOS,
        canEditProducers: true,
        canEditReports: true,
        canDeleteRecords: true,
        canViewAll: true,
        isReadOnly: false,
      }
    case 'Supervisor':
      return { ...SIN_PERMISOS, canViewAll: true, canViewAudit: true, isReadOnly: true }
    default:
      return SIN_PERMISOS
  }
}

/** Rechaza mutaciones de roles de solo lectura antes de llamar a Supabase (RLS es la barrera final). */
export const validarPermisoEscritura = (rol: RolUsuario | null, accion: string = 'realizar esta operación') => {
  if (obtenerPermisos(rol).isReadOnly) {
    throw new Error(`Acceso denegado: tu rol (${rol ?? 'sin rol asignado'}) es de solo lectura y no puede ${accion}.`)
  }
}

/** Operaciones exclusivas del Super Admin. */
export const validarPermisoAdmin = (rol: RolUsuario | null, accion: string = 'administrar este recurso') => {
  if (!obtenerPermisos(rol).canManageUsers) {
    throw new Error(`Acceso denegado: solo el Super Admin puede ${accion}.`)
  }
}
