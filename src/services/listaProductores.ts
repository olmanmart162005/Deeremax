/**
 * Lista de productores en PDF (texto real, varias páginas si hace falta).
 * Cada trazo se dibuja en el PDF y a la vez se anota en `paginas`: la vista previa pinta esas
 * mismas anotaciones, así que lo que se ve en pantalla es exactamente lo que se descarga.
 */
import type { Productor } from '../types'
import { estaActivo } from './productores'

export type ColumnaLista = {
  clave: 'numero' | 'codigo' | 'nombre' | 'cuenta' | 'telefono' | 'sector' | 'estado'
  titulo: string
  /** Ancho relativo en el PDF. */
  peso: number
  centrada?: boolean
}

export type FilaLista = { id: string } & Record<ColumnaLista['clave'], string>

const COLUMNAS: ColumnaLista[] = [
  { clave: 'numero', titulo: 'N.º', peso: 9, centrada: true },
  { clave: 'codigo', titulo: 'Código', peso: 17, centrada: true },
  { clave: 'nombre', titulo: 'Nombre del productor', peso: 62 },
  { clave: 'cuenta', titulo: 'Número de cuenta', peso: 40 },
  { clave: 'telefono', titulo: 'Teléfono', peso: 24 },
  { clave: 'sector', titulo: 'Sector', peso: 26 },
  { clave: 'estado', titulo: 'Estado', peso: 18, centrada: true },
]

/** El número de cuenta se guarda en la columna existente `finca` (ver CuentasBancarias.tsx). */
export const construirLista = (productores: Productor[]): { columnas: ColumnaLista[]; filas: FilaLista[] } => {
  const filas = productores.map((p, i) => ({
    id: p.id,
    numero: String(i + 1),
    codigo: p.codigo?.trim() || '—',
    nombre: p.nombre,
    cuenta: p.finca?.trim() || 'Sin registrar',
    telefono: p.telefono?.trim() || '—',
    sector: p.sector?.trim() || '—',
    estado: estaActivo(p) ? 'Activo' : 'Inactivo',
  }))
  // Teléfono y sector son opcionales: si nadie los tiene, no se imprime una columna vacía.
  const columnas = COLUMNAS.filter(
    (c) => (c.clave !== 'telefono' && c.clave !== 'sector') || filas.some((f) => f[c.clave] !== '—'),
  )
  return { columnas, filas }
}

const cargarLogo = async (): Promise<Uint8Array | null> => {
  try {
    const r = await fetch('/logoDeereMax.jpeg')
    return r.ok ? new Uint8Array(await r.arrayBuffer()) : null
  } catch {
    return null
  }
}

type Rgb = [number, number, number]

/** Trazo de la hoja, en milímetros. */
export type Trazo =
  | { tipo: 'caja'; x: number; y: number; ancho: number; alto: number; relleno?: string; borde?: string }
  | { tipo: 'texto'; x: number; y: number; lineas: string[]; interlineado: number; cuerpo: number; negrita: boolean; color: string; ancla: 'start' | 'middle' | 'end' }
  | { tipo: 'logo'; x: number; y: number; ancho: number; alto: number }

export type ListaPdf = { archivo: File; ancho: number; alto: number; paginas: Trazo[][] }

const PT_A_MM = 25.4 / 72
const css = (c: Rgb) => `rgb(${c.join(' ')})`
const VERDE: Rgb = [31, 111, 61]
const TINTA: Rgb = [15, 23, 42]
const GRIS: Rgb = [100, 116, 139]
const LINEA: Rgb = [203, 213, 225]
const FRANJA: Rgb = [241, 245, 249]
const AMBAR: Rgb = [180, 83, 9]
const BLANCO: Rgb = [255, 255, 255]

