import { useState } from 'react'
import { Snowflake, Sparkles, X } from 'lucide-react'
import { usePreferenciaNieve } from '../../lib/temporada'

/** Banner discreto del dashboard durante la temporada navideña. Se puede ocultar por sesión. */
export function BannerNavidad() {
  const [oculto, setOculto] = useState(() => {
    try {
      return sessionStorage.getItem('deeremax_banner_navidad_oculto') === '1'
    } catch {
      return false
    }
  })
  const [nieve, setNieve] = usePreferenciaNieve()

  if (oculto) return null

  return (
    <aside className="banner-navidad" role="note" aria-label="Mensaje de temporada">
      <span className="banner-navidad-icono" aria-hidden="true">
        <Sparkles size={16} />
      </span>
      <p className="banner-navidad-texto">
        <strong>Felices fiestas.</strong> Celebramos una temporada de nuevos logros junto a cada productor.
      </p>
      <div className="banner-navidad-acciones">
        <button
          type="button"
          className="banner-navidad-btn"
          onClick={() => setNieve(!nieve)}
          aria-pressed={nieve}
          title={nieve ? 'Desactivar nieve' : 'Activar nieve'}
        >
          <Snowflake size={14} aria-hidden="true" />
          <span>{nieve ? 'Nieve activada' : 'Nieve desactivada'}</span>
        </button>
        <button
          type="button"
          className="banner-navidad-cerrar"
          aria-label="Ocultar mensaje de temporada"
          onClick={() => {
            setOculto(true)
            try {
              sessionStorage.setItem('deeremax_banner_navidad_oculto', '1')
            } catch {
              // ignorar
            }
          }}
        >
          <X size={14} aria-hidden="true" />
        </button>
      </div>
    </aside>
  )
}
