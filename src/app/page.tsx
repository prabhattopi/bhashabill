import { FileText, Cpu, Cloud, ShieldCheck, WifiOff } from 'lucide-react';
import { HybridDiagnosticsBar } from '@/components/HybridDiagnosticsBar';
import { VernacularParserWorkbench } from '@/components/VernacularParserWorkbench';

export default function HomePage() {
  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between">
      <header className="border-b border-slate-800 bg-slate-900/70 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
              <FileText className="w-6 h-6"/>
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-white">BhashaBill</h1>
              <p className="text-xs text-slate-400">Offline-Ready Vernacular Quote &amp; Invoice Studio</p>
            </div>
          </div>
         <span className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/25">
            <ShieldCheck className="w-3.5 h-3.5" />
            Phase 4 • Hybrid Cloud Enrichment
          </span>
        </div>
      </header>

      <section className="max-w-5xl mx-auto px-6 py-10 w-full space-y-8">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
            #BuildHybridAI 2026 • Firebase AI Logic
          </p>
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
            Rough Hinglish &amp; Regional Notes se Instant GST Invoices — Online ya Offline.
          </h2>
          <p className="text-slate-400 text-sm sm:text-base leading-relaxed">
            On-device Gemini Nano parses vernacular shop notes locally with zero latency and zero data leaks,
            while Firebase AI Logic seamlessly falls back to Cloud Gemini for HSN/GST classification and multilingual buyer catalogs.
          </p>
        </div>

        <VernacularParserWorkbench/>

        <HybridDiagnosticsBar/>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
            <div className="flex items-center gap-2 text-emerald-400 font-semibold text-sm">
              <Cpu className="w-4 h-4"/>
              On-Device Gemini Nano
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Extracts items, units, and rates locally in Chrome via <code>InferenceMode.PREFER_ON_DEVICE</code>.
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
            <div className="flex items-center gap-2 text-sky-400 font-semibold text-sm">
              <Cloud className="w-4 h-4"/>
              Cloud Gemini Fallback
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Automatic cloud enrichment for non-Nano mobile browsers, HSN/GST slabs, and regional translations.
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-2">
            <div className="flex items-center gap-2 text-amber-400 font-semibold text-sm">
              <WifiOff className="w-4 h-4"/>
              Offline Firestore + PDF
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Local persistence queue + instant client-side GST PDF generation even in zero-network zones.
            </p>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-800/80 py-6 px-6 text-center text-xs text-slate-500">
        Apache-2.0 Licensed • Built with Next.js 16, React 19 &amp; Firebase AI Logic
      </footer>
    </main>
  );
}