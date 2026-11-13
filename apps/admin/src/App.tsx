import {
  readyResponseSchema,
  versionResponseSchema,
  type ReadyResponse,
  type VersionResponse,
} from '@limy/contracts';
import { useEffect, useState } from 'react';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

/** Admin sections from PRD §5.10. Only System is wired in M0; the rest arrive in M9 (admin auth + RBAC first). */
const SECTIONS = [
  'Overview',
  'Users',
  'Couples',
  'Reports',
  'Storage',
  'System',
  'Config',
  'Audit log',
] as const;
type Section = (typeof SECTIONS)[number];

export function App() {
  const [section, setSection] = useState<Section>('System');
  return (
    <div className="layout">
      <nav className="sidebar" aria-label="Admin sections">
        <h1>Limy</h1>
        <small>admin · internal</small>
        {SECTIONS.map((s) => (
          <button
            key={s}
            className="nav"
            aria-current={s === section ? 'page' : undefined}
            onClick={() => setSection(s)}
          >
            {s}
          </button>
        ))}
      </nav>
      <main>{section === 'System' ? <SystemPage /> : <Placeholder section={section} />}</main>
    </div>
  );
}

function Placeholder({ section }: { section: Section }) {
  return (
    <>
      <h2>{section}</h2>
      <p className="muted">
        Arrives in Milestone 9, behind admin login with TOTP and role-based access.
      </p>
      <div className="card muted">
        Admins only ever see metadata (accounts, counts, sizes, status). Diary content is end-to-end
        encrypted and is never available here.
      </div>
    </>
  );
}

function SystemPage() {
  const [ready, setReady] = useState<ReadyResponse | null>(null);
  const [version, setVersion] = useState<VersionResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    (async () => {
      try {
        const [r, v] = await Promise.all([
          fetch(`${API_URL}/v1/health/ready`, { signal: ctrl.signal }).then((res) => res.json()),
          fetch(`${API_URL}/v1/health/version`, { signal: ctrl.signal }).then((res) => res.json()),
        ]);
        setReady(readyResponseSchema.parse(r));
        setVersion(versionResponseSchema.parse(v));
      } catch (e) {
        if (!ctrl.signal.aborted) setError(e instanceof Error ? e.message : 'API unreachable');
      }
    })();
    return () => ctrl.abort();
  }, []);

  return (
    <>
      <h2>System health</h2>
      <p className="muted">Live status of the API at {API_URL}</p>
      <div className="card">
        {error ? (
          <p className="down">API unreachable — {error}</p>
        ) : !ready || !version ? (
          <p className="muted">Checking…</p>
        ) : (
          <table>
            <tbody>
              <tr>
                <td>Overall</td>
                <td className={ready.status === 'ok' ? 'ok' : 'down'}>{ready.status}</td>
              </tr>
              {Object.entries(ready.checks).map(([name, check]) => (
                <tr key={name}>
                  <td>{name}</td>
                  <td className={check.status === 'ok' ? 'ok' : 'down'}>
                    {check.status}
                    {check.latencyMs !== undefined ? ` · ${check.latencyMs} ms` : ''}
                  </td>
                </tr>
              ))}
              <tr>
                <td>API version</td>
                <td>
                  {version.version} {version.commit ? `(${version.commit.slice(0, 7)})` : ''}
                </td>
              </tr>
              <tr>
                <td>Node</td>
                <td>{version.node}</td>
              </tr>
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
