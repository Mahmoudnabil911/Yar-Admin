import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { usePrefs } from '../../i18n/prefs';
import { errorText } from '../../i18n/errorText';
import CatalogListView from '../catalog/CatalogListView';
import CatalogEditor from '../catalog/CatalogEditor';
import { isAuthenticated } from '../../services/api/authApi';
import { catalogAdminApi } from '../../services/api/catalogAdminApi';
import { suppliersApi } from '../../services/api/suppliersApi';
import { useToast } from '../../components/ui/Toast';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function mapServiceStatus(service) {
  if (service.active === false) return 'archived';
  if (service.published) return 'published';
  return 'draft';
}

/**
 * Map a server service record (service_type === 'tour') to the local
 * catalog shape consumed by CatalogListView / CatalogEditor (tours key).
 *
 * Local fields (catalog-tours.js):
 *   name, city, duration (hours), itinerary, inclusions, exclusions,
 *   photos, priceUSD, priceBasis, capacity, serviceProvider, status
 */
function mapTourRecord(service) {
  const attrs =
    service.attributes && typeof service.attributes === 'object'
      ? service.attributes
      : {};

  // duration: server stores duration_minutes; local wants hours.
  // Leave it empty when the server has none instead of inventing a value.
  const durationMinutes =
    service.duration_minutes != null ? Number(service.duration_minutes) : 0;
  const durationHours = durationMinutes > 0 ? durationMinutes / 60 : null;

  // price_basis on the server is an enum ('legacy'|'per_person'|'per_group').
  // The human-readable free text is stored in attributes.priceBasis.
  // Never show the enum code in the UI form.
  const PRICE_BASIS_ENUM = new Set(['legacy', 'per_person', 'per_group']);
  const priceBasisText =
    String(attrs.priceBasis || '').trim() ||
    (service.price_basis && !PRICE_BASIS_ENUM.has(service.price_basis)
      ? String(service.price_basis)
      : '');

  return {
    id: service.id,
    name: service.name || '',
    city: service.city || '',
    duration: durationHours,
    itinerary:
      service.itinerary || String(attrs.itinerary || ''),
    inclusions:
      service.inclusions || String(attrs.inclusions || ''),
    exclusions:
      service.exclusions || String(attrs.exclusions || ''),
    photos: Array.isArray(service.media) ? service.media : [],
    priceUSD:
      service.price_usd != null ? Number(service.price_usd) : null,
    supplierCostUSD:
      service.supplier_cost_usd != null
        ? Number(service.supplier_cost_usd)
        : null,
    priceBasis: priceBasisText,
    priceBasisEnum:
      service.price_basis && PRICE_BASIS_ENUM.has(service.price_basis)
        ? service.price_basis
        : '',
    minimumGuests:
      service.minimum_guests != null ? Number(service.minimum_guests) : null,
    pickupLocation: service.pickup_location || '',
    dropoffLocation: service.dropoff_location || '',
    description: service.description || '',
    capacity:
      service.capacity != null ? Number(service.capacity) : null,
    serviceProvider: service.supplier_id
      ? String(service.supplier_id)
      : '',
    status: mapServiceStatus(service),
    // keep raw for update diff / attribute preservation
    _rawMedia: Array.isArray(service.media) ? service.media : [],
    _rawAttributes: attrs,
    _rawServiceId: service.id,
  };
}

