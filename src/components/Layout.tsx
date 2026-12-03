import { useState, type ReactNode } from 'react';
import {
  Bell,
  Building2,
  ClipboardList,
  FileText,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import type { PortalNotification, User } from '../types';
import { PortalEmblem, formatDateTime } from './PortalUi';

export type CitizenNavSection =
  | 'dashboard'
  | 'services'
  | 'applications'
  | 'documents'
  | 'profile';

export type OfficerNavSection = 'officer-dashboard' | 'officer-interop' | 'officer-profile';

interface LayoutProps {
  user: User;
  activeSection: CitizenNavSection | OfficerNavSection;
  onNavigate: (section: CitizenNavSection | OfficerNavSection) => void;
  notifications: PortalNotification[];
  onMarkNotificationRead: (id: string) => void;
  onMarkAllRead: () => void;
  onLogout: () => void;
  children: ReactNode;
}

const CITIZEN_NAV: Array<{
  id: CitizenNavSection;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'services', label: 'Government Services', icon: Building2 },
  { id: 'applications', label: 'My Applications', icon: FileText },
  { id: 'documents', label: 'My Documents', icon: FolderOpen },
  { id: 'profile', label: 'Profile', icon: UserIcon },
];

const OFFICER_NAV: Array<{
  id: OfficerNavSection;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'officer-dashboard', label: 'Department Queue', icon: ClipboardList },
  { id: 'officer-interop', label: 'Interoperability Logs', icon: ShieldCheck },
  { id: 'officer-profile', label: 'Officer Profile', icon: UserIcon },
];

export function Layout({
  user,
  activeSection,
  onNavigate,
  notifications,
  onMarkNotificationRead,
  onMarkAllRead,
  onLogout,
  children,
}: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const navItems = user.role === 'citizen' ? CITIZEN_NAV : OFFICER_NAV;

  const activeLabel =
    navItems.find((item) => item.id === activeSection)?.label ?? 'Dashboard';

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-[#0F2942] text-white border-r border-slate-800">
        <div className="px-5 py-5 border-b border-white/10 flex items-center gap-3">
          <PortalEmblem className="w-9 h-9 shrink-0" />
          <div className="min-w-0">
            <div className="text-base font-bold tracking-tight text-white truncate">
              GovConnect India
            </div>
            <div className="text-xs text-slate-300 truncate">
              {user.role === 'officer' ? 'Officer Portal (Demo)' : 'Citizen Portal (Demo)'}
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Primary Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors text-left whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-md bg-teal-700 flex items-center justify-center text-sm font-semibold text-white shrink-0">
              {user.name
                .split(' ')
                .map((n) => n[0])
                .slice(0, 2)
                .join('')}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-medium text-white truncate">{user.name}</div>
              <div className="text-xs text-slate-300 truncate">
                {user.role === 'officer' ? user.designation : `Aadhaar XXXX-${user.aadhaarLast4}`}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-100 bg-white/10 hover:bg-white/20 rounded-md transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-[#0F2942] text-white flex flex-col z-10">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <PortalEmblem className="w-8 h-8" />
                <span className="font-bold text-sm">GovConnect India</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-slate-200 hover:text-white"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onNavigate(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md text-left cursor-pointer ${
                      isActive ? 'bg-teal-700 text-white' : 'text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/10">
              <button
                type="button"
                onClick={onLogout}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-white bg-white/10 rounded-md cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Logout</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-xs text-slate-500">
                GovConnect India <span aria-hidden="true">/</span>{' '}
                <span className="text-slate-700 font-medium">{activeLabel}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 relative">
            <span className="hidden sm:inline-block text-xs text-slate-500">
              Demo Environment
            </span>

            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              className="relative inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md transition-colors cursor-pointer whitespace-nowrap"
              aria-label="Open notifications"
            >
              <Bell className="w-4 h-4 text-[#0F2942]" />
              <span className="hidden sm:inline">Notifications</span>
              {unreadCount > 0 && (
                <span className="tabular-nums font-mono text-[11px] font-semibold bg-[#0F2942] text-white px-1.5 py-0.5 rounded">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 border border-slate-200 hover:bg-slate-50 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>

            {notifOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setNotifOpen(false)}
                />
                <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-lg shadow-lg z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                    <span className="text-sm font-semibold text-[#0F2942]">
                      Notifications ({notifications.length})
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={onMarkAllRead}
                        className="text-xs font-medium text-teal-700 hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-sm text-slate-500">
                        No notifications yet.
                      </div>
                    ) : (
                      notifications.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onMarkNotificationRead(item.id)}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors cursor-pointer ${
                            item.read ? 'bg-white' : 'bg-teal-50/40'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900">
                              {item.title}
                            </span>
                            {!item.read && (
                              <span className="text-[11px] font-medium text-teal-800 shrink-0">
                                New
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                            {item.message}
                          </p>
                          <div className="mt-1.5 text-[11px] text-slate-400 tabular-nums">
                            {formatDateTime(item.createdAt)}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
