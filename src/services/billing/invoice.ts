/**
 * src/services/billing/invoice.ts
 * Client-side PDF invoice generator using jsPDF.
 * Generates a professional Vyxel-branded invoice.
 */

import { jsPDF } from 'jspdf';
import type { InvoiceData } from './types';

// Logo will be loaded at runtime from /vyxel-logo-transparent.webp
let cachedLogoData: string | null = null;
const CACHE_KEY = 'vyxel_invoice_logo';

/**
 * Loads the Vyxel logo as a base64 string for PDF generation.
 * Caches the result in localStorage to avoid repeated fetch requests.
 */
async function loadLogo(): Promise<string | null> {
    if (cachedLogoData) return cachedLogoData;

    try {
        const cached = localStorage.getItem(CACHE_KEY);
        if (cached) {
            cachedLogoData = cached;
            return cached;
        }

        const response = await fetch('/vyxel-logo-transparent.webp');
        if (!response.ok) {
            console.warn('[invoice] Failed to fetch logo:', response.statusText);
            return null;
        }
        const blob = await response.blob();
        return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => {
            };
            reader.onerror = () => resolve(null);
            reader.readAsDataURL(blob);
        });
    } catch {
        console.warn('[invoice] Failed to load logo');
        return null;
    }
}

/**
 * Format a number as DZD currency.
 */
