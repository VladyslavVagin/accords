import { describe, expect, it } from "vitest";
import { decodeText } from "./text";

const RANOK_1251 = new Uint8Array([0xd0, 0xe0, 0xed, 0xee, 0xea]);
const bytes = (...codes: number[]) => new Uint8Array(codes);

describe("decoding", () => {
  it("reads a byte order mark first, then UTF-8, else Windows-1251", () => {
    const utf8 = new TextEncoder().encode("Ранок");
    expect(decodeText(utf8)).toBe("Ранок");
    expect(decodeText(bytes(0xef, 0xbb, 0xbf, ...utf8))).toBe("Ранок");
    const le = [0xff, 0xfe, 0x20, 0x04, 0x30, 0x04];
    expect(decodeText(bytes(...le))).toBe("Ра");
    const be = [0xfe, 0xff, 0x04, 0x20, 0x04, 0x30];
    expect(decodeText(bytes(...be))).toBe("Ра");
    expect(decodeText(RANOK_1251)).toBe("Ранок");
  });
});
