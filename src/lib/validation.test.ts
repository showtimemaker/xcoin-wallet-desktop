import { describe, expect, it } from "vitest";
import {
  isValidAddress,
  isValidAmount,
  isValidExplorerUrl,
  isValidPassphrase,
  isValidSeed,
  normalizeSeed,
  validateConfirmPassphrase,
  validateSeedGroup,
} from "./validation";

describe("input validation", () => {
  it("validates passphrases and confirmation", () => {
    expect(isValidPassphrase("short")).toBe(false);
    expect(isValidPassphrase("long enough")).toBe(true);
    expect(isValidPassphrase("        ")).toBe(false);
    expect(validateConfirmPassphrase("long enough", "different")).not.toBeNull();
    expect(validateConfirmPassphrase("long enough", "long enough")).toBeNull();
  });

  it("normalizes and validates hexadecimal seeds", () => {
    expect(normalizeSeed("A".repeat(32) + " " + "b".repeat(32))).toBe(
      "a".repeat(32) + "b".repeat(32),
    );
    expect(isValidSeed("a".repeat(64))).toBe(true);
    expect(isValidSeed("a".repeat(63))).toBe(false);
    expect(isValidSeed("g".repeat(64))).toBe(false);
  });

  it("validates seed groups", () => {
    expect(validateSeedGroup("abcdef12", "ABCDEF12")).toBeNull();
    expect(validateSeedGroup("abcdef12", "12345678")).not.toBeNull();
    expect(validateSeedGroup("abcdefg1")).not.toBeNull();
  });

  it("checks network prefixes and addresses", () => {
    expect(isValidAddress("xpa1abc", "xpa")).toBe(true);
    expect(isValidAddress("txa1abc", "txa")).toBe(true);
    expect(isValidAddress("txa1abc", "xpa")).toBe(false);
    expect(isValidAddress("not-an-address", "xpa")).toBe(false);
  });

  it("checks amount format and positive value", () => {
    expect(isValidAmount("1")).toBe(true);
    expect(isValidAmount("0.00000001")).toBe(true);
    expect(isValidAmount("0")).toBe(false);
    expect(isValidAmount("-1")).toBe(false);
    expect(isValidAmount("1.123456789")).toBe(false);
    expect(isValidAmount(" 1")).toBe(false);
  });

  it("allows only safe HTTP and HTTPS explorer URLs", () => {
    expect(isValidExplorerUrl("https://example.com/address/a")).toBe(true);
    expect(isValidExplorerUrl("http://example.com")).toBe(true);
    expect(isValidExplorerUrl("ftp://example.com")).toBe(false);
    expect(isValidExplorerUrl("https://user:pass@example.com")).toBe(false);
    expect(isValidExplorerUrl(" https://example.com")).toBe(false);
  });
});
