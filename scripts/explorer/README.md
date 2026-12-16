# Explorer agents (step 1–2 of the agent plan: Fetch + Fuse)

```bash
node scripts/explorer/run.mjs --board Rent_tao --max 10 --pages 2 --city 桃園,林口
```

Output goes to `data/explorer/` (gitignored): `pool.json`, `ledger.json` (and `photos/<id>/` only with `EXPLORER_SAVE_PHOTOS=1`).

| Agent | File | What it does |
|---|---|---|
| Navigator | `navigator.mjs` | Walks board index pages newest → older, keeps a ledger of every post URL and text hash, so nothing is read twice. Decides from the index page alone which posts are worth a request (see "Requests per run"). |
| Fetcher | `fetcher.mjs` | Reads one post into one JSON schema. With `AI_API_KEY` + `AI_BASE_URL` in `.env` it uses the LLM (same gateway/model as `src/lib/ai.ts`, phone numbers redacted first); without, it parses PTT's `欄位：值` / `【欄位】值` template. Every field carries `evidence` (the words it came from). Missing = `null` + listed in `unknown`. Keeps imgur photo links (the website shows them from imgur). |
| Checker | `checker.mjs` | Does not trust the fetcher: each filled field's evidence must be in the post and each number must appear in it as a whole number. Used every round of the reading loop (below); what is still wrong at the end is flagged. Warns on deposit > 2 months or money before a viewing. |
| Fuse | `fuse.mjs` | Deterministic. Dice similarity on character bigrams of the normalised text; ≥ 0.9 = same room, keep the most complete copy. A text match does **not** count when kind, rent range or district contradict (one landlord's template for two rooms is > 90 % similar). |

## Reading loop (`loop.mjs`)
Each post is read until it is complete and double-checked, at most `MAX_CALLS` (5) model calls per post:
1. The LLM reads the post and says which fields the post does not state (`notInPost`) and whether it is `complete`.
2. A review without AI: the checker (evidence really in the post, whole numbers, types), conflicts with the template
   reader (yes/no rules, deposit, layout), facts the template reader found but the LLM left empty, and keywords
   (押金, 坪, 寵物 …) for fields that are neither filled nor in `notInPost`. Problems go back to the LLM with its last answer.
3. Early stop: no problems and the model says complete. Then a **second reader** (separate prompt) always checks the
   record for wrong values and missed facts; findings only count with a quote that is really in the post.
4. The last call is always kept for the second reader. If the rounds run out, it still checks the last record, and a
   wrong value it proves flags the room. Empty fields the template states are filled from it if the checker accepts them.
Reposts (same text) are skipped before any AI call. Without an AI key the template reader runs once, as before.
Test without a key or network: `node scripts/explorer/test-loop.mjs` (scripted fake model, 12 cases).

## Several posts at once
The AI reading loops of up to `EXPLORER_CONCURRENCY` posts (default 3) run at the same time: while one post is being read,
the next ones are fetched. Requests to each site still wait in one line per site, 6–10 s apart, so PTT sees the same pace as before.
A post's text is claimed when it is fetched (ledger status `reading`), so a repost fetched meanwhile is skipped; the duplicate
check and the save run one at a time, so two loops finishing together can't save the same room twice.
8 posts: ~8 min → ~4 min. More than 3 hardly helps, because then the 6–10 s pace is the limit.
Test: `node scripts/explorer/test-pool.mjs`.

## Requests per run
One PTT index or search page is one request and lists 20 posts with title, author and posting time (the post id
`M.<unix time>` is the posting time). The navigator skips from that list alone, with no request:
already read · 徵/公告 · `Re:` replies · titles saying 已租出 · older than `EXPLORER_MAX_AGE_DAYS` (60) ·
the same author's same title as an offer already read in that time (landlords bump the same offer every few days; the
newest copy is read). A page of only old posts ends the walk. Each remaining post costs one request.
Photos are not downloaded: imgur links are stored and shown from imgur (`EXPLORER_SAVE_PHOTOS=1` saves copies).
A search reads up to `EXPLORER_MAX_POSTS` (20) posts.

Real 台北 search page (Dec 2026): 20 posts, 9 of them bumps of 4 offers → 11 fetched.
Before: 1 + 8 posts (~5 different rooms) + up to 32 imgur downloads in the same line. After: 1 + 11 posts (11 rooms), no downloads.
Test: `node scripts/explorer/test-navigator.mjs`.

## Judge: whole flats and seats (`judge.mjs`)
After reading, the judge labels each post `room` (套房), `shared_room` (雅房) or `whole_flat`, and keeps the words it
decided on (`offerQuote`). First choice is the reader agent's own call (`aiOffer`, asked in the same AI call as the
English summary, `translate.mjs`): it can tell that a 三房兩廳 for one rent is a whole flat even without the word 整層.
Its call counts only if the words it quotes really stand in the title, 類型 or text, and a whole flat needs a bedroom
count. Otherwise – no AI key, no answer, a quote not in the post – the fixed keywords decide (整層 / 整棟 / 整戶 / 透天;
title first, then the 類型 field, then the text).
For whole flats it sets the seats per bedroom (`roomSeats`, `seatsTotal`): 1 per bedroom, 2 only where the post itself
allows it (主臥可住2人, 每間房可住兩人, 房間B 2人入住) – never more than the post says – plus the bed type (單人床 / 雙人床),
so a lobby can say "2nd person brings a mattress". A vague 可住2人 with no room named in a multi-bedroom flat is ignored.
Test: `node scripts/explorer/test-judge.mjs`.

## Apartment layout
`layout.mjs` reads the layout of the whole apartment (`格局：3房2廳1衛`, `三房兩廳一衛`, `３房２廳２衛浴`) into
`bedrooms`, `livingRooms`, `bathrooms` on ExternalListing. 房 only counts when 廳 or 衛 follows it (or on a 格局 line),
so 雅房, 套房 and 房東 never do. The checker accepts a count only if it stands right before its unit in the quoted words.

## Stored rooms stay up to date (`rejudge.mjs`)
Each room keeps the version of the layout + judge rules that read it (`judgeVersion`). When the worker starts, it reads
every room with an older version again – stored text only, no PTT request, no AI call – and stamps it, so this runs
once per rules change, not on every restart. A layout already found is kept; offer type and seats are worked out again.
With the AI key, a room that never had the agent's call gets one (stored text only), once: it is kept in `aiOffer`, so
later rules changes need no AI. A room the AI didn't answer stays unstamped and is tried again at the next start.
**Changing `judge.mjs` or `layout.mjs`? Bump `JUDGE_VERSION` in `judge.mjs`.**
By hand: `node scripts/explorer/rejudge.mjs` (dry run), `--write` to save.

## Rules we keep
- One request at a time, 6–10 s apart (also with several posts read at once), back off on 429/503, stop on 403. No logins, no getting around blocks (Dcard is out: Cloudflare challenge). 591 only after a terms check.
- PTT robots.txt: `search=yes, ai-train=no, use=reference`. We never train on posts.
- `pool.json` holds exact addresses and phone numbers: it stays local. Anything shown publicly uses approximate location only (see `src/lib/geo.ts`).
- Lifestyle fields (sleep, cleanliness, guests, noise, flatmates) are almost always `unknown` here. That is the input for the probe step, which needs the user's approval for every message.

## Known gaps
- No screenshots yet (needs Playwright); posts without imgur photos have no picture.
- `Rent_tao` is nationwide despite the name: use `--city` to filter.
