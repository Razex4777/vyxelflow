/**
 * exportReport — client-side PDF generation for Director review reports.
 *
 * Replaces the old server-side `vyxel_generate_report` tool (which used
 * Cloudflare Browser Rendering + Puppeteer). This runs entirely in the
 * browser via jsPDF, produces a branded dark-theme PDF, and returns a Blob
 * that can be downloaded or uploaded to Supabase Storage.
 */

import { jsPDF } from 'jspdf';

const ACCENT = '#c5f04a';
const BG_DARK = '#1a1b23';
const BG_CARD = '#22232b';
const TEXT_PRIMARY = '#e8e8e8';
const TEXT_SECONDARY = '#999999';
const TEXT_MUTED = '#666666';
const BORDER = '#333333';

export interface ReportExportOptions {
  /** The page name (e.g. "SmartKey DZ") */
  pageName: string;
  /** ISO date string for the review */
  reviewDate: string;
  /** The full markdown/text content of the Director's review */
  content: string;
  /** Whether this was a scheduled or manual review */
  triggerType?: 'scheduled' | 'manual';
}

/**
 * Generate a branded PDF from a Director review message.
 * Returns a Blob ready for download or Supabase Storage upload.
 */
export function generateDirectorPdf(options: ReportExportOptions): Blob {
  const { pageName, reviewDate, content, triggerType = 'scheduled' } = options;

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  const contentWidth = pageWidth - margin * 2;
  let y = 0;

  // ── Page background (dark) ──
  const drawDarkBg = () => {
    doc.setFillColor(BG_DARK);
    doc.rect(0, 0, pageWidth, pageHeight, 'F');
  };
  drawDarkBg();

  // ── Helper: check page break ──
  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - margin) {
      doc.addPage();
      drawDarkBg();
      y = margin;
    }
  };

  // ── Header ──
  y = margin;
  doc.setFillColor(ACCENT);
  doc.roundedRect(margin, y, 4, 24, 2, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(ACCENT);
  doc.text('Director Shift Review', margin + 12, y + 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(TEXT_MUTED);
  const dateStr = new Date(reviewDate).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  doc.text(dateStr, pageWidth - margin, y + 14, { align: 'right' });

  y += 36;

  // ── Subtitle ──
  doc.setFontSize(11);
  doc.setTextColor(TEXT_SECONDARY);
  doc.text(`Automated audit of ${pageName}`, margin, y + 4);

  // Trigger type badge
  const badgeText = triggerType === 'manual' ? 'MANUAL' : 'SCHEDULED';
  const badgeWidth = doc.getTextWidth(badgeText) + 16;
  doc.setFillColor(triggerType === 'manual' ? '#e8a838' : ACCENT);
  doc.roundedRect(pageWidth - margin - badgeWidth, y - 8, badgeWidth, 16, 8, 8, 'F');
  doc.setFontSize(7);
  doc.setTextColor('#0a0b0d');
  doc.setFont('helvetica', 'bold');
  doc.text(badgeText, pageWidth - margin - badgeWidth / 2, y + 2, { align: 'center' });

  y += 20;

  // ── Separator ──
  doc.setDrawColor(BORDER);
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageWidth - margin, y);
  y += 16;

  // ── Content (markdown-ish text rendering) ──
  const lines = content.split('\n');
  const fontSize = 9;
  const lineHeight = 13;
  doc.setFontSize(fontSize);

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();

    // Skip empty lines (add small gap)
    if (!line.trim()) {
      y += lineHeight * 0.4;
      continue;
    }

    // Headers
    if (line.startsWith('## ')) {
      ensureSpace(lineHeight * 2);
      y += lineHeight * 0.6;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(ACCENT);
      const headerText = line.replace(/^##\s+/, '');
      doc.text(headerText, margin, y);
      y += lineHeight;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(fontSize);
      doc.setTextColor(TEXT_PRIMARY);
      continue;
    }

    if (line.startsWith('# ')) {
      ensureSpace(lineHeight * 2);
      y += lineHeight * 0.5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(TEXT_PRIMARY);
      const headerText = line.replace(/^#\s+/, '');
      doc.text(headerText, margin, y);
      y += lineHeight * 1.2;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(fontSize);
      doc.setTextColor(TEXT_PRIMARY);
      continue;
    }

    if (line.startsWith('### ')) {
      ensureSpace(lineHeight * 1.5);
      y += lineHeight * 0.4;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(TEXT_SECONDARY);
      doc.text(line.replace(/^###\s+/, ''), margin, y);
      y += lineHeight;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(fontSize);
      doc.setTextColor(TEXT_PRIMARY);
      continue;
    }

    // Horizontal rules
    if (/^[-=]{3,}$/.test(line) || /^━+$/.test(line)) {
      ensureSpace(lineHeight);
      doc.setDrawColor(BORDER);
      doc.setLineWidth(0.3);
      doc.line(margin, y - 4, pageWidth - margin, y - 4);
      y += lineHeight * 0.6;
      continue;
    }

    // Table rows
    if (line.startsWith('|') && line.endsWith('|')) {
      const cells = line.split('|').slice(1, -1).map((c) => c.trim());
      const colWidth = contentWidth / cells.length;

      // Detect separator rows (|---|---|...)
      if (cells.every((c) => /^[-:]+$/.test(c))) {
        doc.setDrawColor(BORDER);
        doc.setLineWidth(0.3);
        doc.line(margin, y - 3, pageWidth - margin, y - 3);
        y += lineHeight * 0.4;
        continue;
      }

      ensureSpace(lineHeight);
      // Explicit reset — a preceding badge/header branch may have left a dark
      // or accent text color that would make cells unreadable on the dark bg.
      doc.setTextColor(TEXT_PRIMARY);
      cells.forEach((cell, i) => {
        const x = margin + i * colWidth + 4;
        doc.text(cell, x, y, { maxWidth: colWidth - 8 });
      });
      y += lineHeight;
      continue;
    }

    // Bullet points
    if (line.match(/^[•\-\*]\s/)) {
      const text = line.replace(/^[•\-\*]\s+/, '');
      ensureSpace(lineHeight);
      doc.setFillColor(ACCENT);
      doc.circle(margin + 3, y - 3, 1.5, 'F');
      doc.setTextColor(TEXT_PRIMARY);
      const wrapped = doc.splitTextToSize(text, contentWidth - 12);
      doc.text(wrapped, margin + 12, y);
      y += lineHeight * wrapped.length;
      continue;
    }

    // Regular text
    doc.setTextColor(TEXT_PRIMARY);
    const wrapped = doc.splitTextToSize(line, contentWidth);
    for (const wLine of wrapped) {
      ensureSpace(lineHeight);
      doc.text(wLine, margin, y);
      y += lineHeight;
    }
  }

  // ── Footer on each page ──
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(7);
    doc.setTextColor(TEXT_MUTED);
    doc.setFont('helvetica', 'normal');
    doc.text(
      `VyxelFlow Director · ${pageName} · Page ${i}/${pageCount}`,
      pageWidth / 2,
      pageHeight - 16,
      { align: 'center' },
    );
  }

  return doc.output('blob');
}

/**
 * Trigger a browser download of a PDF Blob.
 */
export function downloadPdf(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Generate a clean filename for a Director report.
 */
export function reportFilename(pageName: string, reviewDate: string): string {
  const date = new Date(reviewDate).toISOString().slice(0, 10);
  const slug = pageName.replace(/[^a-zA-Z0-9]/g, '-').replace(/-+/g, '-').slice(0, 30);
  return `director-report-${slug}-${date}.pdf`;
}
