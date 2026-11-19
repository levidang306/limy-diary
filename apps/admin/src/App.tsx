import { adminCan, adminMeSchema, type AdminCapability, type AdminMe } from '@limy/contracts';
import { useCallback, useEffect, useState } from 'react';

import { api, ApiError, setSignedOutHandler } from './api';
import { Loading } from './components/ui';
import { AdminsPage } from './pages/Admins';
import { AuditPage } from './pages/Audit';
import { ConfigPage } from './pages/Config';
import { CouplesPage } from './pages/Couples';
import { EnrollPage, LoginPage } from './pages/Auth';
import { OverviewPage } from './pages/Overview';
import { ReportsPage } from './pages/Reports';
import { StoragePage } from './pages/Storage';
import { SystemPage } from './pages/System';
import { UsersPage } from './pages/Users';
import { useRoute } from './router';

/** Sections from PRD §5.10, each behind the capability its API needs (docs/DATABASE.md §3.1). */
const SECTIONS: { path: string; label: string; needs: AdminCapability }[] = [
  { path: 'overview', label: 'Overview', needs: 'viewStats' },
  { path: 'users', label: 'People', needs: 'viewUsers' },
  { path: 'couples', label: 'Couples', needs: 'viewCouples' },
  { path: 'reports', label: 'Reports', needs: 'manageReports' },
  { path: 'storage', label: 'Storage', needs: 'viewStats' },
  { path: 'system', label: 'System', needs: 'viewStats' },
  { path: 'config', label: 'Config', needs: 'viewStats' },
  { path: 'audit', label: 'Audit log', needs: 'viewAuditLog' },
  { path: 'admins', label: 'Admins', needs: 'manageAdmins' },
];

function readEnrollToken(): string | null {
  return window.location.hash.match(/^#enroll=([A-Za-z0-9_-]+)$/)?.[1] ?? null;
}

export function App() {
  const [me, setMe] = useState<AdminMe | null>(null);
  const [state, setState] = useState<'loading' | 'signed-out' | 'signed-in' | 'error'>('loading');
  const [ended, setEnded] = useState(false);
  const [enrollToken, setEnrollToken] = useState<string | null>(readEnrollToken);

  // An enrolment link may also be opened in a tab that already has the dashboard.
  useEffect(() => {
    const on = () => {
      const t = readEnrollToken();
      if (t) setEnrollToken(t);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  const loadMe = useCallback(async () => {
    try {
      setMe(await api('/auth/me', { schema: adminMeSchema }));
      setState('signed-in');
    } catch (e) {
      setState(e instanceof ApiError && e.status === 401 ? 'signed-out' : 'error');
    }
  }, []);

  useEffect(() => {
    setSignedOutHandler(() => {
      setMe(null);
      setEnded(true);
      setState('signed-out');
    });
    if (!enrollToken) void loadMe();
    return () => setSignedOutHandler(null);
  }, [enrollToken, loadMe]);

  const signedIn = () => {
    setEnded(false);
    // Drop the one-time token from the address bar and history.
    if (enrollToken) window.history.replaceState(null, '', `${window.location.pathname}#/overview`);
    setEnrollToken(null);
    void loadMe();
  };

  if (enrollToken) return <EnrollPage token={enrollToken} onDone={signedIn} />;
  if (state === 'loading') return <div className="auth">Loading…</div>;
  if (state === 'error')
    return (
      <div className="auth">
        <Loading error="Can’t reach the Limy API." onRetry={() => void loadMe()} />
      </div>
    );
  if (state === 'signed-out' || !me) return <LoginPage ended={ended} onDone={signedIn} />;
  return <Shell me={me} onSignOut={() => setState('signed-out')} />;
}

function Shell({ me, onSignOut }: { me: AdminMe; onSignOut: () => void }) {
  const route = useRoute();
  const allowed = SECTIONS.filter((s) => adminCan(me.role, s.needs));
  const current = allowed.find((s) => s.path === route[0]) ?? allowed[0]!;
  const id = route[1];

  useEffect(() => {
    document.title = `${current.label} · Limy Admin`;
  }, [current.label]);

  return (
    <div className="layout">
      <nav className="sidebar" aria-label="Admin sections">
        <div className="brand">
          <h1>Limy</h1>
          <small>admin · internal</small>
        </div>
        {allowed.map((s) => (
          <a
            key={s.path}
            className="nav"
            href={`#/${s.path}`}
            aria-current={s.path === current.path ? 'page' : undefined}
          >
            {s.label}
          </a>
        ))}
        <div className="whoami">
          <div>
            <strong>{me.displayName}</strong>
          </div>
          <div className="muted small">{me.email}</div>
          <div className="muted small">{me.role.replace('_', ' ').toLowerCase()}</div>
          <button
            className="link small"
            onClick={async () => {
              await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
              onSignOut();
            }}
          >
            Sign out
          </button>
        </div>
      </nav>
      <main>
        {current.path === 'overview' ? <OverviewPage /> : null}
        {current.path === 'users' ? <UsersPage me={me} id={id} /> : null}
        {current.path === 'couples' ? <CouplesPage id={id} /> : null}
        {current.path === 'reports' ? <ReportsPage /> : null}
        {current.path === 'storage' ? <StoragePage /> : null}
        {current.path === 'system' ? <SystemPage /> : null}
        {current.path === 'config' ? <ConfigPage me={me} /> : null}
        {current.path === 'audit' ? <AuditPage /> : null}
        {current.path === 'admins' ? <AdminsPage me={me} /> : null}
      </main>
    </div>
  );
}
