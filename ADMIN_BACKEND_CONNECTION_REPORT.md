# Admin Backend Connection Report

**Backend Base URL:** `https://yar-odoo.samaalrosha.com/api/v1` (proxied via `/api` in `vite.config.ts`)  
**OpenAPI Spec:** `API/YAR Travel — All Backend APIs _ وظائف النظام والصلاحيات والطيران.openapi (1).json` (`2.3.0-docs.2`)

---

## 1. Page-by-Page Backend Mapping

| Page | Data Displayed | Expected API | Actual Data Source | Real / Mock / Hardcoded | Status |
| --- | --- | --- | --- | --- | --- |
| **Login** (`LoginScreen.jsx`) | Auth session & JWT | `POST /api/v1/auth/login`, `/otp/*`, `/password/*`, `/register` | `authApi` via `repository.js` | Real (test fallback isolated to `MODE === 'test'`) | Live 401 envelope verified; authenticated login **BLOCKED** (no credentials) |
| **Overview** (`OverviewPage.jsx`) | Bookings, KPIs, 7-day chart, flight suppliers, inbox summary | `GET /api/v1/bookings`, `/api/v1/suppliers`, `/api/v1/flights/status`, `/api/v1/inbox` | `bookingsApi`, `suppliersApi`, `flightsApi`, `inboxApi` | Real (removed `catalogStorage` fallback & `10:30` / `420ms` / `99.2%` hardcodes) | **BLOCKED** (requires auth) |
| **Bookings** (`BookingsPage.jsx`, `BookingDrawer.jsx`, `CreateBookingModal.jsx`, `PaymentDetailsModal.jsx`) | Bookings list, details, workflow, notes, timeline, assign, issue, cancel, voucher, receipts, refunds | `GET/POST /api/v1/bookings*`, `GET/POST /api/v1/finance/receipts*`, `/refunds*` | `bookingsApi`, `financeApi`, `catalogAdminApi` | Real | **BLOCKED** (requires auth) |
| **Audience** (`AudiencePage.jsx`, `UserDetailsDrawer.jsx`) | Dashboard users, app customers, behavior/insights tabs | `GET /api/v1/admin/users`, `GET /api/v1/admin/audience`, `PATCH /api/v1/admin/users/{id}` | `catalogAdminApi.getUsers`, `audienceApi` | Real (Tabs 3 & 4 show backend-in-development empty state; `BehaviorInsightsTab.jsx` is unused) | **BLOCKED** (requires auth) |
| **Supplier Credit** (`SupplierCreditPage.jsx`, `TopUpModal.jsx`, `AddSupplierModal.jsx`) | Supplier balances, ledger, top-up, return, create supplier | `GET /api/v1/suppliers`, `/suppliers/{id}/ledger`, `POST /api/v1/admin/suppliers/{id}/topup|return`, `POST /api/v1/admin/suppliers` | `suppliersApi` | Real | **BLOCKED** (requires auth) |
| **Inbox & Notifications** (`InboxPage.jsx`, `OverviewWidget.jsx`, `NotificationBell.jsx`) | Inquiries, replies, status, notifications | `GET/POST /api/v1/inbox*`, `GET/POST /api/v1/notifications*` | `inboxApi` | Real | **BLOCKED** (requires auth) |
| **Reports** (`ReportsPage.jsx`) | Booking aggregates & rows | `GET /api/v1/reports/bookings`, `GET /api/v1/bookings` | `reportsApi`, `bookingsApi` | Real | **BLOCKED** (requires auth) |
| **Hotels** (`HotelsPage.jsx`, `CreateHotelModal.jsx`, `ManageRoomsModal.jsx`) | Hotels, rooms, room rates | `GET/POST/PATCH /api/v1/admin/hotels`, `/rooms`, `/room-rates` | `catalogAdminApi` | Real (legacy fallback disabled in production) | **BLOCKED** (requires auth) |
| **Packages** (`PackagesPage.jsx`, `CreatePackageModal.jsx`, `ManagePackageOptionsModal.jsx`) | Packages & service options | `GET/POST/PATCH /api/v1/admin/services`, `/service-options` | `catalogAdminApi` | Real (legacy fallback disabled in production) | **BLOCKED** (requires auth) |
| **Cars** (`CarsPage.jsx`) | Car services, city rates, media | `GET/POST/PATCH /api/v1/admin/services`, `/car-city-rates`, `POST .../media` | `catalogAdminApi`, `suppliersApi` | Real (legacy fallback disabled in production) | **BLOCKED** (requires auth) |
| **Tours** (`ToursPage.jsx`) | Tour services & media | `GET/POST/PATCH /api/v1/admin/services`, `POST .../media` | `catalogAdminApi`, `suppliersApi` | Real (legacy fallback disabled in production) | **BLOCKED** (requires auth) |
| **Providers** (`ProvidersPage.jsx`) | Suppliers directory | `GET/POST/PATCH /api/v1/admin/suppliers`, `GET /api/v1/suppliers` | `suppliersApi` | Real | **BLOCKED** (requires auth) |
| **Provider Ops** (`ProviderOpsPage.jsx`, `PartoFlightPanel.jsx`) | Flight provider status, priority/env config, airports, PartoCRS search/book/issue | `GET /api/v1/flights/status`, `GET /api/v1/app/airports`, `POST /api/v1/flights/{op}`, `PATCH /api/v1/admin/suppliers/{id}` | `suppliersApi`, `flightsApi`, `bookingsApi` | Real (`MockPartoFlightAdapter` fallback removed; local simulation logs remain for offline testing) | **BLOCKED** (requires auth) |
| **Pricing** (`PricingPage.jsx`, `PricingRuleModal.jsx`, `PricingSimulator.jsx`) | Commercial rules & price preview | `GET/POST/PATCH /api/v1/admin/commercial-rules*`, `POST /api/v1/admin/pricing-preview` | `pricingApi`, `suppliersApi`, `fxStorage` | Real (hardcoded `1513` FX rate removed from simulator) | **BLOCKED** (requires auth) |
| **Content** (`ContentPage.jsx`, `ContentEditorDrawer.jsx`) | App CMS content & media | `GET/POST/PATCH /api/v1/admin/app-content*`, `/admin/media*` | `appContentApi`, `catalogAdminApi` | Real (legacy fallback disabled in production) | **BLOCKED** (requires auth) |
| **Staff** (`UsersPage.jsx` via `App.jsx`) | Staff users, create/update, account audit | `GET/POST/PATCH /api/v1/admin/users*`, `GET /api/v1/admin/account-audit/{id}` | `usersAdminApi` | Real (legacy fallback disabled in production) | **BLOCKED** (requires auth) |
| **Profile** (`AccountUI.jsx`) | Current user profile & password change | `GET /api/v1/auth/me`, `POST /api/v1/auth/password/change` | `authApi` | Real | **BLOCKED** (requires auth) |
| **FX Rate** (`ExchangeRate.jsx`, `fxStorage.js`) | Daily USD→IQD exchange rate | `GET/POST /api/v1/admin/fx` | `fxApi` + `fxStorage` cache | Real (`fxApi.setRate` errors now surfaced in UI) | **BLOCKED** (requires auth) |

---

## 2. Live Backend Verification Results

- `GET https://yar-odoo.samaalrosha.com/api/v1/health` → **HTTP 200** (`{"success": true, "service": "yar", "api_version": "v1", "status": "ok"}`)
- `GET https://yar-odoo.samaalrosha.com/api/v1/public/catalog/hotels?limit=1` → **HTTP 200** (Valid `ApiEnvelope` with live hotel/room records, `currency: "IQD"`, `rate_available: true`)
- `POST https://yar-odoo.samaalrosha.com/api/v1/auth/login` (invalid probe) → **HTTP 401** (`{"success": false, "error": {"code": "invalid_credentials"}, ...}`)
- **Authenticated Admin/Employee Endpoints:** **BLOCKED** — No admin or employee credentials are present in `.env` or the workspace.

