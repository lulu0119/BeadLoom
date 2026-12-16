import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PatternDocument } from "@beadloom/core";
import i18n, { i18nInitialization } from "@/i18n/config";
import type { DecodedImageFile } from "@/lib/decode-image-file";
import { PhotoImportView } from "./photo-import-view";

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

describe("PhotoImportView", () => {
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

  it("shows all color sliders unfolded, projects an uploaded image, and creates a chart", async () => {
    const user = userEvent.setup();
    const onCreatePattern = vi.fn<(pattern: PatternDocument, title: string) => void>();
    const decodeFile = vi.fn(async () => makeDecodedTwoToneImage());

    render(
      <I18nextProvider i18n={i18n}>
        <PhotoImportView
          decodeFile={decodeFile}
          initialFile={null}
          onBack={vi.fn()}
          onCreatePattern={onCreatePattern}
          onOpenSettings={vi.fn()}
        />
      </I18nextProvider>
    );

    expect(screen.getByRole("button", { name: /^back$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^settings$/i })).toBeInTheDocument();
    expect(screen.getByRole("slider", { name: /max colors/i })).toBeInTheDocument();
    expect(screen.getByRole("slider", { name: /keep small details/i })).toBeInTheDocument();
    expect(screen.getByRole("slider", { name: /merge similar colors/i })).toBeInTheDocument();

    const createButton = screen.getByRole("button", { name: /create chart/i });
    expect(createButton).toBeDisabled();

    const fileInput = document.querySelector('input[type="file"]');
    expect(fileInput).toBeInstanceOf(HTMLInputElement);
    if (!(fileInput instanceof HTMLInputElement)) {
      return;
    }
    fireEvent.change(fileInput, {
      target: { files: [new File(["mock"], "star-portrait.png", { type: "image/png" })] }
    });

    await waitFor(() => {
      expect(screen.getByLabelText(/48 × 24/i)).toBeInTheDocument();
    });
    expect(screen.getByLabelText(/chart title/i)).toHaveValue("star-portrait");
    expect(screen.queryByText(/1600 × 800/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^replace$/i })).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /^compare$/i }));
    const compareSlider = await screen.findByRole("slider", { name: /compare original photo/i });
    expect(compareSlider).toHaveAttribute("aria-valuenow", "50");
    fireEvent.keyDown(compareSlider, { key: "ArrowRight" });
    expect(compareSlider).toHaveAttribute("aria-valuenow", "55");

    const stage = screen.getByTestId("photo-preview-stage");
    fireEvent.wheel(stage, { deltaY: -120 });
    expect(screen.getByRole("button", { name: /chart zoom/i })).toHaveTextContent("112%");

    fireEvent.keyDown(window, { key: "0" });
    expect(screen.getByRole("button", { name: /chart zoom/i })).toHaveTextContent(/^fit$/i);

    await user.click(screen.getByRole("tab", { name: /^chart$/i }));

    await user.click(screen.getByRole("tab", { name: "32" }));
    await waitFor(() => {
      expect(screen.getByLabelText(/32 × 16/i)).toBeInTheDocument();
    });

    await user.click(createButton);
    expect(onCreatePattern).toHaveBeenCalledTimes(1);
    const [createdPattern, createdTitle] = onCreatePattern.mock.calls[0]!;
    expect(createdTitle).toBe("star-portrait");
    expect(createdPattern.width).toBe(32);
    expect(createdPattern.height).toBe(16);
    expect(createdPattern.cells).toHaveLength(512);
  });

  it("shows an error alert when decoding fails", async () => {
    const decodeFile = vi.fn(async () => {
      throw new Error("corrupt");
    });

    render(
      <I18nextProvider i18n={i18n}>
        <PhotoImportView
          decodeFile={decodeFile}
          initialFile={null}
          onBack={vi.fn()}
          onCreatePattern={vi.fn()}
          onOpenSettings={vi.fn()}
        />
      </I18nextProvider>
    );

    const fileInput = document.querySelector('input[type="file"]');
    expect(fileInput).toBeInstanceOf(HTMLInputElement);
    if (!(fileInput instanceof HTMLInputElement)) {
      return;
    }
    fireEvent.change(fileInput, {
      target: { files: [new File(["bad"], "bad.png", { type: "image/png" })] }
    });

    expect(await screen.findByRole("alert")).toHaveTextContent(/could not read that image file/i);
  });
});
