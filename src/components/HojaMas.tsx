import { useEffect, type ComponentType } from 'react'
import { Activity, ChevronRight, ClipboardList, Crown, FileText, History, Landmark, LayoutDashboard, LogOut, Settings, ShieldCheck, Users, type LucideProps } from 'lucide-react'
import { Avatar } from './Avatar'
import { VERSION_APP } from '../lib/version'

type Destino = 'inicio' | 'productores' | 'cuentas' | 'captura' | 'reportes' | 'historial' | 'auditoria' | 'usuarios' | 'seguridad' | 'configuracion'
type Item = { vista: Destino; texto: string; icono: ComponentType<LucideProps>; color: string; visible?: boolean }

/**
 * Hoja "Más" estilo iOS (igual que ELIXPIX): tarjeta de perfil, listas agrupadas con
 * íconos de color, botón Listo y Cerrar sesión. Solo en móvil y tablet.
 */
export function HojaMas({
  abierta,
  onCerrar,
  onIr,
  onPerfil,
  onCerrarSesion,
  nombre,
  email,
  rol,
  foto,
  vistaActual,
  puedeVerAuditoria,
  puedeAdministrar,
  puedeCapturar,
}: {
  abierta: boolean
  onCerrar: () => void
  onIr: (v: Destino) => void
  onPerfil: () => void
  onCerrarSesion: () => void
  nombre: string
  email: string
  rol: string
  foto: string | null
  vistaActual: string
  puedeVerAuditoria: boolean
  puedeAdministrar: boolean
  puedeCapturar: boolean
}) {
  useEffect(() => {
    if (!abierta) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCerrar()
    window.addEventListener('keydown', onKey)
    const previo = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previo
    }
  }, [abierta, onCerrar])

  // Todo el menú vive aquí en móvil (el menú lateral solo se usa en escritorio).
  const grupos: Array<{ titulo: string; items: Item[] }> = [
    {
      titulo: 'General',
      items: [{ vista: 'inicio', texto: 'Dashboard', icono: LayoutDashboard, color: '#1F7A2E' }],
    },
    {
      titulo: 'Operaciones',
      items: [
        { vista: 'productores', texto: 'Productores', icono: Users, color: '#30B0C7' },
        { vista: 'cuentas', texto: 'Cuentas bancarias', icono: Landmark, color: '#34C759' },
        { vista: 'captura', texto: 'Captura semanal', icono: ClipboardList, color: '#007AFF', visible: puedeCapturar },
      ],
    },
    {
      titulo: 'Análisis',
      items: [
        { vista: 'reportes', texto: 'Reportes ejecutivos', icono: FileText, color: '#AF52DE' },
        { vista: 'historial', texto: 'Historial de capturas', icono: History, color: '#FF9500' },
        { vista: 'auditoria', texto: 'Auditoría', icono: Activity, color: '#5856D6', visible: puedeVerAuditoria },
      ],
    },
    {
      titulo: 'Administración',
      items: [
        { vista: 'usuarios', texto: 'Usuarios y accesos', icono: Crown, color: '#FF2D55', visible: puedeAdministrar },
        { vista: 'seguridad', texto: 'Centro de seguridad', icono: ShieldCheck, color: '#2DB1FF' },
        { vista: 'configuracion', texto: 'Configuración', icono: Settings, color: '#8E8E93' },
      ],
    },
  ]
  const t = abierta ? 0 : -1

  return (
    <div className={`dm-hoja-mas-raiz ${abierta ? 'abierta' : ''}`} aria-hidden={!abierta}>
      <div className="dm-hoja-mas-fondo" onClick={onCerrar} />
      <section className="dm-hoja-mas" role="dialog" aria-modal="true" aria-label="Más opciones">
        <header className="dm-hoja-mas-cabecera">
          <span className="dm-hoja-mas-asa" aria-hidden="true" />
          <div>
            <h2>Más</h2>
            <button type="button" className="dm-hoja-mas-listo" onClick={onCerrar} tabIndex={t}>Listo</button>
          </div>
        </header>

        <div className="dm-hoja-mas-cuerpo">
          <button type="button" className="dm-ios-grupo dm-hoja-mas-perfil" onClick={onPerfil} tabIndex={t}>
            <Avatar src={foto} name={nombre} size="lg" type="user" />
            <span className="dm-hoja-mas-perfil-texto">
              <strong>{nombre}</strong>
              <small>{email}</small>
              <em>{rol}</em>
            </span>
            <ChevronRight size={20} className="dm-ios-chevron" aria-hidden="true" />
          </button>

          {grupos.map((g) => {
            const items = g.items.filter((i) => i.visible !== false)
            if (!items.length) return null
            return (
              <div key={g.titulo}>
                <p className="dm-ios-titulo">{g.titulo}</p>
                <ul className="dm-ios-grupo">
                  {items.map(({ vista, texto, icono: Icono, color }) => (
                    <li key={vista}>
                      <button
                        type="button"
                        className={`dm-ios-fila ${vistaActual === vista ? 'activa' : ''}`}
                        onClick={() => onIr(vista)}
                        tabIndex={t}
                        aria-current={vistaActual === vista ? 'page' : undefined}
                      >
                        <span className="dm-ios-icono" style={{ background: color }}>
                          <Icono size={18} strokeWidth={2.2} aria-hidden="true" />
                        </span>
                        <span className="dm-ios-texto">{texto}</span>
                        <ChevronRight size={20} className="dm-ios-chevron" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}

          <div className="dm-ios-grupo">
            <button type="button" className="dm-ios-salir" onClick={onCerrarSesion} tabIndex={t}>
              <LogOut size={18} aria-hidden="true" /> Cerrar sesión
            </button>
          </div>

          <p className="dm-hoja-mas-version">
            DeereMax v{VERSION_APP}
          </p>
        </div>
      </section>
    </div>
  )
}
