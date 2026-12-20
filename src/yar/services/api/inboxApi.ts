/**
 * YAR Odoo 18 Inbox & Communications API client
 * Endpoints:
 * - GET   /api/v1/inbox                           (API 120 | List inbox inquiries)
 * - POST  /api/v1/inbox                           (API 121 | Submit customer inquiry)
 * - POST  /api/v1/inbox/:inquiry_id/reply         (API 122 | Reply to inquiry / internal note)
 * - PATCH /api/v1/inbox/:inquiry_id/status        (API 123 | Update inquiry status)
 * - GET   /api/v1/inbox/:inquiry_id               (API 202 | Inquiry details: read/assigned/followup)
 * - PATCH /api/v1/inbox/:inquiry_id/management    (API 203 | Assign / mark read / follow-up)
 * - GET   /api/v1/staff/options                   (API 090 | Assignable employees)
 * - GET   /api/v1/notifications                  (API 124 | List persistent notifications)
 * - POST  /api/v1/notifications/:id/read          (API 125 | Mark notification as read)
 * - POST  /api/v1/notifications/read-all          (API 204 | Mark all own notifications read)
 * - POST  /api/v1/public/contact                  (API 126 | Send public contact message)
 */

import { getApiBaseUrl, fetchWithAuth, parseApiResponse, withAcceptLanguage } from './authApi';

export interface InquiryReply {
  id?: number | string;
  message_id?: number | string;
  author?: string;
  author_name?: string;
  body?: string;
  content?: string;
  internal?: boolean;
  at?: string;
  created_at?: string;
  [key: string]: unknown;
}

export interface InquiryItem {
  id: number | string;
  reference?: string;
  subject: string;
  message?: string;
  body?: string;
  category?: 'general' | 'bookings' | 'flights' | 'hotels' | 'refund' | 'technical' | 'account' | 'other' | string;
  status: 'new' | 'in_progress' | 'waiting_for_customer' | 'resolved' | 'closed';
  booking_id?: number | null;
  booking_reference?: string | null;
  customer_id?: number | null;
  customer_name?: string;
  name?: string;
  fullName?: string;
  fullNameEn?: string;
  customer_phone?: string;
  phone?: string;
  phoneE164?: string;
  customer_email?: string;
  email?: string;
  created_at?: string;
  createdAt?: string;
  updated_at?: string;
  updatedAt?: string;
  assigned_to?: number | string | null;
  assignedTo?: string | null;
  read?: boolean;
  is_read?: boolean;
  followup_at?: string | null;
  full_name?: string;
  contact_email?: string | null;
  messages?: InquiryReply[];
  replies?: InquiryReply[];
  notes?: InquiryReply[];
  read_by?: string[];
  readBy?: string[];
  activity?: Array<{ id: string; actor: string; action: string; at: string }>;
  restricted?: boolean;
  [key: string]: unknown;
}

export interface SubmitInquiryPayload {
  subject: string;
  message: string;
  category?: string;
  booking_id?: number;
}

export interface SubmitInquiryResponse {
  id: number;
  status: string;
  [key: string]: unknown;
}

export interface ReplyInquiryPayload {
  body: string;
  internal?: boolean;
}

export interface ReplyInquiryResponse {
  message_id: number;
  [key: string]: unknown;
}

export interface UpdateInquiryStatusPayload {
  status: 'new' | 'in_progress' | 'waiting_for_customer' | 'resolved' | 'closed';
}

export interface InquiryManagementPayload {
  assigned_to?: number | null;
  read?: boolean;
  followup_at?: string | null;
}

export interface StaffOption {
  id: number;
  name: string;
  role?: string;
  [key: string]: unknown;
}

export interface UpdateInquiryStatusResponse {
  id: number;
  status: string;
  [key: string]: unknown;
}

export interface NotificationItem {
  id: number | string;
  title?: string;
  message?: string;
  body?: string;
  read?: boolean;
  is_read?: boolean;
  created_at?: string;
  at?: string;
  type?: string;
  [key: string]: unknown;
}

export interface PublicContactPayload {
  full_name?: string;
  name?: string;
  phone: string;
  phone_country_code?: string;
  category?: string;
  subject: string;
  message: string;
  email?: string;
  booking_reference?: string;
}

export interface PublicContactResponse {
  id: number;
  reference?: string;
  status: string;
  [key: string]: unknown;
}

async function handleInboxResponse<T>(res: Response, fallback = 'Operation failed'): Promise<T> {
  return parseApiResponse<T>(res, fallback);
}

let cachedNotifications: { items: NotificationItem[] } | null = null;
let lastNotificationsTime = 0;
let notificationsPromise: Promise<{ items: NotificationItem[] }> | null = null;

