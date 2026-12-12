# Official-rate monitoring recovery

The primary page uses official-app.js and official-watch.js, without importing OTA or BRG claim modules. The former page remains at brg-details.html as an optional tool. build-dashboard.mjs generates official-data.json with scoped official observations and safe attempt metadata; do not manually edit generated prices.

Observed failure layers on 2026-12-09:
- The latest cloud Marriott attempts are blocked (Access Denied, unauthenticated hosted Chromium). Deployment success does not prove collection success.
- Detailed official observations exist, but all four current observations have unknown tax basis. Display the observed amount without estimating tax; do not advertise these as verified rate drops.
- Main app previously loaded 6.8 MB combined history and imported the entire OTA/claim dependency tree. The independent official payload is approximately 8 KB.

No collection authentication, CAPTCHA, tax verification or deployment recovery is claimed by this display change. Continue to use authorized Windows Chrome collection for live Marriott recovery. A fresh success with exact stay, currency and comparable tax/room/cancellation conditions is required for a drop alert.

Tests: official-watch and official-watch-ui cover no-OTA operation, stale/failed observations, mismatched dates/currencies, sorted observations, tax basis, responsive layout, no page errors, and network failure retry. Legacy UI tests now address brg-details.html. Three legacy tests still hard-code old dynamic live prices (Expedia 774, Hotels.com 252.72/35.08/287.80 and claim-plan first offer); their fixtures need isolation before the full suite can be green. Do not describe the full suite as passing.

## Tax-inclusive quote pipeline

- Accept both official non-final review destinations (`reviewDetails.mi` and its `reviewguestinformation.mi` redirect). Do not submit the final reservation button.
- Extract the observed checkout room, including the current `1 King Bed, Classic Room` wording, rather than requiring the rate-card wording `Guest room,`.
- Read only public room labels, VAT statements, and closed-set charge/date/currency tokens. Never export the guest/payment ancestor text.
- Reconcile the room subtotal (or exactly one nightly amount per requested night), estimated taxes/fees, and total. Store `taxInclusiveVerified` and `knownPayableTotal` independently from `preTaxVerified`: inability to separate VAT is not a reason to discard an observed payable total.
- Attach the payable total to a collected rate only after hotel, observed search scope, checkout room/bed, and quote availability all match. Do not reuse an older quote's taxes with a newer headline.
- The official-only collector passes `officialOnly` into verification; it must not navigate an OTA merely to collect Marriott totals.
- The home view uses a confirmed payable total against the saved booked total. BRG's pretax reference remains separate; a displayed total does not prove identical cancellation/payment/inclusion conditions or BRG eligibility.

Targeted regression command:
`node --test --test-concurrency=1 test/official-watch-ui.test.mjs test/marriott-quote.test.mjs test/official-watch.test.mjs test/collection-verification.test.mjs test/precision-dom.test.mjs`

Live recovery evidence (2026-12-09, dedicated Windows Chrome 158.0.8127.108 via owned-tab CDP): Barcelona 2027-04-13–16, two adults, Classic King checkout quote reconciled EUR 555 + 110.94 = 665.94. The stored reservation total is also EUR 665.94. The real collected payload renders as tax-inclusive EUR 665.94 in the local mobile/desktop watch; no new reservation was made. VAT separation remains unverified and is not needed to display this observed total. Hosted/cloud collection and production deployment remain separate validation steps.

The same recovery run attempted Madrid, Bilbao, and Bordeaux; all three stopped at date selection (`calendar-unavailable`, 30-second click timeout). Their previous successful prices were retained. Do not describe this as four-hotel recovery or production collection success. Targeted tests: 21 passed. Full discovery: 164/168 passed; three pre-existing live-price UI assumptions and an unrelated Goseong test requiring a separately running localhost server remain failing.

## Signed-in desktop access and unattended collection

The Windows desktop sign-in belongs to its visible browser profile. GitHub Actions launches a separate browser; its blocked attempt does not prove the signed-in desktop is blocked or logged out. Preserve the automated attempt and its last successful price. A manual access review is scoped to exact dates, adults, children and rooms, expires after 24 hours, and must not clear the automated failure or become a price observation.

On 2026-12-10, the signed-in Windows UI reached AC Carlton Madrid rateListMenu for 2027-04-03–07, 1 room, 2 adults. The full available-room list showed Standard Twin, Standard Queen, Standard Plus Twin, Standard Plus King and Junior Suite Twin/King, not an exact Standard King room. No replacement price or confirmed sold-out claim was recorded. The manual-review display distinguishes this observation from the earlier unattended blocked attempt. Other hotels were not revalidated by this observation. No account indicators or screen captures are published.

## Verified desktop review quotes

On 2026-12-10 the signed-in desktop reached reviewDetails.mi for all three remaining stays without confirming any reservation: Bordeaux Moxy Sleeper Queen (Apr 10–12) room line €201 + listed fees €9.80 = payable €210.80, Bilbao Stylish Double (Apr 7–10) payable €521 without a separate tax line, and Barcelona Classic King (Apr 13–16) €555 + €110.94 = €665.94. Each was 1 room, 2 adults with Flexible Member rate; cancellation deadlines matched the configured hotel-local deadlines. User confirmed rebooking Bordeaux at €210.80, replacing its comparison baseline, but the creation timestamp remains unknown. Room-line amounts are not proof of VAT-exclusive amounts.

Persist public manual review quotes separately from unattended collector attempts. Require exact stay/room scope, explicit room and cancellation match, original currency, positive payable amount, and a 24-hour freshness bound. A later failed unattended attempt prevents an unqualified current comparison; it does not erase the observed manual quote. Never copy account details from the review page or submit Book now.

## Rebooking-only monitoring

Use config monitoringMode=official-rebooking for the user's total-cost switch strategy. The regular collector skips OTA/Google/BRG verification in this mode while preserving historical data. The home screen compares same-condition, same-currency tax-inclusive totals, with cancellation costs requiring review. Do not apply BRG 1% or booking-age thresholds, ask for booking time, or initiate cancellation/rebooking. Bordeaux's active booked total is €210.80, not its old €278.80.

## Local unattended collection

Use `scripts/marriott-unattended.sh` from a user systemd oneshot service, with
`MARRIOTT_CDP_HELPER` set to the installation's dedicated Windows Chrome
owned-target helper and `MARRIOTT_COLLECTION_DATA_DIR` to a private local state
directory. Include the installed Node bin directory in the unit PATH. Do not
attach to the user's ordinary browser or export profile cookies into CI.
The runner locks the state directory, bounds bridge and collector lifetimes,
requires a loopback relay, and logs full collector output only to private state.
The collector preserves prior successful rates on failed observations. Exit
code 2 means at least one stay was not collected, not that all observations
failed; inspect the per-hotel result and verified payable total independently.
Test the actual oneshot before arming a Persistent timer. A powered-off
Windows host, inactive WSL environment, expired login, or human verification
can interrupt collection. Public Pages and Telegram delivery are separate
integration steps; do not infer either from a successful local run.
