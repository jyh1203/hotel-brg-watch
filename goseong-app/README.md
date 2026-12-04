# GOOSEONG WINTER TRIP 2026
React + Vite + Tailwind, static Pages deployment at `/goseong/`. Build: `cd goseong-app && npm ci && npm run build`. Tests: `node goseong-app/test.mjs` (requires repository Playwright dependency).

All persistent data is local to this browser under goseong26-* keys. No credentials, account identifiers, booking references or paid services. Backup JSON downloads are local. Private travel input must never be committed.

Sources verified/search attempted 2026-12-01: Sono official https://www.sonohotelsresorts.com/renebleu_sb ; GoSeong tourism; Naver Place search cards and recent blog snippets (primary menu data, secondary hours flagged). Weather Open-Meteo model, not KMA. Conflicting and unverified fields explicitly labeled. Restaurant hours/2-person set prices, Sunday operating status and walking distance require direct confirmation. No invented road distances or straight-line driving estimates.

Photo: Treeinkr, File:Goseong Hwajinpo Beach 20260418 (04).jpg, Wikimedia Commons, CC BY-SA 4.0. Hero crop is a framing adaptation, with credit and source linked on page. Not a Songjiho/hotel image. Other venue photos are linked externally pending redistribution license confirmation.

Known limitations: external map links replace embedded numbered real map; no verified navigation distances; no restaurant/room photo redistribution; live charging status unknown; weather requires Internet; localStorage not cross-device or guaranteed offline. These must not be described as verified complete. Accommodation budget is estimated until user edits it; actual lodging expense is entered separately to avoid falsely counting estimates as paid.

Schedule revised 2026-12-04: no breakfast, museum day 1 and walkway day 2. Museum source: https://korean.visitkorea.or.kr/detail/ms_detail.do?cotid=608f5ccf-d4fe-45ae-a698-b4d8443334b3 . Legacy browser budget/checklist migration removes breakfast estimates only, adds provisional museum cost, keeps actual expenses and lodging. Road durations remain unverified planning buffers.

## Kakao map activation
The map component uses Kakao JavaScript SDK, numbered CustomOverlay buttons, day filters, viewport bounds and external place links. No paid routing API. Configure `VITE_KAKAO_MAP_JS_KEY` before `npm run build`. This must be a JavaScript platform key, not the REST key, admin key or client secret. Kakao browser keys are public identifiers by design; restrict JavaScript SDK domains to `https://jyh1203.github.io` (and a separate localhost origin for QA). Enable Kakao Maps for the app as required in the current developer console. Do not commit private secrets. Existing REST search credentials cannot activate the browser SDK. With no JS key, the page honestly shows a fallback rather than claiming the embedded map works. Live provider rendering still needs key/domain verification.
