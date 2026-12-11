# Commodity prices — test branch

- China plastics: source snapshot 2026-12-11. `python -m pip install akshare==1.20.76` then `python scripts/refresh-plastics.py --end YYYY-MM-DD` refreshes the local JSON, not the live app. Spot = final available trading day per calendar week (100ppi), futures = dominant contract daily closes (Sina). USD = average of daily CNY values divided by SAFE's CNY per USD central parity on each observation date. The December 2026 month is partial; propylene data starts July 2025. A missing expected monthly series aborts the refresh without overwriting the old snapshot.
- Paper: EUWID Price Watch Germany reports from the EMPHA archive; January 2025–November 2026, 9 series. Midpoint of range; the source can be the subsequent month's comparison column. No GC1 data from these reports. The separate FBB chart is the existing approximate Fastmarkets European quarterly reference.
- The owner confirmed EUWID republication permission on 2026-12-11. The repository and build assets are public; access to the three navigation pages is controlled separately by the admin-managed tracker_commodity_prices flag for approved purchasing accounts. No automatic updates have been configured.
- Freight: source-weighted historical benchmarks and labelled size/interpolation estimates for missing observed quotes; not port-specific quotes or future forecasts.

Test: `npm ci`, `npm run build`, `node --test tests/*.test.mjs`. No automatic refresh or database schema change required.
