"use client";

import { useState, type ReactElement } from "react";
import { ArchiveIcon, CheckIcon, PlugZapIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Field,
  FieldDescription,
  FieldLabel,
  Input,
  PanelSection,
  SegmentedControl,
  SegmentedControlItem,
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetPanel,
  SheetPopup,
  SheetTitle
} from "@beadloom/ui";
import { LANGUAGE_STORAGE_KEY } from "@/i18n/config";
import { useAppStore } from "./app-store";
import {
  defaultLlmSettings,
  detectLlmProviderPreset,
  testLlmConnection,
  type LlmConnectionTestResult,
  type LlmProviderPreset
} from "./llm-settings";

export type SettingsSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onExportAllCharts: () => void;
};

export function SettingsSheet({
  open,
  onOpenChange,
  onExportAllCharts
}: SettingsSheetProps): ReactElement {
  const { t, i18n } = useTranslation();
  const llm = useAppStore((state) => state.llm);
  const updateLlmField = useAppStore((state) => state.updateLlmField);
  const patternCount = useAppStore((state) => state.library.patterns.length);

  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<LlmConnectionTestResult | null>(null);

  const activeLanguage = i18n.resolvedLanguage?.startsWith("zh") ? "zh" : "en";
  const providerPreset = detectLlmProviderPreset(llm.baseURL);

  function handleProviderChange(next: LlmProviderPreset): void {
    setTestResult(null);
    if (next === "bigmodel") {
      updateLlmField({
        baseURL: defaultLlmSettings.baseURL,
        model: defaultLlmSettings.model
      });
      return;
    }
    if (detectLlmProviderPreset(llm.baseURL) === "bigmodel") {
      updateLlmField({ baseURL: "https://api.openai.com/v1/" });
    }
  }

  async function handleTestConnection(): Promise<void> {
    setTesting(true);
    setTestResult(null);
    const result = await testLlmConnection(llm);
    setTestResult(result);
    setTesting(false);
  }

  function renderTestFeedback(): ReactElement | null {
    if (testResult === null) {
      return null;
    }
    if (testResult.ok) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] text-success">
          <CheckIcon className="size-3.5" />
          <span>{t("settings.testSuccess")}</span>
        </span>
      );
    }
    const text =
      testResult.reason === "missingKey"
        ? t("settings.testMissingKey")
        : testResult.reason === "cors"
          ? t("settings.testCors")
          : testResult.reason === "http"
            ? t("settings.testHttpError", { status: testResult.detail ?? "" })
            : t("settings.testNetworkError");
    return <span className="text-[11px] text-destructive">{text}</span>;
  }

  const providerLabel =
    providerPreset === "bigmodel"
      ? t("settings.providerBigModel")
      : t("settings.providerCustom");

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetPopup closeLabel={t("dialog.close")} side="right">
        <SheetHeader>
          <SheetTitle>{t("settings.title")}</SheetTitle>
          <SheetDescription>{t("settings.title")}</SheetDescription>
        </SheetHeader>

        <SheetPanel>
          <PanelSection title={t("settings.general")}>
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-foreground">{t("settings.language")}</span>
              <SegmentedControl
                aria-label={t("languageSwitcher.ariaLabel")}
                value={activeLanguage}
                onValueChange={(value) => {
                  if (value === "zh" || value === "en") {
                    if (typeof window !== "undefined") {
                      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, value);
                    }
                    void i18n.changeLanguage(value);
                  }
                }}
              >
                <SegmentedControlItem value="zh">
                  {t("languageSwitcher.chinese")}
                </SegmentedControlItem>
                <SegmentedControlItem value="en">
                  {t("languageSwitcher.english")}
                </SegmentedControlItem>
              </SegmentedControl>
            </div>
          </PanelSection>

          <PanelSection title={t("settings.agent")}>
            <Field>
              <FieldLabel>{t("settings.provider")}</FieldLabel>
              <Select
                value={providerPreset}
                onValueChange={(value) => {
                  if (value === "bigmodel" || value === "custom") {
                    handleProviderChange(value);
                  }
                }}
              >
                <SelectTrigger aria-label={t("settings.provider")}>
                  <SelectValue>{providerLabel}</SelectValue>
                </SelectTrigger>
                <SelectPopup>
                  <SelectItem value="bigmodel">{t("settings.providerBigModel")}</SelectItem>
                  <SelectItem value="custom">{t("settings.providerCustom")}</SelectItem>
                </SelectPopup>
              </Select>
            </Field>

            <Field>
              <FieldLabel htmlFor="settings-llm-base">{t("settings.baseURL")}</FieldLabel>
              <Input
                className="font-mono"
                id="settings-llm-base"
                value={llm.baseURL}
                onChange={(event) => {
                  setTestResult(null);
                  updateLlmField({ baseURL: event.currentTarget.value });
                }}
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="settings-llm-model">{t("settings.model")}</FieldLabel>
              <Input
                className="font-mono"
                id="settings-llm-model"
                value={llm.model}
                onChange={(event) => {
                  setTestResult(null);
                  updateLlmField({ model: event.currentTarget.value });
                }}
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="settings-llm-key">{t("settings.apiKey")}</FieldLabel>
              <div className="relative flex items-center">
                <Input
                  className="pr-12"
                  id="settings-llm-key"
                  placeholder={t("settings.apiKeyPlaceholder")}
                  type={showKey ? "text" : "password"}
                  value={llm.apiKey}
                  onChange={(event) => {
                    setTestResult(null);
                    updateLlmField({ apiKey: event.currentTarget.value });
                  }}
                />
                <Button
                  className="absolute right-1 h-6 px-1.5 text-[11px]"
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowKey((previous) => !previous)}
                >
                  {showKey ? t("settings.hideKey") : t("settings.showKey")}
                </Button>
              </div>
              <FieldDescription>{t("settings.apiKeyHelp")}</FieldDescription>
            </Field>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <Button
                loading={testing}
                size="md"
                variant="secondary"
                onClick={() => void handleTestConnection()}
              >
                <PlugZapIcon />
                <span>{testing ? t("settings.testing") : t("settings.testConnection")}</span>
              </Button>
              {renderTestFeedback()}
            </div>
          </PanelSection>

          <PanelSection title={t("settings.data")}>
            <p className="text-[11px] leading-4.5 text-muted-foreground">
              {t("settings.dataDescription")}
            </p>
            <div>
              <Button
                disabled={patternCount === 0}
                size="md"
                variant="secondary"
                onClick={onExportAllCharts}
              >
                <ArchiveIcon />
                <span>{t("settings.exportAll")}</span>
              </Button>
            </div>
          </PanelSection>
        </SheetPanel>
      </SheetPopup>
    </Sheet>
  );
}
