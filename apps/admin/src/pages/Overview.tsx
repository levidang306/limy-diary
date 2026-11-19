import { adminOverviewSchema } from '@limy/contracts';

import { api, useLoad } from '../api';
import { BarChart } from '../components/BarChart';
import { Loading, PageHead, Stat } from '../components/ui';
import { bytes, dateTime, num } from '../format';

export function OverviewPage() {
  const { data, error, reload } = useLoad(
    () => api('/stats/overview', { schema: adminOverviewSchema }),
    'overview',
  );
  if (!data) return <Loading error={error} onRetry={reload} />;
  const { users, activeUsers, couples, entries, storage, daily } = data;
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  return (
    <div className="stack">
      <PageHead
        title="Overview"
        sub={`Counts only — updated ${dateTime(data.generatedAt)} · days are UTC`}
      >
        <button className="btn small" onClick={reload}>
          Refresh
        </button>
      </PageHead>
      <div className="grid">
        <Stat
          label="People"
          value={num(users.total)}
          sub={`${num(users.verified)} verified · ${num(users.withDiaryKeys)} set up a diary`}
        />
        <Stat
          label="Active in the last 7 days"
          value={num(activeUsers.week)}
          sub={`${num(activeUsers.day)} today · ${num(activeUsers.month)} in 30 days`}
        />
        <Stat
          label="Couples together"
          value={num(couples.active)}
          sub={`${num(couples.total)} spaces ever created`}
        />
        <Stat
          label="Memories"
          value={num(entries.personal + entries.shared)}
          sub={`${num(entries.shared)} shared · ${num(entries.last30Days)} in 30 days`}
        />
        <Stat
          label="Encrypted photos"
          value={bytes(storage.bytes)}
          sub={`${num(storage.photos)} photos`}
        />
        <Stat
          label="Needs attention"
          value={num(users.suspended + users.pendingDeletion)}
          sub={`${num(users.suspended)} suspended · ${num(users.pendingDeletion)} deletion scheduled`}
        />
      </div>
      <div className="grid-2">
        <div className="card">
          <div className="spread">
            <h3>New people per day</h3>
            <span className="muted small">{num(sum(daily.signups))} in 30 days</span>
          </div>
          <BarChart
            label="New people per day"
            days={daily.days}
            series={[{ name: 'Sign-ups', color: 'var(--series-1)', values: daily.signups }]}
          />
        </div>
        <div className="card">
          <div className="spread">
            <h3>Memories written per day</h3>
            <span className="muted small">
              {num(sum(daily.personalEntries) + sum(daily.sharedEntries))} in 30 days
            </span>
          </div>
          <BarChart
            label="Memories written per day"
            days={daily.days}
            series={[
              { name: 'Personal', color: 'var(--series-1)', values: daily.personalEntries },
              { name: 'Shared', color: 'var(--series-2)', values: daily.sharedEntries },
            ]}
          />
        </div>
        <div className="card">
          <div className="spread">
            <h3>Couples formed per day</h3>
            <span className="muted small">{num(sum(daily.couplesFormed))} in 30 days</span>
          </div>
          <BarChart
            label="Couples formed per day"
            days={daily.days}
            series={[{ name: 'Couples', color: 'var(--series-1)', values: daily.couplesFormed }]}
          />
        </div>
        <div className="card">
          <h3>What admins can see</h3>
          <p className="muted" style={{ margin: 0 }}>
            Everything here is metadata: accounts, counts, sizes and dates. Diary entries, photos,
            comments and couple details are end-to-end encrypted on people’s devices, so the server
            — and this dashboard — can’t read them. “Active” means a signed-in app refreshed its
            session that day.
          </p>
        </div>
      </div>
    </div>
  );
}
