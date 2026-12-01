// Training's template on forms.template (TR-42, FB-515): a short marked quiz for the slot training.quiz,
// with an answer key and a pass mark, so a course can pin it as it stands. The questions are examples.
const q = (id: string, type: string, label: string, more: Record<string, unknown> = {}) => ({ kind: 'question', id, key: id.replace(/-/g, '_'), type, label, dataClass: 'internal', ...more })

export default {
  key: 'training.quiz',
  name: 'training.forms.quiz-template.name',
  description: 'training.forms.quiz-template.description',
  slots: ['training.quiz'],
  retentionDays: 365, // not-policy: a starting value the theatre edits
  definition: {
    format: 1,
    pages: [
      {
        id: 'page-quiz',
        title: 'Questions',
        items: [
          q('first', 'choice.single', 'Who do you tell first when something goes wrong?', {
            options: [{ id: 'manager', label: 'The duty manager' }, { id: 'anyone', label: 'Whoever is nearest' }, { id: 'later', label: 'Nobody until the end of the night' }],
            answer: { correct: ['manager'], feedback: { wrong: 'The duty manager is in charge on the night: tell them first.' } },
          }),
          q('unsure', 'yesno', 'Should you carry on with a task you are unsure how to do safely?', { answer: { correct: false, feedback: { wrong: 'Stop and ask. Nobody minds.' } } }),
          q('where', 'text.short', 'Where is the first aid kit kept?', { help: 'Change this to a question about your own building.', answer: { correct: ['box office', 'the box office'] } }),
        ],
      },
    ],
    marking: { passMark: 3, show: 'score-and-feedback' }, // not-policy: an example pass mark the theatre edits
    presentation: { submitLabel: 'Send my answers' },
  },
}
