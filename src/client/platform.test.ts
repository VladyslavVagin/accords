import { describe, expect, it, vi } from "vitest";
import { keepStorage } from "./platform";

const storage = (persisted: boolean, granted: boolean) => ({
  persisted: vi.fn(async () => persisted),
  persist: vi.fn(async () => granted),
});

describe("persistent storage", () => {
  it("asks the browser to keep the songs unless it already does", async () => {
    const kept = storage(true, false);
    expect(await keepStorage(kept)).toBe(true);
    expect(kept.persist).not.toHaveBeenCalled();

    const asked = storage(false, true);
    expect(await keepStorage(asked)).toBe(true);
    expect(asked.persist).toHaveBeenCalledOnce();

    expect(await keepStorage(storage(false, false))).toBe(false);
  });

  it("does without in a browser that cannot keep storage", async () => {
    expect(await keepStorage(undefined)).toBe(false);
  });
});