function formatDZD(amount: number): string {
    return new Intl.NumberFormat('en-US', {
        style: 'decimal',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(amount) + ' DA';
}

/**
 * Generate a professional PDF invoice and trigger download.
 */
export async function generateInvoicePDF(data: InvoiceData): Promise<void> {
    const doc = new jsPDF('p', 'mm', 'a4');
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 20;
    const contentWidth = pageWidth - margin * 2;
    let y = margin;

    // ─── Load Logo ───────────────────────────────────────────
    const logoDataUrl = await loadLogo();

    // ─── Header Background ──────────────────────────────────
    doc.setFillColor(10, 15, 30); // Dark navy background
    doc.rect(0, 0, pageWidth, 60, 'F');

    // ─── Logo ────────────────────────────────────────────────
    if (logoDataUrl) {
        try {
            doc.addImage(logoDataUrl, 'PNG', margin, 12, 36, 36);
        } catch {
            // Fallback to text if image fails
            doc.setTextColor(255, 255, 255);
            doc.setFontSize(24);
            doc.setFont('helvetica', 'bold');
            doc.text('Vyxel', margin, 35);
        }
    } else {
        doc.setTextColor(255, 255, 255);
        doc.setFontSize(24);
        doc.setFont('helvetica', 'bold');
        doc.text('Vyxel', margin, 35);
    }

    // ─── Invoice Title (right side of header) ────────────────
    doc.setTextColor(100, 200, 200);
    doc.setFontSize(28);
    doc.setFont('helvetica', 'bold');
    doc.text('INVOICE', pageWidth - margin, 28, { align: 'right' });

    doc.setTextColor(150, 160, 180);
    doc.setFontSize(10);
    doc.text(`#${data.invoiceNumber}`, pageWidth - margin, 38, { align: 'right' });

    y = 72;

    // ─── Company Info ────────────────────────────────────────
    doc.setTextColor(80, 90, 110);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text('Vyxel Flow', margin, y);
    doc.text('AI-Powered Business Automation', margin, y + 5);
    doc.text('vyxelflow.com', margin, y + 10);

    // ─── Invoice Details (right side) ────────────────────────
    doc.setTextColor(40, 45, 60);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'bold');

    const detailsX = pageWidth - margin;
    doc.text(`Date: ${data.date}`, detailsX, y, { align: 'right' });
    doc.text(`Status: ${data.status.toUpperCase()}`, detailsX, y + 6, { align: 'right' });
    if (data.paymentMethod) {
        doc.text(`Method: ${data.paymentMethod.toUpperCase()}`, detailsX, y + 12, { align: 'right' });
    }

    y += 28;

    // ─── Divider ─────────────────────────────────────────────
    doc.setDrawColor(220, 225, 235);
    doc.setLineWidth(0.5);
    doc.line(margin, y, pageWidth - margin, y);
    y += 10;

    // ─── Bill To Section ─────────────────────────────────────
    doc.setTextColor(80, 90, 110);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.text('BILL TO', margin, y);
    y += 6;

    doc.setTextColor(40, 45, 60);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');
    doc.text(data.customerName, margin, y);
    y += 5;

    doc.setFontSize(10);
    doc.setTextColor(100, 110, 130);
    doc.text(data.customerEmail, margin, y);
    y += 15;

    // ─── Items Table ─────────────────────────────────────────
    // Table header
    doc.setFillColor(245, 247, 250);
    doc.rect(margin, y, contentWidth, 10, 'F');

    doc.setTextColor(80, 90, 110);
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');

    const col1 = margin + 4;
    const col2 = margin + contentWidth * 0.55;
    const col3 = margin + contentWidth * 0.75;
    const col4 = margin + contentWidth - 4;

    doc.text('Item', col1, y + 7);
    doc.text('Qty', col2, y + 7);
    doc.text('Period', col3, y + 7);
    doc.text('Amount', col4, y + 7, { align: 'right' });

    y += 14;

    // Table row
    doc.setTextColor(30, 35, 50);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`${data.planName} Plan — ${data.billingCycle || 'Monthly'}`, col1, y);
    doc.text('1', col2, y);
    doc.text(data.billingCycle === 'annual' ? '365 days' : '30 days', col3, y);
    doc.setFont('helvetica', 'bold');
    doc.text(formatDZD(data.amount), col4, y, { align: 'right' });

    y += 12;

    // ─── Divider ─────────────────────────────────────────────
    doc.setDrawColor(220, 225, 235);
    doc.line(margin, y, pageWidth - margin, y);
    y += 8;

    // ─── Totals ──────────────────────────────────────────────
    const totalsX = pageWidth - margin - 60;

    doc.setTextColor(100, 110, 130);
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text('Subtotal:', totalsX, y);
    doc.text(formatDZD(data.amount), col4, y, { align: 'right' });
    y += 6;

    doc.text('Tax (0%):', totalsX, y);
    doc.text(formatDZD(0), col4, y, { align: 'right' });
    y += 8;

    // Total line
    doc.setFillColor(10, 15, 30);
    doc.rect(totalsX - 4, y - 4, contentWidth - totalsX + margin + 4, 14, 'F');

    doc.setTextColor(100, 200, 200);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('TOTAL:', totalsX, y + 5);
    doc.setTextColor(255, 255, 255);
    doc.text(formatDZD(data.amount), col4, y + 5, { align: 'right' });

    y += 24;

    // ─── Transaction Details ─────────────────────────────────
    doc.setTextColor(80, 90, 110);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.text(`Transaction ID: ${data.checkoutId}`, margin, y);
    y += 4;
    doc.text(`Currency: ${data.currency.toUpperCase()}`, margin, y);

    // ─── Footer ─────────────────────────────────────────────
    const footerY = doc.internal.pageSize.getHeight() - 25;

    doc.setDrawColor(220, 225, 235);
    doc.line(margin, footerY, pageWidth - margin, footerY);

    doc.setTextColor(150, 160, 180);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.text(
        'Thank you for your business! This invoice was generated automatically by Vyxel.',
        pageWidth / 2,
        footerY + 6,
        { align: 'center' }
    );
    doc.text(
        'Powered by Vyxel Flow • vyxelflow.com',
        pageWidth / 2,
        footerY + 11,
        { align: 'center' }
    );

    // ─── Generate filename and download ──────────────────────
    const filename = `Vyxel_Invoice_${data.invoiceNumber}_${data.planName}.pdf`;
    doc.save(filename);
}

/**
 * Build invoice data from a payment record + user info.
 * Convenience helper for the PaymentModal and History table.
 */
export function buildInvoiceData(
    payment: {
        id: string;
        amount: number;
        status: string;
        payment_method: string | null;
        chargily_checkout_id: string | null;
        created_at: string;
        paid_at: string | null;
    },
    planName: string,
    userName: string,
    userEmail: string
): InvoiceData {
    const date = payment.paid_at || payment.created_at;
    const invoiceNumber = `INV-${new Date(date).getFullYear()}-${payment.id.slice(0, 8).toUpperCase()}`;

    return {
        invoiceNumber,
        date: new Date(date).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
        }),
        customerName: userName,
        customerEmail: userEmail,
        planName,
        amount: payment.amount,
        currency: 'dzd',
        paymentMethod: payment.payment_method,
        checkoutId: payment.chargily_checkout_id || payment.id,
        status: payment.status,
    };
}
