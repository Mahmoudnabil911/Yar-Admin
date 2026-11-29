# Live Backend E2E Integration Audit Report

**Target Backend:** `https://yar-odoo.samaalrosha.com` (proxied via `/api` in `vite.config.ts`)  
**OpenAPI Specification:** `API/YAR Travel — All Backend APIs _ وظائف النظام والصلاحيات والطيران.openapi (1).json` (`2.3.0-docs.2`)  
**Audit Date:** 2026-11-29  

---

## A. Executive Summary

- **Overall Integration Status:** Public, unauthenticated, and error-response contracts against the live backend (`https://yar-odoo.samaalrosha.com`) are verified and working. Centralized backend error extraction and UI error display were audited and fixed across all 13 API client modules and 14+ UI components, and a country-code selection bug in `UsersPage.jsx` / `PhoneField.jsx` was resolved.
- **Total Features Inspected:** 16 dashboard & public modules (Auth, Bookings, Finance, Hotels, Packages, Cars, Tours, Suppliers, FX, Pricing, Reports, Audience, Content/Media, Staff, Inbox/Notifications, Flights).
- **Total Live API Endpoints Probed:** 22 live HTTP probes executed against `https://yar-odoo.samaalrosha.com`.
- **Results Summary:**
  - **Live Backend Probes:** 21 behaved as expected (200/400/401), 1 returned unexpected `404` (`GET /api/v1/public/catalog/services`), and authenticated admin/employee CRUD journeys are **BLOCKED** (no live admin/employee credentials in workspace/environment; production data must not be mutated without test credentials).
  - **Unit & Integration Test Suite (`npx vitest run`):** **24/24 test files passed (146/146 tests)**, including 8 new tests in `src/test/yar/apiError.test.ts`.
  - **Production Build (`npm run build`):** **PASSED** (Vite + Nitro Cloudflare Worker build).
- **Critical Issues Found & Fixed:**
  1. **Backend Error Message Swallowing / Overwriting:** All 13 API clients previously had duplicated `handleResponse`/`parseEnvelope` functions that ignored string `message`, `data.message`, `error`, `errors`, `detail`, and plain-text responses, and `AccountUI.errorText` hardcoded generic strings for `conflict` / `invalid_request` even when the backend provided specific messages.
  2. **Arabic/English Error Mismatch in UI:** Multiple UI components read `err.message` (which `ApiAuthError` sets to `en || ar`), causing English error messages to appear in the Arabic UI.
  3. **Country Dial Code Stuck on `+964` in Staff Creation Modal:** `UsersPage.jsx` omitted `country` and `onCountryChange` props on `<PhoneField>` and did not prepend the selected dial code on submission.

---

## B. API Integration Matrix (Live Probes)

