import type { BlogDraft } from "@/lib/pipeline/generate-blog";

/**
 * Humanize pass, ported from the li-human skill.
 *
 * 1. Clean: invisible characters, machine typography, and the stock AI
 *    lexicon. Deterministic, runs on every blog and LinkedIn draft.
 * 2. Score: five heuristic checks (burstiness, specificity, slop density,
 *    fingerprint, voice). Logged with the run so a weak draft is visible.
 *
 * These are heuristics modelled on what public detectors key on. They do not
 * call any detector and promise no verdict.
 *
 * Code (fenced blocks and inline backticks), URLs and markdown link targets
 * are never touched, and right-arrow list markers are kept on purpose.
 */

// Zero-width chars, joiners, word joiner, soft hyphen, BOM, tag characters,
// bidi marks. Non-breaking and narrow spaces become plain spaces.
const INVISIBLE = /[​-‏⁠-⁤­﻿‪-‮⁦-⁩]|[\u{E0000}-\u{E007F}]/gu;
const ODD_SPACES = /[     　]/g;

/** [pattern, replacement]. Replacement keeps the first letter's case. */
const SLOP_SWAPS: Array<[RegExp, string]> = [
  [/\ba myriad of\b/gi, "many"],
  [/\bmyriad\b/gi, "many"],
  [/\bin the realm of\b/gi, "in"],
  [/\bdelve into\b/gi, "dig into"],
  [/\bdelves into\b/gi, "digs into"],
  [/\bdelving into\b/gi, "digging into"],
  [/\bdelve\b/gi, "dig"],
  [/\bleverages\b/gi, "uses"],
  [/\bleveraging\b/gi, "using"],
  [/\bleveraged\b/gi, "used"],
  [/\bleverage\b/gi, "use"],
  [/\butilizes\b/gi, "uses"],
  [/\butilizing\b/gi, "using"],
  [/\butilize\b/gi, "use"],
  [/\bseamlessly\b/gi, "cleanly"],
  [/\bseamless\b/gi, "smooth"],
  [/\brobust\b/gi, "solid"],
  [/\bcrucial\b/gi, "important"],
  [/\bpivotal\b/gi, "key"],
  [/\bmoreover,\s*/gi, "Also, "],
  [/\bfurthermore,\s*/gi, "Also, "],
  [/\badditionally,\s*/gi, "Also, "],
  [/\ba testament to\b/gi, "proof of"],
  [/\btestament to\b/gi, "proof of"],
  [/\btapestry\b/gi, "mix"],
  [/\bgame-changer\b/gi, "big shift"],
  [/\bgame changer\b/gi, "big shift"],
  [/\bnavigate the landscape of\b/gi, "work through"],
  [/\bunlock the power of\b/gi, "get more from"],
  [/\belevate your\b/gi, "improve your"],
];

/** Lead-ins that are dropped outright; the next letter is capitalised. */
const SLOP_LEAD_INS: RegExp[] = [
  /\bin today's fast-paced world,?\s+(\w)/gi,
  /\bit is worth noting that\s+(\w)/gi,
  /\bit's worth noting that\s+(\w)/gi,
  /\bat the end of the day,?\s+(\w)/gi,
];

/** Words the scorer counts as slop (after cleaning, these should be rare). */
const SLOP_WORDS = [
  "delve", "leverage", "robust", "seamless", "crucial", "pivotal", "tapestry",
  "testament", "moreover", "furthermore", "unlock", "elevate", "game-changer",
  "myriad", "realm", "landscape", "holistic", "synergy", "empower",
  "transformative", "foster", "streamline", "harness", "embark", "journey",
];

