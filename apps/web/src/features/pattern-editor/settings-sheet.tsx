"use client";

import { useCallback, useEffect, useMemo, useState, type ReactElement } from "react";
import { ArchiveIcon, CheckIcon, PlugZapIcon, SearchIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Combobox,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxPopup,
  ComboboxTrigger,
  Field,
  FieldDescription,
  FieldLabel,
  Input,
  PanelSection,
  SegmentedControl,
  SegmentedControlItem,
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetPanel,
  SheetPopup,
  SheetTitle,
  cn
} from "@beadloom/ui";
import { LANGUAGE_STORAGE_KEY } from "@/i18n/config";
import { useAppStore } from "./app-store";
import { testLlmConnection, type LlmConnectionTestResult } from "./llm-settings";
import {
  CUSTOM_PROVIDER_ID,
  fallbackModelCatalog,
  loadModelCatalog,
  resolveCatalogProvider,
  selectCatalogModel,
  selectCatalogProvider,
  updateCatalogBaseURL,
  type ModelCatalog
} from "./model-catalog";

export type SettingsSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onExportAllCharts: () => void;
  loadCatalog?: () => Promise<ModelCatalog>;
};

type PickerOption = {
  key: string;
  value: string;
  label: string;
  detail?: string;
  keywords?: readonly string[];
};

const PROVIDER_SEARCH_ALIASES: Readonly<Record<string, readonly string[]>> = {
  zhipuai: ["bigmodel", "智谱", "glm"],
  "zhipuai-coding-plan": ["bigmodel", "智谱", "glm"],
  deepseek: ["深度求索"],
  alibaba: ["阿里", "通义", "千问", "qwen", "dashscope"],
  moonshotai: ["月之暗面", "kimi"],
  siliconflow: ["硅基流动"]
};

function matchOptionRank(option: PickerOption, normalizedQuery: string): number {
  const candidates = [option.label, option.value, option.detail, ...(option.keywords ?? [])]
    .filter((entry): entry is string => entry !== undefined && entry.length > 0)
    .map((entry) => entry.toLowerCase());

  let best = Number.POSITIVE_INFINITY;
  for (const candidate of candidates) {
    if (candidate === normalizedQuery) {
      return 0;
    }
    if (candidate.startsWith(normalizedQuery)) {
      best = Math.min(best, 1);
    } else if (candidate.includes(normalizedQuery)) {
      best = Math.min(best, 2);
    }
  }
  return best;
}

function filterPickerOptions(
  options: readonly PickerOption[],
  rawQuery: string,
  allowCustomValue: boolean,
  formatCustomLabel?: (query: string) => string
): PickerOption[] {
  const trimmed = rawQuery.trim();
  const normalized = trimmed.toLowerCase();

  const matched =
    normalized.length === 0
      ? [...options]
      : options
          .map((option, index) => ({
            option,
            index,
            rank: matchOptionRank(option, normalized)
          }))
          .filter((entry) => Number.isFinite(entry.rank))
          .sort((left, right) => left.rank - right.rank || left.index - right.index)
          .map((entry) => entry.option);

  if (!allowCustomValue || trimmed.length === 0 || options.some((option) => option.value === trimmed)) {
    return matched;
  }

  return [
    ...matched,
    {
      key: `__custom__:${trimmed}`,
      value: trimmed,
      label: formatCustomLabel ? formatCustomLabel(trimmed) : trimmed
    }
  ];
}

function CatalogCombobox({
  id,
  ariaLabel,
  options,
  value,
  displayValue,
  valueClassName,
  searchPlaceholder,
  emptyText,
  allowCustomValue = false,
  formatCustomLabel,
  onValueChange
}: {
  id: string;
  ariaLabel: string;
  options: readonly PickerOption[];
  value: string;
  displayValue?: string;
  valueClassName?: string;
  searchPlaceholder: string;
  emptyText: string;
  allowCustomValue?: boolean;
  formatCustomLabel?: (query: string) => string;
  onValueChange: (value: string) => void;
}): ReactElement {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const selectedOption = useMemo<PickerOption | null>(() => {
    const matched = options.find((option) => option.value === value);
    if (matched !== undefined) {
      return matched;
    }
    if (value.length > 0) {
      return { key: value, value, label: displayValue ?? value };
    }
    return null;
  }, [displayValue, options, value]);

  const filteredItems = useMemo(
    () => filterPickerOptions(options, query, allowCustomValue, formatCustomLabel),
    [allowCustomValue, formatCustomLabel, options, query]
  );

  return (
    <Combobox<PickerOption>
      autoHighlight
      filter={null}
      inputValue={query}
      isItemEqualToValue={(item, current) => item.value === current.value}
      itemToStringLabel={(item) => item.label}
      itemToStringValue={(item) => item.value}
      items={filteredItems}
      open={open}
      value={selectedOption}
      onInputValueChange={(nextValue, details) => {
        if (
          details.reason === "input-change" ||
          details.reason === "input-clear" ||
          details.reason === "clear-press"
        ) {
          setQuery(nextValue);
        }
      }}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (!nextOpen) {
          setQuery("");
        }
      }}
      onValueChange={(nextValue) => {
        if (nextValue !== null) {
          onValueChange(nextValue.value);
        }
      }}
    >
      <ComboboxTrigger aria-label={ariaLabel} id={id}>
        <span className={cn("truncate", valueClassName)}>
          {displayValue ?? selectedOption?.label ?? ""}
        </span>
      </ComboboxTrigger>

      <ComboboxPopup>
        <div className="shrink-0 border-b border-border p-1.5">
          <ComboboxInput
            aria-label={searchPlaceholder}
            placeholder={searchPlaceholder}
            startAddon={<SearchIcon />}
          />
        </div>
        <ComboboxEmpty>{emptyText}</ComboboxEmpty>
        <ComboboxList>
          {(item: PickerOption) => (
            <ComboboxItem key={item.key} value={item}>
              <div className="flex min-w-0 flex-col">
                <span className="truncate leading-4">{item.label}</span>
                {item.detail !== undefined && item.detail !== item.label ? (
                  <span className="truncate font-mono text-[10px] leading-3.5 text-muted-foreground">
                    {item.detail}
                  </span>
                ) : null}
              </div>
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxPopup>
    </Combobox>
  );
}

