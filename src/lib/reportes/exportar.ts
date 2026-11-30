import type { jsPDF as JsPDF } from 'jspdf'
import { construirCsv } from '../../services/exporters'
import { CARTA_HORIZONTAL, COLORES, dibujarPie, dibujarReporte, type Lienzo } from './dibujo'
import { formatearCelda, type ReporteDocumento } from './modelo'

/**
 * Exportación de reportes desde el modelo único. Las librerías pesadas se cargan bajo demanda.
 */
export type FormatoReporte = 'pdf' | 'png' | 'xlsx' | 'csv'

const MIME: Record<FormatoReporte, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv;charset=utf-8',
}

let logoCache: Promise<HTMLImageElement | null> | null = null
const cargarLogo = () => {
  if (!logoCache) {
    logoCache = new Promise((resolve) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => resolve(null)
      img.src = '/logoDeereMax.jpeg'
    })
  }
  return logoCache
}

export const descargarBlob = (blob: Blob, nombre: string) => {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombre
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

/* ------------------------------ PDF (texto real) ------------------------------ */
const lienzoPdf = (pdf: JsPDF): Lienzo => ({
  rect(x, y, w, h, relleno, borde, grosor = 0.5) {
    if (relleno) pdf.setFillColor(relleno)
    if (borde) {
      pdf.setDrawColor(borde)
      pdf.setLineWidth(grosor)
    }
    pdf.rect(x, y, w, h, relleno && borde ? 'FD' : relleno ? 'F' : 'S')
  },
  linea(x1, y1, x2, y2, color, grosor) {
    pdf.setDrawColor(color)
    pdf.setLineWidth(grosor)
    pdf.line(x1, y1, x2, y2)
  },
  texto(s, x, y, o) {
    pdf.setFont('helvetica', o.bold ? 'bold' : 'normal')
    pdf.setFontSize(o.size)
    pdf.setTextColor(o.color ?? COLORES.tinta)
    pdf.text(s, x, y, { align: o.align ?? 'left' })
  },
  medir(s, size, bold) {
    pdf.setFont('helvetica', bold ? 'bold' : 'normal')
    pdf.setFontSize(size)
    return pdf.getTextWidth(s)
  },
  imagen(img, x, y, w, h) {
    pdf.addImage(img, 'JPEG', x, y, w, h)
  },
  nuevaPagina() {
    pdf.addPage('letter', 'landscape')
  },
})

export const generarPdf = async (doc: ReporteDocumento): Promise<Blob> => {
  const [{ jsPDF }, logo] = await Promise.all([import('jspdf'), cargarLogo()])
  const pdf = new jsPDF({ unit: 'pt', format: 'letter', orientation: 'landscape', compress: true })
  pdf.setProperties({ title: `DeereMax · ${doc.titulo}`, subject: doc.encabezado.map((e) => `${e.etiqueta}: ${e.valor}`).join(' · '), creator: 'DeereMax', author: 'DeereMax' })
  const l = lienzoPdf(pdf)
  const { paginas } = dibujarReporte(l, doc, CARTA_HORIZONTAL, logo)
  for (let i = 1; i <= paginas; i++) {
    pdf.setPage(i)
    dibujarPie(l, CARTA_HORIZONTAL, i, paginas, CARTA_HORIZONTAL.alto - CARTA_HORIZONTAL.margen + 8)
  }
  return pdf.output('blob')
}

/* ------------------------------ Imagen PNG ------------------------------ */
const FUENTE = 'Helvetica, Arial, sans-serif'
const lienzoCanvas = (ctx: CanvasRenderingContext2D): Lienzo => ({
  rect(x, y, w, h, relleno, borde, grosor = 0.5) {
    if (relleno) {
      ctx.fillStyle = relleno
      ctx.fillRect(x, y, w, h)
    }
    if (borde) {
      ctx.strokeStyle = borde
      ctx.lineWidth = grosor
      ctx.strokeRect(x, y, w, h)
    }
  },
  linea(x1, y1, x2, y2, color, grosor) {
    ctx.strokeStyle = color
    ctx.lineWidth = grosor
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()
  },
  texto(s, x, y, o) {
    ctx.font = `${o.bold ? '700' : '400'} ${o.size}px ${FUENTE}`
    ctx.fillStyle = o.color ?? COLORES.tinta
    ctx.textAlign = o.align ?? 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.fillText(s, x, y)
  },
  medir(s, size, bold) {
    ctx.font = `${bold ? '700' : '400'} ${size}px ${FUENTE}`
    return ctx.measureText(s).width
  },
  imagen(img, x, y, w, h) {
    ctx.drawImage(img, x, y, w, h)
  },
  nuevaPagina() {
    /* la imagen es una sola página continua */
  },
})

export const generarPng = async (doc: ReporteDocumento): Promise<Blob> => {
  const logo = await cargarLogo()
  const escala = 2.5
  const pagina = { ...CARTA_HORIZONTAL, alto: Infinity }
  // 1) medir la altura real con un lienzo de prueba
  const prueba = document.createElement('canvas').getContext('2d')!
  const { altoUsado } = dibujarReporte(lienzoCanvas(prueba), doc, pagina, logo)
  const alto = Math.ceil(altoUsado + 24)
  // 2) dibujar definitivo
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(pagina.ancho * escala)
  canvas.height = Math.round(alto * escala)
  const ctx = canvas.getContext('2d')!
  ctx.scale(escala, escala)
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, pagina.ancho, alto)
  const l = lienzoCanvas(ctx)
  dibujarReporte(l, doc, pagina, logo)
  dibujarPie(l, { ...pagina, alto }, 1, 1, alto - 16)
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo generar la imagen.'))), 'image/png'),
  )
}