function matchCase(original: string, replacement: string): string {
  if (!replacement) return replacement;
  const first = original.charAt(0);
  if (first && first === first.toUpperCase() && first !== first.toLowerCase()) {
    return replacement.charAt(0).toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

function cleanProse(text: string): string {
  let out = text.replace(INVISIBLE, "").replace(ODD_SPACES, " ");

  // Typography
  out = out
    .replace(/\s*&mdash;\s*/g, ", ")
    .replace(/&ndash;/g, "-")
    .replace(/\s*—\s*/g, ", ")
    .replace(/–/g, "-")
    .replace(/−/g, "-")
    .replace(/[‘’‚′]/g, "'")
    .replace(/[“”„″]/g, '"')
    .replace(/…/g, "...")
    .replace(/^(\s*)•\s*/gm, "$1- ");

  // Clean doubled punctuation the dash swap can leave behind.
  out = out
    .replace(/,\s*,/g, ",")
    .replace(/,\s*([.;:!?])/g, "$1")
    .replace(/^,\s*/gm, "")
    .replace(/([(\[])\s*,\s*/g, "$1");

  for (const [pattern, replacement] of SLOP_SWAPS) {
    out = out.replace(pattern, (m) => matchCase(m, replacement));
  }

  for (const pattern of SLOP_LEAD_INS) {
    out = out.replace(pattern, (m, next: string) => {
      const capital = m.charAt(0) === m.charAt(0).toUpperCase();
      return capital ? next.toUpperCase() : next;
    });
  }

  return out.replace(/[ \t]{2,}/g, " ");
}

/**
 * Splits markdown into protected spans (fenced code, inline code, URLs, link
 * targets) and prose, and cleans only the prose.
 */
export function humanizeText(text: string): string {
  if (!text) return text;
  const protectedRe = /(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`|\]\([^)]*\)|https?:\/\/\S+|<[^>\n]+>)/g;
  let out = "";
  let last = 0;
  for (const m of text.matchAll(protectedRe)) {
    const idx = m.index ?? 0;
    out += cleanProse(text.slice(last, idx));
    out += m[0];
    last = idx + m[0].length;
  }
  out += cleanProse(text.slice(last));
  return out;
}

export function humanizeDraft<T extends Pick<BlogDraft, "title" | "excerpt" | "body" | "faqs" | "coverAlt">>(
  draft: T
): T {
  return {
    ...draft,
    title: humanizeText(draft.title),
    excerpt: humanizeText(draft.excerpt),
    body: humanizeText(draft.body),
    coverAlt: humanizeText(draft.coverAlt),
    faqs: (draft.faqs ?? []).map((f) => ({
      question: humanizeText(f.question),
      answer: humanizeText(f.answer),
    })),
  };
}

export type HumanizeScore = {
  burstiness: number;
  specificity: number;
  slopDensity: number;
  fingerprint: number;
  voice: number;
  overall: number;
  verdict: "PASS" | "REVIEW";
  flags: string[];
};

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

function proseOnly(text: string): string {
  return text
    .replace(/```[\s\S]*?```|~~~[\s\S]*?~~~/g, " ")
    .replace(/`[^`\n]*`/g, " code ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^#+\s.*$/gm, " ")
    .replace(/^\s*\|.*\|\s*$/gm, " ");
}

/** Five-check detection panel from li-human. Higher is more human. */
export function humanizeScore(raw: string): HumanizeScore {
  const text = proseOnly(raw);
  const words = text.split(/\s+/).filter(Boolean);
  const wc = Math.max(1, words.length);
  const flags: string[] = [];

  // BURSTINESS: coefficient of variation of sentence length.
  const sentences = text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).length >= 2);
  const lens = sentences.map((s) => s.split(/\s+/).length);
  const mean = lens.reduce((a, b) => a + b, 0) / Math.max(1, lens.length);
  const sd = Math.sqrt(lens.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, lens.length));
  const cv = mean ? sd / mean : 0;
  const burstiness = clamp((cv / 0.6) * 100);
  if (burstiness < 55) flags.push("Sentence lengths are too uniform");

  // SPECIFICITY: numbers, capitalised names, code markers per 100 words.
  const numbers = (text.match(/\b\d[\d.,%]*\b/g) ?? []).length;
  const names = (text.match(/(?<![.!?]\s)(?<!^)\b[A-Z][a-zA-Z0-9]+\b/gm) ?? []).length;
  const code = (raw.match(/`[^`\n]+`/g) ?? []).length;
  const specPer100 = ((numbers + names * 0.5 + code) / wc) * 100;
  const specificity = clamp((specPer100 / 6) * 100);
  if (specificity < 55) flags.push("Few concrete numbers, names or identifiers");

  // SLOP DENSITY
  const lower = text.toLowerCase();
  const slopHits = SLOP_WORDS.reduce(
    (n, w) => n + (lower.match(new RegExp(`\\b${w}`, "g")) ?? []).length,
    0
  );
  const slopDensity = clamp(100 - (slopHits / wc) * 100 * 40);
  if (slopHits > 0) flags.push(`${slopHits} stock AI word(s) left`);

  // FINGERPRINT: invisible chars, dashes, curly quotes per 1k chars.
  const fp =
    (raw.match(INVISIBLE) ?? []).length +
    (raw.match(/[—–“”‘’…]/g) ?? []).length;
  const fingerprint = clamp(100 - (fp / Math.max(1, raw.length / 1000)) * 25);
  if (fp > 0) flags.push(`${fp} machine typography character(s)`);

  // VOICE: contractions and structural tells.
  const contractions = (text.match(/\b\w+'(s|t|re|ve|ll|d|m)\b/gi) ?? []).length;
  const tells = [
    [/\bit'?s not (just|only) [^.]{1,60}, it'?s\b/gi, "\"It's not just X, it's Y\""],
    [/\bnot only\b[^.]{1,80}\bbut also\b/gi, "\"Not only X but also Y\""],
    [/^\s*(the result|the catch|the fix|the answer|the problem|the twist)\?\s*$/gim, "Rhetorical one-line question"],
    [/[\u{1F680}\u{1F525}\u{1F4A1}✨\u{1F3AF}]/gu, "Rocket/fire/bulb/sparkle/dart emoji"],
    [/\b(thoughts|agree|who else)\?\s*$/gim, "Engagement-bait closer"],
  ] as Array<[RegExp, string]>;
  let tellCount = 0;
  for (const [re, label] of tells) {
    const n = (raw.match(re) ?? []).length;
    if (n) {
      tellCount += n;
      flags.push(`${label} x${n}`);
    }
  }
  const voice = clamp(55 + Math.min(35, (contractions / wc) * 100 * 15) - tellCount * 15);
  if (voice < 55) flags.push("Voice reads stiff (few contractions or staged structure)");

  const checks = [burstiness, specificity, slopDensity, fingerprint, voice];
  const avg = checks.reduce((a, b) => a + b, 0) / checks.length;
  const overall = clamp(avg * 0.6 + Math.min(...checks) * 0.4);
  const verdict = overall >= 70 && Math.min(...checks) >= 55 ? "PASS" : "REVIEW";

  return { burstiness, specificity, slopDensity, fingerprint, voice, overall, verdict, flags };
}

/** Rules for the writer prompt: the structural tells a script cannot fix. */
export const HUMANIZE_RULES = [
  "HUMAN VOICE (the draft is scored on these after writing):",
  "- Vary sentence length hard: mix 4-word lines with 25-word ones. Never a run of same-length sentences.",
  "- Use contractions (it's, don't, we've) the way an engineer talks.",
  "- Be specific: real numbers from the brief, named tools, versions, identifiers in backticks.",
  "- Never write \"It's not just X, it's Y\" or \"not only X but also Y\".",
  "- No reflex rule-of-three lists of adjectives or nouns.",
  "- No staged one-line reveal questions (\"The result?\", \"The catch?\").",
  "- No engagement-bait closers (\"Thoughts?\", \"Agree?\", \"Who else?\").",
  "- Never use: delve, leverage, utilize, robust, seamless, crucial, pivotal, tapestry, myriad, moreover, furthermore, holistic, synergy, empower, harness, embark, journey.",
  "- Straight quotes only, no ellipsis character, no em or en dashes.",
].join("\n");
