import { render } from "@testing-library/react";
import { useEffect, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mayLeave } from "../router";
import { useLeaveGuard } from "./useLeaveGuard";

function Changed() {
  useLeaveGuard(true);
  return <p>Changed</p>;
}

// Shown once an answer comes, as a screen kept when the app was closed is.
function Later({ answer }: { answer: Promise<void> }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    void answer.then(() => setShown(true));
  }, [answer]);
  return shown && <Changed />;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useLeaveGuard", () => {
  it("asks before leaving from the moment the changes show", async () => {
    vi.stubGlobal(
      "confirm",
      vi.fn(() => false),
    );
    // As in the app: React shows what came later in a task of its own, not in a test's act.
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", false);
    let answer!: () => void;
    const { container } = render(
      <Later answer={new Promise((resolve) => (answer = resolve))} />,
    );
    const leaving = new Promise<boolean>((resolve) =>
      new MutationObserver(() => resolve(mayLeave())).observe(container, {
        childList: true,
      }),
    );
    answer();
    expect(await leaving).toBe(false);
    expect(confirm).toHaveBeenCalledOnce();
  });
});
