import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { watchForNewVersion } from "@/client/platform";
import { Toasts } from "../components/Toasts";
import { useNewVersion } from "./useNewVersion";

vi.mock("@/client/platform", () => ({ watchForNewVersion: vi.fn() }));

const reload = vi.fn();
vi.mocked(watchForNewVersion).mockImplementation(async (onNew) => {
  onNew(reload);
});

function App() {
  useNewVersion();
  return null;
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("useNewVersion", () => {
  it("offers a new version of the app with Reload", async () => {
    vi.stubEnv("NODE_ENV", "production");
    render(
      <Toasts>
        <App />
      </Toasts>,
    );
    expect(await screen.findByText(/new version/)).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Reload" }));
    expect(reload).toHaveBeenCalledOnce();
  });

  it("does not install the worker in a development build, whose files change at every edit", () => {
    render(
      <Toasts>
        <App />
      </Toasts>,
    );
    expect(watchForNewVersion).not.toHaveBeenCalled();
  });
});
