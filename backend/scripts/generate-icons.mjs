import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '../../frontend/public/icons');

const C = {
  green: '#123c2b',
  greenSoft: '#1d5a41',
  cream: '#f7f5ef',
  amber: '#e7a33c'
};

const clipboard = `
  <rect x="176" y="88" width="160" height="58" rx="29" fill="${C.amber}"/>
  <rect x="212" y="108" width="88" height="18" rx="9" fill="${C.green}"/>
  <rect x="132" y="122" width="248" height="306" rx="38" fill="${C.cream}"/>
  <circle cx="188" cy="214" r="18" fill="${C.green}"/>
  <path d="M180 214 l6 7 l12 -15" fill="none" stroke="${C.cream}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="224" y="198" width="112" height="30" rx="15" fill="${C.green}"/>
  <circle cx="188" cy="278" r="18" fill="${C.green}"/>
  <path d="M180 278 l6 7 l12 -15" fill="none" stroke="${C.cream}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
  <rect x="224" y="262" width="88" height="30" rx="15" fill="${C.greenSoft}"/>
  <circle cx="188" cy="342" r="18" fill="none" stroke="${C.green}" stroke-width="7"/>
  <rect x="224" y="326" width="104" height="30" rx="15" fill="${C.greenSoft}"/>
`;

const roundSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="112" fill="${C.green}"/>
  ${clipboard}
</svg>`;

const maskableSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${C.green}"/>
  <g transform="translate(51.2 51.2) scale(0.8)">${clipboard}</g>
</svg>`;

async function render(svg, size, filename) {
  await sharp(Buffer.from(svg)).resize(size, size).png().toFile(path.join(outDir, filename));
  console.log(`[icons] ${filename}`);
}

await fs.mkdir(outDir, { recursive: true });
await render(roundSvg, 192, 'icon-192.png');
await render(roundSvg, 512, 'icon-512.png');
await render(maskableSvg, 512, 'icon-maskable-512.png');
await render(roundSvg, 180, 'apple-touch-icon.png');
