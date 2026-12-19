/**
 * Logotipo oficial de DeereMax, sin modificaciones, dentro de una ficha blanca tipo
 * ícono de app para que se lea igual sobre fondos claros, oscuros o de vidrio.
 */
const LOGO_OFICIAL = '/logo-deeremax.png'

export function IsotipoDeereMax({ className = '' }: { className?: string }) {
  return (
    <span className={`dm-isotipo ${className}`} aria-hidden="true">
      <img src={LOGO_OFICIAL} alt="" decoding="async" draggable={false} />
    </span>
  )
}

/** Logotipo para pantallas de acceso y carga. `animar` hace la entrada suave del logo. */
export function MarcaDeereMax({ animar = false, className = '' }: { animar?: boolean; className?: string }) {
  return (
    <span className={`dm-marca ${animar ? 'dm-marca-animada' : ''} ${className}`}>
      <span className="dm-isotipo dm-isotipo-marca">
        <img src={LOGO_OFICIAL} alt="DeereMax" decoding="async" draggable={false} />
      </span>
    </span>
  )
}
