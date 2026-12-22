import { createClient } from '@supabase/supabase-js'
import { supabase, supabaseConfigError } from '../lib/supabase'

/**
 * Recuperación de contraseña que funciona desde cualquier navegador.
 *
 * El cliente principal usa PKCE, cuyo enlace solo sirve en el navegador que lo pidió. Con la app
 * instalada eso falla siempre: se pide dentro de la app y el correo lo abre en Safari o Chrome.
 * Por eso la solicitud se hace con un cliente aparte (sin sesión guardada) y el enlace trae la
 * sesión temporal en el fragmento (#), que el navegador no envía al servidor. Sigue siendo de un
 * solo uso y con vencimiento.
 */
export const solicitarRecuperacion = async (correo: string) => {
  const cliente = createClient(
    import.meta.env.VITE_SUPABASE_URL as string,
    (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY) as string,
    { auth: { flowType: 'implicit', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'deeremax-recuperacion' } },
  )
  return cliente.auth.resetPasswordForEmail(correo, { redirectTo: `${window.location.origin}/` })
}

type Enlace = { tipo: 'sesion'; access: string; refresh: string } | { tipo: 'invalido' } | null

export const interpretarEnlace = (hash: string): Enlace => {
  const p = new URLSearchParams(hash.replace(/^#/, ''))
  if (p.get('error') || p.get('error_code')) return { tipo: 'invalido' }
  const access = p.get('access_token')
  const refresh = p.get('refresh_token')
  return p.get('type') === 'recovery' && access && refresh ? { tipo: 'sesion', access, refresh } : null
}

const abrirEnlace = async (): Promise<'recuperar' | 'invalido' | null> => {
  if (supabaseConfigError || typeof window === 'undefined') return null
  const enlace = interpretarEnlace(window.location.hash)
  if (!enlace) return null
  // Los datos del enlace no deben quedar en la barra de direcciones ni en el historial.
  window.history.replaceState(null, '', window.location.pathname)
  if (enlace.tipo === 'invalido') return 'invalido'
  const { error } = await supabase.auth.setSession({ access_token: enlace.access, refresh_token: enlace.refresh })
  return error ? 'invalido' : 'recuperar'
}

let resultado: ReturnType<typeof abrirEnlace> | null = null
/** Procesa una sola vez el enlace del correo, si la app se abrió desde uno. */
export const procesarEnlaceRecuperacion = () => (resultado ??= abrirEnlace())
