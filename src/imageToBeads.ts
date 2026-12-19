import { palette } from './palette';
import type { ConvertOptions, ConvertResult } from './types';

type Tone = { l: number; a: number; b: number; weight: number };
type Swatch = Tone & { id: string };
type Bead = Swatch | null;

// Check both the sampled layer and the canvas it will share with other layers.
export function checkImageSize(width: number, height: number) {
  if (width * height > 131_072) throw new RangeError('Image too tall. Reduce the output width or crop the image.');
}

export async function imageFileToBeads(file: File, options: ConvertOptions): Promise<ConvertResult> {
  const image = await loadImage(file);
  const width = Math.max(1, Math.round(options.width));
  const height = Math.max(1, Math.round(image.naturalHeight * width / image.naturalWidth));
  checkImageSize(width, height);
  const cartoon = options.generationStyle !== 'realistic';
  const side = cartoon ? 7 : 5;
  const samples = sampleImage(image, width * side, height * side, options.backgroundMode === 'keep');
  const remove = options.backgroundMode === 'remove-white' || (options.backgroundMode === 'auto' && cartoon);
  const whiteBackdrop = remove && removeExterior(samples, width * side, height * side, options, cartoon);

  const active = options.palette?.length ? options.palette : palette;
  const hasWhite = active.some(c => c.id === 'mard-h2');
  const exact = new Map<number, Swatch>();
  for (const { id, rgb: [r, g, b] } of active) {
    // Use the everyday white (H2) even when the extended palette includes pure white T1.
    if (hasWhite && id === 'mard-t1') continue;
    const key = r << 16 | g << 8 | b;
    if (!exact.has(key)) exact.set(key, { id, ...oklab(r, g, b) });
  }
  const colors = [...exact.values()];
  const { tones, ink } = sampleCells(samples, width, height, side, cartoon, exact);
  const candidates = selectPalette(tones, colors, Math.max(1, options.maxColors), cartoon);
  const beads = tones.map(tone => tone && nearest(tone, candidates));
  smooth(beads, tones, width, options.speckleReduction);
  if (cartoon) closeOutlines(beads, width, ink, side * side, exact, whiteBackdrop);
  const cells = beads.map(bead => bead?.id ?? null);
  const used = cells.filter(Boolean);
  return { width, height, cells, colorsUsed: new Set(used).size, totalBeads: used.length };
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not load this image.'));
    };
    image.src = url;
  });
}