/* ------------------------------ Excel ------------------------------ */
export const generarExcel = async (doc: ReporteDocumento): Promise<Blob> => {
  const [{ default: ExcelJS }, logo] = await Promise.all([import('exceljs'), cargarLogo()])
  const wb = new ExcelJS.Workbook()
  wb.creator = 'DeereMax'
  wb.created = new Date()
  const ws = wb.addWorksheet('Reporte', {
    views: [{ showGridLines: false }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 } },
    headerFooter: { oddFooter: '&LDeereMax&RPágina &P de &N' },
  })
  const nCols = doc.columnas.length
  const ultima = ws.getColumn(nCols).letter
  ws.columns = doc.columnas.map((c) => ({ width: Math.max(9, Math.round(c.ancho * 10)) }))

  const borde = { style: 'thin' as const, color: { argb: 'FFDDE3DA' } }
  const bordes = { top: borde, left: borde, bottom: borde, right: borde }
  const relleno = (argb: string) => ({ type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb } })

  // Encabezado
  ws.getRow(1).height = 22
  ws.getRow(2).height = 18
  ws.getRow(3).height = 16
  if (logo) {
    const c = document.createElement('canvas')
    c.width = logo.naturalWidth
    c.height = logo.naturalHeight
    c.getContext('2d')!.drawImage(logo, 0, 0)
    const id = wb.addImage({ base64: c.toDataURL('image/png'), extension: 'png' })
    ws.addImage(id, { tl: { col: 0, row: 0 }, ext: { width: 84, height: (logo.naturalHeight / logo.naturalWidth) * 84 } })
  }
  ws.mergeCells(`C1:${ultima}1`)
  ws.getCell('C1').value = `DEEREMAX · ${doc.titulo.toUpperCase()}`
  ws.getCell('C1').font = { bold: true, size: 14, color: { argb: 'FF145C27' } }
  ws.mergeCells(`C2:${ultima}2`)
  ws.getCell('C2').value = doc.encabezado.map((e) => `${e.etiqueta}: ${e.valor}`).join('   ·   ')
  ws.getCell('C2').font = { bold: true, size: 10 }
  ws.mergeCells(`C3:${ultima}3`)
  ws.getCell('C3').value = `Emitido el ${doc.emitido}`
  ws.getCell('C3').font = { size: 9, color: { argb: 'FF64748B' } }

  // Cifras (fila 5 etiqueta, fila 6 valor; 2 columnas por cifra si caben)
  const porCifra = Math.max(1, Math.floor(nCols / Math.max(1, doc.cifras.length)))
  doc.cifras.forEach((cifra, i) => {
    const c1 = 1 + i * porCifra
    const c2 = Math.min(nCols, c1 + porCifra - 1)
    if (c1 > nCols) return
    if (c2 > c1) {
      ws.mergeCells(5, c1, 5, c2)
      ws.mergeCells(6, c1, 6, c2)
    }
    const et = ws.getCell(5, c1)
    et.value = cifra.titulo.toUpperCase()
    et.font = { bold: true, size: 8, color: { argb: 'FF64748B' } }
    et.fill = relleno('FFF4F7F2')
    const va = ws.getCell(6, c1)
    va.value = cifra.valor
    va.font = { bold: true, size: 13, color: { argb: 'FF18221C' } }
    va.fill = relleno('FFF4F7F2')
  })

  // Encabezados de tabla
  let fila = 8
  if (doc.columnas.some((c) => c.grupo)) {
    let i = 0
    while (i < nCols) {
      const g = doc.columnas[i].grupo
      let j = i
      while (j + 1 < nCols && g && doc.columnas[j + 1].grupo === g) j++
      if (j > i) ws.mergeCells(fila, i + 1, fila, j + 1)
      const cel = ws.getCell(fila, i + 1)
      cel.value = g ? g.toUpperCase() : ''
      for (let k = i; k <= j; k++) {
        const ck = ws.getCell(fila, k + 1)
        ck.fill = relleno('FF103D20')
        ck.font = { bold: true, size: 9, color: { argb: 'FFE3C52B' } }
        ck.alignment = { horizontal: 'center', vertical: 'middle' }
      }
      i = j + 1
    }
    fila++
  }
  const filaEncabezado = fila
  doc.columnas.forEach((c, i) => {
    const cel = ws.getCell(fila, i + 1)
    cel.value = c.titulo.toUpperCase()
    cel.fill = relleno('FF27852B')
    cel.font = { bold: true, size: 9, color: { argb: 'FFFFFFFF' } }
    cel.alignment = { horizontal: c.tipo === 'texto' ? 'left' : 'center', vertical: 'middle', wrapText: true }
    cel.border = bordes
  })
  ws.getRow(fila).height = 20
  fila++

  // Datos (valores numéricos reales, no texto)
  const formato = (tipo: string) => (tipo === 'decimal' ? '0.00' : tipo === 'entero' ? '#,##0' : '@')
  doc.filas.forEach((valores, r) => {
    valores.forEach((v, i) => {
      const cel = ws.getCell(fila, i + 1)
      cel.value = v
      cel.numFmt = formato(doc.columnas[i].tipo)
      cel.border = bordes
      cel.alignment = { horizontal: doc.columnas[i].tipo === 'texto' ? 'left' : 'right', vertical: 'middle' }
      if (r % 2 === 1) cel.fill = relleno('FFF4F7F2')
    })
    fila++
  })
  const ultimaFilaDatos = fila - 1
  if (doc.totales) {
    doc.totales.forEach((v, i) => {
      const cel = ws.getCell(fila, i + 1)
      cel.value = v
      cel.numFmt = formato(doc.columnas[i].tipo)
      cel.font = { bold: true }
      cel.fill = relleno('FFFBF4D4')
      cel.border = { ...bordes, top: { style: 'medium', color: { argb: 'FFE3C52B' } } }
      cel.alignment = { horizontal: doc.columnas[i].tipo === 'texto' ? 'left' : 'right' }
    })
    fila++
  }
  if (doc.filas.length) {
    ws.autoFilter = { from: { row: filaEncabezado, column: 1 }, to: { row: ultimaFilaDatos, column: nCols } }
  }
  ws.views = [{ state: 'frozen', ySplit: filaEncabezado, showGridLines: false }]

  if (doc.notas.length) {
    fila++
    ws.getCell(fila, 1).value = 'OBSERVACIONES'
    ws.getCell(fila, 1).font = { bold: true, color: { argb: 'FF27852B' } }
    doc.notas.forEach((nota) => {
      fila++
      ws.mergeCells(fila, 1, fila, nCols)
      ws.getCell(fila, 1).value = nota
      ws.getCell(fila, 1).alignment = { wrapText: true }
    })
  }

  const buffer = await wb.xlsx.writeBuffer()
  return new Blob([buffer], { type: MIME.xlsx })
}

