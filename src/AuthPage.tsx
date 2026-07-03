import { useState, FormEvent } from 'react';
import { useAuth } from './contexts/AuthContext';

export default function AuthPage() {
  const { signIn, signUp } = useAuth();
  const [mode,     setMode]     = useState<'login' | 'signup'>('login');
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [error,    setError]    = useState('');
  const [info,     setInfo]     = useState('');
  const [busy,     setBusy]     = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(''); setInfo(''); setBusy(true);

    if (mode === 'login') {
      const { error } = await signIn(email, password);
      if (error) setError(error);
    } else {
      const { error } = await signUp(email, password);
      if (error) setError(error);
      else setInfo('Check your email to confirm your account, then sign in.');
    }
    setBusy(false);
  }

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="auth-brand">
          <span className="header-icon">📦</span>
          <h1>Boxmatch</h1>
        </div>
        <p className="auth-sub">
          {mode === 'login' ? 'Sign in to your account' : 'Create a free account'}
        </p>

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="field">
            <label>Email</label>
            <input
              type="email" required autoFocus
              value={email} onChange={e => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>
          <div className="field">
            <label>Password</label>
            <input
              type="password" required minLength={6}
              value={password} onChange={e => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>

          {error && <p className="field-error">{error}</p>}
          {info  && <p className="field-info">{info}</p>}

          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'login' ? 'Sign In' : 'Create Account'}
          </button>
        </form>

        <p className="auth-switch">
          {mode === 'login' ? (
            <>No account? <button className="link-btn" onClick={() => { setMode('signup'); setError(''); setInfo(''); }}>Sign up free</button></>
          ) : (
            <>Have an account? <button className="link-btn" onClick={() => { setMode('login'); setError(''); setInfo(''); }}>Sign in</button></>
          )}
        </p>

        {mode === 'signup' && (
          <div className="plan-preview">
            <p className="plan-preview-title">What you get</p>
            <ul>
              <li>✓ Free — 5 box types, 25 shipments/month, 3 devices</li>
              <li>✓ Pro — Unlimited boxes &amp; shipments, 3+ devices — <strong>$9/mo</strong></li>
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
