import React, { useEffect, useRef, useState } from 'react'
import { MarcaDeereMax } from './auth/MarcaDeereMax'
import './auth/acceso.css'

export interface SplashScreenProps {
  onFinish: () => void
  duration?: number
}

/**
 * Pantalla de carga: el isotipo se dibuja en el centro, en la misma posición en la que
 * arranca la pantalla de acceso, así el paso al login es continuo.
 */
export const SplashScreen: React.FC<SplashScreenProps> = ({ onFinish, duration = 1300 }) => {
  const [saliendo, setSaliendo] = useState(false)
  const onFinishRef = useRef(onFinish)
  useEffect(() => {
    onFinishRef.current = onFinish
  }, [onFinish])

  useEffect(() => {
    const reducido = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const total = reducido ? 200 : duration
    const t1 = window.setTimeout(() => setSaliendo(true), total)
    const t2 = window.setTimeout(() => onFinishRef.current(), total + 160)
    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
    }
  }, [duration])

  return (
    <div className={`dml-splash ${saliendo ? 'saliendo' : ''}`} role="status" aria-live="polite">
      <div className="dml-splash-marca">
        <MarcaDeereMax animar />
      </div>
      <p className="dml-splash-texto">Control operativo · Gestión empresarial</p>
      <span className="sr-only">Cargando DeereMax…</span>
    </div>
  )
}
