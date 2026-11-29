import { useEffect, useRef, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { X } from 'lucide-react'

type Props = {
  abierto: boolean
  titulo: string
  descripcion?: string
  icono?: ReactNode
  onCerrar: () => void
  children: ReactNode
  acciones?: ReactNode
  ancho?: 'md' | 'lg'
}

/**
 * Panel lateral de detalle. Escritorio: se desliza desde la derecha.
 * Móvil: ocupa la altura disponible (100dvh) respetando áreas seguras.
 * Cierra con Escape, con el botón o tocando el fondo. Devuelve el foco al cerrar.
 */
export function Drawer({ abierto, titulo, descripcion, icono, onCerrar, children, acciones, ancho = 'lg' }: Props) {
  const panelRef = useRef<HTMLDivElement>(null)
  const cerrarRef = useRef(onCerrar)
  useEffect(() => {
    cerrarRef.current = onCerrar
  }, [onCerrar])

  useEffect(() => {
    if (!abierto) return
    const previo = document.activeElement as HTMLElement | null
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cerrarRef.current()
    }
    document.addEventListener('keydown', onKey)
    document.body.classList.add('drawer-abierto')
    const t = window.setTimeout(() => panelRef.current?.focus(), 30)
    return () => {
      window.clearTimeout(t)
      document.removeEventListener('keydown', onKey)
      document.body.classList.remove('drawer-abierto')
      previo?.focus?.()
    }
  }, [abierto])

  return (
    <AnimatePresence>
      {abierto && (
        <div className="dm-drawer-raiz" role="presentation">
          <motion.div
            className="dm-drawer-fondo"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onCerrar}
          />
          <motion.div
            ref={panelRef}
            className={`dm-drawer dm-drawer-${ancho}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="dm-drawer-titulo"
            tabIndex={-1}
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 40, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
          >
            <header className="dm-drawer-cabecera">
              {icono && <span className="dm-drawer-icono" aria-hidden="true">{icono}</span>}
              <div className="dm-drawer-titulos">
                <h2 id="dm-drawer-titulo">{titulo}</h2>
                {descripcion && <p>{descripcion}</p>}
              </div>
              <button type="button" className="dm-icon-btn" onClick={onCerrar} aria-label="Cerrar panel">
                <X size={18} />
              </button>
            </header>
            <div className="dm-drawer-cuerpo">{children}</div>
            {acciones && <footer className="dm-drawer-pie">{acciones}</footer>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
