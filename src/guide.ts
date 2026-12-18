import type { BeadProject } from './types';

export type GuideProgress = { current: string; placed: string[]; row: number | null };
type GuideRow = { row: number; count: number; first: number };

export function guideRows(project: BeadProject, id: string): GuideRow[] {
  const rows: GuideRow[] = [];
  project.cells.forEach((color, index) => {
    if (color !== id) return;
    const row = Math.floor(index / project.width);
    const last = rows[rows.length - 1];
    if (last?.row === row) last.count++;
    else rows.push({ row, count: 1, first: index % project.width });
  });
  return rows;
}

// Columns are one-based on the printed pattern and on the board.
export function guideColumns({ cells, width }: BeadProject, { row, first }: GuideRow) {
  const offset = row * width;
  const id = cells[offset + first];
  const ranges: string[] = [];
  for (let col = first; col < width; col++) {
    if (cells[offset + col] !== id) continue;
    const start = col;
    while (col + 1 < width && cells[offset + col + 1] === id) col++;
    ranges.push(start === col ? String(col + 1) : `${start + 1}–${col + 1}`);
  }
  return ranges;
}

// Store the first cell index and subsequent gaps. Even dense colors stay compact
// while a move with no change in bead count still invalidates that color.
function positions(project: BeadProject, { current, placed, row }: GuideProgress) {
  const indices = new Map<string, number[]>();
  for (const id of placed) indices.set(id, []);
  if (row !== null) indices.set(current, []);
  if (!indices.size) return indices;
  project.cells.forEach((id, index) => {
    if (id) indices.get(id)?.push(index);
  });
  for (const list of indices.values()) {
    for (let i = list.length - 1; i > 0; i--) list[i] -= list[i - 1];
  }
  return indices;
}

export function encodeGuide(project: BeadProject, progress: GuideProgress): string {
  const { createdAt, width, height } = project;
  const { current, placed, row } = progress;
  const cells = Object.fromEntries(positions(project, progress));
  return JSON.stringify({ createdAt, width, height, current, placed, row, cells });
}

export function restoreGuide(project: BeadProject, raw: string | null): GuideProgress | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw);
    const { createdAt, width, height } = project;
    if (!createdAt || typeof createdAt !== 'string' || saved.createdAt !== createdAt ||
        saved.width !== width || saved.height !== height || typeof saved.current !== 'string' ||
        !Array.isArray(saved.placed) || !saved.placed.every((id: unknown) => typeof id === 'string') ||
        !saved.cells || typeof saved.cells !== 'object' || Array.isArray(saved.cells)) return null;

    const current = project.cells.includes(saved.current) ? saved.current : '';
    const indices = positions(project, saved);
    const unchanged = (id: string) => {
      const before = saved.cells[id];
      const now = indices.get(id);
      return Array.isArray(before) && !!now?.length && now.length === before.length &&
        now.every((gap, i) => gap === before[i]);
    };
    const placed = [...new Set<string>(saved.placed)].filter(unchanged);
    const row = saved.row;
    const resume = Number.isInteger(row) && row >= 0 && row < height && unchanged(current) &&
      project.cells.slice(row * width, (row + 1) * width).includes(current);
    return { current, placed, row: resume ? row : null };
  } catch {
    return null;
  }
}
