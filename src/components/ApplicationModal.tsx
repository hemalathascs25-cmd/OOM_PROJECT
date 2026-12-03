import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  CheckCircle2,
  FileUp,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import type {
  Application,
  CitizenDocument,
  GovernmentService,
  StandardizedRecord,
  User,
} from '../types';
import { formatShortDate } from './PortalUi';

interface ApplicationModalProps {
  service: GovernmentService | null;
  user: User;
  documents: CitizenDocument[];
  onClose: () => void;
  onSubmitted: (app: Application) => Promise<void>;
  onDocumentUploaded: (doc: CitizenDocument) => void;
}

export function ApplicationModal({
  service,
  user,
  documents,
  onClose,
  onSubmitted,
  onDocumentUploaded,
}: ApplicationModalProps) {
  const [mobile, setMobile] = useState(user.mobile);
  const [address, setAddress] = useState(user.address);
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [selectedDocs, setSelectedDocs] = useState<
    Record<string, { selected: boolean; reused: boolean; consentConfirmed: boolean }>
  >({});

  // Inline upload state
  const [newDocName, setNewDocName] = useState('');
  const [newDocType, setNewDocType] = useState('Supporting Document');
  const [uploadingDoc, setUploadingDoc] = useState(false);

  // Interoperability consent & fetch state inside application form
  const [consentId, setConsentId] = useState<string | null>(null);
  const [consentDecision, setConsentDecision] = useState<'Pending' | 'Approved' | 'Rejected' | null>(null);
  const [interopLoading, setInteropLoading] = useState(false);
  const [interopRecord, setInteropRecord] = useState<StandardizedRecord | null>(null);
  const [interopError, setInteropError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedApp, setSubmittedApp] = useState<Application | null>(null);

  const previewAppId = useMemo(() => {
    if (!service) return '';
    const code =
      service.departmentId === 'revenue'
        ? 'REV'
        : service.departmentId === 'education'
          ? 'EDU'
          : service.departmentId === 'social_welfare'
            ? 'SOC'
            : 'EMP';
    return `GCI-2026-${code}-AUTO`;
  }, [service]);

  if (!service) return null;

  const attachedCount = Object.values(selectedDocs).filter((v) => v.selected).length;

  async function handleStartInteropConsent() {
    if (!service?.interopRecommendation) return;
    setInteropError(null);
    setInteropLoading(true);
    try {
      const res = await api.requestConsent({
        requestingDepartmentId: service.departmentId,
        sourceDepartmentId: service.interopRecommendation.sourceDepartment,
        requestedFields: service.interopRecommendation.requestedFields,
        purpose: service.interopRecommendation.purpose,
        linkedServiceId: service.id,
      });
      setConsentId(res.consent.id);
      setConsentDecision('Pending');
    } catch (err) {
      setInteropError(err instanceof Error ? err.message : 'Unable to initiate consent request.');
    } finally {
      setInteropLoading(false);
    }
  }

  async function handleConsentDecision(decision: 'Approved' | 'Rejected') {
    if (!consentId || !service) return;
    setInteropError(null);
    setInteropLoading(true);
    try {
      const res = await api.respondConsent(consentId, {
        decision,
        autoFetch: decision === 'Approved',
      });
      setConsentDecision(decision);
      if (decision === 'Rejected') {
        setInteropRecord(null);
        setInteropError('Consent denied. No information was retrieved from the source department.');
      } else if (res.interopResult?.ok && res.interopResult.record) {
        const record = res.interopResult.record;
        setInteropRecord(record);
        // Auto-fill matching form fields from standardized attributes
        const updates: Record<string, string> = {};
        for (const field of service.formFields) {
          if (!field.interopFieldKey) continue;
          const match = record.standardizedPayload.attributes.find(
            (a) => a.key === field.interopFieldKey
          );
          if (match) {
            updates[field.key] = match.value;
          }
        }
        if (Object.keys(updates).length > 0) {
          setFormData((prev) => ({ ...prev, ...updates }));
        }
      } else if (res.interopResult && !res.interopResult.ok) {
        setInteropError(res.interopResult.error || 'Failed to retrieve department record.');
      }
    } catch (err) {
      setInteropError(err instanceof Error ? err.message : 'Consent response failed.');
    } finally {
      setInteropLoading(false);
    }
  }

  async function handleFileUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !service) return;
    setUploadingDoc(true);
    setSubmitError(null);
    try {
      const docName = newDocName.trim() || file.name.replace(/\.[^.]+$/, '');
      const res = await api.uploadDocument({
        name: docName,
        documentType: newDocType,
        fileName: file.name,
        fileSizeKb: Math.max(12, Math.round(file.size / 1024)),
        mimeType: file.type || 'application/pdf',
        previewSummary: `Uploaded ${newDocType} (${file.name}) for ${service.name}`,
      });
      onDocumentUploaded(res.document);
      setSelectedDocs((prev) => ({
        ...prev,
        [res.document.id]: { selected: true, reused: false, consentConfirmed: true },
      }));
      setNewDocName('');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to upload document.');
    } finally {
      setUploadingDoc(false);
      e.target.value = '';
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!service) return;
    setSubmitError(null);

    const chosenDocs = Object.entries(selectedDocs)
      .filter(([, cfg]) => cfg.selected)
      .map(([documentId, cfg]) => ({
        documentId,
        reused: cfg.reused,
        reuseConsentConfirmed: cfg.consentConfirmed,
      }));

    if (chosenDocs.length === 0) {
      setSubmitError('Please upload or select at least one supporting document.');
      return;
    }

    const missingReuseConsent = chosenDocs.find((d) => d.reused && !d.reuseConsentConfirmed);
    if (missingReuseConsent) {
      setSubmitError('Please confirm consent to reuse your selected existing documents.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.submitApplication({
        serviceId: service.id,
        mobile,
        address,
        formData,
        documents: chosenDocs,
        consentIds: consentId && consentDecision === 'Approved' ? [consentId] : [],
      });
      setSubmittedApp(res.application);
      await onSubmitted(res.application);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to submit application.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
      <div className="bg-white border border-slate-200 rounded-lg w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <h2 className="text-base font-semibold text-[#0F2942]">
              Apply: {service.name}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              {service.departmentName} · Processing: {service.processingTime}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
            aria-label="Close application form"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {submittedApp ? (
          <div className="p-8 space-y-5 text-center">
            <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-[#0F2942]">
                Application Submitted Successfully
              </h3>
              <p className="text-sm text-slate-600 mt-1">
                Your application has been registered with {submittedApp.departmentName} and is now visible in My Applications.
              </p>
            </div>
            <div className="max-w-md mx-auto border border-slate-200 rounded-lg p-4 bg-slate-50 text-left space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">Application ID</span>
                <span className="font-mono font-semibold text-[#0F2942]">{submittedApp.id}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Service</span>
                <span className="font-medium text-slate-900">{submittedApp.serviceName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Status</span>
                <span className="font-medium text-teal-800">{submittedApp.status}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Submitted On</span>
                <span className="tabular-nums text-slate-900">
                  {formatShortDate(submittedApp.submittedAt)}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 text-sm font-medium text-white bg-[#0F2942] hover:bg-[#173a5e] rounded-md cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
            {/* Common Applicant Fields */}
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Applicant Full Name
                </label>
                <input
                  type="text"
                  value={user.name}
                  readOnly
                  className="w-full px-3 py-2 text-sm bg-slate-100 border border-slate-200 rounded-md text-slate-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Application ID (Auto-Generated)
                </label>
                <input
                  type="text"
                  value={previewAppId}
                  readOnly
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-100 border border-slate-200 rounded-md text-slate-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Mobile Number <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Residential Address <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
            </section>

            {/* Cross-Department Interoperability & Consent Section */}
            {service.interopRecommendation && (
              <section className="border border-teal-200 bg-teal-50/50 rounded-lg p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-teal-900">
                      <ArrowRightLeft className="w-4 h-4" />
                      <span>Cross-Department Data Verification (Consent-Based)</span>
                    </div>
                    <p className="text-xs text-slate-700 mt-1">
                      {service.interopRecommendation.purpose}
                    </p>
                    <p className="text-xs text-slate-600 mt-1">
                      Requested fields: {service.interopRecommendation.requestedFields.join(', ')}
                    </p>
                  </div>
                  {!consentDecision && (
                    <button
                      type="button"
                      disabled={interopLoading}
                      onClick={handleStartInteropConsent}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md whitespace-nowrap cursor-pointer disabled:opacity-60"
                    >
                      {interopLoading ? 'Requesting...' : 'Request Verified Record'}
                    </button>
                  )}
                </div>

                {consentDecision === 'Pending' && (
                  <div className="bg-white border border-slate-200 rounded-md p-3 space-y-2.5">
                    <div className="text-xs font-medium text-slate-900">
                      Permission Required: Allow {service.departmentName} to retrieve your verified data from{' '}
                      {service.interopRecommendation.sourceDepartment.replace('_', ' ')}?
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={interopLoading}
                        onClick={() => handleConsentDecision('Approved')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-md cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Approve & Fetch Data</span>
                      </button>
                      <button
                        type="button"
                        disabled={interopLoading}
                        onClick={() => handleConsentDecision('Rejected')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-md cursor-pointer"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>Deny Permission</span>
                      </button>
                    </div>
                  </div>
                )}

                {interopError && (
                  <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">
                    {interopError}
                  </div>
                )}

                {interopRecord && (
                  <div className="bg-white border border-slate-200 rounded-md p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-emerald-700">
                        Verified via {interopRecord.sourceDepartmentName}
                      </span>
                      <span className="font-mono text-slate-500">
                        {interopRecord.latencyMs}ms
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {interopRecord.standardizedPayload.attributes.map((attr) => (
                        <div key={attr.key} className="bg-slate-50 px-2.5 py-1.5 rounded border border-slate-100">
                          <span className="text-slate-500">{attr.label}: </span>
                          <span className="font-medium text-slate-900">{attr.value}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* Service-Specific Required Fields */}
            <section className="space-y-4">
              <h3 className="text-sm font-semibold text-[#0F2942] border-b border-slate-100 pb-2">
                Service Information
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {service.formFields.map((field) => (
                  <div
                    key={field.key}
                    className={field.type === 'textarea' ? 'sm:col-span-2' : ''}
                  >
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {field.label} {field.required && <span className="text-red-600">*</span>}
                    </label>
                    {field.type === 'select' ? (
                      <select
                        required={field.required}
                        value={formData[field.key] ?? ''}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
                      >
                        <option value="">Select option...</option>
                        {field.options?.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={field.type === 'number' ? 'number' : 'text'}
                        required={field.required}
                        placeholder={field.placeholder}
                        value={formData[field.key] ?? ''}
                        onChange={(e) =>
                          setFormData((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                      />
                    )}
                  </div>
                ))}
              </div>
            </section>

            {/* Documents: Reuse or Upload */}
            <section className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div>
                  <h3 className="text-sm font-semibold text-[#0F2942]">
                    Required Documents ({attachedCount} selected)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Required: {service.requiredDocuments.join(', ')}
                  </p>
                </div>
              </div>

              {documents.length > 0 && (
                <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
                  {documents.map((doc) => {
                    const state = selectedDocs[doc.id] || {
                      selected: false,
                      reused: true,
                      consentConfirmed: false,
                    };
                    return (
                      <div key={doc.id} className="p-3 space-y-2">
                        <label className="flex items-start justify-between gap-3 cursor-pointer">
                          <div className="flex items-start gap-2.5">
                            <input
                              type="checkbox"
                              checked={state.selected}
                              onChange={(e) =>
                                setSelectedDocs((prev) => ({
                                  ...prev,
                                  [doc.id]: {
                                    selected: e.target.checked,
                                    reused: true,
                                    consentConfirmed: state.consentConfirmed,
                                  },
                                }))
                              }
                              className="mt-0.5 rounded border-slate-300"
                            />
                            <div>
                              <div className="text-xs font-medium text-slate-900">{doc.name}</div>
                              <div className="text-[11px] text-slate-500">
                                {doc.documentType} · {doc.fileName} · Uploaded{' '}
                                {formatShortDate(doc.uploadedAt)}
                              </div>
                            </div>
                          </div>
                          <span className="text-[11px] text-teal-800 font-medium shrink-0">
                            Reuse from My Documents
                          </span>
                        </label>

                        {state.selected && state.reused && (
                          <label className="ml-6 flex items-center gap-2 text-xs text-slate-700 bg-slate-50 px-2.5 py-1.5 rounded border border-slate-200 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={state.consentConfirmed}
                              onChange={(e) =>
                                setSelectedDocs((prev) => ({
                                  ...prev,
                                  [doc.id]: {
                                    ...state,
                                    consentConfirmed: e.target.checked,
                                  },
                                }))
                              }
                              className="rounded border-slate-300"
                            />
                            <span>
                              I give consent to share and reuse this document with {service.departmentName}.
                            </span>
                          </label>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="bg-slate-50 border border-slate-200 rounded-md p-3 space-y-2">
                <div className="text-xs font-medium text-slate-800">
                  Or upload a new document
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={newDocName}
                    onChange={(e) => setNewDocName(e.target.value)}
                    placeholder="Document label (optional)"
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                  />
                  <select
                    value={newDocType}
                    onChange={(e) => setNewDocType(e.target.value)}
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded"
                  >
                    <option value="Identity Proof">Identity Proof</option>
                    <option value="Income Proof">Income Proof</option>
                    <option value="Academic Record">Academic Record</option>
                    <option value="Address Proof">Address Proof</option>
                    <option value="Supporting Document">Supporting Document</option>
                  </select>
                  <label className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2942] bg-white hover:bg-slate-100 border border-slate-300 rounded cursor-pointer">
                    <FileUp className="w-3.5 h-3.5" />
                    <span>{uploadingDoc ? 'Uploading...' : 'Choose File'}</span>
                    <input
                      type="file"
                      className="hidden"
                      accept=".pdf,.jpg,.jpeg,.png,.txt"
                      onChange={handleFileUpload}
                    />
                  </label>
                </div>
              </div>
            </section>

            {submitError && (
              <div
                role="alert"
                className="flex items-start gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md p-3"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 text-xs font-medium text-white bg-[#0F2942] hover:bg-[#173a5e] rounded-md cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : 'Submit Application'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
