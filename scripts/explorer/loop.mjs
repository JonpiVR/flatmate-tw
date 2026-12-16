// Reading loop: the fetcher keeps working on one post until it has every field the post states, then a
// second reader double-checks it. Replaces the old "one read + at most one retry".
//
//   round:  read (LLM)  ->  deterministic review  ->  done?  ->  second reader (mandatory)  ->  done
//                 ^                                     |                     |
//                 +-------- feedback (what is wrong or missing) <------------+
//
// Deterministic review, every round, no AI:
//   - checker.mjs: every value has evidence that is really in the post, numbers appear in it, types are right
//   - conflicts: the rule reader read a yes/no rule, the deposit or the layout differently
//   - missed facts: the rule reader (PTT template + layout) found a value the LLM left empty
//   - hints: the post uses a field's keyword (押金, 坪, 寵物 …) but the field is neither filled nor in notInPost
// Early stop: the model says it is complete AND the review finds nothing. Then the second reader always runs once:
// a separate prompt that hunts for wrong values and facts the record misses. Its findings only count when their
// quote is really in the post. Anything still missing after the last round is filled from the rule reader when the
// checker accepts that value, so a fact the template states is never lost.
// Hard cap: MAX_CALLS model calls per post (reads + second readers), whatever happens. The last call is always kept
// for the second reader, so no record is saved without the double check while the model answers. If the rounds
// run out, the second reader still checks the last record: a wrong value it proves with a quote flags the room.
// Without AI the rule reader runs once and is checked, as before.
import { SYSTEM, userPrompt, extract, ruleExtract, FIELDS } from "./fetcher.mjs";
import { check } from "./checker.mjs";
import { chatJson, AI_ENABLED, normalize, PHONE_RE } from "./lib.mjs";

export const MAX_CALLS = 5; // e.g. read, review, read, review, read

// Keywords that mean "the post probably says something about this field".
const HINTS = {
  rentMin: /租金|月租|租\s*[:：]|\d+\s*元\s*\/?\s*月|\d+\s*\/\s*月/,
  depositMonths: /押金|押\s*[一二兩三\d]/,
  sizePing: /坪/,
  kind: /雅房|套房|整層|類型/,
  bedrooms: /格局|[0-9０-９一二兩三四五六]\s*房\s*[0-9０-９一二兩三四五六]\s*廳/,
  floor: /樓層|[0-9]+\s*[樓F]\b|[0-9]+\s*樓/,
  minStay: /租期|最短|至少租|起租/,
  genderRule: /限女|限男|男女不拘|性別/,
  petsAllowed: /寵物|養貓|養狗|毛小孩/,
  smokingAllowed: /抽菸|吸菸|禁菸|菸/,
  cookingAllowed: /開伙|煮飯|下廚/,
  utilities: /水電|電費|水費|管理費|網路費/,
};

export const REVIEW_SYSTEM = `You are the second reader. Another reader turned a rental post from PTT (Taiwan, Traditional Chinese)
into a JSON record. Check it against the post. Report only:
- "wrong": a filled value the post contradicts or does not support,
- "missing": a fact the post clearly states that the record leaves empty (null).
Fields: ${FIELDS.join(", ")}.
For each problem quote the exact words of the post (character for character) and give the correct value.
Do not report style, translations, or fields the post does not mention.
Answer as JSON: {"problems": [{"field": "...", "kind": "wrong"|"missing", "quote": "...", "value": …}]}`;

const CONFLICT_FIELDS = ["petsAllowed", "smokingAllowed", "cookingAllowed", "depositMonths", "bedrooms", "livingRooms", "bathrooms"];
const filled = (v) => v !== null && v !== undefined && v !== "" && !(Array.isArray(v) && v.length === 0);

/** Problems a program can find without AI. */
export function review(listing, post) {
  const res = check(listing, post);
  const problems = res.issues.map((i) => `wrong: ${i}`);
  const rules = ruleExtract(post);
  const missed = [];
  for (const [f, v] of Object.entries(rules.fields)) {
    if (!FIELDS.includes(f)) continue;
    // the template reader read the same words differently: yes/no rules, deposit and layout must agree
    if (filled(listing[f]) && CONFLICT_FIELDS.includes(f) && listing[f] !== v) {
      problems.push(`wrong: ${f} is ${JSON.stringify(listing[f])}, but the post says 「${rules.evidence[f]}」 (that looks like ${JSON.stringify(v)})`);
      continue;
    }
    if (filled(listing[f])) continue;
    missed.push(f);
    problems.push(`missing: ${f} – the post says 「${rules.evidence[f]}」 (that looks like ${JSON.stringify(v)})`);
  }
  const notInPost = new Set(listing.selfCheck?.notInPost ?? []);
  const text = `${post.title}\n${post.text}`;
  const hinted = Object.entries(HINTS)
    .filter(([f, re]) => !filled(listing[f]) && !missed.includes(f) && !notInPost.has(f) && re.test(text))
    .map(([f]) => f);
  for (const f of hinted) problems.push(`check: ${f} – the post seems to mention it; fill it with evidence or list it in notInPost`);
  return { ok: res.ok, issues: res.issues, warnings: res.warnings, missed, hinted, problems };
}

