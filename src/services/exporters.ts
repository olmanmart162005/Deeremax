/**
 * Exportaciones genéricas (CSV, Excel, PDF, PNG).
 * Las librerías pesadas (exceljs, jspdf, html2canvas) se cargan bajo demanda
 * para no penalizar la carga inicial de la aplicación.
 */

const descargarBlob = (blob: Blob, fileName: string) => {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * Escapa una celda CSV (RFC 4180) y neutraliza la inyección de fórmulas
 * (CSV/Formula Injection, OWASP): valores que comienzan con = + - @ tab o CR
 * se prefijan con un apóstrofo para que Excel no los ejecute.
 * Los números puros (incluidos negativos) se conservan.
 */
export const escaparCeldaCsv = (valor: unknown): string => {
  let texto = valor === null || valor === undefined ? '' : String(valor)
  const esNumero = /^-?\d+(\.\d+)?$/.test(texto)
  if (!esNumero && /^[=+\-@\t\r]/.test(texto)) {
    texto = `'${texto}`
  }
  return `"${texto.replace(/"/g, '""')}"`
}

export const construirCsv = (rows: unknown[][]): string =>
  rows.map((row) => row.map(escaparCeldaCsv).join(',')).join('\r\n')

export const exportRowsToCsv = (rows: unknown[][], fileName: string) => {
  descargarBlob(new Blob([`\uFEFF${construirCsv(rows)}`], { type: 'text/csv;charset=utf-8;' }), fileName)
}

export const exportRowsToExcel = async (
  rows: Array<Record<string, string | number>>,
  fileName: string,
  sheetName = 'Reportes',
) => {
  const { default: ExcelJS } = await import('exceljs')
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'DeereMax'
  workbook.created = new Date()
  const sheet = workbook.addWorksheet(sheetName.slice(0, 31))
  const columnas = rows.length > 0 ? Object.keys(rows[0]) : []
  sheet.columns = columnas.map((key) => ({ header: key, key, width: Math.max(12, Math.min(48, key.length + 4)) }))
  rows.forEach((row) => {
    // Neutraliza fórmulas en texto: exceljs escribe strings como texto, nunca como fórmula.
    sheet.addRow(row)
  })
  const header = sheet.getRow(1)
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B5E20' } }
  sheet.views = [{ state: 'frozen', ySplit: 1 }]

  const buffer = await workbook.xlsx.writeBuffer()
  descargarBlob(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    fileName,
  )
}

export const exportElementToImage = async (element: HTMLElement, fileName: string) => {
  const { exportElementToPng } = await import('./exportPng')
  await exportElementToPng(element, fileName)
}

export const exportElementToPdf = async (element: HTMLElement, fileName: string) => {
  const [{ capturarElementoPngCanvas }, { default: jsPDF }] = await Promise.all([
    import('./exportPng'),
    import('jspdf'),
  ])
  const canvas = await capturarElementoPngCanvas(element, { scale: 3 })
  const imageData = canvas.toDataURL('image/png', 1)

  const pdf = new jsPDF('l', 'mm', 'a4')
  const pdfWidth = pdf.internal.pageSize.getWidth()
  const pdfHeight = pdf.internal.pageSize.getHeight()
  const margin = 10
  const maxWidth = pdfWidth - margin * 2
  const maxHeight = pdfHeight - margin * 2

  const ratio = canvas.width / canvas.height
  let drawWidth = maxWidth
  let drawHeight = drawWidth / ratio
  if (drawHeight > maxHeight) {
    drawHeight = maxHeight
    drawWidth = drawHeight * ratio
  }

  pdf.addImage(imageData, 'PNG', (pdfWidth - drawWidth) / 2, (pdfHeight - drawHeight) / 2, drawWidth, drawHeight)
  pdf.save(fileName)
}
