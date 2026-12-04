import { useState, type FormEvent } from 'react';
import { signIn } from '../apiClient';

interface SignInDialogProps {
  onSignedIn: (username: string, authorization: string) => void;
  onClose: () => void;
}

export default function SignInDialog({ onSignedIn, onClose }: SignInDialogProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const authorization = await signIn(username, password);
      setPassword('');
      onSignedIn(username.trim(), authorization);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign-in failed. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="ml-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="ml-modal" role="dialog" aria-modal="true" aria-labelledby="signin-title">
      <button className="ml-modal-close" type="button" aria-label="Close sign-in" onClick={onClose}>×</button>
      <h2 id="signin-title">Sign in to the churn API</h2>
      <p>Use your Django account to submit Telco predictions and view your history.</p>
      <form onSubmit={submit}>
        <label>Username<input autoComplete="username" required value={username} onChange={event => setUsername(event.target.value)} /></label>
        <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} /></label>
        {error && <p className="ml-alert error" role="alert">{error}</p>}
        <button className="ml-button primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <small>Credentials are used in memory for this page session only. Use HTTPS outside local development.</small>
    </section>
  </div>;
}
