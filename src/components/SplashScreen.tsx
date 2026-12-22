import { useEffect, useRef, useState } from 'react'
import { LogoTrazado } from './auth/MarcaDeereMax'
import { marcarCarga, movimientoReducido, PAUSA_COMPLETO_MS, vieneDeLaCarga } from './auth/introAcceso'
import './auth/acceso.css'

/**
 * Pantalla de carga: el logotipo se dibuja COMPLETO y solo entonces avisa que terminó.
 * Después sigue el login (el logotipo crece detrás del vidrio) o SalidaCarga (se difumina sobre la app).
 */
export function SplashScreen({ onFinish }: { onFinish: () => void }) {
  const onFinishRef = useRef(onFinish)
  useEffect(() => {
    onFinishRef.current = onFinish
  }, [onFinish])
  const [reducido] = useState(movimientoReducido)
  const [dibujado, setDibujado] = useState(reducido)

  useEffect(() => {
    marcarCarga(true)
    return () => marcarCarga(false)
  }, [])

  useEffect(() => {
    if (!dibujado) return
    const t = window.setTimeout(() => onFinishRef.current(), PAUSA_COMPLETO_MS)
    return () => window.clearTimeout(t)
  }, [dibujado])

  return (
    <div className="dml dml-splash" data-fase="dibujo" role="status" aria-live="polite">
      <div className="dml-luz" aria-hidden="true" />
      <div className="dml-logo"><LogoTrazado dibujar={!reducido} onCompleto={() => setDibujado(true)} /></div>
      <span className="sr-only">Cargando DeereMax…</span>
    </div>
  )
}

/** Cierre de la carga: con la app ya montada debajo, el logotipo se aleja y se difumina. */
export function SalidaCarga() {
  const [visible, setVisible] = useState(() => vieneDeLaCarga() && !movimientoReducido())
  useEffect(() => {
    if (!visible) return
    const t = window.setTimeout(() => setVisible(false), 900)
    return () => window.clearTimeout(t)
  }, [visible])
  if (!visible) return null
  return (
    <div className="dml dml-splash dml-salida" data-fase="dibujo" aria-hidden="true" onAnimationEnd={(e) => e.target === e.currentTarget && setVisible(false)}>
      <div className="dml-luz" />
      <div className="dml-logo"><LogoTrazado dibujar={false} /></div>
    </div>
  )
}
