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
  destroy?: () => void;
}

interface ChromeLanguageModelGlobal {
  availability?: () => Promise<string>;
  create?: (options?: { systemPrompt?: string }) => Promise<ChromeLanguageModelSession>;
}

const CLOUD_MODEL_NAME = 'gemini-3.5-flash-lite';

/**
 * Checks whether the current browser exposes Chrome's built-in Gemini Nano runtime.
 */
export async function detectChromeNanoCapability(): Promise<NanoHardwareStatus> {
  if (typeof window === 'undefined') return 'unsupported';

  try {
    const win = window as unknown as {
      LanguageModel?: ChromeLanguageModelGlobal;
      ai?: { languageModel?: { capabilities?: () => Promise<{ available?: string }> } };
    };

    if (win.LanguageModel?.availability) {
      const status = await win.LanguageModel.availability();
      if (status === 'available' || status === 'readily') return 'available';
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

/**
 * Creates a Firebase AI Logic GenerativeModel configured with Hybrid Inference.
 * Note: In hybrid mode, model configuration lives inside `inCloudParams` (no top-level `model`).
 */
export async function getHybridModel(forceCloud = false): Promise<{
  model: GenerativeModel;
  requestedMode: InferenceMode;
}> {
  initClientAppCheck();
  const app = getFirebaseApp();
  const ai = getAI(app, { backend: new GoogleAIBackend() });

  const remotePreferOnDevice = await getHybridRemoteFlag();
  const requestedMode =
    forceCloud || !remotePreferOnDevice
      ? InferenceMode.ONLY_IN_CLOUD
      : InferenceMode.PREFER_ON_DEVICE;

  const model = getGenerativeModel(ai, {
    mode: requestedMode,
    inCloudParams: {
      model: CLOUD_MODEL_NAME,
      generationConfig: {
        temperature: 0.2,
      },
    },
  });

  return { model, requestedMode };
}

/**
 * Runs a prompt through Firebase AI Logic Hybrid Inference.
 * Prioritizes local Gemini Nano execution when PREFER_ON_DEVICE is active and Nano is ready,
 * and seamlessly uses Firebase AI Logic Cloud Gemini (gemini-3.8-flash) otherwise.
 */
export async function generateHybridText(
  prompt: string,
  options?: { forceCloud?: boolean }
): Promise<HybridGenerationResult> {
  const start = performance.now();
  const forceCloud = options?.forceCloud ?? false;
  const { model, requestedMode } = await getHybridModel(forceCloud);
  const nanoStatus = await detectChromeNanoCapability();

  // Execute on local Gemini Nano when PREFER_ON_DEVICE is active and Nano is ready
  if (!forceCloud && requestedMode === InferenceMode.PREFER_ON_DEVICE && nanoStatus === 'available') {
    const win = window as unknown as { LanguageModel?: ChromeLanguageModelGlobal };
    if (win.LanguageModel?.create) {
      try {
        const session = await win.LanguageModel.create();
        const text = await session.prompt(prompt);
        session.destroy?.();
        const latencyMs = Math.round(performance.now() - start);
        return {
          text,
          route: 'ON_DEVICE',
          latencyMs,
          modelUsed: 'gemini-nano (on-device)',
        };
      } catch (nanoErr) {
        console.warn('[BhashaBill] On-device Nano session fell back to Firebase Cloud:', nanoErr);
      }
    }
  }

  // Cloud / Hybrid fallback via Firebase AI Logic SDK
  const result = await model.generateContent(prompt);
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