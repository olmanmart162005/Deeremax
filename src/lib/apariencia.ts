/**
 * Color de acento de la interfaz (misma lógica que la sección Apariencia de REGA).
 * De un color HEX se derivan, en OKLCH, todos los tokens de marca: botones, menú activo,
 * gráficos, tarjeta destacada y la luz del fondo, con contraste AA garantizado.
 * La preferencia se guarda en este dispositivo (no toca la base de datos).
 * El inicio de sesión, los reportes y los PDF conservan siempre la marca verde original.
 */
export const COLOR_PREDETERMINADO = '#1F7A2E'
export const COLORES = [
  ['Verde DeereMax', COLOR_PREDETERMINADO],
  ['Bosque', '#0F5132'],
  ['Azul', '#0B5CAD'],
  ['Celeste', '#0EA5E9'],
  ['Turquesa', '#0D9C93'],
  ['Morado', '#7C3AED'],
  ['Rojo', '#D92D3A'],
  ['Naranja', '#EA6A12'],
  ['Amarillo', '#F2B705'],
  ['Rosa', '#DB2777'],
  ['Gris', '#64748B'],
  ['Negro', '#1C1F24'],
] as const

const CLAVE_COLOR = 'deeremax_color_acento'

type Lch = [l: number, c: number, h: number]
const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const gam = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)
const rgbLineal = (hex: string) => [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255))

export const esHex = (v: string) => /^#[0-9a-f]{6}$/i.test(v)

export function aLch(hex: string): Lch {
  const [r, g, b] = rgbLineal(hex)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360]
}

/** LCH → HEX; si el color no cabe en sRGB baja la croma hasta que quepa. */
export function deLch([L, C, H]: Lch): string {
  L = Math.min(1, Math.max(0, L))
  for (let c = Math.max(0, C); ; c -= 0.004) {
    const a = Math.max(0, c) * Math.cos((H * Math.PI) / 180)
    const b = Math.max(0, c) * Math.sin((H * Math.PI) / 180)
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
    const out = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ]
    if (c <= 0 || out.every((v) => v >= -0.0005 && v <= 1.0005)) {
      return '#' + out.map((v) => Math.round(gam(Math.min(1, Math.max(0, v))) * 255).toString(16).padStart(2, '0')).join('')
    }
  }
}

export function contraste(a: string, b: string) {
  const y = (h: string) => {
    const [r, g, bl] = rgbLineal(h)
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [p, q] = [y(a), y(b)].sort((m, n) => n - m)
  return (p + 0.05) / (q + 0.05)
}

/** Mueve la luminosidad hasta alcanzar el contraste pedido contra el fondo. */
function legible(color: Lch, fondo: string, minimo: number, dir: 1 | -1): string {
  let [l] = color
  const [, c, h] = color
  for (let i = 0; i < 60; i++) {
    const hex = deLch([l, c, h])
    if (contraste(hex, fondo) >= minimo) return hex
    l += 0.015 * dir
  }
  return dir > 0 ? '#ffffff' : '#111418'
}

const rgba = (hex: string, alfa: number) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return `rgba(${r}, ${g}, ${b}, ${alfa})`
}

/** Tokens CSS de DeereMax derivados del color elegido. */
export function construirTokens(color: string, oscuro: boolean): Record<string, string> {
  const base = esHex(color) ? color : COLOR_PREDETERMINADO
  const [l, c, h] = aLch(base)
  const t = (L: number, k = 1) => deLch([L, c * k, h])
  const n = (L: number, k = 1) => deLch([L, Math.min(c, 0.1) * 0.09 * k, h])

  // El botón conserva el color elegido salvo que se pierda contra el fondo.
  let primarioL = oscuro ? Math.max(l, c < 0.04 ? 0.8 : 0.56) : Math.min(l, 0.6)
  let primario = primarioL === l ? base : deLch([primarioL, c, h])
  // Texto blanco sobre el botón con contraste AA.
  while (contraste(primario, '#ffffff') < 4.5 && primarioL > 0.2) {
    primarioL -= 0.01
    primario = deLch([primarioL, c, h])
  }
  const fondoApp = oscuro ? n(0.13, 1.4) : n(0.962, 1.1)
  const texto = legible([oscuro ? Math.max(l, 0.78) : Math.min(l, 0.5), c, h], oscuro ? '#1b2a22' : '#f4f6f2', 4.6, oscuro ? 1 : -1)

  return {
    '--brand': primario,
    '--brand-hover': deLch([primarioL - 0.05, c, h]),
    '--brand-text': texto,
    '--brand-soft': rgba(t(oscuro ? 0.72 : 0.6), oscuro ? 0.13 : 0.12),
    '--brand-ring': rgba(t(oscuro ? 0.75 : 0.6), 0.3),
    '--dm-verde': t(Math.min(Math.max(l, 0.5), 0.62)),
    '--dm-verde-oscuro': t(0.4),
    '--dm-verde-profundo': t(0.28, 0.85),
    '--sidebar-active-bg': rgba(t(oscuro ? 0.72 : 0.6), oscuro ? 0.13 : 0.13),
    '--sidebar-active-text': oscuro ? '#ecf3ec' : t(0.36),
    '--chart-1': oscuro ? t(Math.max(0.66, Math.min(l, 0.76))) : t(Math.min(Math.max(l, 0.48), 0.62)),
    '--surface-app': fondoApp,
    '--tono-superficie': n(0.3, 1.6),
    '--brillo-1': rgba(t(oscuro ? 0.5 : 0.75, 0.9), oscuro ? 0.3 : 0.32),
    '--brillo-2': rgba(t(oscuro ? 0.45 : 0.62), oscuro ? 0.26 : 0.2),
    '--fondo-claro-1': n(0.975, 1.2),
    '--fondo-claro-2': n(0.945, 1.4),
    '--fondo-oscuro-1': n(0.16, 1.6),
    '--fondo-oscuro-2': n(0.12, 1.4),
  }
}

const NOMBRES_TOKENS = Object.keys(construirTokens(COLOR_PREDETERMINADO, false))

export const leerColorAcento = (): string => {
  try {
    const v = localStorage.getItem(CLAVE_COLOR)
    return v && esHex(v) ? v.toUpperCase() : COLOR_PREDETERMINADO
  } catch {
    return COLOR_PREDETERMINADO
  }
}

/** Aplica un color (o quita los tokens si es el verde original: así se usa el diseño tal cual). */
export function aplicarColorAcento(color: string, oscuro: boolean) {
  const root = document.documentElement
  if (!esHex(color) || color.toUpperCase() === COLOR_PREDETERMINADO) {
    for (const k of NOMBRES_TOKENS) root.style.removeProperty(k)
    root.dataset.acento = 'original'
    return
  }
  for (const [k, v] of Object.entries(construirTokens(color, oscuro))) root.style.setProperty(k, v)
  root.dataset.acento = 'personalizado'
}

export function guardarColorAcento(color: string) {
  try {
    if (color.toUpperCase() === COLOR_PREDETERMINADO) localStorage.removeItem(CLAVE_COLOR)
    else localStorage.setItem(CLAVE_COLOR, color.toUpperCase())
  } catch {
    // almacenamiento no disponible
  }
  window.dispatchEvent(new CustomEvent('deeremax:color', { detail: color.toUpperCase() }))
}
