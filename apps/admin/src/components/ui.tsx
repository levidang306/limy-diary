import { useEffect, useRef, useState, type ReactNode } from 'react';

import { titleCase } from '../format';

export function PageHead(props: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <h2>{props.title}</h2>
        {props.sub ? <p className="muted">{props.sub}</p> : null}
      </div>
      {props.children ? <div className="row">{props.children}</div> : null}
    </div>
  );
}

export function Stat(props: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="tile">
      <div className="label">{props.label}</div>
      <div className="value">{props.value}</div>
      {props.sub ? <div className="sub">{props.sub}</div> : null}
    </div>
  );
}

const TONE: Record<string, 'good' | 'warn' | 'bad' | 'neutral'> = {
  ACTIVE: 'good',
  OK: 'good',
  RESOLVED: 'good',
  SUSPENDED: 'warn',
  IN_REVIEW: 'warn',
  INVITED: 'warn',
  OPEN: 'bad',
  PENDING_DELETION: 'bad',
  DOWN: 'bad',
  DELETED: 'neutral',
  DISABLED: 'neutral',
  ARCHIVED: 'neutral',
  DISMISSED: 'neutral',
};

/** Status with a dot and a word — never colour alone. */
export function Badge({ status, label }: { status: string; label?: string }) {
  return (
    <span className={`badge ${TONE[status.toUpperCase()] ?? 'neutral'}`}>
      {label ?? titleCase(status)}
    </span>
  );
}

export function Notice(props: { tone?: 'error' | 'success'; children: ReactNode }) {
  return (
    <div
      className={`notice ${props.tone ?? ''}`}
      role={props.tone === 'error' ? 'alert' : 'status'}
    >
      {props.children}
    </div>
  );
}

export function Loading({ error, onRetry }: { error?: string | null; onRetry?: () => void }) {
  return error ? (
    <Notice tone="error">
      {error}{' '}
      {onRetry ? (
        <button className="link" onClick={onRetry}>
          Try again
        </button>
      ) : null}
    </Notice>
  ) : (
    <p className="muted">Loading…</p>
  );
}

/**
 * Confirmation for an action that changes something. A reason is always required (it goes into the
 * audit log); `confirmText` additionally asks the admin to type something (e.g. the email).
 */
export function ActionDialog(props: {
  title: string;
  body: ReactNode;
  action: string;
  danger?: boolean;
  confirmText?: string;
  onConfirm: (reason: string) => Promise<void>;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready =
    reason.trim().length >= 3 && (!props.confirmText || typed.trim() === props.confirmText);
  // A native modal <dialog>: the page behind is inert, focus stays inside, Escape closes it.
  // Focus goes back to the button that opened it.
  const ref = useRef<HTMLDialogElement>(null);
  // Read during the first render — by the effect, autoFocus has already moved focus inside.
  const [opener] = useState(() => document.activeElement as HTMLElement | null);
  useEffect(() => {
    ref.current?.showModal();
    return () => opener?.focus();
  }, [opener]);
  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        props.onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && props.onClose()}
    >
      <form
        className="stack"
        style={{ gap: 14 }}
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            await props.onConfirm(reason.trim());
            props.onClose();
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Something went wrong');
            setBusy(false);
          }
        }}
      >
        <h3 id="dialog-title">{props.title}</h3>
        <div className="muted">{props.body}</div>
        <label className="field">
          Reason (saved in the audit log)
          <textarea
            className="input"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={500}
            autoFocus
            required
          />
        </label>
        {props.confirmText ? (
          <label className="field">
            Type <span className="mono">{props.confirmText}</span> to confirm
            <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </label>
        ) : null}
        {error ? <Notice tone="error">{error}</Notice> : null}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn" onClick={props.onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className={`btn ${props.danger ? 'danger' : 'primary'}`}
            disabled={!ready || busy}
          >
            {busy ? 'Working…' : props.action}
          </button>
        </div>
      </form>
    </dialog>
  );
}
