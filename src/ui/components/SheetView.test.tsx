import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SheetView } from "./SheetView";

const SONG = [
  "Verse 1",
  "Am                C",
  "Ранок тихо стука у вікно,",
  "",
  "G  Am",
].join("\n");

const chords = (container: HTMLElement) =>
  [...container.querySelectorAll("b")].map((chord) => chord.textContent);

// The test DOM has no layout: a sheet of the given width, 10 px a letter.
// A letter of a ruler set in a font size of its own is 0.6 of that size.
// The observer reports only when the test resizes; the first width is measured without it.
let resized = () => {};
const letterWidth = (px: number) =>
  vi
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockImplementation(function (this: HTMLElement) {
      const ruler = parseFloat(this.style.fontSize);
      return { width: (ruler ? ruler * 0.6 : px) * 10 } as DOMRect;
    });

function sheetWidth(width: number) {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(measure: () => void) {
        resized = measure;
      }
      observe() {}
      disconnect() {}
    },
  );
  const clientWidth = vi.spyOn(HTMLElement.prototype, "clientWidth", "get");
  clientWidth.mockReturnValue(width);
  letterWidth(10);
  return (next: number) => {
    clientWidth.mockReturnValue(next);
    act(() => resized());
  };
}

describe("SheetView", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("shows each chord over its lyrics, with the chords marked", () => {
    const { container } = render(<SheetView text={SONG} steps={0} />);
    expect(chords(container)).toEqual(["Am", "C", "G", "Am"]);
    expect(screen.getByText("Ранок тихо стука у вікно,")).toBeDefined();
    expect(screen.getByText("Verse 1")).toBeDefined();
  });

  it("shows the chords moved by the transpose steps", () => {
    const { container } = render(<SheetView text={SONG} steps={2} />);
    expect(chords(container)).toEqual(["Bm", "D", "A", "Bm"]);
  });

  it("wraps a line that is wider than the sheet, keeping each chord over its word", () => {
    sheetWidth(160);
    render(<SheetView text={SONG} steps={0} />);
    // 16 columns, one kept for the indent of a continued piece.
    expect(screen.getByText("Ранок тихо")).toBeDefined();
    expect(screen.getByText("стука у вікно,")).toBeDefined();
  });

  it("measures again when the sheet changes size", () => {
    const resize = sheetWidth(160);
    render(<SheetView text={SONG} steps={0} />);
    resize(1000);
    expect(screen.getByText("Ранок тихо стука у вікно,")).toBeDefined();
  });

  it("measures again on each render, so a new text size never shows wrapped for the old one", () => {
    sheetWidth(160);
    const { rerender } = render(<SheetView text={SONG} steps={0} />);
    letterWidth(5);
    rerender(<SheetView text={SONG} steps={0} />);
    expect(screen.getByText("Ранок тихо стука у вікно,")).toBeDefined();
  });

  it("tells the text size at which its widest line fits the sheet", () => {
    const resize = sheetWidth(300);
    const onFit = vi.fn();
    render(<SheetView text={SONG} steps={0} onFit={onFit} />);
    // The widest line has 25 letters, and a continued piece takes one more.
    expect(onFit).toHaveBeenLastCalledWith(19);
    resize(600);
    expect(onFit).toHaveBeenLastCalledWith(38);
    // Just over 19 px, less the room for letters a browser rounds up.
    resize(296.5);
    expect(onFit).toHaveBeenLastCalledWith(18.5);
    // Also at 8 px, the smallest text: 26 letters of 4.8 px, each rounded up by up to 1/64 px,
    // take more than 125.2 px.
    resize(125.2);
    expect(onFit).toHaveBeenLastCalledWith(7.5);
  });
});

describe("SheetView for putting chords", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const TEXT = "Am                C\nРанок тихо стука у вікно,\nбез акордів";

  it("tells the line and column of a letter tapped, also in a piece wrapped", () => {
    sheetWidth(160);
    const letter = vi.fn();
    const { container } = render(
      <SheetView text={TEXT} steps={0} edit={{ letter, chord: vi.fn() }} />,
    );
    const tap = (line: number, column: number) =>
      fireEvent.click(
        container.querySelector(
          `[data-line="${line}"] [data-column="${column}"]`,
        )!,
      );
    tap(1, 6);
    tap(1, 11);
    tap(2, 0);
    expect(letter.mock.calls).toEqual([
      [1, 6, "т"],
      [1, 11, "с"],
      [2, 0, "б"],
    ]);
    expect(screen.getByText("с").getAttribute("data-column")).toBe("11");
  });

  it("keeps a letter of more code units whole, the next in its column", () => {
    const { container } = render(
      <SheetView
        text={"Am\n😀о́🇺🇦a"}
        steps={0}
        edit={{ letter: vi.fn(), chord: vi.fn() }}
      />,
    );
    expect(
      [...container.querySelectorAll<HTMLElement>("[data-column]")].map(
        (letter) => [letter.textContent, letter.dataset.column],
      ),
    ).toEqual([
      ["😀", "0"],
      ["о́", "2"],
      ["🇺🇦", "4"],
      ["a", "8"],
    ]);
  });

  it("makes each chord a button that tells where it is", () => {
    sheetWidth(160);
    const chord = vi.fn();
    render(
      <SheetView text={TEXT} steps={0} edit={{ letter: vi.fn(), chord }} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "C" }));
    fireEvent.click(screen.getByRole("button", { name: "Am" }));
    expect(chord.mock.calls).toEqual([
      [0, 18, "C"],
      [0, 0, "Am"],
    ]);
  });
});
