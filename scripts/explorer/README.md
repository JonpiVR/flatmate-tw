# Explorer agents (step 1–2 of the agent plan: Fetch + Fuse)

```bash
node scripts/explorer/run.mjs --board Rent_tao --max 10 --pages 2 --city 桃園,林口
```

Output goes to `data/explorer/` (gitignored): `pool.json`, `ledger.json`, `photos/<id>/`.

| Agent | File | What it does |
|---|---|---|
| Navigator | `navigator.mjs` | Walks board index pages newest → older, keeps a ledger of every post URL and text hash, so nothing is read twice. Skips "徵" (wanted) posts. |
| Fetcher | `fetcher.mjs` | Reads one post into one JSON schema. With `AI_API_KEY` + `AI_BASE_URL` in `.env` it uses the LLM (same gateway/model as `src/lib/ai.ts`, phone numbers redacted first); without, it parses PTT's `欄位：值` / `【欄位】值` template. Every field carries `evidence` (the words it came from). Missing = `null` + listed in `unknown`. Saves imgur photos. |
| Checker | `checker.mjs` | Does not trust the fetcher: each filled field's evidence must be in the post and each number must appear in it. Fails go back to the LLM fetcher once with the problems, then are flagged. Warns on deposit > 2 months or money before a viewing. |
| Fuse | `fuse.mjs` | Deterministic. Dice similarity on character bigrams of the normalised text; ≥ 0.9 = same room, keep the most complete copy. A text match does **not** count when kind, rent range or district contradict (one landlord's template for two rooms is > 90 % similar). |

## Rules we keep
- One request at a time, 6–10 s apart, back off on 429/503, stop on 403. No logins, no getting around blocks (Dcard is out: Cloudflare challenge). 591 only after a terms check.
- PTT robots.txt: `search=yes, ai-train=no, use=reference`. We never train on posts.
- `pool.json` holds exact addresses and phone numbers: it stays local. Anything shown publicly uses approximate location only (see `src/lib/geo.ts`).
- Lifestyle fields (sleep, cleanliness, guests, noise, flatmates) are almost always `unknown` here. That is the input for the probe step, which needs the user's approval for every message.

## Known gaps
- No screenshots yet (needs Playwright); posts without imgur photos have no picture.
- `Rent_tao` is nationwide despite the name: use `--city` to filter.
