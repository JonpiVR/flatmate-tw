# AI features – demo script (Team 08)

All AI features use the same LLM gateway as AI picks (`AI_API_KEY`, `AI_BASE_URL`, optional `AI_MODEL` in the server `.env`).
Photo verification runs in the browser (face-api, models in `public/models/face`) – no GPU or server model needed.
Migration `0008_photo_verification` adds `User.verifiedPhotoAt`; it runs automatically on deploy.

## Prepare (once)
1. Log in as the demo user "Clara", fill in the lifestyle profile, upload a clear face photo.
2. Make sure the demo listings exist (`scripts/seed-demo.mjs`).

## Demo flow (≈ 8 minutes)
1. **/ai** – the problem (language, scams, unknown flatmates, loneliness) and the 5 AI tools + pipeline.
2. **Photo verification** (/ai/verify) – random pose challenge → face match → 📷 Verified badge.
3. **AI picks** (/match) – districts + budget → 3 explained picks (existing feature).
4. **Outreach agent** – on a picked listing: "Let the AI agent ask the flatmates" →
   approve the first message → simulated household replies in Chinese (auto-translated) →
   agent probes unknowns → candidate report (fit / risks / unknowns) → fallback options.
   Run it again with **"Simulate a scammer"** → the agent stops and flags the listing.
5. **Scam check** (/ai/check) – "Scam listing" example → high risk, red flags with evidence, the action ladder.
   Then "Normal listing" → low risk (shows the check is fair).
6. **Lease explainer** (/ai/lease) – "Use a sample contract" → risky clauses (3-month deposit, no household
   registration, landlord enters without notice, tenant pays all repairs).
7. **Chat** – send "please pay the deposit first to hold the room" in a chat → red safety warning under the message.

## Honest limits (say them)
- The household in the agent demo is simulated by a second LLM; no real person is contacted. No scraping of 591/Dcard/PTT.
- The face match runs in the browser, so the result could be faked by a skilled user; production would use a certified eKYC provider.
- The lease explainer is not legal advice.
