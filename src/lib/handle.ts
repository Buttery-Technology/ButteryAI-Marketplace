const SHAPE = /^[a-z][a-z0-9_]{2,29}$/;

const RESERVED = new Set([
  "admin",
  "staff",
  "buttery",
  "butteryai",
  "marketplace",
  "me",
  "api",
  "support",
  "report",
  "system",
  "models",
  "hf",
  "www",
  "server",
]);

export function validateHandle(handle: string): string | null {
  if (!SHAPE.test(handle)) {
    return "Handles start with a lowercase letter and use 3 to 30 lowercase letters, numbers or underscores.";
  }
  if (RESERVED.has(handle)) return "That handle is reserved. Try another.";
  return null;
}
