import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { LogoDifuminado, LogoTrazado } from './MarcaDeereMax'
import { PAUSA_COMPLETO_MS, movimientoReducido, vieneDeLaCarga } from './introAcceso'
import { ThemeToggle } from '../ThemeToggle'
import './acceso.css'

type Props = {
  vista?: string
  onVolver?: () => void
  children: ReactNode
  titulo: string
  detalle?: string
}

/**
 * Estructura de las pantallas de acceso: el logotipo se dibuja en el centro, crece y se
 * difumina detrás de una tarjeta de vidrio.
 */
export function AccesoVidrio({ vista = 'login', onVolver, children, titulo, detalle }: Props) {
  const [dibujar] = useState(() => !movimientoReducido() && !vieneDeLaCarga())
  const [fase, setFase] = useState<'dibujo' | 'lista'>(() => (movimientoReducido() ? 'lista' : 'dibujo'))
  const raizRef = useRef<HTMLElement>(null)
  const hojaRef = useRef<HTMLElement>(null)

  const [dibujado, setDibujado] = useState(!dibujar)

  useEffect(() => {
    if (!dibujado) return
    const t = window.setTimeout(() => setFase('lista'), dibujar ? PAUSA_COMPLETO_MS : 60)
    return () => window.clearTimeout(t)
  }, [dibujado, dibujar])

  // En el celular el logotipo se centra en el espacio que deja libre la tarjeta.
  useLayoutEffect(() => {
    const hoja = hojaRef.current
    if (!hoja) return
    const medir = () => raizRef.current?.style.setProperty('--dml-hoja-h', `${hoja.offsetHeight}px`)
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(hoja)
    return () => ro.disconnect()
  }, [])

  return (
    <main ref={raizRef} className="dml" data-fase={fase} data-vista={vista}>
      <div className="dml-luz" aria-hidden="true" />
      <div className="dml-logo-fondo" aria-hidden="true"><LogoDifuminado /></div>
      <div className="dml-logo"><LogoTrazado dibujar={dibujar} onCompleto={() => setDibujado(true)} /></div>

      {onVolver && (
        <button type="button" className="dml-pastilla dml-volver" onClick={onVolver} tabIndex={vista !== 'login' ? 0 : -1} aria-hidden={vista === 'login'}>
          <ArrowLeft size={16} aria-hidden="true" /> Volver
        </button>
      )}
      <div className="dml-tema">
        <ThemeToggle className="dml-pastilla" />
      </div>

      <section ref={hojaRef} className="dml-hoja" aria-labelledby="dml-titulo">
        <header className="dml-cabecera" key={vista}>
          <h1 id="dml-titulo">{titulo}</h1>
          {detalle && <p>{detalle}</p>}
        </header>
        {children}
      </section>

      <p className="dml-pie">© {new Date().getFullYear()} DeereMax · Choluteca, Honduras</p>
    </main>
  )
}
