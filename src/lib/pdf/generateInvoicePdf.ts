import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { InvoiceDocument } from '@/types/invoice';

function formatRs(amount: number): string {
  return `Rs. ${amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function downloadInvoicePdf(invoice: InvoiceDocument): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const isQuote = invoice.documentType === 'QUOTE';

  // Top Header Banner
  doc.setFillColor(15, 23, 42); // Slate-900
  doc.rect(0, 0, pageWidth, 38, 'F');

  doc.setTextColor(16, 185, 129); // Emerald-500
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(invoice.sellerName || 'BhashaBill Merchant', 14, 15);

  doc.setTextColor(203, 213, 225); // Slate-300
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  if (invoice.sellerGstin) {
    doc.text(`GSTIN: ${invoice.sellerGstin}`, 14, 22);
  }
  if (invoice.sellerAddress) {
    doc.text(invoice.sellerAddress, 14, 28);
  }

  // Right Document Type Badge
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(isQuote ? 'QUOTATION / ESTIMATE' : 'GST TAX INVOICE', pageWidth - 14, 15, {
    align: 'right',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(148, 163, 184);
  doc.text(`Doc #: ${invoice.invoiceNumber}`, pageWidth - 14, 22, { align: 'right' });
  const dateLabel = new Date(invoice.createdAt).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  doc.text(`Date: ${dateLabel}`, pageWidth - 14, 28, { align: 'right' });

  // Bill To Section
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('BILL TO / PARTY DETAILS:', 14, 48);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Party Name: ${invoice.buyerName || 'Walk-in Customer'}`, 14, 54);
  if (invoice.buyerPhone) {
    doc.text(`Phone: ${invoice.buyerPhone}`, 14, 60);
  }
  if (invoice.buyerState) {
    doc.text(`Place of Supply: ${invoice.buyerState}`, 14, invoice.buyerPhone ? 66 : 60);
  }

  // Line Items Table
  const tableRows = invoice.items.map((item, idx) => [
    String(idx + 1),
    item.vernacularNote ? `${item.name}\n(${item.vernacularNote})` : item.name,
    item.hsnCode || '9999',
    `${item.quantity} ${item.unit}`,
    formatRs(item.unitPrice),
    `${item.gstRate}%`,
    formatRs(item.gstAmount),
    formatRs(item.totalAmount),
  ]);

  autoTable(doc, {
    startY: 74,
    head: [['#', 'Item Description', 'HSN', 'Qty', 'Rate', 'GST', 'Tax Amt', 'Total']],
    body: tableRows,
    theme: 'grid',
    headStyles: {
      fillColor: [16, 185, 129],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    bodyStyles: {
      fontSize: 8.5,
      textColor: [30, 41, 59],
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 56 },
      2: { cellWidth: 16, halign: 'center' },
      3: { cellWidth: 20, halign: 'right' },
      4: { cellWidth: 22, halign: 'right' },
      5: { cellWidth: 14, halign: 'right' },
      6: { cellWidth: 22, halign: 'right' },
      7: { cellWidth: 24, halign: 'right', fontStyle: 'bold' },
    },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 150;

  // Shaded Right-Aligned GST Tax Summary Box (Zero Overlap)
  const boxWidth = 82;
  const boxX = pageWidth - 14 - boxWidth;
  const boxY = finalY + 8;
  const halfGst = invoice.totalGst / 2;

  doc.setFillColor(248, 250, 252); // Slate-50
  doc.setDrawColor(203, 213, 225); // Slate-300
  doc.roundedRect(boxX, boxY, boxWidth, 34, 2, 2, 'FD');

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);

  doc.text('Taxable Subtotal:', boxX + 4, boxY + 6.5);
  doc.text(formatRs(invoice.subtotal), pageWidth - 18, boxY + 6.5, { align: 'right' });

  doc.text('CGST (Central Tax):', boxX + 4, boxY + 12.5);
  doc.text(formatRs(halfGst), pageWidth - 18, boxY + 12.5, { align: 'right' });

  doc.text('SGST (State Tax):', boxX + 4, boxY + 18.5);
  doc.text(formatRs(halfGst), pageWidth - 18, boxY + 18.5, { align: 'right' });

  doc.setDrawColor(148, 163, 184);
  doc.line(boxX + 4, boxY + 22, pageWidth - 18, boxY + 22);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('GRAND TOTAL:', boxX + 4, boxY + 29);
  doc.setTextColor(5, 150, 105);
  doc.text(formatRs(invoice.grandTotal), pageWidth - 18, boxY + 29, { align: 'right' });

  // Merchant Note (Below Summary Box)
  if (invoice.translatedBuyerNote) {
    const noteY = boxY + 42;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text('Merchant Note:', 14, noteY);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    const wrapped = doc.splitTextToSize(invoice.translatedBuyerNote, pageWidth - 28);
    doc.text(wrapped, 14, noteY + 5);
  }

  // Footer Provenance
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Generated offline-ready via BhashaBill (Firebase AI Logic • Route: ${invoice.inferenceRoute})`,
    14,
    pageHeight - 10
  );

  const safeBuyer = (invoice.buyerName || 'Customer').replace(/[^a-zA-Z0-9]/g, '_').slice(0, 18);
  doc.save(`BhashaBill_${invoice.invoiceNumber}_${safeBuyer}.pdf`);
}