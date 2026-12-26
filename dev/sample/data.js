// Shape reference for js/machines/<id>/data.js. Not published.
export default {
  tagline: 'One sentence that says what is special about this machine.',
  intro: 'Up to about 40 words: what it is, who runs it, and where it sits today.',
  facts: [
    { value: '156', label: 'qubits on the processor', source: 0 },
    { value: '15 mK', label: 'operating temperature', source: 0 },
    { value: '99.9%', label: 'median two-qubit gate fidelity', source: 0 },
    { value: '300 µs', label: 'typical memory time', source: 0 },
  ],
  chapters: [ // 5 to 7. id must match a part and a shot in model.js (or set part: 'other-part')
    { id: 'can', title: 'The vacuum can', label: 'Vacuum can', body: 'What it is and why it has to be there, in at most 45 words.', specs: [['Pressure', '10⁻⁶ mbar']] },
    { id: 'cold', title: 'Down to millikelvin', label: 'Mixing chamber', body: 'Text.' },
    { id: 'chip', title: 'The processor', label: 'Processor', body: 'Text.' },
  ],
  made: { title: 'How the chip is made', steps: [{ title: 'Grow the film', body: 'Text.' }, { title: 'Pattern it', body: 'Text.' }] },
  how: { title: 'How it computes', steps: [{ title: 'Reset', body: 'Text.' }, { title: 'Pulse', body: 'Text.' }] },
  software: {
    title: 'From Python to pulses',
    body: 'Two sentences.',
    stack: [{ name: 'Your program', what: 'Text' }, { name: 'Compiler', what: 'Text' }, { name: 'Control', what: 'Text' }],
    code: { file: 'bell.py', source: 'print("hello")' },
    access: 'Who can use it and how.',
  },
  reality: { proven: [{ text: 'A peer-reviewed result.', source: 0 }], open: [{ text: 'An open question.' }] },
  emulator: { qubits: 156, topology: 'heavy-hex', p1: 0.0003, p2: 0.003, readout: 0.01, gate1ns: 36, gate2ns: 68, note: 'Based on published medians.' },
  sources: [{ title: 'Title', publisher: 'Publisher', date: '2026', url: 'https://example.com' }],
};
