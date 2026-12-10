import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Indian number formatting: ₹ 68.2 L, ₹ 2.4 Cr. */
export function formatInrCompact(value: number): string {
  if (value >= 10_000_000) return `₹ ${(value / 10_000_000).toFixed(1)} Cr`;
  if (value >= 100_000) return `₹ ${(value / 100_000).toFixed(1)} L`;
  return `₹ ${new Intl.NumberFormat("en-IN").format(value)}`;
}

export function formatInr(value: number): string {
  return `₹ ${new Intl.NumberFormat("en-IN").format(value)}`;
}
