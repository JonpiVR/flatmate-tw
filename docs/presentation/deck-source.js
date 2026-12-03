// Flatmate – Final Project Phase 1 deck (Part 0–3). Run: node deck.js
const pptxgen = require("pptxgenjs");
const fs = require("fs");

const A = "/a"; // assets mount
const OUT = process.argv[2] || "flatmate.pptx";
const C = {
  teal: "0F766E", tealDark: "134E4A", tealLight: "CCFBF1", tealBg: "F0FDFA",
  orange: "EA580C", orangeLight: "FFEDD5",
  ai: "7C3AED", aiLight: "EDE9FE", user: "0F766E", sys: "D97706", sysLight: "FEF3C7",
  text: "1C1917", muted: "57534E", line: "E7E5E4", white: "FFFFFF", bg: "FAFAF9",
};
const KIND = { ai: { c: C.ai, l: "AI-driven" }, user: { c: C.user, l: "User-driven" }, sys: { c: C.sys, l: "Rule-based system" } };

const size = (f) => { const b = fs.readFileSync(f); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; };

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.33 x 7.5
pres.title = "Flatmate – Generative AI for Mental Health / Social Good";
pres.theme = { headFontFace: "Calibri", bodyFontFace: "Calibri" };

const AI_NOTE_PROTOTYPE =
  "AI tools used: The screens are screenshots of our working Flatmate prototype (Next.js web app). The prototype code was written with the help of Claude (Anthropic), used through Claude Code. The AI recommendations shown on the screens are generated live by the university's CGU LLM gateway (model gpt-6-luna). The numbered annotations were added programmatically (Playwright script written with Claude). All content was reviewed by our team.";

function header(slide, part, title) {
  slide.background = { color: C.white };
  slide.addText(part.toUpperCase(), { x: 0.6, y: 0.32, w: 12, h: 0.3, fontSize: 12, bold: true, color: C.teal, charSpacing: 2, margin: 0, isTextBox: true });
  slide.addText(title, { x: 0.6, y: 0.62, w: 12.1, h: 0.62, fontSize: 30, bold: true, color: C.text, margin: 0, isTextBox: true });
}

// ---------------------------------------------------------------- Part 0: cover
{
  const s = pres.addSlide();
  s.background = { color: C.tealDark };
  s.addShape(pres.shapes.OVAL, { x: 9.6, y: -2.2, w: 6, h: 6, fill: { color: C.teal, transparency: 35 }, line: { type: "none" } });
  s.addText("PART 0  ·  GENERATIVE AI FOR MENTAL HEALTH / SOCIAL GOOD", { x: 0.7, y: 0.5, w: 9, h: 0.3, fontSize: 12, bold: true, color: "99F6E4", charSpacing: 2, margin: 0, isTextBox: true });
  s.addImage({ path: `${A}/icons/logo.png`, x: 0.7, y: 1.1, w: 1.1, h: 1.1, altText: "Flatmate logo: a house with two people" });
  s.addText("Flatmate", { x: 2.0, y: 1.05, w: 7, h: 0.8, fontSize: 48, bold: true, color: C.white, margin: 0, isTextBox: true });
  s.addText("室友 · AI flatmate matching for Taipei", { x: 2.0, y: 1.85, w: 8, h: 0.4, fontSize: 18, color: "CCFBF1", margin: 0, isTextBox: true });
  s.addText("Helping newcomers find a shared home – and people they feel at home with.", {
    x: 0.7, y: 2.55, w: 9.5, h: 0.5, fontSize: 20, italic: true, color: C.white, margin: 0, isTextBox: true,
  });
  s.addText("Team 08", { x: 0.7, y: 3.35, w: 4, h: 0.4, fontSize: 18, bold: true, color: "FDBA74", margin: 0, isTextBox: true });

  const n = 3, cw = 3.55, gap = 0.35, x0 = 0.7, y0 = 3.95;
  const MEMBERS = [
    { name: "Jona Hallbaur", id: "[Student ID]", nick: "[Nickname]", avatar: "avatar-jona.png" },
    { name: "[Name]", id: "[Student ID]", nick: "[Nickname]" },
    { name: "[Name]", id: "[Student ID]", nick: "[Nickname]" },
  ];
  for (let i = 0; i < n; i++) {
    const x = x0 + i * (cw + gap);
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y: y0, w: cw, h: 3.0, rectRadius: 0.15, fill: { color: C.white, transparency: 8 }, line: { type: "none" }, objectName: `member-card-${i + 1}` });
    const m = MEMBERS[i];
    if (m.avatar) {
      s.addImage({ path: `${A}/icons/${m.avatar}`, x: x + (cw - 1.35) / 2, y: y0 + 0.2, w: 1.35, h: 1.35, altText: `Avatar of ${m.name}`, objectName: `avatar-${i + 1}` });
    } else {
      s.addShape(pres.shapes.OVAL, { x: x + (cw - 1.25) / 2, y: y0 + 0.25, w: 1.25, h: 1.25, fill: { color: C.tealLight }, line: { color: C.teal, width: 1.5, dashType: "dash" }, objectName: `avatar-${i + 1}` });
      s.addText("your\navatar", { x: x + (cw - 1.25) / 2, y: y0 + 0.25, w: 1.25, h: 1.25, fontSize: 11, color: C.teal, align: "center", valign: "middle", margin: 0, isTextBox: true });
    }
    s.addText([
      { text: m.name, options: { bold: true, fontSize: 16, color: C.text, breakLine: true } },
      { text: m.id, options: { fontSize: 13, color: C.muted, breakLine: true } },
      { text: `“${m.nick}”`, options: { fontSize: 14, italic: true, color: C.teal } },
    ], { x: x + 0.15, y: y0 + 1.65, w: cw - 0.3, h: 1.15, align: "center", valign: "top", margin: 0, isTextBox: true, paraSpaceAfter: 2 });
  }
  s.addNotes(
    "Part 0 – Cover & team info. Proposal title: Flatmate – AI flatmate matching for Taipei. " +
      "TODO before submitting: fill in the missing names, student IDs and nicknames, and replace the dashed circles with the other members' own avatars (each member designs their own). " +
      "Nickname ideas that fit the proposal: Match Maker, Safe Nest, Home Bridge, Roomie Radar.\n\n" +
      "AI tools used: Title, subtitle and slide layout were drafted with Claude (Anthropic, via Claude Code). The Flatmate logo was generated as vector code (SVG) by Claude. " +
      "Avatars: Jona's avatar was created with Claude (Anthropic, via Claude Code) as a vector illustration (SVG) based on a selfie and refined with his feedback. [Other members: name the tool you used for your avatar.]",
  );
}

