// Values must match server/src/constants.js
export const BUDGETS = [
  { value: 'under-50k', label: 'Under ₹50,000' },
  { value: '50k-2l', label: '₹50,000 to ₹2,00,000' },
  { value: '2l-10l', label: '₹2,00,000 to ₹10,00,000' },
  { value: 'above-10l', label: 'Above ₹10,00,000' },
];
export const STATUSES = ['new', 'contacted', 'qualified', 'lost'];
export const budgetLabel = (v) => BUDGETS.find((b) => b.value === v)?.label ?? v;
export const formatDate = (d) =>
  new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