export const inboxApi = {
  /**
   * API 120 | List inbox inquiries | قائمة رسائل الدعم
   * GET /api/v1/inbox
   * Access: Admin (JWT) + Booking Employee (JWT) + Customer (JWT)
   */
  async getInquiries(): Promise<{ items: InquiryItem[] }> {
    const baseUrl = getApiBaseUrl();
    const res = await fetchWithAuth(`${baseUrl}/api/v1/inbox`, {
      method: 'GET',
    });
    return await handleInboxResponse<{ items: InquiryItem[] }>(res, 'تعذر جلب رسائل الدعم من الخادم.');
  },

  /**
   * API 121 | Submit customer inquiry | إنشاء تذكرة دعم
   * POST /api/v1/inbox
   * Access: Admin (JWT) + Booking Employee (JWT) + Customer (JWT)
   */
  async submitInquiry(payload: SubmitInquiryPayload): Promise<SubmitInquiryResponse> {
    const baseUrl = getApiBaseUrl();
    // API 121 schema: subject/message/category/booking_id only.
    const body: Record<string, unknown> = { subject: payload.subject, message: payload.message };
    if (payload.category) body.category = payload.category;
    if (payload.booking_id != null) body.booking_id = payload.booking_id;
    const res = await fetchWithAuth(`${baseUrl}/api/v1/inbox`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    return await handleInboxResponse<SubmitInquiryResponse>(res, 'تعذر إرسال تذكرة الدعم إلى الخادم.');
  },

  /**
   * API 122 | Reply to inquiry | الرد على رسالة الدعم
   * POST /api/v1/inbox/{inquiry_id}/reply
   * Access: Admin (JWT) + Booking Employee (JWT) + Customer (JWT)
   */
  async replyToInquiry(inquiryId: number | string, payload: ReplyInquiryPayload): Promise<ReplyInquiryResponse> {
    const baseUrl = getApiBaseUrl();
    const res = await fetchWithAuth(`${baseUrl}/api/v1/inbox/${encodeURIComponent(inquiryId)}/reply`, {
      method: 'POST',
      body: JSON.stringify({ body: payload.body, internal: payload.internal === true }),
    });
    return await handleInboxResponse<ReplyInquiryResponse>(res, 'تعذر إرسال الرد على الرسالة.');
  },

  /**
   * API 123 | Update inquiry status | تغيير حالة طلب الدعم
   * PATCH /api/v1/inbox/{inquiry_id}/status
   * Access: Admin (JWT) + Booking Employee (JWT)
   */
  async updateInquiryStatus(
    inquiryId: number | string,
    status: 'new' | 'in_progress' | 'waiting_for_customer' | 'resolved' | 'closed'
  ): Promise<UpdateInquiryStatusResponse> {
    const baseUrl = getApiBaseUrl();
    const res = await fetchWithAuth(`${baseUrl}/api/v1/inbox/${encodeURIComponent(inquiryId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    return await handleInboxResponse<UpdateInquiryStatusResponse>(res, 'تعذر تحديث حالة تذكرة الدعم.');
  },

  /**
   * API 202 | Read inquiry details (read / assigned_to / followup_at / messages)
   * GET /api/v1/inbox/{inquiry_id}
   */
  async getInquiry(inquiryId: number | string): Promise<InquiryItem> {
    const baseUrl = getApiBaseUrl();
    const res = await fetchWithAuth(`${baseUrl}/api/v1/inbox/${encodeURIComponent(inquiryId)}`, {
      method: 'GET',
    });
    return await handleInboxResponse<InquiryItem>(res, 'تعذر جلب تفاصيل رسالة الدعم من الخادم.');
  },

  /**
   * API 203 | Assign, mark read or schedule follow-up
   * PATCH /api/v1/inbox/{inquiry_id}/management
   * Only the fields present in the payload are changed by the server.
   */
  async updateInquiryManagement(
    inquiryId: number | string,
    payload: InquiryManagementPayload
  ): Promise<InquiryItem> {
    const baseUrl = getApiBaseUrl();
    // API 203 schema: assigned_to/read/followup_at only.
    const body: Record<string, unknown> = {};
    if ('assigned_to' in payload) {
      body.assigned_to = payload.assigned_to == null ? null : Number(payload.assigned_to);
    }
    if ('read' in payload) body.read = payload.read === true;
    if ('followup_at' in payload) body.followup_at = payload.followup_at || null;
    const res = await fetchWithAuth(`${baseUrl}/api/v1/inbox/${encodeURIComponent(inquiryId)}/management`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
    return await handleInboxResponse<InquiryItem>(res, 'تعذر حفظ الإسناد أو حالة القراءة أو المتابعة على الخادم.');
  },

  /**
   * API 090 | List assignable employees
   * GET /api/v1/staff/options
   * Item shape is not fully documented in the collection, so read the id/name
   * defensively and drop entries without a numeric id (assigned_to is integer).
   */
  async getStaffOptions(): Promise<{ items: StaffOption[] }> {
    const baseUrl = getApiBaseUrl();
    const res = await fetchWithAuth(`${baseUrl}/api/v1/staff/options`, {
      method: 'GET',
    });
    const data = await handleInboxResponse<{ items?: Array<Record<string, unknown>> }>(
      res,
      'تعذر جلب قائمة الموظفين المتاحين للإسناد من الخادم.',
    );
    const items = (Array.isArray(data?.items) ? data.items : [])
      .map((item) => {
        const id = Number(item.id ?? item.user_id ?? item.employee_id);
        if (!Number.isInteger(id) || id <= 0) return null;
        const name = String(item.name || item.full_name || item.display_name || item.email || `#${id}`);
        return { ...item, id, name, role: typeof item.role === 'string' ? item.role : undefined } as StaffOption;
      })
      .filter((item): item is StaffOption => item !== null);
    return { items };
  },

  /**
   * API 124 | List persistent notifications | الإشعارات الخاصة بالحساب
   * GET /api/v1/notifications
   * Access: Admin (JWT) + Booking Employee (JWT) + Customer (JWT)
   */
  async getNotifications(force = false): Promise<{ items: NotificationItem[] }> {
    if (!force && cachedNotifications && Date.now() - lastNotificationsTime < 30000) {
      return cachedNotifications;
    }
    if (!force && notificationsPromise) {
      return notificationsPromise;
    }
    const baseUrl = getApiBaseUrl();
    notificationsPromise = (async () => {
      const res = await fetchWithAuth(`${baseUrl}/api/v1/notifications`, {
        method: 'GET',
      });
      const data = await handleInboxResponse<{ items: NotificationItem[] }>(res, 'تعذر جلب إشعارات الحساب من الخادم.');
      cachedNotifications = data;
      lastNotificationsTime = Date.now();
      return data;
    })().finally(() => {
      notificationsPromise = null;
    });
    return notificationsPromise;
  },

  /**
   * API 125 | Mark notification as read | تعيين الإشعار مقروءًا
   * POST /api/v1/notifications/{notification_id}/read
   * Access: Admin (JWT) + Booking Employee (JWT) + Customer (JWT)
   */
  async markNotificationRead(notificationId: number | string): Promise<{ read: boolean }> {
    const baseUrl = getApiBaseUrl();
    const res = await fetchWithAuth(`${baseUrl}/api/v1/notifications/${encodeURIComponent(notificationId)}/read`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    cachedNotifications = null;
    lastNotificationsTime = 0;
    return await handleInboxResponse<{ read: boolean }>(res, 'تعذر تعيين الإشعار كمقروء.');
  },

  /**
   * API 204 | Mark all own notifications read | قراءة جميع الإشعارات
   * POST /api/v1/notifications/read-all
   */
  async markAllNotificationsRead(): Promise<{ updated: number }> {
    const baseUrl = getApiBaseUrl();
    const res = await fetchWithAuth(`${baseUrl}/api/v1/notifications/read-all`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    cachedNotifications = null;
    lastNotificationsTime = 0;
    const data = await handleInboxResponse<{ updated?: number }>(
      res,
      'تعذر تعيين جميع الإشعارات كمقروءة.',
    );
    return { updated: Number(data?.updated || 0) };
  },

  /**
   * API 126 | Send public contact message | إرسال رسالة تواصل عامة
   * POST /api/v1/public/contact
   * Access: Public (Guest)
   */
  async submitPublicContact(payload: PublicContactPayload): Promise<PublicContactResponse> {
    const baseUrl = getApiBaseUrl();
    const res = await fetch(`${baseUrl}/api/v1/public/contact`, {
      method: 'POST',
      headers: withAcceptLanguage({
        'Content-Type': 'application/json',
      }),
      // API 126 schema fields only (additionalProperties: false).
      body: JSON.stringify(
        Object.fromEntries(
          (
            [
              'full_name',
              'name',
              'phone',
              'phone_country_code',
              'category',
              'subject',
              'message',
              'email',
              'booking_reference',
            ] as const
          )
            .filter((key) => payload[key] !== undefined && payload[key] !== '')
            .map((key) => [key, payload[key]]),
        ),
      ),
    });
    return await handleInboxResponse<PublicContactResponse>(res, 'تعذر إرسال رسالة التواصل.');
  },
};

