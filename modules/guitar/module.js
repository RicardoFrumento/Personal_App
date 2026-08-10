export const COL = 'guitar';

// today()/report() land in step 5 once the trainer, changes drill, and
// practice log are producing col:guitar records to summarize.
async function today() {
  return null;
}

async function report() {
  return '';
}

export default {
  id: 'guitar',
  title: 'Guitar',
  icon: '🎸',
  path: './modules/guitar/page.html',
  today,
  report,
};
