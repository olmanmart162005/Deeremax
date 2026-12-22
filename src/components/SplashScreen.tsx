import React, { useEffect, useRef } from 'react'
import { LogoTrazado } from './auth/MarcaDeereMax'
import { DURACION_TRAZADO_MS, marcarCarga, movimientoReducido } from './auth/introAcceso'
import './auth/acceso.css'

export interface SplashScreenProps {
  onFinish: () => void
}

/**
 * Pantalla de carga: el logotipo se dibuja en el centro, en la misma posición en la que
 * arranca la pantalla de acceso, así el paso al login es continuo. Tocar la pantalla la salta.
 */
export const SplashScreen: React.FC<SplashScreenProps> = ({ onFinish }) => {
  const onFinishRef = useRef(onFinish)
  useEffect(() => {
    onFinishRef.current = onFinish
  }, [onFinish])

  useEffect(() => {
    marcarCarga(true)
    const t = window.setTimeout(() => onFinishRef.current(), movimientoReducido() ? 200 : DURACION_TRAZADO_MS)
    return () => {
      window.clearTimeout(t)
      marcarCarga(false)
    }
  }, [])

  return (
    <div className="dml dml-splash" data-fase="dibujo" role="status" aria-live="polite" onPointerDown={() => onFinishRef.current()}>
      <div className="dml-luz" aria-hidden="true" />
      <div className="dml-logo"><LogoTrazado dibujar={!movimientoReducido()} /></div>
      <span className="sr-only">Cargando DeereMax…</span>
    </div>
  )
}
