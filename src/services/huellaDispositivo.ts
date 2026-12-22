/**
 * Recuerda en qué dispositivos ya funcionó la huella, para que el login la pida directamente.
 * Solo decide qué pantalla se muestra; la verificación siempre la hace Supabase.
 */
const CLAVE = 'deeremax_huella_en_dispositivo'

const leer = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(CLAVE) ?? '[]') as unknown
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

const guardar = (ids: string[]) => {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(ids))
  } catch {
    // sin almacenamiento: el login muestra también la contraseña
  }
}

export const hayHuellaEnDispositivo = () => leer().length > 0
export const recordarHuella = (usuarioId: string) => guardar([...new Set([...leer(), usuarioId])])
export const olvidarHuella = (usuarioId: string) => guardar(leer().filter((x) => x !== usuarioId))