export const generarListaPdf = async (
  productores: Productor[],
  meta: { titulo: string; fecha: string; archivo: string },
): Promise<ListaPdf> => {
  const [{ default: jsPDF }, logo] = await Promise.all([import('jspdf'), cargarLogo()])
  const { columnas, filas } = construirLista(productores)

  const pdf = new jsPDF('p', 'mm', 'a4')
  pdf.setProperties({ title: meta.titulo, author: 'DeereMax' })
  const ancho = pdf.internal.pageSize.getWidth()
  const alto = pdf.internal.pageSize.getHeight()
  const paginas: Trazo[][] = [[]]
  let hoja = paginas[0]

  const caja = (x: number, y: number, w: number, h: number, o: { relleno?: Rgb; borde?: Rgb }) => {
    if (o.relleno) pdf.setFillColor(...o.relleno).rect(x, y, w, h, 'F')
    if (o.borde) pdf.setDrawColor(...o.borde).setLineWidth(0.2).rect(x, y, w, h, 'S')
    hoja.push({ tipo: 'caja', x, y, ancho: w, alto: h, relleno: o.relleno && css(o.relleno), borde: o.borde && css(o.borde) })
  }
  const texto = (
    lineas: string[],
    x: number,
    y: number,
    o: { cuerpo: number; negrita?: boolean; color: Rgb; alinear?: 'left' | 'center' | 'right' },
  ) => {
    const alinear = o.alinear ?? 'left'
    pdf.setFont('helvetica', o.negrita ? 'bold' : 'normal').setFontSize(o.cuerpo).setTextColor(...o.color)
    pdf.text(lineas, x, y, { align: alinear })
    hoja.push({
      tipo: 'texto', x, y, lineas, cuerpo: o.cuerpo * PT_A_MM, negrita: Boolean(o.negrita), color: css(o.color),
      interlineado: o.cuerpo * PT_A_MM * pdf.getLineHeightFactor(),
      ancla: alinear === 'center' ? 'middle' : alinear === 'right' ? 'end' : 'start',
    })
  }

  const margen = 10
  const limite = alto - 16
  const util = ancho - margen * 2
  const pesoTotal = columnas.reduce((s, c) => s + c.peso, 0)
  const anchos = columnas.map((c) => (c.peso / pesoTotal) * util)
  let y = margen

  if (logo) {
    const { width, height } = pdf.getImageProperties(logo)
    const altoLogo = 18
    const anchoLogo = (altoLogo * width) / height
    pdf.addImage(logo, 'JPEG', (ancho - anchoLogo) / 2, y, anchoLogo, altoLogo)
    hoja.push({ tipo: 'logo', x: (ancho - anchoLogo) / 2, y, ancho: anchoLogo, alto: altoLogo })
    y += altoLogo
  }
  y += 6
  texto([meta.titulo.toUpperCase()], ancho / 2, y, { cuerpo: 13, negrita: true, color: TINTA, alinear: 'center' })
  y += 5
  texto([`Total: ${filas.length}  ·  Fecha de generación: ${meta.fecha}`], ancho / 2, y, { cuerpo: 9, color: GRIS, alinear: 'center' })
  y += 5

  const celda = (lineas: string[], i: number, x: number, base: number, o: { cuerpo: number; negrita?: boolean; color: Rgb }) => {
    const centrada = columnas[i].centrada
    texto(lineas, centrada ? x + anchos[i] / 2 : x + 2, base, { ...o, alinear: centrada ? 'center' : 'left' })
  }

  const encabezado = () => {
    caja(margen, y, util, 8, { relleno: VERDE })
    let x = margen
    columnas.forEach((c, i) => {
      celda([c.titulo], i, x, y + 5.2, { cuerpo: 8.5, negrita: true, color: BLANCO })
      x += anchos[i]
    })
    y += 8
  }

  encabezado()
  filas.forEach((fila, n) => {
    // El nombre va en negrita: cada texto se parte midiendo con su propia fuente.
    const textos = columnas.map((c, i) => {
      pdf.setFont('helvetica', c.clave === 'nombre' ? 'bold' : 'normal').setFontSize(9)
      return pdf.splitTextToSize(fila[c.clave], anchos[i] - 4) as string[]
    })
    const altoFila = Math.max(...textos.map((t) => t.length)) * 4 + 3
    if (y + altoFila > limite) {
      pdf.addPage()
      hoja = []
      paginas.push(hoja)
      y = margen
      encabezado()
    }
    if (n % 2 === 1) caja(margen, y, util, altoFila, { relleno: FRANJA })
    let x = margen
    columnas.forEach((c, i) => {
      caja(x, y, anchos[i], altoFila, { borde: LINEA })
      celda(textos[i], i, x, y + 4.6, { cuerpo: 9, negrita: c.clave === 'nombre', color: fila[c.clave] === 'Sin registrar' ? AMBAR : TINTA })
      x += anchos[i]
    })
    y += altoFila
  })

  paginas.forEach((p, i) => {
    pdf.setPage(i + 1)
    hoja = p
    texto(['DeereMax'], margen, alto - 8, { cuerpo: 8, color: GRIS })
    texto([`Página ${i + 1} de ${paginas.length}`], ancho - margen, alto - 8, { cuerpo: 8, color: GRIS, alinear: 'right' })
  })

  const archivo = new File([pdf.output('blob')], meta.archivo, { type: 'application/pdf' })
  return { archivo, ancho, alto, paginas }
}