// Keep a regular subgrid so thin outlines survive until after background removal.
function sampleImage(image: HTMLImageElement, width: number, height: number, keep: boolean) {
  const canvas = document.createElement('canvas');
  const { naturalWidth, naturalHeight } = image;
  const scale = Math.min(1, 8192 / Math.max(naturalWidth, naturalHeight),
    Math.sqrt(8_388_608 / (naturalWidth * naturalHeight)));
  const w = canvas.width = Math.max(1, Math.round(naturalWidth * scale));
  const h = canvas.height = Math.max(1, Math.round(naturalHeight * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas is not available.');
  ctx.drawImage(image, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  canvas.width = 0;
  const samples = new Int32Array(width * height);
  let alphaSum = 0, visible = 0;
  for (let y = 0; y < height; y++) {
    const row = Math.floor((y + .5) * h / height) * w;
    for (let x = 0; x < width; x++) {
      const i = (row + Math.floor((x + .5) * w / width)) * 4;
      const alpha = data[i + 3];
      if (alpha) visible++;
      alphaSum += alpha;
      samples[y * width + x] = alpha << 24 | data[i] << 16 | data[i + 1] << 8 | data[i + 2];
    }
  }
  // Compare shadows to the average visible opacity so a few opaque pixels
  // don't erase a translucent subject. Keep mode retains faint details.
  const minAlpha = Math.min(keep ? 24 : 255, Math.max(1, .375 * alphaSum / Math.max(1, visible)));
  for (let i = 0; i < samples.length; i++) {
    samples[i] = (samples[i] >>> 24) < minAlpha ? -1 : samples[i] & 0xffffff;
  }
  return samples;
}

function borderColor(samples: Int32Array, w: number, h: number, auto: boolean) {
  const buckets = new Map<number, { count: number; r: number; g: number; b: number }>();
  let best;
  let opaque = 0;
  function add(rgb: number) {
    if (rgb < 0) return;
    opaque++;
    const key = rgb & 0xf0f0f0;
    const bin = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    bin.count++;
    bin.r += rgb >> 16;
    bin.g += rgb >> 8 & 255;
    bin.b += rgb & 255;
    buckets.set(key, bin);
  }
  for (let x = 0; x < w; x++) {
    add(samples[x]);
    add(samples[(h - 1) * w + x]);
  }
  for (let y = 0; y < h; y++) {
    add(samples[y * w]);
    add(samples[y * w + w - 1]);
  }
  for (const bin of buckets.values()) if (!best || bin.count > best.count) best = bin;
  if (!best || opaque < .5 * (w + h)) return null;
  const { count, r, g, b } = best;
  if (auto && (count < .82 * opaque || Math.min(r, g, b) < 247 * count)) return null;
  return [r, g, b].map(c => Math.round(c / count));
}

// Square dilation in two linear passes, independent of the gap size.
function expand(mask: Uint8Array, w: number, h: number, radius: number) {
  const tmp = new Uint8Array(mask.length);
  function pass(src: Uint8Array, dest: Uint8Array, size: number, step: number) {
    const lines = mask.length / size;
    for (let j = 0; j < lines; j++) {
      const start = step === 1 ? j * size : j;
      let last = -radius - 1;
      for (let i = 0; i < size + radius; i++) {
        if (i < size && src[start + i * step]) last = i;
        if (i >= radius) dest[start + (i - radius) * step] = +(i - last <= radius * 2);
      }
    }
  }
  pass(mask, tmp, w, 1);
  pass(tmp, mask, h, w);
}

// A pale flat fill repeats across neighboring samples. JPEG noise rarely does.
function flatFill(samples: Int32Array, i: number, w: number) {
  if (i % w === 0 || i % w === w - 1) return false;
  const key = samples[i] & 0xfcfcfc;
  return (samples[i - 1] & 0xfcfcfc) === key && (samples[i + 1] & 0xfcfcfc) === key &&
    (samples[i - w] & 0xfcfcfc) === key && (samples[i + w] & 0xfcfcfc) === key;
}

function removeExterior(samples: Int32Array, w: number, h: number, options: ConvertOptions, cartoon: boolean) {
  const auto = options.backgroundMode === 'auto';
  const bg = borderColor(samples, w, h, auto);
  if (!bg) return false;
  const threshold = (auto ? 32 : options.tolerance) ** 2;
  const mask = new Uint8Array(samples.length);
  let foreground = 0;
  let transparent = 0;
  for (let i = 0; i < samples.length; i++) {
    const rgb = samples[i];
    if (rgb < 0) {
      transparent++;
      continue;
    }
    const distance = ((rgb >> 16) - bg[0]) ** 2 + ((rgb >> 8 & 255) - bg[1]) ** 2 + ((rgb & 255) - bg[2]) ** 2;
    if (distance > threshold || (auto && distance > 12 ** 2 && flatFill(samples, i, w))) {
      mask[i] = 1;
      foreground++;
    }
  }
  // Some exports have a single transparent row or column. Respect larger cutouts.
  if (auto && (transparent > mask.length * .01 || foreground < mask.length * .005)) return false;

  // Seal pen lifts for the flood only. Never draw new beads into a transparent area.
  const radius = cartoon ? Math.min(8, Math.ceil(Math.min(w, h) / 165)) : 0;
  const original = radius ? mask.slice() : mask;
  if (radius) expand(mask, w, h, radius);
  const queue = new Int32Array(samples.length);
  let end = 0;
  function visit(i: number) {
    if (mask[i] !== 0) return;
    mask[i] = 2;
    queue[end++] = i;
  }
  for (let x = 0; x < w; x++) {
    visit(x);
    visit(mask.length - w + x);
  }
  for (let y = 0; y < mask.length; y += w) {
    visit(y);
    visit(y + w - 1);
  }
  for (let head = 0; head < end; head++) {
    const i = queue[head];
    if (i % w) visit(i - 1);
    if (i % w < w - 1) visit(i + 1);
    visit(i - w);
    visit(i + w);
  }
  if (radius) {
    for (let i = 0; i < mask.length; i++) mask[i] = +(mask[i] === 2);
    expand(mask, w, h, radius);
  }
  for (let i = 0; i < mask.length; i++) {
    if (radius ? mask[i] && !original[i] : mask[i] === 2) samples[i] = -1;
  }
  return Math.min(...bg) >= 247 && threshold >= 16 ** 2 && transparent <= mask.length * .01;
}

function colorBin(rgb: number) {
  return (rgb >> 15 & 448) | (rgb >> 10 & 56) | (rgb >> 5 & 7);
}

function sampleCells(samples: Int32Array, width: number, height: number, side: number, cartoon: boolean, exact: Map<number, Swatch>) {
  const tones: (Tone | null)[] = [];
  const values = new Int32Array(side * side);
  const bins = new Uint8Array(512);
  const ink = new Uint8Array(width * height);
  const coverage = new Uint8Array(width * height);
  const dark = new Uint8Array(cartoon ? ink.length : 0);
  const marks = new Uint32Array(dark.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let count = 0;
      let peak = 0;
      let mode = 0;
      let black = 0;
      if (cartoon) bins.fill(0);
      for (let sy = 0; sy < side; sy++) {
        const start = ((y * side + sy) * width + x) * side;
        for (let sx = 0; sx < side; sx++) {
          const rgb = samples[start + sx];
          if (rgb < 0) continue;
          values[count++] = rgb;
          if (!cartoon) continue;
          const bin = colorBin(rgb);
          if (++bins[bin] > peak) {
            peak = bins[bin];
            mode = rgb;
          }
          // Record the strongest dark cluster separately from pure black ink.
          if ((rgb & 0xc0c0c0) === 0 && bins[bin] > dark[tones.length]) {
            dark[tones.length] = bins[bin];
            marks[tones.length] = rgb;
          }
          if ((rgb & 0xf8f8f8) === 0) black++;
        }
      }
      if (black >= 2) ink[tones.length] = bins[0];
      coverage[tones.length] = count;
      if (count < values.length * (cartoon ? .28 : .48)) {
        tones.push(null);
        continue;
      }

      // Keep a small central dot only when all eight neighboring centers agree on the fill.
      if (cartoon && count === values.length && peak <= count * 2 / 3 && x > 0 && x < width - 1) {
        const center = values[count >> 1];
        if (center !== mode && bins[colorBin(center)] >= count / 3) {
          const stride = width * side;
          const origin = (y * side + (side >> 1)) * stride + x * side + (side >> 1);
          if (surrounding(0, stride).every(d => samples[origin + d * side] === mode)) mode = center;
        }
      }

      // Illustrations use a local mode to keep ink and fill separate. Photos use the area mean.
      let r = 0, g = 0, b = 0, n = 0;
      for (let i = 0; i < count; i++) {
        const rgb = values[i];
        const red = rgb >> 16, green = rgb >> 8 & 255, blue = rgb & 255;
        if (cartoon && ((mode >> 16) - red) ** 2 + ((mode >> 8 & 255) - green) ** 2 + ((mode & 255) - blue) ** 2 > 48 ** 2) continue;
        r += red;
        g += green;
        b += blue;
        n++;
      }
      r = Math.round(r / n);
      g = Math.round(g / n);
      b = Math.round(b / n);
      // Anchor neutral white and black, without losing off-white or charcoal.
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      if (max <= 8 || (max <= 18 && black >= n * .2)) r = g = b = 0;
      if (min >= 250 && max - min <= 2) {
        r = 254;
        g = b = 255;
      }
      const match = exact.get(r << 16 | g << 8 | b);
      const tone = match ?? oklab(r, g, b);
      if (cartoon && !match) {
        const boost = Math.min(.15, 1.2 / Math.max(1, Math.hypot(tone.a, tone.b)));
        tone.a *= 1 + boost;
        tone.b *= 1 + boost;
        tone.l += Math.min(.8, Math.hypot(tone.a, tone.b) * .09);
      }
      tones.push(tone);
    }
  }
  if (cartoon) {
    restoreDetails(tones, width, dark, marks, side * side, exact);
    refineEdges(tones, width, coverage, ink, side * side, exact.get(0));
  }
  return { tones, ink };
}

// Keep just the strongest cell of a small dot, even across a grid corner.
// A stroke extending beyond the immediate neighbors isn't a dot.
function isolatedMark(dark: Uint8Array, i: number, w: number, area: number) {
  const x = i % w;
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      if (x + dx < 0 || x + dx >= w) continue;
      const j = i + dy * w + dx;
      if (!dark[j]) continue;
      if (dark[j] > dark[i] || (dark[j] === dark[i] && j < i)) return false;
      if (Math.max(Math.abs(dx), Math.abs(dy)) === 2 && dark[j] >= area * .1) return false;
    }
  }
  return true;
}

