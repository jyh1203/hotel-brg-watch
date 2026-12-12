# Marriott official full-stay totals
- Workspace branch: fix/marriott-unattended. Preserve pre-existing local edits and data. Local fixes are not deployed.
- OpenClaw's daily job and the disabled experimental systemd timer are separate.
- Dec 12 public run: Madrid/Bilbao calendar-unavailable; Bordeaux/Barcelona rate-card observations only, no verified payable total.
- Fresh isolated dedicated Windows CDP run after consent/quote changes: Madrid and Bordeaux both stopped in selecting dates with a 10s locator.click timeout. Checkout changes not reached in that run.
- Next: reproduce a single stay through the official rooms UI and capture only visible month/year, matching date cell classes, candidate count, pointer obstruction, and sanitized failure stage. Verify both selected ISO endpoints and guest counts before selecting the exact room and flexible rate. Never force-click a disabled cell, fabricate dates, bypass access challenges, or accept a nearby room type. Validate the review drawer and verified tax-inclusive payable total only after these checks.
- Use a dedicated Chrome profile and private MARRIOTT_COLLECTION_DATA_DIR; never copy cookies, credentials, reservation numbers, or payment data. No booking, changes, or cancellation. Do not publish until explicitly approved.
- Run node --test test/marriott-*.test.mjs and git diff --check. Treat a live room-card price as provisional, not a tax-inclusive total.
- Follow-up Bordeaux run classified the failure: the April 2027 month was matched, but the collector found zero eligible date cells for 2027-04-10 (calendar-date-candidates count=0). This does not prove a sold-out stay or a cookie overlay. Inspect the rendered date cell attributes before changing the selector.
