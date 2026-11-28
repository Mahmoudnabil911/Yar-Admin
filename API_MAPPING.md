# API-to-Page Mapping Report

Source specification: `API/YAR Travel — All Backend APIs _ وظائف النظام والصلاحيات والطيران.openapi (1).json` (OpenAPI `2.3.0-docs.2`, 210 operations).

## 1. Authentication & Session (`authApi.ts`)
| Method & Endpoint | Frontend Client / Page | Status | Notes |
| --- | --- | --- | --- |
| `POST /api/v1/auth/login` | `authApi.login` → `LoginScreen.jsx` | Matched | Sends `{ login, phone, password }`, stores JWT tokens |
| `GET /api/v1/auth/me` | `authApi.getMe` → `App.jsx` | Matched | Syncs role/profile on mount |
| `POST /api/v1/auth/refresh` | `authApi.refreshToken` → `fetchWithAuth` | Matched | Single-flight rotating refresh token |
| `POST /api/v1/auth/logout` | `authApi.logout` → `access.js` | Matched | Revokes token and clears local storage |
| `POST /api/v1/auth/otp/request` | `authApi.requestOtp` → `LoginScreen.jsx` | Matched | Payload `{ phone }` |
| `POST /api/v1/auth/otp/verify` | `authApi.verifyOtp` → `LoginScreen.jsx` | Matched | Payload `{ phone, code }` |
| `POST /api/v1/auth/password/request` | `authApi.requestPasswordReset` | Matched | Payload `{ phone }` |
| `POST /api/v1/auth/password/confirm` | `authApi.confirmPasswordReset` | Matched | Payload `{ phone, code, new_password }` |
| `POST /api/v1/auth/register` | `authApi.register` → `LoginScreen.jsx` | Matched | Payload `{ name, phone, password, email }` |
| `POST /api/v1/auth/socket-ticket` | `authApi.getSocketTicket` | Matched | Authenticated POST |
| `POST /api/v1/auth/password/change` | `authApi.changePassword` → `AccountUI.jsx` | Matched | Payload `{ old_password, new_password }` |

## 2. Bookings & Finance (`bookingsApi.ts`, `financeApi.ts`)
| Method & Endpoint | Frontend Client / Page | Status | Notes |
| --- | --- | --- | --- |
| `GET /api/v1/bookings` | `bookingsApi.listBookings` → `App.jsx`, `OverviewPage.jsx`, `BookingsPage.jsx`, `ReportsPage.jsx`, `ProviderOpsPage.jsx` | Fixed | Added `offset`/`status` to `ListBookingsParams` TS interface and safe JSON error parsing |
| `POST /api/v1/bookings` | `bookingsApi.createBooking` → `CreateBookingModal.jsx` | Matched | Sends `Idempotency-Key` header + `request_key` |
| `GET /api/v1/bookings/{booking_id}` | `bookingsApi.getBooking` → `BookingDrawer.jsx`, `PaymentDetailsModal.jsx` | Matched | Path param encoded |
| `POST /api/v1/bookings/{booking_id}/cancel` | `bookingsApi.cancelBooking` → `BookingDrawer.jsx` | Fixed | Added `submitting` guard & Arabic error fallback |
| `PATCH /api/v1/bookings/{booking_id}/assign` | `bookingsApi.assignBooking` → `BookingDrawer.jsx` | Matched | Payload `{ staff_user_id }` |
| `POST /api/v1/bookings/{booking_id}/issue` | `bookingsApi.issueBooking` → `BookingDrawer.jsx` | Matched | Issues voucher |
| `PATCH /api/v1/bookings/{booking_id}/workflow` | `bookingsApi.updateWorkflow` → `BookingDrawer.jsx` | Matched | Payload `{ state }` |
| `GET /api/v1/bookings/{booking_id}/notes` | `bookingsApi.getNotes` → `BookingDrawer.jsx` | Matched | Returns `{ items }` |
| `POST /api/v1/bookings/{booking_id}/notes` | `bookingsApi.addNote` → `BookingDrawer.jsx` | Matched | Payload `{ body }` |
| `GET /api/v1/bookings/{booking_id}/timeline` | `bookingsApi.getTimeline` → `BookingDrawer.jsx` | Matched | Returns `{ items }` |
| `GET /api/v1/bookings/{booking_id}/voucher` | `bookingsApi.getVoucher` → `BookingDrawer.jsx` | Matched | Returns voucher JSON |
| `GET /api/v1/finance/receipts` | `financeApi.listReceipts` → `PaymentDetailsModal.jsx` | Fixed | Added safe JSON parsing & `503` handling |
| `POST /api/v1/finance/receipts` | `financeApi.createReceipt` → `PaymentDetailsModal.jsx` | Matched | Payload `{ booking_id, amount_iqd, method, payment_reference }` |
| `POST /api/v1/finance/receipts/{receipt_id}/review` | `financeApi.reviewReceipt` → `PaymentDetailsModal.jsx` | Matched | Payload `{ approve, note }` |
| `GET /api/v1/finance/refunds` | `financeApi.listRefunds` → `PaymentDetailsModal.jsx` | Matched | Query `limit=300` |
| `POST /api/v1/finance/refunds` | `financeApi.createRefund` → `PaymentDetailsModal.jsx` | Matched | Payload `{ booking_id, amount_iqd, reason }` |
| `POST /api/v1/finance/refunds/{refund_id}/approve` | `financeApi.approveRefund` → `PaymentDetailsModal.jsx` | Matched | Payload `{ payment_reference }` |

