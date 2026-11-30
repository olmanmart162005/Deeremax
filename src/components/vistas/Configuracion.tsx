import { useEffect, useState } from 'react'
import { Monitor, Moon, Settings, Snowflake, Sun, Timer } from 'lucide-react'
import { guardarPreferenciaTema, leerPreferenciaTema, type ModoTema } from '../../lib/tema'
import { usePreferenciaNieve, TEMPORADAS_NAVIDAD } from '../../lib/temporada'
import { guardarPreferenciaRecordar, obtenerPreferenciaRecordar } from '../../lib/supabase'

const TEMAS: Array<{ valor: ModoTema; titulo: string; detalle: string; icono: typeof Sun }> = [
  { valor: 'light', titulo: 'Claro', detalle: 'Fondo blanco cálido, ideal con buena iluminación.', icono: Sun },
  { valor: 'dark', titulo: 'Oscuro', detalle: 'Grafito verde profundo, cómodo en interiores.', icono: Moon },
  { valor: 'auto', titulo: 'Automático', detalle: 'Sigue la configuración de tu dispositivo.', icono: Monitor },
]

/** Preferencias personales reales (se guardan en este dispositivo). */
export function Configuracion({ onGuardado }: { onGuardado: (msg: string) => void }) {
  const [tema, setTema] = useState<ModoTema>(leerPreferenciaTema)
  const [nieve, setNieve] = usePreferenciaNieve()
  const [recordar, setRecordar] = useState(obtenerPreferenciaRecordar)

  useEffect(() => {
    const sync = (e: Event) => setTema((e as CustomEvent<ModoTema>).detail)
    window.addEventListener('deeremax:tema', sync)
    return () => window.removeEventListener('deeremax:tema', sync)
  }, [])

  return (
    <section className="dm-vista" aria-labelledby="titulo-config">
      <header className="dm-vista-cabecera">
        <div>
          <h1 id="titulo-config"><Settings size={20} aria-hidden="true" /> Configuración</h1>
          <p>Preferencias de apariencia y sesión de este dispositivo.</p>
        </div>
      </header>

      <article className="dm-panel">
        <header className="dm-panel-cabecera"><div><h2>Apariencia</h2><p>El cambio se aplica al instante y se recuerda.</p></div></header>
        <div className="dm-opciones-tema" role="radiogroup" aria-label="Tema de la interfaz">
          {TEMAS.map(({ valor, titulo, detalle, icono: Icono }) => (
            <button
              key={valor}
              type="button"
              role="radio"
              aria-checked={tema === valor}
              className={`dm-opcion-tema ${tema === valor ? 'activo' : ''}`}
              onClick={() => {
                setTema(valor)
                guardarPreferenciaTema(valor)
                onGuardado(`Tema ${titulo.toLowerCase()} aplicado.`)
              }}
            >
              <span className={`dm-muestra-tema dm-muestra-${valor}`} aria-hidden="true"><Icono size={18} /></span>
              <strong>{titulo}</strong>
              <small>{detalle}</small>
            </button>
          ))}
        </div>
      </article>

      <article className="dm-panel">
        <header className="dm-panel-cabecera"><div><h2>Preferencias</h2></div></header>
        <ul className="dm-ajustes">
          <li>
            <span className="dm-ajuste-icono" aria-hidden="true"><Snowflake size={18} /></span>
            <div>
              <strong>Efecto de nieve en temporada</strong>
              <small>
                Animación muy ligera, solo en el inicio y el login, del {TEMPORADAS_NAVIDAD[0].inicio} al {TEMPORADAS_NAVIDAD[0].fin}.
                Se desactiva sola si el dispositivo pide reducir el movimiento.
              </small>
            </div>
            <label className="dm-switch">
              <input type="checkbox" checked={nieve} onChange={(e) => { setNieve(e.target.checked); onGuardado(e.target.checked ? 'Nieve activada.' : 'Nieve desactivada.') }} />
              <span aria-hidden="true" />
              <span className="sr-only">Efecto de nieve</span>
            </label>
          </li>
          <li>
            <span className="dm-ajuste-icono" aria-hidden="true"><Timer size={18} /></span>
            <div>
              <strong>Recordar la sesión en este dispositivo</strong>
              <small>Si lo desactivas, la sesión se cerrará al cerrar el navegador (aplica desde el próximo inicio de sesión).</small>
            </div>
            <label className="dm-switch">
              <input type="checkbox" checked={recordar} onChange={(e) => { setRecordar(e.target.checked); guardarPreferenciaRecordar(e.target.checked); onGuardado('Preferencia de sesión guardada.') }} />
              <span aria-hidden="true" />
              <span className="sr-only">Recordar sesión</span>
            </label>
          </li>
        </ul>
      </article>
    </section>
  )
}
