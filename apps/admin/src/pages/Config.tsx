import {
  adminCan,
  adminConfigItemSchema,
  adminConfigListSchema,
  type AdminConfigItem,
  type AdminMe,
} from '@limy/contracts';
import { useId, useState } from 'react';

import { api, useLoad } from '../api';
import { Loading, Notice, PageHead } from '../components/ui';
import { bytes, dateTime } from '../format';

const LABELS: Record<string, string> = {
  'signups.enabled': 'Sign-ups open',
  'storage.quotaBytes': 'Photo storage per person',
  'app.maintenanceMessage': 'Notice in the apps',
  'features.memoryFilms': 'Memory films',
};
const GB = 1024 ** 3;

export function ConfigPage({ me }: { me: AdminMe }) {
  const { data, error, reload } = useLoad(
    () => api('/config', { schema: adminConfigListSchema }),
    'config',
  );
  const canEdit = adminCan(me.role, 'manageConfig');
  if (!data) return <Loading error={error} onRetry={reload} />;
  return (
    <div className="stack">
      <PageHead
        title="Config"
        sub={
          canEdit
            ? 'Changes apply within seconds and are recorded in the audit log.'
            : 'Read-only for your role.'
        }
      />
      {data.items.map((item) => (
        <ConfigRow key={item.key} item={item} canEdit={canEdit} onSaved={reload} />
      ))}
    </div>
  );
}

function ConfigRow({
  item,
  canEdit,
  onSaved,
}: {
  item: AdminConfigItem;
  canEdit: boolean;
  onSaved: () => void;
}) {
  const uid = useId();
  const [value, setValue] = useState(item.value);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const dirty = value !== item.value;

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await api(`/config/${item.key}`, {
        method: 'PUT',
        body: { value },
        schema: adminConfigItemSchema,
      });
      setMsg({ tone: 'success', text: 'Saved.' });
      onSaved();
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof Error ? e.message : 'Could not save' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card stack" style={{ gap: 10 }}>
      <div className="spread">
        <div>
          <h3 id={`${uid}-name`} style={{ marginBottom: 2 }}>
            {LABELS[item.key] ?? item.key}
          </h3>
          <div id={`${uid}-desc`} className="muted small">
            {item.description}
          </div>
        </div>
        <span className="mono muted">{item.key}</span>
      </div>
      {item.kind === 'boolean' ? (
        <label className="row">
          <input
            type="checkbox"
            checked={value === true}
            disabled={!canEdit}
            onChange={(e) => setValue(e.target.checked)}
            aria-labelledby={`${uid}-name`}
            aria-describedby={`${uid}-desc`}
          />
          {value ? 'On' : 'Off'}
        </label>
      ) : item.kind === 'bytes' ? (
        <div className="row">
          <label className="row">
            <input
              type="checkbox"
              checked={value === null}
              disabled={!canEdit}
              onChange={(e) => setValue(e.target.checked ? null : (item.effectiveValue as number))}
            />
            Server default{item.value === null ? ` (${bytes(item.effectiveValue as number)})` : ''}
          </label>
          {value !== null ? (
            <label className="row">
              <input
                className="input"
                type="number"
                min={0.1}
                step={0.1}
                style={{ width: 110 }}
                disabled={!canEdit}
                value={Math.round(((value as number) / GB) * 10) / 10}
                onChange={(e) => setValue(Math.round(Number(e.target.value) * GB))}
                aria-label="Quota in GB"
              />
              GB
            </label>
          ) : null}
        </div>
      ) : (
        <textarea
          className="input"
          maxLength={280}
          disabled={!canEdit}
          value={(value as string) ?? ''}
          placeholder="No notice"
          onChange={(e) => setValue(e.target.value)}
          aria-labelledby={`${uid}-name`}
          aria-describedby={`${uid}-desc`}
        />
      )}
      <div className="spread">
        <span className="muted small">
          {item.updatedAt
            ? `Changed ${dateTime(item.updatedAt)} by ${item.updatedBy ?? 'unknown'}`
            : 'Default — never changed'}
        </span>
        {canEdit ? (
          <div className="row">
            {dirty ? (
              <button className="btn small" onClick={() => setValue(item.value)}>
                Undo
              </button>
            ) : null}
            <button
              className="btn primary small"
              disabled={!dirty || busy}
              onClick={() => void save()}
            >
              {busy ? 'Saving…' : 'Save'}
            </button>
          </div>
        ) : null}
      </div>
      {msg ? <Notice tone={msg.tone}>{msg.text}</Notice> : null}
    </div>
  );
}