// ---------------------------------------------------------------- Part 1a: scenario story
{
  const s = pres.addSlide();
  header(s, "Part 1 · Use Scenario", "Clara’s first week in Taipei");
  const story = [
    "Clara, 23, has just arrived from Hamburg for a two-semester Master’s exchange at National Taiwan University. Her hostel bed gets more expensive every week, and the flatmate posts she finds in Facebook groups are mostly in Chinese, show only a photo and a price, and ask for a deposit “to hold the room”. She has no idea who she would live with or whether the offers are real. Searching makes her anxious, and evenings alone in the hostel make her feel isolated.",
    "On Flatmate, Clara answers a few lifestyle questions: regular sleeper, tidy, cooks often, prefers a quiet home, speaks English and German. She picks Da’an and Zhongzheng, sets a budget of NT$13,000 and adds “quiet, cook together sometimes, English is fine”. Flatmate ranks the matching rooms by compatibility with the people already living there; generative AI then compares the best ones and recommends three. For each, it explains in plain language why it fits, what to ask at the viewing, and drafts a friendly first message.",
    "Clara chooses a bright room near Gongguan shared with Mei, a designer, and Kai, an engineer. The listing confirms she can register her address and apply for the rent subsidy, and a safety tip reminds her never to pay before seeing the room. She sends the message, visits on Saturday and moves in a week later.",
    "Instead of weeks of stressful scrolling, Clara finds a safe, affordable room within days – and a home where she feels she belongs.",
  ];
  s.addText(
    story.map((p, i) => ({ text: p, options: { breakLine: i < story.length - 1, paraSpaceAfter: 9, bold: i === story.length - 1, color: i === story.length - 1 ? C.teal : C.text } })),
    { x: 0.6, y: 1.5, w: 7.55, h: 5.6, fontSize: 14.5, valign: "top", margin: 0, isTextBox: true, lineSpacingMultiple: 1.05 },
  );
  const f1 = size(`${A}/frames/f1.png`), f5 = size(`${A}/frames/f5.png`);
  const iw = 4.0;
  s.addImage({ path: `${A}/frames/f1.png`, x: 8.85, y: 1.5, w: iw, h: (iw * f1.h) / f1.w, rounding: false, altText: "Before: Clara in a hostel at night, overwhelmed by Chinese-only flatmate posts asking for deposits" });
  s.addText("Before: lost in Facebook groups", { x: 8.85, y: 1.5 + (iw * f1.h) / f1.w + 0.05, w: iw, h: 0.3, fontSize: 11, color: C.muted, margin: 0, isTextBox: true });
  const y2 = 1.5 + (iw * f1.h) / f1.w + 0.45;
  s.addImage({ path: `${A}/frames/f5.png`, x: 8.85, y: y2, w: iw, h: (iw * f5.h) / f5.w, altText: "After: Clara cooking dinner with her new flatmates Mei and Kai" });
  s.addText("After: a home that fits", { x: 8.85, y: y2 + (iw * f5.h) / f5.w + 0.05, w: iw, h: 0.3, fontSize: 11, color: C.muted, margin: 0, isTextBox: true });
  s.addNotes(
    "Use scenario (about 255 words): Clara, an international exchange student, needs a room in Taipei. The story covers target user, context, unmet needs, our solution and its value (see next slide for the breakdown).\n\n" +
      "AI tools used: The scenario text was drafted with Claude (Anthropic, via Claude Code) based on our project plan and then edited by the team. The two illustrations were composed by Claude as HTML scenes using Noto Color Emoji and rendered with Playwright.",
  );
}

