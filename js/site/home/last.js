// The last word: what these machines are likely to do, and what they are not.
const RSA25 = 'https://arxiv.org/abs/2505.15917';
const RSA26 = 'https://arxiv.org/abs/2602.11457';
const CAT26 = 'https://arxiv.org/abs/2610.37839';
const NIST = 'https://www.nist.gov/news-events/news/2024/08/nist-releases-first-3-finalized-post-quantum-encryption-standards';
const out = (url, text) => `<a href="${url}" rel="noopener" target="_blank">${text}</a>`;

export const html = `
<section class="band last">
  <div class="wrap">
    <h2>What to expect</h2>
    <ul>
      <li><h3>They won’t replace your computer.</h3>
        <p class="lede">Quantum computers are slow at ordinary work. Email, video and most sums will stay on normal chips, which will hand over only the few problems that suit a quantum machine.</p></li>
      <li><h3>They should be very good at a few hard things.</h3>
        <p class="lede">The clearest is working out how molecules and materials behave, because those follow quantum rules to begin with. Another is breaking some of today’s encryption, so ${out(NIST, 'new standards')} built to resist them are already out.</p></li>
      <li><h3>The most useful machines are still ahead.</h3>
        <p class="lede">Breaking one common kind of encryption was estimated to need ${out(RSA25, 'just under a million qubits')} in 2025. Preprints in 2026 say ${out(RSA26, 'fewer than 100,000')}, or ${out(CAT26, 'about 23,000')} of a special kind. No machine on this page is close, and nobody can give you a date.</p></li>
    </ul>
  </div>
</section>`;
