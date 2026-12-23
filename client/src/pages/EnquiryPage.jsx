import LeadForm from '../components/LeadForm.jsx';

export default function EnquiryPage() {
  return (
    <main className="page narrow">
      <h1>Tell us what you need</h1>
      <p className="lead-in">Fill in the form and our team will reply within one working day.</p>
      <LeadForm />
      <p className="footer-link"><a href="/admin">Staff login</a></p>
    </main>
  );
}