// ---------------------------------------------------------------- Part 1b: scenario breakdown
{
  const s = pres.addSlide();
  header(s, "Part 1 · Use Scenario", "Why Flatmate matters");
  const cards = [
    ["users", "Target users", "International and local students and young professionals looking for a room in Taipei – and tenants who need a new flatmate."],
    ["city", "Context", "Moving to a new city. Rooms are found in Facebook groups and landlord portals: unstructured, often Chinese-only, scam-prone."],
    ["needs", "Unmet needs", "Know who you will live with · trust that a listing is real · understand 入籍 / tax / rent subsidy · get past the language barrier."],
    ["idea", "Proposed solution", "Lifestyle profiles + compatibility score. Generative AI explains the 3 best matches, suggests what to ask and drafts a first message. Built-in safety tips."],
  ];
  const cw = 3.85, ch = 2.45, gx = 0.3, gy = 0.3, x0 = 0.6, y0 = 1.5;
  cards.forEach(([icon, h, t], i) => {
    const x = x0 + (i % 3) * (cw + gx), y = y0 + Math.floor(i / 3) * (ch + gy);
    s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w: cw, h: ch, rectRadius: 0.12, fill: { color: C.bg }, line: { color: C.line, width: 1 }, objectName: `card-${h}` });
    s.addShape(pres.shapes.OVAL, { x: x + 0.3, y: y + 0.28, w: 0.7, h: 0.7, fill: { color: C.tealLight }, line: { type: "none" } });
    s.addImage({ path: `${A}/icons/${icon}.png`, x: x + 0.42, y: y + 0.4, w: 0.46, h: 0.46, altText: h });
    s.addText(h, { x: x + 1.15, y: y + 0.38, w: cw - 1.35, h: 0.5, fontSize: 18, bold: true, color: C.text, margin: 0, valign: "middle", isTextBox: true });
    s.addText(t, { x: x + 0.3, y: y + 1.1, w: cw - 0.6, h: ch - 1.25, fontSize: 14, color: C.muted, margin: 0, valign: "top", isTextBox: true });
  });
  // value proposition – wide highlighted card
  const x = x0 + 1 * (cw + gx), y = y0 + ch + gy, w = 2 * cw + gx;
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h: ch, rectRadius: 0.12, fill: { color: C.orangeLight }, line: { type: "none" }, objectName: "card-value" });
  s.addShape(pres.shapes.OVAL, { x: x + 0.3, y: y + 0.28, w: 0.7, h: 0.7, fill: { color: C.white }, line: { type: "none" } });
  s.addImage({ path: `${A}/icons/value.png`, x: x + 0.42, y: y + 0.4, w: 0.46, h: 0.46, altText: "Value proposition" });
  s.addText("Value proposition – mental health & well-being", { x: x + 1.15, y: y + 0.38, w: w - 1.4, h: 0.5, fontSize: 18, bold: true, color: "9A3412", margin: 0, valign: "middle", isTextBox: true });
  s.addText(
    [
      { text: "Less stress and anxiety while searching – days instead of weeks", options: { bullet: true, breakLine: true } },
      { text: "Better-matched households: fewer conflicts, more belonging", options: { bullet: true, breakLine: true } },
      { text: "Fewer scams and clearer lease conditions for newcomers", options: { bullet: true, breakLine: true } },
      { text: "Bridges local and international students (SDG 10 & 11)", options: { bullet: true } },
    ],
    { x: x + 0.3, y: y + 1.05, w: w - 0.6, h: ch - 1.15, fontSize: 14, color: "7C2D12", margin: 0, valign: "top", paraSpaceAfter: 4, isTextBox: true },
  );
  s.addNotes(
    "Breakdown of the scenario: target users, context, unmet needs, proposed solution and value proposition, with the focus on mental health and well-being (less search stress, less loneliness, safer and more compatible living situations).\n\n" +
      "AI tools used: Text drafted with Claude (Anthropic, via Claude Code) from our project plan and edited by the team. Icons are Noto Color Emoji, rendered with Playwright.",
  );
}

