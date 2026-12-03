/**
 * Utilitas styling ExcelJS agar tampilan workbook P13-P15 seragam dengan SPK11 & SPK12.
 */

const THIN_BORDER = {
  top: { style: 'thin', color: { argb: 'FFBFBFBF' } },
  left: { style: 'thin', color: { argb: 'FFBFBFBF' } },
  bottom: { style: 'thin', color: { argb: 'FFBFBFBF' } },
  right: { style: 'thin', color: { argb: 'FFBFBFBF' } }
};

const STYLES = {
  title: {
    font: { name: 'Arial', size: 14, bold: true, color: { argb: 'FF1F4E79' } },
    alignment: { vertical: 'middle', horizontal: 'left' }
  },
  subtitle: {
    font: { name: 'Arial', size: 10, italic: true, color: { argb: 'FF595959' } },
    alignment: { vertical: 'middle', horizontal: 'left', wrapText: true }
  },
  section: {
    font: { name: 'Arial', size: 10, bold: true, color: { argb: 'FF1F4E79' } },
    alignment: { vertical: 'middle', horizontal: 'left' }
  },
  header: {
    font: { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E79' } },
    alignment: { vertical: 'middle', horizontal: 'center', wrapText: true },
    border: THIN_BORDER
  },
  cellLeft: {
    font: { name: 'Arial', size: 10, color: { argb: 'FF000000' } },
    alignment: { vertical: 'top', horizontal: 'left', wrapText: true },
    border: THIN_BORDER
  },
  cellLeftBold: {
    font: { name: 'Arial', size: 10, bold: true, color: { argb: 'FF000000' } },
    alignment: { vertical: 'top', horizontal: 'left', wrapText: true },
    border: THIN_BORDER
  },
  cellCenter: {
    font: { name: 'Arial', size: 10, color: { argb: 'FF000000' } },
    alignment: { vertical: 'middle', horizontal: 'center', wrapText: true },
    border: THIN_BORDER
  },
  cellCenterBold: {
    font: { name: 'Arial', size: 10, bold: true, color: { argb: 'FF000000' } },
    alignment: { vertical: 'middle', horizontal: 'center', wrapText: true },
    border: THIN_BORDER
  },
  inputBlue: {
    font: { name: 'Arial', size: 10, color: { argb: 'FF0000FF' } },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDDEBF7' } },
    alignment: { vertical: 'middle', horizontal: 'center', wrapText: true },
    border: THIN_BORDER
  },
  inputBlueLeft: {
    font: { name: 'Arial', size: 10, color: { argb: 'FF0000FF' } },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDDEBF7' } },
    alignment: { vertical: 'middle', horizontal: 'left', wrapText: true },
    border: THIN_BORDER
  },
  okGreen: {
    font: { name: 'Arial', size: 10, bold: true, color: { argb: 'FF008000' } },
    alignment: { vertical: 'middle', horizontal: 'center', wrapText: true },
    border: THIN_BORDER
  },
  totalRow: {
    font: { name: 'Arial', size: 10, bold: true, color: { argb: 'FF1F4E79' } },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDDEBF7' } },
    alignment: { vertical: 'middle', horizontal: 'center', wrapText: true },
    border: THIN_BORDER
  },
  noteItalic: {
    font: { name: 'Arial', size: 9, italic: true, color: { argb: 'FF595959' } },
    alignment: { vertical: 'middle', horizontal: 'left', wrapText: true }
  }
};

function applyStyle(cell, styleObj, numFmt = null) {
  if (styleObj.font) cell.font = { ...styleObj.font };
  if (styleObj.fill) cell.fill = { ...styleObj.fill };
  if (styleObj.alignment) cell.alignment = { ...styleObj.alignment };
  if (styleObj.border) cell.border = { ...styleObj.border };
  if (numFmt) cell.numFmt = numFmt;
}

function addSheetBanner(ws, title, subtitle) {
  ws.getCell('A1').value = title;
  applyStyle(ws.getCell('A1'), STYLES.title);
  ws.getRow(1).height = 24;

  ws.getCell('A2').value = subtitle;
  applyStyle(ws.getCell('A2'), STYLES.subtitle);
  ws.getRow(2).height = 22;
}

function addSectionHeader(ws, rowIdx, text) {
  const cell = ws.getCell(rowIdx, 1);
  cell.value = text;
  applyStyle(cell, STYLES.section);
  ws.getRow(rowIdx).height = 20;
}

function addTableHeader(ws, rowIdx, headers) {
  headers.forEach((h, idx) => {
    const cell = ws.getCell(rowIdx, idx + 1);
    cell.value = h;
    applyStyle(cell, STYLES.header);
  });
  ws.getRow(rowIdx).height = 24;
}

function estimateRowHeight(values, colWidths) {
  let maxLines = 1;
  values.forEach((val, idx) => {
    if (val === null || val === undefined) return;
    const str = typeof val === 'object' && val.formula ? String(val.result || '') : String(val);
    const width = Math.max((colWidths[idx] || 18) - 2, 8);
    const lines = str.split('\n').reduce((acc, part) => acc + Math.max(1, Math.ceil(part.length / width)), 0);
    if (lines > maxLines) maxLines = lines;
  });
  return Math.max(20, maxLines * 14 + 6);
}

function setColWidths(ws, widths) {
  widths.forEach((w, idx) => {
    ws.getColumn(idx + 1).width = w;
  });
}

function countWords(text) {
  return String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

module.exports = {
  STYLES,
  applyStyle,
  addSheetBanner,
  addSectionHeader,
  addTableHeader,
  estimateRowHeight,
  setColWidths,
  countWords
};
