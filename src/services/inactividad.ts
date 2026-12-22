import { useEffect, useRef, useState } from 'react'

/** La sesión se cierra tras 15 minutos sin uso; el último minuto se avisa para no perder una captura. */
export const LIMITE_MS = 15 * 60_000
const AVISO_MS = 60_000
const CLAVE = 'deeremax_ultima_actividad'

const leer = (): number | null => {
  try {
    const n = Number(localStorage.getItem(CLAVE))
    return Number.isFinite(n) && n > 0 ? n : null
  } catch {
    return null
  }
}

export const marcarActividad = () => {
  try {
    localStorage.setItem(CLAVE, String(Date.now()))
  } catch {
    // sin almacenamiento
  }
}

export const sesionVencida = () => {
  const ultima = leer()
  return ultima !== null && Date.now() - ultima >= LIMITE_MS
}

/**
 * Vigila la actividad (compartida entre pestañas) y llama a `onVencer` al cumplirse el límite,
 * incluso si el teléfono estuvo bloqueado. Devuelve los segundos restantes durante el último minuto.
 */
export function useCierrePorInactividad(activo: boolean, onVencer: () => void) {
  const [restante, setRestante] = useState<number | null>(null)
  const vencer = useRef(onVencer)
  useEffect(() => {
    vencer.current = onVencer
  }, [onVencer])

  useEffect(() => {
    if (!activo) return
    if (leer() === null) marcarActividad()
    let memoria = Date.now()
    let cerrado = false

    const revisar = () => {
      if (cerrado) return
      const falta = LIMITE_MS - (Date.now() - (leer() ?? memoria))
      if (falta <= 0) {
        cerrado = true
        setRestante(null)
        vencer.current()
      } else {
        setRestante(falta <= AVISO_MS ? Math.ceil(falta / 1000) : null)
      }
    }
    const usar = () => {
      // Primero se revisa: el primer toque después de una pausa larga no debe revivir la sesión.
      revisar()
      if (cerrado || Date.now() - memoria < 2000) return
      memoria = Date.now()
      marcarActividad()
      setRestante(null)
    }
    const alVolver = () => document.visibilityState === 'visible' && revisar()

    const eventos = ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const
    eventos.forEach((e) => window.addEventListener(e, usar, { passive: true, capture: true }))
    document.addEventListener('visibilitychange', alVolver)
    window.addEventListener('pageshow', alVolver)
    const t = window.setInterval(revisar, 1000)
    revisar()
    return () => {
      window.clearInterval(t)
      eventos.forEach((e) => window.removeEventListener(e, usar, { capture: true }))
      document.removeEventListener('visibilitychange', alVolver)
      window.removeEventListener('pageshow', alVolver)
      setRestante(null)
    }
  }, [activo])

  return restante
}
