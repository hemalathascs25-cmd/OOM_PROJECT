import { useMemo, useState } from 'react';
import type { Application, ApplicationStatus } from '../types';
import { StatusIndicator, formatShortDate } from './PortalUi';

interface MyApplicationsPageProps {
  applications: Application[];
  onViewApplication: (app: Application) => void;
  onBrowseServices: () => void;
}

export function MyApplicationsPage({
  applications,
  onViewApplication,
  onBrowseServices,
}: MyApplicationsPageProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | ApplicationStatus>('all');

  const filtered = useMemo(() => {
    if (statusFilter === 'all') return applications;
    return applications.filter((a) => a.status === statusFilter);
  }, [applications, statusFilter]);

  return (
    <div className="space-y-6">
      <header className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0F2942]">My Applications</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track submitted service applications, verification progress, and department decisions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md self-start sm:self-auto">
          {(['all', 'Submitted', 'Under Verification', 'Approved', 'Rejected'] as const).map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === st
                    ? 'bg-white text-[#0F2942] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st === 'all' ? `All (${applications.length})` : st}
              </button>
            )
          )}
        </div>
      </header>

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="py-3 px-4">Application ID</th>
                <th className="py-3 px-4">Service Name</th>
                <th className="py-3 px-4">Department</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center space-y-3">
                    <div className="text-sm text-slate-500">
                      No applications match the selected status.
                    </div>
                    {applications.length === 0 && (
                      <button
                        type="button"
                        onClick={onBrowseServices}
                        className="px-4 py-2 text-xs font-medium text-white bg-[#0F2942] rounded-md cursor-pointer"
                      >
                        Browse Government Services
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filtered.map((app) => (
                  <tr key={app.id} className="hover:bg-slate-50">
                    <td className="py-3.5 px-4 font-mono text-xs font-medium text-[#0F2942] whitespace-nowrap">
                      {app.id}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-900">{app.serviceName}</td>
                    <td className="py-3.5 px-4 text-xs text-slate-700">{app.departmentName}</td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {formatShortDate(app.submittedAt)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusIndicator status={app.status} />
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onViewApplication(app)}
                        className="px-3 py-1.5 text-xs font-medium text-[#0F2942] bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md cursor-pointer"
                      >
                        View Details
                      </button>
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
