import { generateHybridText } from '@/lib/ai/hybridClient';
import type { InferenceRoute, InvoiceLineItem, SupportedLanguage } from '@/types/invoice';

export interface ParsedVernacularResult {
  documentType: 'QUOTE' | 'TAX_INVOICE';
  buyerName: string;
  buyerPhone: string;
  buyerState: string;
  items: InvoiceLineItem[];
  subtotal: number;
  totalGst: number;
  grandTotal: number;
  route: InferenceRoute;
  latencyMs: number;
  modelUsed: string;
}

interface RawParsedItem {
  name?: string;
  vernacularNote?: string;
  quantity?: number | string;
  unit?: string;
  unitPrice?: number | string;
  hsnCode?: string;
  gstRate?: number | string;
}

interface RawParsedPayload {
  documentType?: string;
  buyerName?: string;
  buyerPhone?: string;
  buyerState?: string;
  items?: RawParsedItem[];
}

function createSafeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `item_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Deterministically computes taxable value, GST amount, and line total
 * so financial math is 100% immune to LLM arithmetic drift.
 */
export function calculateLineItem(
  raw: Omit<InvoiceLineItem, 'taxableAmount' | 'gstAmount' | 'totalAmount'>
): InvoiceLineItem {
  const quantity = Math.max(0, Number(raw.quantity) || 1);
  const unitPrice = Math.max(0, Number(raw.unitPrice) || 0);
  const gstRate = [0, 5, 12, 18, 28].includes(Number(raw.gstRate)) ? Number(raw.gstRate) : 18;

  const taxableAmount = roundCurrency(quantity * unitPrice);
  const gstAmount = roundCurrency((taxableAmount * gstRate) / 100);
  const totalAmount = roundCurrency(taxableAmount + gstAmount);

  return {
    ...raw,
    quantity,
    unitPrice,
    gstRate,
    taxableAmount,
    gstAmount,
    totalAmount,
  };
}

export function calculateInvoiceSummary(items: InvoiceLineItem[]): {
  subtotal: number;
  totalGst: number;
  grandTotal: number;
} {
  const subtotal = roundCurrency(items.reduce((acc, item) => acc + item.taxableAmount, 0));
  const totalGst = roundCurrency(items.reduce((acc, item) => acc + item.gstAmount, 0));
  const grandTotal = roundCurrency(subtotal + totalGst);
  return { subtotal, totalGst, grandTotal };
}

/**
 * Safely extracts and parses JSON even if the model wraps output in markdown fences
 * or conversational text.
 */
function extractJsonObject(rawText: string): RawParsedPayload {
  const cleaned = rawText
    .replace(/```json/gi, '')
    .replace(/```/g, '')
    .trim();

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');

  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('Model response did not contain a valid JSON object.');
  }

  const jsonSlice = cleaned.slice(firstBrace, lastBrace + 1);
  return JSON.parse(jsonSlice) as RawParsedPayload;
}

/**
 * Built-in deterministic regex parser used only if both network and local Nano are unavailable.
 */
function parseVernacularOfflineHeuristic(rawNote: string): RawParsedPayload {
  const lines = rawNote
    .split(/[\n,;]+/)
    .map((line) => line.trim())
    .filter(Boolean);

  const items: RawParsedItem[] = [];

  for (const line of lines) {
    // Matches patterns like: "10 bora cement 380" or "2 kg basmati chawal 120"
    const match = line.match(
      /(\d+(?:\.\d+)?)\s*(kg|kilo|bora|bag|bags|pcs|piece|nag|box|dibba|ltr|litre|mtr|meter|set)?\s+([a-zA-Z\u0900-\u097F\s-]+?)\s+(?:@|rs\.?|₹|rate|ke bhav se|ka|for)?\s*(\d+(?:\.\d+)?)/i
    );

    if (match) {
      items.push({
        quantity: Number(match[1]),
        unit: (match[2] || 'pcs').toLowerCase(),
        name: match[3].trim(),
        vernacularNote: line,
        unitPrice: Number(match[4]),
        hsnCode: '9999',
        gstRate: 18,
      });
    }
  }

  return {
    documentType: /quote|quotation|estimate|bhav|rate/i.test(rawNote) ? 'QUOTE' : 'TAX_INVOICE',
    buyerName: 'Walk-in Customer',
    buyerPhone: '',
    buyerState: 'Maharashtra',
    items,
  };
}

function buildVernacularExtractionPrompt(rawNote: string, language: SupportedLanguage): string {
  return `You are an expert Indian merchant billing parser. Convert rough shopkeeper notes written in Hinglish, Hindi, or regional Indian languages into clean structured JSON for an invoice or quotation.

Rules:
1. Return ONLY valid JSON matching the exact schema below. Do not include explanations.
2. Normalize vernacular units cleanly: "kilo" -> "kg", "bora"/"katta" -> "bag", "nag"/"peice" -> "pcs", "dibba"/"peti" -> "box", "litre" -> "ltr".
3. Translate item names into clean English billing titles while keeping the original phrase in "vernacularNote".
4. Extract buyerName and buyerPhone if mentioned (otherwise use "Walk-in Customer" and "").
5. Set "documentType" to "QUOTE" if words like quote, estimate, quotation, bhav, rate list appear; otherwise "TAX_INVOICE".
6. Estimate a realistic Indian GST slab (0, 5, 12, or 18) and 4-digit HSN code for each item.

Schema:
{
  "documentType": "QUOTE" | "TAX_INVOICE",
  "buyerName": "string",
  "buyerPhone": "string",
  "buyerState": "string",
  "items": [
    {
      "name": "string",
      "vernacularNote": "string",
      "quantity": number,
      "unit": "string",
      "unitPrice": number,
      "hsnCode": "string",
      "gstRate": number
    }
  ]
}

Example Input:
"Sharma Hardware (9876543210) ko quotation bhejna hai: 10 bora UltraTech cement 380 ke bhav se, 50 kilo TMT sariya 65 rupaye kg, 2 dibba Asian Paints primer 450 each"

Example Output:
{
  "documentType": "QUOTE",
  "buyerName": "Sharma Hardware",
  "buyerPhone": "9876543210",
  "buyerState": "Delhi",
  "items": [
    { "name": "UltraTech Cement (50kg Bag)", "vernacularNote": "10 bora UltraTech cement 380 ke bhav se", "quantity": 10, "unit": "bag", "unitPrice": 380, "hsnCode": "2523", "gstRate": 28 },
    { "name": "TMT Steel Bar (Sariya)", "vernacularNote": "50 kilo TMT sariya 65 rupaye kg", "quantity": 50, "unit": "kg", "unitPrice": 65, "hsnCode": "7214", "gstRate": 18 },
    { "name": "Asian Paints Primer", "vernacularNote": "2 dibba Asian Paints primer 450 each", "quantity": 2, "unit": "box", "unitPrice": 450, "hsnCode": "3209", "gstRate": 18 }
  ]
}

Target Language Context: ${language}
Merchant Note Input:
"${rawNote.replace(/"/g, '\\"')}"`;
}

