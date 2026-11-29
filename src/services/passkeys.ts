import { obtenerConfiguracionAuth, supabase } from '../lib/supabase'
import type { PasskeyRegistrada } from '../types'

/**
 * Biometría (huella, Face ID, Windows Hello) mediante Passkeys de Supabase Auth.
 *
 * - El challenge lo emite y lo verifica el servidor de Supabase Auth.
 * - La credencial queda vinculada al usuario en auth (no en una tabla editable).
 * - Solo se almacena la clave pública; los datos biométricos nunca salen del dispositivo.
 * - Se puede revocar desde el Centro de Seguridad.
 *
 * Requiere habilitar "Passkeys" en Supabase Dashboard → Authentication.
 */

export const esWebAuthnSoportado = (): boolean =>
  typeof window !== 'undefined' && Boolean(window.PublicKeyCredential && navigator.credentials)

export const tieneAutenticadorPlataforma = async (): Promise<boolean> => {
  if (!esWebAuthnSoportado()) return false
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
  } catch {
    return false
  }
}

export const passkeysDisponibles = async (): Promise<boolean> => {
  if (!esWebAuthnSoportado() || !supabase) return false
  const config = await obtenerConfiguracionAuth()
  return config.passkeysHabilitados
}

export const detectarNombreDispositivo = (): string => {
  const ua = navigator.userAgent || ''
  let os = 'Dispositivo'
  if (/android/i.test(ua)) os = /samsung|sm-/i.test(ua) ? 'Samsung Galaxy' : 'Android'
  else if (/iphone/i.test(ua)) os = 'iPhone'
  else if (/ipad/i.test(ua)) os = 'iPad'
  else if (/macintosh|mac os x/i.test(ua)) os = 'Mac'
  else if (/windows/i.test(ua)) os = 'Windows'
  else if (/linux/i.test(ua)) os = 'Linux'

  const navegador = /edg/i.test(ua)
    ? 'Edge'
    : /samsungbrowser/i.test(ua)
      ? 'Samsung Internet'
      : /chrome|crios/i.test(ua)
        ? 'Chrome'
        : /safari/i.test(ua)
          ? 'Safari'
          : /firefox|fxios/i.test(ua)
            ? 'Firefox'
            : 'Navegador'

  return `${os} · ${navegador}`.slice(0, 120)
}

const traducirError = (mensaje: string | undefined): string => {
  const m = (mensaje || '').toLowerCase()
  if (m.includes('notallowed') || m.includes('cancel') || m.includes('abort')) return 'Operación biométrica cancelada.'
  if (m.includes('disabled') || m.includes('not enabled')) {
    return 'La biometría no está habilitada en el servidor. El administrador debe activar Passkeys en Supabase.'
  }
  if (m.includes('invalidstate') || m.includes('already')) return 'Este dispositivo ya está registrado.'
  return mensaje || 'No se pudo completar la verificación biométrica.'
}

/** Inicia sesión con biometría. Crea una sesión real de Supabase solo si el servidor valida la firma. */
export const iniciarSesionConPasskey = async (): Promise<{ exitoso: boolean; error?: string }> => {
  if (!(await passkeysDisponibles())) {
    return { exitoso: false, error: 'La biometría no está disponible en este dispositivo o no fue habilitada por el administrador.' }
  }
  try {
    const { data, error } = await supabase.auth.signInWithPasskey()
    if (error || !data?.session) return { exitoso: false, error: traducirError(error?.message) }
    return { exitoso: true }
  } catch (err) {
    return { exitoso: false, error: traducirError(err instanceof Error ? `${err.name} ${err.message}` : String(err)) }
  }
}

/** Registra la biometría del dispositivo actual para el usuario autenticado. */
export const registrarPasskey = async (): Promise<{ exitoso: boolean; error?: string }> => {
  if (!(await passkeysDisponibles())) {
    return { exitoso: false, error: 'La biometría no está habilitada en el servidor o el dispositivo no la soporta.' }
  }
  try {
    const { data, error } = await supabase.auth.registerPasskey()
    if (error || !data) return { exitoso: false, error: traducirError(error?.message) }
    await supabase.auth.passkey.update({ passkeyId: data.id, friendlyName: detectarNombreDispositivo() })
    return { exitoso: true }
  } catch (err) {
    return { exitoso: false, error: traducirError(err instanceof Error ? `${err.name} ${err.message}` : String(err)) }
  }
}

export const listarPasskeys = async (): Promise<{ passkeys: PasskeyRegistrada[]; error?: string }> => {
  if (!(await passkeysDisponibles())) return { passkeys: [] }
  try {
    const { data, error } = await supabase.auth.passkey.list()
    if (error) return { passkeys: [], error: traducirError(error.message) }
    return { passkeys: data ?? [] }
  } catch (err) {
    return { passkeys: [], error: traducirError(err instanceof Error ? err.message : String(err)) }
  }
}

export const revocarPasskey = async (passkeyId: string): Promise<{ exitoso: boolean; error?: string }> => {
  try {
    const { error } = await supabase.auth.passkey.delete({ passkeyId })
    if (error) return { exitoso: false, error: traducirError(error.message) }
    return { exitoso: true }
  } catch (err) {
    return { exitoso: false, error: traducirError(err instanceof Error ? err.message : String(err)) }
  }
}
