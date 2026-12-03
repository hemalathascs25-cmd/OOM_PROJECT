import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Eye, FileText, FileUp, X } from 'lucide-react';
import { api } from '../api/client';
import type { CitizenDocument } from '../types';
import { formatDateTime, formatShortDate } from './PortalUi';

interface MyDocumentsPageProps {
  documents: CitizenDocument[];
  onDocumentAdded: (doc: CitizenDocument) => void;
}

export function MyDocumentsPage({ documents, onDocumentAdded }: MyDocumentsPageProps) {
  const [name, setName] = useState('');
  const [documentType, setDocumentType] = useState('Identity Proof');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<CitizenDocument | null>(null);

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setSelectedFile(file);
    if (file && !name.trim()) {
      setName(file.name.replace(/\.[^.]+$/, ''));
    }
  }

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter a document name.');
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const res = await api.uploadDocument({
        name: name.trim(),
        documentType,
        fileName: selectedFile?.name || `${name.trim().toLowerCase().replace(/\s+/g, '_')}.pdf`,
        fileSizeKb: selectedFile ? Math.max(15, Math.round(selectedFile.size / 1024)) : 145,
        mimeType: selectedFile?.type || 'application/pdf',
        previewSummary: `Demo Document · ${documentType} · Uploaded by Citizen`,
      });
      onDocumentAdded(res.document);
      setName('');
      setSelectedFile(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload document.');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="bg-white border border-slate-200 rounded-lg p-6">
        <h1 className="text-xl font-bold text-[#0F2942]">My Documents</h1>
        <p className="mt-1 text-sm text-slate-600">
          Upload and manage your documents in one place. Saved documents can be reused across department applications after giving consent.
        </p>
      </header>

      {/* Upload Form */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <h2 className="text-base font-semibold text-[#0F2942]">Upload New Document</h2>
        <form onSubmit={handleUpload} className="mt-4 grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Document Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Electricity Bill"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Document Type
            </label>
            <select
              value={documentType}
              onChange={(e) => setDocumentType(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
            >
              <option value="Identity Proof">Identity Proof</option>
              <option value="Address Proof">Address Proof</option>
              <option value="Income Proof">Income Proof</option>
              <option value="Academic Record">Academic Record</option>
              <option value="Ration / Family Proof">Ration / Family Proof</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              File (PDF / Image)
            </label>
            <label className="w-full flex items-center gap-2 px-3 py-2 text-xs text-slate-700 bg-slate-50 border border-slate-300 rounded-md cursor-pointer hover:bg-slate-100 truncate">
              <FileUp className="w-4 h-4 text-[#0F2942] shrink-0" />
              <span className="truncate">
                {selectedFile ? selectedFile.name : 'Select file (or submit demo)'}
              </span>
              <input
                type="file"
                className="hidden"
                accept=".pdf,.jpg,.jpeg,.png,.txt"
                onChange={handleFileChange}
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={uploading}
            className="px-4 py-2 text-sm font-medium text-white bg-[#0F2942] hover:bg-[#173a5e] rounded-md cursor-pointer disabled:opacity-60"
          >
            {uploading ? 'Uploading...' : 'Upload Document'}
          </button>
        </form>
        {error && <p className="mt-2 text-xs text-red-700">{error}</p>}
      </section>

      {/* Document List */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-[#0F2942]">
            Stored Documents ({documents.length})
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="py-3 px-4">Document Name</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">File</th>
                <th className="py-3 px-4">Upload Date</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {documents.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-sm text-slate-500">
                    No documents uploaded yet.
                  </td>
                </tr>
              ) : (
                documents.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-medium text-slate-900">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-[#0F2942] shrink-0" />
                        <span>{doc.name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">{doc.documentType}</td>
                    <td className="py-3 px-4 text-xs font-mono text-slate-600">
                      {doc.fileName} ({doc.fileSizeKb} KB)
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {formatShortDate(doc.uploadedAt)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(doc)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2942] bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <h3 className="text-base font-semibold text-[#0F2942]">{previewDoc.name}</h3>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                aria-label="Close document preview"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <div className="border border-slate-200 bg-slate-50 rounded-md p-4 space-y-2">
                <div className="font-semibold text-slate-900">Document Metadata (Demo)</div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Category</span>
                  <span className="text-slate-900">{previewDoc.documentType}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Filename</span>
                  <span className="font-mono text-slate-900">{previewDoc.fileName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Uploaded At</span>
                  <span className="tabular-nums text-slate-900">
                    {formatDateTime(previewDoc.uploadedAt)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Source</span>
                  <span className="text-slate-900">{previewDoc.verifiedSource || 'Citizen Upload'}</span>
                </div>
              </div>
              <div className="border border-slate-200 rounded-md p-4 bg-white">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                  Document Summary Preview
                </div>
                <p className="mt-1.5 text-sm text-slate-800">{previewDoc.previewSummary}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
