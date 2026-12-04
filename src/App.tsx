import { useCallback, useRef, useState } from 'react';
import Dashboard from './components/Dashboard';
import PredictionHistory from './ml/components/PredictionHistory';
import SignInDialog from './ml/components/SignInDialog';
import TelcoPredictor from './ml/components/TelcoPredictor';
import './ml/ml.css';

type View = 'merchant' | 'predictor' | 'history';

function App() {
  const [view, setView] = useState<View>('merchant');
  const [username, setUsername] = useState<string | null>(null);
  const [authorization, setAuthorization] = useState<string | null>(null);
  const authorizationRef = useRef<string | null>(null);
  const [signInOpen, setSignInOpen] = useState(false);

  const clearAuthentication = useCallback((failedAuthorization?: string) => {
    if (failedAuthorization && authorizationRef.current !== failedAuthorization) return;
    authorizationRef.current = null;
    setUsername(null);
    setAuthorization(null);
  }, []);

  function completeSignIn(name: string, basicHeader: string) {
    authorizationRef.current = basicHeader;
    setUsername(name);
    setAuthorization(basicHeader);
    setSignInOpen(false);
  }

  return <>
    <header className="app-navigation">
      <div className="app-brand"><span className="app-brand-mark">CS</span><div><strong>Customer Churn Shield</strong><small>Engagement intelligence</small></div></div>
      <nav className="app-nav-links" aria-label="Main navigation">
        <button className={view === 'merchant' ? 'active' : ''} onClick={() => setView('merchant')}>Merchant Risk Analytics</button>
        <button className={view === 'predictor' ? 'active' : ''} onClick={() => setView('predictor')}>ML Churn Predictor</button>
        <button className={view === 'history' ? 'active' : ''} onClick={() => setView('history')}>Prediction History</button>
      </nav>
      <div className="app-account">{username ? <><span title={`Signed in as ${username}`}>{username}</span><button onClick={() => clearAuthentication()}>Sign out</button></> : <button onClick={() => setSignInOpen(true)}>Sign in</button>}</div>
    </header>
    {view === 'merchant' && <Dashboard />}
    {view === 'predictor' && <TelcoPredictor authorization={authorization} onSignIn={() => setSignInOpen(true)} onUnauthorized={clearAuthentication} />}
    {view === 'history' && <PredictionHistory key={username ?? 'signed-out'} authorization={authorization} onSignIn={() => setSignInOpen(true)} onUnauthorized={clearAuthentication} />}
    {signInOpen && <SignInDialog onSignedIn={completeSignIn} onClose={() => setSignInOpen(false)} />}
  </>;
}

export default App;
