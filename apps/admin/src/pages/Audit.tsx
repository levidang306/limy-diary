import { adminAuditListSchema, type AdminAuditEntry } from '@limy/contracts';
import { useEffect, useState } from 'react';

import { api } from '../api';
import { Notice, PageHead } from '../components/ui';
import { dateTime } from '../format';

const FILTERS: { value: string; label: string }[] = [
  { value: '', label: 'Everything' },
  { value: 'user.', label: 'People' },
  { value: 'report.', label: 'Reports' },
  { value: 'config.', label: 'Config' },
  { value: 'admin.', label: 'Admins & sign-ins' },
];

const TARGET_LINK: Record<string, string> = { user: 'users' };

export function AuditPage() {
  const [action, setAction] = useState('');
  const [items, setItems] = useState<AdminAuditEntry[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async (after: string | null) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (action) params.set('action', action);
      if (after) params.set('cursor', after);
      const page = await api(`/audit-log?${params}`, { schema: adminAuditListSchema });
      setItems((prev) => (after ? [...prev, ...page.items] : page.items));
      setCursor(page.nextCursor);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the audit log');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load(null);
  }, [action]);

  return (
    <div className="stack">
      <PageHead
        title="Audit log"
        sub="Every admin change and sign-in, append-only. IP addresses are stored as keyed hashes."
      >
        <select
          className="input"
          value={action}
          onChange={(e) => setAction(e.target.value)}
          aria-label="Filter"
        >
          {FILTERS.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>
      </PageHead>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="card table-wrap" style={{ padding: 0 }}>
        <table className="data">
          <thead>
            <tr>
              <th>When</th>
              <th>Admin</th>
              <th>Action</th>
              <th>Target</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {items.map((e) => (
              <tr key={e.id}>
                <td style={{ whiteSpace: 'nowrap' }}>{dateTime(e.createdAt)}</td>
                <td className="small">{e.admin.email}</td>
                <td className="mono">{e.action}</td>
                <td>
                  {e.targetType && e.targetId ? (
                    TARGET_LINK[e.targetType] ? (
                      <a className="mono" href={`#/${TARGET_LINK[e.targetType]}/${e.targetId}`}>
                        {e.targetType} {e.targetId.slice(0, 8)}…
                      </a>
                    ) : (
                      <span className="mono">
                        {e.targetType}{' '}
                        {e.targetId.length > 24 ? `${e.targetId.slice(0, 8)}…` : e.targetId}
                      </span>
                    )
                  ) : (
                    '—'
                  )}
                </td>
                <td className="small" style={{ minWidth: 260 }}>
                  {Object.entries(e.metadata)
                    .map(([k, v]) => `${k}: ${v === null ? '—' : String(v)}`)
                    .join(' · ') || '—'}
                </td>
              </tr>
            ))}
            {!loading && items.length === 0 ? (
              <tr>
                <td colSpan={5} className="muted">
                  Nothing recorded yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
      {loading ? <p className="muted">Loading…</p> : null}
      {cursor && !loading ? (
        <button className="btn" style={{ alignSelf: 'center' }} onClick={() => void load(cursor)}>
          Load more
        </button>
      ) : null}
    </div>
  );
}
