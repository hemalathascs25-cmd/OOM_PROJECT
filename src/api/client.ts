import type {
  Application,
  ApplicationStatus,
  CitizenDocument,
  ConsentRequest,
  Department,
  DepartmentId,
  GovernmentService,
  IntegrationLog,
  PortalNotification,
  StandardizedRecord,
  User,
} from '../types';

let authToken: string | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

async function apiFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'GovConnect-SPA',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const res = await fetch(url, { ...options, headers, credentials: 'include' });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data;
}

export interface DemoAccountInfo {
  id: string;
  name: string;
  email: string;
  role: 'citizen' | 'officer';
  departmentId?: DepartmentId;
  departmentName?: string;
  designation?: string;
  defaultPasswordHint: string;
}

export const api = {
  getDemoAccounts: () => apiFetch<{ accounts: DemoAccountInfo[] }>('/api/auth/demo-accounts'),

  getSession: () => apiFetch<{ user: User }>('/api/auth/me'),

  register: (payload: {
    fullName: string;
    email: string;
    mobile: string;
    password: string;
    confirmPassword: string;
  }) =>
    apiFetch<{ message: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (email: string, password: string, role?: 'citizen' | 'officer') =>
    apiFetch<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, role }),
    }),

  logout: () =>
    apiFetch<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),

  getDepartments: () => apiFetch<{ departments: Department[] }>('/api/departments'),

  getServices: (department = 'all', search = '') => {
    const params = new URLSearchParams();
    if (department && department !== 'all') params.set('department', department);
    if (search.trim()) params.set('search', search.trim());
    const qs = params.toString();
    return apiFetch<{ services: GovernmentService[] }>(`/api/services${qs ? `?${qs}` : ''}`);
  },

  getApplications: () => apiFetch<{ applications: Application[] }>('/api/applications'),

  submitApplication: (payload: {
    serviceId: string;
    mobile: string;
    address: string;
    formData: Record<string, string>;
    documents: Array<{
      documentId: string;
      reused: boolean;
      reuseConsentConfirmed?: boolean;
    }>;
    consentIds?: string[];
  }) =>
    apiFetch<{ application: Application }>('/api/applications', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateApplicationStatus: (
    applicationId: string,
    payload: {
      status: Extract<ApplicationStatus, 'Under Verification' | 'Approved' | 'Rejected'>;
      officerNotes?: string;
      rejectionReason?: string;
    }
  ) =>
    apiFetch<{ application: Application }>(
      `/api/officer/applications/${encodeURIComponent(applicationId)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }
    ),

  getOfficerDocument: (docId: string) =>
    apiFetch<{ document: CitizenDocument }>(`/api/officer/documents/${encodeURIComponent(docId)}`),

  getDocuments: () => apiFetch<{ documents: CitizenDocument[] }>('/api/documents'),

  uploadDocument: (payload: {
    name: string;
    documentType: string;
    fileName: string;
    fileSizeKb: number;
    mimeType: string;
    previewSummary?: string;
  }) =>
    apiFetch<{ document: CitizenDocument }>('/api/documents', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getConsents: () => apiFetch<{ consents: ConsentRequest[] }>('/api/consents'),

  requestConsent: (payload: {
    requestingDepartmentId: DepartmentId;
    sourceDepartmentId: Exclude<DepartmentId, 'employment'>;
    requestedFields: string[];
    purpose: string;
    linkedServiceId?: string;
  }) =>
    apiFetch<{ consent: ConsentRequest }>('/api/consents/request', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  respondConsent: (
    consentId: string,
    payload: {
      decision: 'Approved' | 'Rejected';
      autoFetch?: boolean;
      simulateError?: boolean;
    }
  ) =>
    apiFetch<{
      consent: ConsentRequest;
      interopResult: {
        ok: boolean;
        statusCode: number;
        record?: StandardizedRecord;
        log: IntegrationLog;
        error?: string;
      } | null;
    }>(`/api/consents/${encodeURIComponent(consentId)}/respond`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  fetchInteropData: (consentId: string, simulateError = false) =>
    apiFetch<{
      ok: boolean;
      statusCode: number;
      record?: StandardizedRecord;
      log: IntegrationLog;
      error?: string;
    }>('/api/interop/fetch', {
      method: 'POST',
      body: JSON.stringify({ consentId, simulateError }),
    }),

  getInteropLogs: () => apiFetch<{ logs: IntegrationLog[] }>('/api/interop/logs'),

  getNotifications: () => apiFetch<{ notifications: PortalNotification[] }>('/api/notifications'),

  markNotificationRead: (id: string) =>
    apiFetch<{ notification: PortalNotification }>(
      `/api/notifications/${encodeURIComponent(id)}/read`,
      { method: 'POST' }
    ),

  markAllNotificationsRead: () =>
    apiFetch<{ ok: boolean }>('/api/notifications/read-all', { method: 'POST' }),

  askAssistant: (question: string, history: Array<{ role: 'user' | 'model'; text: string }>) =>
    apiFetch<{ answer: string }>('/api/ai/assistant', {
      method: 'POST',
      body: JSON.stringify({ question, history }),
    }),
};
