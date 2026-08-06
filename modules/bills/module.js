// Stub: recurring bills (expenses plus a repeat rule).
async function today() {
  return null;
}

async function report() {
  return '';
}

export default {
  id: 'bills',
  title: 'Bills',
  icon: '🧾',
  path: './modules/bills/page.html',
  today,
  report,
};
