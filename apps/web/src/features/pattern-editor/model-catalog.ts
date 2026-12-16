import {
  fetchModelsDev,
  resolveRoute,
  type Model,
  type Provider
} from "@xsai-ext/providers/core";
import {
  defaultLlmSettings,
  normalizeLlmBaseURL,
  type LlmSettings
} from "./llm-settings";

export const CUSTOM_PROVIDER_ID = "__custom__";

export type CatalogModel = {
  id: string;
  name: string;
  baseURL: string;
};

export type CatalogProvider = {
  id: string;
  name: string;
  baseURL: string;
  defaultModelId: string;
  models: readonly CatalogModel[];
};

export type ModelCatalog = {
  providers: readonly CatalogProvider[];
  byId: ReadonlyMap<string, CatalogProvider>;
};

const FEATURED_PROVIDER_IDS = [
  "zhipuai",
  "openai",
  "anthropic",
  "google",
  "deepseek",
  "openrouter",
  "moonshotai",
  "alibaba",
  "siliconflow",
  "xai",
  "groq",
  "mistral"
] as const;

const FEATURED_PROVIDER_RANK = new Map<string, number>(
  FEATURED_PROVIDER_IDS.map((id, index) => [id, index])
);

const DEFAULT_ZHIPU_BASE_URL = normalizeLlmBaseURL(defaultLlmSettings.baseURL);

const DEFAULT_FALLBACK_PROVIDER: CatalogProvider = {
  id: "zhipuai",
  name: "Zhipu AI",
  baseURL: DEFAULT_ZHIPU_BASE_URL,
  defaultModelId: defaultLlmSettings.model,
  models: [
    {
      id: defaultLlmSettings.model,
      name: "GLM-5.3-Flash",
      baseURL: DEFAULT_ZHIPU_BASE_URL
    }
  ]
};

export const fallbackModelCatalog: ModelCatalog = {
  providers: [DEFAULT_FALLBACK_PROVIDER],
  byId: new Map([[DEFAULT_FALLBACK_PROVIDER.id, DEFAULT_FALLBACK_PROVIDER]])
};

function isCompatibleChatToolModel(model: Model): boolean {
  const chatRoute = model.routes?.chat;
  if (model.capabilities?.tools?.supported !== true || chatRoute === undefined) {
    return false;
  }
  return (
    (chatRoute.variables === undefined || chatRoute.variables.length === 0) &&
    chatRoute.path === undefined &&
    chatRoute.auth === undefined &&
    chatRoute.query === undefined &&
    chatRoute.headers === undefined
  );
}

function resolveChatBaseURL(provider: Provider, modelId: string): string | null {
  try {
    const resolved = resolveRoute(provider, modelId, { protocols: "chat" });
    const raw = resolved.options.baseURL;
    if (typeof raw === "string") {
      const normalized = normalizeLlmBaseURL(raw);
      return normalized.length > 0 ? normalized : null;
    }
    if (raw instanceof URL) {
      return normalizeLlmBaseURL(raw.toString());
    }
    return null;
  } catch {
    return null;
  }
}

function compareProviders(left: CatalogProvider, right: CatalogProvider): number {
  const leftRank = FEATURED_PROVIDER_RANK.get(left.id) ?? Number.POSITIVE_INFINITY;
  const rightRank = FEATURED_PROVIDER_RANK.get(right.id) ?? Number.POSITIVE_INFINITY;
  if (leftRank !== rightRank) {
    return leftRank - rightRank;
  }
  return left.name.localeCompare(right.name, "en", { sensitivity: "base" });
}

