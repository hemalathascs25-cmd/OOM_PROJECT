import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import type {
  ConsentRequest,
  DepartmentId,
  IntegrationLog,
  StandardizedRecord,
} from '../types';
import {
  ConsentStatusIndicator,
  InteropStatusIndicator,
  formatDateTime,
} from './PortalUi';

interface InteropHubModalProps {
  open: boolean;
  onClose: () => void;
  consents: ConsentRequest[];
  logs: IntegrationLog[];
  onRefreshData: () => Promise<void>;
}

const REQUESTING_DEPTS: Array<{ id: DepartmentId; label: string }> = [
  { id: 'education', label: 'Education Department' },
  { id: 'social_welfare', label: 'Social Welfare Department' },
  { id: 'revenue', label: 'Revenue Department' },
  { id: 'employment', label: 'Employment Department' },
];

const SOURCE_DEPTS: Array<{
  id: Exclude<DepartmentId, 'employment'>;
  label: string;
  defaultFields: string[];
}> = [
  {
    id: 'revenue',
    label: 'Revenue Department',
    defaultFields: ['Verified Annual Income', 'Caste Category', 'Revenue Circle'],
  },
  {
    id: 'education',
    label: 'Education Department',
    defaultFields: ['Institution Name', 'Enrollment ID', 'Academic Standing'],
  },
  {
    id: 'social_welfare',
    label: 'Social Welfare Department',
    defaultFields: ['Beneficiary Registry Code', 'Ration Card Type', 'BPL Status'],
  },
];