export function SettingsSheet({
  open,
  onOpenChange,
  onExportAllCharts,
  loadCatalog = loadModelCatalog
}: SettingsSheetProps): ReactElement {
  const { t, i18n } = useTranslation();
  const llm = useAppStore((state) => state.llm);
  const updateLlmField = useAppStore((state) => state.updateLlmField);
  const patternCount = useAppStore((state) => state.library.patterns.length);

  const [catalog, setCatalog] = useState<ModelCatalog>(fallbackModelCatalog);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<LlmConnectionTestResult | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    let cancelled = false;
    void loadCatalog()
      .then((loaded) => {
        if (!cancelled && loaded.providers.length > 0) {
          setCatalog(loaded);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [loadCatalog, open]);

  const activeLanguage = i18n.resolvedLanguage?.startsWith("zh") ? "zh" : "en";
  const activeProvider = useMemo(() => resolveCatalogProvider(catalog, llm), [catalog, llm]);
  const activeProviderValue = activeProvider?.id ?? CUSTOM_PROVIDER_ID;

  const providerOptions = useMemo<PickerOption[]>(
    () => [
      {
        key: CUSTOM_PROVIDER_ID,
        value: CUSTOM_PROVIDER_ID,
        label: t("settings.providerCustom"),
        keywords: ["custom", "endpoint", "自定义"]
      },
      ...catalog.providers.map((provider) => ({
        key: provider.id,
        value: provider.id,
        label: provider.name,
        detail: provider.id,
        keywords: PROVIDER_SEARCH_ALIASES[provider.id]
      }))
    ],
    [catalog, t]
  );

  const modelOptions = useMemo<PickerOption[]>(() => {
    if (activeProvider === undefined) {
      return [];
    }
    return activeProvider.models.map((model) => ({
      key: model.id,
      value: model.id,
      label: model.name,
      detail: model.id
    }));
  }, [activeProvider]);

  const formatCustomModelLabel = useCallback(
    (query: string) => t("settings.useCustomModel", { model: query }),
    [t]
  );

  function handleProviderChange(providerId: string): void {
    setTestResult(null);
    updateLlmField(selectCatalogProvider(catalog, providerId, llm));
  }

  function handleModelChange(modelId: string): void {
    setTestResult(null);
    updateLlmField(selectCatalogModel(activeProvider, modelId, llm));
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
              <FieldLabel htmlFor="settings-llm-provider">{t("settings.provider")}</FieldLabel>
              <CatalogCombobox
                ariaLabel={t("settings.provider")}
                emptyText={t("settings.noMatchingProviders")}
                id="settings-llm-provider"
                options={providerOptions}
                searchPlaceholder={t("settings.searchProviders")}
                value={activeProviderValue}
                onValueChange={handleProviderChange}
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="settings-llm-base">{t("settings.baseURL")}</FieldLabel>
              <Input
                className="font-mono"
                id="settings-llm-base"
                value={llm.baseURL}
                onChange={(event) => {
                  setTestResult(null);
                  updateLlmField(updateCatalogBaseURL(catalog, event.currentTarget.value));
                }}
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="settings-llm-model">{t("settings.model")}</FieldLabel>
              {activeProvider !== undefined ? (
                <CatalogCombobox
                  allowCustomValue
                  ariaLabel={t("settings.model")}
                  displayValue={llm.model}
                  emptyText={t("settings.noMatchingModels")}
                  formatCustomLabel={formatCustomModelLabel}
                  id="settings-llm-model"
                  options={modelOptions}
                  searchPlaceholder={t("settings.searchModels")}
                  value={llm.model}
                  valueClassName="font-mono"
                  onValueChange={handleModelChange}
                />
              ) : (
                <Input
                  className="font-mono"
                  id="settings-llm-model"
                  value={llm.model}
                  onChange={(event) => {
                    setTestResult(null);
                    updateLlmField({ model: event.currentTarget.value });
                  }}
                />
              )}
            </Field>

            <Field>
              <FieldLabel htmlFor="settings-llm-key">{t("settings.apiKey")}</FieldLabel>
              <div className="relative flex items-center">
                <Input
                  className="pr-12"
                  id="settings-llm-key"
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
