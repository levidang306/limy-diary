import { adminStorageSchema } from '@limy/contracts';

import { api, useLoad } from '../api';
import { BarChart, HBars } from '../components/BarChart';
import { Loading, PageHead, Stat } from '../components/ui';
import { bytes, num } from '../format';

export function StoragePage() {
  const { data, error, reload } = useLoad(
    () => api('/stats/storage', { schema: adminStorageSchema }),
    'storage',
  );
  if (!data) return <Loading error={error} onRetry={reload} />;
  const added = data.daily.bytes.reduce((a, b) => a + b, 0);
  return (
    <div className="stack">
      <PageHead
        title="Storage"
        sub="Encrypted photos in object storage. Limy only knows their sizes."
      />
      <div className="grid">
        <Stat
          label="Stored"
          value={bytes(data.totalBytes)}
          sub={`${num(data.photos)} photos (with thumbnails)`}
        />
        <Stat label="Added in 30 days" value={bytes(added)} />
        <Stat
          label="Uploads in progress"
          value={bytes(data.pendingBytes)}
          sub="Reserved until they finish or expire"
        />
        <Stat
          label="Quota per person"
          value={bytes(data.quotaBytes)}
          sub="Change it under Config"
        />
      </div>
      <div className="grid-2">
        <div className="card">
          <h3>Photos added per day</h3>
          <BarChart
            label="Photo storage added per day"
            days={data.daily.days}
            series={[{ name: 'Added', color: 'var(--series-1)', values: data.daily.bytes }]}
            format={bytes}
            binary
          />
        </div>
        <div className="card">
          <h3>How full people’s storage is</h3>
          <p className="muted small" style={{ marginTop: -4 }}>
            People by share of their quota used
          </p>
          <HBars items={data.distribution.map((d) => ({ label: d.label, value: d.users }))} />
        </div>
      </div>
      {data.topUsers ? (
        <div className="card table-wrap">
          <h3>Largest accounts</h3>
          <table className="data">
            <thead>
              <tr>
                <th>Person</th>
                <th className="num">Photos</th>
                <th className="num">Stored</th>
                <th className="num">Of quota</th>
              </tr>
            </thead>
            <tbody>
              {data.topUsers.map((u) => (
                <tr key={u.id}>
                  <td>
                    <a href={`#/users/${u.id}`}>{u.email}</a>
                  </td>
                  <td className="num">{num(u.photos)}</td>
                  <td className="num">{bytes(u.bytes)}</td>
                  <td className="num">{Math.round((u.bytes / data.quotaBytes) * 100)}%</td>
                </tr>
              ))}
              {data.topUsers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="muted">
                    No photos yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
