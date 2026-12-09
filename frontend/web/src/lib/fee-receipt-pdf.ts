import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';
import { asset, drawRichParagraph, pdfSafe, type Fonts } from '@/lib/attendance-pdf';
import { rupeesInWords, type FeeReceipt } from '@/lib/fee-receipts';

/**
 * A4 fee receipt per college on the Dr. ACSCE letterhead (same letterhead as the attendance
 * certificate): the amount received in figures and words, the fee breakdown, the verified
 * payments and the principal's signature (public/attendance/principal-signature.png when present).
 */

const A4 = { w: 595.28, h: 841.89 };
const M = 56;
const BLACK = rgb(0, 0, 0);
const GREY = rgb(0.93, 0.93, 0.93);

const inr = (n: number) => `Rs. ${Math.round(n).toLocaleString('en-IN')}`;
const ist = (d: Date | string) =>
  new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric' });

function text(page: PDFPage, s: string, x: number, y: number, font: PDFFont, size: number, align: 'left' | 'right' | 'center' = 'left', width = 0) {
  const t = pdfSafe(s);
  const w = font.widthOfTextAtSize(t, size);
  const dx = align === 'right' ? width - w : align === 'center' ? (width - w) / 2 : 0;
  page.drawText(t, { x: x + dx, y, size, font, color: BLACK });
}

/** Cut text to fit a cell */
function fit(s: string, font: PDFFont, size: number, max: number) {
  let t = pdfSafe(s);
  while (t.length > 3 && font.widthOfTextAtSize(t, size) > max) t = t.slice(0, -2);
  return t === pdfSafe(s) ? t : `${t.trimEnd()}...`;
}

type Col = { title: string; width: number; align?: 'left' | 'right' | 'center' };

/** Simple ruled table; returns the y below it */
function table(page: PDFPage, fonts: Fonts, top: number, cols: Col[], rows: string[][], boldRows: Set<number> = new Set()) {
  const size = 10;
  const rowH = 18;
  const x0 = M;
  const width = cols.reduce((s, c) => s + c.width, 0);
  let y = top;
  const drawRow = (cells: string[], font: PDFFont, fill = false) => {
    if (fill) page.drawRectangle({ x: x0, y: y - rowH, width, height: rowH, color: GREY });
    let x = x0;
    cells.forEach((c, i) => {
      const col = cols[i];
      text(page, fit(c, font, size, col.width - 10), x + 5, y - rowH + 5.5, font, size, col.align || 'left', col.width - 10);
      x += col.width;
    });
    page.drawLine({ start: { x: x0, y: y - rowH }, end: { x: x0 + width, y: y - rowH }, thickness: 0.6, color: BLACK });
    y -= rowH;
  };
  page.drawLine({ start: { x: x0, y }, end: { x: x0 + width, y }, thickness: 0.6, color: BLACK });
  drawRow(cols.map((c) => c.title), fonts.bold, true);
  rows.forEach((r, i) => drawRow(r, boldRows.has(i) ? fonts.bold : fonts.regular));
  // vertical rules
  let x = x0;
  for (let i = 0; i <= cols.length; i++) {
    page.drawLine({ start: { x, y: top }, end: { x, y }, thickness: 0.6, color: BLACK });
    if (i < cols.length) x += cols[i].width;
  }
  return y;
}