function restoreDetails(tones: (Tone | null)[], w: number, dark: Uint8Array, marks: Uint32Array, area: number, exact: Map<number, Swatch>) {
  for (let i = 0; i < tones.length; i++) {
    const n = dark[i], fill = tones[i];
    if (!fill || fill.l < 39 || n < area * .13 || n >= area * .55) continue;
    const x = i % w;
    const left = x ? dark[i - 1] : 0, right = x < w - 1 ? dark[i + 1] : 0;
    const up = dark[i - w] ?? 0, down = dark[i + w] ?? 0;
    // Require support along a thin stroke and a peak across it.
    const stroke = n >= area * .28 && (
      (n > left && n >= right && Math.min(up, down) >= area * .2) ||
      (n > up && n >= down && Math.min(left, right) >= area * .2)
    );
    if (!stroke && !isolatedMark(dark, i, w, area)) continue;
    const rgb = marks[i];
    const mark = exact.get(rgb) ?? oklab(rgb >> 16, rgb >> 8 & 255, rgb & 255);
    if (fill.l - mark.l > 17) tones[i] = mark;
  }
}

function refineEdges(tones: (Tone | null)[], w: number, coverage: Uint8Array, ink: Uint8Array, area: number, line?: Swatch) {
  // Retain a thin stroke, but don't thicken an already solid silhouette.
  const solid = area * .48;
  const tapers = (a: number, b: number) => Math.max(a, b) >= solid && Math.min(a, b) < area * .28;
  for (let i = 0; i < tones.length; i++) {
    if (!tones[i] || coverage[i] >= solid) continue;
    const x = i % w;
    const left = x ? coverage[i - 1] : 0;
    const right = x < w - 1 ? coverage[i + 1] : 0;
    const up = coverage[i - w] ?? 0;
    const down = coverage[i + w] ?? 0;
    if (tapers(left, right) || tapers(up, down)) tones[i] = null;
  }

  if (!line) return;
  // Compression can tint parts of a black stroke. Require nearby original ink
  // so genuinely dark fills and exact palette matches keep their own color.
  for (let i = 0; i < tones.length; i++) {
    const t = tones[i];
    if (!t || 'id' in t || t.l > 17.5 || Math.hypot(t.a, t.b) > 4) continue;
    const x = i % w;
    for (let row = i - w; row <= i + w; row += w) {
      if (ink[row] >= solid || (x && ink[row - 1] >= solid) || (x < w - 1 && ink[row + 1] >= solid)) {
        tones[i] = line;
        break;
      }
    }
  }
  // A small round dot (e.g. an eye) can leave a jagged fringe on an otherwise flat fill.
  for (let i = w; i < tones.length - w; i++) {
    if (tones[i] !== line || ink[i] < area * .82 || i % w === 0 || i % w === w - 1) continue;
    if (tones[i - w] === line && tones[i + w] === line) continue;
    const around = surrounding(i, w);
    const fringe = around.filter(j => tones[j] === line);
    if (!fringe.length || fringe.length > 2 || (fringe.length === 2 && fringe[0] + fringe[1] === 2 * i)) continue;
    if (fringe.some(j => !ink[j] || ink[j] > area * .62)) continue;
    const fill = around.map(j => tones[j]).find(t => t !== line);
    if (fill && around.every(j => {
      const t = tones[j];
      return t === line || (t && distance(t, fill) < 8 ** 2);
    })) {
      for (const j of fringe) tones[j] = fill;
    }
  }
}

