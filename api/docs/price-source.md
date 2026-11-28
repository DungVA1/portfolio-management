# Price source spike (Phase 0)

Date of spike: 2026-11-28. All requests were sent manually, a few seconds apart, with an honest
User-Agent (`portfolios-management-spike/0.1 (personal project; low-rate price check)`).
No attempt was made to bypass bot protection (PLAN.md section 7, rule 3).

## 1. SJC (primary candidate): BLOCKED

| Request | Result |
|---|---|
| `GET https://sjc.com.vn/robots.txt` | 200. Cloudflare-managed robots: `User-agent: * Allow: /`, `Content-Signal: search=yes,ai-train=no,use=reference` |
| `GET https://sjc.com.vn/bieu-do-gia-vang` | **403**, `cf-mitigated: challenge` (Cloudflare "Just a moment..." JS challenge) |
| `POST https://sjc.com.vn/GoldPrice/Services/PriceService.ashx` (unverified hint from the plan) | **403**, `cf-mitigated: challenge` |

Conclusion: every server-side request to sjc.com.vn is met by a Cloudflare JavaScript challenge.
A server adapter cannot fetch SJC data without solving that challenge, which would be bypassing bot
protection. **Not done, and not to be done.** The real data endpoint behind the chart page was
therefore **not identified and remains unverified**. SJC's terms of use were not readable for the
same reason.

Even if someone finds the XHR endpoint in a real browser's DevTools, the same Cloudflare challenge
applies to server calls, so it would not help a collector unless SJC grants access (for example by
allow-listing our server or providing an API).

## 2. Fallback candidates

### 2.1 Bao Tin Minh Chau (BTMC): reachable, data in server-rendered HTML

| Request | Result |
|---|---|
| `GET https://btmc.vn/robots.txt` | 200. `User-agent: * Allow: /`, disallows only `/Areas/`, `/bin/`, `/Content/`, `/Data/`, `/Scripts/`, `/admin` and some spam paths |
| `GET https://btmc.vn/` | 200, HTML (~235 KB) containing the gold price table |

Observed row (2026-11-28 ~10:30 ICT):

```
VÀNG MIẾNG SJC  999.9 (24k)   Mua vào 12950   Bán ra 13600
Cập nhật lúc 27/11/2026 16:37   ĐVT 1 = 1.000 VNĐ
```

- Price unit: the page says "1 = 1,000 VND" but **does not say per chi or per luong**.
  12,950,000 VND per luong would be far below the market level, and a 0.1-chi coin on the same table
  is listed at 1295, so **per chi is the most likely reading. This is an inference, not verified.**
- Update time format: `dd/MM/yyyy HH:mm`, presumably Vietnam time (Asia/Ho_Chi_Minh). **Unverified.**
- These are **BTMC's** buy/sell prices for SJC bars, not SJC's own published prices. Spreads differ
  between dealers.
- HTML scraping is fragile: a layout change breaks the adapter (mitigated by validation and alerts,
  PLAN.md section 7).
- History: the page links to `bieu-do-gia-vang.html` and "Xem giá vàng theo ngày" (prices by day).
  Not investigated yet; a backfill may be possible.
- BTMC terms of use: **not reviewed yet.**
- BTMC also has a keyed API (`api.btmc.vn`) that needs a key issued by BTMC. We have no key, and using
  a key published by third parties would not be appropriate.

### 2.2 PNJ: reachable, but client-rendered

`GET https://www.pnj.com.vn/site/gia-vang` returns 200 (~10 KB) but the prices are loaded by
JavaScript. The data endpoint was not identified, so this source is **unverified**.
robots.txt allows `/site/gia-vang`.

### 2.3 Other options (not investigated)

- A third-party aggregator API with a key (cost, terms and accuracy unknown).
- Contact SJC to ask for official access.

## 3. Decision

**2026-11-28: the user chose BTMC HTML** (`PRICE_SOURCE=btmc`, `src/collector/adapters/btmc.adapter.ts`).
Fallback: none configured yet; another adapter can be added without touching the rest of the app.

Still open / unverified (please confirm):

- BTMC's unit: the adapter assumes **1,000 VND per chi** and stores `x 10` as VND per luong.
- BTMC's time zone: assumed Asia/Ho_Chi_Minh.
- BTMC's terms of use for automated reading (robots.txt allows `/`).
- The stored prices are BTMC's buy/sell for SJC bars, not SJC's own published prices.
- Backfill timestamps are approximate (see below).

## 4. History / backfill (investigated 2026-11-28)

`https://btmc.vn/gia-vang-theo-ngay.html` loads one day at a time with
`GET https://btmc.vn/ProductHome/getGoldDate?date=dd/MM/yyyy` (JSON; `Data.sjcmua` / `Data.sjcban`,
same 1,000-VND unit as the home page). robots.txt does not disallow `/ProductHome/`.

- The response has **no time of day**. Backfilled rows are stored at 17:00 Vietnam time under the
  separate source `btmc-daily`, so they are never confused with collected (`btmc`) prices.
- For 27/11/2026 the daily value equalled the price collected at 16:37, which suggests it is the
  last price of the day. One sample only: **unverified**.
- Sundays and some other days return no SJC price; they are skipped.

`npm run price:backfill -- --days 30` (or `--from/--to`, `--year-to-date`, `--dry-run`) imports history
one day at a time, 2 seconds apart. Days that already have a stored price are not requested again,
collected prices are never overwritten, every point is validated, and re-runs are safe.
`npm run price:backfill:ytd` imports from 1 January of the current year to yesterday;
`npm run price:backfill:1y` imports the last 365 days.

`npm run price:fetch` fetches and prints the current price once (Phase 0 "done when" check).