function drawReceipt(doc: PDFDocument, fonts: Fonts, header: PDFImage, footer: PDFImage, signature: PDFImage | null, r: FeeReceipt, issued: Date) {
  const page = doc.addPage([A4.w, A4.h]);
  const hw = A4.w - 48;
  const hh = (hw * header.height) / header.width;
  page.drawImage(header, { x: 24, y: A4.h - 24 - hh, width: hw, height: hh });
  const fh = (hw * footer.height) / footer.width;
  page.drawImage(footer, { x: 24, y: 20, width: hw, height: fh });

  let y = A4.h - 24 - hh - 40;
  const title = 'FEE RECEIPT';
  const tw = fonts.bold.widthOfTextAtSize(title, 15);
  page.drawText(title, { x: (A4.w - tw) / 2, y, size: 15, font: fonts.bold });
  page.drawLine({ start: { x: (A4.w - tw) / 2, y: y - 2.5 }, end: { x: (A4.w + tw) / 2, y: y - 2.5 }, thickness: 0.9 });

  y -= 28;
  text(page, `Receipt No.: AURA26/FEE/${r.code.toUpperCase()}`, M, y, fonts.regular, 11);
  text(page, `Date: ${ist(issued)}`, M, y, fonts.regular, 11, 'right', A4.w - 2 * M);

  y = drawRichParagraph(
    page,
    [
      { text: 'Received with thanks from ' },
      { text: `${r.line},`, bold: true },
      { text: ' the sum of ' },
      { text: `${inr(r.received)}/-`, bold: true },
      { text: ' (Rupees ' },
      { text: `${rupeesInWords(r.received)} Only`, bold: true },
      { text: ') towards the entry fee for the VTU ' },
      { text: '28' },
      { text: 'th', sup: true },
      { text: ' State Level Inter Collegiate Athletic Meet 2026-27 organized by Dr. ACS College of Engineering, Bengaluru on 07' },
      { text: 'th', sup: true },
      { text: ' to 10' },
      { text: 'th', sup: true },
      { text: ' December, 2026.' },
    ],
    fonts,
    y - 30,
    { size: 11.5, line: 21, margin: M, indent: 30 }
  );

  // Fee details
  y -= 6;
  text(page, 'Fee details', M, y, fonts.bold, 11);
  y -= 8;
  const feeRows: string[][] = [];
  if (r.regularCount) feeRows.push(['Individual event entries', String(r.regularCount), inr(100), inr(r.regularCount * 100)]);
  if (r.hmCount) feeRows.push(['Half Marathon (21 km) entries', String(r.hmCount), inr(100), inr(r.hmCount * 100)]);
  for (const t of r.relays) feeRows.push([`Relay: ${t.name}`, `${t.billedMembers}`, inr(100), inr(t.fee)]);
  if (r.lateFine) feeRows.push(['Late registration fine', '1', inr(r.lateFine), inr(r.lateFine)]);
  feeRows.push(['Total fee', '', '', inr(r.totalFee)]);
  y = table(
    page,
    fonts,
    y,
    [
      { title: 'Particulars', width: 263 },
      { title: 'Entries', width: 60, align: 'center' },
      { title: 'Rate', width: 80, align: 'right' },
      { title: 'Amount', width: 80, align: 'right' },
    ],
    feeRows,
    new Set([feeRows.length - 1])
  );

  // Payments
  y -= 20;
  text(page, 'Payments received (UPI / bank transfer, verified)', M, y, fonts.bold, 11);
  y -= 8;
  const payRows = r.payments.map((p, i) => [String(i + 1), p.utr, ist(p.date), inr(p.amount)]);
  payRows.push(['', 'Total received', '', inr(r.received)]);
  y = table(
    page,
    fonts,
    y,
    [
      { title: 'S.No.', width: 45, align: 'center' },
      { title: 'Transaction ID / UTR', width: 228 },
      { title: 'Date', width: 110, align: 'center' },
      { title: 'Amount', width: 100, align: 'right' },
    ],
    payRows,
    new Set([payRows.length - 1])
  );
  if (r.balance > 0) {
    y -= 18;
    text(page, `Balance due: ${inr(r.balance)}`, M, y, fonts.bold, 10.5);
  }

  // Signature block, bottom right above the footer
  const sigW = 170;
  const sx = A4.w - M - sigW;
  let sy = 20 + fh + 34;
  text(page, 'Dr. ACS College of Engineering, Bengaluru', sx - 20, sy - 14, fonts.regular, 10, 'center', sigW + 40);
  text(page, 'Principal', sx, sy, fonts.bold, 11, 'center', sigW);
  sy += 14;
  if (signature) {
    const w = 120;
    const h = Math.min(50, (w * signature.height) / signature.width);
    const ww = (h * signature.width) / signature.height;
    page.drawImage(signature, { x: sx + (sigW - ww) / 2, y: sy, width: ww, height: h });
  }
  // No image: the space above "Principal" is left empty for the hand signature (user, 9 Dec)
  text(page, 'This receipt is issued for the entry fee only.', M, 20 + fh + 34, fonts.regular, 9);
}

async function loadSignature(doc: PDFDocument): Promise<PDFImage | null> {
  for (const [name, embed] of [
    ['principal-signature.png', (b: Uint8Array) => doc.embedPng(b)],
    ['principal-signature.jpg', (b: Uint8Array) => doc.embedJpg(b)],
  ] as const) {
    try {
      return await embed(await asset(name));
    } catch {
      /* not there */
    }
  }
  return null;
}

export async function buildFeeReceiptsPdf(receipts: FeeReceipt[], issued = new Date()): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle('Fee Receipts · Dr. ACS-AURA 2026');
  doc.setAuthor('Dr. ACS College of Engineering');
  const [regular, bold, headerBytes, footerBytes] = await Promise.all([
    doc.embedFont(StandardFonts.TimesRoman),
    doc.embedFont(StandardFonts.TimesRomanBold),
    asset('letterhead-header.jpg'),
    asset('letterhead-footer.png'),
  ]);
  const header = await doc.embedJpg(headerBytes);
  const footer = await doc.embedPng(footerBytes);
  const signature = await loadSignature(doc);
  for (const r of receipts) drawReceipt(doc, { regular, bold }, header, footer, signature, r, issued);
  return doc.save();
}
