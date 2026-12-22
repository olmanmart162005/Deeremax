import { obtenerConfiguracionAuth, supabase } from '../lib/supabase'
import type { PasskeyRegistrada } from '../types'
import { recordarHuella } from './huellaDispositivo'

/**
 * Biometría (huella, Face ID, Windows Hello) mediante Passkeys de Supabase Auth.
 *
 * - El challenge lo emite y lo verifica el servidor de Supabase Auth.
 * - La credencial queda vinculada al usuario en auth (no en una tabla editable).
 * - Solo se almacena la clave pública; los datos biométricos nunca salen del dispositivo.
 * - Se puede revocar desde el Centro de Seguridad.
 *
 * Requiere habilitar "Passkeys" en Supabase Dashboard → Authentication (ver README, sección Huella).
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

/** WebAuthn no admite direcciones IP como dominio (Relying Party): se requiere un nombre de dominio o localhost. */
export const dominioCompatible = (): boolean =>
  typeof window !== 'undefined' && !/^\d{1,3}(\.\d{1,3}){3}$|^\[?[0-9a-f]*:[0-9a-f:]*\]?$/i.test(window.location.hostname)

export type EstadoBiometria = 'disponible' | 'sin-soporte' | 'servidor-desactivado' | 'dominio-ip'

/** Diagnóstico de por qué la biometría está o no disponible, para mostrarlo al usuario. */
export const diagnosticarBiometria = async (): Promise<EstadoBiometria> => {
  if (!esWebAuthnSoportado() || !supabase) return 'sin-soporte'
  if (!dominioCompatible()) return 'dominio-ip'
  const config = await obtenerConfiguracionAuth()
  return config.passkeysHabilitados ? 'disponible' : 'servidor-desactivado'
}

export const MENSAJES_BIOMETRIA: Record<Exclude<EstadoBiometria, 'disponible'>, string> = {
  'sin-soporte': 'Este navegador o dispositivo no admite huella / Face ID (WebAuthn).',
  'servidor-desactivado':
    'La huella está pendiente de activación por el administrador.',
  'dominio-ip': 'La huella no funciona al abrir la app con una dirección IP. Ábrela con localhost o con el dominio oficial.',
}

export const passkeysDisponibles = async (): Promise<boolean> => (await diagnosticarBiometria()) === 'disponible'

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

const YA_REGISTRADO = 'Este dispositivo ya está registrado.'

/** El navegador indica la causa en el nombre del error y Supabase en el mensaje: se usan los dos. */
const textoError = (error?: { name?: string; message?: string } | null) => (error ? `${error.name ?? ''} ${error.message ?? ''}` : undefined)

const traducirError = (mensaje: string | undefined): string => {
  const m = (mensaje || '').toLowerCase()
  if (m.includes('notallowed') || m.includes('not allowed') || m.includes('timed out') || m.includes('cancel') || m.includes('abort')) return 'Operación biométrica cancelada.'
  if (m.includes('disabled') || m.includes('not enabled')) {
    return 'La biometría no está habilitada en el servidor. El administrador debe activar Passkeys en Supabase.'
  }
  if (m.includes('invalidstate') || m.includes('already') || m.includes('previously registered')) return YA_REGISTRADO
  if (m.includes('securityerror') || m.includes('rp id') || m.includes('relying party') || m.includes('origin')) {
    return 'El dominio de la app no coincide con el configurado para Passkeys en Supabase (Relying Party ID / orígenes permitidos).'
  }
  if (m.includes('no passkey') || m.includes('not found') || m.includes('credential')) {
    return 'No hay huella registrada para esta cuenta en este dispositivo. Entra con tu contraseña y regístrala en Centro de Seguridad.'
  }
  return mensaje || 'No se pudo completar la verificación biométrica.'
}

/** Inicia sesión con biometría. Crea una sesión real de Supabase solo si el servidor valida la firma. */
export const iniciarSesionConPasskey = async (): Promise<{ exitoso: boolean; error?: string }> => {
  const estado = await diagnosticarBiometria()
  if (estado !== 'disponible') return { exitoso: false, error: MENSAJES_BIOMETRIA[estado] }
  try {
    const { data, error } = await supabase.auth.signInWithPasskey()
    if (error || !data?.session) return { exitoso: false, error: traducirError(textoError(error)) }
    recordarHuella(data.session.user.id)
    return { exitoso: true }
  } catch (err) {
    return { exitoso: false, error: traducirError(err instanceof Error ? `${err.name} ${err.message}` : String(err)) }
  }
}

/** Registra la biometría del dispositivo actual para el usuario autenticado. */
export const registrarPasskey = async (): Promise<{ exitoso: boolean; yaRegistrado?: boolean; error?: string }> => {
  const estado = await diagnosticarBiometria()
  if (estado !== 'disponible') return { exitoso: false, error: MENSAJES_BIOMETRIA[estado] }
  try {
    const { data, error } = await supabase.auth.registerPasskey()
    const { data: sesion } = await supabase.auth.getSession()
    if (error || !data) {
      const texto = traducirError(textoError(error))
      const yaRegistrado = texto === YA_REGISTRADO
      if (yaRegistrado && sesion.session) recordarHuella(sesion.session.user.id)
      return { exitoso: false, yaRegistrado, error: texto }
    }
    if (sesion.session) recordarHuella(sesion.session.user.id)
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

/**
 * ¿Hay que pedirle a esta cuenta que active la huella? Solo si no tiene ninguna y este equipo puede
 * registrarla. Ante cualquier duda (sin red, equipo sin lector) no se bloquea la entrada.
 */
export const debeActivarHuella = async (): Promise<boolean> => {
  try {
    if (!(await tieneAutenticadorPlataforma()) || !(await passkeysDisponibles())) return false
    const { data, error } = await supabase.auth.passkey.list()
    return !error && Array.isArray(data) && data.length === 0
  } catch {
    return false
  }
}
