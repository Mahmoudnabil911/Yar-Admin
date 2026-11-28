# UI Consistency Report

## 1. Loading & Spinner Standardization
### Findings Before Fixes
- `AudiencePage.jsx` defined a local `LoadingState` using `.aud-loading` and `.aud-spinner` (32px circular spinner with `var(--c-e1e7d7)` track and `var(--green)` top arc).
- `ProvidersPage.jsx` and `SupplierCreditPage.jsx` duplicated the `.aud-loading` / `.aud-spinner` markup manually.
- `App.jsx` (`Suspense` fallback), `BookingsPage.jsx`, `HotelsPage.jsx`, `ProviderOpsPage.jsx`, `ReportsPage.jsx`, `UsersPage.jsx`, `BookingDrawer.jsx`, and `PaymentDetailsModal.jsx` rendered plain text (`جاري التحميل...`) without a spinner.

### Standardization Applied (Preserving Existing Design)
- Created shared `src/yar/components/ui/LoadingState.jsx` with `label` and `compact` props, styled via `.yar-loading` and `.yar-spinner` in `src/yar/styles/additions.css` using the exact existing spinner visual tokens (`32px`, `3px solid var(--c-e1e7d7)`, `border-top-color: var(--green)`, `0.8s linear infinite`).
- Replaced ad-hoc text/duplicated spinner blocks across `App.jsx`, `AudiencePage.jsx`, `BookingsPage.jsx`, `BookingDrawer.jsx`, `PaymentDetailsModal.jsx`, `HotelsPage.jsx`, `ProvidersPage.jsx`, `ProviderOpsPage.jsx`, `SupplierCreditPage.jsx`, `ReportsPage.jsx`, and `UsersPage.jsx`.
- Preserved all existing layouts, spacing, colors, and button-level disabled/loading labels (`isSubmitting` / `submitting` / `busy`).

## 2. Error & Empty States Audit
- **API Parse & Gateway Errors**: Standardized `502`, `503`, `504`, and non-JSON error handling across `bookingsApi.ts`, `catalogAdminApi.ts`, `fxApi.ts`, `reportsApi.ts`, and `financeApi.ts` so raw `SyntaxError` messages never surface to users.
- **Localized Error Display**: Updated `BookingDrawer.jsx`, `HotelsPage.jsx`, `ManageRoomsModal.jsx`, `CarsPage.jsx`, and `ToursPage.jsx` to prefer `err?.ar || err?.message` instead of English-only `err.message`.
- **Duplicate Submission Guard**: Added `submitting` state and `disabled={submitting}` to `BookingDrawer.jsx` status transition and note/assignment forms.