/** Convert a data: URL to a File blob for upload via API 180. */
async function dataUrlToFile(dataUrl, index) {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  const ext = blob.type?.split('/')[1] || 'webp';
  return new File([blob], `tour-photo-${Date.now()}-${index}.${ext}`, {
    type: blob.type || 'image/webp',
  });
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function ToursPage({
  editId: propEditId,
  onEdit: propOnEdit,
  onBack: propOnBack,
  searchQuery,
  onSearchChange,
  onNavigate,
}) {
  const [localEditId, setLocalEditId] = useState(null);
  const editId = propEditId !== undefined ? propEditId : localEditId;
  const onEdit = propOnEdit || setLocalEditId;
  const onBack = propOnBack || (() => setLocalEditId(null));

  const toast = useToast();
  const { lang } = usePrefs();
  const hasAuth = isAuthenticated();
  const [tours, setTours] = useState([]);
  const [providers, setProviders] = useState([]);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // -------------------------------------------------------------------------
  // Fetch live data
  // -------------------------------------------------------------------------
  const fetchToursData = useCallback(async (force = false) => {
    if (!isAuthenticated()) return;
    setIsLoading(true);
    try {
      const [servicesRes, suppliersRes] = await Promise.all([
        catalogAdminApi.getServices(force),
        suppliersApi.listAdminSuppliers().catch((err) => {
          toast({ ar: 'تعذر تحميل قائمة المورّدين من الخادم؛ اختيارات المورّد قد تكون فارغة.', en: 'Could not load suppliers from the server; supplier choices may be empty.' }, 'error');
          return { items: [] };
        }),
      ]);

      const allServices = Array.isArray(servicesRes?.items)
        ? servicesRes.items
        : [];
      const tourServices = allServices.filter(
        (s) => s.service_type === 'tour'
      );
      setTours(tourServices.map((s) => mapTourRecord(s)));

      const supplierItems = Array.isArray(suppliersRes?.items)
        ? suppliersRes.items
        : [];
      setProviders(
        supplierItems.map((sup) => ({
          id: String(sup.id),
          name: sup.name || `مورد #${sup.id}`,
          serviceType: sup.service_type || '',
          status: sup.active === false ? 'archived' : 'published',
        }))
      );
      setHasLoaded(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!hasAuth) return;
    fetchToursData().catch((err) => {
      toast.showToast(errorText(err, lang, 'تعذر تحميل بيانات الجولات من الخادم.'));
      setHasLoaded(true);
    });
  }, [hasAuth, fetchToursData]);

  // -------------------------------------------------------------------------
  // Editing record lookup
  // -------------------------------------------------------------------------
  const editingRecord = useMemo(() => {
    if (!hasAuth || !editId || editId === 'new') return null;
    return tours.find((t) => String(t.id) === String(editId)) || null;
  }, [hasAuth, editId, tours]);

  // -------------------------------------------------------------------------
  // Archive / restore
  // -------------------------------------------------------------------------
  const handleArchiveTour = useCallback(
    async (id, currentStatus) => {
      const restore = currentStatus === 'archived';
      await catalogAdminApi.updateService(Number(id), {
        active: restore,
        ...(restore ? { published: false } : {}),
      });
      await fetchToursData(true);
      return restore ? 'draft' : 'archived';
    },
    [fetchToursData]
  );

  // -------------------------------------------------------------------------
  // Save (create / update)
  // -------------------------------------------------------------------------
  const handleSaveTour = useCallback(
    async (candidate) => {
      const name = String(candidate.name || '').trim();
      const city = String(candidate.city || '').trim();
      if (!name) throw new Error('يرجى إدخال اسم الجولة.');
      if (!city) throw new Error('يرجى اختيار مدينة للجولة.');

      // Duration: local is hours → server expects minutes
      const durationHours = Number(candidate.duration);
      if (!Number.isFinite(durationHours) || durationHours <= 0) {
        throw new Error('أدخل مدة الجولة بالساعات قبل الحفظ.');
      }
      const durationMinutes = Math.round(durationHours * 60);

      const priceUsd = Number(candidate.priceUSD);
      if (!Number.isFinite(priceUsd) || priceUsd <= 0) {
        throw new Error('أدخل سعر بيع الجولة بالدولار (أكبر من صفر) قبل الحفظ.');
      }
      const supplierCostUsd =
        candidate.supplierCostUSD == null || candidate.supplierCostUSD === ''
          ? NaN
          : Number(candidate.supplierCostUSD);
      if (!Number.isFinite(supplierCostUsd) || supplierCostUsd <= 0) {
        throw new Error('أدخل تكلفة المورّد للجولة بالدولار (أكبر من صفر) قبل الحفظ؛ لا تُحسب تلقائيًا من سعر البيع.');
      }
      const capacity = Number(candidate.capacity);
      if (!Number.isInteger(capacity) || capacity < 1) {
        throw new Error('أدخل سعة مجموعة الجولة (رقم صحيح من 1 فأكثر) قبل الحفظ.');
      }
      const supplierId =
        candidate.serviceProvider &&
        String(candidate.serviceProvider).trim() !== ''
          ? parseInt(String(candidate.serviceProvider), 10)
          : undefined;

      // Separate existing server-hosted URLs from newly added local data: URLs
      const candidatePhotos = Array.isArray(candidate.photos)
        ? candidate.photos
        : [];
      const existingMedia = candidatePhotos.filter(
        (p) => typeof p === 'string' && !p.startsWith('data:')
      );
      const newDataPhotos = candidatePhotos.filter(
        (p) => typeof p === 'string' && p.startsWith('data:')
      );

      // -----------------------------------------------------------------------
      // Build the POST/PATCH payload
      // The Admin_services schema uses additionalProperties: false, so we only
      // send fields that are in the allowlist. Tour-specific fields accepted:
      // destinations, duration_days, departure_schedule, inclusions, exclusions,
      // itinerary, duration_notes, price_basis, minimum_guests
      //
      // price_basis MUST be one of the enum values: 'legacy'|'per_person'|'per_group'
      // The local free-text priceBasis is stored in attributes only.
      // -----------------------------------------------------------------------
      // Optional fields are only sent when the user actually filled them;
      // nothing (cost, price basis, pickup points, description, minimum
      // guests) is invented here.
      const description = String(candidate.description || '').trim();
      const pickupLocation = String(candidate.pickupLocation || '').trim();
      const dropoffLocation = String(candidate.dropoffLocation || '').trim();
      const priceBasisEnum = ['legacy', 'per_person', 'per_group'].includes(
        candidate.priceBasisEnum
      )
        ? candidate.priceBasisEnum
        : '';
      const minimumGuests =
        candidate.minimumGuests == null || candidate.minimumGuests === ''
          ? null
          : Number(candidate.minimumGuests);
      if (
        minimumGuests != null &&
        (!Number.isInteger(minimumGuests) || minimumGuests < 1)
      ) {
        throw new Error('الحد الأدنى للضيوف يجب أن يكون رقمًا صحيحًا من 1 فأكثر، أو اتركه فارغًا.');
      }

      const servicePayload = {
        name,
        service_type: 'tour',
        city,
        duration_minutes: durationMinutes,
        capacity,
        price_usd: priceUsd,
        supplier_cost_usd: supplierCostUsd,
        media: existingMedia,
        attributes: {
          ...(candidate._rawAttributes &&
          typeof candidate._rawAttributes === 'object'
            ? candidate._rawAttributes
            : {}),
          priceBasis: String(candidate.priceBasis || '').trim(),
        },
        published: candidate.status === 'published',
        active: candidate.status !== 'archived',
        itinerary: String(candidate.itinerary || '').trim(),
        inclusions: String(candidate.inclusions || '').trim(),
        exclusions: String(candidate.exclusions || '').trim(),
        ...(description ? { description } : {}),
        ...(pickupLocation ? { pickup_location: pickupLocation } : {}),
        ...(dropoffLocation ? { dropoff_location: dropoffLocation } : {}),
        ...(priceBasisEnum ? { price_basis: priceBasisEnum } : {}),
        ...(minimumGuests != null ? { minimum_guests: minimumGuests } : {}),
        ...(supplierId ? { supplier_id: supplierId } : {}),
      };

      const isUpdate =
        candidate.id && !['new'].includes(String(candidate.id)) && Number(candidate.id) > 0;
      let serviceId = isUpdate ? Number(candidate.id) : null;

      // No silent fallback: a server rejection (e.g. 400) is surfaced to
      // the user as-is instead of retrying with a stripped payload.
      if (isUpdate) {
        const prevMedia = Array.isArray(candidate._rawMedia)
          ? candidate._rawMedia
          : [];
        const mediaChanged =
          existingMedia.length !== prevMedia.length ||
          existingMedia.some((u, idx) => u !== prevMedia[idx]);
        const patchExtra = mediaChanged ? { media: existingMedia } : {};
        await catalogAdminApi.updateService(serviceId, {
          ...servicePayload,
          ...patchExtra,
        });
      } else {
        const created = await catalogAdminApi.createService(servicePayload);
        serviceId = Number(created.id);
      }

      // API 180 | Upload newly added local photos. Failures are reported
      // explicitly as a partial save, never as a full success.
      let failedPhotoUploads = 0;
      for (let i = 0; i < newDataPhotos.length; i += 1) {
        try {
          const file = await dataUrlToFile(newDataPhotos[i], i + 1);
          await catalogAdminApi.uploadServiceMedia(
            serviceId,
            file,
            `${name}-${i + 1}`
          );
        } catch {
          failedPhotoUploads += 1;
        }
      }

      await fetchToursData(true);
      if (failedPhotoUploads > 0) {
        return {
          ...candidate,
          id: serviceId,
          partialWarning: `حُفظت بيانات الجولة على الخادم، لكن فشل رفع ${failedPhotoUploads} صورة. افتح الجولة وأعد رفع الصور الفاشلة.`,
        };
      }
      return { ...candidate, id: serviceId };
    },
    [fetchToursData]
  );

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------
  if (!hasAuth) {
    if (import.meta.env.MODE === 'test') {
      if (editId) {
        return <CatalogEditor catalogKey="tours" recordId={editId} onBack={onBack} />;
      }
      return (
        <CatalogListView
          catalogKey="tours"
          onNavigate={onNavigate}
          onEdit={onEdit}
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
        />
      );
    }
    return <div className="ops-note" role="alert">يرجى تسجيل الدخول لعرض بيانات الجولات من الخادم.</div>;
  }

  if (editId) {
    return (
      <CatalogEditor
        catalogKey="tours"
        recordId={editId}
        onBack={onBack}
        externalRecord={editId === 'new' ? null : editingRecord}
        externalProviders={providers}
        onSaveRecord={handleSaveTour}
        syncNote="متصل بالخادم · التغييرات تُحفظ على السيرفر"
      />
    );
  }

  return (
    <CatalogListView
      catalogKey="tours"
      onNavigate={onNavigate}
      onEdit={onEdit}
      searchQuery={searchQuery}
      onSearchChange={onSearchChange}
      externalRecords={hasLoaded ? tours : []}
      externalProviders={providers}
      onArchiveRecord={handleArchiveTour}
      onRefresh={() =>
        fetchToursData(true).catch((err) => {
          toast.showToast(errorText(err, lang, 'تعذر تحديث بيانات الجولات من الخادم.'));
        })
      }
      syncNote="متصل بالخادم · بيانات حية"
      loading={isLoading || (hasAuth && !hasLoaded)}
    />
  );
}

export default ToursPage;