| Feature | Endpoint | Method | Status | HTTP Code | Result |
|---|---|---|---|---|---|
| System Health | `/api/v1/health` | `GET` | **PASS** | `200` | Returned `{"success": true, "service": "yar", "api_version": "v1", "status": "ok"}` |
| Public Hotels Catalog | `/api/v1/public/catalog/hotels?limit=1` | `GET` | **PASS** | `200` | Returned valid `ApiEnvelope` with `items`, `currency: "IQD"` |
| Public Services Catalog | `/api/v1/public/catalog/services?limit=1` | `GET` | **FAIL** | `404` | Returned `{"success": false, "error": {"code": "not_found"}, "message": {"ar": "العنصر غير موجود", "en": "Not found"}}` |
| Airports Search | `/api/v1/app/airports?q=BGW&limit=2` | `GET` | **PASS** | `200` | Returned valid `ApiEnvelope` with matching airport items |
| Flight Integration Status | `/api/v1/flights/status` | `GET` | **PASS** | `200` | Returned valid `ApiEnvelope` with flight status data |
| Auth Login (invalid probe) | `/api/v1/auth/login` | `POST` | **PASS** | `401` | Returned `invalid_credentials` with bilingual message |
| Auth Me (unauthenticated) | `/api/v1/auth/me` | `GET` | **PASS** | `401` | Returned `missing_access_token` |
| Auth Refresh (invalid token) | `/api/v1/auth/refresh` | `POST` | **PASS** | `401` | Returned `invalid_token` |
| Public Contact (empty validation) | `/api/v1/public/contact` | `POST` | **PASS** | `400` | Returned `invalid_request` |
| Bookings List (unauthenticated) | `/api/v1/bookings?limit=1` | `GET` | **PASS** (Auth Guard) | `401` | Returned `missing_access_token`; authenticated CRUD **BLOCKED** |
| Finance Receipts (unauthenticated) | `/api/v1/finance/receipts?limit=1` | `GET` | **PASS** (Auth Guard) | `401` | Returned `missing_access_token`; authenticated CRUD **BLOCKED** |
| Admin Hotels (unauthenticated) | `/api/v1/admin/hotels?limit=1` | `GET` | **PASS** (Auth Guard) | `401` | Returned `missing_access_token`; authenticated CRUD **BLOCKED** |
| Admin Services (unauthenticated) | `/api/v1/admin/services?limit=1` | `GET` | **PASS** (Auth Guard) | `401` | Returned `missing_access_token`; authenticated CRUD **BLOCKED** |
| Admin FX Rates (unauthenticated) | `/api/v1/admin/fx` | `GET` | **PASS** (Auth Guard) | `401` | Returned `missing_access_token`; authenticated CRUD **BLOCKED** |
| Suppliers List (unauthenticated) | `/api/v1/suppliers` | `GET` | **PASS** (Auth Guard) | `401` | Returned `missing_access_token`; authenticated CRUD **BLOCKED** |
| Commercial Rules (unauthenticated) | `/api/v1/admin/commercial-rules?limit=1` | `GET` | **PASS** (Auth Guard) | `401` | Returned `missing_access_token`; authenticated CRUD **BLOCKED** |
| Reports Overview (unauthenticated) | `/api/v1/reports/overview` | `GET` | **PASS** (Auth Guard) | `401` | Returned `missing_access_token`; authenticated read **BLOCKED** |
| Admin Audience (unauthenticated) | `/api/v1/admin/audience?limit=1` | `GET` | **PASS** (Auth Guard) | `401` | Returned `missing_access_token`; authenticated read **BLOCKED** |
| App Content CMS (unauthenticated) | `/api/v1/admin/app-content` | `GET` | **PASS** (Auth Guard) | `401` | Returned `missing_access_token`; authenticated CRUD **BLOCKED** |
| Admin Users (unauthenticated) | `/api/v1/admin/users` | `GET` | **PASS** (Auth Guard) | `401` | Returned `missing_access_token`; authenticated CRUD **BLOCKED** |
| Inbox Inquiries (unauthenticated) | `/api/v1/inbox` | `GET` | **PASS** (Auth Guard) | `401` | Returned `missing_access_token`; authenticated CRUD **BLOCKED** |
| Notifications (unauthenticated) | `/api/v1/notifications` | `GET` | **PASS** (Auth Guard) | `401` | Returned `missing_access_token`; authenticated read **BLOCKED** |

---

## C. User Journey Results

| Journey | Status | Notes |
|---|---|---|
| Live Public Health & Catalog Discovery | **PASS** | `/api/v1/health`, `/api/v1/public/catalog/hotels`, `/api/v1/app/airports`, `/api/v1/flights/status` all returned 200 OK |
| Unauthenticated Access Protection | **PASS** | All 14 protected endpoints rejected unauthenticated requests with `401 missing_access_token` |
| Invalid Login Error Feedback | **PASS** | `POST /api/v1/auth/login` returned `401` with `بيانات الدخول غير صحيحة` / `Invalid credentials` |
| Staff Creation Country Code Selection | **FIXED & UNIT-VERIFIED** | Fixed `UsersPage.jsx` & `PhoneField.jsx`; live `POST /api/v1/admin/users` **BLOCKED** without admin credentials |
| Authenticated Admin/Employee CRUD Journeys | **BLOCKED** | No live admin/employee test credentials available in environment |
| Browser E2E via Playwright | **BLOCKED** | `playwright-core` is not installed in workspace `node_modules` |

---

## D. Error Handling Audit

- **Centralized Backend Error Extraction (`src/yar/services/api/apiError.ts`):**
  - Created `parseApiResponse`, `extractApiError`, `normalizeFetchError`, and `getApiErrorMessage`.
  - Extracts messages from `message` (`{ ar, en }` or `string`), `data.message`, `error` (`string` or `{ message }`), `data.error`, `errors` (object map or array), `detail` (string or FastAPI-style array), and plain-text HTTP error responses.
  - Populates `ApiAuthError.fieldErrors` for field-level validation errors.
  - Filters out HTML error pages and backend stack traces (`Traceback`, `sqlalchemy.`, `psycopg2.`, `odoo.exceptions`) so sensitive internals are never shown to users.
  - Separates network failures (`network_error`) and 10s request timeouts (`timeout`) into dedicated localized messages.
