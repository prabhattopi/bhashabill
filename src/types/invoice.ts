export type InferenceRoute = 'ON_DEVICE' | 'IN_CLOUD' | 'OFFLINE_FALLBACK';

export type SupportedLanguage = 'hinglish' | 'hindi' | 'english' | 'bengali' | 'marathi' | 'tamil';

export interface InvoiceLineItem {
  id: string;
  name: string;
  vernacularNote?: string;
  quantity: number;
  unit: string; // e.g., "kg", "pcs", "box", "mtr", "hrs"
  unitPrice: number;
  hsnCode: string;
  gstRate: number; // e.g., 0, 5, 12, 18, 28
  taxableAmount: number;
  gstAmount: number;
  totalAmount: number;
}

export interface InvoiceDocument {
  id: string;
  invoiceNumber: string;
  createdAt: string;
  updatedAt: string;
  documentType: 'QUOTE' | 'TAX_INVOICE';
  sellerName: string;
  sellerGstin?: string;
  sellerAddress?: string;
  buyerName: string;
  buyerPhone?: string;
  buyerState?: string;
  rawVernacularPrompt: string;
  targetLanguage: SupportedLanguage;
  translatedBuyerNote?: string;
  items: InvoiceLineItem[];
  subtotal: number;
  totalGst: number;
  grandTotal: number;
  inferenceRoute: InferenceRoute;
  inferenceLatencyMs: number;
  syncStatus: 'LOCAL_ONLY' | 'SYNCED';
}