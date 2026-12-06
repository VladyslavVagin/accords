import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { type ToastAction, Toasts, useToast } from "./Toasts";

function Show({ text, action }: { text: string; action?: ToastAction }) {
  const toast = useToast();
  return <button onClick={() => toast(text, action)}>Show</button>;
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

it("shows a message for a few seconds", () => {
  render(
    <Toasts>
      <Show text="Saved." />
    </Toasts>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Show" }));
  expect(screen.getByRole("status").textContent).toBe("Saved.");
  act(() => vi.advanceTimersByTime(4000));
  expect(screen.getByRole("status").textContent).toBe("");
});

it("keeps a message with an action until it is used", () => {
  const reload = vi.fn();
  render(
    <Toasts>
      <Show
        text="Accords was updated."
        action={{ label: "Reload", run: reload }}
      />
    </Toasts>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Show" }));
  act(() => vi.advanceTimersByTime(60_000));
  fireEvent.click(screen.getByRole("button", { name: "Reload" }));
  expect(reload).toHaveBeenCalledOnce();
  expect(screen.getByRole("status").textContent).toBe("");
});