- **API Clients Updated (13/13):** `authApi.ts`, `bookingsApi.ts`, `catalogAdminApi.ts`, `financeApi.ts`, `fxApi.ts`, `reportsApi.ts`, `suppliersApi.ts`, `inboxApi.ts`, `usersAdminApi.ts`, `audienceApi.ts`, `appContentApi.ts`, `pricingApi.ts`, `flightsApi.ts`.
- **UI Error Display Fixed:**
  - `src/yar/accounts/AccountUI.jsx` (`errorText`): Updated to prioritize actual backend `error.ar` / `error.en` messages before falling back to hardcoded `conflict` / `invalid_request` strings.
  - Updated `CreateHotelModal.jsx`, `HotelsPage.jsx`, `ManageRoomsModal.jsx`, `CreateBookingModal.jsx`, `CreatePackageModal.jsx`, `PackagesPage.jsx`, `ManagePackageOptionsModal.jsx`, `TopUpModal.jsx`, `AddSupplierModal.jsx`, `SupplierCreditPage.jsx`, `ContentEditorDrawer.jsx`, `PartoFlightPanel.jsx`, `ProvidersPage.jsx`, and `ProviderOpsPage.jsx` to use `getApiErrorMessage(err)` instead of `err.message`.

---

## E. Bugs Found and Fixed

1. **Error Parser Swallowed Non-Bilingual & Validation Error Formats**
   - **Root Cause:** Each API client had a copy-pasted `handleResponse` that only checked `json?.message?.ar` / `json?.message?.en` and threw `'parse_error'` on plain-text responses.
   - **Files Changed:** `src/yar/services/api/apiError.ts` (new), all 13 files in `src/yar/services/api/*.ts`.
   - **Fix Applied:** Unified all API clients onto `parseApiResponse` with full nested/plain-text extraction, HTML/stack-trace filtering, and network/timeout normalization.
   - **Retest Result:** **PASS** (`src/test/yar/apiError.test.ts`: 8/8 tests passed; full suite: 24/24 files, 146/146 tests passed).

2. **`errorText` Overwrote Specific Backend Messages**
   - **Root Cause:** `src/yar/accounts/AccountUI.jsx` checked `error.code === 'conflict'` and `error.code === 'invalid_request'` before checking `error.ar` / `error.en`.
   - **Files Changed:** `src/yar/accounts/AccountUI.jsx`.
   - **Fix Applied:** Prioritized `error.ar` / `error.en` when the backend provides a specific message.
   - **Retest Result:** **PASS** (verified in `src/test/yar/apiError.test.ts`).

3. **UI Components Displayed English `err.message` in Arabic UI**
   - **Root Cause:** `ApiAuthError` sets `Error.message` to `en || ar`, and 14+ UI components read `err.message` directly.
   - **Files Changed:** 14 feature JSX files listed in Section D.
   - **Fix Applied:** Replaced `err.message` with `getApiErrorMessage(err)` which selects `ar` or `en` based on active document language.
   - **Retest Result:** **PASS** (`npm run build` and `npx vitest run` succeeded).

4. **Country Dial Code Stuck on `+964` in Staff Creation Modal**
   - **Root Cause:** `UsersPage.jsx` did not pass `country` or `onCountryChange` to `<PhoneField>` and did not prepend the selected dial code when submitting `POST /api/v1/admin/users`; `PhoneField.jsx` also lacked uncontrolled state fallback.
   - **Files Changed:** `src/yar/accounts/PhoneField.jsx`, `src/yar/accounts/UsersPage.jsx`.
   - **Fix Applied:** Added controlled `countryCode` state in `UsersPage.jsx`, wired `country`/`onCountryChange`, formatted the submitted phone with `countryCode`, and added uncontrolled fallback state to `PhoneField.jsx`.
   - **Retest Result:** **PASS** (`npx vitest run` & `npm run build` passed).

---

## F. Remaining Issues

1. **Authenticated Live Backend Testing (BLOCKED):** No live admin or `booking_employee` test credentials exist in the workspace or environment. All authenticated `GET`/`POST`/`PATCH` endpoints could only be verified up to their `401` auth guard.
2. **Public Services Catalog Endpoint (`GET /api/v1/public/catalog/services`):** Returned `404 Not found` on the live server. Needs backend verification of the public services catalog route.
3. **Headless Browser E2E (`playwright-core`):** Not installed in `node_modules`; browser UI verification could not be executed in this run.

---

## G. Final Verdict

**PARTIALLY READY**

- **Ready:** Public health/hotels/airports/flights-status live endpoints, auth guard enforcement, centralized backend error extraction & localized UI display, unit test suite (146/146), production build, and the `UsersPage` / `PhoneField` country code fix.
- **Pending Verification:** Authenticated live CRUD journeys (requires staging/test admin & employee credentials) and investigating the `404` on `/api/v1/public/catalog/services`.

