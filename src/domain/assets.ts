import type { AssetRecord } from './types';

const svg = (body: string, w = 400, h = 400) =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${body}</svg>`,
  )}`;

export interface CrestSpec {
  id: string;
  letter: string;
  name: string;
  from: string;
  to: string;
  ink: string;
  motif: 'bolt' | 'peaks' | 'crown' | 'crown2' | 'flame' | 'hex' | 'fang' | 'comet';
}

const crest = (s: CrestSpec) => {
  const motifs: Record<CrestSpec['motif'], string> = {
    bolt: '<path d="M196 92 120 218h62l-22 100 100-140h-66l34-86z" fill="currentColor" opacity=".92"/>',
    peaks:
      '<path d="M84 292 166 148l42 70 32-52 76 126z" fill="currentColor" opacity=".9"/><path d="M148 292l44-74 34 48 22-30 36 56z" fill="#000" opacity=".22"/>',
    crown:
      '<path d="M92 190l18 96h180l18-96-66 42-42-74-42 74z" fill="currentColor" opacity=".92"/><circle cx="200" cy="140" r="10" fill="currentColor"/>',
    crown2:
      '<path d="M96 168l28 118h152l28-118-58 46-46-88-46 88z" fill="currentColor" opacity=".92"/><rect x="120" y="300" width="160" height="14" fill="currentColor" opacity=".6"/>',
    flame:
      '<path d="M200 78c18 62 68 72 68 142 0 56-34 90-68 90s-68-34-68-90c0-38 26-56 38-92 14 18 22 30 30 52 10-34 0-62 0-102z" fill="currentColor" opacity=".92"/>',
    hex: '<path d="M200 84l88 50v100l-88 50-88-50V134z" fill="none" stroke="currentColor" stroke-width="18"/><path d="M200 148l46 26v52l-46 26-46-26v-52z" fill="currentColor" opacity=".8"/>',
    fang:
      '<path d="M120 124l80 44 80-44-18 132-62 54-62-54z" fill="currentColor" opacity=".92"/><path d="M158 190l42 120 42-120-42 26z" fill="#000" opacity=".3"/>',
    comet:
      '<circle cx="224" cy="176" r="54" fill="currentColor"/><path d="M186 206 78 294l112-50zM196 220 104 316l104-58z" fill="currentColor" opacity=".5"/>',
  };
  return svg(
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${s.from}"/><stop offset="1" stop-color="${s.to}"/></linearGradient></defs>
    <path d="M200 22 340 82v134c0 92-62 144-140 168C122 360 60 308 60 216V82z" fill="url(#g)"/>
    <path d="M200 38 324 90v125c0 80-54 126-124 148C130 341 76 295 76 215V90z" fill="none" stroke="${s.ink}" stroke-opacity=".55" stroke-width="3"/>
    <g color="${s.ink}">${motifs[s.motif]}</g>
    <text x="200" y="386" text-anchor="middle" font-family="Barlow Condensed, sans-serif" font-size="26" font-weight="700" letter-spacing="6" fill="${s.ink}" opacity=".9">${s.letter}</text>`,
  );
};

const portrait = (opts: {
  id: string;
  skin: string;
  hair: string;
  jersey: string;
  jersey2: string;
  cap: string;
  bg1: string;
  bg2: string;
  number: string;
  facial?: 'beard' | 'clean' | 'stubble';
}) => {
  const beard =
    opts.facial === 'beard'
      ? `<path d="M248 306c0 46 20 62 52 62s52-16 52-62c-8 28-28 40-52 40s-44-12-52-40z" fill="${opts.hair}"/>`
      : opts.facial === 'stubble'
        ? `<path d="M250 312c6 38 26 52 50 52s44-14 50-52c-14 20-30 28-50 28s-36-8-50-28z" fill="${opts.hair}" opacity=".45"/>`
        : '';
  return svg(
    `<defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${opts.bg1}"/><stop offset="1" stop-color="${opts.bg2}"/></linearGradient>
      <linearGradient id="jer" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${opts.jersey}"/><stop offset="1" stop-color="${opts.jersey2}"/></linearGradient>
      <radialGradient id="glow" cx=".5" cy=".32" r=".6"><stop offset="0" stop-color="#fff" stop-opacity=".25"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="600" height="800" fill="url(#bg)"/>
    <rect width="600" height="800" fill="url(#glow)"/>
    <g opacity=".18" stroke="#fff" stroke-width="1"><path d="M0 620 600 420M0 700 600 500M0 780 600 580M120 800 600 620M260 800 600 700"/></g>
    <circle cx="300" cy="332" r="150" fill="#000" opacity=".14"/>
    <path d="M300 236c-64 0-102 44-102 108 0 24 8 44 20 58l-12 22c-46 14-92 42-108 96v280h404V520c-16-54-62-82-108-96l-12-22c12-14 20-34 20-58 0-64-38-108-102-108z" fill="url(#jer)"/>
    <path d="M300 236c-64 0-102 44-102 108 0 24 8 44 20 58 14 10 28 14 38 14h88c10 0 24-4 38-14 12-14 20-34 20-58 0-64-38-108-102-108z" fill="${opts.skin}"/>
    <path d="M198 344c0-58 38-108 102-108s102 50 102 108c0 6-2 12-4 18-6-52-40-88-98-88s-92 36-98 88c-2-6-4-12-4-18z" fill="${opts.hair}"/>
    <path d="M216 286c18-30 48-44 84-44s66 14 84 44c-16-14-44-22-84-22s-68 8-84 22z" fill="${opts.cap}"/>
    <path d="M216 284h168c8 0 14 8 12 15l-4 10H208l-4-10c-2-7 4-15 12-15z" fill="${opts.cap}"/>
    <circle cx="264" cy="330" r="6" fill="#14171b"/><circle cx="336" cy="330" r="6" fill="#14171b"/>
    <path d="M282 352c10 8 26 8 36 0" stroke="#14171b" stroke-width="5" fill="none" stroke-linecap="round"/>
    ${beard}
    <path d="M196 470c30-24 68-36 104-36s74 12 104 36l-30 100h-148z" fill="#000" opacity=".12"/>
    <text x="300" y="586" text-anchor="middle" font-family="Anton, Impact, sans-serif" font-size="104" fill="#fff" opacity=".22">${opts.number}</text>
    <path d="M120 800c10-110 70-166 180-166s170 56 180 166z" fill="#000" opacity=".18"/>`,
    600,
    800,
  );
};

const icon = (body: string) =>
  svg(
    `<g fill="none" stroke="#e9edf2" stroke-width="14" stroke-linecap="round" stroke-linejoin="round">${body}</g>`,
    120,
    120,
  );

export const CRESTS: CrestSpec[] = [
  { id: 'crest-nova', letter: 'NOVA', name: 'Nova', from: '#00e0ff', to: '#0466a8', ink: '#eafcff', motif: 'bolt' },
  { id: 'crest-titans', letter: 'TITANS', name: 'Titans', from: '#ff8a1f', to: '#a02c05', ink: '#fff4e6', motif: 'peaks' },
  { id: 'crest-regal', letter: 'REGAL', name: 'Regal', from: '#e7c56b', to: '#8a6416', ink: '#fff9e8', motif: 'crown' },
  { id: 'crest-crown', letter: 'CROWN', name: 'Crown', from: '#4056c9', to: '#151f5c', ink: '#e9edff', motif: 'crown2' },
  { id: 'crest-blaze', letter: 'BLAZE', name: 'Blaze', from: '#ff4b34', to: '#6e0d06', ink: '#fff1ec', motif: 'flame' },
  { id: 'crest-iron', letter: 'IRON', name: 'Iron', from: '#8a939e', to: '#2a3036', ink: '#f2f5f8', motif: 'hex' },
  { id: 'crest-vipers', letter: 'VIPERS', name: 'Vipers', from: '#b43cff', to: '#3d0a70', ink: '#f6e9ff', motif: 'fang' },
  { id: 'crest-comets', letter: 'COMETS', name: 'Comets', from: '#29b6ff', to: '#0b2c74', ink: '#e9f7ff', motif: 'comet' },
];

export const PORTRAITS = [
  portrait({ id: 'portrait-arjun', skin: '#c98b5e', hair: '#16120f', jersey: '#00b8e0', jersey2: '#023e63', cap: '#031f33', bg1: '#08202b', bg2: '#0a0d12', number: '07', facial: 'beard' }),
  portrait({ id: 'portrait-malik', skin: '#8a5a3b', hair: '#0d0b0a', jersey: '#ff7a1a', jersey2: '#7a2400', cap: '#2a1002', bg1: '#2a1206', bg2: '#0d0a08', number: '18', facial: 'stubble' }),
  portrait({ id: 'portrait-rowan', skin: '#e0b08a', hair: '#7b5a2e', jersey: '#d9b45c', jersey2: '#4b3810', cap: '#1a1406', bg1: '#20180a', bg2: '#0d0d0b', number: '03', facial: 'clean' }),
  portrait({ id: 'portrait-sloane', skin: '#f0c9a8', hair: '#c9a15e', jersey: '#3d55c9', jersey2: '#101a4a', cap: '#0a1130', bg1: '#0b1230', bg2: '#08080d', number: '22', facial: 'stubble' }),
  portrait({ id: 'portrait-kade', skin: '#a86a43', hair: '#201410', jersey: '#ff3b2f', jersey2: '#5c0b06', cap: '#200402', bg1: '#260806', bg2: '#0d0908', number: '11', facial: 'beard' }),
  portrait({ id: 'portrait-vance', skin: '#d9a077', hair: '#3b2a1a', jersey: '#a44cff', jersey2: '#3a0b6e', cap: '#180530', bg1: '#18082b', bg2: '#08070d', number: '09', facial: 'clean' }),
  portrait({ id: 'portrait-rafiq', skin: '#b97a52', hair: '#101010', jersey: '#26c9ff', jersey2: '#063a55', cap: '#03202e', bg1: '#061c28', bg2: '#070a0e', number: '45', facial: 'beard' }),
  portrait({ id: 'portrait-oconnor', skin: '#f2d0b4', hair: '#b4622a', jersey: '#7d8b97', jersey2: '#2b3238', cap: '#12161a', bg1: '#161c21', bg2: '#090b0e', number: '05', facial: 'stubble' }),
];

export const ICONS = [
  { id: 'icon-ball', name: 'Cricket ball', src: icon('<circle cx="60" cy="60" r="42"/><path d="M36 32c12 18 12 38 0 56M84 32c-12 18-12 38 0 56"/>') },
  { id: 'icon-bat', name: 'Bat', src: icon('<path d="M46 96 82 60M38 74l28-28c6-6 14-4 18 2l4 8c4 6 2 14-4 18L56 102c-6 6-14 4-18-2l-4-8c-4-6-2-14 4-18z"/><path d="M88 84l16 16"/>') },
  { id: 'icon-stumps', name: 'Stumps', src: icon('<path d="M30 92V28M60 92V28M90 92V28M22 34h76M22 26h76"/>') },
  { id: 'icon-trophy', name: 'Trophy', src: icon('<path d="M36 26h48v18c0 16-12 28-24 28S36 60 36 44zM84 32h14c0 12-8 20-18 20M36 32H22c0 12 8 20 18 20M60 72v18M40 100h40M46 90h28"/>') },
  { id: 'icon-six', name: 'Six', src: icon('<path d="M30 90 78 26M78 26H52M78 26v26"/><circle cx="34" cy="30" r="8"/>') },
  { id: 'icon-wicket', name: 'Wicket', src: icon('<path d="M32 100 88 30M82 22l16 16M40 44l14-8M52 60l14-8M64 76l14-8"/>') },
];

export const BACKGROUNDS = [
  {
    id: 'bg-stadium-night',
    name: 'Stadium night',
    src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#071420"/><stop offset=".55" stop-color="#0c1b22"/><stop offset="1" stop-color="#101a15"/></linearGradient><radialGradient id="lamp" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#eaffff" stop-opacity=".9"/><stop offset="1" stop-color="#eaffff" stop-opacity="0"/></radialGradient><linearGradient id="turf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b3b2c"/><stop offset="1" stop-color="#0a1712"/></linearGradient></defs><rect width="1920" height="1080" fill="url(#sky)"/><g opacity=".5">${[240, 640, 1280, 1680].map((x) => `<rect x="${x - 4}" y="120" width="8" height="250" fill="#1b2b34"/><circle cx="${x}" cy="120" r="180" fill="url(#lamp)"/>`).join('')}</g><path d="M0 700c280-110 600-150 960-150s680 40 960 150v380H0z" fill="url(#turf)"/><g stroke="#2f5c45" stroke-opacity=".4">${Array.from({ length: 12 }, (_, i) => `<path d="M${-200 + i * 210} 1080 ${760 + i * 40} 690"/>`).join('')}</g><ellipse cx="960" cy="860" rx="520" ry="140" fill="none" stroke="#d9e3d3" stroke-opacity=".25" stroke-width="3"/><rect x="915" y="790" width="90" height="220" fill="#b9a284" opacity=".4"/></svg>`,
    )}`,
  },
  {
    id: 'bg-abstract-grid',
    name: 'Studio grid',
    src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0a0e13"/><stop offset="1" stop-color="#131a22"/></linearGradient></defs><rect width="1920" height="1080" fill="url(#g)"/><g stroke="#2b3947" stroke-opacity=".35">${Array.from({ length: 28 }, (_, i) => `<path d="M${i * 80} 0V1080"/>`).join('')}${Array.from({ length: 16 }, (_, i) => `<path d="M0 ${i * 80}H1920"/>`).join('')}</g><circle cx="1480" cy="280" r="420" fill="none" stroke="#4cd7ff" stroke-opacity=".18" stroke-width="2"/><circle cx="1480" cy="280" r="280" fill="none" stroke="#ff5533" stroke-opacity=".16" stroke-width="2"/></svg>`,
    )}`,
  },
];

export const DEFAULT_ASSETS: AssetRecord[] = [
  ...CRESTS.map((c) => ({
    id: c.id,
    name: `${c.name} crest`,
    kind: 'crest' as const,
    src: crest(c),
    tags: ['team', 'logo', 'crest'],
    createdAt: '2026-01-01T00:00:00.000Z',
    license: 'Original — Cricket Motion Studio',
  })),
  ...PORTRAITS.map((p, i) => ({
    id: `portrait-${i + 1}`,
    name: ['Arjun Rehan', 'Malik Sarwar', 'Rowan Vale', 'Sloane Meyer', 'Kade Brookes', 'Vance Okoro', 'Rafiq Haddad', "O'Connor Pike"][i],
    kind: 'portrait' as const,
    src: p,
    tags: ['player', 'portrait'],
    createdAt: '2026-01-01T00:00:00.000Z',
    license: 'Original — Cricket Motion Studio',
  })),
  ...BACKGROUNDS.map((b) => ({
    id: b.id,
    name: b.name,
    kind: 'background' as const,
    src: b.src,
    tags: ['background', 'stage'],
    createdAt: '2026-01-01T00:00:00.000Z',
    license: 'Original — Cricket Motion Studio',
  })),
  ...ICONS.map((i) => ({
    id: i.id,
    name: i.name,
    kind: 'icon' as const,
    src: i.src,
    tags: ['icon', 'broadcast'],
    createdAt: '2026-01-01T00:00:00.000Z',
    license: 'Original — Cricket Motion Studio',
  })),
];

export const crestSrc = (id: string) => CRESTS.find((c) => c.id === id)?.id;
export const crestById = (id: string) => {
  const found = CRESTS.find((c) => c.id.includes(id));
  return found ? crest(found) : CRESTS[0] ? crest(CRESTS[0]) : '';
};
export const portraitById = (index: number) => PORTRAITS[index % PORTRAITS.length];
export const crestDataUrl = crest;
export const portraitDataUrl = (i: number) => PORTRAITS[i % PORTRAITS.length];
