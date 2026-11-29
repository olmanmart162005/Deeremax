import React, { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ShieldCheck } from 'lucide-react'
import { Logo } from './Logo'

export interface SplashScreenProps {
  onFinish: () => void
  duration?: number
  /** Variante de temporada: agrega un detalle dorado sin alterar el logotipo. */
  navidad?: boolean
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onFinish, duration = 1100, navidad = false }) => {
  const [progress, setProgress] = useState(0)
  const [isVisible, setIsVisible] = useState(true)
  const onFinishRef = useRef(onFinish)
  useEffect(() => {
    onFinishRef.current = onFinish
  }, [onFinish])

  useEffect(() => {
    const timers: number[] = []
    const startTime = performance.now()

    const updateProgress = (now: number) => {
      const elapsed = now - startTime
      const currentProgress = Math.min(100, Math.floor((elapsed / duration) * 100))
      setProgress(currentProgress)

      if (elapsed >= duration) {
        timers.push(
          window.setTimeout(() => {
            setIsVisible(false)
            timers.push(window.setTimeout(() => onFinishRef.current(), 350))
          }, 120),
        )
      }
    }

    let rafId = requestAnimationFrame(function loop(now) {
      updateProgress(now)
      if (now - startTime < duration) rafId = requestAnimationFrame(loop)
    })
    return () => {
      cancelAnimationFrame(rafId)
      timers.forEach((t) => window.clearTimeout(t))
    }
  }, [duration])

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          className={`splash-screen ${navidad ? 'splash-navidad' : ''}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.02 }}
          transition={{ duration: 0.4, ease: 'easeInOut' }}
          role="status"
          aria-live="polite"
        >
          <div className="splash-background" />
          <div className="splash-glow splash-glow-top" />
          <div className="splash-glow splash-glow-bottom" />

          <motion.div
            className="splash-content"
            initial={{ scale: 0.9, opacity: 0, y: 15 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          >
            <div className="splash-logo-wrapper">
              {navidad && (
                <motion.svg
                  className="splash-estrella"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  initial={{ opacity: 0, scale: 0.4, y: 6 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ delay: 0.25, duration: 0.5, ease: 'easeOut' }}
                >
                  <path d="M12 1.8l2.6 6.6 7 .5-5.4 4.5 1.8 6.9L12 16.6l-6 3.7 1.8-6.9L2.4 8.9l7-.5z" />
                </motion.svg>
              )}
              <motion.div
                className="splash-logo-ring"
                animate={{ rotate: 360 }}
                transition={{ duration: 18, repeat: Infinity, ease: 'linear' }}
              />
              <div className="splash-logo-inner">
                <Logo alt="DeereMax" className="splash-logo-img" />
              </div>
            </div>

            <motion.div
              className="splash-brand-text"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2, duration: 0.4 }}
            >
              <h1 className="splash-title">DEEREMAX</h1>
              <p className="splash-subtitle">
                {navidad ? 'Felices fiestas · Temporada 2026' : 'Control Operativo · Gestión Empresarial'}
              </p>
            </motion.div>

            <div className="splash-progress-container">
              <div className="splash-progress-track">
                <motion.div
                  className="splash-progress-bar"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <div className="splash-security-tag">
                <ShieldCheck size={13} className="text-emerald-400" />
                <span>Conexión segura</span>
              </div>
            </div>
          </motion.div>

          <footer className="splash-footer">
            <p>© 2026 DeereMax · Soluciones que cultivan el futuro.</p>
          </footer>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
