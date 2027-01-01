import type { SpecialistName } from "@/components/SpecialistMark/specialists";

export const CATEGORIES: readonly string[] = [
  "contracts",
  "support",
  "research",
  "finance",
  "sales",
  "operations",
  "writing",
  "coding",
  "data",
];

const SPECIALIST_NAMES: readonly SpecialistName[] = ["Contracts", "Support", "Research", "Finance", "Sales"];

export const categoryLabel = (slug: string): string => {
  const text = slug.replace(/-/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

const hash32 = (s: string): number => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return h >>> 0;
};

export const specialistForCategory = (categories: readonly string[], seed: string): SpecialistName => {
  for (const c of categories) {
    const match = SPECIALIST_NAMES.find((n) => n.toLowerCase() === c.toLowerCase());
    if (match) return match;
  }
  return SPECIALIST_NAMES[hash32(seed) % SPECIALIST_NAMES.length];
};
