/**
 * Lista de productores para imprimir: define las columnas (compartidas por la vista previa,
 * la imagen y el PDF) y dibuja el PDF como texto real, con varias páginas si hace falta.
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

export const exportarListaProductoresPdf = async (
  productores: Productor[],
  meta: { titulo: string; fecha: string },
  fileName: string,
) => {
  const [{ default: jsPDF }, logo] = await Promise.all([import('jspdf'), cargarLogo()])
  const { columnas, filas } = construirLista(productores)

  const pdf = new jsPDF('p', 'mm', 'a4')
  pdf.setProperties({ title: meta.titulo, author: 'DeereMax' })
  const ancho = pdf.internal.pageSize.getWidth()
  const alto = pdf.internal.pageSize.getHeight()
  const margen = 10
  const limite = alto - 16
  const util = ancho - margen * 2
  const pesoTotal = columnas.reduce((s, c) => s + c.peso, 0)
  const anchos = columnas.map((c) => (c.peso / pesoTotal) * util)
  const linea = 4
  let y = margen

  if (logo) {
    const { width, height } = pdf.getImageProperties(logo)
    const altoLogo = 18
    const anchoLogo = (altoLogo * width) / height
    pdf.addImage(logo, 'JPEG', (ancho - anchoLogo) / 2, y, anchoLogo, altoLogo)
    y += altoLogo + 6
  } else {
    y += 6
  }
  pdf.setFont('helvetica', 'bold').setFontSize(13).setTextColor(15, 23, 42)
  pdf.text(meta.titulo.toUpperCase(), ancho / 2, y, { align: 'center' })
  y += 5
  pdf.setFont('helvetica', 'normal').setFontSize(9).setTextColor(71, 85, 105)
  pdf.text(`Total: ${filas.length}  ·  Fecha de generación: ${meta.fecha}`, ancho / 2, y, { align: 'center' })
  y += 5

  const celda = (texto: string | string[], i: number, x: number, base: number) => {
    const centrada = columnas[i].centrada
    pdf.text(texto, centrada ? x + anchos[i] / 2 : x + 2, base, { align: centrada ? 'center' : 'left' })
  }

  const encabezado = () => {
    pdf.setFillColor(31, 111, 61).rect(margen, y, util, 8, 'F')
    pdf.setFont('helvetica', 'bold').setFontSize(8.5).setTextColor(255, 255, 255)
    let x = margen
    columnas.forEach((c, i) => {
      celda(c.titulo, i, x, y + 5.2)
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
    const altoFila = Math.max(...textos.map((t) => t.length)) * linea + 3
    if (y + altoFila > limite) {
      pdf.addPage()
      y = margen
      encabezado()
    }
    if (n % 2 === 1) pdf.setFillColor(241, 245, 249).rect(margen, y, util, altoFila, 'F')
    pdf.setDrawColor(203, 213, 225).setLineWidth(0.2)
    let x = margen
    columnas.forEach((c, i) => {
      pdf.rect(x, y, anchos[i], altoFila, 'S')
      pdf.setFont('helvetica', c.clave === 'nombre' ? 'bold' : 'normal').setFontSize(9)
      if (fila[c.clave] === 'Sin registrar') pdf.setTextColor(180, 83, 9)
      else pdf.setTextColor(15, 23, 42)
      celda(textos[i], i, x, y + 4.6)
      x += anchos[i]
    })
    y += altoFila
  })

  const paginas = pdf.getNumberOfPages()
  for (let i = 1; i <= paginas; i += 1) {
    pdf.setPage(i)
    pdf.setFont('helvetica', 'normal').setFontSize(8).setTextColor(100, 116, 139)
    pdf.text('DeereMax', margen, alto - 8)
    pdf.text(`Página ${i} de ${paginas}`, ancho - margen, alto - 8, { align: 'right' })
  }
  pdf.save(fileName)
}
