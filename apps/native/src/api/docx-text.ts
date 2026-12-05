import { strFromU8, unzipSync } from 'fflate';

function decodeXml(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, num: string) => String.fromCodePoint(Number.parseInt(num, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function findTag(xml: string, name: string, from: number): number {
  const token = `<${name}`;
  let i = from;
  while (i < xml.length) {
    const at = xml.indexOf(token, i);
    if (at < 0) return -1;
    const next = xml[at + token.length];
    if (next === '>' || next === ' ' || next === '/') return at;
    i = at + token.length;
  }
  return -1;
}

function runIsBold(rPr: string): boolean {
  if (/<w:b\/>/.test(rPr) || /<w:b w:val="(?:1|true|on)"/.test(rPr)) return true;
  return false;
}

function paragraphInner(xml: string): { html: string; size: number } {
  let html = '';
  let size = 0;
  let i = 0;
  while (i < xml.length) {
    const runAt = findTag(xml, 'w:r', i);
    if (runAt < 0) break;
    const runEnd = xml.indexOf('</w:r>', runAt);
    if (runEnd < 0) break;
    const run = xml.slice(runAt, runEnd);
    const rPrEnd = run.indexOf('</w:rPr>');
    const rPr = rPrEnd > 0 ? run.slice(0, rPrEnd) : '';
    const sized = rPr.match(/<w:sz[^>]*w:val="(\d+)"/);
    if (sized) size = Math.max(size, Number(sized[1]));
    const withBreaks = run
      .replace(/<w:tab\/>/g, '<w:t> </w:t>')
      .replace(/<w:br[^>]*\/>/g, '<w:t>\n</w:t>');
    let text = '';
    for (const match of withBreaks.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g)) {
      text += decodeXml(match[1] ?? '');
    }
    const safe = escapeHtml(text).replace(/\n/g, '<br/>');
    html += runIsBold(rPr) ? `<strong>${safe}</strong>` : safe;
    i = runEnd + '</w:r>'.length;
  }
  return { html, size };
}

function blocksToHtml(xml: string): string {
  let html = '';
  let i = 0;
  while (i < xml.length) {
    const tableAt = findTag(xml, 'w:tbl', i);
    const paragraphAt = findTag(xml, 'w:p', i);
    if (tableAt < 0 && paragraphAt < 0) break;
    if (tableAt >= 0 && (paragraphAt < 0 || tableAt < paragraphAt)) {
      const tableEnd = xml.indexOf('</w:tbl>', tableAt);
      html += tableHtml(xml.slice(tableAt, tableEnd < 0 ? xml.length : tableEnd));
      i = (tableEnd < 0 ? xml.length : tableEnd) + '</w:tbl>'.length;
      continue;
    }
    if (xml.startsWith('<w:p/>', paragraphAt) || xml.startsWith('<w:p />', paragraphAt)) {
      i = paragraphAt + (xml.startsWith('<w:p/>', paragraphAt) ? '<w:p/>'.length : '<w:p />'.length);
      continue;
    }
    const paragraphEnd = xml.indexOf('</w:p>', paragraphAt);
    const slice = xml.slice(paragraphAt, paragraphEnd < 0 ? xml.length : paragraphEnd);
    const { html: inner, size } = paragraphInner(slice);
    if (inner.trim()) {
      const tag = size >= 32 ? 'h1' : size >= 26 ? 'h2' : 'p';
      html += `<${tag}>${inner}</${tag}>`;
    }
    i = (paragraphEnd < 0 ? xml.length : paragraphEnd) + '</w:p>'.length;
  }
  return html;
}

function tableHtml(xml: string): string {
  const rows: string[] = [];
  let i = 0;
  while (i < xml.length) {
    const rowAt = findTag(xml, 'w:tr', i);
    if (rowAt < 0) break;
    const rowEnd = xml.indexOf('</w:tr>', rowAt);
    const row = xml.slice(rowAt, rowEnd < 0 ? xml.length : rowEnd);
    const cells: string[] = [];
    let cellFrom = 0;
    while (cellFrom < row.length) {
      const cellAt = findTag(row, 'w:tc', cellFrom);
      if (cellAt < 0) break;
      const cellEnd = row.indexOf('</w:tc>', cellAt);
      const cell = row.slice(cellAt, cellEnd < 0 ? row.length : cellEnd);
      const fill = cell.match(/<w:shd[^>]*w:fill="([0-9A-Fa-f]{6})"/);
      const background = fill ? ` style="background:#${fill[1]}"` : '';
      cells.push(`<td${background}>${blocksToHtml(cell)}</td>`);
      cellFrom = (cellEnd < 0 ? row.length : cellEnd) + '</w:tc>'.length;
    }
    if (cells.length > 0) rows.push(`<tr>${cells.join('')}</tr>`);
    i = (rowEnd < 0 ? xml.length : rowEnd) + '</w:tr>'.length;
  }
  return `<table>${rows.join('')}</table>`;
}

/** The agreement Word file as a document page, ready to print to PDF. */
export function docxToHtml(bytes: Uint8Array): string {
  const files = unzipSync(bytes);
  const xmlBytes = files['word/document.xml'];
  if (!xmlBytes) throw new Error('This agreement file has no readable text.');
  const xml = strFromU8(xmlBytes);
  const bodyStart = xml.indexOf('<w:body');
  const body = bodyStart < 0 ? xml : xml.slice(xml.indexOf('>', bodyStart) + 1);
  const content = blocksToHtml(body.split('</w:body>')[0] ?? body);
  if (!content.trim()) throw new Error('This agreement file has no readable text.');
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @page { margin: 18mm 16mm; }
  body { font-family: Arial, Helvetica, sans-serif; color: #12324a; font-size: 12px; line-height: 1.45; }
  h1 { font-size: 20px; text-align: center; margin: 0 0 8px; }
  h2 { font-size: 15px; margin: 16px 0 8px; }
  p { margin: 0 0 8px; }
  table { width: 100%; border-collapse: collapse; margin: 12px 0 16px; }
  td { border: 1px solid #b7c9d4; padding: 8px; vertical-align: top; }
</style>
</head>
<body>${content}</body>
</html>`;
}
