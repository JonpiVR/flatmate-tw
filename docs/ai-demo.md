# AI features – demo script (Team 08)

The AI uses the same LLM gateway as AI picks (`AI_API_KEY`, `AI_BASE_URL`, optional `AI_MODEL` in the server `.env`).
Face verification runs in the browser (face-api, models in `public/models/face`) – no GPU needed.
Migrations `0008_photo_verification` and `0009_risk_checks` run automatically on deploy.

## Demo flow (≈ 8 minutes) – user "Clara"
1. **Sign up** → welcome → lifestyle profile → **Verify your profile**: upload a face photo → live camera check
   with random poses (look straight / smile / turn left or right) → face match → ✅ verified (or ❌ not verified).
2. **Assistant** (💬 bottom right): "Find me a room under NT$15,000 near NTU" → 3 ranked rooms.
3. Open a room → **Safety check** card on the listing (checked automatically by rules + AI).
   Ask the assistant "Is this listing safe?".
4. **Ask the flatmates for me** → approve the first message → simulated household answers in Chinese (translated)
   → agent asks what is still unknown → report (fit / risks / unknowns) → fallback rooms.
   Run again with **Simulate a scammer** → the agent stops.
5. **Safety → Is this listing real?** – "Scam listing" example + upload a photo or screenshot → high risk,
   red flags, photo check (reused photo, stock image, camera data), and what Flatmate does.
6. **Safety → Understand your contract** – sample contract → risky clauses marked.
7. **Chat**: send "please transfer the deposit to account 822-1234-5678-9012" → blocked for safety.
8. **Admin → Safety review**: flagged listings/profiles with the AI's reasons → approve / remove / ban.

## Honest limits
- The household in the agent demo is simulated by a second AI; no scraping of 591/Dcard/PTT.
- Face matching runs in the browser, so the result could be faked by an expert; production would use a certified eKYC provider.
- Reading photos/screenshots needs a vision-capable model on the gateway; without it the photo check still does reuse + camera data.
- The lease explainer is not legal advice.
