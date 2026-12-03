import type {
  ConsentRequest,
  DepartmentId,
  IntegrationLog,
  StandardizedRecord,
  User,
} from '../src/types';
import { addNotification, loadDatabase, saveDatabase } from './store';

const ALLOWED_SOURCE_DEPTS = new Set<Exclude<DepartmentId, 'employment'>>([
  'revenue',
  'education',
  'social_welfare',
]);

export function getDepartmentDisplayName(deptId: DepartmentId): string {
  switch (deptId) {
    case 'revenue':
      return 'Revenue Department';
    case 'education':
      return 'Education Department';
    case 'social_welfare':
      return 'Social Welfare Department';
    case 'employment':
      return 'Employment Department';
  }
}

function buildDepartmentPath(
  sourceDept: Exclude<DepartmentId, 'employment'>,
  aadhaarLast4: string,
  simulateError?: boolean
): string {
  const cleanDigits = aadhaarLast4.replace(/[^0-9]/g, '').slice(0, 4) || '0000';
  const query = simulateError ? '?simulateError=true' : '';
  switch (sourceDept) {
    case 'revenue':
      return `/api/mock-depts/revenue/citizen/${cleanDigits}${query}`;
    case 'education':
      return `/api/mock-depts/education/student/${cleanDigits}${query}`;
    case 'social_welfare':
      return `/api/mock-depts/social-welfare/beneficiary/${cleanDigits}${query}`;
  }
}

export function standardizeDepartmentPayload(
  sourceDept: Exclude<DepartmentId, 'employment'>,
  endpointCalled: string,
  rawPayload: Record<string, unknown>,
  latencyMs: number
): StandardizedRecord {
  const retrievedAt = new Date().toISOString();

  if (sourceDept === 'revenue') {
    const incomeVal = Number(rawPayload.annual_income_inr ?? 0);
    const formattedIncome = `INR ${incomeVal.toLocaleString('en-IN')}`;
    const district = `${String(rawPayload.residence_district ?? 'N/A')}, ${String(rawPayload.residence_state ?? '')}`.trim();

    return {
      sourceDepartment: 'revenue',
      sourceDepartmentName: 'Revenue Department',
      endpointCalled,
      retrievedAt,
      latencyMs,
      rawFormatLabel: 'Revenue Legacy Snake-Case JSON',
      rawPayload,
      standardizedPayload: {
        citizenName: String(rawPayload.rev_full_name ?? 'Unknown'),
        departmentSource: 'Revenue Department',
        verificationStatus: 'Verified',
        attributes: [
          {
            key: 'annualIncome',
            label: 'Verified Annual Income',
            value: formattedIncome,
            originalKey: 'annual_income_inr',
          },
          {
            key: 'casteCategory',
            label: 'Caste / Category',
            value: String(rawPayload.caste_category ?? 'N/A'),
            originalKey: 'caste_category',
          },
          {
            key: 'district',
            label: 'Verified Residence District',
            value: district,
            originalKey: 'residence_district',
          },
          {
            key: 'domicileYears',
            label: 'Domicile Duration',
            value: `${String(rawPayload.domicile_years ?? 0)} Years`,
            originalKey: 'domicile_years',
          },
          {
            key: 'revenueCircle',
            label: 'Revenue Circle',
            value: String(rawPayload.revenue_circle ?? 'N/A'),
            originalKey: 'revenue_circle',
          },
        ],
      },
    };
  }

  if (sourceDept === 'education') {
    const profile = (rawPayload.studentProfile ?? {}) as Record<string, unknown>;
    return {
      sourceDepartment: 'education',
      sourceDepartmentName: 'Education Department',
      endpointCalled,
      retrievedAt,
      latencyMs,
      rawFormatLabel: 'Education Nested Academic JSON',
      rawPayload,
      standardizedPayload: {
        citizenName: String(profile.name ?? 'Unknown'),
        departmentSource: 'Education Department',
        verificationStatus: String(rawPayload.verificationStatus ?? 'VERIFIED'),
        attributes: [
          {
            key: 'institution',
            label: 'Institution Name',
            value: String(profile.institution ?? 'N/A'),
            originalKey: 'studentProfile.institution',
          },
          {
            key: 'course',
            label: 'Course / Program',
            value: String(profile.course ?? 'N/A'),
            originalKey: 'studentProfile.course',
          },
          {
            key: 'enrollmentId',
            label: 'Enrollment / Roll ID',
            value: String(profile.enrollmentId ?? 'N/A'),
            originalKey: 'studentProfile.enrollmentId',
          },
          {
            key: 'academicYear',
            label: 'Academic Year',
            value: String(profile.academicYear ?? 'N/A'),
            originalKey: 'studentProfile.academicYear',
          },
          {
            key: 'percentage',
            label: 'Academic Standing',
            value: String(profile.percentage ?? 'N/A'),
            originalKey: 'studentProfile.percentage',
          },
        ],
      },
    };
  }

  return {
    sourceDepartment: 'social_welfare',
    sourceDepartmentName: 'Social Welfare Department',
    endpointCalled,
    retrievedAt,
    latencyMs,
    rawFormatLabel: 'Social Welfare Flat Registry JSON',
    rawPayload,
    standardizedPayload: {
      citizenName: String(rawPayload.applicantName ?? 'Unknown'),
      departmentSource: 'Social Welfare Department',
      verificationStatus: String(rawPayload.bplStatus ?? 'Verified'),
      attributes: [
        {
          key: 'beneficiaryCode',
          label: 'Beneficiary Registry Code',
          value: String(rawPayload.beneficiaryCode ?? 'N/A'),
          originalKey: 'beneficiaryCode',
        },
        {
          key: 'familyCategory',
          label: 'Household Category',
          value: String(rawPayload.familyCategory ?? 'N/A'),
          originalKey: 'familyCategory',
        },
        {
          key: 'rationCardType',
          label: 'Ration Card Type',
          value: String(rawPayload.rationCardType ?? 'N/A'),
          originalKey: 'rationCardType',
        },
        {
          key: 'bplStatus',
          label: 'BPL / Priority Status',
          value: String(rawPayload.bplStatus ?? 'N/A'),
          originalKey: 'bplStatus',
        },
        {
          key: 'bankLinked',
          label: 'DBT Bank Link Status',
          value: String(rawPayload.bankLinked ?? 'N/A'),
          originalKey: 'bankLinked',
        },
      ],
    },
  };
}

