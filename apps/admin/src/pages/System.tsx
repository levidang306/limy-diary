import { adminSystemSchema } from '@limy/contracts';

import { API_URL, api, useLoad } from '../api';
import { Badge, Loading, PageHead, Stat } from '../components/ui';
import { bytes, dateTime, duration, num } from '../format';

export function SystemPage() {
  const { data, error, reload } = useLoad(
    () => api('/system', { schema: adminSystemSchema }),
    'system',
  );
  if (!data) return <Loading error={error} onRetry={reload} />;
  const errorRate = data.requests.total
    ? (data.requests.serverErrors / data.requests.total) * 100
    : 0;
  return (
    <div className="stack">
      <PageHead title="System" sub={`Live status of the API at ${API_URL}`}>
        <button className="btn small" onClick={reload}>
          Refresh
        </button>
      </PageHead>
      <div className="grid">
        <Stat
          label="Database"
          value={
            <Badge
              status={data.database.status}
              label={data.database.status === 'ok' ? 'Reachable' : 'Down'}
            />
          }
          sub={`${data.database.latencyMs ?? '—'} ms · ${data.database.sizeBytes !== null ? bytes(data.database.sizeBytes) : '—'}`}
        />
        <Stat
          label="Object storage"
          value={
            <Badge
              status={data.objectStorage.status}
              label={data.objectStorage.status === 'ok' ? 'Reachable' : 'Down'}
            />
          }
          sub={`${data.objectStorage.latencyMs ?? '—'} ms`}
        />
        <Stat
          label="Uptime"
          value={duration(data.uptimeSeconds)}
          sub={`since ${dateTime(data.startedAt)}`}
        />
        <Stat
          label="Server errors"
          value={`${errorRate.toFixed(errorRate < 1 ? 2 : 1)}%`}
          sub={`${num(data.requests.serverErrors)} of ${num(data.requests.total)} requests since start`}
        />
      </div>
      <div className="card">
        <h3>Build</h3>
        <dl className="facts">
          <dt>API version</dt>
          <dd>
            {data.version}{' '}
            {data.commit ? <span className="mono">({data.commit.slice(0, 7)})</span> : null}
          </dd>
          <dt>Environment</dt>
          <dd>{data.environment}</dd>
          <dt>Node</dt>
          <dd>{data.node}</dd>
          <dt>Memory</dt>
          <dd>
            {bytes(data.memory.rssBytes)} resident · {bytes(data.memory.heapUsedBytes)} heap
          </dd>
        </dl>
        <p className="muted small">
          Counters cover this API process only; detailed errors are in the logs.
        </p>
      </div>
    </div>
  );
}
