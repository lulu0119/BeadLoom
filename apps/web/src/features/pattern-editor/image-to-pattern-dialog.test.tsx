import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PatternDocument } from "@beadloom/core";
import i18n, { i18nInitialization } from "@/i18n/config";
import type { DecodedImageFile } from "@/lib/decode-image-file";
import { ImageToPatternDialog } from "./image-to-pattern-dialog";

function makeDecodedTwoToneImage(): DecodedImageFile {
  const width = 16;
  const height = 8;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 4;
      const isLeft = x < width / 2;
      data[offset] = isLeft ? 235 : 35;
      data[offset + 1] = isLeft ? 45 : 120;
      data[offset + 2] = isLeft ? 130 : 225;
      data[offset + 3] = 255;
    }
  }
  return {
    image: { width, height, data },
    naturalWidth: 1600,
    naturalHeight: 800,
    title: "star-portrait"
  };
}

describe("ImageToPatternDialog", () => {
  beforeAll(async () => {
    await i18nInitialization;
  });

  beforeEach(async () => {
    await i18n.changeLanguage("en");
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      configurable: true,
      value: vi.fn(() => ({
        clearRect: vi.fn(),
        fillRect: vi.fn(),
        fillStyle: ""
      }))
    });
  });

  it("projects an uploaded image into a BeadLoom pattern and submits it", async () => {
    const user = userEvent.setup();
    const onCreatePattern = vi.fn<(pattern: PatternDocument, title: string) => void>();
    const onOpenChange = vi.fn();
    const decodeFile = vi.fn(async () => makeDecodedTwoToneImage());

    render(
      <I18nextProvider i18n={i18n}>
        <ImageToPatternDialog
          decodeFile={decodeFile}
          open={true}
          onCreatePattern={onCreatePattern}
          onOpenChange={onOpenChange}
        />
      </I18nextProvider>
    );

    const createButton = screen.getByRole("button", { name: /create chart/i });
    expect(createButton).toBeDisabled();

    const dialog = screen.getByRole("dialog");
    const fileInput = dialog.querySelector('input[type="file"]');
    expect(fileInput).toBeInstanceOf(HTMLInputElement);
    if (!(fileInput instanceof HTMLInputElement)) {
      return;
    }
    const file = new File(["mock"], "star-portrait.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(screen.getByText(/64 × 32/i)).toBeInTheDocument();
    });
    expect(screen.getByLabelText(/chart title/i)).toHaveValue("star-portrait");

    await user.click(screen.getByRole("button", { name: "32" }));
    await waitFor(() => {
      expect(screen.getByText(/32 × 16/i)).toBeInTheDocument();
    });

    await user.click(createButton);
    expect(onCreatePattern).toHaveBeenCalledTimes(1);
    const [createdPattern, createdTitle] = onCreatePattern.mock.calls[0]!;
    expect(createdTitle).toBe("star-portrait");
    expect(createdPattern.width).toBe(32);
    expect(createdPattern.height).toBe(16);
    expect(createdPattern.cells).toHaveLength(512);
    expect((createdPattern.legend ?? []).length).toBeGreaterThanOrEqual(2);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("shows an error alert when decoding fails", async () => {
    const decodeFile = vi.fn(async () => {
      throw new Error("corrupt");
    });

    render(
      <I18nextProvider i18n={i18n}>
        <ImageToPatternDialog
          decodeFile={decodeFile}
          open={true}
          onCreatePattern={vi.fn()}
          onOpenChange={vi.fn()}
        />
      </I18nextProvider>
    );

    const dialog = screen.getByRole("dialog");
    const fileInput = dialog.querySelector('input[type="file"]');
    expect(fileInput).toBeInstanceOf(HTMLInputElement);
    if (!(fileInput instanceof HTMLInputElement)) {
      return;
    }
    const file = new File(["bad"], "bad.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [file] } });

    expect(await screen.findByRole("alert")).toHaveTextContent(/could not read that image file/i);
  });
});
