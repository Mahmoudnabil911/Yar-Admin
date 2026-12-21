import { Profile, ChangePasswordPage } from '../accounts/AccountUI';
import React, { useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense } from 'react';
import { useSearchParams, useLocation } from '../lib/router';
import Layout from '../components/layout/Layout';
import { Drawer } from '../components/ui/Drawer';
import { LoadingState } from '../components/ui/LoadingState';
import { bookingsApi, bookingRawIdOf } from '../services/api/bookingsApi';
import { auth, canSeePage, ALL_PAGES } from '../auth/access';
import { useSession } from '../auth/useSession';
import LoginScreen from '../auth/LoginScreen';
import { usePrefs, useT } from '../i18n/prefs';
import AccessDenied from '../auth/AccessDenied';
import { authApi, isAuthenticated, isAccessTokenExpired } from '../services/api/authApi';
import { syncUserSession } from '../accounts/repository';

// Overview eager for instant first render; other pages are code-split.
import OverviewPage from '../features/overview/OverviewPage';
import BookingDrawer from '../features/bookings/BookingDrawer';
import CreateBookingModal from '../features/bookings/CreateBookingModal';
import PaymentDetailsModal from '../features/payments/PaymentDetailsModal';
const BookingsPage = lazy(() => import('../features/bookings/BookingsPage'));
const HotelsPage = lazy(() => import('../features/hotels/HotelsPage'));
const PackagesPage = lazy(() => import('../features/packages/PackagesPage'));
const CarsPage = lazy(() => import('../features/services/CarsPage'));
const TransfersPage = lazy(() => import('../features/services/TransfersPage'));
const ToursPage = lazy(() => import('../features/tours/ToursPage'));
const ProvidersPage = lazy(() => import('../features/providers/ProvidersPage'));
const ProviderOpsPage = lazy(() => import('../features/providers/ProviderOpsPage'));
const SupplierCreditPage = lazy(() => import('../features/suppliers/SupplierCreditPage'));
const ReportsPage = lazy(() => import('../features/reports/ReportsPage'));
const PricingPage = lazy(() => import('../features/pricing/PricingPage'));
const AudiencePage = lazy(() => import('../features/audience/AudiencePage'));
const ContentPage = lazy(() => import('../features/content/ContentPage'));
const StaffPage = lazy(() => import('../accounts/UsersPage'));
const InboxPage = lazy(() => import('../inbox/InboxPage'));
// Admin resource pages (airports, payment instructions, promotions, coupons,
// room seasons/availability, app versions). Admin-only; sidebar entries are
// added separately, routing here accepts ?page=<key> for these keys.
const AirportsPage = lazy(() => import('../features/admin-resources/AdminResourcesPages').then(m => ({ default: m.AirportsPage })));
const PaymentInstructionsPage = lazy(() => import('../features/admin-resources/AdminResourcesPages').then(m => ({ default: m.PaymentInstructionsPage })));
const PromotionsPage = lazy(() => import('../features/admin-resources/AdminResourcesPages').then(m => ({ default: m.PromotionsPage })));
const CouponsPage = lazy(() => import('../features/admin-resources/AdminResourcesPages').then(m => ({ default: m.CouponsPage })));
const RoomSeasonsPage = lazy(() => import('../features/admin-resources/AdminResourcesPages').then(m => ({ default: m.RoomSeasonsPage })));
const RoomAvailabilityPage = lazy(() => import('../features/admin-resources/AdminResourcesPages').then(m => ({ default: m.RoomAvailabilityPage })));
const AppVersionsPage = lazy(() => import('../features/admin-resources/AdminResourcesPages').then(m => ({ default: m.AppVersionsPage })));
// مؤجل مؤقتًا: صفحة «صفحات الموقع» مخفية حتى ربط الموقع العام بصفحات المحتوى؛ أعد تفعيل هذا السطر عند الربط.
// const LegacyContentPage = lazy(() => import('../features/admin-resources/AdminResourcesPages').then(m => ({ default: m.LegacyContentPage })));

export const ADMIN_RESOURCE_PAGES = [
  'airports', 'payment-instructions', 'promotions', 'coupons',
  'room-seasons', 'room-availability', 'app-versions',
  // مؤجل مؤقتًا: صفحة «صفحات الموقع» مخفية حتى ربط الموقع العام بصفحات المحتوى؛ أعد تفعيل هذا السطر عند الربط.
  // 'legacy-content',
];

