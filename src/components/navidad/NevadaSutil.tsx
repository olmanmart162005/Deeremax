import { useEffect, useRef } from 'react'
import { prefiereMovimientoReducido } from '../../lib/temporada'

/**
 * Nieve muy discreta sobre un <canvas> fijo:
 *  - pointer-events: none -> nunca bloquea botones ni interacciones;
 *  - pocas partículas (máx. 36), ~30 fps, DPR limitado a 1.5;
 *  - se pausa con la pestaña oculta y no se dibuja con prefers-reduced-motion.
 */
export function NevadaSutil() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    if (prefiereMovimientoReducido()) return
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
    let ancho = 0
    let alto = 0
    let raf = 0
    let ultimo = 0

    type Copo = { x: number; y: number; r: number; vy: number; vx: number; fase: number; a: number }
    let copos: Copo[] = []

    const crear = (): Copo => ({
      x: Math.random() * ancho,
      y: Math.random() * -alto,
      r: 0.8 + Math.random() * 1.8,
      vy: 0.25 + Math.random() * 0.45,
      vx: -0.15 + Math.random() * 0.3,
      fase: Math.random() * Math.PI * 2,
      a: 0.35 + Math.random() * 0.4,
    })

    const redimensionar = () => {
      ancho = window.innerWidth
      alto = window.innerHeight
      canvas.width = Math.floor(ancho * dpr)
      canvas.height = Math.floor(alto * dpr)
      canvas.style.width = `${ancho}px`
      canvas.style.height = `${alto}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const cantidad = Math.min(36, Math.round(ancho / 42))
      copos = Array.from({ length: cantidad }, () => {
        const c = crear()
        c.y = Math.random() * alto
        return c
      })
    }

    const dibujar = (t: number) => {
      raf = requestAnimationFrame(dibujar)
      if (t - ultimo < 33) return
      ultimo = t
      const oscuro = document.documentElement.classList.contains('dark')
      ctx.clearRect(0, 0, ancho, alto)
      for (const c of copos) {
        c.fase += 0.01
        c.y += c.vy
        c.x += c.vx + Math.sin(c.fase) * 0.2
        if (c.y > alto + 4) Object.assign(c, crear(), { y: -4 })
        if (c.x < -4) c.x = ancho + 4
        if (c.x > ancho + 4) c.x = -4
        ctx.beginPath()
        ctx.fillStyle = oscuro ? `rgba(255,255,255,${c.a})` : `rgba(148,163,184,${c.a * 0.75})`
        ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    const visibilidad = () => {
      cancelAnimationFrame(raf)
      if (!document.hidden) raf = requestAnimationFrame(dibujar)
    }

    redimensionar()
    raf = requestAnimationFrame(dibujar)
    window.addEventListener('resize', redimensionar)
    document.addEventListener('visibilitychange', visibilidad)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', redimensionar)
      document.removeEventListener('visibilitychange', visibilidad)
    }
  }, [])

  return <canvas ref={canvasRef} className="navidad-nieve" aria-hidden="true" />
}
