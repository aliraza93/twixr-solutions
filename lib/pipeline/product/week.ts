import { INVOICORA } from "@/lib/pipeline/product/invoicora";
import type { Product } from "@/lib/pipeline/product/types";

/** Karachi is UTC+5 all year (no daylight saving). */
const KARACHI_OFFSET_MS = 5 * 60 * 60 * 1000;

/** Monday 00:00 in Asia/Karachi for the week containing `now`, as a UTC instant. */
export function startOfWeekKarachi(now: Date): Date {
  const local = new Date(now.getTime() + KARACHI_OFFSET_MS);
  const day = local.getUTCDay(); // 0 = Sunday
  const sinceMonday = (day + 6) % 7;
  const mondayLocal = Date.UTC(
    local.getUTCFullYear(),
    local.getUTCMonth(),
    local.getUTCDate() - sinceMonday
  );
  return new Date(mondayLocal - KARACHI_OFFSET_MS);
}

/** 00:00 in Asia/Karachi for the day containing `now`, as a UTC instant. */
export function startOfDayKarachi(now: Date): Date {
  const local = new Date(now.getTime() + KARACHI_OFFSET_MS);
  const midnight = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  return new Date(midnight - KARACHI_OFFSET_MS);
}

/** Day of week in Asia/Karachi, 0 = Sunday. */
export function weekdayKarachi(now: Date): number {
  return new Date(now.getTime() + KARACHI_OFFSET_MS).getUTCDay();
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Weeks between product posts. PIPELINE_PRODUCT_EVERY_WEEKS overrides; default 2. */
export function productIntervalWeeks(): number {
  const n = Number(process.env.PIPELINE_PRODUCT_EVERY_WEEKS ?? "2");
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 2;
}

/**
 * Due when no product brief has been used in the last `everyWeeks` Karachi
 * weeks (counting this one). Default every 2 weeks.
 */
export function isProductPostDue(
  lastUsedAt: Date | null,
  now: Date,
  everyWeeks = productIntervalWeeks()
): boolean {
  if (!lastUsedAt) return true;
  const windowStart = startOfWeekKarachi(now).getTime() - (everyWeeks - 1) * WEEK_MS;
  return lastUsedAt.getTime() < windowStart;
}

/** First bank topic that has never been briefed, in bank order. */
export function nextUnusedTopic(existingTopics: string[], product: Product = INVOICORA) {
  const seen = new Set(existingTopics.map((t) => t.trim().toLowerCase()));
  return product.topics.find((t) => !seen.has(t.topic.toLowerCase()));
}