// ---------------------------------------------------------------- Part 2: annotated sketches
function sketchSlide(no, title, imgs, legend, notes) {
  const s = pres.addSlide();
  header(s, `Part 2 · Annotated UI Sketch ${no} / 3`, title);
  const top = 1.45, maxH = 5.75, gap = 0.25;
  let x = 0.5;
  imgs.forEach((im) => {
    const sz = size(`${A}/shots/${im.file}`);
    let h = Math.min(maxH, im.maxW ? (im.maxW * sz.h) / sz.w : maxH);
    let w = (h * sz.w) / sz.h;
    s.addImage({ path: `${A}/shots/${im.file}`, x, y: top, w, h, altText: im.alt });
    if (im.caption) s.addText(im.caption, { x, y: top + h + 0.02, w, h: 0.28, fontSize: 11, color: C.muted, align: "center", margin: 0, isTextBox: true });
    x += w + gap;
  });
  // legend column
  const lx = Math.max(x + 0.1, 8.3), lw = 13.33 - 0.5 - lx;
  const rowH = Math.min(5.3 / legend.length, 0.8);
  legend.forEach(([n, kind, text], i) => {
    const y = 1.5 + i * rowH;
    s.addShape(pres.shapes.OVAL, { x: lx, y: y + 0.02, w: 0.32, h: 0.32, fill: { color: KIND[kind].c }, line: { type: "none" } });
    s.addText(String(n), { x: lx, y: y + 0.02, w: 0.32, h: 0.32, fontSize: 11, bold: true, color: C.white, align: "center", valign: "middle", margin: 0, isTextBox: true });
    s.addText(text, { x: lx + 0.42, y, w: lw - 0.42, h: rowH, fontSize: 12, color: C.text, valign: "top", margin: 0, isTextBox: true });
  });
  // kind legend
  let kx = 8.0;
  Object.values(KIND).forEach((k) => {
    s.addShape(pres.shapes.OVAL, { x: kx, y: 0.82, w: 0.2, h: 0.2, fill: { color: k.c }, line: { type: "none" } });
    s.addText(k.l, { x: kx + 0.27, y: 0.75, w: 1.5, h: 0.34, fontSize: 12, color: C.muted, margin: 0, valign: "middle", isTextBox: true });
    kx += 1.65;
  });
  s.addNotes(notes + "\n\n" + AI_NOTE_PROTOTYPE);
}

sketchSlide(1, "Tell Flatmate how you live",
  [
    { file: "1a-profile.png", alt: "Profile screen with lifestyle questions: sleep schedule, tidiness, smoking, pets", caption: "Profile: lifestyle questions" },
    { file: "1b-household.png", maxW: 3.6, alt: "Listing screen: household overview with gender icons, ages, who is wanted, and a flatmate card", caption: "Listing: who lives here" },
  ],
  [
    [1, "user", "Sleep schedule – one tap, three options"],
    [2, "user", "Tidiness on a 1–5 scale"],
    [3, "user", "Smoking – a hard filter: conflicting homes are hidden, not scored"],
    [4, "user", "Pets – also a hard filter"],
    [5, "sys", "Household overview built from the flatmates’ profiles: size, genders, ages, free room"],
    [6, "user", "“Looking for” – set by the current flatmates"],
    [7, "user", "Each flatmate answers the same questions – the basis of the compatibility score"],
  ],
  "Sketch 1 shows the foundation of the matching: seekers and flatmates answer the same short lifestyle questions. The listing turns this into a WG-Gesucht-style household overview, so seekers see who they would live with before they ask anything.",
);

