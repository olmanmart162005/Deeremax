import { useCallback, useEffect, useState } from 'react'

export const VERSION_APP = __APP_VERSION__
export const BUILD_APP = __APP_BUILD__

export type InfoVersion = { version: string; build: string }

const INTERVALO_MS = 5 * 60_000

/** Consulta /version.json sin caché. En desarrollo no existe: devuelve null. */
async function leerVersionPublicada(): Promise<InfoVersion | null> {
  try {
    const r = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!r.ok) return null
    const d = (await r.json()) as Partial<InfoVersion>
    return typeof d.version === 'string' && typeof d.build === 'string' ? { version: d.version, build: d.build } : null
  } catch {
    return null
  }
}

// Se anota si el service worker nuevo ya tomó el control antes de tocar "Actualizar".
let controlNuevo = false
if (typeof navigator !== 'undefined' && navigator.serviceWorker?.controller) {
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    controlNuevo = true
  })
}

/**
 * Espera a que la versión nueva esté descargada y activa. `registration.update()` termina antes de que
 * aparezca el service worker nuevo; recargar en ese momento volvía a abrir la versión vieja.
 */
async function esperarVersionInstalada() {
  const sw = navigator.serviceWorker
  const reg = await sw?.getRegistration()
  if (!reg || controlNuevo) return
  await new Promise<void>((resolve) => {
    let limite = window.setTimeout(resolve, 3000) // no hay nada nuevo que instalar
    const descargando = () => {
      window.clearTimeout(limite)
      limite = window.setTimeout(resolve, 30_000)
    }
    sw.addEventListener('controllerchange', () => resolve(), { once: true })
    reg.addEventListener('updatefound', descargando, { once: true })
    if (reg.installing || reg.waiting) descargando()
    void reg.update().catch(() => resolve())
  })
}

/**
 * Detecta si se publicó una compilación nueva (al abrir, al volver a la app y cada 5 min).
 * `actualizar` espera a que la versión nueva quede instalada y recarga la página.
 */
export function useNuevaVersion() {
  const [nueva, setNueva] = useState<InfoVersion | null>(null)
  const [actualizando, setActualizando] = useState(false)

  useEffect(() => {
    let vivo = true
    const revisar = async () => {
      if (document.visibilityState === 'hidden') return
      const info = await leerVersionPublicada()
      if (vivo && info && info.build !== BUILD_APP) setNueva(info)
    }
    void revisar()
    const t = window.setInterval(revisar, INTERVALO_MS)
    const alVolver = () => document.visibilityState === 'visible' && void revisar()
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('focus', alVolver)
    return () => {
      vivo = false
      window.clearInterval(t)
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('focus', alVolver)
    }
  }, [])

  const actualizar = useCallback(async () => {
    setActualizando(true)
    try {
      await esperarVersionInstalada()
    } catch {
      // sin service worker o sin red: basta con recargar
    }
    window.location.reload()
  }, [])

  return { nueva, actualizando, actualizar, descartar: () => setNueva(null) }
}
