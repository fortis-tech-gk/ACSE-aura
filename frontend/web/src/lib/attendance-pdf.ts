import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib';
import type { AttendanceCollege } from '@/lib/attendance-certificates';

/**
 * A4 PDF of attendance certificates, one page per person, laid out like docs/Attandance.docx:
 * the Dr. ACSCE letterhead on top, the footer strip at the bottom, the certificate text between.
 */

const A4 = { w: 595.28, h: 841.89 };
const MARGIN = 72; // 1 inch text margins
const FONT_SIZE = 13;
const LINE = FONT_SIZE * 2; // double spacing, as in the Word file
const INDENT = 36;

export type Run = { text: string; bold?: boolean; sup?: boolean };

/** The certificate paragraph as styled runs (shared wording with the web page) */
export function certificateRuns(personName: string, designation: string, collegeLine: string, men = 0, women = 0): Run[] {
  return [
    { text: 'This is to certify that ' },
    { text: personName, bold: true },
    { text: `, ${designation}, ` },
    { text: `${collegeLine},`, bold: true },
    { text: ' has attended the VTU ' },
    { text: '28', bold: true },
    { text: 'th', bold: true, sup: true },
    { text: ' State Level Inter Collegiate Athletic Meet 2026-27', bold: true },
    ...teamRuns(men, women),
    { text: ', organized by Dr. ACS College of Engineering, Bengaluru on 07' },
    { text: 'th', sup: true },
    { text: ' to 10' },
    { text: 'th', sup: true },
    { text: ' December, 2026.' },
  ];
}

/**
 * "along with the college athletic team of 12 Men and 9 Women athletes"; a zero side is left out
 * ("of 9 Men athletes"), and with nobody reported the counts are left out altogether.
 */
export function teamRuns(men: number, women: number): Run[] {
  if (men + women === 0) return [{ text: ' along with the college athletic team' }];
  const parts: Run[] = [];
  if (men) parts.push({ text: `${men} Men`, bold: true });
  if (men && women) parts.push({ text: ' and ' });
  if (women) parts.push({ text: `${women} Women`, bold: true });
  return [{ text: ' along with the college athletic team of ' }, ...parts, { text: ' athletes' }];
}

export interface SignOff {
  signature: PDFImage;
  seal: PDFImage;
  /** Round college seal, stamped in the middle of the page level with the sign-off */
  collegeSeal: PDFImage;
}

export async function loadSignOff(doc: PDFDocument): Promise<SignOff> {
  const [sig, seal, round] = await Promise.all([asset('principal-signature.png'), asset('principal-seal.png'), asset('college-seal.png')]);
  return { signature: await doc.embedPng(sig), seal: await doc.embedPng(seal), collegeSeal: await doc.embedPng(round) };
}

/**
 * Principal's sign-off right after the text, at the right: the signature, then the office seal
 * (PRINCIPAL, Dr. ACS College of Engineering, address) under it, and the round college seal in the
 * middle of the page at the same height. Returns the y below it.
 */
export function drawPrincipalSignOff(page: PDFPage, signOff: SignOff, top: number, opts: { margin?: number; sealWidth?: number; floor?: number } = {}) {
  const M = opts.margin ?? MARGIN;
  const { signature, seal } = signOff;
  // Height per point of seal width; shrink the block when it would reach the footer (floor)
  const SIG_H = 0.38; // signature height as a share of the seal width
  const perW = SIG_H + seal.height / seal.width;
  let sealW = opts.sealWidth ?? 175;
  if (opts.floor !== undefined && top - 4 - sealW * perW < opts.floor) sealW = Math.max(110, (top - 4 - opts.floor) / perW);
  const sealH = (sealW * seal.height) / seal.width;
  const sigH = sealW * SIG_H;
  const sigW = (sigH * signature.width) / signature.height;
  const bx = A4.w - M - sealW;
  const sigY = top - sigH;
  page.drawImage(signature, { x: bx + (sealW - sigW) / 2, y: sigY, width: sigW, height: sigH });
  const sealY = sigY - 4 - sealH;
  page.drawImage(seal, { x: bx, y: sealY, width: sealW, height: sealH });
  // Round college seal: centred across the page, at the middle height of the sign-off (user, 9 Dec)
  const { collegeSeal } = signOff;
  const rW = sealW * 0.48;
  const rH = (rW * collegeSeal.height) / collegeSeal.width;
  page.drawImage(collegeSeal, { x: (A4.w - rW) / 2, y: (top + sealY) / 2 - rH / 2, width: rW, height: rH });
  return sealY;
}

export interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
}

/** A word is one or more runs with no space between them ("28" + "th") */
type Piece = { text: string; font: PDFFont; size: number; rise: number };
type Word = { pieces: Piece[]; width: number };

/** The standard PDF fonts only know plain Latin text: fold accents and odd punctuation */
export function pdfSafe(s: string) {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/[^\x20-\x7e]/g, '');
}

