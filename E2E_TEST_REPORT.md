# E2E Test Report

## Test Environment
- **Target**: `http://localhost:8081` (Vite dev server)
- **Browser**: Headless Chromium (`chromium-1243`) via `playwright-core`
- **Backend Health Check**: `GET https://yar-odoo.samaalrosha.com/api/v1/health` → `200 OK` (`{"success": true, "service": "yar", "api_version": "v1", "status": "ok"}`)

## 1. Public Routes & Authentication (Live Server)
| Route | HTTP Status | Console Errors | Page Errors | Network Errors | Mobile Overflow (375px) | Result |
| --- | --- | --- | --- | --- | --- | --- |
| `/` | 200 | 0 | 0 | 0 | — | Passed |
| `/about` | 200 | 0 | 0 | 0 | — | Passed |
| `/contact` | 200 | 0 | 0 | 0 | — | Passed |
| `/support` | 200 | 0 | 0 | 0 | — | Passed |
| `/login` | 200 | 0 | 0 | 0 | No | Passed |
| `/register` | 200 | 0 | 0 | 0 | — | Passed |
| `/terms` | 200 | 0 | 0 | 0 | — | Passed |
| `/privacy-policy` | 200 | 0 | 0 | 0 | — | Passed |
| `/cookie-policy` | 200 | 0 | 0 | 0 | — | Passed |
| `/refund-policy` | 200 | 0 | 0 | 0 | — | Passed |
| `/data-deletion` | 200 | 0 | 0 | 0 | — | Passed |

## 2. Dashboard Pages & Journeys (Authenticated Admin + OpenAPI-Compliant Mocked `/api/v1/*`)
| Page (`?page=`) | Heading Rendered | Console Errors | Page Errors | Failed Requests | Desktop Overflow | Result |
| --- | --- | --- | --- | --- | --- | --- |
| `overview` | صباح الخير، مدير النظام ✦ | 0 | 0 | 0 | No | Passed |
| `bookings` | الحجوزات والطلبات | 0 | 0 | 0 | No | Passed |
| `audience` | المستخدمون والزوار | 0 | 0 | 0 | No | Passed |
| `supplier-credit` | أرصدة المورّدين | 0 | 0 | 0 | No | Passed |
| `inbox` | رسائل العملاء | 0 | 0 | 0 | No | Passed |
| `reports` | التقارير | 0 | 0 | 0 | No | Passed |
| `hotels` | إدارة الفنادق | 0 | 0 | 0 | No | Passed |
| `packages` | إدارة الباقات السياحية | 0 | 0 | 0 | No | Passed |
| `cars` | إدارة السيارات | 0 | 0 | 0 | No | Passed |
| `tours` | إدارة الجولات السياحية | 0 | 0 | 0 | No | Passed |
| `providers` | إدارة مزوّدي الخدمات | 0 | 0 | 0 | No | Passed |
| `provider-ops` | ربط الطيران وواجهات | 0 | 0 | 0 | No | Passed |
| `pricing` | الأسعار والخصومات | 0 | 0 | 0 | No | Passed |
| `content` | محتوى التطبيق | 0 | 0 | 0 | No | Passed |
| `staff` | الموظفون والصلاحيات | 0 | 0 | 0 | No | Passed |
| `profile` | ملفي الشخصي | 0 | 0 | 0 | No | Passed |

- **Booking Drawer Journey** (`bookings` → open booking row → `.ops-booking-drawer`): **Passed** (`drawerOpened: true`).
- **Unit & API Client Test Suite** (`npx vitest run`): **22/22 test files passed (133/133 tests)** after final edits.
- **Production Build** (`npm run build`): **Passed** (Vite + Nitro Cloudflare Worker build).