sketchSlide(2, "AI picks: filter first, then the AI explains",
  [
    { file: "2a-match-form.png", alt: "AI picks screen: profile basis, district chips, budget, optional wishes, button Get AI picks", caption: "Input: profile + filters" },
    { file: "2b-ai-results.png", alt: "AI results: AI summary, profile comparison, reasons, what to ask, suggested first message", caption: "Output: AI recommendation" },
  ],
  [
    [1, "sys", "Shows which profile answers the matching uses – and what is missing"],
    [2, "user", "Choose up to 3 districts"],
    [3, "user", "Set the budget"],
    [4, "user", "Optional wishes in free text (input for the AI)"],
    [5, "ai", "“Get AI picks” starts the AI"],
    [6, "sys", "Pre-selection: only the best-scoring rooms (max. 6) go to the AI – anonymised"],
    [7, "ai", "AI summary across all candidates"],
    [8, "sys", "Profile vs. flatmates, computed without AI"],
    [9, "ai", "Reasons grounded in profile and listing data"],
    [10, "ai", "What to ask at the viewing"],
    [11, "ai", "Suggested first message – copy with one tap"],
  ],
  "Sketch 2 is the core AI interaction. The user narrows the search with districts and budget; Flatmate filters and ranks the rooms by compatibility (rule-based and transparent); only the best six are sent – without names, contact details, addresses or gender – to the generative AI, which picks up to three and explains why, what to clarify and how to start the conversation. Results are cached for 24 h and limited per user per day.",
);

sketchSlide(3, "From match to a safe first contact",
  [
    { file: "3a-listing-contact.png", alt: "Listing side panel: compatibility breakdown, contact button, safety tips", caption: "Listing: decide & contact" },
    { file: "3b-chat.png", maxW: 3.9, alt: "Chat with safety reminder, the AI-drafted first message sent by Clara, Mei's reply, block button", caption: "In-app chat" },
  ],
  [
    [1, "sys", "Compatibility breakdown per lifestyle attribute"],
    [2, "user", "Contact the household – starts an in-app chat"],
    [3, "sys", "Safety tips next to every listing"],
    [4, "sys", "Safety reminder at the start of every conversation"],
    [5, "user", "Clara sends the AI-drafted first message (she can edit it)"],
    [6, "user", "The flatmate replies – notified by push, email or LINE"],
    [7, "user", "Block or report at any time"],
  ],
  "Sketch 3 shows how the AI recommendation turns into a real, safe contact. The AI drafts the first message, but the user always decides and sends it. Safety information (no deposit before viewing, typical scams) is shown by the system at the moments where it matters.",
);

