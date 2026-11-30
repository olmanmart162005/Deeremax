import { supabase } from '../lib/supabase'
import type { FormPerfilUsuario, PerfilUsuario } from '../types'
import { normalizarRol } from './permisos'

export const formatearNombrePorDefecto = (email: string) => {
  const base = email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\d+/g, ' ').trim()
  if (!base) return 'Usuario'
  return base
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ')
}

export const normalizarPerfil = (
  userId: string,
  email: string,
  row?: Record<string, unknown> | null,
  metadata?: Record<string, unknown> | null,
): PerfilUsuario => {
  const nombrePorDefecto = formatearNombrePorDefecto(email)

  const nombre =
    (row?.nombre as string | undefined)?.trim() ||
    (metadata?.full_name as string | undefined)?.trim() ||
    (metadata?.nombre as string | undefined)?.trim() ||
    nombrePorDefecto

  const telefono =
    (row?.telefono as string | undefined)?.trim() ||
    (metadata?.telefono as string | undefined)?.trim() ||
    (metadata?.phone as string | undefined)?.trim() ||
    null

  const cargo =
    (row?.cargo as string | undefined)?.trim() ||
    null

  // El rol proviene solo de la base de datos; nunca de user_metadata (editable por el usuario).
  const rol = normalizarRol(row?.rol as string | undefined)

  let foto_url =
    (row?.foto_url as string | undefined)?.trim() ||
    (metadata?.avatar_url as string | undefined)?.trim() ||
    (metadata?.foto_url as string | undefined)?.trim() ||
    null

  if (foto_url && foto_url.includes('fbcdn.net')) {
    try {
      const urlObj = new URL(foto_url)
      const oe = urlObj.searchParams.get('oe')
      if (oe) {
        const exp = parseInt(oe, 16)
        if (Math.floor(Date.now() / 1000) > exp) {
          foto_url = null
        }
      }
    } catch {
      foto_url = null
    }
  }

  const biometria_activa = Boolean(row?.biometria_activa ?? metadata?.biometria_activa ?? false)

  return {
    id: userId,
    email,
    nombre,
    telefono,
    cargo,
    rol: rol ?? 'Pendiente',
    estado: (row?.estado as string | undefined) || (row ? 'activo' : 'sin_perfil'),
    foto_url,
    biometria_activa,
    ultimo_acceso: (row?.ultimo_acceso as string | undefined) ?? null,
    created_at: (row?.created_at as string | undefined) ?? undefined,
    updated_at: (row?.updated_at as string | undefined) ?? undefined,
  }
}

/**
 * Consulta el perfil del usuario actual desde la tabla 'perfiles_usuario' o metadata de Auth
 */
export const obtenerPerfilUsuario = async (
  userId: string,
  email: string,
  userMetadata?: Record<string, unknown> | null,
): Promise<PerfilUsuario> => {
  if (!supabase) {
    return normalizarPerfil(userId, email, null, userMetadata)
  }

  const { data, error } = await supabase
    .from('perfiles_usuario')
    .select('*')
    .eq('id', userId)
    .maybeSingle()

  // Un error de red NO debe interpretarse como "sin rol": se propaga para reintentar.
  if (error) throw new Error(`No se pudo cargar el perfil: ${error.message}`)

  return normalizarPerfil(userId, email, data as Record<string, unknown> | null, userMetadata)
}

/**
 * Guarda los cambios del perfil tanto en Auth User Metadata como en la tabla perfiles_usuario.
 */
export const guardarPerfilUsuario = async (
  userId: string,
  email: string,
  datos: FormPerfilUsuario,
): Promise<{ perfil: PerfilUsuario; error?: string }> => {
  let errorMsg: string | undefined

  // 1. Actualizar metadata en Supabase Auth
  if (supabase) {
    try {
      const { error: authError } = await supabase.auth.updateUser({
        data: {
          full_name: datos.nombre,
          nombre: datos.nombre,
          avatar_url: datos.foto_url,
        },
      })

      if (authError) {
        console.warn('[PerfilUsuario] Error al actualizar auth metadata:', authError.message)
        errorMsg = authError.message
      }
    } catch (err) {
      console.warn('[PerfilUsuario] Excepción en updateUser:', err)
    }

    // 2. Intentar actualizar/insertar en tabla perfiles_usuario
    try {
      // Sin campo `rol`: el usuario no puede modificar su propio rol (lo impide también el trigger en BD).
      const payload = {
        id: userId,
        email,
        nombre: datos.nombre,
        telefono: datos.telefono || null,
        cargo: datos.cargo || null,
        foto_url: datos.foto_url || null,
      }

      const { error: dbError } = await supabase
        .from('perfiles_usuario')
        .upsert(payload, { onConflict: 'id' })

      if (dbError) {
        const msg = dbError.message.toLowerCase()
        if (!msg.includes('relation') && !msg.includes('does not exist')) {
          console.warn('[PerfilUsuario] Error al guardar perfil:', dbError.message)
          errorMsg = dbError.message
        }
      }
    } catch (err) {
      console.warn('[PerfilUsuario] Excepción en upsert de perfiles_usuario:', err)
    }
  }

  // Se relee desde la BD para reflejar exactamente lo almacenado (incluido el rol real).
  const perfilActualizado = await obtenerPerfilUsuario(userId, email, null)
  return { perfil: perfilActualizado, error: errorMsg }
}
