import { CheckCircle2, Clock, FileText, X, XCircle } from 'lucide-react';
import type { Application } from '../types';
import { StatusIndicator, formatDateTime, formatShortDate } from './PortalUi';

interface ApplicationDetailModalProps {
  application: Application | null;
  onClose: () => void;
}

export function ApplicationDetailModal({
  application,
  onClose,
}: ApplicationDetailModalProps) {
  if (!application) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-semibold text-[#0F2942]">
                {application.serviceName}
              </h2>
              <span className="text-slate-300">·</span>
              <span className="font-mono text-xs font-medium text-slate-700">
                {application.id}
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              {application.departmentName} · Submitted {formatShortDate(application.submittedAt)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
            aria-label="Close application details"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border border-slate-200 rounded-lg p-4 bg-slate-50">
            <div>
              <div className="text-xs text-slate-500">Current Application Status</div>
              <div className="mt-1">
                <StatusIndicator status={application.status} />
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-500">Last Updated</div>
              <div className="text-xs font-medium text-slate-800 tabular-nums mt-1">
                {formatDateTime(application.updatedAt)}
              </div>
            </div>
          </div>

          {application.status === 'Rejected' && application.rejectionReason && (
            <div className="border border-red-200 bg-red-50 rounded-lg p-4 text-sm text-red-800">
              <div className="font-semibold text-xs uppercase tracking-wide text-red-900">
                Rejection Reason
              </div>
              <p className="mt-1 text-xs leading-relaxed">{application.rejectionReason}</p>
            </div>
          )}

          {application.officerNotes && (
            <div className="border border-slate-200 bg-slate-50 rounded-lg p-4 text-xs text-slate-700">
              <div className="font-semibold text-slate-900">Department Officer Remarks</div>
              <p className="mt-1">{application.officerNotes}</p>
              {application.reviewedBy && (
                <p className="mt-1 text-slate-500">Reviewed by: {application.reviewedBy}</p>
              )}
            </div>
          )}

          {/* 4-Step Verification Timeline */}
          <section>
            <h3 className="text-sm font-semibold text-[#0F2942] mb-3">
              Verification Progress Timeline
            </h3>
            <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
              {application.timeline.map((step, idx) => {
                const isRejectedFinal =
                  step.step === 'Final Decision' && application.status === 'Rejected';
                return (
                  <div key={step.step} className="p-3.5 flex items-start gap-3">
                    <div className="mt-0.5 shrink-0">
                      {isRejectedFinal ? (
                        <XCircle className="w-4 h-4 text-red-600" />
                      ) : step.completed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <Clock className="w-4 h-4 text-slate-400" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`text-xs font-semibold ${
                            step.completed || step.active ? 'text-slate-900' : 'text-slate-500'
                          }`}
                        >
                          {idx + 1}. {step.step}
                        </span>
                        {step.timestamp && (
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            {formatDateTime(step.timestamp)}
                          </span>
                        )}
                      </div>
                      {step.note && (
                        <p className="text-xs text-slate-600 mt-0.5">{step.note}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Applicant & Service Form Data */}
          <section>
            <h3 className="text-sm font-semibold text-[#0F2942] mb-3">
              Submitted Application Details
            </h3>
            <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
              <div className="px-4 py-2.5 flex justify-between gap-4">
                <span className="text-slate-500">Applicant Name</span>
                <span className="font-medium text-slate-900">{application.citizenName}</span>
              </div>
              <div className="px-4 py-2.5 flex justify-between gap-4">
                <span className="text-slate-500">Mobile Number</span>
                <span className="font-mono text-slate-900">{application.mobile}</span>
              </div>
              <div className="px-4 py-2.5 flex justify-between gap-4">
                <span className="text-slate-500">Address</span>
                <span className="text-slate-900 text-right">{application.address}</span>
              </div>
              {Object.entries(application.formData).map(([key, value]) => (
                <div key={key} className="px-4 py-2.5 flex justify-between gap-4">
                  <span className="text-slate-500 capitalize">
                    {key.replace(/([A-Z])/g, ' $1').trim()}
                  </span>
                  <span className="font-medium text-slate-900 text-right">{value || '—'}</span>
                </div>
              ))}
            </div>
          </section>

          {/* Attached Documents */}
          <section>
            <h3 className="text-sm font-semibold text-[#0F2942] mb-3">
              Submitted Documents ({application.documents.length})
            </h3>
            <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
              {application.documents.map((doc) => (
                <div
                  key={doc.documentId}
                  className="px-4 py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <FileText className="w-4 h-4 text-[#0F2942] shrink-0" />
                    <div>
                      <div className="font-medium text-slate-900">{doc.name}</div>
                      <div className="text-slate-500">{doc.documentType}</div>
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-600">
                    {doc.reused ? 'Reused with Citizen Consent' : 'Direct Upload'}
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Verified Interoperability Records */}
          {application.verifiedInteropData && application.verifiedInteropData.length > 0 && (
            <section>
              <h3 className="text-sm font-semibold text-[#0F2942] mb-3">
                Verified Inter-Departmental Records
              </h3>
              <div className="space-y-3">
                {application.verifiedInteropData.map((record, i) => (
                  <div
                    key={`${record.sourceDepartment}-${i}`}
                    className="border border-teal-200 bg-teal-50/40 rounded-lg p-4 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-teal-900">
                        Source: {record.sourceDepartmentName}
                      </span>
                      <span className="font-mono text-slate-500">
                        {formatDateTime(record.retrievedAt)}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {record.standardizedPayload.attributes.map((attr) => (
                        <div key={attr.key} className="bg-white border border-slate-200 rounded px-3 py-1.5">
                          <span className="text-slate-500">{attr.label}: </span>
                          <span className="font-medium text-slate-900">{attr.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