function closeOutlines(beads: Bead[], w: number, ink: Uint8Array, area: number, exact: Map<number, Swatch>, whiteBackdrop: boolean) {
  const line = exact.get(0);
  const white = exact.get(0xfeffff);
  if (!line || !white || !beads.includes(line)) return;
  // Bridge interrupted lines where the original actually contains ink.
  for (let i = 0; i < beads.length; i++) {
    if (ink[i] < area * .18 || beads[i] === line) continue;
    const x = i % w;
    const left = x > 0 && beads[i - 1] === line;
    const right = x < w - 1 && beads[i + 1] === line;
    const above = beads[i - w] === line;
    const below = beads[i + w] === line;
    if ((left && right && !above && !below) || (above && below && !left && !right)) beads[i] = line;
  }

  // At a white/empty boundary, favor the cell with better ink coverage.
  const outline = (i: number, j: number) => {
    if ((beads[i] === white && !beads[j]) || (!beads[i] && beads[j] === white)) {
      const k = ink[i] >= ink[j] ? i : j;
      if (ink[k] >= area * .12) beads[k] = line;
    }
  };
  for (let i = 0; i < beads.length; i++) {
    if (i % w) outline(i, i - 1);
    if (i >= w) outline(i, i - w);
  }

  // A white fill next to the removed white background can be a narrow
  // pen lift sealed during the flood. Close it only between inked edges.
  if (!whiteBackdrop) return;
  for (const step of [1, -1]) {
    for (let i = step > 0 ? w : beads.length - w - 1; i >= w && i < beads.length - w; i += step) {
      if (beads[i] !== white || i % w === 0 || i % w === w - 1) continue;
      if (beads[i - w] && beads[i + w] && beads[i - 1] && beads[i + 1]) continue;
      const ends = surrounding(i, w).filter(j => ink[j] >= area * .12 || beads[j] === line);
      if (ends.length >= 2) beads[i] = line;
    }
  }
}

