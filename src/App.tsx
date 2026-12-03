import { useCallback, useEffect, useState } from 'react';
import { api, setAuthToken } from './api/client';
import { AiAssistantDrawer } from './components/AiAssistantDrawer';
import { ApplicationDetailModal } from './components/ApplicationDetailModal';
import { ApplicationModal } from './components/ApplicationModal';
import { CitizenDashboard } from './components/CitizenDashboard';
import { InteropHubModal } from './components/InteropHubModal';
import {
  Layout,
  type CitizenNavSection,
  type OfficerNavSection,
} from './components/Layout';
import { LoginPage } from './components/LoginPage';
import { MyApplicationsPage } from './components/MyApplicationsPage';
import { MyDocumentsPage } from './components/MyDocumentsPage';
import { OfficerDashboard } from './components/OfficerDashboard';
import { ProfilePage } from './components/ProfilePage';
import { RegisterPage } from './components/RegisterPage';
import { ServicesPage } from './components/ServicesPage';
import type {
  Application,
  CitizenDocument,
  ConsentRequest,
  Department,
  GovernmentService,
  IntegrationLog,
  PortalNotification,
  User,
} from './types';

type AuthPage = 'signin' | 'register';

const CITIZEN_PATH_MAP: Record<CitizenNavSection, string> = {
  dashboard: '/dashboard',
  services: '/services',
  applications: '/applications',
  documents: '/documents',
  profile: '/profile',
};

const OFFICER_PATH_MAP: Record<OfficerNavSection, string> = {
  'officer-dashboard': '/officer/dashboard',
  'officer-interop': '/officer/interoperability',
  'officer-profile': '/officer/profile',
};

function parseCitizenSection(pathname: string): CitizenNavSection | null {
  const match = Object.entries(CITIZEN_PATH_MAP).find(([, path]) => path === pathname);
  return match ? (match[0] as CitizenNavSection) : null;
}

function parseOfficerSection(pathname: string): OfficerNavSection | null {
  const match = Object.entries(OFFICER_PATH_MAP).find(([, path]) => path === pathname);
  return match ? (match[0] as OfficerNavSection) : null;
}

function replacePath(path: string) {
  if (window.location.pathname !== path) {
    window.history.replaceState(null, '', path);
  }
}

function pushPath(path: string) {
  if (window.location.pathname !== path) {
    window.history.pushState(null, '', path);
  }
}

