'use client';

import { useState } from 'react';
import {
  Sparkles,
  Cpu,
  Cloud,
  ShieldAlert,
  Loader2,
  User,
  Phone,
  FileSpreadsheet,
  Languages,
  CheckCircle2,
  Copy,
  Check,
  Scale,
} from 'lucide-react';
import { parseVernacularNote, type ParsedVernacularResult } from '@/lib/ai/vernacularParser';
import { enrichInvoiceWithCloud, type CloudEnrichmentResult } from '@/lib/ai/cloudEnricher';
import type { SupportedLanguage } from '@/types/invoice';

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

export function VernacularParserWorkbench() {
  const [rawNote, setRawNote] = useState<string>(REALISTIC_PRESETS[0].note);
  const [language, setLanguage] = useState<SupportedLanguage>('hinglish');
  const [pitchLanguage, setPitchLanguage] = useState<SupportedLanguage>('hinglish');
  const [parsing, setParsing] = useState<boolean>(false);
  const [enriching, setEnriching] = useState<boolean>(false);
  const [result, setResult] = useState<ParsedVernacularResult | null>(null);
  const [enrichment, setEnrichment] = useState<CloudEnrichmentResult | null>(null);
  const [copiedPitch, setCopiedPitch] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  async function handleParse(forceCloud = false) {
    setParsing(true);
    setError(null);
    setEnrichment(null);
    try {
      const parsed = await parseVernacularNote(rawNote, language, { forceCloud });
      setResult(parsed);
      setPitchLanguage(language);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse vernacular note');
    } finally {
      setParsing(false);
    }
  }

  async function handleCloudEnrich() {
    if (!result) return;
    setEnriching(true);
    setError(null);
    try {
      const enriched = await enrichInvoiceWithCloud({
        items: result.items,
        buyerName: result.buyerName,
        documentType: result.documentType,
        targetLanguage: pitchLanguage,
      });
      setEnrichment(enriched);
      setResult((prev) =>
        prev
          ? {
              ...prev,
              items: enriched.items,
              subtotal: enriched.subtotal,
              totalGst: enriched.totalGst,
              grandTotal: enriched.grandTotal,
            }
          : prev
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cloud enrichment failed');
    } finally {
      setEnriching(false);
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

  return (
    <section className="rounded-2xl bg-slate-900/90 border border-slate-800 p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Languages className="w-4 h-4 text-emerald-400" />
            <h3 className="text-base font-semibold text-white">
              Step 1: On-Device Vernacular Note → Structured GST Line Items
            </h3>
          </div>
          <p className="text-xs text-slate-400">
            Runs locally on Gemini Nano first (<code>PREFER_ON_DEVICE</code>) so rough shop notes convert to structured items even offline.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="lang-select" className="text-xs text-slate-400">
            Input Dialect:
          </label>
          <select
            id="lang-select"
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

      {/* Realistic Merchant Presets */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-slate-500">Quick Sample Notes:</span>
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

      {/* Rough Vernacular Input */}
      <div className="space-y-2">
        <textarea
          rows={3}
          value={rawNote}
          onChange={(e) => setRawNote(e.target.value)}
          placeholder="Type rough Hinglish/Hindi shopkeeper notes here... e.g. Sharma ji ko 10 bora cement 380 ke bhav se..."
          className="w-full rounded-xl bg-slate-950 border border-slate-800 focus:border-emerald-500 focus:outline-none p-3.5 text-sm text-slate-100 placeholder:text-slate-600 leading-relaxed"
        />

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => handleParse(false)}
            disabled={parsing || !rawNote.trim()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-xs transition cursor-pointer"
          >
            {parsing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            Extract Items On-Device (Hybrid Auto)
          </button>

          <button
            type="button"
            onClick={() => handleParse(true)}
            disabled={parsing || !rawNote.trim()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 font-medium text-xs border border-slate-700 transition cursor-pointer"
          >
            <Cloud className="w-4 h-4 text-sky-400" />
            Force Cloud Parse (Gemini 3.8 Flash)
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
          <strong>Parser Notice:</strong> {error}
        </div>
      )}

      {/* Structured Output Preview */}
      {result && (
        <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-semibold ${
                  result.route === 'ON_DEVICE'
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : result.route === 'IN_CLOUD'
                    ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                    : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                }`}
              >
                {result.route === 'ON_DEVICE' ? (
                  <Cpu className="w-3.5 h-3.5" />
                ) : result.route === 'IN_CLOUD' ? (
                  <Cloud className="w-3.5 h-3.5" />
                ) : (
                  <ShieldAlert className="w-3.5 h-3.5" />
                )}
                Parse: {result.route} ({result.modelUsed})
              </span>

              <span className="px-2.5 py-1 rounded-full bg-slate-900 border border-slate-800 text-slate-300 font-medium">
                {result.documentType === 'QUOTE' ? 'QUOTATION' : 'TAX INVOICE'}
              </span>
            </div>

            <span className="text-xs font-mono text-slate-400">
              Parsed in {result.latencyMs} ms
            </span>
          </div>

          {/* Buyer Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-900/70 border border-slate-800/80">
              <User className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <div>
                <p className="text-slate-500">Buyer / Party</p>
                <p className="font-medium text-slate-200">{result.buyerName}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-900/70 border border-slate-800/80">
              <Phone className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <div>
                <p className="text-slate-500">Phone</p>
                <p className="font-medium text-slate-200">{result.buyerPhone || 'Not specified'}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-900/70 border border-slate-800/80">
              <FileSpreadsheet className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <div>
                <p className="text-slate-500">Detected Line Items</p>
                <p className="font-medium text-slate-200">{result.items.length} items</p>
              </div>
            </div>
          </div>

          {/* Structured Line Items Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3 font-medium">Item &amp; Vernacular Source</th>
                  <th className="py-2 px-3 font-medium">HSN</th>
                  <th className="py-2 px-3 font-medium text-right">Qty</th>
                  <th className="py-2 px-3 font-medium text-right">Rate (₹)</th>
                  <th className="py-2 px-3 font-medium text-right">GST %</th>
                  <th className="py-2 pl-3 font-medium text-right">Total (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {result.items.map((item) => (
                  <tr key={item.id} className="text-slate-200">
                    <td className="py-2.5 pr-3">
                      <p className="font-medium text-white">{item.name}</p>
                      {item.vernacularNote && (
                        <p className="text-[11px] text-slate-500 italic">“{item.vernacularNote}”</p>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-400">{item.hsnCode}</td>
                    <td className="py-2.5 px-3 text-right">
                      {item.quantity} {item.unit}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono">
                      ₹{item.unitPrice.toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-400">{item.gstRate}%</td>
                    <td className="py-2.5 pl-3 text-right font-mono font-semibold text-emerald-400">
                      ₹{item.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Deterministic Totals */}
          <div className="flex flex-col items-end gap-1 pt-3 border-t border-slate-800 text-xs">
            <div className="flex justify-between w-56 text-slate-400">
              <span>Taxable Subtotal:</span>
              <span className="font-mono">
                ₹{result.subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>
            <div className="flex justify-between w-56 text-slate-400">
              <span>Total GST:</span>
              <span className="font-mono">
                ₹{result.totalGst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>
            <div className="flex justify-between w-56 text-sm font-bold text-white pt-1 border-t border-slate-800">
              <span>Grand Total:</span>
              <span className="font-mono text-emerald-400">
                ₹{result.grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>

          {/* Step 2: Cloud Gemini Hybrid Enrichment Bar */}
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
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 font-medium">
                      Buyer WhatsApp Summary ({pitchLanguage.toUpperCase()}):
                    </span>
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
                          Copy WhatsApp Text
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-slate-200 bg-slate-950 p-3 rounded-lg border border-slate-800 leading-relaxed">
                    {enrichment.translatedBuyerNote}
                  </pre>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}