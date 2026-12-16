import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nextProvider } from "react-i18next";
import { TooltipProvider } from "@beadloom/ui";
import i18n from "@/i18n/config";
import { resetAppStore, useAppStore } from "./app-store";
import { CUSTOM_PROVIDER_ID, type ModelCatalog } from "./model-catalog";
import { SettingsSheet } from "./settings-sheet";

const testProviders: ModelCatalog["providers"] = [
  {
    id: "zhipuai",
    name: "Zhipu AI",
    baseURL: "https://open.bigmodel.cn/api/paas/v4",
    defaultModelId: "glm-5.3-flash",
    models: [
      {
        id: "glm-5.3-flash",
        name: "GLM-5.3-Flash",
        baseURL: "https://open.bigmodel.cn/api/paas/v4"
      },
      {
        id: "glm-5.4",
        name: "GLM-5.4",
        baseURL: "https://open.bigmodel.cn/api/paas/v4"
      }
    ]
  },
  {
    id: "openai",
    name: "OpenAI",
    baseURL: "https://api.openai.com/v1",
    defaultModelId: "gpt-5.4",
    models: [
      {
        id: "gpt-5.4",
        name: "GPT-5.4",
        baseURL: "https://api.openai.com/v1"
      },
      {
        id: "gpt-5.4-mini",
        name: "GPT-5.4 Mini",
        baseURL: "https://api.openai.com/v1"
      }
    ]
  }
];

const testCatalog: ModelCatalog = {
  providers: testProviders,
  byId: new Map(testProviders.map((provider) => [provider.id, provider]))
};

function renderSettings(loadCatalog: () => Promise<ModelCatalog> = async () => testCatalog) {
  void i18n.changeLanguage("en");
  return render(
    <I18nextProvider i18n={i18n}>
      <TooltipProvider>
        <SettingsSheet
          loadCatalog={loadCatalog}
          open
          onExportAllCharts={vi.fn()}
          onOpenChange={vi.fn()}
        />
      </TooltipProvider>
    </I18nextProvider>
  );
}

describe("SettingsSheet", () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAppStore();
  });

  afterEach(() => {
    cleanup();
  });

  it("switches provider and model from the models.dev catalog and supports custom model IDs", async () => {
    const user = userEvent.setup();
    renderSettings();

    const providerTrigger = await screen.findByLabelText(/^provider$/i);
    await user.click(providerTrigger);

    const providerSearch = await screen.findByPlaceholderText(/search providers/i);
    await user.type(providerSearch, "openai");
    await user.click(await screen.findByText("OpenAI"));

    expect(useAppStore.getState().llm).toMatchObject({
      providerId: "openai",
      baseURL: "https://api.openai.com/v1",
      model: "gpt-5.4"
    });
    expect(screen.getByLabelText(/base url/i)).toHaveValue("https://api.openai.com/v1");

    await user.click(screen.getByLabelText(/^model$/i));
    const modelSearch = await screen.findByPlaceholderText(/search or enter model id/i);
    await user.type(modelSearch, "gpt-5.4-mini");
    await user.click(await screen.findByText("GPT-5.4 Mini"));

    expect(useAppStore.getState().llm.model).toBe("gpt-5.4-mini");

    await user.click(screen.getByLabelText(/^model$/i));
    const customModelSearch = await screen.findByPlaceholderText(/search or enter model id/i);
    await user.type(customModelSearch, "gpt-5.4-custom");
    await user.click(await screen.findByText(/use “gpt-5\.4-custom”/i));

    expect(useAppStore.getState().llm).toMatchObject({
      providerId: "openai",
      model: "gpt-5.4-custom"
    });
  });

  it("switches to a plain model input when Custom endpoint is selected", async () => {
    const user = userEvent.setup();
    renderSettings();

    await user.click(await screen.findByLabelText(/^provider$/i));
    await user.click(await screen.findByText(/custom endpoint/i));

    expect(useAppStore.getState().llm.providerId).toBe(CUSTOM_PROVIDER_ID);

    const modelInput = screen.getByLabelText(/^model$/i);
    expect(modelInput.tagName).toBe("INPUT");
    await user.clear(modelInput);
    await user.type(modelInput, "local-llama");

    expect(useAppStore.getState().llm.model).toBe("local-llama");
  });

  it("keeps settings usable when the catalog fails to load", async () => {
    renderSettings(async () => {
      throw new Error("offline");
    });

    expect(await screen.findByLabelText(/^provider$/i)).toHaveTextContent("Zhipu AI");
    expect(screen.getByLabelText(/^model$/i)).toHaveTextContent("glm-5.3-flash");
  });
});