export function buildModelCatalog(rawProviders: Record<string, Provider>): ModelCatalog {
  const providers: CatalogProvider[] = [];

  for (const provider of Object.values(rawProviders)) {
    const models: CatalogModel[] = [];
    for (const model of Object.values(provider.models)) {
      if (!isCompatibleChatToolModel(model)) {
        continue;
      }
      const baseURL = resolveChatBaseURL(provider, model.id);
      if (baseURL === null) {
        continue;
      }
      models.push({
        id: model.id,
        name: model.name.length > 0 ? model.name : model.id,
        baseURL
      });
    }

    if (models.length === 0) {
      continue;
    }

    const preferredDefault =
      provider.id === "zhipuai"
        ? models.find((model) => model.id === defaultLlmSettings.model)
        : undefined;
    const defaultModel = preferredDefault ?? models[0];

    providers.push({
      id: provider.id,
      name: provider.name.length > 0 ? provider.name : provider.id,
      baseURL: defaultModel.baseURL,
      defaultModelId: defaultModel.id,
      models
    });
  }

  providers.sort(compareProviders);

  return {
    providers,
    byId: new Map(providers.map((provider) => [provider.id, provider]))
  };
}

let cachedCatalogPromise: Promise<ModelCatalog> | null = null;

export async function loadModelCatalog(): Promise<ModelCatalog> {
  if (cachedCatalogPromise === null) {
    cachedCatalogPromise = fetchModelsDev({
      protocols: ["chat"],
      types: ["chat"]
    })
      .then((rawProviders) => buildModelCatalog(rawProviders))
      .catch((error: unknown) => {
        cachedCatalogPromise = null;
        throw error;
      });
  }

  return cachedCatalogPromise;
}

function providerMatchesBaseURL(provider: CatalogProvider, normalizedBaseURL: string): boolean {
  if (normalizeLlmBaseURL(provider.baseURL) === normalizedBaseURL) {
    return true;
  }
  return provider.models.some((model) => normalizeLlmBaseURL(model.baseURL) === normalizedBaseURL);
}

export function resolveCatalogProvider(
  catalog: ModelCatalog,
  llm: LlmSettings
): CatalogProvider | undefined {
  if (llm.providerId === CUSTOM_PROVIDER_ID) {
    return undefined;
  }

  const normalized = normalizeLlmBaseURL(llm.baseURL);

  if (llm.providerId !== undefined) {
    const explicit = catalog.byId.get(llm.providerId);
    if (explicit !== undefined && providerMatchesBaseURL(explicit, normalized)) {
      return explicit;
    }
  }

  return catalog.providers.find((provider) => providerMatchesBaseURL(provider, normalized));
}

export function selectCatalogProvider(
  catalog: ModelCatalog,
  providerId: string,
  current: LlmSettings
): Pick<LlmSettings, "providerId" | "baseURL" | "model"> {
  const provider = providerId === CUSTOM_PROVIDER_ID ? undefined : catalog.byId.get(providerId);
  if (provider === undefined) {
    return {
      providerId: CUSTOM_PROVIDER_ID,
      baseURL: current.baseURL,
      model: current.model
    };
  }

  const matchedModel =
    provider.models.find((model) => model.id === current.model) ??
    provider.models.find((model) => model.id === provider.defaultModelId) ??
    provider.models[0];

  return {
    providerId: provider.id,
    baseURL: matchedModel.baseURL,
    model: matchedModel.id
  };
}

export function selectCatalogModel(
  provider: CatalogProvider | undefined,
  modelId: string,
  current: LlmSettings
): Pick<LlmSettings, "providerId" | "baseURL" | "model"> {
  const trimmed = modelId.trim();
  if (provider === undefined) {
    return {
      providerId: CUSTOM_PROVIDER_ID,
      baseURL: current.baseURL,
      model: trimmed
    };
  }

  const matched = provider.models.find((model) => model.id === trimmed);
  if (matched !== undefined) {
    return {
      providerId: provider.id,
      baseURL: matched.baseURL,
      model: matched.id
    };
  }

  return {
    providerId: provider.id,
    baseURL: current.baseURL,
    model: trimmed
  };
}

export function updateCatalogBaseURL(
  catalog: ModelCatalog,
  baseURL: string
): Pick<LlmSettings, "providerId" | "baseURL"> {
  const normalized = normalizeLlmBaseURL(baseURL);
  const matched =
    normalized.length > 0
      ? catalog.providers.find((provider) => providerMatchesBaseURL(provider, normalized))
      : undefined;

  return {
    providerId: matched?.id ?? CUSTOM_PROVIDER_ID,
    baseURL
  };
}