function surrounding(i: number, w: number) {
  return [i - w - 1, i - w, i - w + 1, i - 1, i + 1, i + w - 1, i + w, i + w + 1];
}

// OKLab scaled to 0–100. The linear-light table is shared by all conversions.
const linear = Array.from({ length: 256 }, (_, byte) => {
  const v = byte / 255;
  return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
});

function oklab(red: number, green: number, blue: number): Tone {
  const r = linear[red], g = linear[green], b = linear[blue];
  const l = Math.cbrt(.41222147 * r + .53633254 * g + .05144599 * b);
  const m = Math.cbrt(.2119035 * r + .68069955 * g + .10739696 * b);
  const s = Math.cbrt(.08830246 * r + .28171884 * g + .6299787 * b);
  const aAxis = 100 * (1.9779985 * l - 2.4285922 * m + .4505937 * s);
  const bAxis = 100 * (.02590404 * l + .78277177 * m - .80867577 * s);
  // Penalize color casts more strongly in neutral grays.
  const weight = 1.55 + 4 / (1 + .22 * (aAxis * aAxis + bAxis * bAxis));
  return { l: 100 * (.21045426 * l + .79361779 * m - .00407205 * s), a: aAxis, b: bAxis, weight };
}

function distance(x: Tone, y: Tone) {
  return (x.l - y.l) ** 2 + x.weight * ((x.a - y.a) ** 2 + (x.b - y.b) ** 2);
}

