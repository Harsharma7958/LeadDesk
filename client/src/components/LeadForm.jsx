import { useState } from 'react';
import { api } from '../api.js';
import { BUDGETS } from '../constants.js';
import { validateLead } from '../validation.js';

const EMPTY = { name: '', email: '', phone: '', company: '', budget: '', message: '', website: '' };

export default function LeadForm() {
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  const set = (field) => (e) => setValues((v) => ({ ...v, [field]: e.target.value }));

  async function onSubmit(e) {
    e.preventDefault();
    setFormError('');
    const found = validateLead(values);
    setErrors(found);
    if (Object.keys(found).length) return; // stop here; the server would reject it anyway

    setSending(true);
    try {
      await api.submitLead(values);
      setDone(true);
      setValues(EMPTY);
    } catch (err) {
      if (err.errors) setErrors(err.errors); // the server found problems the browser missed
      else setFormError(err.status === 429 ? 'You have sent several enquiries recently. Please try again in an hour.' : err.message);
    } finally {
      setSending(false);
    }
  }

  if (done) {
    return (
      <div className="notice" role="status">
        <h2>Thanks, we have your enquiry</h2>
        <p>Someone from our team will contact you soon. If you send the form again within 24 hours, we update your existing enquiry instead of adding a new one.</p>
        <button type="button" className="btn-secondary" onClick={() => setDone(false)}>Send another enquiry</button>
      </div>
    );
  }

  const field = (id, label, input) => (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {input}
      {errors[id] && <p className="error" id={`${id}-error`}>{errors[id]}</p>}
    </div>
  );
  const common = (id) => ({ id, value: values[id], onChange: set(id), 'aria-invalid': Boolean(errors[id]), 'aria-describedby': errors[id] ? `${id}-error` : undefined });

  return (
    <form onSubmit={onSubmit} noValidate>
      {field('name', 'Full name', <input {...common('name')} autoComplete="name" />)}
      {field('email', 'Email', <input {...common('email')} type="email" autoComplete="email" />)}
      {field('phone', 'Mobile number', <input {...common('phone')} type="tel" inputMode="numeric" autoComplete="tel" placeholder="10 digits, e.g. 9876543210" />)}
      {field('company', 'Company', <input {...common('company')} autoComplete="organization" />)}
      {field('budget', 'Budget', (
        <select {...common('budget')}>
          <option value="">Choose a range</option>
          {BUDGETS.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
        </select>
      ))}
      {field('message', 'How can we help?', <textarea {...common('message')} rows={5} />)}

      {/* Honeypot: hidden from people (moved off-screen, skipped by keyboard and screen readers). Bots fill it in. */}
      <div className="hp" aria-hidden="true">
        <label htmlFor="website">Leave this field empty</label>
        <input id="website" name="website" tabIndex={-1} autoComplete="off" value={values.website} onChange={set('website')} />
      </div>

      {formError && <p className="error" role="alert">{formError}</p>}
      <button type="submit" disabled={sending}>{sending ? 'Sending…' : 'Send enquiry'}</button>
    </form>
  );
}