/**
 * Parses a rough vernacular shopkeeper note into structured GST invoice items
 * using Firebase AI Logic Hybrid Inference (PREFER_ON_DEVICE -> Gemini Nano first).
 */
export async function parseVernacularNote(
  rawNote: string,
  language: SupportedLanguage = 'hinglish',
  options?: { forceCloud?: boolean }
): Promise<ParsedVernacularResult> {
  const trimmed = rawNote.trim();
  if (!trimmed) {
    throw new Error('Please enter a shopkeeper note in Hinglish, Hindi, or English first.');
  }

  const start = performance.now();
  const prompt = buildVernacularExtractionPrompt(trimmed, language);

  let parsedPayload: RawParsedPayload;
  let route: InferenceRoute = 'ON_DEVICE';
  let latencyMs = 0;
  let modelUsed = 'gemini-nano (on-device)';

  try {
    const aiRes = await generateHybridText(prompt, { forceCloud: options?.forceCloud });
    parsedPayload = extractJsonObject(aiRes.text);
    route = aiRes.route;
    latencyMs = aiRes.latencyMs;
    modelUsed = aiRes.modelUsed;
  } catch (aiError) {
    console.warn('[BhashaBill] AI JSON parse failed, activating offline heuristic fallback:', aiError);
    parsedPayload = parseVernacularOfflineHeuristic(trimmed);
    route = 'OFFLINE_FALLBACK';
    latencyMs = Math.round(performance.now() - start);
    modelUsed = 'deterministic-vernacular-fallback';
  }

  const rawItems = Array.isArray(parsedPayload.items) ? parsedPayload.items : [];
  if (rawItems.length === 0) {
    throw new Error(
      'Could not detect billable items. Try including quantity and rate (e.g., "5 kg sugar 45").'
    );
  }

  const items: InvoiceLineItem[] = rawItems.map((raw) =>
    calculateLineItem({
      id: createSafeId(),
      name: (raw.name || 'Unnamed Item').trim(),
      vernacularNote: raw.vernacularNote?.trim() || '',
      quantity: Number(raw.quantity) || 1,
      unit: (raw.unit || 'pcs').trim(),
      unitPrice: Number(raw.unitPrice) || 0,
      hsnCode: (raw.hsnCode || '9999').trim(),
      gstRate: Number(raw.gstRate) ?? 18,
    })
  );

  const { subtotal, totalGst, grandTotal } = calculateInvoiceSummary(items);

  return {
    documentType: parsedPayload.documentType === 'QUOTE' ? 'QUOTE' : 'TAX_INVOICE',
    buyerName: (parsedPayload.buyerName || 'Walk-in Customer').trim(),
    buyerPhone: (parsedPayload.buyerPhone || '').trim(),
    buyerState: (parsedPayload.buyerState || 'India').trim(),
    items,
    subtotal,
    totalGst,
    grandTotal,
    route,
    latencyMs,
    modelUsed,
  };
}