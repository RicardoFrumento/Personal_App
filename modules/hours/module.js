// Stub: project hours log. Will later consume focus sessions tagged with a project.
async function today() {
  return null;
}

async function report() {
  return '';
}

export default {
  id: 'hours',
  title: 'Hours',
  icon: '⏱️',
  path: './modules/hours/page.html',
  today,
  report,
};
