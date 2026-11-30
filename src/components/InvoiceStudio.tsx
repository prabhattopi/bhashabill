'use client';

import { useEffect, useState } from 'react';
import {
  Sparkles,
  Cpu,
  Cloud,
  ShieldAlert,
  Loader2,
  User,
  Phone,
  Languages,
  CheckCircle2,
  Copy,
  Check,
  Scale,
  Download,
  Save,
  Plus,
  Trash2,
  Store,
  ChevronDown,
  ChevronUp,
  History,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import {
  parseVernacularNote,
  calculateLineItem,
  calculateInvoiceSummary,
} from '@/lib/ai/vernacularParser';
import { enrichInvoiceWithCloud, type CloudEnrichmentResult } from '@/lib/ai/cloudEnricher';
import {
  saveInvoiceToLedger,
  subscribeToUserInvoices,
  deleteInvoiceFromLedger,
} from '@/lib/firebase/invoiceRepository';
import { downloadInvoicePdf } from '@/lib/pdf/generateInvoicePdf';
import { useSellerStore } from '@/store/useSellerStore';
import type {
  InferenceRoute,
  InvoiceDocument,
  InvoiceLineItem,
  SupportedLanguage,
} from '@/types/invoice';

const REALISTIC_PRESETS: {
  label: string;
  language: SupportedLanguage;
  note: string;
}[] = [
  {
    label: 'Kirana Wholesale (Hinglish)',
    language: 'hinglish',
    note: 'Verma Kirana Store (9811223344) ka bill bana do: 5 bora Aashirvaad atta 420 ke bhav se, 15 kilo basmati chawal 115 rupaye kg, aur 2 peti Fortune mustard oil 1650 each.',
  },
  {
    label: 'Hardware & Cement Quote',
    language: 'hinglish',
    note: 'Rakesh Builders ko quotation bhejni hai: 25 bag UltraTech cement 390 rate, 120 kilo TMT sariya 64 rupaye kilo, 4 box PVC pipe fittings 850 per box.',
  },
  {
    label: 'Devanagari Hindi Note',
    language: 'hindi',
    note: 'गुप्ता ट्रेडर्स का पक्का बिल: 10 किलो देसी घी 580 रुपये किलो, 25 किलो चीनी 44 रुपये किलो, और 6 पैकेट चाय पत्ती 140 रुपये प्रति पैकेट।',
  },
];

function generateInvoiceNumber(): string {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(100 + Math.random() * 900);
  return `BB-${y}${m}${d}-${rand}`;
}

export function InvoiceStudio() {
  const seller = useSellerStore();
  const [showSellerPanel, setShowSellerPanel] = useState<boolean>(false);

  // Vernacular Input State
  const [rawNote, setRawNote] = useState<string>(REALISTIC_PRESETS[0].note);
  const [language, setLanguage] = useState<SupportedLanguage>('hinglish');
  const [pitchLanguage, setPitchLanguage] = useState<SupportedLanguage>('hinglish');

  // Active Editable Invoice State (deterministic initial values for Next.js 16 prerender safety)
  const [invoiceId, setInvoiceId] = useState<string>('inv_draft');
  const [invoiceNumber, setInvoiceNumber] = useState<string>('BB-DRAFT-001');
  const [documentType, setDocumentType] = useState<'QUOTE' | 'TAX_INVOICE'>('TAX_INVOICE');
  const [buyerName, setBuyerName] = useState<string>('Verma Kirana Store');
  const [buyerPhone, setBuyerPhone] = useState<string>('9811223344');
  const [buyerState, setBuyerState] = useState<string>('Maharashtra');
  const [items, setItems] = useState<InvoiceLineItem[]>([]);
  const [parseRoute, setParseRoute] = useState<InferenceRoute | null>(null);
  const [parseModel, setParseModel] = useState<string>('');
  const [parseLatency, setParseLatency] = useState<number>(0);

  // Cloud Enrichment & UI Feedback State
  const [parsing, setParsing] = useState<boolean>(false);
  const [enriching, setEnriching] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [saveBanner, setSaveBanner] = useState<string | null>(null);
  const [enrichment, setEnrichment] = useState<CloudEnrichmentResult | null>(null);
  const [copiedPitch, setCopiedPitch] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Saved Offline-First Ledger State
  const [savedInvoices, setSavedInvoices] = useState<InvoiceDocument[]>([]);

useEffect(() => {
    setInvoiceId(`inv_${Date.now()}`);
    setInvoiceNumber(generateInvoiceNumber());

    let unsub: (() => void) | undefined;
    subscribeToUserInvoices((docs) => {
      setSavedInvoices(docs);
    }).then((fn) => {
      unsub = fn;
    });

    return () => {
      unsub?.();
    };
  }, []);

  const { subtotal, totalGst, grandTotal } = calculateInvoiceSummary(items);

  async function handleParse(forceCloud = false) {
    setParsing(true);
    setError(null);
    setEnrichment(null);
    setSaveBanner(null);

    try {
      const parsed = await parseVernacularNote(rawNote, language, { forceCloud });
      setInvoiceId(`inv_${Date.now()}`);
      setInvoiceNumber(generateInvoiceNumber());
      setDocumentType(parsed.documentType);
      setBuyerName(parsed.buyerName);
      setBuyerPhone(parsed.buyerPhone);
      setBuyerState(parsed.buyerState);
      setItems(parsed.items);
      setParseRoute(parsed.route);
      setParseModel(parsed.modelUsed);
      setParseLatency(parsed.latencyMs);
      setPitchLanguage(language);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse vernacular note');
    } finally {
      setParsing(false);
    }
  }

  async function handleCloudEnrich() {
    if (items.length === 0) return;
    setEnriching(true);
    setError(null);

    try {
      const enriched = await enrichInvoiceWithCloud({
        items,
        buyerName,
        documentType,
        targetLanguage: pitchLanguage,
      });
      setEnrichment(enriched);
      setItems(enriched.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cloud enrichment failed');
    } finally {
      setEnriching(false);
    }
  }

  function handleUpdateItem(
    id: string,
    field: keyof Pick<InvoiceLineItem, 'name' | 'hsnCode' | 'quantity' | 'unit' | 'unitPrice' | 'gstRate'>,
    value: string | number
  ) {
    setItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        return calculateLineItem({
          ...item,
          [field]: value,
        });
      })
    );
  }

  function handleAddBlankItem() {
    const newItem = calculateLineItem({
      id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: 'New Item',
      quantity: 1,
      unit: 'pcs',
      unitPrice: 100,
      hsnCode: '9999',
      gstRate: 18,
    });
    setItems((prev) => [...prev, newItem]);
  }

  function handleRemoveItem(id: string) {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }

  function buildCurrentInvoiceDocument(): InvoiceDocument {
    const nowIso = new Date().toISOString();
    return {
      id: invoiceId,
      invoiceNumber,
      createdAt: nowIso,
      updatedAt: nowIso,
      documentType,
      sellerName: seller.sellerName,
      sellerGstin: seller.sellerGstin,
      sellerAddress: seller.sellerAddress,
      buyerName,
      buyerPhone,
      buyerState,
      rawVernacularPrompt: rawNote,
      targetLanguage: pitchLanguage,
      translatedBuyerNote: enrichment?.translatedBuyerNote,
      items,
      subtotal,
      totalGst,
      grandTotal,
      inferenceRoute: parseRoute || 'ON_DEVICE',
      inferenceLatencyMs: parseLatency,
      syncStatus: typeof navigator !== 'undefined' && !navigator.onLine ? 'LOCAL_ONLY' : 'SYNCED',
    };
  }

  function handleDownloadPdf() {
    if (items.length === 0) return;
    const docData = buildCurrentInvoiceDocument();
    downloadInvoicePdf(docData);
  }

  async function handleSaveToLedger() {
    if (items.length === 0) return;
    setSaving(true);
    setSaveBanner(null);
    try {
      const docData = buildCurrentInvoiceDocument();
      const { savedOffline } = await saveInvoiceToLedger(docData);
      setSaveBanner(
        savedOffline
          ? `Saved locally to IndexedDB (${docData.invoiceNumber}) — will auto-sync to Firestore when online.`
          : `Saved & synced to Firestore cloud ledger (${docData.invoiceNumber}).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save invoice');
    } finally {
      setSaving(false);
    }
  }

  function handleLoadSavedInvoice(inv: InvoiceDocument) {
    setInvoiceId(inv.id);
    setInvoiceNumber(inv.invoiceNumber);
    setDocumentType(inv.documentType);
    setBuyerName(inv.buyerName);
    setBuyerPhone(inv.buyerPhone || '');
    setBuyerState(inv.buyerState || 'Maharashtra');
    setRawNote(inv.rawVernacularPrompt);
    setItems(inv.items);
    setParseRoute(inv.inferenceRoute);
    setParseLatency(inv.inferenceLatencyMs);
    setSaveBanner(`Loaded ${inv.invoiceNumber} into studio.`);
    if (inv.translatedBuyerNote) {
      setEnrichment({
        items: inv.items,
        subtotal: inv.subtotal,
        totalGst: inv.totalGst,
        grandTotal: inv.grandTotal,
        gstComplianceNote: 'Loaded from saved Firestore ledger.',
        translatedBuyerNote: inv.translatedBuyerNote,
        route: 'IN_CLOUD',
        latencyMs: 0,
        modelUsed: 'saved-ledger',
      });
    } else {
      setEnrichment(null);
    }
  }

  async function copyPitchToClipboard() {
    if (!enrichment?.translatedBuyerNote) return;
    try {
      await navigator.clipboard.writeText(enrichment.translatedBuyerNote);
      setCopiedPitch(true);
      setTimeout(() => setCopiedPitch(false), 2000);
    } catch {
      // Clipboard fallback ignored
    }
  }

  const cleanPhoneDigits = buyerPhone.replace(/\D/g, '');
  const whatsappShareUrl = enrichment?.translatedBuyerNote
    ? `https://wa.me/${cleanPhoneDigits.length === 10 ? `91${cleanPhoneDigits}` : cleanPhoneDigits}?text=${encodeURIComponent(
        enrichment.translatedBuyerNote
      )}`
    : null;

  return (
    <div className="space-y-6">
      {/* Collapsible Merchant / Shopkeeper GSTIN Profile */}
      <div className="rounded-2xl bg-slate-900/90 border border-slate-800 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowSellerPanel((prev) => !prev)}
          className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-800/40 transition cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <Store className="w-4 h-4 text-emerald-400" />
            <span className="text-xs sm:text-sm font-semibold text-white">
              My Business Profile: <span className="text-emerald-400">{seller.sellerName}</span>
            </span>
            <span className="hidden sm:inline-block text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-400">
              GSTIN: {seller.sellerGstin || 'Unregistered'}
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-xs text-slate-400">
            {showSellerPanel ? 'Hide' : 'Edit Shop Details'}
            {showSellerPanel ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </button>

        {showSellerPanel && (
          <div className="p-5 pt-2 border-t border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block text-slate-400 mb-1">Shop / Business Name</label>
              <input
                type="text"
                value={seller.sellerName}
                onChange={(e) => seller.updateSellerProfile({ sellerName: e.target.value })}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">GSTIN Number</label>
              <input
                type="text"
                value={seller.sellerGstin}
                onChange={(e) => seller.updateSellerProfile({ sellerGstin: e.target.value.toUpperCase() })}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 font-mono text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Shop Phone</label>
              <input
                type="text"
                value={seller.sellerPhone}
                onChange={(e) => seller.updateSellerProfile({ sellerPhone: e.target.value })}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Shop Address</label>
              <input
                type="text"
                value={seller.sellerAddress}
                onChange={(e) => seller.updateSellerProfile({ sellerAddress: e.target.value })}
                className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-2 text-slate-100 focus:border-emerald-500 focus:outline-none"
              />
            </div>
          </div>
        )}
      </div>

      {/* Main Studio Card */}
      <section className="rounded-2xl bg-slate-900/90 border border-slate-800 p-6 space-y-6">
        {/* Step 1: Vernacular Input */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Languages className="w-4 h-4 text-emerald-400" />
                <h3 className="text-base font-semibold text-white">
                  Step 1: Vernacular Note → On-Device Structuring
                </h3>
              </div>
              <p className="text-xs text-slate-400">
                Parses Hinglish, Hindi, or regional shop notes locally on Gemini Nano first (<code>PREFER_ON_DEVICE</code>).
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="studio-lang-select" className="text-xs text-slate-400">
                Dialect:
              </label>
              <select
                id="studio-lang-select"
                value={language}
                onChange={(e) => setLanguage(e.target.value as SupportedLanguage)}
                className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
              >
                <option value="hinglish">Hinglish (Mix)</option>
                <option value="hindi">Hindi (Devanagari)</option>
                <option value="english">Indian English</option>
                <option value="bengali">Bengali</option>
                <option value="marathi">Marathi</option>
                <option value="tamil">Tamil</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-500">Quick Presets:</span>
            {REALISTIC_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setRawNote(preset.note);
                  setLanguage(preset.language);
                  setEnrichment(null);
                }}
                className="text-xs px-3 py-1 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <textarea
            rows={3}
            value={rawNote}
            onChange={(e) => setRawNote(e.target.value)}
            placeholder="Write rough Hinglish/Hindi notes... e.g. Sharma ji ko 10 bora cement 380 ke bhav se..."
            className="w-full rounded-xl bg-slate-950 border border-slate-800 focus:border-emerald-500 focus:outline-none p-3.5 text-sm text-slate-100 placeholder:text-slate-600 leading-relaxed"
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => handleParse(false)}
              disabled={parsing || !rawNote.trim()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-xs transition cursor-pointer"
            >
              {parsing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              Extract Items On-Device (Hybrid Auto)
            </button>

            <button
              type="button"
              onClick={() => handleParse(true)}
              disabled={parsing || !rawNote.trim()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 font-medium text-xs border border-slate-700 transition cursor-pointer"
            >
              <Cloud className="w-4 h-4 text-sky-400" />
              Force Cloud Parse (Gemini 3.5 Flash Lite)
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
            <strong>Notice:</strong> {error}
          </div>
        )}

        {/* Step 2: Editable Invoice / Quotation Studio */}
        {items.length > 0 && (
          <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 sm:p-5 space-y-5">
            {/* Telemetry & Doc Type Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {parseRoute && (
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-semibold ${
                      parseRoute === 'ON_DEVICE'
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : parseRoute === 'IN_CLOUD'
                        ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                        : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                    }`}
                  >
                    {parseRoute === 'ON_DEVICE' ? (
                      <Cpu className="w-3.5 h-3.5" />
                    ) : parseRoute === 'IN_CLOUD' ? (
                      <Cloud className="w-3.5 h-3.5" />
                    ) : (
                      <ShieldAlert className="w-3.5 h-3.5" />
                    )}
                    {parseRoute} {parseModel ? `(${parseModel})` : ''}
                  </span>
                )}

                <span className="font-mono text-slate-400 px-2.5 py-1 rounded-full bg-slate-900 border border-slate-800">
                  {invoiceNumber}
                </span>
              </div>

              <div className="flex items-center gap-3">
                {parseLatency > 0 && (
                  <span className="text-xs font-mono text-slate-500">{parseLatency} ms</span>
                )}
                <select
                  aria-label="Document Type"
                  value={documentType}
                  onChange={(e) => setDocumentType(e.target.value as 'QUOTE' | 'TAX_INVOICE')}
                  className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs font-semibold text-emerald-300 focus:outline-none"
                >
                  <option value="TAX_INVOICE">GST TAX INVOICE</option>
                  <option value="QUOTE">QUOTATION / ESTIMATE</option>
                </select>
              </div>
            </div>

            {/* Editable Buyer Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800 space-y-1">
                <label className="flex items-center gap-1.5 text-slate-400">
                  <User className="w-3.5 h-3.5 text-emerald-400" />
                  Buyer / Party Name
                </label>
                <input
                  type="text"
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-100 font-medium focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800 space-y-1">
                <label className="flex items-center gap-1.5 text-slate-400">
                  <Phone className="w-3.5 h-3.5 text-sky-400" />
                  Buyer WhatsApp / Phone
                </label>
                <input
                  type="text"
                  value={buyerPhone}
                  onChange={(e) => setBuyerPhone(e.target.value)}
                  placeholder="98XXXXXXXX"
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-100 font-medium focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="p-2.5 rounded-lg bg-slate-900/70 border border-slate-800 space-y-1">
                <label className="text-slate-400 block">Place of Supply (State)</label>
                <input
                  type="text"
                  value={buyerState}
                  onChange={(e) => setBuyerState(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1 text-slate-100 font-medium focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            {/* Inline Editable Line-Items Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-2 font-medium min-w-[170px]">Item Description</th>
                    <th className="py-2 px-2 font-medium w-20">HSN</th>
                    <th className="py-2 px-2 font-medium w-16 text-right">Qty</th>
                    <th className="py-2 px-2 font-medium w-16">Unit</th>
                    <th className="py-2 px-2 font-medium w-24 text-right">Rate (₹)</th>
                    <th className="py-2 px-2 font-medium w-20 text-right">GST %</th>
                    <th className="py-2 px-2 font-medium text-right">Total (₹)</th>
                    <th className="py-2 pl-2 font-medium w-8"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {items.map((item) => (
                    <tr key={item.id} className="text-slate-200">
                      <td className="py-2 pr-2">
                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) => handleUpdateItem(item.id, 'name', e.target.value)}
                          className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-white font-medium focus:border-emerald-500 focus:outline-none"
                        />
                        {item.vernacularNote && (
                          <p className="text-[10px] text-slate-500 italic mt-0.5 truncate max-w-[220px]">
                            “{item.vernacularNote}”
                          </p>
                        )}
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="text"
                          value={item.hsnCode}
                          onChange={(e) => handleUpdateItem(item.id, 'hsnCode', e.target.value)}
                          className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 font-mono text-slate-300 focus:border-emerald-500 focus:outline-none"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={item.quantity}
                          onChange={(e) =>
                            handleUpdateItem(item.id, 'quantity', Number(e.target.value))
                          }
                          className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-right font-mono text-slate-100 focus:border-emerald-500 focus:outline-none"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="text"
                          value={item.unit}
                          onChange={(e) => handleUpdateItem(item.id, 'unit', e.target.value)}
                          className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-slate-300 focus:border-emerald-500 focus:outline-none"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          value={item.unitPrice}
                          onChange={(e) =>
                            handleUpdateItem(item.id, 'unitPrice', Number(e.target.value))
                          }
                          className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1 text-right font-mono text-slate-100 focus:border-emerald-500 focus:outline-none"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <select
                          aria-label="GST Rate"
                          value={item.gstRate}
                          onChange={(e) =>
                            handleUpdateItem(item.id, 'gstRate', Number(e.target.value))
                          }
                          className="w-full bg-slate-900 border border-slate-800 rounded px-1.5 py-1 text-right text-slate-200 focus:border-emerald-500 focus:outline-none"
                        >
                          <option value={0}>0%</option>
                          <option value={5}>5%</option>
                          <option value={12}>12%</option>
                          <option value={18}>18%</option>
                          <option value={28}>28%</option>
                        </select>
                      </td>
                      <td className="py-2 px-2 text-right font-mono font-semibold text-emerald-400">
                        ₹{item.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-2 pl-2 text-right">
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item.id)}
                          title="Remove item"
                          className="p-1 text-slate-500 hover:text-rose-400 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-start justify-between gap-4 pt-2">
              <button
                type="button"
                onClick={handleAddBlankItem}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 text-xs transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-emerald-400" />
                Add Line Item
              </button>

              <div className="flex flex-col items-end gap-1 text-xs">
                <div className="flex justify-between w-60 text-slate-400">
                  <span>Taxable Subtotal:</span>
                  <span className="font-mono">
                    ₹{subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex justify-between w-60 text-slate-400">
                  <span>CGST + SGST Total:</span>
                  <span className="font-mono">
                    ₹{totalGst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex justify-between w-60 text-sm font-bold text-white pt-1.5 border-t border-slate-800">
                  <span>Grand Total:</span>
                  <span className="font-mono text-emerald-400">
                    ₹{grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            </div>

            {/* Step 3: Cloud Gemini HSN/GST Audit & Multilingual Pitch */}
            <div className="pt-4 border-t border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Scale className="w-4 h-4 text-sky-400" />
                  <span className="text-xs font-semibold text-white">
                    Step 2: Cloud Gemini HSN/GST Audit &amp; Regional Buyer Pitch
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Buyer WhatsApp Pitch Language"
                    value={pitchLanguage}
                    onChange={(e) => setPitchLanguage(e.target.value as SupportedLanguage)}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                  >
                    <option value="hinglish">Pitch: Hinglish</option>
                    <option value="hindi">Pitch: Hindi (हिन्दी)</option>
                    <option value="bengali">Pitch: Bengali (বাংলা)</option>
                    <option value="marathi">Pitch: Marathi (मराठी)</option>
                    <option value="tamil">Pitch: Tamil (தமிழ்)</option>
                    <option value="english">Pitch: English</option>
                  </select>

                  <button
                    type="button"
                    onClick={handleCloudEnrich}
                    disabled={enriching}
                    className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-xs transition cursor-pointer"
                  >
                    {enriching ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Cloud className="w-3.5 h-3.5" />
                    )}
                    Verify HSN/GST &amp; Generate Pitch (Cloud)
                  </button>
                </div>
              </div>

              {enrichment && (
                <div className="rounded-xl bg-slate-900/90 border border-sky-500/30 p-3.5 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sky-300 font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Enrichment Route: {enrichment.route} ({enrichment.modelUsed})
                    </span>
                    <span className="font-mono text-slate-400">{enrichment.latencyMs} ms</span>
                  </div>

                  <p className="text-slate-300 bg-slate-950/70 p-2.5 rounded-lg border border-slate-800">
                    <strong className="text-sky-400">GST &amp; HSN Audit:</strong>{' '}
                    {enrichment.gstComplianceNote}
                  </p>

                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-slate-400 font-medium">
                        Buyer WhatsApp Summary ({pitchLanguage.toUpperCase()}):
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={copyPitchToClipboard}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] border border-slate-700 transition cursor-pointer"
                        >
                          {copiedPitch ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" />
                              Copied!
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              Copy Text
                            </>
                          )}
                        </button>

                        {whatsappShareUrl && (
                          <a
                            href={whatsappShareUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-[11px] border border-emerald-500/30 transition"
                          >
                            <ExternalLink className="w-3 h-3" />
                            Send via WhatsApp
                          </a>
                        )}
                      </div>
                    </div>
                    <pre className="whitespace-pre-wrap font-sans text-slate-200 bg-slate-950 p-3 rounded-lg border border-slate-800 leading-relaxed">
                      {enrichment.translatedBuyerNote}
                    </pre>
                  </div>
                </div>
              )}
            </div>

            {/* Step 4: Offline PDF Export & Firestore Sync Ledger Actions */}
            <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Download GST PDF (Works Offline)
                </button>

                <button
                  type="button"
                  onClick={handleSaveToLedger}
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white font-semibold text-xs border border-slate-700 transition cursor-pointer"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4 text-amber-400" />
                  )}
                  Save to Offline Ledger
                </button>
              </div>

              {saveBanner && (
                <span className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 px-3 py-1.5 rounded-lg">
                  {saveBanner}
                </span>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Saved Invoices Offline-First Ledger */}
      {savedInvoices.length > 0 && (
        <section className="rounded-2xl bg-slate-900/90 border border-slate-800 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-amber-400" />
              <h3 className="text-sm font-semibold text-white">
                Offline-First Firestore Ledger ({savedInvoices.length} Saved)
              </h3>
            </div>
            <span className="text-[11px] text-slate-400">
              Auto-syncs pending offline bills when network returns
            </span>
          </div>

          <div className="divide-y divide-slate-800/80">
            {savedInvoices.map((inv) => (
              <div
                key={inv.id}
                className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-white">{inv.invoiceNumber}</span>
                    <span className="text-slate-300 font-medium">• {inv.buyerName}</span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        inv.syncStatus === 'SYNCED'
                          ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/25'
                          : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                      }`}
                    >
                      {inv.syncStatus === 'SYNCED' ? (
                        'Cloud Synced'
                      ) : (
                        <>
                          <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                          Pending Offline Sync
                        </>
                      )}
                    </span>
                  </div>
                  <p className="text-slate-500">
                    {inv.items.length} items • Route: {inv.inferenceRoute} •{' '}
                    {new Date(inv.createdAt).toLocaleString('en-IN')}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-emerald-400 mr-2">
                    ₹{inv.grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>

                  <button
                    type="button"
                    onClick={() => handleLoadSavedInvoice(inv)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition cursor-pointer"
                  >
                    Edit
                  </button>

                  <button
                    type="button"
                    onClick={() => downloadInvoicePdf(inv)}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 transition cursor-pointer"
                  >
                    PDF
                  </button>

                  <button
                    type="button"
                    onClick={() => deleteInvoiceFromLedger(inv.id)}
                    title="Delete saved bill"
                    className="p-1.5 text-slate-500 hover:text-rose-400 transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}