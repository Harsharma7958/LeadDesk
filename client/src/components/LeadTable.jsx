import { STATUSES, budgetLabel, formatDate } from '../constants.js';

function WebhookBadge({ lead, onRetry }) {
  const w = lead.webhook;
  if (!w || w.state === 'none') return null;
  return (
    <div className={`hook hook-${w.state}`}>
      {w.state === 'sent' && 'Webhook sent'}
      {w.state === 'pending' && 'Webhook sending…'}
      {w.state === 'failed' && (
        <>
          Webhook failed{w.lastError ? ` (${w.lastError})` : ''}{' '}
          <button type="button" className="link" onClick={() => onRetry(lead._id)}>Retry</button>
        </>
      )}
    </div>
  );
}

export default function LeadTable({ leads, onStatus, onRetry }) {
  if (leads.length === 0) return null;
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Received</th>
            <th>Contact</th>
            <th>Company and budget</th>
            <th>Message</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {leads.map((lead) => (
            <tr key={lead._id}>
              <td>{formatDate(lead.createdAt)}
                {lead.submissionCount > 1 && <div className="muted">Sent {lead.submissionCount} times</div>}
              </td>
              <td><strong>{lead.name}</strong><div>{lead.email}</div><div>{lead.phone}</div></td>
              <td>{lead.company}<div className="muted">{budgetLabel(lead.budget)}</div></td>
              <td className="msg">{lead.message}</td>
              <td>
                <label className="sr-only" htmlFor={`s-${lead._id}`}>Status for {lead.name}</label>
                <select id={`s-${lead._id}`} className={`status status-${lead.status}`} value={lead.status} onChange={(e) => onStatus(lead._id, e.target.value)}>
                  {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
                <WebhookBadge lead={lead} onRetry={onRetry} />
                <details>
                  <summary>History</summary>
                  <ul className="history">
                    {lead.statusHistory.map((h, i) => <li key={i}><strong>{h.status}</strong> on {formatDate(h.at)}</li>)}
                  </ul>
                </details>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
