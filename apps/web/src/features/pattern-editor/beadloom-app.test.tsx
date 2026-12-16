import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AppToaster } from "@/app/app-toaster";
import i18n, { i18nInitialization, LANGUAGE_STORAGE_KEY } from "@/i18n/config";
import { PATTERN_LIBRARY_STORAGE_KEY } from "@/lib/pattern-storage";
import { resetAppStore } from "./app-store";
import { BeadloomApp } from "./beadloom-app";

function renderApp(): ReturnType<typeof render> {
  return render(
    <I18nextProvider i18n={i18n}>
      <>
        <BeadloomApp />
        <AppToaster />
      </>
    </I18nextProvider>
  );
}

async function enterBlankChart(): Promise<void> {
  const user = userEvent.setup();
  await user.click(await screen.findByRole("tab", { name: /blank board/i }));
  await user.click(await screen.findByRole("button", { name: /32 × 32/i }));
  expect(await screen.findByLabelText(/editable bead pattern/i)).toBeInTheDocument();
}

function stubDesktopViewport(matches: boolean): void {
  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: matches && query.includes("768"),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn()
    })
  });
}

describe("BeadLoom Figma UI3 shell", () => {
  beforeAll(async () => {
    await i18nInitialization;
  });

  beforeEach(async () => {
    localStorage.removeItem(LANGUAGE_STORAGE_KEY);
    localStorage.removeItem(PATTERN_LIBRARY_STORAGE_KEY);
    localStorage.removeItem("beadloom.workspace");
    resetAppStore();
    stubDesktopViewport(true);
    await i18n.changeLanguage("en");
    Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
      configurable: true,
      value: vi.fn(getCanvasContext)
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("opens on the pegboard launch card without samples or an API key wall", async () => {
    const user = userEvent.setup();
    renderApp();

    expect(await screen.findByRole("heading", { name: /^new chart$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /choose photo/i })).toBeInTheDocument();
    expect(screen.queryByLabelText(/editable bead pattern/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/api key/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /blank board/i }));
    expect(screen.getByRole("button", { name: /32 × 32/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /48 × 48/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /64 × 64/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /custom/i })).toBeInTheDocument();
  });

  it("creates a non-square chart via custom size", async () => {
    const user = userEvent.setup();
    renderApp();
    await screen.findByRole("heading", { name: /^new chart$/i });

    await user.click(screen.getByRole("tab", { name: /blank board/i }));
    await user.click(screen.getByRole("button", { name: /custom/i }));
    const width = screen.getByLabelText(/^width$/i);
    const height = screen.getByLabelText(/^height$/i);
    await user.clear(width);
    await user.type(width, "48");
    await user.clear(height);
    await user.type(height, "16");
    await user.click(screen.getByRole("button", { name: /^create$/i }));

    expect(await screen.findByLabelText(/editable bead pattern/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /chart size/i })).toHaveTextContent("48 × 16");
  });

  it("defaults to pencil tool and switches tools in the floating dock", async () => {
    const user = userEvent.setup();
    renderApp();
    await enterBlankChart();

    const canvas = screen.getByLabelText(/editable bead pattern/i);
    expect(canvas).toHaveAttribute("data-cursor-tool", "pencil");
    expect(canvas.style.cursor).toContain("data:image/svg+xml");
    expect(screen.getByRole("button", { name: /^pencil$/i })).toHaveAttribute("aria-current", "true");

    await user.click(screen.getByRole("button", { name: /paint bucket/i }));
    expect(screen.getByRole("button", { name: /paint bucket/i })).toHaveAttribute("aria-current", "true");
    expect(canvas).toHaveAttribute("data-cursor-tool", "paintBucket");
  });

  it("paints with bucket fill and updates used colors in the left panel", async () => {
    const user = userEvent.setup();
    renderApp();
    await enterBlankChart();

    await user.click(screen.getByRole("button", { name: /paint bucket/i }));
    fireEvent.click(screen.getByLabelText(/editable bead pattern/i), { clientX: 85, clientY: 50 });

    expect(await screen.findByRole("button", { name: /select f4, 1024 beads/i })).toBeInTheDocument();
  });

  it("collapses and expands left palette and right assistant panels from their own headers", async () => {
    const user = userEvent.setup();
    renderApp();
    await enterBlankChart();

    expect(screen.getByRole("complementary", { name: /^palette$/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /hide palette/i }));
    expect(screen.queryByRole("complementary", { name: /^palette$/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /show palette/i }));
    expect(screen.getByRole("complementary", { name: /^palette$/i })).toBeInTheDocument();

    expect(screen.getByPlaceholderText(/describe an edit/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /hide assistant/i }));
    expect(screen.queryByPlaceholderText(/describe an edit/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /show assistant/i }));
    expect(screen.getByPlaceholderText(/describe an edit/i)).toBeInTheDocument();
  });

  it("populates the composer when clicking an empty-state prompt example", async () => {
    const user = userEvent.setup();
    renderApp();
    await enterBlankChart();

    await user.click(screen.getByRole("button", { name: /fill the background with soft pink e8/i }));
    expect(screen.getByPlaceholderText(/describe an edit/i)).toHaveValue(
      "Fill the background with soft pink E8"
    );
  });

  it("preserves chat draft when submitting without an API key", async () => {
    const user = userEvent.setup();
    renderApp();
    await enterBlankChart();

    const composer = screen.getByPlaceholderText(/describe an edit/i);
    await user.type(composer, "draw a red heart");
    await user.click(screen.getByRole("button", { name: /^send$/i }));

    expect(await screen.findByRole("dialog", { name: /^settings$/i })).toBeInTheDocument();
    expect(composer).toHaveValue("draw a red heart");
  });

  it("opens full-page library and returns to new chart start view", async () => {
    const user = userEvent.setup();
    renderApp();
    await enterBlankChart();

    await user.click(screen.getByRole("button", { name: /saved charts/i }));
    expect(await screen.findByRole("heading", { name: /^library$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /import file/i })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /new chart/i }));
    expect(await screen.findByRole("heading", { name: /^new chart$/i })).toBeInTheDocument();
  });

  it("shows expanded agent fields and no import action in settings sheet", async () => {
    const user = userEvent.setup();
    renderApp();
    await screen.findByRole("heading", { name: /^new chart$/i });

    await user.click(screen.getByRole("button", { name: /settings/i }));
    const dialog = await screen.findByRole("dialog", { name: /^settings$/i });
    expect(dialog).toBeInTheDocument();

    expect(screen.getByLabelText(/base url/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^model$/i)).toBeInTheDocument();
    const apiKey = screen.getByLabelText(/api key/i);
    await user.type(apiKey, "sk-test");
    expect(apiKey).toHaveValue("sk-test");

    expect(screen.getByRole("button", { name: /export all charts/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /import/i })).not.toBeInTheDocument();
  });

  it("persists language changes from settings", async () => {
    const user = userEvent.setup();
    renderApp();
    await screen.findByRole("heading", { name: /^new chart$/i });

    await user.click(screen.getByRole("button", { name: /settings/i }));
    await user.click(await screen.findByRole("tab", { name: /中文/i }));
    await waitFor(() => expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe("zh"));
  });

  it("persists the pattern library after first paint", async () => {
    renderApp();
    await waitFor(() => {
      const raw = localStorage.getItem(PATTERN_LIBRARY_STORAGE_KEY);
      expect(raw).not.toBeNull();
      expect(raw!).toContain('"patterns"');
      expect(raw!).toContain('"activePatternId"');
    });
  });
});

function getCanvasContext(contextId: "2d"): CanvasRenderingContext2D | null;
function getCanvasContext(contextId: string): CanvasRenderingContext2D | null {
  if (contextId !== "2d") {
    return null;
  }
  return {
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    fillText: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    setLineDash: vi.fn(),
    setTransform: vi.fn(),
    drawImage: vi.fn(),
    getImageData: vi.fn(),
    imageSmoothingEnabled: false,
    fillStyle: "",
    font: "",
    globalAlpha: 1,
    lineWidth: 1,
    strokeStyle: "",
    textAlign: "start",
    textBaseline: "alphabetic"
  } as unknown as CanvasRenderingContext2D;
}
