import {
  adminReportListResponseSchema,
  adminReportSchema,
  type AdminReport,
  type ReportStatus,
} from '@limy/contracts';
import { useState } from 'react';

import { api, useLoad } from '../api';
import { Badge, Loading, Notice, PageHead } from '../components/ui';
import { ago, dateTime, titleCase } from '../format';

const STATUSES: ReportStatus[] = ['OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED'];
const REASONS: Record<string, string> = {
  BUG: 'Something isn’t working',
  ACCOUNT: 'Account or sign-in',
  SAFETY: 'Safety concern',
  PRIVACY: 'Privacy',
  OTHER: 'Something else',
};

export function ReportsPage() {
  const [status, setStatus] = useState<ReportStatus>('OPEN');
  const { data, error, reload } = useLoad(
    () => api(`/reports?status=${status}&limit=100`, { schema: adminReportListResponseSchema }),
    status,
  );
  return (
    <div className="stack">
      <PageHead
        title="Reports"
        sub="What people sent with “Report a problem”. They were told it’s read by the Limy team; nothing from their diary is attached."
      />
      <div className="tabs" role="group" aria-label="Show reports by status">
        {STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            className="tab"
            aria-pressed={s === status}
            onClick={() => setStatus(s)}
          >
            {titleCase(s)} {data ? `(${data.counts[s]})` : ''}
          </button>
        ))}
      </div>
      {!data ? (
        <Loading error={error} onRetry={reload} />
      ) : data.items.length === 0 ? (
        <p className="muted">Nothing here.</p>
      ) : (
        data.items.map((r) => <ReportCard key={r.id} report={r} onChanged={reload} />)
      )}
    </div>
  );
}

function ReportCard({ report, onChanged }: { report: AdminReport; onChanged: () => void }) {
  const [status, setStatus] = useState<ReportStatus>(report.status);
  const [note, setNote] = useState(report.adminNote ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirty = status !== report.status || note !== (report.adminNote ?? '');
  return (
    <div className="card stack" style={{ gap: 10 }}>
      <div className="spread">
        <div className="row">
          <strong>{REASONS[report.reason] ?? report.reason}</strong>
          {report.reason === 'SAFETY' ? <Badge status="OPEN" label="Safety" /> : null}
          <span className="muted small">
            {report.targetType === 'PARTNER' ? 'about their partner' : 'about the app'}
          </span>
        </div>
        <span className="muted small" title={dateTime(report.createdAt)}>
          {ago(report.createdAt)}
        </span>
      </div>
      <blockquote
        style={{
          margin: 0,
          padding: '8px 12px',
          borderLeft: '3px solid var(--border)',
          whiteSpace: 'pre-wrap',
        }}
      >
        {report.details}
      </blockquote>
      <div className="small">
        From <a href={`#/users/${report.reporter.id}`}>{report.reporter.email}</a>
        {report.target ? (
          <>
            {' '}
            · about <a href={`#/users/${report.target.id}`}>{report.target.email}</a>
          </>
        ) : null}
        {report.handledBy ? (
          <span className="muted"> · handled by {report.handledBy.email}</span>
        ) : null}
      </div>
      <form
        className="row"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            await api(`/reports/${report.id}`, {
              method: 'PATCH',
              body: { status, note },
              schema: adminReportSchema,
            });
            onChanged();
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not save');
          } finally {
            setBusy(false);
          }
        }}
      >
        <select
          className="input"
          value={status}
          onChange={(e) => setStatus(e.target.value as ReportStatus)}
          aria-label="Status"
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {titleCase(s)}
            </option>
          ))}
        </select>
        <input
          className="input"
          style={{ flex: 1, minWidth: 200 }}
          placeholder="Internal note (optional)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={1000}
          aria-label="Internal note"
        />
        <button className="btn primary" disabled={!dirty || busy}>
          {busy ? 'Saving…' : 'Save'}
        </button>
      </form>
      {error ? <Notice tone="error">{error}</Notice> : null}
    </div>
  );
}
