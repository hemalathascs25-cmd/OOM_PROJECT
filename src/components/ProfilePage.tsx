import { ArrowRightLeft } from 'lucide-react';
import type { ConsentRequest, IntegrationLog, User } from '../types';
import {
  ConsentStatusIndicator,
  InteropStatusIndicator,
  formatDateTime,
} from './PortalUi';

interface ProfilePageProps {
  user: User;
  consents: ConsentRequest[];
  logs: IntegrationLog[];
  onOpenInteropHub?: () => void;
}

export function ProfilePage({
  user,
  consents,
  logs,
  onOpenInteropHub,
}: ProfilePageProps) {
  return (
    <div className="space-y-6">
      <header className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0F2942]">
            {user.role === 'officer' ? 'Department Officer Profile' : 'Citizen Profile'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Verified demographic details and personal data-sharing consent records (Demo Data).
          </p>
        </div>
        {user.role === 'citizen' && onOpenInteropHub && (
          <button
            type="button"
            onClick={onOpenInteropHub}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0F2942] hover:bg-[#173a5e] rounded-md cursor-pointer self-start sm:self-auto"
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            <span>Open Interoperability & Consent Center</span>
          </button>
        )}
      </header>

      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <h2 className="text-base font-semibold text-[#0F2942] mb-4">Account Information</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div className="border border-slate-200 rounded-md p-3.5">
            <div className="text-xs text-slate-500">Full Name</div>
            <div className="font-medium text-slate-900 mt-0.5">{user.name}</div>
          </div>
          <div className="border border-slate-200 rounded-md p-3.5">
            <div className="text-xs text-slate-500">Email Address</div>
            <div className="font-mono text-xs text-slate-900 mt-1">{user.email}</div>
          </div>
          <div className="border border-slate-200 rounded-md p-3.5">
            <div className="text-xs text-slate-500">Mobile Number</div>
            <div className="font-mono text-xs text-slate-900 mt-1">{user.mobile}</div>
          </div>
          <div className="border border-slate-200 rounded-md p-3.5">
            <div className="text-xs text-slate-500">
              {user.role === 'officer' ? 'Designation' : 'Aadhaar Reference (Masked Demo)'}
            </div>
            <div className="font-medium text-slate-900 mt-0.5">
              {user.role === 'officer'
                ? user.designation
                : `XXXX-XXXX-${user.aadhaarLast4}`}
            </div>
          </div>
          <div className="border border-slate-200 rounded-md p-3.5 md:col-span-2">
            <div className="text-xs text-slate-500">Registered Address</div>
            <div className="text-slate-900 mt-0.5">
              {user.address} · {user.district}, {user.state}
            </div>
          </div>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-[#0F2942]">
            Consent & Data-Sharing History
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="py-3 px-4">Requesting Dept</th>
                <th className="py-3 px-4">Source Dept</th>
                <th className="py-3 px-4">Purpose</th>
                <th className="py-3 px-4">Consent Status</th>
                <th className="py-3 px-4 text-right">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {consents.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    No consent history available.
                  </td>
                </tr>
              ) : (
                consents.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-medium text-slate-900">
                      {c.requestingDepartmentName}
                    </td>
                    <td className="py-3 px-4 text-teal-800">{c.sourceDepartmentName}</td>
                    <td className="py-3 px-4 text-slate-600 max-w-md">{c.purpose}</td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <ConsentStatusIndicator status={c.status} />
                    </td>
                    <td className="py-3 px-4 text-right text-slate-500 tabular-nums whitespace-nowrap">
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
          <h2 className="text-base font-semibold text-[#0F2942]">
            Recent Interoperability Audit Entries
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="py-3 px-4">Transaction ID</th>
                <th className="py-3 px-4">Exchange</th>
                <th className="py-3 px-4">Outcome</th>
                <th className="py-3 px-4 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-slate-500">
                    No integration transactions logged yet.
                  </td>
                </tr>
              ) : (
                logs.slice(0, 8).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-slate-700">{log.transactionId}</td>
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
