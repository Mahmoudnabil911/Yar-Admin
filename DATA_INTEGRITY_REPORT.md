# Data Integrity Report

**Project:** YAR Admin (`YAR-Admin-React-TS`)  
**Backend:** `https://yar-odoo.samaalrosha.com/api/v1` (OpenAPI `2.3.0-docs.2`, 177 paths)  
**Audit Date:** 2026-11-28

---

## 1. Classification of All Data Sources

| Source / Module | Classification | Details | Production Status |
| --- | --- | --- | --- |
| `src/yar/services/api/authApi.ts` | **Real** | JWT login, refresh, `getMe`, logout, OTP, password change/reset against `/api/v1/auth/*` | Active |
| `src/yar/services/api/bookingsApi.ts` | **Real** | CRUD, workflow transitions, notes, timeline, assign, issue, cancel, voucher via `/api/v1/bookings*` | Active |
| `src/yar/services/api/financeApi.ts` | **Real** | Receipts and refunds via `/api/v1/finance/*` | Active |
| `src/yar/services/api/catalogAdminApi.ts` | **Real** | Hotels, rooms, room rates, services, service options, car city rates, users via `/api/v1/admin/*` | Active |
| `src/yar/services/api/suppliersApi.ts` | **Real** | Suppliers, ledger, topup, return via `/api/v1/suppliers*` and `/api/v1/admin/suppliers*` | Active |
| `src/yar/services/api/fxApi.ts` | **Real** | Daily USD→IQD exchange rates via `/api/v1/admin/fx` | Active |
| `src/yar/services/api/pricingApi.ts` | **Real** | Commercial rules & pricing preview via `/api/v1/admin/commercial-rules*` & `/api/v1/admin/pricing-preview` | Active |
| `src/yar/services/api/reportsApi.ts` | **Real** | Overview & bookings aggregates via `/api/v1/reports/*` | Active |
| `src/yar/services/api/audienceApi.ts` | **Real** | Audience list, user updates, behavior report via `/api/v1/admin/audience`, `/users/*`, `/reports/behavior` | Active |
| `src/yar/services/api/appContentApi.ts` | **Real** | CMS & media via `/api/v1/admin/app-content*`, `/api/v1/admin/media*` | Active |
| `src/yar/services/api/usersAdminApi.ts` | **Real** | Staff management & account audit via `/api/v1/admin/users*`, `/api/v1/admin/account-audit/*` | Active |
| `src/yar/services/api/inboxApi.ts` | **Real** | Inquiries & notifications via `/api/v1/inbox*`, `/api/v1/notifications*`, `/api/v1/public/contact` | Active |
| `src/yar/services/api/flightsApi.ts` | **Real** | Flight status, airports, PartoCRS proxy operations via `/api/v1/flights/*`, `/api/v1/app/airports` | Active |
| `src/yar/accounts/previewAccounts.js` | **Mock / Demo** | Local `admin` / `booking` demo aliases & PBKDF2 hash | Isolated to `MODE === 'test'` only; eliminated from production bundle |
| `src/yar/accounts/repository.js` | **Hybrid (Real + Test Fallback)** | Calls `authApi.login()`, stores session metadata; local PBKDF2/preview fallback now restricted to `MODE === 'test'` | Real-only in production |
| `src/yar/integrations/partocrs/mockAdapter.ts` | **Mock** | `MockPartoFlightAdapter` for offline flight testing | Disabled in `PartoFlightPanel.jsx` |
| `src/yar/inbox/mockService.js` | **Mock** | Local mock inquiry service | Imported only by `src/test/yar/mockInbox.test.ts` |
| `src/yar/services/models/mock-data.js` & `final-demo.js` | **Mock / Seed** | Legacy `YAR_DEMO` / `YAR_FINAL_DEMO` seed fixtures | Legacy storage fallback disabled in production pages |
| `src/yar/services/storage/*` | **localStorage** | Legacy local persistence (`catalogStorage`, `operationsStorage`, `pricingStorage`, `contentStorage`, `staffStorage`, `audienceStorage`, `fxStorage`) | Production pages guarded to use real APIs; `fxStorage` caches server FX rates |
| `src/yar/features/behavior/BehaviorInsightsTab.jsx` | **Mock (Unused)** | Uses `audienceStorage.getBehaviorFixture()` & `behaviorData` | Not mounted by `AudiencePage.jsx` |
| `src/yar/features/staff/StaffPage.jsx` | **Mock (Unused)** | Uses `staffStorage` & `operationsStorage` | Not mounted by `App.jsx` (`App.jsx` mounts `accounts/UsersPage.jsx`) |

---

## 2. Files Found Containing Fake / Hardcoded / Fallback Business Data

1. `src/yar/accounts/repository.js` — Previously fell back to `PREVIEW_ACCOUNTS` (`previewAccounts.js`) and local `localStorage` accounts on failed API login, and elevated `apiUser.role === 'customer'` to `'admin'`.
2. `src/yar/features/overview/OverviewPage.jsx` — Previously fell back to `catalogStorage.getRecords('providers')` with hardcoded `responseMs: i ? 1860 : 420` and `successRate: i ? 94.8 : 99.2`, and hardcoded `10:30` in the footer.
3. `src/yar/features/providers/PartoFlightPanel.jsx` — Previously pre-filled `{ first: 'DEMO', last: 'TRAVELLER', passport: 'DEMO-P-001', dob: '1990-01-01' }` and fell back to `flightAdapter.call()` (`MockPartoFlightAdapter`).
4. `src/yar/features/pricing/PricingSimulator.jsx` — Previously hardcoded `/ 1513` FX conversion rate when calling `pricingApi.previewPrice`.
5. `src/yar/features/hotels/HotelsPage.jsx`, `PackagesPage.jsx`, `CarsPage.jsx`, `ToursPage.jsx`, `PricingPage.jsx`, `ContentPage.jsx`, `ProviderOpsPage.jsx`, `src/yar/accounts/UsersPage.jsx` — Previously fell back to legacy `localStorage` models when `!isAuthenticated()`.
6. `src/yar/features/fx/ExchangeRate.jsx` — Previously updated local `fxStorage` synchronously while silently swallowing `fxApi.setRate()` errors.

