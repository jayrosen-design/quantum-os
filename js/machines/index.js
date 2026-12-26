// The collection, in page order. Heavy content for each machine lives in ./<id>/data.js and ./<id>/model.js and is
// loaded only when its page opens. tone picks the studio: machines run by wires and cold are shown in daylight,
// machines run by light are shown in the dark.
export const FAMILIES = {
  superconducting: 'Superconducting circuits',
  spin: 'Silicon spin qubits',
  topological: 'Topological qubits',
  ion: 'Trapped ions',
  atom: 'Neutral atoms',
  photon: 'Photonics',
};

const m = (id, maker, name, family, tone, ground, accent, deep) => ({ id, maker, name, family, tone, ground, accent, deep });

export const MACHINES = [
  m('ibm', 'IBM', 'Quantum System Two', 'superconducting', 'light', '#e9edf2', '#0b4fd8', '#0a1630'),
  m('google', 'Google', 'Willow', 'superconducting', 'light', '#f4f2ee', '#b8321f', '#24100c'),
  m('microsoft', 'Microsoft', 'Majorana 2', 'topological', 'light', '#dcebf0', '#00617a', '#03222b'),
  m('rigetti', 'Rigetti', 'Cepheus', 'superconducting', 'light', '#f1e9ea', '#a3213f', '#2a0911'),
  m('dwave', 'D-Wave', 'Advantage2', 'superconducting', 'light', '#dfe6f3', '#123f9e', '#08142f'),
  m('ionq', 'IonQ', 'Tempo', 'ion', 'dark', '#081c36', '#86c8ff', '#081c36'),
  m('infleqtion', 'Infleqtion', 'Sqale', 'atom', 'dark', '#2c0812', '#ff9d92', '#2c0812'),
  m('quantinuum', 'Quantinuum', 'Helios', 'ion', 'dark', '#042c31', '#74e4df', '#042c31'),
  m('quera', 'QuEra', 'Aquila', 'atom', 'dark', '#17123b', '#b9afff', '#17123b'),
  m('psiquantum', 'PsiQuantum', 'Omega', 'photon', 'dark', '#141619', '#f0dcae', '#141619'),
  m('xanadu', 'Xanadu', 'Aurora', 'photon', 'dark', '#0c2a3c', '#a5dcff', '#0c2a3c'),
  m('pasqal', 'Pasqal', 'Orion', 'atom', 'dark', '#3a0f06', '#ffb393', '#3a0f06'),
  m('atom', 'Atom Computing', 'AC1000', 'atom', 'dark', '#06291d', '#93efb9', '#06291d'),
  m('amazon', 'Amazon', 'Ocelot', 'superconducting', 'light', '#f5eee1', '#8f4a00', '#241503'),
  m('intel', 'Intel', 'Tunnel Falls', 'spin', 'light', '#e6eef0', '#005474', '#031d29'),
  m('iqm', 'IQM', 'Radiance', 'superconducting', 'light', '#eeeaf5', '#53349f', '#160c30'),
];
export const byId = (id) => MACHINES.find((x) => x.id === id);
