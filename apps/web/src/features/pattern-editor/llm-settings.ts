export type LlmSettings = {
  apiKey: string;
  baseURL: string;
  model: string;
};

export type LlmProviderPreset = "bigmodel" | "custom";

export const LLM_SETTINGS_STORAGE_KEY = "beadloom.llm";

export const defaultLlmSettings: LlmSettings = {
  apiKey: "",
  baseURL: "https://open.bigmodel.cn/api/paas/v4/",
  model: "glm-5.3-flash"
};

export function detectLlmProviderPreset(baseURL: string): LlmProviderPreset {
  return baseURL.trim().replace(/\/+$/u, "") === defaultLlmSettings.baseURL.replace(/\/+$/u, "")
    ? "bigmodel"
    : "custom";
}

export function loadLlmSettings(): LlmSettings {
  if (typeof window === "undefined") {
    return defaultLlmSettings;
  }
  try {
    const raw = window.localStorage.getItem(LLM_SETTINGS_STORAGE_KEY);
    if (raw === null) {
      return defaultLlmSettings;
    }
    const parsed = JSON.parse(raw) as Partial<LlmSettings>;
    return {
      apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : "",
      baseURL:
        typeof parsed.baseURL === "string" && parsed.baseURL.length > 0
          ? parsed.baseURL
          : defaultLlmSettings.baseURL,
      model:
        typeof parsed.model === "string" && parsed.model.length > 0
          ? parsed.model
          : defaultLlmSettings.model
    };
  } catch {
    return defaultLlmSettings;
  }
}

export function saveLlmSettings(settings: LlmSettings): void {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(LLM_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
}

export type LlmConnectionTestResult =
  | { ok: true }
  | { ok: false; reason: "missingKey" | "cors" | "http" | "network"; detail?: string };

function normalizeModelsEndpoint(baseURL: string): string {
  const trimmed = baseURL.trim().replace(/\/+$/u, "");
  return `${trimmed}/models`;
}

export async function testLlmConnection(settings: LlmSettings): Promise<LlmConnectionTestResult> {
  if (settings.apiKey.trim() === "") {
    return { ok: false, reason: "missingKey" };
  }
  try {
    const response = await fetch(normalizeModelsEndpoint(settings.baseURL), {
      method: "GET",
      headers: {
        Authorization: `Bearer ${settings.apiKey.trim()}`
      }
    });
    if (response.ok) {
      return { ok: true };
    }
    return { ok: false, reason: "http", detail: String(response.status) };
  } catch (error) {
    if (
      error instanceof Error &&
      error.name === "TypeError" &&
      (error.message === "Load failed" ||
        error.message === "Failed to fetch" ||
        error.message === "NetworkError when attempting to fetch resource.")
    ) {
      return { ok: false, reason: "cors" };
    }
    return {
      ok: false,
      reason: "network",
      detail: error instanceof Error ? error.message : undefined
    };
  }
}