export async function executeInteroperabilityFetch(params: {
  port: number;
  citizen: User;
  consentRequest: ConsentRequest;
  simulateError?: boolean;
}): Promise<{
  ok: boolean;
  statusCode: number;
  record?: StandardizedRecord;
  log: IntegrationLog;
  error?: string;
}> {
  const { port, citizen, consentRequest, simulateError } = params;
  const db = loadDatabase();
  const sourceDept = consentRequest.sourceDepartmentId;

  if (!ALLOWED_SOURCE_DEPTS.has(sourceDept)) {
    throw new Error('Unsupported source department for interoperability fetch.');
  }

  const endpointPath = buildDepartmentPath(sourceDept, citizen.aadhaarLast4, simulateError);
  const transactionId = `TXN-INTEROP-${Math.floor(10000 + Math.random() * 89999)}`;

  // Enforce Consent Gate strictly before calling department endpoint
  if (consentRequest.status !== 'Approved') {
    const blockedLog: IntegrationLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      transactionId,
      timestamp: new Date().toISOString(),
      citizenId: citizen.id,
      citizenName: citizen.name,
      requestingDepartment: consentRequest.requestingDepartmentName,
      sourceDepartment: consentRequest.sourceDepartmentName,
      endpoint: endpointPath.split('?')[0],
      consentId: consentRequest.id,
      consentStatus: consentRequest.status,
      status: 'BLOCKED_NO_CONSENT',
      latencyMs: 0,
      summary: `Blocked data fetch from ${consentRequest.sourceDepartmentName}: citizen consent is ${consentRequest.status}.`,
      errorMessage: 'Citizen consent is required before retrieving inter-departmental data.',
    };
    db.integrationLogs.unshift(blockedLog);
    saveDatabase(db);
    return {
      ok: false,
      statusCode: 403,
      log: blockedLog,
      error: blockedLog.errorMessage,
    };
  }

  const startedAt = Date.now();
  try {
    const response = await fetch(`http://127.0.0.1:${port}${endpointPath}`, {
      headers: {
        'X-GovConnect-Gateway': 'GovConnect-Interop-Layer',
        'X-Consent-Id': consentRequest.id,
      },
    });
    const latencyMs = Math.max(12, Date.now() - startedAt);
    const payload = (await response.json()) as Record<string, unknown>;

    if (!response.ok) {
      const errorMsg =
        typeof payload.error === 'string'
          ? payload.error
          : `${consentRequest.sourceDepartmentName} API returned HTTP ${response.status}`;

      const failedLog: IntegrationLog = {
        id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        transactionId,
        timestamp: new Date().toISOString(),
        citizenId: citizen.id,
        citizenName: citizen.name,
        requestingDepartment: consentRequest.requestingDepartmentName,
        sourceDepartment: consentRequest.sourceDepartmentName,
        endpoint: endpointPath.split('?')[0],
        consentId: consentRequest.id,
        consentStatus: consentRequest.status,
        status: 'FAILED',
        latencyMs,
        summary: `Integration call to ${consentRequest.sourceDepartmentName} failed (HTTP ${response.status}).`,
        errorMessage: errorMsg,
      };
      db.integrationLogs.unshift(failedLog);
      saveDatabase(db);
      return {
        ok: false,
        statusCode: response.status,
        log: failedLog,
        error: errorMsg,
      };
    }

    const standardized = standardizeDepartmentPayload(
      sourceDept,
      endpointPath.split('?')[0],
      payload,
      latencyMs
    );

    const consentTarget = db.consentRequests.find((c) => c.id === consentRequest.id);
    if (consentTarget) {
      consentTarget.retrievedRecord = standardized;
    }

    const successLog: IntegrationLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      transactionId,
      timestamp: new Date().toISOString(),
      citizenId: citizen.id,
      citizenName: citizen.name,
      requestingDepartment: consentRequest.requestingDepartmentName,
      sourceDepartment: consentRequest.sourceDepartmentName,
      endpoint: endpointPath.split('?')[0],
      consentId: consentRequest.id,
      consentStatus: consentRequest.status,
      status: 'SUCCESS',
      latencyMs,
      summary: `Fetched and standardized ${standardized.standardizedPayload.attributes.length} citizen attributes from ${consentRequest.sourceDepartmentName}.`,
    };
    db.integrationLogs.unshift(successLog);

    addNotification(db, {
      userId: citizen.id,
      title: `Data Shared: ${consentRequest.sourceDepartmentName}`,
      message: `${consentRequest.requestingDepartmentName} retrieved standardized records with your approved consent (${transactionId}).`,
      category: 'interoperability',
      relatedId: consentRequest.id,
    });

    saveDatabase(db);

    return {
      ok: true,
      statusCode: 200,
      record: standardized,
      log: successLog,
    };
  } catch (err) {
    const latencyMs = Math.max(12, Date.now() - startedAt);
    const errorMsg = err instanceof Error ? err.message : 'Upstream department connection failure';
    const failedLog: IntegrationLog = {
      id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      transactionId,
      timestamp: new Date().toISOString(),
      citizenId: citizen.id,
      citizenName: citizen.name,
      requestingDepartment: consentRequest.requestingDepartmentName,
      sourceDepartment: consentRequest.sourceDepartmentName,
      endpoint: endpointPath.split('?')[0],
      consentId: consentRequest.id,
      consentStatus: consentRequest.status,
      status: 'FAILED',
      latencyMs,
      summary: `Connection error contacting ${consentRequest.sourceDepartmentName}.`,
      errorMessage: errorMsg,
    };
    db.integrationLogs.unshift(failedLog);
    saveDatabase(db);
    return {
      ok: false,
      statusCode: 502,
      log: failedLog,
      error: errorMsg,
    };
  }
}
