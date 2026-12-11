import assert from "node:assert/strict";
import { test } from "node:test";
import { humanizeDraft, humanizeScore, humanizeText } from "./humanize";

test("strips invisible characters and machine typography", () => {
  const out = humanizeText("Fast​ code — really fast… “quoted” it’s 1–2");
  assert.equal(out, 'Fast code, really fast... "quoted" it\'s 1-2');
});

test("swaps the slop lexicon and keeps case", () => {
  assert.equal(humanizeText("We leverage a robust queue."), "We use a solid queue.");
  assert.equal(humanizeText("Moreover, it works."), "Also, it works.");
  assert.equal(humanizeText("It's worth noting that retries matter."), "Retries matter.");
});

test("leaves code, URLs and link targets alone", () => {
  const src = "Use `leverage()` here — see [docs](https://x.dev/robust—path) and\n```\nconst seamless = 1; // —\n```";
  const out = humanizeText(src);
  assert.ok(out.includes("`leverage()`"));
  assert.ok(out.includes("(https://x.dev/robust—path)"));
  assert.ok(out.includes("const seamless = 1; // —"));
  assert.ok(out.startsWith("Use `leverage()` here, see"));
});

test("keeps right-arrow list markers", () => {
  assert.equal(humanizeText("→ one\n→ two"), "→ one\n→ two");
});

test("humanizeDraft cleans every text field", () => {
  const d = humanizeDraft({
    title: "A seamless — rollout",
    excerpt: "Delve in",
    body: "Body — text",
    coverAlt: "alt​",
    faqs: [{ question: "Why…", answer: "Crucial" }],
  });
  assert.equal(d.title, "A smooth, rollout");
  assert.equal(d.excerpt, "Dig in");
  assert.equal(d.body, "Body, text");
  assert.equal(d.coverAlt, "alt");
  assert.deepEqual(d.faqs, [{ question: "Why...", answer: "Important" }]);
});

test("scorer flags structural tells", () => {
  const s = humanizeScore("It's not just a cache, it's a strategy. The result?\nThoughts?");
  assert.ok(s.flags.some((f) => f.includes("It's not just")));
  assert.ok(s.flags.some((f) => f.includes("Engagement-bait")));
  assert.equal(s.verdict, "REVIEW");
});

test("a varied, specific draft scores well", () => {
  const s = humanizeScore(
    "We cut p95 from 840ms to 120ms. How? A single index on `orders.created_at` and a rewrite of the `LIMIT/OFFSET` pager into keyset pagination, which Postgres 16 handles without scanning 2 million rows first. That's it. It shipped on Tuesday and we haven't touched it since, because there's nothing left to tune there."
  );
  assert.ok(s.overall >= 60, JSON.stringify(s));
});
