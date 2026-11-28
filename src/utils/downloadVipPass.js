import html2canvas from 'html2canvas'
import { jsPDF } from 'jspdf'

/**
 * Capture the VIP pass preview node and download as a PDF (with PNG fallback).
 */
export async function downloadVipPass(element, filenameBase = 'socialpairly-vip-pass') {
  if (!element) {
    throw new Error('Pass preview is not available')
  }

  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    allowTaint: false,
    backgroundColor: '#ffffff',
    logging: false,
  })

  const imgData = canvas.toDataURL('image/png')
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  })

  const pageWidth = pdf.internal.pageSize.getWidth()
  const pageHeight = pdf.internal.pageSize.getHeight()
  const margin = 14
  const maxWidth = pageWidth - margin * 2
  let renderWidth = maxWidth
  let renderHeight = (canvas.height * maxWidth) / canvas.width

  if (renderHeight > pageHeight - margin * 2) {
    renderHeight = pageHeight - margin * 2
    renderWidth = (canvas.width * renderHeight) / canvas.height
  }

  const x = (pageWidth - renderWidth) / 2
  const y = (pageHeight - renderHeight) / 2
  pdf.addImage(imgData, 'PNG', x, y, renderWidth, renderHeight)
  pdf.save(`${filenameBase}.pdf`)

  return imgData
}
