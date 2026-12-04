import { useCallback, useEffect, useState } from 'react';
import { ApiClientError, getPredictionHistory } from '../apiClient';
import type { PredictionHistoryPage } from '../telcoTypes';

interface PredictionHistoryProps { authorization: string | null; onSignIn: () => void; onUnauthorized: () => void }

export default function PredictionHistory({ authorization, onSignIn, onUnauthorized }: PredictionHistoryProps) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<PredictionHistoryPage | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (pageNumber: number) => {
    if (!authorization) { setData(null); return; }
    setBusy(true); setError('');
    try { setData(await getPredictionHistory(pageNumber, authorization)); }
    catch (cause) {
      if (cause instanceof ApiClientError && cause.status === 401) onUnauthorized();
      setError(cause instanceof Error ? cause.message : 'Could not load prediction history.');
    } finally { setBusy(false); }
  }, [authorization, onUnauthorized]);

  useEffect(() => { void load(page); }, [load, page]);

  if (!authorization) return <div className="ml-page"><div className="ml-page-heading"><div><span className="ml-eyebrow">YOUR ACCOUNT</span><h1>Prediction History</h1><p>Review IBM Telco predictions created by your account.</p></div></div><section className="ml-empty"><h2>Sign in to view your history</h2><p>History is private to the authenticated account.</p><button className="ml-button primary" onClick={onSignIn}>Sign in</button></section></div>;

  return <div className="ml-page"><div className="ml-page-heading"><div><span className="ml-eyebrow">YOUR ACCOUNT</span><h1>Prediction History</h1><p>IBM Telco benchmark prediction records saved for your account.</p></div>{data && <span className="ml-count-pill">{data.count} records</span>}</div>
    {error && <p className="ml-alert error" role="alert">{error}</p>}
    {busy && <p className="ml-loading" role="status">Loading prediction history…</p>}
    {!busy && data && data.results.length === 0 && <section className="ml-empty"><h2>No predictions yet</h2><p>Run a Telco prediction to see it listed here.</p></section>}
    {data && data.results.length > 0 && <div className="ml-table-wrap"><table className="ml-table"><thead><tr><th scope="col">Created</th><th scope="col">Predicted class</th><th scope="col">Churn probability</th><th scope="col">Threshold</th><th scope="col">Model</th></tr></thead><tbody>{data.results.map(item => <tr key={item.id}><td>{new Date(item.created_at).toLocaleString()}</td><td><span className={`ml-class-badge ${item.predicted_class ? 'high' : 'low'}`}>{item.predicted_label}</span></td><td>{(Number(item.churn_probability) * 100).toFixed(1)}%</td><td>{(Number(item.decision_threshold) * 100).toFixed(1)}%</td><td>{item.model_name}</td></tr>)}</tbody></table></div>}
    <nav className="ml-pagination" aria-label="Prediction history pages"><button className="ml-button secondary" disabled={busy || !data?.previous} onClick={() => setPage(value => Math.max(1, value - 1))}>Previous</button><span>Page {page}{data?.count ? ` · ${data.count} total` : ''}</span><button className="ml-button secondary" disabled={busy || !data?.next} onClick={() => setPage(value => value + 1)}>Next</button></nav>
  </div>;
}
