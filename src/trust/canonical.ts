export class EvidenceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EvidenceError";
  }
}

/**
 * Reduce a value to JSON that hashes the same way every time.
 * Floats are refused, matching the ai-compliance-engine evidence store:
 * scores and money must be stored as decimal strings.
 */
export function canonical(value: unknown): unknown {
  if (value === null || typeof value === "boolean" || typeof value === "string") {
    return value;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      throw new EvidenceError("non-finite number in evidence");
    }
    if (!Number.isInteger(value) || !Number.isSafeInteger(value)) {
      throw new EvidenceError("floats are refused in evidence");
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => canonical(item));
  }
  if (typeof value === "object") {
    const input = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(input).sort()) {
      if (Object.prototype.hasOwnProperty.call(out, key)) {
        throw new EvidenceError("evidence keys collide after cleaning");
      }
      out[key] = canonical(input[key]);
    }
    return out;
  }
  throw new EvidenceError(`cannot store ${typeof value} in evidence`);
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(canonical(value));
}

export function decimalString(value: number, digits = 2): string {
  if (!Number.isFinite(value)) {
    throw new EvidenceError("non-finite number in evidence");
  }
  return value.toFixed(digits);
}
