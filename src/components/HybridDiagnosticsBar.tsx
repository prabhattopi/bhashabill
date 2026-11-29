'use client';

import { useEffect, useState } from 'react';
import { Cpu, Cloud, ShieldCheck, Database, Activity, Wifi, WifiOff, Loader2 } from 'lucide-react';
import {
  isFirebaseConfigured,
  initClientAppCheck,
  getOfflineFirestore,
  ensureAnonymousUser,
} from '@/lib/firebase/config';
import {
  detectChromeNanoCapability,
  generateHybridText,
  type NanoHardwareStatus,
} from '@/lib/ai/hybridClient';
import type { InferenceRoute } from '@/types/invoice';

export function HybridDiagnosticsBar() {
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [nanoStatus, setNanoStatus] = useState<NanoHardwareStatus>('unsupported');
  const [uid, setUid] = useState<string | null>(null);
  const [dbReady, setDbReady] = useState<boolean>(false);
  const [testing, setTesting] = useState<boolean>(false);
  const [pingResult, setPingResult] = useState<{
    route: InferenceRoute;
    latencyMs: number;
    modelUsed: string;
    sampleOutput: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setIsOnline(navigator.onLine);
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    async function bootstrap() {
      if (!isFirebaseConfigured()) return;
      initClientAppCheck();
      getOfflineFirestore();
      setDbReady(true);
      const userId = await ensureAnonymousUser();
      setUid(userId);
      const nano = await detectChromeNanoCapability();
      setNanoStatus(nano);
    }

    bootstrap();

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  async function runHybridPing(forceCloud = false) {
    setTesting(true);
    setErrorMsg(null);
    try {
      const res = await generateHybridText(
        'Extract item and price in 6 words max from: "2 kilo basmati chawal 240 rupaye"',
        { forceCloud }
      );
      setPingResult({
        route: res.route,
        latencyMs: res.latencyMs,
        modelUsed: res.modelUsed,
        sampleOutput: res.text.trim(),
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Hybrid inference failed');
    } finally {
      setTesting(false);
    }
  }

  const configured = isFirebaseConfigured();

  return (
    <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-emerald-400" />
          <h3 className="text-sm font-semibold text-white">
            Firebase AI Logic — Live Hybrid Telemetry
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border ${
              isOnline
                ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
            }`}
          >
            {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            {isOnline ? 'Online' : 'Offline Mode'}
          </span>

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border ${
              nanoStatus === 'available'
                ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                : 'bg-slate-800 text-slate-300 border-slate-700'
            }`}
          >
            <Cpu className="w-3 h-3" />
            Gemini Nano: {nanoStatus === 'available' ? 'Ready On-Device' : nanoStatus === 'downloading' ? 'Downloading' : 'Cloud Fallback Active'}
          </span>

          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
            <Database className="w-3 h-3 text-sky-400" />
            {dbReady ? `IndexedDB Sync (${uid ? uid.slice(0, 6) : 'local'})` : 'DB Pending'}
          </span>

          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
            <ShieldCheck className="w-3 h-3 text-emerald-400" />
            {configured ? 'App Check Active' : 'Missing .env.local'}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button
          onClick={() => runHybridPing(false)}
          disabled={testing || !configured}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-xs transition cursor-pointer"
        >
          {testing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Cpu className="w-3.5 h-3.5" />}
          Test Hybrid Auto-Route (PREFER_ON_DEVICE)
        </button>

        <button
          onClick={() => runHybridPing(true)}
          disabled={testing || !configured}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 font-medium text-xs border border-slate-700 transition cursor-pointer"
        >
          <Cloud className="w-3.5 h-3.5 text-sky-400" />
          Test Cloud Fallback (ONLY_IN_CLOUD)
        </button>
      </div>

      {pingResult && (
        <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-emerald-400">
              Route Executed: {pingResult.route} ({pingResult.modelUsed})
            </span>
            <span className="text-slate-400 font-mono">Latency: {pingResult.latencyMs} ms</span>
          </div>
          <p className="text-slate-300">
            <span className="text-slate-500">Output:</span> {pingResult.sampleOutput}
          </p>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
          <strong>Error:</strong> {errorMsg}
        </div>
      )}
    </div>
  );
}