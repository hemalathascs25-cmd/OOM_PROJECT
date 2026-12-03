import { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  X,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client';
import type {
  Application,
  ApplicationStatus,
  CitizenDocument,
  ConsentRequest,
  IntegrationLog,
  User,
} from '../types';
import {
  ConsentStatusIndicator,
  InteropStatusIndicator,
  StatusIndicator,
  formatDateTime,
  formatShortDate,
} from './PortalUi';

interface OfficerDashboardProps {
  user: User;
  mode: 'queue' | 'interop';
  applications: Application[];
  consents: ConsentRequest[];
  logs: IntegrationLog[];
  onApplicationUpdated: (updated: Application) => void;
}

export function OfficerDashboard({
  user,
  mode,
  applications,
  consents,
  logs,
  onApplicationUpdated,
}: OfficerDashboardProps) {
  const [selectedApp, setSelectedApp] = useState<Application | null>(null);
  const [viewedDoc, setViewedDoc] = useState<CitizenDocument | null>(null);
  const [officerNotes, setOfficerNotes] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [updating, setUpdating] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const deptLabel =
    user.departmentId === 'revenue'
      ? 'Revenue Department'
      : user.departmentId === 'education'
        ? 'Education Department'
        : user.departmentId === 'social_welfare'
          ? 'Social Welfare Department'
          : 'Assigned Department';

  const totalAssigned = applications.length;
  const pendingVerification = applications.filter(
    (a) => a.status === 'Submitted' || a.status === 'Under Verification'
  ).length;
  const approvedCount = applications.filter((a) => a.status === 'Approved').length;
  const rejectedCount = applications.filter((a) => a.status === 'Rejected').length;

  function openApplication(app: Application) {
    setSelectedApp(app);
    setOfficerNotes(app.officerNotes || '');
    setRejectionReason(app.rejectionReason || '');
    setViewedDoc(null);
    setActionError(null);
  }

  async function handleInspectDocument(docId: string) {
    setActionError(null);
    try {
      const res = await api.getOfficerDocument(docId);
      setViewedDoc(res.document);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to load document.');
    }
  }

  async function handleStatusUpdate(
    nextStatus: Extract<ApplicationStatus, 'Under Verification' | 'Approved' | 'Rejected'>
  ) {
    if (!selectedApp) return;
    if (nextStatus === 'Rejected' && !rejectionReason.trim()) {
      setActionError('Please enter a rejection reason before rejecting this application.');
      return;
    }

    setActionError(null);
    setUpdating(true);
    try {
      const res = await api.updateApplicationStatus(selectedApp.id, {
        status: nextStatus,
        officerNotes: officerNotes.trim(),
        rejectionReason: nextStatus === 'Rejected' ? rejectionReason.trim() : undefined,
      });
      onApplicationUpdated(res.application);
      setSelectedApp(res.application);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update status.');
    } finally {
      setUpdating(false);
    }
  }

  if (mode === 'interop') {
    return (
      <div className="space-y-6">
        <header className="bg-white border border-slate-200 rounded-lg p-6">
          <h1 className="text-xl font-bold text-[#0F2942]">
            {deptLabel} — Interoperability & Consent Audit
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Cross-department data exchanges and citizen consent decisions involving {deptLabel}.
          </p>
        </header>

        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-[#0F2942]">Department Consent Records</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-3 px-4">Requesting Dept</th>
                  <th className="py-3 px-4">Source Dept</th>
                  <th className="py-3 px-4">Purpose</th>
                  <th className="py-3 px-4">Consent</th>
                  <th className="py-3 px-4 text-right">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {consents.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-500">
                      No consent records for {deptLabel}.
                    </td>
                  </tr>
                ) : (
                  consents.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-medium text-slate-900">
                        {c.requestingDepartmentName}
                      </td>
                      <td className="py-3 px-4 text-teal-800">{c.sourceDepartmentName}</td>
                      <td className="py-3 px-4 text-slate-600">{c.purpose}</td>
                      <td className="py-3 px-4">
                        <ConsentStatusIndicator status={c.status} />
                      </td>
                      <td className="py-3 px-4 text-right text-slate-500 tabular-nums">
                        {formatDateTime(c.respondedAt || c.createdAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-[#0F2942]">API Integration Audit Log</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-3 px-4">Transaction ID</th>
                  <th className="py-3 px-4">Citizen</th>
                  <th className="py-3 px-4">Exchange</th>
                  <th className="py-3 px-4">Outcome</th>
                  <th className="py-3 px-4 text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-500">
                      No API logs recorded yet.
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono text-slate-700">{log.transactionId}</td>
                      <td className="py-3 px-4 text-slate-900">{log.citizenName}</td>
                      <td className="py-3 px-4 text-slate-700">
                        {log.sourceDepartment} → {log.requestingDepartment}
                      </td>
                      <td className="py-3 px-4">
                        <InteropStatusIndicator status={log.status} />
                      </td>
                      <td className="py-3 px-4 text-right text-slate-500 tabular-nums">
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
    );
  }

  return (
    <div className="space-y-6">
      {/* Department Information */}
      <header className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0F2942]">{deptLabel}</h1>
          <p className="mt-1 text-sm text-slate-600">
            Officer: {user.name} · Review, verify, approve, or reject citizen applications assigned to {deptLabel}.
          </p>
        </div>
      </header>

      {/* Four Summary Cards */}
      <section
        aria-label="Officer Queue Summary"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-600">Total Assigned Applications</div>
          <div className="mt-2 text-2xl font-bold text-[#0F2942] tabular-nums">
            {totalAssigned}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-600">Pending Verification</div>
          <div className="mt-2 text-2xl font-bold text-amber-700 tabular-nums">
            {pendingVerification}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-600">Approved Applications</div>
          <div className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">
            {approvedCount}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-600">Rejected Applications</div>
          <div className="mt-2 text-2xl font-bold text-red-700 tabular-nums">
            {rejectedCount}
          </div>
        </div>
      </section>

      {/* Applications Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-[#0F2942]">
            Department Applications ({applications.length})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="py-3 px-4">Application ID</th>
                <th className="py-3 px-4">Citizen Name</th>
                <th className="py-3 px-4">Service Name</th>
                <th className="py-3 px-4">Submission Date</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {applications.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-slate-500">
                    No applications assigned to {deptLabel}.
                  </td>
                </tr>
              ) : (
                applications.map((app) => (
                  <tr key={app.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-xs font-medium text-[#0F2942] whitespace-nowrap">
                      {app.id}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900">{app.citizenName}</td>
                    <td className="py-3 px-4 text-xs text-slate-700">{app.serviceName}</td>
                    <td className="py-3 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {formatShortDate(app.submittedAt)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusIndicator status={app.status} />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openApplication(app)}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-[#0F2942] hover:bg-[#173a5e] rounded-md cursor-pointer"
                      >
                        View Application
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Officer Review Modal */}
      {selectedApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-base font-semibold text-[#0F2942]">
                  Application Details · {selectedApp.id}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  {selectedApp.serviceName} · Citizen: {selectedApp.citizenName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedApp(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                aria-label="Close application modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              <div className="flex items-center justify-between border border-slate-200 rounded-md p-3.5 bg-slate-50">
                <span className="text-slate-600">Current Status</span>
                <StatusIndicator status={selectedApp.status} />
              </div>

              <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
                <div className="px-4 py-2.5 flex justify-between">
                  <span className="text-slate-500">Mobile</span>
                  <span className="font-mono text-slate-900">{selectedApp.mobile}</span>
                </div>
                <div className="px-4 py-2.5 flex justify-between gap-4">
                  <span className="text-slate-500">Address</span>
                  <span className="text-slate-900 text-right">{selectedApp.address}</span>
                </div>
                {Object.entries(selectedApp.formData).map(([k, v]) => (
                  <div key={k} className="px-4 py-2.5 flex justify-between gap-4">
                    <span className="text-slate-500 capitalize">
                      {k.replace(/([A-Z])/g, ' $1').trim()}
                    </span>
                    <span className="font-medium text-slate-900 text-right">{v}</span>
                  </div>
                ))}
              </div>

              {selectedApp.verifiedInteropData && selectedApp.verifiedInteropData.length > 0 && (
                <div className="border border-teal-200 bg-teal-50/40 rounded-md p-4 space-y-2">
                  <div className="font-semibold text-teal-900">
                    Interoperability Verified Data (Consent Approved)
                  </div>
                  {selectedApp.verifiedInteropData.map((rec, i) => (
                    <div key={i} className="space-y-1.5">
                      <div className="text-slate-600">
                        Source: <span className="font-medium">{rec.sourceDepartmentName}</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {rec.standardizedPayload.attributes.map((attr) => (
                          <div key={attr.key} className="bg-white border border-slate-200 rounded px-2.5 py-1.5">
                            <span className="text-slate-500">{attr.label}: </span>
                            <span className="font-medium text-slate-900">{attr.value}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Documents */}
              <div className="space-y-2">
                <div className="font-semibold text-slate-900">Submitted Documents</div>
                <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
                  {selectedApp.documents.map((doc) => (
                    <div
                      key={doc.documentId}
                      className="px-4 py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-[#0F2942]" />
                        <div>
                          <div className="font-medium text-slate-900">{doc.name}</div>
                          <div className="text-[11px] text-slate-500">{doc.documentType}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleInspectDocument(doc.documentId)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0F2942] bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View Document</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {viewedDoc && (
                <div className="border border-slate-200 bg-slate-50 rounded-md p-3.5 space-y-1">
                  <div className="font-semibold text-[#0F2942]">
                    Document Viewer: {viewedDoc.name}
                  </div>
                  <div className="text-slate-600 font-mono">{viewedDoc.fileName}</div>
                  <div className="text-slate-800 pt-1">{viewedDoc.previewSummary}</div>
                </div>
              )}

              {/* Verification Remarks & Rejection Reason */}
              <div className="space-y-3 pt-2 border-t border-slate-200">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Verification Notes
                  </label>
                  <textarea
                    rows={2}
                    value={officerNotes}
                    onChange={(e) => setOfficerNotes(e.target.value)}
                    placeholder="Add verification notes for citizen record..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Rejection Reason (Required when rejecting)
                  </label>
                  <input
                    type="text"
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="Specify clear reason if application is rejected..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              {actionError && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">
                  {actionError}
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={updating}
                onClick={() => handleStatusUpdate('Under Verification')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md cursor-pointer disabled:opacity-60"
              >
                <Clock className="w-3.5 h-3.5" />
                <span>Verify Application</span>
              </button>
              <button
                type="button"
                disabled={updating}
                onClick={() => handleStatusUpdate('Rejected')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-md cursor-pointer disabled:opacity-60"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>Reject Application</span>
              </button>
              <button
                type="button"
                disabled={updating}
                onClick={() => handleStatusUpdate('Approved')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Approve Application</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