// Legacy query values that no longer have their own page.
// `payments` → bookings (financial details live inside each booking);
// `gateways` (electronic payment gateways) was removed → bookings.
const LEGACY_REDIRECTS = { payments: 'bookings', gateways: 'bookings' };

export function resolvePage(pageParam, pathname) {
  const pick = v => (v && LEGACY_REDIRECTS[v]) || v;
  const fromQuery = pick(pageParam);
  if (fromQuery) return fromQuery;
  const path = pick(pathname.replace(/^\//, ''));
  return path || 'overview';
}

export default function App() {
  const session = useSession();
  const { lang } = usePrefs();
  const t = useT();
  const hasSyncedMeRef = useRef(false);

  // API 012 | Sync session live with Odoo server (GET /api/v1/auth/me)
  // Appears in Network tab and validates token freshness / role from backend
  useEffect(() => {
    if (!isAuthenticated() || hasSyncedMeRef.current) return;
    hasSyncedMeRef.current = true;
    let mounted = true;

    authApi.getMe().then((meUser) => {
      if (!mounted || !meUser) return;
      syncUserSession(meUser);
    }).catch((err) => {
      console.warn('[Session] getMe failed or session expired:', err);
      if (err?.status === 401 || err?.code === 'no_token' || err?.code === 'no_refresh_token') {
        auth.signOut();
      }
    });

    // Proactive token refresh interval (checks every 3 minutes)
    const interval = setInterval(() => {
      if (isAuthenticated() && isAccessTokenExpired()) {
        authApi.refreshToken().catch((err) => {
          console.warn('[Session] Proactive token refresh failed:', err);
        });
      }
    }, 3 * 60 * 1000);

    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, []);

  if (!session) return <SignedOut />;
  if (session.mustChangePassword) return <><Profile mandatory /><button className="button secondary" onClick={() => auth.signOut()}>{t('تسجيل الخروج', 'Sign Out')}</button></>;
  // Remount on language change so locale-formatted dates/numbers refresh everywhere.
  return <Dashboard key={lang} session={session} />;
}

function SignedOut() { useEffect(() => { window.location.replace('/login'); }, []); return null; }

function Dashboard({ session }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();


  const requestedPage = resolvePage(searchParams.get('page'), location.pathname);
  const knownPage = ALL_PAGES.includes(requestedPage) || ADMIN_RESOURCE_PAGES.includes(requestedPage) || requestedPage === 'profile' || requestedPage === 'change-password';
  const currentPage = knownPage ? requestedPage : 'overview';
  const allowed = currentPage === 'profile' || currentPage === 'change-password'
    || (ADMIN_RESOURCE_PAGES.includes(currentPage)
      ? session.role === 'admin'
      : canSeePage(currentPage, session.role));
  const currentEdit = searchParams.get('edit') || null;

  // Normalize legacy `?page=payments|gateways` to the canonical URL.
  useEffect(() => {
    const raw = searchParams.get('page');
    if (raw && LEGACY_REDIRECTS[raw]) {
      setSearchParams(prev => { const n = new URLSearchParams(prev); n.set('page', LEGACY_REDIRECTS[raw]); return n; }, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handleNavigate = useCallback((targetPage, editParam = null, extra = null) => {
    setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      if (targetPage === 'overview') next.delete('page'); else next.set('page', targetPage);
      if (editParam) next.set('edit', editParam); else next.delete('edit');
      next.delete('bookingId');
      next.delete('inquiryId');
      if (targetPage !== 'audience') {
        next.delete('audienceTab');
      }
      if (extra) for (const [k, v] of Object.entries(extra)) next.set(k, v);
      return next;
    });
    setGlobalQuery('');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [setSearchParams]);

  const handleCatalogEdit = useCallback(editId => {
    setSearchParams(prev => { const n = new URLSearchParams(prev); if (editId) n.set('edit', editId); else n.delete('edit'); return n; });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [setSearchParams]);

  const handleCatalogBack = useCallback(() => {
    setSearchParams(prev => { const n = new URLSearchParams(prev); n.delete('edit'); return n; });
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [setSearchParams]);

  const [globalQuery, setGlobalQuery] = useState('');
  const [activeBookingId, setActiveBookingId] = useState(null);
  const [financeOpen, setFinanceOpen] = useState(false);
  const [createBookingOpen, setCreateBookingOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Deep link: ?page=bookings&bookingId=...
  useEffect(() => {
    const bId = searchParams.get('bookingId');
    if (bId && currentPage === 'bookings' && canSeePage('bookings', session.role)) setActiveBookingId(bId);
  }, [searchParams, currentPage, session.role]);

  const handleOpenBooking = useCallback(id => {
    if (!canSeePage('bookings', auth.get()?.role)) return;
    setFinanceOpen(false);
    // Prefer the numeric rawId whenever the caller has it; a reference string
    // is kept only as a lookup key and is resolved below before any fetch.
    const rawId = bookingRawIdOf(id);
    setActiveBookingId(rawId !== null ? rawId : (id && typeof id === 'object' ? (id.id ?? id.reference ?? null) : id));
  }, []);
  const handleCloseBooking = useCallback(() => {
    setActiveBookingId(null);
    setFinanceOpen(false);
    if (searchParams.get('bookingId')) {
      setSearchParams(prev => { const n = new URLSearchParams(prev); n.delete('bookingId'); return n; }, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const navFromDrawer = useCallback((page, edit, extra) => {
    setActiveBookingId(null);
    setFinanceOpen(false);
    handleNavigate(page, edit, extra);
  }, [handleNavigate]);

  const [serverBookings, setServerBookings] = useState([]);
  useEffect(() => {
    let active = true;
    const load = () => {
      bookingsApi.listBookings({ limit: 100 })
        .then(result => { if (active) setServerBookings((result.items || []).map(bookingsApi.mapRecordToRow)); })
        .catch(() => { if (active) setServerBookings([]); });
    };
    const onUpdate = () => load();
    const onLoaded = event => { if (active && Array.isArray(event.detail)) setServerBookings(event.detail); };
    load();
    window.addEventListener('yar:bookings-updated', onUpdate);
    window.addEventListener('yar:bookings-loaded', onLoaded);
    return () => { active = false; window.removeEventListener('yar:bookings-updated', onUpdate); window.removeEventListener('yar:bookings-loaded', onLoaded); };
  }, []);
  const awaitingBookings = useMemo(() => serverBookings.filter(b => b.status === 'awaiting'), [serverBookings]);
  const activeBooking = activeBookingId ? serverBookings.find(b => String(b.id) === String(activeBookingId) || String(b.rawId) === String(activeBookingId)) : null;
  // The drawer fetches GET /bookings/{id}, which requires the numeric id.
  // Resolve it from the loaded rows first, then by paging past the first 100
  // when only a reference is known; never send the reference itself.
  const [resolvedBookingRawId, setResolvedBookingRawId] = useState(null);
  const [bookingResolveState, setBookingResolveState] = useState('idle'); // idle | searching | not-found
  const knownBookingRawId = bookingRawIdOf(activeBookingId) ?? bookingRawIdOf(activeBooking?.rawId);
  useEffect(() => {
    if (!activeBookingId || knownBookingRawId !== null) {
      setResolvedBookingRawId(null);
      setBookingResolveState('idle');
      return undefined;
    }
    let active = true;
    setBookingResolveState('searching');
    bookingsApi.findBookingRawIdByReference(String(activeBookingId))
      .then(rawId => {
        if (!active) return;
        setResolvedBookingRawId(rawId);
        setBookingResolveState(rawId === null ? 'not-found' : 'idle');
      })
      .catch(() => { if (active) setBookingResolveState('not-found'); });
    return () => { active = false; };
  }, [activeBookingId, knownBookingRawId]);
  const activeBookingRawId = knownBookingRawId ?? resolvedBookingRawId;

  const closeMenu = useCallback(() => setIsMobileMenuOpen(false), []);

  const renderCurrentPage = () => {
    if (!allowed) return <AccessDenied onHome={() => handleNavigate('overview')} />;
    const catalogProps = {
      editId: currentEdit, onEdit: handleCatalogEdit, onBack: handleCatalogBack,
      searchQuery: globalQuery, onSearchChange: setGlobalQuery, onNavigate: handleNavigate,
    };
    switch (currentPage) {
      case 'profile': return <Profile onOpenChangePassword={() => handleNavigate('change-password')} />;
      case 'change-password': return <ChangePasswordPage />;
      case 'inbox': return <InboxPage onNavigate={handleNavigate} externalQuery={globalQuery} />;
      case 'bookings':
        return (
          <BookingsPage
            onOpenBooking={handleOpenBooking}
            onCreateBooking={() => setCreateBookingOpen(true)}
            searchQuery={globalQuery}
            onSearchChange={setGlobalQuery}
            initialBookings={serverBookings}
          />
        );
      case 'hotels': return <HotelsPage {...catalogProps} />;
      case 'packages': return <PackagesPage {...catalogProps} />;
      case 'cars': return <CarsPage {...catalogProps} />;
      case 'transfers': return <TransfersPage />;
      case 'tours': return <ToursPage {...catalogProps} />;
      case 'providers': return <ProvidersPage {...catalogProps} />;
      case 'provider-ops': return <ProviderOpsPage externalQuery={globalQuery} />;
      case 'supplier-credit': return <SupplierCreditPage onOpenBooking={id => { handleNavigate('bookings'); handleOpenBooking(id); }} />;
      case 'reports': return <ReportsPage searchQuery={globalQuery} onSearchChange={setGlobalQuery} onNavigate={handleNavigate} />;
      case 'pricing': return <PricingPage />;
      case 'audience': return <AudiencePage onOpenBooking={handleOpenBooking} />;
      case 'content': return <ContentPage />;
      case 'staff': return <StaffPage onOpenBooking={handleOpenBooking} />;
      case 'airports': return <AirportsPage />;
      case 'payment-instructions': return <PaymentInstructionsPage />;
      case 'promotions': return <PromotionsPage />;
      case 'coupons': return <CouponsPage />;
      case 'room-seasons': return <RoomSeasonsPage />;
      case 'room-availability': return <RoomAvailabilityPage />;
      case 'app-versions': return <AppVersionsPage />;
      // مؤجل مؤقتًا: صفحة «صفحات الموقع» مخفية حتى ربط الموقع العام بصفحات المحتوى؛ أعد تفعيل هذا السطر عند الربط.
      // case 'legacy-content': return <LegacyContentPage />;
      default:
        return <OverviewPage onOpenBooking={handleOpenBooking} onCreateBooking={() => setCreateBookingOpen(true)} onNavigate={handleNavigate} searchQuery={globalQuery} />;
    }
  };

  return (
    <Layout
      currentPage={currentPage}
      onNavigate={handleNavigate}
      searchQuery={globalQuery}
      onSearchChange={setGlobalQuery}
      awaitingCount={awaitingBookings.length}
      bookingsCount={serverBookings.length}
      awaitingBookings={awaitingBookings}
      isMobileMenuOpen={isMobileMenuOpen}
      onToggleMobileMenu={() => setIsMobileMenuOpen(v => !v)}
      onCloseMobileMenu={closeMenu}
      onOpenBooking={handleOpenBooking}
      onSignOut={() => auth.signOut()}
      onOpenProfile={() => handleNavigate('profile')}
    >
      <Suspense fallback={<LoadingState />}>
        {renderCurrentPage()}
      </Suspense>

      {/* Booking detail drawer: switches between details and payment/finance views */}
      <Drawer
        isOpen={Boolean(activeBookingId)}
        onClose={handleCloseBooking}
        eyebrow={financeOpen ? 'تفاصيل الدفع' : 'تفاصيل الحجز'}
        title={activeBooking ? activeBooking.id : String(activeBookingId || '')}
      >
        {activeBookingId && (activeBookingRawId === null ? (
          <div className="ops-note" role="status">
            {bookingResolveState === 'not-found'
              ? 'تعذر العثور على هذا الحجز بالمرجع المذكور، ولا يمكن فتحه بإرسال المرجع إلى الخادم. افتحه من قائمة الحجوزات.'
              : 'جارٍ البحث عن الحجز خارج أول 100 حجز محمّل…'}
          </div>
        ) : financeOpen ? (
          <PaymentDetailsModal
            key={`fin-${activeBookingRawId}`}
            bookingId={activeBookingRawId}
            onBackToBooking={() => setFinanceOpen(false)}
            onNavigate={navFromDrawer}
          />
        ) : (
          <BookingDrawer
            key={`bk-${activeBookingRawId}`}
            bookingId={activeBookingRawId}
            onOpenFinance={() => setFinanceOpen(true)}
            onNavigate={navFromDrawer}
          />
        ))}
      </Drawer>

      <CreateBookingModal
        isOpen={createBookingOpen}
        onClose={() => setCreateBookingOpen(false)}
        onSuccess={newBooking => { setCreateBookingOpen(false); handleOpenBooking(newBooking.id); }}
      />
    </Layout>
  );
}
