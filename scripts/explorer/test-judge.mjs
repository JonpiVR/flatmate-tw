// Checks the judge step: offer type and seats per bedroom, only from the post's own words.
// Run: node scripts/explorer/test-judge.mjs
import { judge, judgeOffer } from "./judge.mjs";
let failed = 0;
const ok = (cond, msg, got) => { console.log(`${cond ? "ok  " : "FAIL"} ${msg}${cond ? "" : ` – got ${JSON.stringify(got)}`}`); if (!cond) failed++; };

let j = judge({ title: "[無/桃園/龜山] 近A7捷運 整層出租 三房兩廳", kind: null, bedrooms: 3 }, "格局：3房2廳1衛\n租金：24000");
ok(j.offerType === "whole_flat" && j.seatsTotal === 3 && j.roomSeats.every((r) => r.seats === 1), "whole flat, post says nothing about 2 people: 1 seat per bedroom", j);

j = judge({ title: "[無/新北/林口] 林口長庚旁 兩房一廳", kind: "整層住家", bedrooms: 2 }, "兩房一廳一衛，整層出租\n主臥可住2人，單人床\n次臥單人床");
ok(j.offerType === "whole_flat" && j.seatsTotal === 3 && j.roomSeats[0].seats === 2 && j.roomSeats[0].bed === "single", "主臥可住2人 + 單人床: master 2 seats, single bed", j);
ok(j.roomSeats[0].quote.includes("主臥可住2人"), "keeps the words it came from", j.roomSeats[0].quote);

j = judge({ title: "整層 4房", kind: null, bedrooms: 4 }, "每間房皆可住兩人，雙人床");
ok(j.seatsTotal === 8 && j.roomSeats.every((r) => r.bed === "double"), "每間房可住兩人: every room 2, double bed", j);

j = judge({ title: "整層出租", kind: null, bedrooms: 3 }, "可住2人");
ok(j.seatsTotal === 3, "vague 可住2人 without a room name in a 3-bedroom flat: not used", j);

j = judge({ title: "整層出租 套房x2", kind: null, bedrooms: 2 }, "房間B 2人入住OK");
ok(j.roomSeats[1].seats === 2 && j.roomSeats[0].seats === 1, "房間B 2人入住: second bedroom", j);

ok(judgeOffer({ title: "[女/台北/大安] 整層共5間雅房出租" }).offerType === "shared_room", "整層共5間雅房 is rooms, not the flat");
ok(judgeOffer({ title: "[無/台北/中山] 獨立套房 近行天宮" }).offerType === "room", "獨立套房 = room");
ok(judgeOffer({ title: "溫馨小屋", kind: "", text: "透天整棟出租，可養寵物" }).offerType === "whole_flat", "透天整棟 in the text");
ok(judge({ title: "整層出租", bedrooms: null }, "").roomSeats === null, "no bedroom count: no seats (no lobby)");

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
