import React from 'react'
import { motion } from 'framer-motion'
import { ClipboardList, FileText, Home, Menu, Plus, Users } from 'lucide-react'

type VistaNav = 'inicio' | 'productores' | 'captura' | 'reportes' | 'auditoria'

export interface BottomNavigationProps {
  vistaActual: string
  onCambiarVista: (vista: VistaNav) => void
  onAbrirMenu: () => void
  esSupervisor?: boolean
  puedeVerAuditoria?: boolean
}

/** Navegación inferior móvil. Respeta el área segura inferior (env(safe-area-inset-bottom)). */
export const BottomNavigation: React.FC<BottomNavigationProps> = ({
  vistaActual,
  onCambiarVista,
  onAbrirMenu,
  esSupervisor,
  puedeVerAuditoria,
}) => {
  const navItems: Array<{ id: VistaNav; label: string; icon: typeof Home }> = [
    { id: 'inicio', label: 'Inicio', icon: Home },
    { id: 'productores', label: 'Productores', icon: Users },
    ...(!esSupervisor ? [{ id: 'captura' as const, label: 'Captura', icon: Plus }] : []),
    { id: 'reportes', label: 'Reportes', icon: FileText },
    ...(esSupervisor && puedeVerAuditoria ? [{ id: 'auditoria' as const, label: 'Actividad', icon: ClipboardList }] : []),
  ]

  return (
    <nav className="bottom-navigation-bar print-hidden" aria-label="Navegación principal móvil">
      <div className="bottom-nav-container">
        {navItems.map((item) => {
          const Icon = item.icon
          const activo = vistaActual === item.id
          return (
            <button
              key={item.id}
              type="button"
              className={`bottom-nav-item ${activo ? 'activo' : ''}`}
              aria-current={activo ? 'page' : undefined}
              onClick={() => onCambiarVista(item.id)}
            >
              <div className="bottom-nav-icon-wrapper">
                <Icon size={20} aria-hidden="true" />
                {activo && (
                  <motion.div
                    className="bottom-nav-indicator"
                    layoutId="bottomNavIndicator"
                    transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                  />
                )}
              </div>
              <span className="bottom-nav-label">{item.label}</span>
            </button>
          )
        })}
        <button type="button" className="bottom-nav-item" onClick={onAbrirMenu} aria-label="Abrir menú completo">
          <div className="bottom-nav-icon-wrapper">
            <Menu size={20} aria-hidden="true" />
          </div>
          <span className="bottom-nav-label">Más</span>
        </button>
      </div>
    </nav>
  )
}
