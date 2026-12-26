// The companies' own logos, shown only to say whose machine is on screen. Each file comes in dark ink for light surfaces
// and in white for dark ones; brand colours are left as they are. logos/sources.txt says where every file came from.
const RATIO = { // width over height
  ibm: 2.644, google: 8.295, microsoft: 4.617, rigetti: 2.971, dwave: 4.529, ionq: 2.829, infleqtion: 3.347, quantinuum: 5.937,
  quera: 3.538, psiquantum: 5.319, xanadu: 3.849, pasqal: 3.38, 'pasqal-mark': 1.004, atom: 3.876, amazon: 1.604, intel: 2.547, iqm: 2.789,
};
const url = (file) => new URL(`../../logos/${file}.svg`, import.meta.url).href;

/** A picture for the page. Wide and tall logos get the same area, so they look equally large. */
export const logoHtml = ({ id, maker, tone }) => {
  const r = RATIO[id];
  return `<img class="logo" src="${url(`${id}-${tone === 'dark' ? 'white' : 'dark'}`)}" alt="${maker}" width="${Math.round(100 * r ** 0.5)}" height="${Math.round(100 / r ** 0.5)}" style="--r:${r}">`;
};

/** Artwork for a 3D model, ready to paint: const LOGO = await loadLogo('ibm-white'). A logo that fails to load is left out. */
export async function loadLogo(file) {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.src = url(file);
  try {
    await img.decode();
    return { img, r: RATIO[file.replace(/-(dark|white)$/, '')] };
  } catch {
    return null;
  }
}

/** Paints a logo on a canvas, w wide, with its top left corner at x, y. color replaces every ink, for signs that glow. */
export function stamp(g, logo, x, y, w, color) {
  if (!logo) return;
  const h = w / logo.r;
  if (!color) { g.drawImage(logo.img, x, y, w, h); return; }
  const c = document.createElement('canvas');
  c.width = Math.ceil(w);
  c.height = Math.ceil(h);
  const o = c.getContext('2d');
  o.drawImage(logo.img, 0, 0, c.width, c.height);
  o.globalCompositeOperation = 'source-in';
  o.fillStyle = color;
  o.fillRect(0, 0, c.width, c.height);
  g.drawImage(c, x, y, w, h);
}

/** A logo printed on a surface: a thin picture w wide that faces +z. lit makes it glow a little. */
export function decal(kit, logo, w, { lit = 0, geometry = null } = {}) {
  const { THREE } = kit;
  const r = logo ? logo.r : 1;
  const map = kit.texture(1024, Math.ceil(1024 / r), (g, cw) => stamp(g, logo, 0, 0, cw));
  const o = new THREE.Mesh(geometry || new THREE.PlaneGeometry(w, w / r), new THREE.MeshStandardMaterial({
    map, transparent: true, depthWrite: false, roughness: 0.6, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: lit,
  }));
  o.visible = Boolean(logo);
  return o;
}

/** A small black name plate with the logo on it, centred on 0, 0 and facing +z. */
export const nameplate = (kit, logo, w) => {
  const h = w / (logo ? logo.r : 4) + w * 0.12;
  return kit.group(kit.box(w * 1.16, h, 0.03, 'black', 0.012), kit.at(decal(kit, logo, w, { lit: 0.75 }), 0, 0, 0.018));
};
