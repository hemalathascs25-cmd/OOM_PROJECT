import { useMemo, useState } from 'react';
import { ArrowRightLeft, Info, MessageSquare, Search, X } from 'lucide-react';
import type { Department, GovernmentService } from '../types';

interface ServicesPageProps {
  services: GovernmentService[];
  departments: Department[];
  pendingConsentsCount: number;
  onApplyService: (service: GovernmentService) => void;
  onOpenInteropHub: () => void;
  onOpenAssistant: () => void;
}

export function ServicesPage({
  services,
  departments,
  pendingConsentsCount,
  onApplyService,
  onOpenInteropHub,
  onOpenAssistant,
}: ServicesPageProps) {
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [detailService, setDetailService] = useState<GovernmentService | null>(null);

  const filteredServices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return services.filter((s) => {
      const matchesDept = departmentFilter === 'all' || s.departmentId === departmentFilter;
      const matchesQuery =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.departmentName.toLowerCase().includes(q) ||
        s.shortDescription.toLowerCase().includes(q);
      return matchesDept && matchesQuery;
    });
  }, [services, search, departmentFilter]);

  return (
    <div className="space-y-6">
      <header className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0F2942]">Government Services Directory</h1>
          <p className="mt-1 text-sm text-slate-600">
            Browse unified citizen services across Revenue, Education, Social Welfare, and Employment departments (Demo Catalog).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenInteropHub}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F2942] bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-md cursor-pointer whitespace-nowrap"
          >
            <ArrowRightLeft className="w-3.5 h-3.5 text-teal-700" />
            <span>
              Interoperability & Consents
              {pendingConsentsCount > 0 ? ` (${pendingConsentsCount})` : ''}
            </span>
          </button>
          <button
            type="button"
            onClick={onOpenAssistant}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0F2942] hover:bg-[#173a5e] rounded-md cursor-pointer whitespace-nowrap"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Service Assistant</span>
          </button>
        </div>
      </header>

      {/* Search & Department Filters */}
      <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search services by name, department, or description..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0F2942]"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-md">
            <button
              type="button"
              onClick={() => setDepartmentFilter('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                departmentFilter === 'all'
                  ? 'bg-white text-[#0F2942] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All ({services.length})
            </button>
            {departments.map((dept) => (
              <button
                key={dept.id}
                type="button"
                onClick={() => setDepartmentFilter(dept.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  departmentFilter === dept.id
                    ? 'bg-white text-[#0F2942] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {dept.name.replace(' Department', '')}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Services Grid */}
      {filteredServices.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center space-y-3">
          <p className="text-sm text-slate-600">No services matched your search criteria.</p>
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setDepartmentFilter('all');
            }}
            className="px-4 py-2 text-xs font-medium text-[#0F2942] bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-md cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredServices.map((srv) => (
            <article
              key={srv.id}
              className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="text-xs font-medium text-teal-800">{srv.departmentName}</div>
                <h2 className="text-base font-semibold text-[#0F2942]">{srv.name}</h2>
                <p className="text-xs text-slate-600 leading-relaxed">{srv.shortDescription}</p>

                <div className="pt-2 border-t border-slate-100">
                  <div className="text-[11px] font-semibold text-slate-700">
                    Required Documents
                  </div>
                  <ul className="mt-1 space-y-0.5 text-xs text-slate-600">
                    {srv.requiredDocuments.map((doc) => (
                      <li key={doc}>· {doc}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setDetailService(srv)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md cursor-pointer"
                >
                  <Info className="w-3.5 h-3.5" />
                  <span>Details</span>
                </button>
                <button
                  type="button"
                  onClick={() => onApplyService(srv)}
                  className="px-4 py-1.5 text-xs font-medium text-white bg-[#0F2942] hover:bg-[#173a5e] rounded-md cursor-pointer"
                >
                  Apply Now
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Service Details Modal */}
      {detailService && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <div className="text-xs font-medium text-teal-800">
                  {detailService.departmentName}
                </div>
                <h2 className="text-base font-semibold text-[#0F2942]">{detailService.name}</h2>
              </div>
              <button
                type="button"
                onClick={() => setDetailService(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
                aria-label="Close service details"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <p className="text-sm text-slate-700 leading-relaxed">
                {detailService.shortDescription}
              </p>
              <div>
                <div className="font-semibold text-slate-900 mb-1">Eligibility Criteria (Demo)</div>
                <ul className="space-y-1 text-slate-600">
                  {detailService.eligibility.map((item) => (
                    <li key={item}>· {item}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="font-semibold text-slate-900 mb-1">Required Documents</div>
                <ul className="space-y-1 text-slate-600">
                  {detailService.requiredDocuments.map((doc) => (
                    <li key={doc}>· {doc}</li>
                  ))}
                </ul>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-100 text-slate-600">
                <span>Estimated Processing Time</span>
                <span className="font-medium text-slate-900">{detailService.processingTime}</span>
              </div>
            </div>
            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDetailService(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const chosen = detailService;
                  setDetailService(null);
                  onApplyService(chosen);
                }}
                className="px-4 py-2 text-xs font-medium text-white bg-[#0F2942] hover:bg-[#173a5e] rounded-md cursor-pointer"
              >
                Apply Now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
