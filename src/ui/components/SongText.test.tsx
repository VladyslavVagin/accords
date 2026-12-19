import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { SongText } from "./SongText";

const LYRICS = "Ранок тихо\nстука у вікно";

let text = "";
function Field({ start }: { start: string }) {
  const [value, setValue] = useState(start);
  return (
    <SongText
      aria-label="Song text"
      value={value}
      onChange={(next) => {
        text = next;
        setValue(next);
      }}
    />
  );
}

function open(start: string) {
  text = start;
  const view = render(<Field start={start} />);
  fireEvent.click(screen.getByRole("button", { name: "Chords" }));
  return view;
}

const tap = (line: number, column: number) =>
  fireEvent.click(
    document.querySelector(`[data-line="${line}"] [data-column="${column}"]`)!,
  );
const picker = () => within(screen.getByRole("dialog"));
const choose = (name: string, group: string) =>
  fireEvent.click(
    within(picker().getByRole("group", { name: group })).getByRole("button", {
      name,
    }),
  );

describe("the song text", () => {
  it("is written as text, or with chords put by a tap in chord mode", () => {
    render(<Field start={LYRICS} />);
    expect(screen.getByRole("textbox", { name: "Song text" })).toHaveProperty(
      "value",
      LYRICS,
    );
    expect(
      screen.getByRole("button", { name: "Text" }).getAttribute("aria-pressed"),
    ).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Chords" }));
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText(/Tap a letter/)).toBeDefined();
  });

  it("puts the chord chosen above the letter tapped", () => {
    open(LYRICS);
    tap(1, 6);
    expect(screen.getByRole("heading", { name: "Chord above “у”" }));
    const put = () => picker().getByRole("button", { name: /^Put/ });
    expect(put()).toHaveProperty("disabled", true);
    choose("A", "Root");
    choose("m", "Type");
    choose("E", "Bass");
    fireEvent.click(put());
    expect(text).toBe("Ранок тихо\n      Am/E\nстука у вікно");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("puts a chord already in the song with one tap, in H notation too", () => {
    open("Am    H7\nРанок тихо\nстука у вікно");
    tap(2, 0);
    expect(
      within(picker().getByRole("group", { name: "Root" }))
        .getAllByRole("button")
        .map((button) => button.textContent)
        .slice(-2),
    ).toEqual(["B", "H"]);
    choose("H7", "In this song");
    expect(text).toBe("Am    H7\nРанок тихо\nH7\nстука у вікно");
  });

  it("changes, moves and deletes a chord tapped", () => {
    open(`Am\n${LYRICS}`);
    fireEvent.click(screen.getByRole("button", { name: "Am" }));
    expect(screen.getByRole("heading", { name: "Change Am" }));
    choose("m7", "Type");
    fireEvent.click(picker().getByRole("button", { name: "Change to Am7" }));
    expect(text).toBe(`Am7\n${LYRICS}`);

    fireEvent.click(screen.getByRole("button", { name: "Am7" }));
    const button = (name: string) =>
      fireEvent.click(picker().getByRole("button", { name }));
    button("Move right");
    button("Move right");
    expect(text).toBe(`  Am7\n${LYRICS}`);
    button("Move left");
    expect(text).toBe(` Am7\n${LYRICS}`);
    button("Delete");
    expect(text).toBe(LYRICS);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("moves a chord on from where a move was refused", () => {
    open(`Am\n${LYRICS}`);
    fireEvent.click(screen.getByRole("button", { name: "Am" }));
    fireEvent.click(picker().getByRole("button", { name: "Move left" }));
    expect(picker().getByRole("button", { name: "Cancel" })).toBeDefined();
    fireEvent.click(picker().getByRole("button", { name: "Move right" }));
    expect(text).toBe(` Am\n${LYRICS}`);
    // A move is made at once, so nothing is left to cancel.
    expect(picker().queryByRole("button", { name: "Cancel" })).toBeNull();
    fireEvent.click(picker().getByRole("button", { name: "Done" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(text).toBe(` Am\n${LYRICS}`);
  });

  it("keeps a type the picker has not, changing the bass", () => {
    open(`Am7b5\n${LYRICS}`);
    fireEvent.click(screen.getByRole("button", { name: "Am7b5" }));
    expect(
      within(picker().getByRole("group", { name: "Type" })).queryByRole(
        "button",
        { pressed: true },
      ),
    ).toBeNull();
    choose("G", "Bass");
    fireEvent.click(
      picker().getByRole("button", { name: "Change to Am7b5/G" }),
    );
    expect(text).toBe(`Am7b5/G\n${LYRICS}`);
  });

  it("puts a section title above the line tapped and its chords", () => {
    open(`Am\n${LYRICS}`);
    tap(2, 0);
    choose("Приспів", "Section above");
    expect(text).toBe("Am\nРанок тихо\n\nПриспів:\nстука у вікно");
  });

  it("keeps the Key and Tags lines out of the chords", () => {
    open(`Key: Am\nTags: new\n\n${LYRICS}`);
    expect(screen.queryByText("new")).toBeNull();
    tap(1, 0);
    choose("C", "Root");
    fireEvent.click(picker().getByRole("button", { name: "Put C" }));
    expect(text).toBe(`Key: Am\nTags: new\n\nC\n${LYRICS}`);
  });

  it.each([
    ["Cancel", []],
    ["Delete", []],
    ["Done", ["Move right"]],
  ])(
    "gives the focus to the chords after %s, the button it was on gone",
    (last, before) => {
      open(`Am\n${LYRICS}`);
      fireEvent.click(screen.getByRole("button", { name: "Am" }));
      for (const name of before) {
        fireEvent.click(picker().getByRole("button", { name }));
      }
      // A browser puts the focus in the dialog; the test DOM does not.
      const button = picker().getByRole("button", { name: last });
      button.focus();
      fireEvent.click(button);
      expect(document.activeElement).toBe(
        screen.getByRole("group", { name: "Chords" }),
      );
    },
  );

  it("leaves the focus on the chord it was given back to", () => {
    open(`Am\n${LYRICS}`);
    const chord = screen.getByRole("button", { name: "Am" });
    chord.focus();
    fireEvent.click(chord);
    fireEvent.click(picker().getByRole("button", { name: "Cancel" }));
    expect(document.activeElement).toBe(chord);
  });

  it("closes the picker with Cancel, changing nothing", () => {
    open(LYRICS);
    tap(0, 0);
    choose("C", "Root");
    fireEvent.click(picker().getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(text).toBe(LYRICS);
    // A letter takes no focus, so the chords do, not the page.
    expect(document.activeElement).toBe(
      screen.getByRole("group", { name: "Chords" }),
    );
  });
});