function toWords(runs: Run[], fonts: Fonts, fontSize = FONT_SIZE): Word[] {
  const words: Word[] = [];
  let current: Word | null = null;
  for (const r of runs) {
    const font = r.bold ? fonts.bold : fonts.regular;
    const size = r.sup ? fontSize * 0.62 : fontSize;
    const rise = r.sup ? fontSize * 0.4 : 0;
    // Split keeping spaces as separators: "a b " → ["a", " ", "b", " "]
    for (const part of pdfSafe(r.text).split(/(\s+)/)) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        current = null;
        continue;
      }
      if (!current) {
        current = { pieces: [], width: 0 };
        words.push(current);
      }
      const width = font.widthOfTextAtSize(part, size);
      current.pieces.push({ text: part, font, size, rise });
      current.width += width;
    }
  }
  return words;
}

/** Justified paragraph with a first-line indent; returns the y below the last line */
function drawParagraph(page: PDFPage, words: Word[], fonts: Fonts, top: number, opts: { size?: number; line?: number; margin?: number; indent?: number } = {}) {
  const FONT = opts.size ?? FONT_SIZE;
  const LINE_H = opts.line ?? LINE;
  const M = opts.margin ?? MARGIN;
  const IND = opts.indent ?? INDENT;
  const space = fonts.regular.widthOfTextAtSize(' ', FONT);
  const full = A4.w - M * 2;
  let y = top;
  let i = 0;
  let first = true;
  while (i < words.length) {
    const indent = first ? IND : 0;
    const avail = full - indent;
    const line: Word[] = [];
    let w = 0;
    while (i < words.length) {
      const add = (line.length ? space : 0) + words[i].width;
      if (line.length && w + add > avail) break;
      line.push(words[i]);
      w += add;
      i++;
    }
    const last = i >= words.length;
    const gap = !last && line.length > 1 ? space + (avail - w) / (line.length - 1) : space;
    let x = M + indent;
    for (const word of line) {
      let px = x;
      for (const p of word.pieces) {
        page.drawText(p.text, { x: px, y: y + p.rise, size: p.size, font: p.font, color: rgb(0, 0, 0) });
        px += p.font.widthOfTextAtSize(p.text, p.size);
      }
      x += word.width + gap;
    }
    y -= LINE_H;
    first = false;
  }
  return y;
}

/** Rich text paragraph (bold / superscript runs), justified, first line indented */
export function drawRichParagraph(page: PDFPage, runs: Run[], fonts: Fonts, top: number, opts: { size?: number; line?: number; margin?: number; indent?: number } = {}) {
  return drawParagraph(page, toWords(runs, fonts, opts.size), fonts, top, opts);
}

export async function asset(name: string) {
  return readFile(path.join(process.cwd(), 'public', 'attendance', name));
}

function drawPage(doc: PDFDocument, fonts: Fonts, header: PDFImage, footer: PDFImage, signOff: SignOff, college: AttendanceCollege, person: { name: string; designation: string } | null) {
  const page = doc.addPage([A4.w, A4.h]);

  // Letterhead: full text width, 24 pt from the top edge
  const hw = A4.w - 48;
  const hh = (hw * header.height) / header.width;
  page.drawImage(header, { x: 24, y: A4.h - 24 - hh, width: hw, height: hh });

  const fw = A4.w - 48;
  const fh = (fw * footer.height) / footer.width;
  page.drawImage(footer, { x: 24, y: 20, width: fw, height: fh });

  // Title, bold and underlined, centred
  const title = 'ATTENDANCE CERTIFICATE';
  const tSize = 14;
  const tw = fonts.bold.widthOfTextAtSize(title, tSize);
  const ty = A4.h - 24 - hh - 80;
  page.drawText(title, { x: (A4.w - tw) / 2, y: ty, size: tSize, font: fonts.bold });
  page.drawLine({ start: { x: (A4.w - tw) / 2, y: ty - 2.5 }, end: { x: (A4.w + tw) / 2, y: ty - 2.5 }, thickness: 0.9 });

  const name = person?.name || '______________________________';
  const designation = person?.designation || 'Physical Education Director';
  const y = drawParagraph(page, toWords(certificateRuns(name, designation, college.line, college.men, college.women), fonts), fonts, ty - 50);

  // Signature and seal right after the text (user, 9 Dec)
  drawPrincipalSignOff(page, signOff, y + 4, { floor: 20 + fh + 8 });
}

/** One page per person of every college given; a college with nobody named gets one blank-name page */
export async function buildAttendancePdf(colleges: AttendanceCollege[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle('Attendance Certificates · Dr. ACS-AURA 2026');
  doc.setAuthor('Dr. ACS College of Engineering');
  doc.setCreator('VTU SportsOS');

  const [regular, bold, headerBytes, footerBytes] = await Promise.all([
    doc.embedFont(StandardFonts.TimesRoman),
    doc.embedFont(StandardFonts.TimesRomanBold),
    asset('letterhead-header.jpg'),
    asset('letterhead-footer.png'),
  ]);
  const header = await doc.embedJpg(headerBytes);
  const footer = await doc.embedPng(footerBytes);
  const fonts = { regular, bold };
  const signOff = await loadSignOff(doc);

  for (const c of colleges) {
    if (c.people.length === 0) drawPage(doc, fonts, header, footer, signOff, c, null);
    for (const p of c.people) drawPage(doc, fonts, header, footer, signOff, c, p);
  }
  return doc.save();
}
