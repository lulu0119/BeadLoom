import type { Provider } from "@xsai-ext/providers/core";
import { describe, expect, it } from "vitest";
import { defaultLlmSettings } from "./llm-settings";
import {
  buildModelCatalog,
  CUSTOM_PROVIDER_ID,
  resolveCatalogProvider,
  selectCatalogModel,
  selectCatalogProvider,
  updateCatalogBaseURL
} from "./model-catalog";

function createProviderFixture(): Record<string, Provider> {
  return {
    acme: {
      id: "acme",
      name: "Acme AI",
      env: [],
      models: {
        "acme-chat": {
          id: "acme-chat",
          name: "Acme Chat",
          type: "chat",
          capabilities: { tools: { supported: true } },
          routes: {
            chat: {
              protocol: "chat",
              baseURL: "https://api.acme.test/v1/"
            }
          }
        },
        "acme-no-tools": {
          id: "acme-no-tools",
          name: "Acme No Tools",
          type: "chat",
          capabilities: { tools: { supported: false } },
          routes: {
            chat: {
              protocol: "chat",
              baseURL: "https://api.acme.test/v1"
            }
          }
        },
        "acme-templated": {
          id: "acme-templated",
          name: "Acme Templated",
          type: "chat",
          capabilities: { tools: { supported: true } },
          routes: {
            chat: {
              protocol: "chat",
              baseURL: "https://${REGION}.acme.test/v1",
              variables: ["REGION"]
            }
          }
        },
        "acme-custom-path": {
          id: "acme-custom-path",
          name: "Acme Custom Path",
          type: "chat",
          capabilities: { tools: { supported: true } },
          routes: {
            chat: {
              protocol: "chat",
              baseURL: "https://api.acme.test/v1",
              path: "/custom/completions"
            }
          }
        }
      }
    },
    openai: {
      id: "openai",
      name: "OpenAI",
      env: [],
      models: {
        "gpt-5.4": {
          id: "gpt-5.4",
          name: "GPT-5.4",
          type: "chat",
          capabilities: { tools: { supported: true } },
          routes: {
            chat: {
              protocol: "chat",
              baseURL: "https://api.openai.com/v1"
            }
          }
        },
        "gpt-5.4-mini": {
          id: "gpt-5.4-mini",
          name: "GPT-5.4 Mini",
          type: "chat",
          capabilities: { tools: { supported: true } },
          routes: {
            chat: {
              protocol: "chat",
              baseURL: "https://api.openai.com/v1"
            }
          }
        }
      }
    },
    zhipuai: {
      id: "zhipuai",
      name: "Zhipu AI",
      env: [],
      models: {
        "glm-4.5": {
          id: "glm-4.5",
          name: "GLM-4.5",
          type: "chat",
          capabilities: { tools: { supported: true } },
          routes: {
            chat: {
              protocol: "chat",
              baseURL: "https://open.bigmodel.cn/api/paas/v4"
            }
          }
        },
        "glm-5.3-flash": {
          id: "glm-5.3-flash",
          name: "GLM-5.3-Flash",
          type: "chat",
          capabilities: { tools: { supported: true } },
          routes: {
            chat: {
              protocol: "chat",
              baseURL: "https://open.bigmodel.cn/api/paas/v4"
            }
          }
        }
      }
    },
    unusable: {
      id: "unusable",
      name: "Unusable Provider",
      env: [],
      models: {
        "custom-auth": {
          id: "custom-auth",
          name: "Custom Auth",
          type: "chat",
          capabilities: { tools: { supported: true } },
          routes: {
            chat: {
              protocol: "chat",
              baseURL: "https://auth.example.test/v1",
              auth: { header: "x-api-key" }
            }
          }
        }
      }
    }
  };
}

describe("model-catalog", () => {
  it("filters incompatible models, orders featured providers first, and prefers glm-5.3-flash for zhipuai", () => {
    const catalog = buildModelCatalog(createProviderFixture());

    expect(catalog.providers.map((provider) => provider.id)).toEqual([
      "zhipuai",
      "openai",
      "acme"
    ]);
    expect(catalog.byId.get("zhipuai")?.defaultModelId).toBe("glm-5.3-flash");
    expect(catalog.byId.get("acme")?.models).toEqual([
      {
        id: "acme-chat",
        name: "Acme Chat",
        baseURL: "https://api.acme.test/v1"
      }
    ]);
    expect(catalog.byId.has("unusable")).toBe(false);
  });

  it("resolves legacy stored settings by normalized baseURL and respects explicit custom provider", () => {
    const catalog = buildModelCatalog(createProviderFixture());

    expect(
      resolveCatalogProvider(catalog, {
        apiKey: "",
        baseURL: "https://open.bigmodel.cn/api/paas/v4/",
        model: "glm-5.3-flash"
      })?.id
    ).toBe("zhipuai");

    expect(
      resolveCatalogProvider(catalog, {
        providerId: CUSTOM_PROVIDER_ID,
        apiKey: "",
        baseURL: "https://open.bigmodel.cn/api/paas/v4/",
        model: "glm-5.3-flash"
      })
    ).toBeUndefined();
  });

  it("updates provider, model, and custom baseURL cleanly", () => {
    const catalog = buildModelCatalog(createProviderFixture());

    const switchedToOpenAi = selectCatalogProvider(catalog, "openai", defaultLlmSettings);
    expect(switchedToOpenAi).toEqual({
      providerId: "openai",
      baseURL: "https://api.openai.com/v1",
      model: "gpt-5.4"
    });

    const openAi = catalog.byId.get("openai");
    const customModel = selectCatalogModel(openAi, "gpt-5.4-custom", {
      apiKey: "",
      ...switchedToOpenAi
    });
    expect(customModel).toEqual({
      providerId: "openai",
      baseURL: "https://api.openai.com/v1",
      model: "gpt-5.4-custom"
    });

    expect(updateCatalogBaseURL(catalog, "https://proxy.example.test/v1")).toEqual({
      providerId: CUSTOM_PROVIDER_ID,
      baseURL: "https://proxy.example.test/v1"
    });

    expect(updateCatalogBaseURL(catalog, "https://api.openai.com/v1/")).toEqual({
      providerId: "openai",
      baseURL: "https://api.openai.com/v1/"
    });
  });
});