/** The mandatory second reader. Keeps only findings whose quote really is in the post. */
async function secondReader(listing, post, chat) {
  const record = Object.fromEntries(FIELDS.map((f) => [f, listing[f]]));
  const text = post.text.replace(PHONE_RE, "[phone]");
  const ans = await chat(REVIEW_SYSTEM, `TITLE: ${post.title}\nPOST:\n${text.slice(0, 6000)}\n\nRECORD:\n${JSON.stringify(record)}`);
  if (!ans || !Array.isArray(ans.problems)) return { ran: !!ans, problems: [] };
  const hay = normalize(`${post.title}\n${post.text}`);
  const problems = ans.problems
    .filter((p) => p && FIELDS.includes(p.field) && typeof p.quote === "string" && p.quote.trim())
    .filter((p) => hay.includes(normalize(p.quote)))
    .map((p) => `${p.kind === "missing" ? "missing" : "wrong"}: ${p.field} – second reader: the post says 「${p.quote}」${p.value !== undefined ? ` (→ ${JSON.stringify(p.value)})` : ""}`);
  return { ran: true, problems };
}

/** Fills fields that are still empty with rule-reader values the checker accepts. Returns the fields it filled. */
function fillFromRules(listing, post) {
  const rules = ruleExtract(post);
  const added = [];
  for (const [f, v] of Object.entries(rules.fields)) {
    if (!FIELDS.includes(f) || filled(listing[f])) continue;
    const trial = { ...listing, [f]: v, evidence: { [f]: rules.evidence[f] } };
    if (!check(trial, post).issues.some((i) => i.startsWith(`${f}:`))) {
      listing[f] = v;
      listing.evidence = { ...listing.evidence, [f]: rules.evidence[f] };
      listing.unknown = listing.unknown.filter((u) => u !== f);
      added.push(f);
    }
  }
  return added;
}

/**
 * Reads one post until it is complete and double-checked, or MAX_CALLS is used up.
 * Returns the listing with listing.check = { status, issues, warnings, rounds, calls, missed }.
 * `chat` can be replaced in tests (same signature as chatJson).
 */
export async function readPostFully(post, { chat = chatJson, ai = AI_ENABLED, maxCalls = MAX_CALLS, log = () => {} } = {}) {
  if (!ai) {
    const listing = await extract(post, null, null);
    const r = review(listing, post);
    listing.check = { status: r.ok ? "pass" : "flagged", issues: r.issues, warnings: r.warnings, rounds: 1, calls: 0, missed: r.hinted };
    return listing;
  }

  let calls = 0, rounds = 0, feedback = null, previous = null, listing = null, last = null, reviewed = false, lateFindings = [];
  while (calls < maxCalls - 1) { // the last call is kept for the second reader, so it always runs

    rounds++;
    calls++;
    const answer = await chat(SYSTEM, userPrompt(post, feedback, previous));
    const next = await extract(post, null, answer ?? null); // no answer: the rule reader
    if (next.extractedBy !== "llm") { listing = listing ?? next; break; } // the model is down: keep what we have
    listing = next;
    previous = answer;
    last = review(listing, post);
    log(`round ${rounds}: ${last.problems.length ? last.problems.length + " problem(s)" : "clean"}${listing.selfCheck?.complete ? ", says complete" : ""}`);

    if (last.problems.length === 0 && listing.selfCheck?.complete) {
      calls++;
      const second = await secondReader(listing, post, chat); // mandatory double check
      reviewed = second.ran;
      log(`second reader: ${second.problems.length ? second.problems.join(" | ") : "agrees"}`);
      if (second.problems.length === 0) break; // early stop: complete and confirmed
      feedback = second.problems;
    } else if (last.problems.length === 0) {
      feedback = ["You did not confirm the record. Go through every field once more; list the ones the post does not state in notInPost and set complete."];
    } else {
      feedback = last.problems;
    }
  }

  // out of rounds without a confirmed record: the second reader still runs once, and what it finds is reported
  if (!reviewed && listing.extractedBy === "llm" && calls < maxCalls) {
    calls++;
    const second = await secondReader(listing, post, chat);
    reviewed = second.ran;
    lateFindings = second.problems;
    log(`second reader (final): ${lateFindings.length ? lateFindings.join(" | ") : "agrees"}`);
  }

  const fromRules = fillFromRules(listing, post);
  const final = review(listing, post);
  const lateWrong = lateFindings.filter((p) => p.startsWith("wrong:"));
  const conflicts = final.problems.filter((p) => p.startsWith("wrong: ") && !final.issues.some((i) => p === `wrong: ${i}`));
  const status = !final.ok || lateWrong.length || conflicts.length ? "flagged" : rounds === 1 ? "pass" : "pass_on_retry";
  const notes = [
    ...(fromRules.length ? [`filled from the post's template: ${fromRules.join(", ")}`] : []),
    ...(!reviewed && listing.extractedBy === "llm" ? ["second reader did not run (call limit or no answer)"] : []),
    ...final.hinted.map((f) => `may be in the post but not read: ${f}`),
  ];
  listing.check = {
    status,
    issues: [...final.issues, ...conflicts, ...lateFindings, ...notes],
    warnings: final.warnings,
    rounds,
    calls,
    missed: final.hinted,
  };
  if (fromRules.length) listing.extractedBy = "llm+rules";
  return listing;
}