export default function App() {
  const [checkingSession, setCheckingSession] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [authPage, setAuthPage] = useState<AuthPage>(() =>
    window.location.pathname === '/register' ? 'register' : 'signin'
  );
  const [authSuccessMessage, setAuthSuccessMessage] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<
    CitizenNavSection | OfficerNavSection
  >('dashboard');

  const [departments, setDepartments] = useState<Department[]>([]);
  const [services, setServices] = useState<GovernmentService[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [documents, setDocuments] = useState<CitizenDocument[]>([]);
  const [consents, setConsents] = useState<ConsentRequest[]>([]);
  const [logs, setLogs] = useState<IntegrationLog[]>([]);
  const [notifications, setNotifications] = useState<PortalNotification[]>([]);
  const [loadingPortal, setLoadingPortal] = useState(false);

  const [applyService, setApplyService] = useState<GovernmentService | null>(null);
  const [detailApp, setDetailApp] = useState<Application | null>(null);
  const [interopHubOpen, setInteropHubOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);

  const loadPortalData = useCallback(async (loggedInUser: User) => {
    setLoadingPortal(true);
    try {
      const [deptRes, srvRes, appRes, conRes, logRes, notifRes] = await Promise.all([
        api.getDepartments(),
        api.getServices(),
        api.getApplications(),
        api.getConsents(),
        api.getInteropLogs(),
        api.getNotifications(),
      ]);

      setDepartments(deptRes.departments);
      setServices(srvRes.services);
      setApplications(appRes.applications);
      setConsents(conRes.consents);
      setLogs(logRes.logs);
      setNotifications(notifRes.notifications);

      if (loggedInUser.role === 'citizen') {
        const docRes = await api.getDocuments();
        setDocuments(docRes.documents);
      } else {
        setDocuments([]);
      }
    } finally {
      setLoadingPortal(false);
    }
  }, []);

  const syncRouteForUser = useCallback((currentUser: User | null, pathname: string) => {
    if (!currentUser) {
      if (pathname === '/register') {
        setAuthPage('register');
        replacePath('/register');
      } else {
        setAuthPage('signin');
        replacePath('/signin');
      }
      return;
    }

    if (currentUser.role === 'officer') {
      const officerSec = parseOfficerSection(pathname) ?? 'officer-dashboard';
      setActiveSection(officerSec);
      replacePath(OFFICER_PATH_MAP[officerSec]);
    } else {
      const citizenSec = parseCitizenSection(pathname) ?? 'dashboard';
      setActiveSection(citizenSec);
      replacePath(CITIZEN_PATH_MAP[citizenSec]);
    }
  }, []);

  // Restore session on initial mount if cookie exists; otherwise enforce Sign In
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.getSession();
        if (cancelled) return;
        setUser(res.user);
        syncRouteForUser(res.user, window.location.pathname);
        await loadPortalData(res.user);
      } catch {
        if (cancelled) return;
        setUser(null);
        syncRouteForUser(null, window.location.pathname);
      } finally {
        if (!cancelled) {
          setCheckingSession(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [loadPortalData, syncRouteForUser]);

  // Listen to browser Back/Forward navigation and enforce route guards
  useEffect(() => {
    const handlePopState = () => {
      syncRouteForUser(user, window.location.pathname);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [user, syncRouteForUser]);

  function navigateSection(section: CitizenNavSection | OfficerNavSection) {
    if (!user) {
      setAuthPage('signin');
      pushPath('/signin');
      return;
    }

    if (user.role === 'citizen') {
      if (section.startsWith('officer-')) {
        setActiveSection('dashboard');
        replacePath(CITIZEN_PATH_MAP.dashboard);
        return;
      }
      const sec = section as CitizenNavSection;
      setActiveSection(sec);
      pushPath(CITIZEN_PATH_MAP[sec]);
    } else {
      if (!section.startsWith('officer-')) {
        setActiveSection('officer-dashboard');
        replacePath(OFFICER_PATH_MAP['officer-dashboard']);
        return;
      }
      const sec = section as OfficerNavSection;
      setActiveSection(sec);
      pushPath(OFFICER_PATH_MAP[sec]);
    }
  }

  async function handleLoginSuccess(token: string, loggedInUser: User) {
    setAuthToken(token);
    setUser(loggedInUser);
    setAuthSuccessMessage(null);
    const defaultSection =
      loggedInUser.role === 'officer' ? 'officer-dashboard' : 'dashboard';
    setActiveSection(defaultSection);
    pushPath(
      loggedInUser.role === 'officer'
        ? OFFICER_PATH_MAP['officer-dashboard']
        : CITIZEN_PATH_MAP.dashboard
    );
    await loadPortalData(loggedInUser);
  }

  async function handleLogout() {
    try {
      await api.logout();
    } catch {
      // Clear local session regardless
    }
    setAuthToken(null);
    setUser(null);
    setApplications([]);
    setDocuments([]);
    setConsents([]);
    setLogs([]);
    setNotifications([]);
    setApplyService(null);
    setDetailApp(null);
    setInteropHubOpen(false);
    setAssistantOpen(false);
    setAuthPage('signin');
    pushPath('/signin');
  }

  async function handleRefresh() {
    if (!user) return;
    await loadPortalData(user);
  }

  async function handleMarkNotificationRead(id: string) {
    try {
      await api.markNotificationRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
    } catch {
      // Ignore transient error
    }
  }

  async function handleMarkAllRead() {
    try {
      await api.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch {
      // Ignore transient error
    }
  }

  if (checkingSession) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm text-slate-600">Verifying session...</div>
      </div>
    );
  }

  if (!user) {
    if (authPage === 'register') {
      return (
        <RegisterPage
          onRegistered={(msg) => {
            setAuthSuccessMessage(msg);
            setAuthPage('signin');
            pushPath('/signin');
          }}
          onGoToSignIn={() => {
            setAuthPage('signin');
            pushPath('/signin');
          }}
        />
      );
    }

    return (
      <LoginPage
        successMessage={authSuccessMessage}
        onClearSuccessMessage={() => setAuthSuccessMessage(null)}
        onLoginSuccess={handleLoginSuccess}
        onGoToRegister={() => {
          setAuthSuccessMessage(null);
          setAuthPage('register');
          pushPath('/register');
        }}
      />
    );
  }

  const pendingConsentsCount = consents.filter((c) => c.status === 'Pending').length;

  return (
    <Layout
      user={user}
      activeSection={activeSection}
      onNavigate={navigateSection}
      notifications={notifications}
      onMarkNotificationRead={handleMarkNotificationRead}
      onMarkAllRead={handleMarkAllRead}
      onLogout={handleLogout}
    >
      {loadingPortal && applications.length === 0 && services.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-sm text-slate-600">
          Loading GovConnect India workspace...
        </div>
      ) : user.role === 'officer' ? (
        <>
          {activeSection === 'officer-dashboard' && (
            <OfficerDashboard
              user={user}
              mode="queue"
              applications={applications}
              consents={consents}
              logs={logs}
              onApplicationUpdated={(updated) => {
                setApplications((prev) =>
                  prev.map((a) => (a.id === updated.id ? updated : a))
                );
              }}
            />
          )}
          {activeSection === 'officer-interop' && (
            <OfficerDashboard
              user={user}
              mode="interop"
              applications={applications}
              consents={consents}
              logs={logs}
              onApplicationUpdated={(updated) => {
                setApplications((prev) =>
                  prev.map((a) => (a.id === updated.id ? updated : a))
                );
              }}
            />
          )}
          {activeSection === 'officer-profile' && (
            <ProfilePage user={user} consents={consents} logs={logs} />
          )}
        </>
      ) : (
        <>
          {activeSection === 'dashboard' && (
            <CitizenDashboard
              user={user}
              services={services}
              applications={applications}
              onApplyService={(srv) => setApplyService(srv)}
              onViewApplication={(app) => setDetailApp(app)}
              onOpenServices={() => navigateSection('services')}
              onOpenApplications={() => navigateSection('applications')}
            />
          )}

          {activeSection === 'services' && (
            <ServicesPage
              services={services}
              departments={departments}
              pendingConsentsCount={pendingConsentsCount}
              onApplyService={(srv) => setApplyService(srv)}
              onOpenInteropHub={() => setInteropHubOpen(true)}
              onOpenAssistant={() => setAssistantOpen(true)}
            />
          )}

          {activeSection === 'applications' && (
            <MyApplicationsPage
              applications={applications}
              onViewApplication={(app) => setDetailApp(app)}
              onBrowseServices={() => navigateSection('services')}
            />
          )}

          {activeSection === 'documents' && (
            <MyDocumentsPage
              documents={documents}
              onDocumentAdded={(doc) => setDocuments((prev) => [doc, ...prev])}
            />
          )}

          {activeSection === 'profile' && (
            <ProfilePage
              user={user}
              consents={consents}
              logs={logs}
              onOpenInteropHub={() => setInteropHubOpen(true)}
            />
          )}

          <ApplicationModal
            service={applyService}
            user={user}
            documents={documents}
            onClose={() => setApplyService(null)}
            onDocumentUploaded={(doc) => setDocuments((prev) => [doc, ...prev])}
            onSubmitted={async () => {
              await handleRefresh();
            }}
          />

          <ApplicationDetailModal
            application={detailApp}
            onClose={() => setDetailApp(null)}
          />

          <InteropHubModal
            open={interopHubOpen}
            onClose={() => setInteropHubOpen(false)}
            consents={consents}
            logs={logs}
            onRefreshData={handleRefresh}
          />

          <AiAssistantDrawer
            open={assistantOpen}
            onClose={() => setAssistantOpen(false)}
          />
        </>
      )}
    </Layout>
  );
}
