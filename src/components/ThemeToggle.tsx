import React, { useEffect, useState } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'
import { guardarPreferenciaTema, leerPreferenciaTema, type ModoTema } from '../lib/tema'

const SIGUIENTE: Record<ModoTema, ModoTema> = { light: 'dark', dark: 'auto', auto: 'light' }
const ETIQUETA: Record<ModoTema, string> = { light: 'Claro', dark: 'Oscuro', auto: 'Automático' }

export const ThemeToggle: React.FC<{ className?: string }> = ({ className = '' }) => {
  const [tema, setTema] = useState<ModoTema>(leerPreferenciaTema)

  useEffect(() => {
    const sync = (e: Event) => setTema((e as CustomEvent<ModoTema>).detail)
    window.addEventListener('deeremax:tema', sync)
    return () => window.removeEventListener('deeremax:tema', sync)
  }, [])

  const alternar = () => {
    const siguiente = SIGUIENTE[tema]
    setTema(siguiente)
    guardarPreferenciaTema(siguiente)
  }

  const Icono = tema === 'dark' ? Moon : tema === 'light' ? Sun : Monitor

  return (
    <button
      type="button"
      className={`theme-toggle-btn ghost ${className}`}
      onClick={alternar}
      title={`Tema: ${ETIQUETA[tema]}. Cambiar a ${ETIQUETA[SIGUIENTE[tema]]}.`}
      aria-label={`Tema actual ${ETIQUETA[tema]}. Cambiar a ${ETIQUETA[SIGUIENTE[tema]]}`}
    >
      <Icono size={17} aria-hidden="true" />
    </button>
  )
}