export function InteropHubModal({
  open,
  onClose,
  consents,
  logs,
  onRefreshData,
}: InteropHubModalProps) {
  const [reqDept, setReqDept] = useState<DepartmentId>('education');
  const [srcDept, setSrcDept] = useState<Exclude<DepartmentId, 'employment'>>('revenue');
  const [purpose, setPurpose] = useState(
    'Verify citizen eligibility across departments via unified interoperability layer.'
  );
  const [simulateError, setSimulateError] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [activeRecord, setActiveRecord] = useState<StandardizedRecord | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  if (!open) return null;

  const pendingConsents = consents.filter((c) => c.status === 'Pending');
  const sourceMeta = SOURCE_DEPTS.find((d) => d.id === srcDept) ?? SOURCE_DEPTS[0];

  async function handleCreateRequest() {
    setFeedback(null);
    setCreating(true);
    try {
      await api.requestConsent({
        requestingDepartmentId: reqDept,
        sourceDepartmentId: srcDept,
        requestedFields: sourceMeta.defaultFields,
        purpose: purpose.trim() || 'Cross-department verification request.',
      });
      await onRefreshData();
      setFeedback({
        type: 'success',
        text: 'Consent request created. Approve or reject it below before any data is retrieved.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to create consent request.',
      });
    } finally {
      setCreating(false);
    }
  }

  async function handleRespond(consentId: string, decision: 'Approved' | 'Rejected') {
    setFeedback(null);
    setBusyId(consentId);
    try {
      const res = await api.respondConsent(consentId, {
        decision,
        autoFetch: decision === 'Approved',
        simulateError,
      });
      await onRefreshData();

      if (decision === 'Rejected') {
        setActiveRecord(null);
        setFeedback({
          type: 'error',
          text: 'Consent rejected. Department data retrieval was blocked and logged in the audit trail.',
        });
      } else if (res.interopResult?.ok && res.interopResult.record) {
        setActiveRecord(res.interopResult.record);
        setFeedback({
          type: 'success',
          text: `Consent approved and standardized data retrieved from ${res.interopResult.record.sourceDepartmentName}.`,
        });
      } else if (res.interopResult && !res.interopResult.ok) {
        setActiveRecord(null);
        setFeedback({
          type: 'error',
          text: res.interopResult.error || 'Department API failed to respond.',
        });
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Consent response failed.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleRetryFetch(consent: ConsentRequest) {
    setFeedback(null);
    setBusyId(consent.id);
    try {
      const res = await api.fetchInteropData(consent.id, simulateError);
      await onRefreshData();
      if (res.ok && res.record) {
        setActiveRecord(res.record);
        setFeedback({
          type: 'success',
          text: `Standardized record fetched from ${res.record.sourceDepartmentName} (${res.log.latencyMs}ms).`,
        });
      }
    } catch (err) {
      await onRefreshData();
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Department API fetch failed.',
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-3">
            <ArrowRightLeft className="w-5 h-5 text-[#0F2942]" />
            <div>
              <h2 className="text-base font-semibold text-[#0F2942]">
                Interoperability Gateway & Consent Center (Demo)
              </h2>
              <p className="text-xs text-slate-600">
                Simulate cross-department API calls, consent approval/rejection, and schema standardization.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
            aria-label="Close Interoperability Hub"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {feedback && (
            <div
              role="status"
              className={`px-4 py-3 rounded-md border text-sm flex items-start gap-2.5 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* 1. Initiate Cross-Department Data Request */}
          <section className="border border-slate-200 rounded-lg p-5 bg-slate-50">
            <h3 className="text-sm font-semibold text-[#0F2942]">
              1. Simulate Cross-Department Integration Request
            </h3>
            <p className="text-xs text-slate-600 mt-1">
              Creates a consent request between two department systems. Data is only retrieved after explicit citizen consent.
            </p>

            <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Requesting Department
                </label>
                <select
                  value={reqDept}
                  onChange={(e) => setReqDept(e.target.value as DepartmentId)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                >
                  {REQUESTING_DEPTS.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Source Department API
                </label>
                <select
                  value={srcDept}
                  onChange={(e) =>
                    setSrcDept(e.target.value as Exclude<DepartmentId, 'employment'>)
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                >
                  {SOURCE_DEPTS.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Requested Fields
                </label>
                <div className="px-3 py-2 text-xs text-slate-700 bg-white border border-slate-200 rounded-md truncate">
                  {sourceMeta.defaultFields.join(', ')}
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <input
                type="text"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                className="flex-1 px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                placeholder="Reason for requesting citizen record"
              />
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={simulateError}
                  onChange={(e) => setSimulateError(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>Simulate API 503 Error</span>
              </label>
              <button
                type="button"
                disabled={creating}
                onClick={handleCreateRequest}
                className="px-4 py-2 text-xs font-medium text-white bg-[#0F2942] hover:bg-[#173a5e] rounded-md whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {creating ? 'Creating...' : 'Create Consent Request'}
              </button>
            </div>
          </section>

          {/* 2. Consent Requests */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0F2942]">
                2. Citizen Consent Queue ({pendingConsents.length} pending)
              </h3>
            </div>

            {consents.length === 0 ? (
              <div className="border border-slate-200 rounded-lg p-5 text-sm text-slate-500">
                No consent requests recorded yet.
              </div>
            ) : (
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-200 bg-white">
                {consents.map((consent) => (
                  <div
                    key={consent.id}
                    className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-slate-900">
                          {consent.requestingDepartmentName}
                        </span>
                        <span className="text-slate-400">requests from</span>
                        <span className="font-semibold text-teal-800">
                          {consent.sourceDepartmentName}
                        </span>
                        <span className="text-slate-300">·</span>
                        <ConsentStatusIndicator status={consent.status} />
                      </div>
                      <p className="text-xs text-slate-700">{consent.purpose}</p>
                      <div className="text-xs text-slate-500">
                        Fields: {consent.requestedFields.join(', ')}{' '}
                        <span className="text-slate-300">·</span>{' '}
                        <span className="tabular-nums">{formatDateTime(consent.createdAt)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {consent.status === 'Pending' && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === consent.id}
                            onClick={() => handleRespond(consent.id, 'Approved')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md cursor-pointer disabled:opacity-60"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Approve & Fetch</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyId === consent.id}
                            onClick={() => handleRespond(consent.id, 'Rejected')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-md cursor-pointer disabled:opacity-60"
                          >
                            <ShieldAlert className="w-3.5 h-3.5" />
                            <span>Reject</span>
                          </button>
                        </>
                      )}

                      {consent.status === 'Approved' && (
                        <button
                          type="button"
                          disabled={busyId === consent.id}
                          onClick={() =>
                            consent.retrievedRecord
                              ? setActiveRecord(consent.retrievedRecord)
                              : handleRetryFetch(consent)
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2942] bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>
                            {consent.retrievedRecord ? 'View Standardized Data' : 'Fetch Now'}
                          </span>
                        </button>
                      )}

                      {consent.status === 'Approved' && (
                        <button
                          type="button"
                          disabled={busyId === consent.id}
                          onClick={() => handleRetryFetch(consent)}
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md cursor-pointer"
                        >
                          Re-fetch API
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 3. Raw vs Standardized Data Comparison */}
          {activeRecord && (
            <section className="border border-slate-200 rounded-lg p-5 bg-white space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#0F2942]">
                    3. Data Standardization Output ({activeRecord.sourceDepartmentName})
                  </h3>
                  <p className="text-xs text-slate-600 font-mono mt-0.5">
                    Endpoint: {activeRecord.endpointCalled} · Latency: {activeRecord.latencyMs}ms
                  </p>
                </div>
                <span className="text-xs font-medium text-teal-800">
                  {activeRecord.rawFormatLabel} → GovConnect Unified Schema
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div>
                  <div className="text-xs font-semibold text-slate-700 mb-2">
                    Department Native Payload (Raw)
                  </div>
                  <pre className="p-3 bg-slate-900 text-slate-100 rounded-md text-xs font-mono overflow-x-auto max-h-60">
                    {JSON.stringify(activeRecord.rawPayload, null, 2)}
                  </pre>
                </div>
                <div>
                  <div className="text-xs font-semibold text-slate-700 mb-2">
                    GovConnect Standardized Citizen Record
                  </div>
                  <div className="border border-slate-200 rounded-md divide-y divide-slate-100 bg-slate-50">
                    {activeRecord.standardizedPayload.attributes.map((attr) => (
                      <div
                        key={attr.key}
                        className="px-3 py-2 flex items-center justify-between gap-3 text-xs"
                      >
                        <span className="text-slate-600">{attr.label}</span>
                        <span className="font-medium text-slate-900 text-right">
                          {attr.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* 4. Integration & Consent Audit Log */}
          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-[#0F2942]">
              4. Interoperability & Consent Audit Log
            </h3>
            <div className="border border-slate-200 rounded-lg overflow-x-auto bg-white">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                    <th className="py-2.5 px-3">Transaction ID</th>
                    <th className="py-2.5 px-3">Flow</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Summary</th>
                    <th className="py-2.5 px-3 text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {logs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-500">
                        No interoperability transactions recorded yet.
                      </td>
                    </tr>
                  ) : (
                    logs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                          {log.transactionId}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                          {log.sourceDepartment} → {log.requestingDepartment}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <InteropStatusIndicator status={log.status} />
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 max-w-sm">
                          {log.summary}
                          {log.errorMessage && (
                            <div className="text-red-700 mt-0.5">{log.errorMessage}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-500 tabular-nums whitespace-nowrap">
                          {formatDateTime(log.timestamp)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