## 3. Catalog, Hotels, Services & Cars (`catalogAdminApi.ts`)
| Method & Endpoint | Frontend Client / Page | Status | Notes |
| --- | --- | --- | --- |
| `GET / POST / PATCH /api/v1/admin/hotels` | `catalogAdminApi` → `HotelsPage.jsx`, `CreateHotelModal.jsx` | Fixed | Safe JSON parsing in `handleResponse` |
| `GET / POST / PATCH /api/v1/admin/rooms` | `catalogAdminApi` → `HotelsPage.jsx`, `ManageRoomsModal.jsx` | Matched | Supports `hotel_id` filter |
| `GET / POST / PATCH /api/v1/admin/room-rates` | `catalogAdminApi` → `HotelsPage.jsx`, `ManageRoomsModal.jsx`, `CreateBookingModal.jsx` | Matched | Supports `room_id` filter |
| `GET / POST / PATCH /api/v1/admin/services` | `catalogAdminApi` → `PackagesPage.jsx`, `CarsPage.jsx`, `ToursPage.jsx`, `ContentPage.jsx` | Matched | Shared across package/car/tour |
| `POST /api/v1/admin/services/{record_id}/media` | `catalogAdminApi.uploadServiceMedia` → `CarsPage.jsx`, `ToursPage.jsx` | Matched | Multipart `FormData` |
| `GET / POST / PATCH /api/v1/admin/service-options` | `catalogAdminApi` → `PackagesPage.jsx`, `ManagePackageOptionsModal.jsx` | Matched | Package options |
| `GET / POST / PATCH /api/v1/admin/car-city-rates` | `catalogAdminApi` → `CarsPage.jsx` | Matched | Supports `limit`/`offset` |

## 4. Suppliers, FX, Pricing, Reports, Audience, Content, Staff, Inbox, Flights
- **Suppliers (`suppliersApi.ts`)**: `GET /api/v1/suppliers`, `GET /api/v1/suppliers/{id}/ledger`, `POST /api/v1/admin/suppliers/{id}/topup`, `POST /api/v1/admin/suppliers/{id}/return`, `GET / POST / PATCH /api/v1/admin/suppliers` → `SupplierCreditPage.jsx`, `ProvidersPage.jsx`, `ProviderOpsPage.jsx`. **Matched**.
- **FX (`fxApi.ts`)**: `GET / POST /api/v1/admin/fx` → `ExchangeRate.jsx` / `fxStorage.js`. **Fixed** safe JSON error parsing.
- **Pricing (`pricingApi.ts`)**: `GET / POST / PATCH /api/v1/admin/commercial-rules`, `POST /api/v1/admin/pricing-preview` → `PricingPage.jsx`, `PricingSimulator.jsx`. **Matched**.
- **Reports (`reportsApi.ts`)**: `GET /api/v1/reports/overview`, `GET /api/v1/reports/bookings` → `ReportsPage.jsx`. **Fixed** safe JSON error parsing.
- **Audience (`audienceApi.ts`)**: `GET /api/v1/admin/audience`, `GET /api/v1/admin/reports/behavior`, `PATCH /api/v1/admin/users/{id}` → `AudiencePage.jsx`, `UserDetailsDrawer.jsx`. **Matched**.
- **Content (`appContentApi.ts`)**: `GET / POST /api/v1/admin/app-content`, `GET /api/v1/admin/app-content/{id}`, `PATCH .../draft`, `PATCH .../order`, `POST .../publish|archive|restore|discard|broadcast`, `GET / POST /api/v1/admin/media`, `POST .../publish` → `ContentPage.jsx`, `ContentEditorDrawer.jsx`. **Matched**.
- **Staff (`usersAdminApi.ts`)**: `GET / POST / PATCH /api/v1/admin/users`, `GET /api/v1/admin/account-audit/{user_id}` → `UsersPage.jsx`. **Matched**.
- **Inbox & Notifications (`inboxApi.ts`)**: `GET / POST /api/v1/inbox`, `POST /api/v1/inbox/{id}/reply`, `PATCH /api/v1/inbox/{id}/status`, `GET /api/v1/notifications`, `POST /api/v1/notifications/{id}/read`, `POST /api/v1/public/contact` → `InboxPage.jsx`, `NotificationBell.jsx`, `ContactPage.tsx`. **Fixed** `PublicContactPayload.phone` required typing.
- **Flights (`flightsApi.ts`)**: `GET /api/v1/flights/status`, `GET /api/v1/app/airports`, `POST /api/v1/flights/{operation}` → `ProviderOpsPage.jsx`, `PartoFlightPanel.jsx`. **Matched**.

