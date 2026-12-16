// Checks the parts that let several reading loops run at once without being rude to PTT or saving a room twice.
// Run: node scripts/explorer/test-pool.mjs (no network: fetch is faked, delays are shortened).
process.env.EXPLORER_MIN_DELAY_MS = "150"; // the real pace is 6000 ms; the rule tested is the same
const { politeFetch, taskPool, serial } = await import("./lib.mjs");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const ok = (cond, msg) => { console.log(`${cond ? "ok  " : "FAIL"} ${msg}`); if (!cond) failed++; };

// 1. Pool: never more than `limit` tasks at once, all finish, a failing task doesn't stop the others.
{
  const pool = taskPool(3);
  let now = 0, peak = 0, done = 0;
  for (let i = 0; i < 8; i++) {
    await pool.add(async () => {
      now++; peak = Math.max(peak, now);
      await sleep(30 + 10 * (i % 3));
      now--;
      if (i === 4) throw new Error("post 4 failed");
      done++;
    });
  }
  await pool.drain();
  ok(peak === 3, `pool: at most 3 at once (peak ${peak})`);
  ok(done === 7 && pool.errors.length === 1, `pool: 7 done, 1 error kept (${done}, ${pool.errors.length})`);
}

// 2. Pacing: requests from 3 parallel callers still leave one by one, >= MIN_DELAY apart.
{
  const times = [];
  globalThis.fetch = async () => { times.push(Date.now()); return new Response("hi"); };
  const pool = taskPool(3);
  for (let i = 0; i < 3; i++) await pool.add(async () => { await politeFetch("https://www.ptt.cc/a"); await politeFetch("https://www.ptt.cc/b"); });
  await pool.drain();
  const gaps = times.slice(1).map((t, i) => t - times[i]);
  ok(times.length === 6, `pacing: 6 requests made (${times.length})`);
  ok(gaps.every((g) => g >= 145), `pacing: every gap >= 150 ms (${gaps.join(", ")})`);
}

// 2b. Another site has its own line: a Flickr call doesn't wait behind PTT, PTT still waits for PTT.
{
  const times = {};
  globalThis.fetch = async (u) => { (times[new URL(u).host] ??= []).push(Date.now()); return new Response("hi"); };
  const t0 = Date.now();
  await Promise.all([politeFetch("https://www.ptt.cc/c"), politeFetch("https://www.ptt.cc/d"), politeFetch("https://api.flickr.com/e")]);
  const [p1, p2] = times["www.ptt.cc"], f = times["api.flickr.com"][0];
  ok(p2 - p1 >= 145, `per site: PTT requests still >= 150 ms apart (${p2 - p1})`);
  ok(f - t0 < p2 - t0, `per site: Flickr didn't wait for the second PTT request (${f - t0} < ${p2 - t0})`);
}

// 3. 429 makes everyone in line wait, not just the caller that got it.
{
  const times = [];
  let first = true;
  globalThis.fetch = async () => { times.push(Date.now()); if (first) { first = false; return new Response("", { status: 429 }); } return new Response("ok"); };
  const t0 = Date.now();
  // the real back-off is 60 s: the test only checks the retry waits far longer than the normal pace
  const p = Promise.race([politeFetch("https://www.ptt.cc/x").then(() => "done"), sleep(1500).then(() => "waiting")]);
  ok((await p) === "waiting", `429: next request held back (> 1.5 s, real back-off 60 s) after ${Date.now() - t0} ms`);
}

// 4. Mutex: two loops finishing together – only one saves a room that the other already saved.
{
  const one = serial();
  const db = new Set();
  let saves = 0;
  const save = (room) => one(async () => {
    if (db.has(room)) return "merged";
    await sleep(20); // the slow database write where a race would happen
    db.add(room); saves++;
    return "saved";
  });
  const results = await Promise.all([save("same room"), save("same room"), save("other")]);
  ok(saves === 2 && results.filter((r) => r === "merged").length === 1, `mutex: same room saved once (${results.join(", ")})`);
  const order = [];
  await Promise.all([one(async () => { await sleep(30); order.push(1); }), one(async () => order.push(2))]);
  ok(order.join() === "1,2", `mutex: in order (${order.join()})`);
  const err = await one(async () => { throw new Error("db down"); }).catch((e) => e.message);
  ok(err === "db down" && (await one(async () => "still works")) === "still works", "mutex: an error doesn't jam the line");
}

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