// ---------------------------------------------------------------- Part 3: storyboard
const FRAMES = [
  { img: "f1", title: "1 · Lost in the search", who: "Clara, exchange student, just arrived", sit: "Needs a room fast; posts are in Chinese and ask for deposits", ai: "None yet – only unstructured group posts", ui: "Scrolls for hours, can’t judge who or what is real", val: "Problem: anxiety, scam risk, loneliness" },
  { img: "f2", title: "2 · Tell Flatmate how you live", who: "Clara", sit: "Wants a quiet, English-friendly home under NT$13,000", ai: "Collects the input: lifestyle profile, districts, budget, wishes", ui: "Answers 8 questions, picks 2 districts and a budget", val: "Two minutes instead of reading dozens of posts" },
  { img: "f3", title: "3 · AI picks the best three", who: "Clara + Flatmate AI", sit: "Several rooms match – which one really fits her?", ai: "Ranks by compatibility; LLM compares the top 6 (anonymised) and returns 3 picks with reasons, questions and a first message", ui: "Reads the reasons, chooses the Gongguan room", val: "Clear, personal guidance instead of overload" },
  { img: "f4", title: "4 · Safe first contact", who: "Clara and Mei (current flatmate)", sit: "Wants to reach out without being scammed", ai: "AI-drafted first message; system shows safety tips and rental badges", ui: "Edits and sends the message, books a viewing", val: "Confident first contact; no deposit before viewing" },
  { img: "f5", title: "5 · A home that fits", who: "Clara, Mei and Kai", sit: "One week later – Clara moves in", ai: "Compatibility data led to a well-matched household", ui: "Mei marks the listing as “filled”", val: "Belonging and less stress – better well-being for all three" },
];
function frame(s, f, x, y, w) {
  const sz = size(`${A}/frames/${f.img}.png`);
  const ih = (w * sz.h) / sz.w;
  s.addImage({ path: `${A}/frames/${f.img}.png`, x, y, w, h: ih, altText: f.title });
  s.addText(f.title, { x, y: y + ih + 0.12, w, h: 0.4, fontSize: 17, bold: true, color: C.text, margin: 0, isTextBox: true });
  const rows = [["Who", f.who, C.text], ["Situation", f.sit, C.text], ["AI in action", f.ai, C.ai], ["User interaction", f.ui, C.user], ["Value", f.val, "9A3412"]];
  s.addText(
    rows.map(([k, v, col], i) => [
      { text: `${k}: `, options: { bold: true, color: col } },
      { text: v, options: { color: C.muted, breakLine: i < rows.length - 1 } },
    ]).flat(),
    { x, y: y + ih + 0.6, w, h: 7.05 - (y + ih + 0.6), fontSize: 13.5, valign: "top", margin: 0, paraSpaceAfter: 5, isTextBox: true },
  );
}
{
  const s = pres.addSlide();
  header(s, "Part 3 · Storyboard (1 / 2)", "From overwhelmed to well-matched");
  const w = 3.9, gap = 0.27;
  FRAMES.slice(0, 3).forEach((f, i) => frame(s, f, 0.6 + i * (w + gap), 1.45, w));
  s.addNotes(
    "Storyboard frames 1–3: the problem (Clara overwhelmed by unstructured, Chinese-only posts), the input (profile + filters) and the core AI step (rule-based ranking + LLM recommendation with reasons).\n\n" +
      "AI tools used: Storyboard text drafted with Claude (Anthropic, via Claude Code). Frame illustrations were composed by Claude as HTML scenes with Noto Color Emoji and rendered with Playwright; the AI recommendation content in frame 3 is based on real output of the CGU LLM gateway (gpt-6-luna) in our prototype.",
  );
}
{
  const s = pres.addSlide();
  header(s, "Part 3 · Storyboard (2 / 2)", "From a safe first message to a home that fits");
  const w = 3.9, gap = 0.27;
  FRAMES.slice(3).forEach((f, i) => frame(s, f, 0.6 + i * (w + gap), 1.45, w));
  // AI summary panel
  const x = 0.6 + 2 * (w + gap), y = 1.45, h = 5.5;
  s.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, rectRadius: 0.12, fill: { color: C.aiLight }, line: { type: "none" }, objectName: "ai-summary" });
  s.addShape(pres.shapes.OVAL, { x: x + 0.3, y: y + 0.3, w: 0.62, h: 0.62, fill: { color: C.white }, line: { type: "none" } });
  s.addImage({ path: `${A}/icons/ai.png`, x: x + 0.4, y: y + 0.4, w: 0.42, h: 0.42, altText: "AI" });
  s.addText("Where generative AI makes the difference", { x: x + 1.05, y: y + 0.28, w: w - 1.3, h: 0.7, fontSize: 16, bold: true, color: "4C1D95", margin: 0, valign: "middle", isTextBox: true });
  const items = [
    ["Input", "lifestyle profile, wishes, budget + the 6 best-scoring rooms (anonymised)"],
    ["Processing", "compares lifestyles, rental conditions and wishes in natural language"],
    ["Output", "3 picks with reasons, what to ask, a ready first message"],
    ["Guardrails", "ranking stays rule-based; no gender, nationality, names or addresses; the user decides and sends"],
  ];
  s.addText(
    items.map(([k, v], i) => [
      { text: `${k}  `, options: { bold: true, color: C.ai } },
      { text: v, options: { color: C.text, breakLine: i < items.length - 1 } },
    ]).flat(),
    { x: x + 0.3, y: y + 1.25, w: w - 0.6, h: h - 1.45, fontSize: 14.5, valign: "top", margin: 0, paraSpaceAfter: 14, isTextBox: true },
  );
  s.addNotes(
    "Storyboard frames 4–5 and summary: the AI-drafted message leads to a safe first contact and a viewing; one week later Clara lives in a well-matched household. The panel on the right summarises what the generative AI contributes (input, processing, output) and our guardrails – AI is the core of the matching experience, not an add-on.\n\n" +
      "AI tools used: Text drafted with Claude (Anthropic, via Claude Code) and edited by the team. Illustrations composed by Claude as HTML scenes with Noto Color Emoji, rendered with Playwright.",
  );
}

pres.writeFile({ fileName: OUT }).then((f) => console.log("written", f));
