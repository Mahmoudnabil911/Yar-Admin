# Loading Consistency Report

## 1. Shared Loading System
- **Shared Component**: `src/yar/components/ui/LoadingState.jsx` (`label`, `compact` props, `role="status"`, `aria-live="polite"`).
- **Shared Styles**: `.yar-loading`, `.yar-loading--compact`, `.yar-spinner` in `src/yar/styles/additions.css`, matching the existing `.aud-spinner` design (`32px`, `3px solid var(--c-e1e7d7)`, `border-top-color: var(--green)`, `0.8s linear infinite`).

## 2. Coverage Across Application
| Area | Loading Type | Implementation | Status |
| --- | --- | --- | --- |
| `App.jsx` (`Suspense`) | Route/chunk lazy loading | `<LoadingState />` | **PASSED** |
| `BookingsPage.jsx` | Initial table fetch + `isSyncing` refresh button | `<LoadingState />` + disabled button text | **PASSED** |
| `BookingDrawer.jsx` | Drawer load + `submitting` action guard + `voucherLoading` | `<LoadingState compact />` + `disabled={submitting}` | **PASSED** |
| `PaymentDetailsModal.jsx` | Modal load + `busy` action guard | `<LoadingState compact />` + `disabled={busy}` | **PASSED** |
| `HotelsPage.jsx` | Initial table fetch + refresh button | `<LoadingState />` + `disabled={isLoading}` | **PASSED** |
| `ProvidersPage.jsx` | Initial table fetch + refresh button | `<LoadingState />` + `disabled={loading}` | **PASSED** |
| `ProviderOpsPage.jsx` | Initial table fetch + `savingConfig` | `<LoadingState />` | **PASSED** |
| `SupplierCreditPage.jsx` | Main table + ledger drawer | `<LoadingState />` + `<LoadingState compact />` | **PASSED** |
| `ReportsPage.jsx` | Table load | `<LoadingState compact />` | **PASSED** |
| `AudiencePage.jsx` | Users & visitors tabs | `<LoadingState />` | **PASSED** |
| `UsersPage.jsx` | Staff table load + `busy` modal submit | `<LoadingState compact />` + `disabled={busy}` | **PASSED** |
| `LoginScreen.jsx` / `ContactPage.tsx` | Form submit | `disabled={busy}` + localized busy label | **PASSED** |

## 3. Cleanup & Duplicate Submission Verification
- All async handlers reset loading/submitting states inside `finally` blocks so spinners/disabled states clear on both success and failure.
- `BookingDrawer.jsx` status transition and note/assignment forms now enforce `if (submitting) return;` and `disabled={submitting}`.
- `useToast()` in `src/yar/components/ui/Toast.jsx` is memoized with `useMemo` to prevent `useEffect` re-fetch loops when `toast` is referenced in effects.

