// Tests the reading loop (loop.mjs) with a scripted fake model: no API key, no network.
//   node scripts/explorer/test-loop.mjs
process.env.AI_API_KEY = "";
const { readPostFully, MAX_CALLS } = await import("./loop.mjs");
const { FIELDS } = await import("./fetcher.mjs");
const post = { url: "https://www.ptt.cc/bbs/Rent_tao/M.1.A.1.html", board: "Rent_tao", author: "x", postedAt: null,
  title: "[無/桃園/龜山] 免仲介 三房兩廳 龜山後街",
  text: "租金：24000\n押金：兩個月\n坪數：30坪\n格局：3房2廳1衛\n寵物：不可\n含水費，近龜山後街，廚房可開伙", images: [] };
const nulls = Object.fromEntries(FIELDS.map((f) => [f, null]));
const good = { fields: { ...nulls, titleEn: "No broker fee, 3BR in Guishan", rentMin: 24000, rentMax: 24000, depositMonths: 2, sizePing: 30, bedrooms: 3, livingRooms: 2, bathrooms: 1, petsAllowed: false, genderRule: "any", city: "桃園", district: "龜山", utilities: "含水費", cookingAllowed: true },
  evidence: { rentMin: "租金：24000", rentMax: "租金：24000", depositMonths: "押金：兩個月", sizePing: "坪數：30坪", bedrooms: "3房2廳1衛", livingRooms: "3房2廳1衛", bathrooms: "3房2廳1衛", petsAllowed: "寵物：不可", genderRule: "[無/桃園/龜山]", city: "[無/桃園/龜山]", district: "[無/桃園/龜山]", utilities: "含水費", cookingAllowed: "可開伙" },
  notInPost: ["kind", "floor", "minStay", "smokingAllowed", "equipment", "address"], complete: true };
const without = (f) => { const a = structuredClone(good); a.fields[f] = null; delete a.evidence[f]; return a; };
const ok = { problems: [] };
function fake(script) {
  let i = 0; const log = [];
  const chat = async (system, user) => { const kind = system.startsWith("You are the second reader") ? "review" : "read"; log.push(kind + (user.includes("PROBLEMS") ? "+feedback" : "")); return script[i++]?.(kind, user) ?? null; };
  return { chat, log };
}
async function run(name, script, opts = {}) {
  const f = fake(script);
  const l = await readPostFully(post, { chat: f.chat, ai: true, ...opts });
  console.log(`\n## ${name}\ncalls: ${f.log.join(" > ")}\nstatus=${l.check.status} rounds=${l.check.rounds} calls=${l.check.calls} by=${l.extractedBy} deposit=${l.depositMonths} rent=${l.rentMin} beds=${l.bedrooms}\nissues=${JSON.stringify(l.check.issues)}`);
}
await run("1. complete first time, second reader agrees (early stop)", [() => good, () => ok]);
await run("2. model misses the deposit, loop sends it back", [() => without("depositMonths"), () => good, () => ok]);
await run("3. model wrongly says 'not in post', second reader finds it", [() => ({ ...without("cookingAllowed"), notInPost: [...good.notInPost, "cookingAllowed"] }), () => ({ problems: [{ field: "cookingAllowed", kind: "missing", quote: "廚房可開伙", value: true }] }), () => good, () => ok]);
await run("4. second reader invents a quote: ignored", [() => good, () => ({ problems: [{ field: "floor", kind: "missing", quote: "5樓公寓", value: "5" }] })]);
await run("5. wrong rent, fixed on retry", [() => ({ ...good, fields: { ...good.fields, rentMin: 2400 } }), () => good, () => ok]);
await run("6. model never fixes the deposit: hard cap, filled from template", [() => without("depositMonths"), () => without("depositMonths"), () => without("depositMonths"), () => without("depositMonths"), () => without("depositMonths"), () => good]);
await run("7. model never says complete: cap, the kept last call still runs the second reader", Array(6).fill(() => ({ ...good, complete: false })));
await run("8. AI down (no answer): rule reader", []);
await run("9. no AI key", [], { ai: false });
console.log("\nMAX_CALLS", MAX_CALLS);
await run("10. rounds run out, final second reader proves a wrong value: flagged", [() => ({ ...good, complete: false, fields: { ...good.fields, petsAllowed: true } }), ...Array(3).fill(() => ({ ...good, complete: false, fields: { ...good.fields, petsAllowed: true } })), () => ({ problems: [{ field: "petsAllowed", kind: "wrong", quote: "寵物：不可", value: false }] })]);
await run("11. pets read wrong, the template conflict sends it back, fixed", [() => ({ ...good, fields: { ...good.fields, petsAllowed: true } }), () => good, () => ok]);
await run("12. pets wrong every round, second reader says fine: still flagged by the template conflict", [...Array(4).fill(() => ({ ...good, fields: { ...good.fields, petsAllowed: true } })), () => ok]);