/* ------------------------------ CSV ------------------------------ */
export const generarCsv = (doc: ReporteDocumento): Blob => {
  const encabezado = doc.columnas.map((c) => (c.grupo ? `${c.grupo} ${c.titulo}` : c.titulo))
  const valor = (v: string | number, i: number) =>
    typeof v === 'number' ? (doc.columnas[i].tipo === 'decimal' ? v.toFixed(2) : String(Math.round(v))) : formatearCelda(v, 'texto')
  const filas = doc.filas.map((f) => f.map(valor))
  const totales = doc.totales ? [doc.totales.map(valor)] : []
  return new Blob([`\uFEFF${construirCsv([encabezado, ...filas, ...totales])}\r\n`], { type: MIME.csv })
}

/* ------------------------------ Orquestación ------------------------------ */
export const generarArchivo = async (doc: ReporteDocumento, formato: FormatoReporte): Promise<File> => {
  const blob =
    formato === 'pdf' ? await generarPdf(doc)
      : formato === 'png' ? await generarPng(doc)
        : formato === 'xlsx' ? await generarExcel(doc)
          : generarCsv(doc)
  return new File([blob], `${doc.nombreArchivo}.${formato}`, { type: MIME[formato] })
}

export const exportarReporte = async (doc: ReporteDocumento, formato: FormatoReporte) => {
  const archivo = await generarArchivo(doc, formato)
  descargarBlob(archivo, archivo.name)
  return archivo
}

/** ¿El dispositivo permite compartir archivos (WhatsApp, correo…) con la hoja nativa? */
export const puedeCompartirArchivos = (): boolean => {
  if (typeof navigator === 'undefined' || !navigator.canShare) return false
  try {
    return navigator.canShare({ files: [new File([new Blob(['x'])], 'x.pdf', { type: 'application/pdf' })] })
  } catch {
    return false
  }
}

export const compartirReporte = async (doc: ReporteDocumento, formato: 'pdf' | 'png' = 'pdf') => {
  const archivo = await generarArchivo(doc, formato)
  await navigator.share({ files: [archivo], title: `DeereMax · ${doc.titulo}`, text: doc.encabezado.map((e) => `${e.etiqueta}: ${e.valor}`).join('\n') })
  return archivo
}
