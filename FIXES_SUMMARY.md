# Fixes Summary

| # | Issue | Files Changed | Reason | Verification |
| --- | --- | --- | --- | --- |
| 1 | Unprotected `res.json()` and missing `503` handling in API clients | `src/yar/services/api/bookingsApi.ts`, `catalogAdminApi.ts`, `fxApi.ts`, `reportsApi.ts`, `financeApi.ts` | Prevent raw `SyntaxError` on non-JSON `500`/`503`/proxy responses and return structured `ApiAuthError` | `npx vitest run` (133/133 passed), `npm run build` |
| 2 | TypeScript parameter/payload mismatches vs OpenAPI | `src/yar/services/api/bookingsApi.ts`, `src/yar/services/api/inboxApi.ts` | Add `offset`/`status` to `ListBookingsParams`; mark `PublicContactPayload.phone` required per OpenAPI | `npm run build` |
| 3 | Duplicate submission & English-only errors in `BookingDrawer` | `src/yar/features/bookings/BookingDrawer.jsx` | Add `submitting` state to disable buttons during in-flight requests; prefer `err?.ar \|\| err?.message` | Playwright E2E + `npm run build` |
| 4 | Silent error swallowing on load | `src/yar/features/services/CarsPage.jsx`, `src/yar/features/tours/ToursPage.jsx` | Surface API load failures via `toast` instead of failing silently | `npm run build` |
| 5 | English-only error messages in Hotels & Rooms | `src/yar/features/hotels/HotelsPage.jsx`, `src/yar/features/hotels/ManageRoomsModal.jsx` | Prefer `err?.ar \|\| err?.message` | `npm run build` |
| 6 | Fragmented loading indicators | `src/yar/components/ui/LoadingState.jsx`, `src/yar/styles/additions.css`, `App.jsx`, `AudiencePage.jsx`, `BookingsPage.jsx`, `BookingDrawer.jsx`, `PaymentDetailsModal.jsx`, `HotelsPage.jsx`, `ProvidersPage.jsx`, `ProviderOpsPage.jsx`, `SupplierCreditPage.jsx`, `ReportsPage.jsx`, `UsersPage.jsx` | Unify loading spinners using the existing green/cream spinner design without altering layouts | Playwright E2E across all 16 dashboard pages + `npx vitest run` + `npm run build` |
| 7 | Non-memoized `useToast()` return value | `src/yar/components/ui/Toast.jsx` | Memoize `useToast()` return object with `useMemo` so consumers referencing `toast` in `useEffect` or `useCallback` dependencies never trigger infinite re-fetch loops | Playwright E2E (`cars`, `tours`, all 16 pages) + `npx vitest run` |