function nearest(tone: Tone, colors: Swatch[]) {
  let best = colors[0];
  let error = Infinity;
  for (const color of colors) {
    const d = distance(tone, color);
    if (d < error) {
      best = color;
      error = d;
    }
  }
  return best;
}

// Select real palette entries by the total squared error each new color saves.
// Working on the histogram bounds the search by the palette size, not the board size.
function selectPalette(tones: (Tone | null)[], colors: Swatch[], limit: number, cartoon: boolean) {
  const counts = new Map<Swatch, number>();
  const exact = new Set<Swatch>();
  let filled = 0;
  for (const tone of tones) {
    if (!tone) continue;
    filled++;
    const color = 'id' in tone ? tone as Swatch : nearest(tone, colors);
    if (tone === color) exact.add(color);
    counts.set(color, (counts.get(color) ?? 0) + 1);
  }
  const rows = [...counts].map(([color, count]) => ({ color, count, cost: 1e4 }));
  // An extra shade should save enough error to justify another bag of beads.
  const minGain = cartoon ? Math.min(6000, filled * .9) : 0;
  const selected: Swatch[] = [];
  const add = (color: Swatch) => {
    selected.push(color);
    for (const row of rows) row.cost = Math.min(row.cost, distance(row.color, color));
  };
  for (const row of rows) {
    if (limit >= 2 && (row.color.id === 'mard-h7' || row.color.id === 'mard-h2')) add(row.color);
  }
  while (selected.length < limit) {
    let best;
    let gain = 0;
    for (const { color, cost, count } of rows) {
      if (!cost) continue;
      if (cost < 22 ** 2 && cost * count < minGain && !exact.has(color)) continue;
      let score = 0;
      for (const row of rows) score += row.count * Math.max(0, row.cost - distance(row.color, color));
      if (score > gain) {
        best = color;
        gain = score;
      }
    }
    if (!best) break;
    add(best);
  }
  return selected;
}

// A small local color error is worthwhile when it joins an existing patch.
// Strong edges and contrasting details cost more to change than they can save.
function smooth(beads: Bead[], tones: (Tone | null)[], w: number, strength: number) {
  const penalty = 32 + (strength ?? 0) * 5;
  const neighbors = new Map<Swatch, number>();
  for (const step of [1, -1]) {
    for (let i = step > 0 ? 0 : beads.length - 1; i >= 0 && i < beads.length; i += step) {
      const current = beads[i], tone = tones[i];
      if (!current || !tone || current === tone) continue;
      neighbors.clear();
      const x = i % w;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if ((!dx && !dy) || x + dx < 0 || x + dx >= w) continue;
          const j = i + dx + dy * w;
          const color = beads[j], neighbor = tones[j];
          if (!color || !neighbor) continue;
          const support = (dx && dy ? .35 : 1) / (1 + distance(tone, neighbor) / 144);
          neighbors.set(color, (neighbors.get(color) ?? 0) + support);
        }
      }
      let best = distance(tone, current) - penalty * (neighbors.get(current) ?? 0);
      for (const [color, support] of neighbors) {
        const cost = distance(tone, color) - penalty * support;
        if (cost < best) {
          beads[i] = color;
          best = cost;
        }
      }
    }
  }
}
