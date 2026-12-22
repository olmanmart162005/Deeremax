/**
 * Logotipo oficial de DeereMax, sin modificaciones, dentro de una ficha blanca tipo
 * ícono de app para que se lea igual sobre fondos claros, oscuros o de vidrio.
 */
const LOGO_OFICIAL = '/logo-deeremax.png'
/** El mismo logotipo sin el fondo blanco (scripts/generar-logo-transparente.py). */
const LOGO_SIN_FONDO = '/logo-deeremax-transparente.webp'

export function IsotipoDeereMax({ className = '' }: { className?: string }) {
  return (
    <span className={`dm-isotipo ${className}`} aria-hidden="true">
      <img src={LOGO_OFICIAL} alt="" decoding="async" draggable={false} />
    </span>
  )
}

/** Recorrido de cada pieza sobre el logotipo: trazo, grosor, inicio (ms) y duración (ms). */
const TRAZOS: Array<[string, number, number, number]> = [
  ['M82 214 C 104 122 188 28 396 92', 96, 60, 720], // arco verde superior
  ['M400 380 C 300 470 150 470 82 294', 104, 180, 760], // arco verde inferior
  ['M160 142 C 250 66 396 82 414 214', 84, 420, 640], // arco amarillo superior
  ['M418 294 C 400 380 270 440 166 352', 84, 520, 640], // arco amarillo inferior
  ['M6 252 H 506', 100, 800, 700], // DeereMax
]

/**
 * El logotipo se dibuja por trazos: una máscara revela la imagen oficial, que nunca se redibuja.
 * `dibujar={false}` lo muestra completo.
 */
export function LogoTrazado({ dibujar = true }: { dibujar?: boolean }) {
  if (!dibujar) return <img src={LOGO_SIN_FONDO} width={512} height={512} alt="DeereMax" draggable={false} />
  return (
    <svg className="dml-trazado" viewBox="0 0 512 512" role="img" aria-label="DeereMax">
      <defs>
        {/* Los trazos de los arcos no revelan la franja del nombre */}
        <clipPath id="dml-arcos"><rect width="512" height="203" /><rect y="304" width="512" height="208" /></clipPath>
        <mask id="dml-mascara" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512">
          {TRAZOS.map(([d, grosor, inicio, duracion], i) => (
            <g key={d} clipPath={i < 4 ? 'url(#dml-arcos)' : undefined}>
              <path d={d} pathLength={1} strokeWidth={grosor} style={{ animationDelay: `${inicio}ms`, animationDuration: `${duracion}ms` }} />
            </g>
          ))}
          <rect width="512" height="512" fill="#fff" />
        </mask>
      </defs>
      <image href={LOGO_SIN_FONDO} width="512" height="512" mask="url(#dml-mascara)" />
    </svg>
  )
}

/** Logotipo grande y difuminado que queda de fondo detrás del vidrio. */
export function LogoDifuminado() {
  return <img src={LOGO_SIN_FONDO} width={512} height={512} alt="" aria-hidden="true" draggable={false} />
}
