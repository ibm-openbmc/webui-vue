/**
 * Helpers for "Save page as…": the page is captured to a canvas (see
 * ContextMenuHost.vue), previewed in a modal and downloaded as a PDF.
 * The PDF is written here directly (one JPEG image per A4 page), so no PDF
 * library is needed.
 */

// A4 portrait in PDF points
const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;

export const sanitizeFileName = (name) => {
  if (!name) return 'page';
  return name
    .replace(/[/\\?%*:|"<>]/g, '')
    .trim()
    .replace(/\s+/g, '_');
};

export const getPdfFileName = (title) => {
  const name = sanitizeFileName(title || document.title || 'page');
  const timestamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
  return `${name}-${timestamp}.pdf`;
};

const dataUrlToBytes = (dataUrl) => {
  const binary = atob(dataUrl.split(',')[1]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
};

// Cuts the canvas into page-height strips (scaled to the page width) and
// returns each strip as JPEG bytes.
const getPageSlices = (canvas) => {
  const scale = PAGE_WIDTH / canvas.width;
  const sliceHeight = Math.max(1, Math.floor(PAGE_HEIGHT / scale));
  const slices = [];
  for (let y = 0; y < canvas.height; y += sliceHeight) {
    const height = Math.min(sliceHeight, canvas.height - y);
    const slice = document.createElement('canvas');
    slice.width = canvas.width;
    slice.height = height;
    const ctx = slice.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, slice.width, slice.height);
    ctx.drawImage(
      canvas,
      0,
      y,
      canvas.width,
      height,
      0,
      0,
      canvas.width,
      height,
    );
    slices.push({
      width: slice.width,
      height,
      jpeg: dataUrlToBytes(slice.toDataURL('image/jpeg', 0.92)),
    });
  }
  return { slices, scale };
};

/**
 * Builds a multi-page A4 PDF from a canvas and returns its bytes. The canvas
 * is scaled to the page width, so a long page spans several PDF pages.
 */
export const createPdfFromCanvas = (canvas) => {
  const { slices, scale } = getPageSlices(canvas);
  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [];
  let length = 0;
  const push = (data) => {
    const bytes = typeof data === 'string' ? encoder.encode(data) : data;
    chunks.push(bytes);
    length += bytes.length;
  };
  const startObject = (id) => {
    offsets[id] = length;
    push(`${id} 0 obj\n`);
  };

  // Object ids: 1 catalog, 2 page tree, then page / content / image per slice
  const pageId = (i) => 3 + i * 3;
  const objectCount = 2 + slices.length * 3;

  push('%PDF-1.4\n');
  startObject(1);
  push('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  startObject(2);
  push(
    `<< /Type /Pages /Count ${slices.length} /Kids [${slices
      .map((_, i) => `${pageId(i)} 0 R`)
      .join(' ')}] >>\nendobj\n`,
  );

  slices.forEach((slice, i) => {
    const w = PAGE_WIDTH;
    const h = (slice.height * scale).toFixed(2);
    const y = (PAGE_HEIGHT - slice.height * scale).toFixed(2);
    const content = `q ${w} 0 0 ${h} 0 ${y} cm /Im0 Do Q`;

    startObject(pageId(i));
    push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
        `/Resources << /XObject << /Im0 ${pageId(i) + 2} 0 R >> >> ` +
        `/Contents ${pageId(i) + 1} 0 R >>\nendobj\n`,
    );
    startObject(pageId(i) + 1);
    push(
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`,
    );
    startObject(pageId(i) + 2);
    push(
      `<< /Type /XObject /Subtype /Image /Width ${slice.width} ` +
        `/Height ${slice.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 ` +
        `/Filter /DCTDecode /Length ${slice.jpeg.length} >>\nstream\n`,
    );
    push(slice.jpeg);
    push('\nendstream\nendobj\n');
  });

  const xrefOffset = length;
  push(`xref\n0 ${objectCount + 1}\n0000000000 65535 f \n`);
  for (let id = 1; id <= objectCount; id++) {
    push(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  }
  push(
    `trailer\n<< /Size ${objectCount + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
  );

  const pdf = new Uint8Array(length);
  let position = 0;
  chunks.forEach((chunk) => {
    pdf.set(chunk, position);
    position += chunk.length;
  });
  return pdf;
};

/**
 * Creates the PDF from the canvas and downloads it.
 */
export const downloadPdfFromCanvas = (canvas, fileName) => {
  const blob = new Blob([createPdfFromCanvas(canvas)], {
    type: 'application/pdf',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName || getPdfFileName();
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};
