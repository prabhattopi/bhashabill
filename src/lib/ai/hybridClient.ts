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

/**
 * Checks whether the current browser exposes Chrome's built-in Gemini Nano runtime.
 * Used for UI telemetry badges; actual routing is handled by Firebase AI Logic SDK.
 */
export async function detectChromeNanoCapability(): Promise<NanoHardwareStatus> {
  if (typeof window === 'undefined') return 'unsupported';

  try {
    const win = window as unknown as {
      LanguageModel?: { availability?: () => Promise<string> };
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
 * Uses InferenceMode.PREFER_ON_DEVICE so prompts execute locally on Gemini Nano
 * whenever available, and seamlessly fall back to Cloud Gemini otherwise.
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
    model: 'gemini-2.5-flash',
    mode: requestedMode,
    inCloudParams: {
      model: 'gemini-2.5-flash',
      generationConfig: {
        temperature: 0.2,
      },
    },
  });

  return { model, requestedMode };
}

/**
 * Runs a prompt through Firebase AI Logic Hybrid Inference and returns
 * response text along with actual execution route (ON_DEVICE vs IN_CLOUD) and latency.
 */
export async function generateHybridText(
  prompt: string,
  options?: { forceCloud?: boolean }
): Promise<HybridGenerationResult> {
  const start = performance.now();
  const { model, requestedMode } = await getHybridModel(options?.forceCloud ?? false);

  const result = await model.generateContent(prompt);
  const latencyMs = Math.round(performance.now() - start);
  const response = result.response;
  const text = response.text();

  // Firebase AI Logic attaches inferenceSource ('ON_DEVICE' | 'IN_CLOUD') on hybrid responses
  const rawSource = (response as unknown as { inferenceSource?: string }).inferenceSource;

  let route: InferenceRoute = 'IN_CLOUD';
  if (rawSource === 'ON_DEVICE') {
    route = 'ON_DEVICE';
  } else if (rawSource === 'IN_CLOUD') {
    route = 'IN_CLOUD';
  } else if (
    requestedMode === InferenceMode.PREFER_ON_DEVICE &&
    typeof navigator !== 'undefined' &&
    !navigator.onLine
  ) {
    route = 'ON_DEVICE';
  }

  return {
    text,
    route,
    latencyMs,
    modelUsed: route === 'ON_DEVICE' ? 'gemini-nano (on-device)' : 'gemini-2.5-flash (cloud)',
  };
}