import {
  adminAccountListSchema,
  adminAccountSchema,
  adminEnrollLinkSchema,
  type AdminAccount,
  type AdminEnrollLink,
  type AdminMe,
  type AdminRole,
} from '@limy/contracts';
import { useState } from 'react';

import { api, useLoad } from '../api';
import { Badge, Loading, Notice, PageHead } from '../components/ui';
import { ago, date, dateTime } from '../format';

const ROLES: { value: AdminRole; label: string; hint: string }[] = [
  { value: 'SUPPORT', label: 'Support', hint: 'People, couples, reports, suspensions' },
  { value: 'ANALYST', label: 'Analyst', hint: 'Aggregate stats only' },
  {
    value: 'SUPER_ADMIN',
    label: 'Super admin',
    hint: 'Everything, incl. deletion, config and admins',
  },
];
const roleLabel = (r: AdminRole) => ROLES.find((x) => x.value === r)?.label ?? r;

export function AdminsPage({ me }: { me: AdminMe }) {
  const { data, error, reload } = useLoad(
    () => api('/admins', { schema: adminAccountListSchema }),
    'admins',
  );
  const [link, setLink] = useState<AdminEnrollLink | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  return (
    <div className="stack">
      <PageHead
        title="Admins"
        sub="Who can use this dashboard. New admins and resets get a one-time link (72 hours)."
      />
      {link ? <LinkCard link={link} onClose={() => setLink(null)} /> : null}
      {msg ? <Notice tone="error">{msg}</Notice> : null}
      {!data ? (
        <Loading error={error} onRetry={reload} />
      ) : (
        <div className="card table-wrap" style={{ padding: 0 }}>
          <table className="data">
            <thead>
              <tr>
                <th>Admin</th>
                <th>Role</th>
                <th>Status</th>
                <th>Last sign-in</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((a) => (
                <AdminRow
                  key={a.id}
                  admin={a}
                  self={a.id === me.id}
                  onChanged={reload}
                  onLink={(l) => {
                    setLink(l);
                    reload();
                  }}
                  onError={setMsg}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <InviteForm
        onCreated={(l) => {
          setLink(l);
          reload();
        }}
      />
    </div>
  );
}

function AdminRow(props: {
  admin: AdminAccount;
  self: boolean;
  onChanged: () => void;
  onLink: (l: AdminEnrollLink) => void;
  onError: (m: string | null) => void;
}) {
  const a = props.admin;
  const [busy, setBusy] = useState(false);
  const act = async (fn: () => Promise<unknown>, confirmText: string) => {
    if (!window.confirm(confirmText)) return;
    setBusy(true);
    props.onError(null);
    try {
      await fn();
      props.onChanged();
    } catch (e) {
      props.onError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };
  return (
    <tr>
      <td>
        {a.email}
        {props.self ? <span className="muted"> (you)</span> : null}
        <div className="muted small">
          {a.displayName} · added {date(a.createdAt)}
        </div>
      </td>
      <td>
        {props.self ? (
          roleLabel(a.role)
        ) : (
          <select
            className="input"
            value={a.role}
            disabled={busy}
            aria-label={`Role for ${a.email}`}
            onChange={(e) => {
              const role = e.target.value as AdminRole;
              void act(
                () =>
                  api(`/admins/${a.id}`, {
                    method: 'PATCH',
                    body: { role },
                    schema: adminAccountSchema,
                  }),
                `Make ${a.email} ${roleLabel(role)}? They’ll be signed out.`,
              );
            }}
          >
            {ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        )}
      </td>
      <td>
        <Badge status={a.status} />
      </td>
      <td title={dateTime(a.lastLoginAt)}>{ago(a.lastLoginAt)}</td>
      <td>
        {props.self ? null : (
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            {a.status !== 'DISABLED' ? (
              <button
                className="btn small"
                disabled={busy}
                onClick={async () => {
                  if (
                    !window.confirm(
                      `Reset ${a.email}? Their password and authenticator stop working and they get a new link.`,
                    )
                  )
                    return;
                  setBusy(true);
                  try {
                    props.onLink(
                      await api(`/admins/${a.id}/reset`, {
                        method: 'POST',
                        schema: adminEnrollLinkSchema,
                      }),
                    );
                  } catch (e) {
                    props.onError(e instanceof Error ? e.message : 'Could not reset');
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {a.status === 'INVITED' ? 'New link' : 'Reset'}
              </button>
            ) : null}
            <button
              className={`btn small ${a.status === 'DISABLED' ? '' : 'danger'}`}
              disabled={busy}
              onClick={() =>
                void act(
                  () =>
                    api(`/admins/${a.id}`, {
                      method: 'PATCH',
                      body: { disabled: a.status !== 'DISABLED' },
                      schema: adminAccountSchema,
                    }),
                  a.status === 'DISABLED'
                    ? `Re-enable ${a.email}?`
                    : `Disable ${a.email}? They’re signed out at once.`,
                )
              }
            >
              {a.status === 'DISABLED' ? 'Enable' : 'Disable'}
            </button>
          </div>
        )}
      </td>
    </tr>
  );
}

function InviteForm({ onCreated }: { onCreated: (l: AdminEnrollLink) => void }) {
  const [email, setEmail] = useState('');
  const [displayName, setName] = useState('');
  const [role, setRole] = useState<AdminRole>('SUPPORT');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="card stack"
      style={{ gap: 12 }}
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          onCreated(
            await api('/admins', {
              method: 'POST',
              body: { email, displayName, role },
              schema: adminEnrollLinkSchema,
            }),
          );
          setEmail('');
          setName('');
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not invite');
        } finally {
          setBusy(false);
        }
      }}
    >
      <h3>Invite an admin</h3>
      <div className="grid">
        <label className="field">
          Email
          <input
            className="input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>
        <label className="field">
          Name
          <input
            className="input"
            value={displayName}
            onChange={(e) => setName(e.target.value)}
            maxLength={50}
            required
          />
        </label>
        <label className="field">
          Role
          <select
            className="input"
            value={role}
            onChange={(e) => setRole(e.target.value as AdminRole)}
          >
            {ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label} — {r.hint}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <button className="btn primary" style={{ alignSelf: 'flex-start' }} disabled={busy}>
        {busy ? 'Creating…' : 'Create invite link'}
      </button>
    </form>
  );
}

function LinkCard({ link, onClose }: { link: AdminEnrollLink; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="notice success stack" style={{ gap: 8 }}>
      <strong>One-time link for {link.admin.email}</strong>
      <span>
        Send it privately — anyone with it can claim the account. It works until{' '}
        {dateTime(link.expiresAt)} and won’t be shown again.
      </span>
      <code
        className="mono"
        style={{ wordBreak: 'break-all', background: '#fff', padding: 8, borderRadius: 8 }}
      >
        {link.enrollUrl}
      </code>
      <div className="row">
        <button
          className="btn small"
          onClick={async () => {
            await navigator.clipboard.writeText(link.enrollUrl).catch(() => undefined);
            setCopied(true);
          }}
        >
          {copied ? 'Copied' : 'Copy link'}
        </button>
        <button className="btn small" onClick={onClose}>
          Done
        </button>
      </div>
    </div>
  );
}
