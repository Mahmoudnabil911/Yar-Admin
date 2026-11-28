# Real API Integration Report

Base URL: `https://yar-odoo.samaalrosha.com/api/v1` (proxied via `/api` in `vite.config.ts`).
Specification: `API/YAR Travel — All Backend APIs _ وظائف النظام والصلاحيات والطيران.openapi (1).json` (`2.3.0-docs.2`, 210 operations).

## 1. Live Backend Verification Results

| Endpoint | Method | Status | Observed Result |
| --- | --- | --- | --- |
| `/api/v1/health` | `GET` | **PASSED** | `200 OK` — `{"success": true, "service": "yar", "api_version": "v1", "status": "ok"}` |
| `/api/v1/public/catalog/hotels?limit=1` | `GET` | **PASSED** | `200 OK` — Valid `ApiEnvelope` with `items`, `currency: "IQD"`, `rate_available: true` |
| `/api/v1/auth/login` (invalid probe) | `POST` | **PASSED** | `401 Unauthorized` — Valid `ApiEnvelope` (`{"success": false, "error": {"code": "invalid_credentials"}, "message": {"ar": ..., "en": ...}}`) |
| Authenticated Admin / Employee APIs (`auth/me`, `bookings`, `finance/*`, `admin/*`, `suppliers/*`, `inbox/*`, `reports/*`, `flights/*`) | `GET`/`POST`/`PATCH` | **BLOCKED** | No live admin/employee test credentials or dedicated staging credentials exist in the workspace; production data must not be mutated. Verified at code/schema level against OpenAPI `2.3.0-docs.2` and via OpenAPI-compliant Playwright route interception. |

## 2. API-to-Page Mapping Summary

| Page | Feature | Expected Endpoint (OpenAPI) | Actual Endpoint | Method | Status | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `/login` | Sign in | `/api/v1/auth/login` | `/api/v1/auth/login` | `POST` | **PASSED** | Live 401 envelope verified; JWT storage + refresh rotation in `authApi.ts` |
| `/register` | Register & OTP | `/api/v1/auth/register`, `/otp/request`, `/otp/verify` | Same | `POST` | **NOT TESTED** (live) | Schema verified against OpenAPI; avoided creating test accounts in production |
| `/contact` | Public contact | `/api/v1/public/contact` | `/api/v1/public/contact` | `POST` | **PASSED** (schema) | `PublicContactPayload.phone` updated to required to match OpenAPI `phone*` |
| `App.jsx` | Session sync | `/api/v1/auth/me` | `/api/v1/auth/me` | `GET` | **BLOCKED** (live) | Verified with mocked JWT; calls `syncUserSession` |
| `BookingsPage` / `OverviewPage` | List bookings | `/api/v1/bookings` | `/api/v1/bookings` | `GET` | **BLOCKED** (live) | Added safe JSON parsing + `offset`/`status` TS types |
| `CreateBookingModal` | Create booking | `/api/v1/bookings` | `/api/v1/bookings` | `POST` | **BLOCKED** (live) | Sends `Idempotency-Key` + `request_key` |
| `BookingDrawer` | Details, workflow, notes, assign, voucher | `/api/v1/bookings/{id}/*` | `/api/v1/bookings/{id}/*` | `GET`/`POST`/`PATCH` | **BLOCKED** (live) | Fixed duplicate submit guard & Arabic error display |
| `PaymentDetailsModal` | Receipts & refunds | `/api/v1/finance/receipts*`, `/refunds*` | Same | `GET`/`POST` | **BLOCKED** (live) | Added safe JSON parsing & `503` handling |
| `HotelsPage` / `ManageRoomsModal` | Hotels, rooms, rates | `/api/v1/admin/hotels`, `/rooms`, `/room-rates` | Same | `GET`/`POST`/`PATCH` | **BLOCKED** (live) | Fixed Arabic error preference; safe JSON parsing |
| `PackagesPage`, `CarsPage`, `ToursPage` | Services, options, car rates | `/api/v1/admin/services`, `/service-options`, `/car-city-rates` | Same | `GET`/`POST`/`PATCH` | **BLOCKED** (live) | Fixed `useToast()` loop & surfaced load errors |
| `SupplierCreditPage`, `ProvidersPage`, `ProviderOpsPage` | Suppliers, ledger, topup, return, flight status | `/api/v1/suppliers*`, `/api/v1/admin/suppliers*`, `/api/v1/flights/status` | Same | `GET`/`POST`/`PATCH` | **BLOCKED** (live) | Unified loading spinner |
| `PricingPage`, `PricingSimulator` | Commercial rules & preview | `/api/v1/admin/commercial-rules*`, `/pricing-preview` | Same | `GET`/`POST`/`PATCH` | **BLOCKED** (live) | Schema verified |
| `ReportsPage` | Summary & aggregates | `/api/v1/reports/overview`, `/bookings` | Same | `GET` | **BLOCKED** (live) | Added safe JSON parsing |
| `AudiencePage`, `UsersPage` | Audience, behavior, staff, audit | `/api/v1/admin/audience`, `/reports/behavior`, `/users*`, `/account-audit/{id}` | Same | `GET`/`POST`/`PATCH` | **BLOCKED** (live) | Unified loading spinner |
| `ContentPage` | CMS & media | `/api/v1/admin/app-content*`, `/media*` | Same | `GET`/`POST`/`PATCH` | **BLOCKED** (live) | Schema verified (`sanitizeCmsPayload`) |
| `InboxPage`, `NotificationBell` | Inquiries & notifications | `/api/v1/inbox*`, `/notifications*` | Same | `GET`/`POST`/`PATCH` | **BLOCKED** (live) | Schema verified |

