import { generateHybridText } from '@/lib/ai/hybridClient';
import { calculateLineItem, calculateInvoiceSummary } from '@/lib/ai/vernacularParser';
import type { InferenceRoute, InvoiceLineItem, SupportedLanguage } from '@/types/invoice';

export interface CloudEnrichmentResult {
  items: InvoiceLineItem[];
  subtotal: number;
  totalGst: number;
  grandTotal: number;
  gstComplianceNote: string;
  translatedBuyerNote: string;
  route: InferenceRoute;
  latencyMs: number;
  modelUsed: string;
}

interface RawEnrichedItem {
  id?: string;
  hsnCode?: string;
  gstRate?: number;
  standardizedName?: string;
}

interface RawEnrichmentPayload {
  auditedItems?: RawEnrichedItem[];
  gstComplianceNote?: string;
  translatedBuyerNote?: string;
}

const LANGUAGE_LABELS: Record<SupportedLanguage, string> = {
  hinglish: 'Polite conversational Hinglish (Hindi + English mix in Roman script)',
  hindi: 'Polite Indian business Hindi (Devanagari script)',
  english: 'Professional Indian business English',
  bengali: 'Polite Indian business Bengali (Bengali script)',
  marathi: 'Polite Indian business Marathi (Devanagari script)',
  tamil: 'Polite Indian business Tamil (Tamil script)',
};

function extractJsonObject(rawText: string): RawEnrichmentPayload {
  const cleaned = rawText
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');

  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('Cloud enrichment response did not contain valid JSON.');
  }

  return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as RawEnrichmentPayload;
}

function buildOfflineFallbackPitch(
  buyerName: string,
  documentType: 'QUOTE' | 'TAX_INVOICE',
  items: InvoiceLineItem[],
  grandTotal: number
): string {
  const docLabel = documentType === 'QUOTE' ? 'Quotation' : 'Tax Invoice';
  const itemLines = items
    .map(
      (item, idx) =>
        `${idx + 1}. ${item.name} (${item.quantity} ${item.unit}) - ₹${item.totalAmount.toLocaleString('en-IN')}`
    )
    .join('\n');

  return `Namaste ${buyerName},\nAapka ${docLabel} ready hai:\n${itemLines}\n\nGrand Total (incl. GST): ₹${grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}\nDhanyavaad!`;
}

export async function enrichInvoiceWithCloud(params: {
  items: InvoiceLineItem[];
  buyerName: string;
  documentType: 'QUOTE' | 'TAX_INVOICE';
  targetLanguage: SupportedLanguage;
}): Promise<CloudEnrichmentResult> {
  const { items, buyerName, documentType, targetLanguage } = params;
  const start = performance.now();

  const compactItems = items.map((item) => ({
    id: item.id,
    name: item.name,
    quantity: item.quantity,
    unit: item.unit,
    unitPrice: item.unitPrice,
    currentHsn: item.hsnCode,
    currentGstRate: item.gstRate,
  }));

  const prompt = `You are an Indian GST tax auditor and multilingual merchant assistant.
Given the extracted invoice line items below, perform two tasks and return ONLY valid JSON:

Task 1 (HSN & GST Audit):
- Verify or correct the 4-digit Indian HSN code and applicable GST slab (must be one of: 0, 5, 12, 18, 28) for each item ID.
- Standardize the English item name cleanly if needed.

Task 2 (Multilingual Buyer WhatsApp Message):
- Write a concise, polite, ready-to-send WhatsApp message for "${buyerName}" summarizing this ${documentType === 'QUOTE' ? 'Quotation' : 'Tax Invoice'} in: ${LANGUAGE_LABELS[targetLanguage]}.
- Include item count, key items, and mention that GST is included. Keep it under 450 characters.

Return ONLY this JSON schema:
{
  "auditedItems": [
    {
      "id": "exact-item-id-from-input",
      "standardizedName": "string",
      "hsnCode": "4-digit string",
      "gstRate": number
    }
  ],
  "gstComplianceNote": "1-sentence summary of HSN/GST slab verification",
  "translatedBuyerNote": "Multilingual WhatsApp message string"
}

Input Items:
${JSON.stringify(compactItems)}`;

  try {
    const cloudRes = await generateHybridText(prompt, { forceCloud: true, jsonMode: true });
    const parsed = extractJsonObject(cloudRes.text);

    const auditMap = new Map<string, RawEnrichedItem>();
    if (Array.isArray(parsed.auditedItems)) {
      for (const entry of parsed.auditedItems) {
        if (entry.id) {
          auditMap.set(entry.id, entry);
        }
      }
    }

    const enrichedItems: InvoiceLineItem[] = items.map((existing) => {
      const audit = auditMap.get(existing.id);
      if (!audit) return existing;

      return calculateLineItem({
        ...existing,
        name: audit.standardizedName?.trim() || existing.name,
        hsnCode: audit.hsnCode?.trim() || existing.hsnCode,
        gstRate: typeof audit.gstRate === 'number' ? audit.gstRate : existing.gstRate,
      });
    });

    const { subtotal, totalGst, grandTotal } = calculateInvoiceSummary(enrichedItems);

    return {
      items: enrichedItems,
      subtotal,
      totalGst,
      grandTotal,
      gstComplianceNote:
        parsed.gstComplianceNote?.trim() ||
        'Verified 4-digit Indian HSN classifications and GST tax slabs via Cloud Gemini.',
      translatedBuyerNote:
        parsed.translatedBuyerNote?.trim() ||
        buildOfflineFallbackPitch(buyerName, documentType, enrichedItems, grandTotal),
      route: cloudRes.route,
      latencyMs: cloudRes.latencyMs,
      modelUsed: cloudRes.modelUsed,
    };
  } catch (err) {
    console.warn('[BhashaBill] Cloud enrichment unavailable (offline), using local pitch fallback:', err);
    const { subtotal, totalGst, grandTotal } = calculateInvoiceSummary(items);
    return {
      items,
      subtotal,
      totalGst,
      grandTotal,
      gstComplianceNote:
        'Offline mode active — retained local Gemini Nano HSN/GST estimates (will sync when online).',
      translatedBuyerNote: buildOfflineFallbackPitch(buyerName, documentType, items, grandTotal),
      route: 'OFFLINE_FALLBACK',
      latencyMs: Math.round(performance.now() - start),
      modelUsed: 'offline-pitch-template',
    };
  }
}