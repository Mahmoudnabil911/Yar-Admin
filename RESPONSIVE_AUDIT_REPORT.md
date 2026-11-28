# Responsive Audit Report

Tested via headless Chromium (`playwright-core`) across all **27 routes** (11 public routes + 16 dashboard pages) at 3 viewports:
- **Mobile**: `375 x 812`
- **Tablet**: `768 x 1024`
- **Desktop**: `1440 x 900`

Total viewport checks executed: **81** (`27 x 3`).

## Summary Results
| Group | Routes Tested | Viewports | Horizontal Overflow (`scrollWidth > innerWidth + 1`) | Status |
| --- | --- | --- | --- | --- |
| Public Routes (`/`, `/about`, `/contact`, `/support`, `/login`, `/register`, `/terms`, `/privacy-policy`, `/cookie-policy`, `/refund-policy`, `/data-deletion`) | 11 | 375px, 768px, 1440px | **0** | **PASSED** |
| Dashboard Pages (`overview`, `bookings`, `audience`, `supplier-credit`, `inbox`, `reports`, `hotels`, `packages`, `cars`, `tours`, `providers`, `provider-ops`, `pricing`, `content`, `staff`, `profile`) | 16 | 375px, 768px, 1440px | **0** | **PASSED** |

- **Total Checks**: 81
- **Passed**: 81
- **Failed**: 0
- **Blocked**: 0

