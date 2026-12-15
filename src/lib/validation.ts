function hasControlCharacters(value: string): boolean {
  return /[\u0000-\u001F\u007F]/u.test(value);
}

export function validateRequired(value: string, label = "This field"): string | null {
  if (value.trim().length === 0) return `${label} is required.`;
  if (hasControlCharacters(value)) return `${label} contains invalid characters.`;
  return null;
}

export function validateUnlockPassphrase(value: string): string | null {
  if (value.length === 0) return "Passphrase is required.";
  if (value.trim().length === 0) return "Passphrase cannot be only whitespace.";
  if (hasControlCharacters(value)) return "Passphrase contains invalid characters.";
  return null;
}

export function validatePassphrase(value: string, minLength = 8): string | null {
  const secretError = validateUnlockPassphrase(value);
  if (secretError) return secretError;
  if (Array.from(value).length < minLength) {
    return `Passphrase must contain at least ${minLength} characters.`;
  }
  return null;
}

export function validateConfirmPassphrase(passphrase: string, confirmation: string): string | null {
  if (confirmation.length === 0) return "Confirm passphrase is required.";
  if (hasControlCharacters(confirmation)) return "Confirmation contains invalid characters.";
  if (passphrase !== confirmation) return "The two passphrases are different.";
  return null;
}

export function normalizeSeed(seed: string): string {
  return seed.replace(/\s/gu, "").toLowerCase();
}

export function validateSeed(seed: string): string | null {
  if (seed.trim().length === 0) return "Seed is required.";
  const normalized = normalizeSeed(seed);
  if (normalized.length !== 64) {
    return "Seed must contain exactly 64 hexadecimal characters.";
  }
  if (!/^[0-9a-f]{64}$/u.test(normalized)) {
    return "Seed can contain only hexadecimal characters (0-9, a-f).";
  }
  return null;
}

export function validateSeedGroup(value: string, expected?: string): string | null {
  if (value.trim().length === 0) return "Seed group is required.";
  if (hasControlCharacters(value)) return "Seed group contains invalid characters.";
  const normalized = value.trim().toLowerCase();
  if (!/^[0-9a-f]{8}$/u.test(normalized)) {
    return "Seed group must contain exactly 8 hexadecimal characters.";
  }
  if (expected !== undefined && normalized !== expected.trim().toLowerCase()) {
    return "This seed group does not match your seed.";
  }
  return null;
}

export function validateAddress(value: string, hrp = "xpa"): string | null {
  if (value.length === 0) return "XCoin address is required.";
  if (value.trim() !== value) return "Address must not contain surrounding whitespace.";
  if (hasControlCharacters(value)) return "Address contains invalid characters.";
  const networkPrefix = hrp === "txa" ? "txa" : "xpa";
  if (!value.startsWith(`${networkPrefix}1`)) {
    return `Address must use the ${networkPrefix} network prefix.`;
  }
  if (!new RegExp(`^${networkPrefix}1[0-9a-z]+$`, "u").test(value)) {
    return "Enter a valid XCoin address.";
  }
  return null;
}

export function validateAmount(value: string): string | null {
  if (value.length === 0) return "Amount is required.";
  if (value.trim() !== value) return "Amount must not contain surrounding whitespace.";
  if (hasControlCharacters(value)) return "Amount contains invalid characters.";
  if (!/^[0-9]+(?:\.[0-9]{1,8})?$/u.test(value)) {
    return "Enter an amount with up to 8 decimal places.";
  }

  const [whole, fraction = ""] = value.split(".");
  const satoshis = (BigInt(whole) * 100_000_000n) + (BigInt(fraction.padEnd(8, "0") || "0"));
  if (satoshis <= 0n) return "Amount must be greater than zero.";
  return null;
}

export function validateExplorerUrl(value: string): string | null {
  if (value.length === 0) return "Explorer URL is required.";
  if (value.trim() !== value) return "Explorer URL must not contain surrounding whitespace.";
  if (hasControlCharacters(value)) return "Explorer URL contains invalid characters.";

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return "Enter a valid HTTP or HTTPS URL.";
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return "Only HTTP and HTTPS URLs are allowed.";
  }
  if (!url.hostname) return "Explorer URL must include a host.";
  if (url.username || url.password) return "Explorer URL must not contain credentials.";
  return null;
}

export function validateCheckbox(checked: boolean, message: string): string | null {
  return checked ? null : message;
}

export function isValidPassphrase(value: string, minLength = 8): boolean {
  return validatePassphrase(value, minLength) === null;
}

export function isValidSeed(value: string): boolean {
  return validateSeed(value) === null;
}

export function isValidAddress(value: string, hrp = "xpa"): boolean {
  return validateAddress(value, hrp) === null;
}

export function isValidAmount(value: string): boolean {
  return validateAmount(value) === null;
}

export function isValidExplorerUrl(value: string): boolean {
  return validateExplorerUrl(value) === null;
}
