import {
  adminCan,
  adminUserDetailSchema,
  adminUserListResponseSchema,
  type AdminMe,
  type AdminUserDetail,
  type AdminUserSummary,
  type UserStatus,
} from '@limy/contracts';
import { useEffect, useState } from 'react';

import { api, useLoad } from '../api';
import { ActionDialog, Badge, Loading, Notice, PageHead } from '../components/ui';
import { ago, bytes, date, dateTime, num, titleCase } from '../format';
import { go } from '../router';

export function UsersPage({ me, id }: { me: AdminMe; id?: string }) {
  return id ? <UserDetail me={me} id={id} /> : <UserList />;
}

function UserList() {
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<UserStatus | ''>('');
  const [items, setItems] = useState<AdminUserSummary[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async (after: string | null) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: '25' });
      if (query) params.set('q', query);
      if (status) params.set('status', status);
      if (after) params.set('cursor', after);
      const page = await api(`/users?${params}`, { schema: adminUserListResponseSchema });
      setItems((prev) => (after ? [...prev, ...page.items] : page.items));
      setCursor(page.nextCursor);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load people');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void load(null);
  }, [query, status]);

  return (
    <div className="stack">
      <PageHead title="People" sub="Accounts and their status. Search by email or paste an id." />
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(q.trim());
        }}
      >
        <input
          className="input"
          style={{ flex: 1, minWidth: 220 }}
          placeholder="Email or user id"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search people"
        />
        <select
          className="input"
          value={status}
          onChange={(e) => setStatus(e.target.value as UserStatus | '')}
          aria-label="Status"
        >
          <option value="">Any status</option>
          <option value="ACTIVE">Active</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="PENDING_DELETION">Deletion scheduled</option>
        </select>
        <button className="btn primary">Search</button>
      </form>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="card table-wrap" style={{ padding: 0 }}>
        <table className="data">
          <thead>
            <tr>
              <th>Person</th>
              <th>Status</th>
              <th>Joined</th>
              <th>Last active</th>
            </tr>
          </thead>
          <tbody>
            {items.map((u) => (
              <tr key={u.id} className="click" onClick={() => go(`users/${u.id}`)}>
                <td>
                  <a href={`#/users/${u.id}`} onClick={(e) => e.stopPropagation()}>
                    {u.email}
                  </a>
                  <div className="muted small">
                    {u.displayName}
                    {u.emailVerified ? '' : ' · email not confirmed'}
                  </div>
                </td>
                <td>
                  <Badge status={u.status} />
                </td>
                <td>{date(u.createdAt)}</td>
                <td>{ago(u.lastActiveAt)}</td>
              </tr>
            ))}
            {!loading && items.length === 0 ? (
              <tr>
                <td colSpan={4} className="muted">
                  No one matches.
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

type Action = 'suspend' | 'reactivate' | 'delete';

function UserDetail({ me, id }: { me: AdminMe; id: string }) {
  const {
    data: u,
    error,
    reload,
  } = useLoad(() => api(`/users/${id}`, { schema: adminUserDetailSchema }), id);
  const [action, setAction] = useState<Action | null>(null);
  const [done, setDone] = useState<string | null>(null);
  if (!u) return <Loading error={error} onRetry={reload} />;

  const canSuspend = adminCan(me.role, 'suspendUsers');
  const canDelete = adminCan(me.role, 'deleteUsers');
  const run = async (a: Action, reason: string) => {
    if (a === 'delete') await api(`/users/${id}`, { method: 'DELETE', body: { reason } });
    else await api(`/users/${id}/${a}`, { method: 'POST', body: { reason } });
    setDone(
      a === 'suspend'
        ? 'Suspended. Their devices were signed out.'
        : a === 'reactivate'
          ? 'Reactivated. They can sign in again.'
          : 'Deletion scheduled. They were signed out everywhere.',
    );
    reload();
  };

  return (
    <div className="stack">
      <a href="#/users" className="small">
        ← People
      </a>
      <PageHead title={u.displayName} sub={<span className="mono">{u.email}</span>}>
        <Badge
          status={u.status}
          label={u.status === 'PENDING_DELETION' ? 'Deletion scheduled' : undefined}
        />
        {canSuspend && u.status === 'ACTIVE' ? (
          <button className="btn" onClick={() => setAction('suspend')}>
            Suspend
          </button>
        ) : null}
        {(canSuspend && u.status === 'SUSPENDED') ||
        (canDelete && u.status === 'PENDING_DELETION') ? (
          <button className="btn" onClick={() => setAction('reactivate')}>
            {u.status === 'PENDING_DELETION' ? 'Cancel deletion' : 'Reactivate'}
          </button>
        ) : null}
        {canDelete && (u.status === 'ACTIVE' || u.status === 'SUSPENDED') ? (
          <button className="btn danger" onClick={() => setAction('delete')}>
            Schedule deletion
          </button>
        ) : null}
      </PageHead>
      {done ? <Notice tone="success">{done}</Notice> : null}
      {u.status === 'PENDING_DELETION' ? (
        <Notice>
          Deletion was scheduled {dateTime(u.deletionRequestedAt)}. The account is locked and will
          be deleted for good on {dateTime(u.deletionDueAt)} unless a super admin cancels it.
        </Notice>
      ) : null}

      <div className="grid-2">
        <div className="card">
          <h3>Account</h3>
          <dl className="facts">
            <dt>User id</dt>
            <dd className="mono">{u.id}</dd>
            <dt>Joined</dt>
            <dd>{dateTime(u.createdAt)}</dd>
            <dt>Last active</dt>
            <dd>{ago(u.lastActiveAt)}</dd>
            <dt>Email</dt>
            <dd>{u.emailVerified ? 'Confirmed' : 'Not confirmed yet'}</dd>
            <dt>Signs in with</dt>
            <dd>
              {u.signInMethods.map((m) => (m === 'PASSWORD' ? 'Password' : 'Google')).join(', ') ||
                '—'}
            </dd>
            <dt>Language · time zone</dt>
            <dd>
              {u.locale} · {u.timezone}
            </dd>
            <dt>Diary set up</dt>
            <dd>{u.diaryKeysSetUp ? 'Yes (keys created on their device)' : 'Not yet'}</dd>
          </dl>
        </div>
        <div className="card">
          <h3>Diary</h3>
          <p className="muted small" style={{ marginTop: -4 }}>
            Counts only. Entries are end-to-end encrypted — no one at Limy can read them.
          </p>
          <dl className="facts">
            <dt>Personal memories</dt>
            <dd>{num(u.entries.personal)}</dd>
            <dt>Shared memories</dt>
            <dd>{num(u.entries.shared)}</dd>
            <dt>Drafts</dt>
            <dd>{num(u.entries.drafts)}</dd>
            <dt>Recently deleted</dt>
            <dd>{num(u.entries.recentlyDeleted)}</dd>
            <dt>Photos</dt>
            <dd>
              {num(u.storage.photos)} · {bytes(u.storage.bytes)} of {bytes(u.storage.quotaBytes)}
            </dd>
          </dl>
          <div
            className="meter"
            style={{ marginTop: 10 }}
            role="img"
            aria-label={`${Math.round((u.storage.bytes / u.storage.quotaBytes) * 100)}% of storage used`}
          >
            <span
              style={{ width: `${Math.min(100, (u.storage.bytes / u.storage.quotaBytes) * 100)}%` }}
            />
          </div>
        </div>
        <div className="card">
          <h3>Couple</h3>
          {u.couple ? (
            <dl className="facts">
              <dt>Space</dt>
              <dd>
                {adminCan(me.role, 'viewCouples') ? (
                  <a href={`#/couples/${u.couple.id}`} className="mono">
                    {u.couple.id.slice(0, 8)}…
                  </a>
                ) : (
                  <span className="mono">{u.couple.id.slice(0, 8)}…</span>
                )}{' '}
                <Badge status={u.couple.status} />
              </dd>
              <dt>Joined</dt>
              <dd>{date(u.couple.joinedAt)}</dd>
              <dt>Partner</dt>
              <dd>
                {u.couple.partner ? (
                  <a href={`#/users/${u.couple.partner.id}`}>{u.couple.partner.email}</a>
                ) : (
                  'Waiting for their partner'
                )}
              </dd>
            </dl>
          ) : (
            <p className="muted">Not in a couple space.</p>
          )}
        </div>
        <div className="card">
          <h3>Devices signed in</h3>
          {u.devices.length ? (
            <table className="data">
              <tbody>
                {u.devices.map((d, i) => (
                  <tr key={i}>
                    <td>{d.platform === 'IOS' ? 'iPhone / iPad' : titleCase(d.platform)}</td>
                    <td className="muted">{ago(d.lastUsedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="muted">None.</p>
          )}
          <p className="muted small">
            Reports filed: {u.reportsFiled} · reports about them: {u.reportsAbout}
          </p>
        </div>
      </div>
      <div className="card">
        <h3>Admin history</h3>
        {u.history.length ? (
          <table className="data">
            <thead>
              <tr>
                <th>When</th>
                <th>What</th>
                <th>By</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody>
              {u.history.map((h, i) => (
                <tr key={i}>
                  <td>{dateTime(h.at)}</td>
                  <td>{titleCase(h.action.replace('user.', ''))}</td>
                  <td>{h.adminEmail}</td>
                  <td>{h.reason ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="muted">No admin actions on this account.</p>
        )}
      </div>

      {action ? (
        <UserActionDialog
          user={u}
          action={action}
          onConfirm={(r) => run(action, r)}
          onClose={() => setAction(null)}
        />
      ) : null}
    </div>
  );
}

function UserActionDialog(props: {
  user: AdminUserDetail;
  action: Action;
  onConfirm: (reason: string) => Promise<void>;
  onClose: () => void;
}) {
  const { user, action } = props;
  if (action === 'suspend')
    return (
      <ActionDialog
        title={`Suspend ${user.displayName}?`}
        body="They’ll be signed out on every device and can’t sign in until reactivated. Nothing is deleted. Their partner keeps access to the shared diary."
        action="Suspend"
        danger
        onConfirm={props.onConfirm}
        onClose={props.onClose}
      />
    );
  if (action === 'reactivate')
    return (
      <ActionDialog
        title={
          user.status === 'PENDING_DELETION'
            ? 'Cancel the scheduled deletion?'
            : `Reactivate ${user.displayName}?`
        }
        body="They’ll be able to sign in again. Their diary is exactly as they left it."
        action={user.status === 'PENDING_DELETION' ? 'Cancel deletion' : 'Reactivate'}
        onConfirm={props.onConfirm}
        onClose={props.onClose}
      />
    );
  return (
    <ActionDialog
      title="Schedule this account for deletion?"
      body="They’re signed out everywhere and the account is locked now. After the grace period (7 days unless changed on the server) their diary, photos and account are deleted for good. Only a super admin can cancel it before then."
      action="Schedule deletion"
      danger
      confirmText={user.email}
      onConfirm={props.onConfirm}
      onClose={props.onClose}
    />
  );
}
