import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  InferenceMode,
  type GenerativeModel,
} from 'firebase/ai';
import { getFirebaseApp, initClientAppCheck, getHybridRemoteFlag } from '@/lib/firebase/config';
import type { InferenceRoute } from '@/types/invoice';

export interface HybridGenerationResult {
  text: string;
  route: InferenceRoute;
  latencyMs: number;
  modelUsed: string;
}

export type NanoHardwareStatus = 'available' | 'downloading' | 'unsupported';

interface ChromeLanguageModelSession {
  prompt: (input: string) => Promise<string>;
  clone?: () => Promise<ChromeLanguageModelSession>;
  destroy?: () => void;
}

interface ChromeLanguageModelGlobal {
  availability?: () => Promise<string>;
  create?: (options?: { systemPrompt?: string }) => Promise<ChromeLanguageModelSession>;
}

const CLOUD_MODEL_NAME = 'gemini-3.5-flash-lite';
const CLOUD_TIMEOUT_MS = 25_000;

let warmNanoSession: ChromeLanguageModelSession | null = null;
let warmingPromise: Promise<ChromeLanguageModelSession | null> | null = null;

const modelCache = new Map<string, GenerativeModel>();

async function getWarmNanoSession(): Promise<ChromeLanguageModelSession | null> {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as { LanguageModel?: ChromeLanguageModelGlobal };
  if (!win.LanguageModel?.create) return null;

  if (warmNanoSession) return warmNanoSession;
  if (warmingPromise) return warmingPromise;

  warmingPromise = win.LanguageModel.create()
    .then((session) => {
      warmNanoSession = session;
      return session;
    })
    .catch(() => null)
    .finally(() => {
      warmingPromise = null;
    });

  return warmingPromise;
}

export async function detectChromeNanoCapability(): Promise<NanoHardwareStatus> {
  if (typeof window === 'undefined') return 'unsupported';

  try {
    const win = window as unknown as {
      LanguageModel?: ChromeLanguageModelGlobal;
      ai?: { languageModel?: { capabilities?: () => Promise<{ available?: string }> } };
    };

    if (win.LanguageModel?.availability) {
      const status = await win.LanguageModel.availability();
      if (status === 'available' || status === 'readily') {
        void getWarmNanoSession();
        return 'available';
      }
      if (status === 'downloading' || status === 'after-download') return 'downloading';
    }

    if (win.ai?.languageModel?.capabilities) {
      const caps = await win.ai.languageModel.capabilities();
      if (caps.available === 'readily') return 'available';
      if (caps.available === 'after-download') return 'downloading';
    }
  } catch {
    // Ignore capability probe errors on non-Chrome browsers
  }

  return 'unsupported';
}

export async function getHybridModel(
  forceCloud = false,
  jsonMode = false
): Promise<{
  model: GenerativeModel;
  requestedMode: InferenceMode;
}> {
  initClientAppCheck();

  const requestedMode = forceCloud
    ? InferenceMode.ONLY_IN_CLOUD
    : (await getHybridRemoteFlag())
    ? InferenceMode.PREFER_ON_DEVICE
    : InferenceMode.ONLY_IN_CLOUD;

  const cacheKey = `${requestedMode}_${jsonMode ? 'json' : 'text'}`;
  const cached = modelCache.get(cacheKey);
  if (cached) {
    return { model: cached, requestedMode };
  }

  const app = getFirebaseApp();
  const ai = getAI(app, { backend: new GoogleAIBackend() });

 const model = getGenerativeModel(ai, {
    mode: requestedMode,
    inCloudParams: {
      model: CLOUD_MODEL_NAME,
      generationConfig: {
        temperature: 0.2,
        ...(jsonMode ? { responseMimeType: 'application/json' } : {}),
      },
    },
  });
  modelCache.set(cacheKey, model);
  return { model, requestedMode };
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${ms / 1000}s`));
    }, ms);

    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

export async function generateHybridText(
  prompt: string,
  options?: { forceCloud?: boolean; jsonMode?: boolean }
): Promise<HybridGenerationResult> {
  const start = performance.now();
  const forceCloud = options?.forceCloud ?? false;
  const jsonMode = options?.jsonMode ?? false;
  const { model, requestedMode } = await getHybridModel(forceCloud, jsonMode);
  const nanoStatus = await detectChromeNanoCapability();

  if (!forceCloud && requestedMode === InferenceMode.PREFER_ON_DEVICE && nanoStatus === 'available') {
    try {
      const baseSession = await getWarmNanoSession();
      if (baseSession) {
        const activeSession = baseSession.clone ? await baseSession.clone() : baseSession;
        const text = await activeSession.prompt(prompt);
        if (activeSession !== baseSession) {
          activeSession.destroy?.();
        }
        const latencyMs = Math.round(performance.now() - start);
        return {
          text,
          route: 'ON_DEVICE',
          latencyMs,
          modelUsed: 'gemini-nano (on-device)',
        };
      }
    } catch (nanoErr) {
      warmNanoSession = null;
      console.warn('[BhashaBill] On-device Nano session fell back to Firebase Cloud:', nanoErr);
    }
  }

  const result = await withTimeout(
    model.generateContent(prompt),
    CLOUD_TIMEOUT_MS,
    'Firebase Cloud Gemini inference'
  );
  const latencyMs = Math.round(performance.now() - start);
  const response = result.response;
  const text = response.text();

  const rawSource =
    (response as unknown as { inferenceSource?: string }).inferenceSource ??
    (result as unknown as { inferenceSource?: string }).inferenceSource;

  const route: InferenceRoute = rawSource === 'ON_DEVICE' ? 'ON_DEVICE' : 'IN_CLOUD';

  return {
    text,
    route,
    latencyMs,
    modelUsed: route === 'ON_DEVICE' ? 'gemini-nano (on-device)' : `${CLOUD_MODEL_NAME} (cloud)`,
  };
}