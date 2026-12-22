import { useEffect, useMemo, useState } from 'react'
import { BarChart3, Check, ClipboardList, Home, Landmark, Monitor, Moon, RotateCcw, Settings, Sun, Timer, Users } from 'lucide-react'
import { aplicarTema, guardarPreferenciaTema, leerPreferenciaTema, resolverTema, type ModoTema } from '../../lib/tema'
import { COLOR_PREDETERMINADO, COLORES, construirTokens, esHex, guardarColorAcento, leerColorAcento } from '../../lib/apariencia'
import { guardarPreferenciaRecordar, obtenerPreferenciaRecordar } from '../../lib/supabase'
import { HuellaDispositivos } from '../HuellaDispositivos'
import { IsotipoDeereMax } from '../auth/MarcaDeereMax'
import { BUILD_APP, VERSION_APP } from '../../lib/version'

const MODOS: Array<{ valor: ModoTema; titulo: string; icono: typeof Sun }> = [
  { valor: 'light', titulo: 'Claro', icono: Sun },
  { valor: 'dark', titulo: 'Oscuro', icono: Moon },
  { valor: 'auto', titulo: 'Automático', icono: Monitor },
]

type Apariencia = { modo: ModoTema; color: string }

/** Texto oscuro sobre colores claros (amarillo, celeste) en la muestra seleccionada. */
const checkOscuro = (hex: string) => ['#F2B705', '#0EA5E9'].includes(hex.toUpperCase())

