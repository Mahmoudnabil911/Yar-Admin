# Project Audit Report

## 1. Architecture Overview
- **Framework & Build**: React 19 + TypeScript + TanStack Start (`@tanstack/react-router` / Nitro Cloudflare Worker preset) + Vite 8.
- **Public Site**: SSR-safe routes under `src/routes/` rendered via `src/public-site/PublicSite.tsx` (`/`, `/about`, `/contact`, `/support`, `/login`, `/register`, `/terms`, `/privacy-policy`, `/cookie-policy`, `/refund-policy`, `/data-deletion`).
- **Admin Dashboard**: Client-only SPA mounted at `/dashboard` (and legacy `/?page=` / `/$page`) via `src/components/YarApp.tsx` → `src/yar/YarRoot.jsx` → `src/yar/app/App.jsx`.
- **Navigation**: Legacy query-parameter router (`src/yar/lib/router.js`) using `?page=`, `?edit=`, `?bookingId=`. Legacy `payments` and `gateways` pages redirect to `bookings`.
- **Auth & RBAC**: JWT access/refresh tokens (`src/yar/services/api/authApi.ts`) with single-flight token rotation + local role/permission guard (`src/yar/auth/access.js`) supporting `admin` and `booking_employee`.
- **API Layer**: 13 typed API clients in `src/yar/services/api/` communicating with `https://yar-odoo.samaalrosha.com` (proxied via `/api` in `vite.config.ts`).

## 2. Complete Pages & Routes Inventory

### Public Routes (`src/routes/`)
| Route | Component | Purpose |
| --- | --- | --- |
| `/` | `PublicSite` / `index.tsx` | Public landing page |
| `/about` | `AboutPage.tsx` | About YAR |
| `/contact` | `ContactPage.tsx` | Contact form (`POST /api/v1/public/contact` / local mock notice when disconnected) |
| `/support` | `PublicSite` | Help center |
| `/login` | `LoginScreen.jsx` | JWT login, WhatsApp OTP verification, forgot password |
| `/register` | `LoginScreen.jsx` | Customer registration + WhatsApp OTP |
| `/terms`, `/privacy-policy`, `/cookie-policy`, `/refund-policy`, `/data-deletion` | `PublicSite` | Legal & privacy pages |

### Dashboard Pages (`src/yar/app/App.jsx`)
| Page Key | Component | Role Access | Primary Functionality |
| --- | --- | --- | --- |
| `overview` | `OverviewPage.jsx` | `admin`, `booking_employee` | KPIs, weekly chart, recent bookings, flight suppliers, inbox widget |
| `bookings` | `BookingsPage.jsx`, `BookingDrawer.jsx`, `CreateBookingModal.jsx`, `PaymentDetailsModal.jsx` | `admin`, `booking_employee` | Booking list, filters, create booking, status transitions, notes, assignment, receipts/refunds |
| `audience` | `AudiencePage.jsx`, `UserDetailsDrawer.jsx` | `admin` | Registered users, visitor analytics, demand insights |
| `supplier-credit` | `SupplierCreditPage.jsx`, `TopUpModal.jsx`, `AddSupplierModal.jsx` | `admin`, `booking_employee` (view); `admin` (topup/return) | USD supplier balances, ledger statement, top-up, return |
| `inbox` | `InboxPage.jsx` | `admin`, `booking_employee` | Customer support inquiries, replies, status updates |
| `reports` | `ReportsPage.jsx` | `admin` | Aggregated booking & revenue reports |
| `hotels` | `HotelsPage.jsx`, `CreateHotelModal.jsx`, `ManageRoomsModal.jsx` | `admin` | Hotels, room variants, meal plans & rates |
| `packages` | `PackagesPage.jsx`, `CreatePackageModal.jsx`, `ManagePackageOptionsModal.jsx` | `admin` | Travel packages and options |
| `cars` | `CarsPage.jsx` | `admin` | Car catalog and city rates |
| `tours` | `ToursPage.jsx` | `admin` | Tours catalog and media |
| `providers` | `ProvidersPage.jsx` | `admin` | Supplier/provider directory & creation/editing |
| `provider-ops` | `ProviderOpsPage.jsx`, `PartoFlightPanel.jsx` | `admin` | Flight provider readiness & PartoCRS operations |
| `pricing` | `PricingPage.jsx`, `PricingRuleModal.jsx`, `PricingSimulator.jsx` | `admin` | Commercial markup/discount rules & pricing preview |
| `content` | `ContentPage.jsx`, `ContentEditorDrawer.jsx` | `admin` | CMS drafts, publishing, archiving, media library |
| `staff` | `UsersPage.jsx`, `StaffModal.jsx` | `admin` | Staff accounts, creation, status updates, audit log |
| `profile` | `AccountUI.jsx` | `admin`, `booking_employee` | Own profile and password change |

## 3. Confirmed Issues Identified During Audit
1. **Unprotected `res.json()` calls in 5 API clients**: `bookingsApi.ts`, `catalogAdminApi.ts`, `fxApi.ts`, `reportsApi.ts`, and `financeApi.ts` called `await res.json()` without `try/catch` and did not handle `503` or non-JSON error bodies, risking raw `SyntaxError` exceptions.
2. **Duplicate submission risk in `BookingDrawer.jsx`**: `handleTransition` and `handleSaveNoteAndAssign` lacked an in-flight `submitting` guard / disabled submit state.
3. **Silent error swallowing in `CarsPage.jsx` and `ToursPage.jsx`**: Initial fetch `.catch()` handlers cleared loading state without notifying the user.
4. **English-only error messages in Arabic UI**: `BookingDrawer.jsx`, `HotelsPage.jsx`, and `ManageRoomsModal.jsx` read `err.message` (English) instead of `err.ar || err.message` on `ApiAuthError`.
5. **TypeScript schema mismatches**: `ListBookingsParams` in `bookingsApi.ts` omitted `offset` and `status`; `PublicContactPayload` in `inboxApi.ts` marked `phone` optional despite OpenAPI requiring `phone*`.
6. **Inconsistent loading states**: Plain-text loading messages coexisted with `.aud-spinner` across pages/modals/drawers.

