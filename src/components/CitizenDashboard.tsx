import type { Application, GovernmentService, User } from '../types';
import { StatusIndicator, formatShortDate } from './PortalUi';

interface CitizenDashboardProps {
  user: User;
  services: GovernmentService[];
  applications: Application[];
  onApplyService: (service: GovernmentService) => void;
  onViewApplication: (app: Application) => void;
  onOpenServices: () => void;
  onOpenApplications: () => void;
}

const COMMON_SERVICE_IDS = [
  'srv-income-cert',
  'srv-scholarship',
  'srv-welfare-scheme',
  'srv-employment-reg',
];

export function CitizenDashboard({
  user,
  services,
  applications,
  onApplyService,
  onViewApplication,
  onOpenServices,
  onOpenApplications,
}: CitizenDashboardProps) {
  const activeCount = applications.filter(
    (a) => a.status === 'Submitted' || a.status === 'Under Verification'
  ).length;
  const approvedCount = applications.filter((a) => a.status === 'Approved').length;
  const pendingCount = applications.filter((a) => a.status === 'Submitted').length;

  const quickServices = COMMON_SERVICE_IDS.map((id) =>
    services.find((s) => s.id === id)
  ).filter((s): s is GovernmentService => Boolean(s));

  const fallbackQuick = quickServices.length > 0 ? quickServices : services.slice(0, 4);
  const recentApplications = applications.slice(0, 5);

  return (
    <div className="space-y-6">
      {/* A. Welcome Section */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <h1 className="text-xl font-bold text-[#0F2942]">Welcome, {user.name}</h1>
        <p className="mt-1 text-sm text-slate-600">
          Access government services, submit applications, and track department approvals from one unified citizen portal.
        </p>
      </section>

      {/* B. Four Summary Cards */}
      <section
        aria-label="Application Summary"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-600">Total Available Services</div>
          <div className="mt-2 text-2xl font-bold text-[#0F2942] tabular-nums">
            {services.length}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-600">My Active Applications</div>
          <div className="mt-2 text-2xl font-bold text-teal-800 tabular-nums">
            {activeCount}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-600">Approved Applications</div>
          <div className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">
            {approvedCount}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs font-medium text-slate-600">Pending Applications</div>
          <div className="mt-2 text-2xl font-bold text-amber-700 tabular-nums">
            {pendingCount}
          </div>
        </div>
      </section>

      {/* C. Quick Access to Services */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-[#0F2942]">Quick Access to Services</h2>
          <button
            type="button"
            onClick={onOpenServices}
            className="px-3 py-1.5 text-xs font-medium text-[#0F2942] bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md cursor-pointer whitespace-nowrap"
          >
            View All Services
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {fallbackQuick.map((srv) => (
            <div
              key={srv.id}
              className="border border-slate-200 rounded-md p-4 flex flex-col justify-between gap-3 bg-slate-50/50"
            >
              <div>
                <div className="text-xs font-medium text-teal-800">{srv.departmentName}</div>
                <h3 className="text-sm font-semibold text-[#0F2942] mt-1">{srv.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => onApplyService(srv)}
                className="w-full px-3 py-1.5 text-xs font-medium text-white bg-[#0F2942] hover:bg-[#173a5e] rounded-md cursor-pointer"
              >
                Apply
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* D. Recent Applications */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-[#0F2942]">Recent Applications</h2>
          {applications.length > 0 && (
            <button
              type="button"
              onClick={onOpenApplications}
              className="text-xs font-medium text-teal-800 hover:underline cursor-pointer"
            >
              View All
            </button>
          )}
        </div>

        {recentApplications.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-slate-600">
              You have not submitted any applications yet.
            </p>
            <button
              type="button"
              onClick={onOpenServices}
              className="px-4 py-2 text-xs font-medium text-white bg-[#0F2942] hover:bg-[#173a5e] rounded-md cursor-pointer"
            >
              Apply for Service
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-3 px-4">Application ID</th>
                  <th className="py-3 px-4">Service Name</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Submission Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {recentApplications.map((app) => (
                  <tr key={app.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-xs font-medium text-[#0F2942] whitespace-nowrap">
                      {app.id}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900">{app.serviceName}</td>
                    <td className="py-3 px-4 text-xs text-slate-700">{app.departmentName}</td>
                    <td className="py-3 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {formatShortDate(app.submittedAt)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <StatusIndicator status={app.status} />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onViewApplication(app)}
                        className="px-3 py-1.5 text-xs font-medium text-[#0F2942] bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md cursor-pointer"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
