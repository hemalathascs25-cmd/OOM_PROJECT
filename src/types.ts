export type UserRole = 'citizen' | 'officer';

export type DepartmentId =
  | 'revenue'
  | 'education'
  | 'social_welfare'
  | 'employment';

export interface Department {
  id: DepartmentId;
  name: string;
  shortCode: string;
  description: string;
  apiEndpoint: string;
  supportsInterop: boolean;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  departmentId?: DepartmentId;
  designation?: string;
  mobile: string;
  address: string;
  district: string;
  state: string;
  aadhaarLast4: string;
  dob?: string;
  isDemo: boolean;
}

export interface StoredUser extends User {
  passwordHash: string;
}

export interface ServiceFormField {
  key: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'textarea';
  required: boolean;
  placeholder?: string;
  options?: string[];
  interopFieldKey?: string;
}

export interface InteropRecommendation {
  sourceDepartment: Exclude<DepartmentId, 'employment'>;
  purpose: string;
  requestedFields: string[];
}

export interface GovernmentService {
  id: string;
  name: string;
  departmentId: DepartmentId;
  departmentName: string;
  shortDescription: string;
  eligibility: string[];
  requiredDocuments: string[];
  processingTime: string;
  formFields: ServiceFormField[];
  interopRecommendation?: InteropRecommendation;
}

export type ApplicationStatus =
  | 'Submitted'
  | 'Under Verification'
  | 'Approved'
  | 'Rejected';

export interface AttachedDocumentRef {
  documentId: string;
  name: string;
  documentType: string;
  reused: boolean;
  reuseConsentConfirmed?: boolean;
}

export interface StandardizedRecord {
  sourceDepartment: DepartmentId;
  sourceDepartmentName: string;
  endpointCalled: string;
  retrievedAt: string;
  latencyMs: number;
  rawFormatLabel: string;
  rawPayload: Record<string, unknown>;
  standardizedPayload: {
    citizenName: string;
    departmentSource: string;
    verificationStatus: string;
    attributes: Array<{
      key: string;
      label: string;
      value: string;
      originalKey: string;
    }>;
  };
}

export interface Application {
  id: string;
  citizenId: string;
  citizenName: string;
  serviceId: string;
  serviceName: string;
  departmentId: DepartmentId;
  departmentName: string;
  submittedAt: string;
  updatedAt: string;
  status: ApplicationStatus;
  mobile: string;
  address: string;
  formData: Record<string, string>;
  documents: AttachedDocumentRef[];
  verifiedInteropData?: StandardizedRecord[];
  consentIds?: string[];
  officerNotes?: string;
  rejectionReason?: string;
  reviewedBy?: string;
  timeline: Array<{
    step: 'Application Submitted' | 'Department Verification' | 'Processing' | 'Final Decision';
    completed: boolean;
    active: boolean;
    timestamp?: string;
    note?: string;
  }>;
}

export interface CitizenDocument {
  id: string;
  citizenId: string;
  name: string;
  documentType: string;
  fileName: string;
  fileSizeKb: number;
  mimeType: string;
  uploadedAt: string;
  previewSummary: string;
  verifiedSource?: string;
  isDemo: boolean;
}

export type ConsentStatus = 'Pending' | 'Approved' | 'Rejected';

export interface ConsentRequest {
  id: string;
  citizenId: string;
  requestingDepartmentId: DepartmentId;
  requestingDepartmentName: string;
  sourceDepartmentId: Exclude<DepartmentId, 'employment'>;
  sourceDepartmentName: string;
  requestedFields: string[];
  purpose: string;
  status: ConsentStatus;
  createdAt: string;
  respondedAt?: string;
  linkedServiceId?: string;
  retrievedRecord?: StandardizedRecord;
}

export type IntegrationLogStatus = 'SUCCESS' | 'FAILED' | 'BLOCKED_NO_CONSENT';

export interface IntegrationLog {
  id: string;
  transactionId: string;
  timestamp: string;
  citizenId: string;
  citizenName: string;
  requestingDepartment: string;
  sourceDepartment: string;
  endpoint: string;
  consentId?: string;
  consentStatus: ConsentStatus;
  status: IntegrationLogStatus;
  latencyMs: number;
  summary: string;
  errorMessage?: string;
}

export interface PortalNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  category: 'application' | 'consent' | 'interoperability';
  createdAt: string;
  read: boolean;
  relatedId?: string;
}

export interface PortalDatabase {
  users: StoredUser[];
  departments: Department[];
  services: GovernmentService[];
  applications: Application[];
  documents: CitizenDocument[];
  consentRequests: ConsentRequest[];
  integrationLogs: IntegrationLog[];
  notifications: PortalNotification[];
  mockDepartmentRecords: {
    revenue: Record<string, Record<string, unknown>>;
    education: Record<string, Record<string, unknown>>;
    social_welfare: Record<string, Record<string, unknown>>;
  };
}
