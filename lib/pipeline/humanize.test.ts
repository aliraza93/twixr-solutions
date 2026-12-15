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

test("a lone number opener becomes a word in the first paragraph", async () => {
  const { fixNumberOpener } = await import("./humanize");
  assert.equal(
    fixNumberOpener("3. That is how many things go wrong.\n\nNext paragraph."),
    "Three. That is how many things go wrong.\n\nNext paragraph."
  );
  assert.equal(
    fixNumberOpener("3.\n\nThat is how many things break.\n\nMore."),
    "Three. That is how many things break.\n\nMore."
  );
  assert.equal(fixNumberOpener("140. That is the count."), "140\\. That is the count.");
  const list = "1. First\n2. Second\n3. Third";
  assert.equal(fixNumberOpener(list), list);
  assert.equal(fixNumberOpener("Plain opener.\n\n3. later item"), "Plain opener.\n\n3. later item");
});

test("count mismatch between hook and list is flagged", async () => {
  const { countMismatch } = await import("./humanize");
  const post = "3.\n\nThat is how many things break.\n\n1. a\n2. b\n3. c\n4. d\n5. e";
  assert.deepEqual(countMismatch(post), ["Hook says 3 but the numbered list has 5 items"]);
  assert.deepEqual(countMismatch("Three things.\n\n1. a\n2. b\n3. c"), []);
  assert.deepEqual(countMismatch("Nothing counted here.\n\n1. a\n2. b"), []);
});

test("excerpt is clamped at a sentence or word, never mid-phrase", async () => {
  const { clampExcerpt } = await import("./humanize");
  const long = "Most RTL invoice implementations flip the layout and call it done. Here is what actually breaks - numerals, amounts in words, mixed-language fields - and how to fix each one.";
  assert.equal(clampExcerpt(long), "Most RTL invoice implementations flip the layout and call it done.");
  const noStop = "word ".repeat(60).trim();
  const out = clampExcerpt(noStop);
  assert.ok(out.length <= 160 && out.endsWith("word..."), out);
  assert.equal(clampExcerpt("Short one."), "Short one.");
});
