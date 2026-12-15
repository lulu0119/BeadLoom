"use client";

import { useState, type FormEvent, type ReactElement } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  Field,
  FieldLabel,
  Input
} from "@beadloom/ui";
import { parseChartDimension } from "./chart-size";

export type ResizeDialogProps = {
  open: boolean;
  width: number;
  height: number;
  onOpenChange: (open: boolean) => void;
  onCommitSize: (width: number, height: number) => void;
};

function ResizeDialogForm({
  initialWidth,
  initialHeight,
  onCancel,
  onCommit
}: {
  initialWidth: number;
  initialHeight: number;
  onCancel: () => void;
  onCommit: (width: number, height: number) => void;
}): ReactElement {
  const { t } = useTranslation();
  const [widthDraft, setWidthDraft] = useState(String(initialWidth));
  const [heightDraft, setHeightDraft] = useState(String(initialHeight));

  const parsedWidth = parseChartDimension(widthDraft);
  const parsedHeight = parseChartDimension(heightDraft);
  const canApply = parsedWidth !== null && parsedHeight !== null;

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (parsedWidth === null || parsedHeight === null) {
      return;
    }
    onCommit(parsedWidth, parsedHeight);
  }

  return (
    <form onSubmit={handleSubmit}>
      <DialogPanel>
        <div className="grid grid-cols-2 gap-3">
          <Field>
            <FieldLabel htmlFor="resize-width">{t("sizeChip.width")}</FieldLabel>
            <Input
              className="font-mono"
              id="resize-width"
              inputMode="numeric"
              value={widthDraft}
              onChange={(event) => setWidthDraft(event.currentTarget.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="resize-height">{t("sizeChip.height")}</FieldLabel>
            <Input
              className="font-mono"
              id="resize-height"
              inputMode="numeric"
              value={heightDraft}
              onChange={(event) => setHeightDraft(event.currentTarget.value)}
            />
          </Field>
        </div>
      </DialogPanel>
      <DialogFooter>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          {t("dialog.cancel")}
        </Button>
        <Button disabled={!canApply} size="sm" type="submit" variant="primary">
          {t("sizeChip.applyResize")}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function ResizeDialog({
  open,
  width,
  height,
  onOpenChange,
  onCommitSize
}: ResizeDialogProps): ReactElement {
  const { t } = useTranslation();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup closeLabel={t("dialog.close")}>
        <DialogHeader>
          <DialogTitle>{t("sizeChip.resizeTitle")}</DialogTitle>
          <DialogDescription>{t("sizeChip.resizeDescription")}</DialogDescription>
        </DialogHeader>
        {open ? (
          <ResizeDialogForm
            initialHeight={height}
            initialWidth={width}
            key={`${width}x${height}`}
            onCancel={() => onOpenChange(false)}
            onCommit={(nextWidth, nextHeight) => {
              onCommitSize(nextWidth, nextHeight);
              onOpenChange(false);
            }}
          />
        ) : null}
      </DialogPopup>
    </Dialog>
  );
}