/** Preferencias personales (se guardan en este dispositivo). Apariencia igual que en REGA. */
export function Configuracion({
  onGuardado,
  onError,
  esAdmin,
  onRegistrarAuditoria,
}: {
  onGuardado: (msg: string) => void
  onError: (msg: string) => void
  esAdmin: boolean
  onRegistrarAuditoria: (accion: string, descripcion: string) => Promise<void>
}) {
  const leerGuardado = (): Apariencia => ({ modo: leerPreferenciaTema(), color: leerColorAcento() })
  const [guardado, setGuardado] = useState<Apariencia>(leerGuardado)
  const [a, setA] = useState<Apariencia>(guardado)
  const [hex, setHex] = useState(guardado.color)
  const [recordar, setRecordar] = useState(obtenerPreferenciaRecordar)

  // Si el tema cambia desde el botón del encabezado, se sincroniza aquí.
  useEffect(() => {
    const sync = (e: Event) => {
      const modo = (e as CustomEvent<ModoTema>).detail
      setGuardado((g) => ({ ...g, modo }))
      setA((x) => ({ ...x, modo }))
    }
    window.addEventListener('deeremax:tema', sync)
    return () => window.removeEventListener('deeremax:tema', sync)
  }, [])

  // Salir sin guardar restaura la apariencia guardada.
  useEffect(() => () => aplicarTema(leerPreferenciaTema(), leerColorAcento()), [])

  const sucio = a.modo !== guardado.modo || a.color.toUpperCase() !== guardado.color.toUpperCase()
  const enUsoPreset = COLORES.some(([, c]) => c.toUpperCase() === a.color.toUpperCase())
  const oscuro = resolverTema(a.modo) === 'dark'
  const tokens = useMemo(() => construirTokens(a.color, oscuro) as React.CSSProperties, [a.color, oscuro])

  const actualizar = (x: Partial<Apariencia>) => {
    const n = { ...a, ...x }
    setA(n)
    if (x.color) setHex(x.color)
    aplicarTema(n.modo, n.color) // vista previa en vivo, sin guardar
  }

  const guardar = (n: Apariencia = a) => {
    guardarColorAcento(n.color)
    guardarPreferenciaTema(n.modo)
    aplicarTema(n.modo, n.color)
    setGuardado(n)
    setA(n)
    setHex(n.color)
    onGuardado('Apariencia guardada en este dispositivo.')
  }

  const descartar = () => {
    setA(guardado)
    setHex(guardado.color)
    aplicarTema(guardado.modo, guardado.color)
  }

  return (
    <section className="dm-vista" aria-labelledby="titulo-config">
      <header className="dm-vista-cabecera">
        <div>
          <h1 id="titulo-config"><Settings size={20} aria-hidden="true" /> Configuración</h1>
          <p>Huella, apariencia y sesión de este dispositivo.</p>
        </div>
      </header>

      <HuellaDispositivos
        className="dm-panel"
        esAdmin={esAdmin}
        onNotificarExito={onGuardado}
        onNotificarError={onError}
        onRegistrarAuditoria={onRegistrarAuditoria}
      />

      <div className="dm-apariencia">
        <article className="dm-panel">
          <header className="dm-panel-cabecera">
            <div><h2>Apariencia</h2><p>Solo cambia tu vista. Cada persona guarda la suya en su dispositivo.</p></div>
          </header>

          <fieldset className="dm-ap-grupo">
            <legend>Modo</legend>
            <div role="radiogroup" aria-label="Modo de la interfaz" className="dm-ap-modos">
              {MODOS.map(({ valor, titulo, icono: Icono }) => (
                <button
                  key={valor}
                  type="button"
                  role="radio"
                  aria-checked={a.modo === valor}
                  className={`dm-ap-modo ${a.modo === valor ? 'activo' : ''}`}
                  onClick={() => actualizar({ modo: valor })}
                >
                  <Icono size={21} aria-hidden="true" />
                  {titulo}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="dm-ap-grupo">
            <legend>Color</legend>
            <div role="radiogroup" aria-label="Color de la interfaz" className="dm-ap-colores">
              {COLORES.map(([nombre, c]) => {
                const activo = c.toUpperCase() === a.color.toUpperCase()
                return (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={activo}
                    className={`dm-ap-color ${activo ? 'activo' : ''}`}
                    onClick={() => actualizar({ color: c })}
                  >
                    <span className="dm-ap-muestra" style={{ background: c }}>
                      {activo && <Check size={20} aria-hidden="true" style={{ color: checkOscuro(c) ? '#111' : '#fff' }} />}
                    </span>
                    <span className="dm-ap-nombre">{nombre}</span>
                  </button>
                )
              })}
            </div>
          </fieldset>

          <div className="dm-ap-grupo">
            <p className="dm-ap-titulo">
              Color personalizado {!enUsoPreset && <span className="dm-chip dm-chip-ok">En uso</span>}
            </p>
            <div className="dm-ap-personalizado">
              <input
                type="color"
                aria-label="Elegir cualquier color"
                value={esHex(a.color) ? a.color : COLOR_PREDETERMINADO}
                onChange={(e) => actualizar({ color: e.target.value.toUpperCase() })}
              />
              <label className="dm-ap-hex">
                <span className="sr-only">Código HEX</span>
                <input
                  value={hex}
                  maxLength={7}
                  spellCheck={false}
                  placeholder="#1F7A2E"
                  aria-invalid={!esHex(hex) || undefined}
                  onChange={(e) => {
                    let v = e.target.value.trim()
                    if (v && !v.startsWith('#')) v = '#' + v
                    setHex(v)
                    if (esHex(v)) actualizar({ color: v.toUpperCase() })
                  }}
                />
                {hex && !esHex(hex) && <small className="error-text">Formato: #1F7A2E</small>}
              </label>
            </div>
          </div>

          <div className="dm-ap-acciones">
            <button type="button" onClick={() => guardar()} disabled={!sucio}>Guardar preferencias</button>
            {sucio && <button type="button" className="ghost" onClick={descartar}>Descartar</button>}
            <button type="button" className="ghost dm-ap-restablecer" onClick={() => guardar({ modo: 'auto', color: COLOR_PREDETERMINADO })}>
              <RotateCcw size={15} aria-hidden="true" /> Restablecer
            </button>
          </div>
        </article>

        <div className="dm-ap-lateral">
          <article className="dm-panel dm-ap-preview-panel">
            <header className="dm-panel-cabecera">
              <div><h2>Vista previa</h2>{sucio && <p>Todavía sin guardar</p>}</div>
            </header>
            <div className={`dm-ap-preview ${oscuro ? 'oscuro' : ''}`} style={tokens} aria-hidden="true">
              <div className="dm-ap-preview-menu">
                <div className="dm-ap-preview-marca"><IsotipoDeereMax /> <b>DeereMax</b></div>
                {([['Inicio', Home], ['Productores', Users], ['Captura', ClipboardList], ['Cuentas', Landmark]] as const).map(([t, I], i) => (
                  <div key={t} className={`dm-ap-preview-item ${i === 1 ? 'activo' : ''}`}><I size={13} />{t}</div>
                ))}
              </div>
              <div className="dm-ap-preview-cuerpo">
                <div className="dm-ap-preview-kpi">
                  <small>Producción de la semana</small>
                  <strong>5,116 <em>cajas</em></strong>
                  <div className="dm-ap-preview-barras">
                    {[45, 70, 55, 90, 65].map((h, i) => (
                      <span key={i} style={{ height: `${h}%`, background: i % 2 ? 'var(--chart-2, #e8bd2c)' : 'var(--chart-1)' }} />
                    ))}
                  </div>
                </div>
                <div className="dm-ap-preview-botones">
                  <span className="primario">Guardar</span>
                  <span className="secundario">Cancelar</span>
                </div>
                <div className="dm-ap-preview-campo">Campo activo</div>
                <div className="dm-ap-preview-chips"><span>Activo</span><span><BarChart3 size={11} /> Bueno</span></div>
              </div>
            </div>
          </article>
          <article className="dm-panel dm-ap-nota">
            <IsotipoDeereMax />
            <p>El inicio de sesión, los reportes, PDF y comprobantes siempre llevan la marca verde original de DeereMax, sin importar el color que elijas.</p>
          </article>
        </div>
      </div>

      <article className="dm-panel">
        <header className="dm-panel-cabecera"><div><h2>Sesión</h2></div></header>
        <ul className="dm-ajustes">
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

      <p className="dm-version-app">
        DeereMax · versión <b>{VERSION_APP}</b> · compilada el {new Date(BUILD_APP).toLocaleDateString('es-HN', { day: 'numeric', month: 'short', year: 'numeric' })}
      </p>
    </section>
  )
}
