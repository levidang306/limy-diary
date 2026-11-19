import {
  adminCoupleDetailSchema,
  adminCoupleListResponseSchema,
  type AdminCoupleSummary,
} from '@limy/contracts';
import { useEffect, useState } from 'react';

import { api, useLoad } from '../api';
import { Badge, Loading, Notice, PageHead } from '../components/ui';
import { date, dateTime, num } from '../format';
import { go } from '../router';

export function CouplesPage({ id }: { id?: string }) {
  return id ? <CoupleDetail id={id} /> : <CoupleList />;
}

const names = (c: AdminCoupleSummary) =>
  c.members
    .filter((m) => !m.leftAt)
    .map((m) => m.displayName)
    .join(' & ') || 'No one';

function CoupleList() {
  const [status, setStatus] = useState<'ACTIVE' | 'ARCHIVED' | ''>('ACTIVE');
  const [items, setItems] = useState<AdminCoupleSummary[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const load = async (after: string | null) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: '25' });
      if (status) params.set('status', status);
      if (after) params.set('cursor', after);
      const page = await api(`/couples?${params}`, { schema: adminCoupleListResponseSchema });
      setItems((prev) => (after ? [...prev, ...page.items] : page.items));
      setCursor(page.nextCursor);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load couples');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load(null);
  }, [status]);

  return (
    <div className="stack">
      <PageHead
        title="Couples"
        sub="Couple spaces as metadata: who’s in them and how many shared memories."
      >
        <select
          className="input"
          value={status}
          onChange={(e) => setStatus(e.target.value as typeof status)}
          aria-label="Status"
        >
          <option value="ACTIVE">Active</option>
          <option value="ARCHIVED">Archived</option>
          <option value="">All</option>
        </select>
      </PageHead>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="card table-wrap" style={{ padding: 0 }}>
        <table className="data">
          <thead>
            <tr>
              <th>Couple</th>
              <th>Status</th>
              <th>Created</th>
              <th className="num">Shared memories</th>
            </tr>
          </thead>
          <tbody>
            {items.map((c) => (
              <tr key={c.id} className="click" onClick={() => go(`couples/${c.id}`)}>
                <td>
                  <a href={`#/couples/${c.id}`} onClick={(e) => e.stopPropagation()}>
                    {names(c)}
                  </a>
                  <div className="muted small">
                    {c.members.filter((m) => !m.leftAt).length === 1
                      ? 'Waiting for a partner · '
                      : ''}
                    {c.members
                      .filter((m) => !m.leftAt)
                      .map((m) => m.email)
                      .join(', ')}
                  </div>
                </td>
                <td>
                  <Badge status={c.status} />
                </td>
                <td>{date(c.createdAt)}</td>
                <td className="num">{num(c.sharedEntries)}</td>
              </tr>
            ))}
            {!loading && items.length === 0 ? (
              <tr>
                <td colSpan={4} className="muted">
                  No couple spaces.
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

function CoupleDetail({ id }: { id: string }) {
  const {
    data: c,
    error,
    reload,
  } = useLoad(() => api(`/couples/${id}`, { schema: adminCoupleDetailSchema }), id);
  if (!c) return <Loading error={error} onRetry={reload} />;
  return (
    <div className="stack">
      <a href="#/couples" className="small">
        ← Couples
      </a>
      <PageHead title={names(c)} sub={<span className="mono">{c.id}</span>}>
        <Badge status={c.status} />
      </PageHead>
      {c.needsKeyRotation ? (
        <Notice>
          A partner left this space. The remaining member’s app renews the couple key before they
          can invite anyone new.
        </Notice>
      ) : null}
      <div className="grid-2">
        <div className="card">
          <h3>Space</h3>
          <dl className="facts">
            <dt>Created</dt>
            <dd>{dateTime(c.createdAt)}</dd>
            {c.archivedAt ? (
              <>
                <dt>Archived</dt>
                <dd>{dateTime(c.archivedAt)}</dd>
              </>
            ) : null}
            <dt>Shared memories</dt>
            <dd>{num(c.sharedEntries)}</dd>
            <dt>Shared photos</dt>
            <dd>{num(c.sharedPhotos)}</dd>
            <dt>Last shared</dt>
            <dd>{dateTime(c.lastSharedAt)}</dd>
            <dt>Open invites</dt>
            <dd>{num(c.pendingInvites)}</dd>
            <dt>Couple key version</dt>
            <dd>{c.keyVersion}</dd>
          </dl>
          <p className="muted small">
            The couple’s name, start date and memories are encrypted with their shared key and
            aren’t visible here.
          </p>
        </div>
        <div className="card">
          <h3>Members</h3>
          <table className="data">
            <thead>
              <tr>
                <th>Person</th>
                <th>Joined</th>
                <th>Left</th>
              </tr>
            </thead>
            <tbody>
              {c.members.map((m) => (
                <tr key={m.userId}>
                  <td>
                    <a href={`#/users/${m.userId}`}>{m.email}</a>
                    <div className="muted small">
                      {m.displayName} ·{' '}
                      {m.role === 'OWNER' ? 'created the space' : 'joined by invite'}
                    </div>
                  </td>
                  <td>{date(m.joinedAt)}</td>
                  <td>{m.leftAt ? date(m.leftAt) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
