# Fake Data Cleanup Report

**Audit Date:** 2026-11-28

---

## 1. Fake / Mock / Hardcoded Data Removed or Isolated

| File | Issue Found | Fix Applied |
| --- | --- | --- |
| `src/yar/accounts/repository.js` | Production `login()` fell back to `PREVIEW_ACCOUNTS` (`previewAccounts.js`) and local `localStorage` accounts; `login()` and `syncUserSession()` elevated `role === 'customer'` to `'admin'`. | Guarded local/preview fallback with `import.meta.env.MODE !== 'test'` so production builds never allow preview/local login and Vite tree-shakes `PREVIEW_ACCOUNTS` out of `.output/public/`. Rejected `customer` role from admin dashboard access. |
| `src/yar/features/overview/OverviewPage.jsx` | Fell back to `catalogStorage.getRecords('providers')` with hardcoded `responseMs: i ? 1860 : 420` and `successRate: i ? 94.8 : 99.2`; footer hardcoded `10:30` Baghdad time. | Removed `catalogStorage` fallback and hardcoded `responseMs`/`successRate`; footer now renders actual Baghdad timestamp of last data load. |
| `src/yar/features/providers/PartoFlightPanel.jsx` | Pre-filled `{ first: 'DEMO', last: 'TRAVELLER', passport: 'DEMO-P-001', dob: '1990-01-01' }`; fell back to `MockPartoFlightAdapter` (`flightAdapter.call`) when `!backendEnabled`. | Cleared default traveler state to empty strings; `callFlightOp` now throws an error if live flight integration is not enabled on the backend. |
| `src/yar/features/pricing/PricingSimulator.jsx` | Hardcoded `/ 1513` FX conversion rate when calling `pricingApi.previewPrice`. | Replaced hardcoded `1513` with `fxStorage.todayRate()?.rate || fxStorage.latest()?.rate`; skips IQD→USD preview request if no FX rate is set. |
| `src/yar/features/hotels/HotelsPage.jsx` | Fell back to `CatalogListView` / `HotelEditor` (`catalogStorage` seed data) when `!hasAuth`. | Restricted legacy fallback to `import.meta.env.MODE === 'test'`; production renders an auth-required alert. |
| `src/yar/features/packages/PackagesPage.jsx` | Fell back to `CatalogListView` / `CatalogEditor` (`catalogStorage` seed data) when `!hasAuth`. | Restricted legacy fallback to `import.meta.env.MODE === 'test'`; production renders an auth-required alert. |
| `src/yar/features/services/CarsPage.jsx` | Fell back to `CatalogListView` / `CatalogEditor` (`catalogStorage` seed data) when `!hasAuth`. | Restricted legacy fallback to `import.meta.env.MODE === 'test'`; production renders an auth-required alert. |
| `src/yar/features/tours/ToursPage.jsx` | Fell back to `CatalogListView` / `CatalogEditor` (`catalogStorage` seed data) when `!hasAuth`. | Restricted legacy fallback to `import.meta.env.MODE === 'test'`; production renders an auth-required alert. |
| `src/yar/features/providers/ProviderOpsPage.jsx` | Initialized `providers` and `bookings` from `catalogStorage` / `operationsStorage` when `!hasAuth`. | Initialized to `[]` and restricted legacy subscriptions to `import.meta.env.MODE === 'test'`. |
| `src/yar/features/pricing/PricingPage.jsx` | Fell back to `pricingStorage.getRules()` and `catalogStorage.getRecords('providers')` when `!hasAuth`. | Restricted legacy fallback to `import.meta.env.MODE === 'test'`. |
| `src/yar/features/content/ContentPage.jsx` | Fell back to `contentStorage.getRecords()` and `catalogStorage.getRecords('packages')` when `!hasAuth`. | Restricted legacy fallback to `import.meta.env.MODE === 'test'`. |
| `src/yar/accounts/UsersPage.jsx` | Fell back to `R.listUsers()` and `R.listRequests()` when `!hasAuth`. | Restricted legacy fallback to `import.meta.env.MODE === 'test'`. |
| `src/yar/features/fx/ExchangeRate.jsx` & `fxStorage.js` | `FxRateForm` updated `fxStorage` while `fxApi.setRate()` errors were silently swallowed. | `FxRateForm.submit` now awaits `fxApi.setRate(Number(value))` when authenticated and surfaces backend errors before updating local cache. |
| `src/test/yar/dataIntegrity.test.ts` | — | Added 5 automated regression tests verifying customer role rejection, production preview-account guard, and removal of `DEMO-P-001`, `flightAdapter.call`, `/ 1513`, and `10:30`. |

---

## 2. Missing / Unwired Backend Dependencies & Observations

- **Audience Analytics Tabs (`AudiencePage.jsx` Tabs 3 & 4):** Currently display backend-in-development empty states. OpenAPI `2.3.0-docs.2` defines `GET /api/v1/admin/reports/behavior`, `/api/v1/admin/insights/overview`, `/api/v1/admin/insights/audience`, and `/api/v1/admin/insights/demand` — these can be wired once backend responses are confirmed with authenticated credentials.
- **Provider Fallback Mapping (`ProviderOpsPage.jsx`):** `fallbackProviderId` and operation logs are stored in browser `localStorage` (`YAR_ADMIN_PROVIDER_OPS_V1`) because `PATCH /api/v1/admin/suppliers/{id}` does not expose a `fallback_provider_id` field or provider-ops log endpoint in the OpenAPI spec.
- **Unused Legacy Files Retained for Reference/Tests:** `src/yar/features/staff/StaffPage.jsx`, `src/yar/features/behavior/BehaviorInsightsTab.jsx`, `src/yar/inbox/mockService.js`, `src/yar/services/models/mock-data.js`, `src/yar/services/models/final-demo.js`. None of these are mounted in production UI routes.

