import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { IsotipoDeereMax, MarcaDeereMax } from './MarcaDeereMax'
import { ThemeToggle } from '../ThemeToggle'
import './acceso.css'

const CLAVE_INTRO = 'deeremax_intro_acceso'

/** Banda diagonal (abajo-izquierda → arriba-derecha) desplazada `o` unidades hacia abajo. */
const banda = (o: number) =>
  `M-900 ${670 + o} L-40 ${210 + o} C 90 ${150 + o} 230 ${110 + o} 440 ${10 + o} L1400 ${-510 + o} L1400 1700 L-900 1700 Z`

/** Ondas en verde cálido, de bosque profundo a verde hoja, con el hilo dorado del logotipo. */
const BANDAS = [0, 118, 236, 350, 458, 474].map((o, i) => ({ d: banda(o), clave: `b${i + 1}` }))

const movimientoReducido = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

type Props = {
  vista?: string
  titulos: Record<string, { titulo: ReactNode; subtitulo?: ReactNode }>
  onVolver?: () => void
  children: ReactNode
  etiqueta: string
  /** Encabezado de la tarjeta en escritorio (en móvil el título grande cumple esa función). */
  encabezado?: { titulo: string; detalle?: string }
}

/**
 * Estructura visual de las pantallas de acceso (misma línea que Madrigales y ELIXPIX):
 * intro del isotipo, ondas diagonales, título sobre la hoja y hoja de vidrio.
 * En móvil la hoja sube desde abajo; en escritorio flota a la derecha.
 */
export function AccesoOndas({ vista = 'login', titulos, onVolver, children, etiqueta, encabezado }: Props) {
  const [fase, setFase] = useState<'intro' | 'barrido' | 'lista'>(() => (movimientoReducido() ? 'lista' : 'intro'))
  // La marca ya se dibujó en la pantalla de carga: aquí solo sube a la esquina y entran las ondas.
  const [introCompleta] = useState(() => {
    if (movimientoReducido()) return false
    try {
      return sessionStorage.getItem(CLAVE_INTRO) !== '1'
    } catch {
      return true
    }
  })
  const raizRef = useRef<HTMLElement>(null)
  const hojaRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (movimientoReducido()) return
    try {
      sessionStorage.setItem(CLAVE_INTRO, '1')
    } catch {
      // sin almacenamiento
    }
    const [a, b] = introCompleta ? [380, 1100] : [40, 420]
    const t1 = window.setTimeout(() => setFase('barrido'), a)
    const t2 = window.setTimeout(() => setFase('lista'), b)
    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
    }
  }, [introCompleta])

  // El título se coloca justo encima de la hoja; en pantallas bajas se oculta para dar espacio.
  useLayoutEffect(() => {
    const hoja = hojaRef.current
    if (!hoja) return
    const actualizar = () => {
      const raiz = raizRef.current
      if (!raiz) return
      raiz.style.setProperty('--dml-hoja-h', `${hoja.offsetHeight}px`)
      raiz.dataset.compacto = window.innerWidth < 1024 && hoja.offsetHeight > window.innerHeight - 250 ? '1' : '0'
    }
    actualizar()
    const ro = new ResizeObserver(actualizar)
    ro.observe(hoja)
    window.addEventListener('resize', actualizar)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', actualizar)
    }
  }, [])

  return (
    <main ref={raizRef} className="dml" data-fase={fase} data-vista={vista}>
      <div className="dml-ondas" aria-hidden="true">
        <svg viewBox="0 0 400 860" preserveAspectRatio="none">
          <rect x="-900" y="-40" width="1400" height="1800" style={{ fill: 'var(--dml-b0)' }} />
          {BANDAS.map((b) => (
            <g className="dml-banda" key={b.clave}>
              <path className="dml-banda-interior" d={b.d} style={{ fill: `var(--dml-${b.clave})` }} />
            </g>
          ))}
        </svg>
        <div className="dml-brillo" />
      </div>

      <div className="dml-marca">
        <MarcaDeereMax />
      </div>

      {onVolver && (
        <button type="button" className="dml-pastilla dml-volver" onClick={onVolver} tabIndex={vista !== 'login' ? 0 : -1}>
          <ArrowLeft size={16} aria-hidden="true" /> Volver
        </button>
      )}
      <div className="dml-tema">
        <ThemeToggle className="dml-pastilla" />
      </div>

      <div className="dml-hero">
        {Object.entries(titulos).map(([clave, t]) => (
          <div key={clave} className={`dml-titulo dml-titulo-${clave}`} aria-hidden={vista !== clave}>
            <h1>{t.titulo}</h1>
            {t.subtitulo && <p>{t.subtitulo}</p>}
          </div>
        ))}
      </div>

      <section ref={hojaRef} className="dml-hoja" aria-label={etiqueta}>
        <header className="dml-hoja-cabecera">
          <IsotipoDeereMax />
          <div>
            <h2>{encabezado?.titulo ?? etiqueta}</h2>
            {encabezado?.detalle && <p>{encabezado.detalle}</p>}
          </div>
        </header>
        {children}
      </section>

      <p className="dml-pie">© {new Date().getFullYear()} DeereMax · Choluteca, Honduras · Conexión cifrada</p>
    </main>
  )
}
