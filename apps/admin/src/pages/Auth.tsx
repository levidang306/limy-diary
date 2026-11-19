import {
  ADMIN_PASSWORD_MIN,
  adminEnrollStartResponseSchema,
  type AdminEnrollStartResponse,
} from '@limy/contracts';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

import { api } from '../api';
import { Notice } from '../components/ui';

const codeProps = {
  inputMode: 'numeric' as const,
  autoComplete: 'one-time-code',
  pattern: '\\d{6}',
  maxLength: 6,
  placeholder: '123456',
};

export function LoginPage({ ended, onDone }: { ended: boolean; onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totp, setTotp] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <main className="auth">
      <form
        className="card"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            await api('/auth/login', { method: 'POST', body: { email, password, totp } });
            onDone();
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Sign-in failed');
            setTotp('');
          } finally {
            setBusy(false);
          }
        }}
      >
        <div>
          <h1>Limy admin</h1>
          <p className="muted" style={{ margin: '4px 0 0' }}>
            For the Limy team only. You’ll only ever see account metadata — diaries are end-to-end
            encrypted.
          </p>
        </div>
        {ended ? <Notice>Your session ended. Please sign in again.</Notice> : null}
        <label className="field">
          Email
          <input
            className="input"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoFocus
          />
        </label>
        <label className="field">
          Password
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        <label className="field">
          Code from your authenticator app
          <input
            className="input mono"
            {...codeProps}
            value={totp}
            onChange={(e) => setTotp(e.target.value.replace(/\D/g, ''))}
            required
          />
        </label>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <button className="btn primary" disabled={busy || totp.length !== 6}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </main>
  );
}

/** One-time enrolment: authenticator app (QR) + password, confirmed with a first code. */
export function EnrollPage({ token, onDone }: { token: string; onDone: () => void }) {
  const [start, setStart] = useState<AdminEnrollStartResponse | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [again, setAgain] = useState('');
  const [totp, setTotp] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    api('/auth/enroll/start', {
      method: 'POST',
      body: { token },
      schema: adminEnrollStartResponseSchema,
    })
      .then(async (s) => {
        if (!live) return;
        setStart(s);
        setQr(
          await QRCode.toDataURL(s.otpauthUri, {
            margin: 0,
            width: 352,
            color: { dark: '#3B2F2F' },
          }),
        );
      })
      .catch(
        (e: unknown) =>
          live && setFailed(e instanceof Error ? e.message : 'This link doesn’t work'),
      );
    return () => {
      live = false;
    };
  }, [token]);

  if (failed)
    return (
      <main className="auth">
        <div className="card">
          <h1>Link not valid</h1>
          <Notice tone="error">{failed}</Notice>
          <p className="muted">Ask a super admin for a new enrolment link.</p>
        </div>
      </main>
    );
  if (!start) return <main className="auth">Preparing your account…</main>;

  const mismatch = again.length > 0 && again !== password;
  return (
    <main className="auth">
      <form
        className="card"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            await api('/auth/enroll/finish', { method: 'POST', body: { token, password, totp } });
            onDone();
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Something went wrong');
            setTotp('');
            setBusy(false);
          }
        }}
      >
        <div>
          <h1>Welcome, {start.displayName}</h1>
          <p className="muted" style={{ margin: '4px 0 0' }}>
            Set up your admin account for <strong>{start.email}</strong>.
          </p>
        </div>
        <div className="stack" style={{ gap: 8 }}>
          <strong>1. Scan this with your authenticator app</strong>
          {qr ? <img className="qr" src={qr} alt="QR code for your authenticator app" /> : null}
          <details>
            <summary className="small muted">Can’t scan? Enter the key instead</summary>
            <p className="mono" style={{ wordBreak: 'break-all' }}>
              {start.secret.replace(/(.{4})/g, '$1 ').trim()}
            </p>
          </details>
        </div>
        <strong>2. Choose a password</strong>
        <label className="field">
          Password (at least {ADMIN_PASSWORD_MIN} characters)
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            minLength={ADMIN_PASSWORD_MIN}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        <label className="field">
          Password again
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            value={again}
            onChange={(e) => setAgain(e.target.value)}
            required
            aria-invalid={mismatch}
          />
        </label>
        {mismatch ? (
          <span className="small" style={{ color: 'var(--danger)' }}>
            The passwords don’t match.
          </span>
        ) : null}
        <label className="field">
          3. Enter the code your app shows
          <input
            className="input mono"
            {...codeProps}
            value={totp}
            onChange={(e) => setTotp(e.target.value.replace(/\D/g, ''))}
            required
          />
        </label>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <button
          className="btn primary"
          disabled={
            busy || totp.length !== 6 || password.length < ADMIN_PASSWORD_MIN || password !== again
          }
        >
          {busy ? 'Setting up…' : 'Finish and sign in'}
        </button>
      </form>
    </main>
  );
}
