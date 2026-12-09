# Official-rate monitoring recovery

The primary page uses official-app.js and official-watch.js, without importing OTA or BRG claim modules. The former page remains at brg-details.html as an optional tool. build-dashboard.mjs generates official-data.json with scoped official observations and safe attempt metadata; do not manually edit generated prices.

Observed failure layers on 2026-12-09:
- The latest cloud Marriott attempts are blocked (Access Denied, unauthenticated hosted Chromium). Deployment success does not prove collection success.
- Detailed official observations exist, but all four current observations have unknown tax basis. Display the observed amount without estimating tax; do not advertise these as verified rate drops.
- Main app previously loaded 6.8 MB combined history and imported the entire OTA/claim dependency tree. The independent official payload is approximately 8 KB.

No collection authentication, CAPTCHA, tax verification or deployment recovery is claimed by this display change. Continue to use authorized Windows Chrome collection for live Marriott recovery. A fresh success with exact stay, currency and comparable tax/room/cancellation conditions is required for a drop alert.

Tests: official-watch and official-watch-ui cover no-OTA operation, stale/failed observations, mismatched dates/currencies, sorted observations, tax basis, responsive layout, no page errors, and network failure retry. Legacy UI tests now address brg-details.html. Three legacy tests still hard-code old dynamic live prices (Expedia 774, Hotels.com 252.72/35.08/287.80 and claim-plan first offer); their fixtures need isolation before the full suite can be green. Do not describe the full suite as passing.
