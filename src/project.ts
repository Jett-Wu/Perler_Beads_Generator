import { paletteVersion } from './palette';
import type { BeadLayer, BeadProject } from './types';

export const autosaveKey = 'perler-beads-generator:draft';

export function createProject(width = 52, height = 52, name = 'Untitled Pattern'): BeadProject {
  const now = new Date().toISOString();
  const cells = emptyCells(width, height);
  return {
    version: '1.0.0',
    name,
    width,
    height,
    activeBrand: 'MARD',
    paletteVersion,
    cells,
    layers: [
      {
        id: 'base',
        name: 'Pattern',
        customName: false,
        visible: true,
        locked: false,
        includeInUsage: true,
        opacity: 1,
        cells,
      },
    ],
    activeLayerId: 'base',
    settings: {
      showGrid: true,
      showCoordinates: true,
      showPegboardBoundaries: true,
      showLayerOverlap: false,
      showActiveLayerOnly: false,
      showColorCodes: false,
      beadDisplayMode: 'bead',
      beadsPerPack: 500,
      rightClickAction: 'pan',
    },
    boardSettings: {
      boardWidth: 52,
      boardHeight: 52,
      showBoardIds: true,
    },
    createdAt: now,
    updatedAt: now,
  };
}

export function withCells(project: BeadProject, cells: Array<string | null>, width = project.width, height = project.height): BeadProject {
  const source = width === project.width && height === project.height ? project.layers : normalizeLayers(project, width, height);
  const layers = source.map((layer) =>
    layer.id === project.activeLayerId && !layer.locked ? { ...layer, cells: normalizeCells(cells, width, height) } : layer,
  );
  return {
    ...project,
    width,
    height,
    cells: composeVisibleCells(layers, width, height),
    layers,
    updatedAt: new Date().toISOString(),
  };
}

export function createLayer(width: number, height: number, name: string): BeadLayer {
  return {
    id: `layer-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    customName: false,
    visible: true,
    locked: false,
    includeInUsage: true,
    opacity: 1,
    cells: emptyCells(width, height),
  };
}

export function withLayers(project: BeadProject, layers: BeadLayer[], activeLayerId = project.activeLayerId): BeadProject {
  const nextActiveLayerId = layers.some((layer) => layer.id === activeLayerId)
    ? activeLayerId
    : layers[0]?.id ?? 'base';
  const samePattern = layers.length === project.layers.length && layers.every((layer, i) =>
    layer.cells === project.layers[i].cells && layer.visible === project.layers[i].visible,
  );
  return {
    ...project,
    layers,
    activeLayerId: nextActiveLayerId,
    cells: samePattern ? project.cells : composeVisibleCells(layers, project.width, project.height),
    updatedAt: new Date().toISOString(),
  };
}

export function composeVisibleCells(layers: BeadLayer[], width: number, height: number): Array<string | null> {
  // Edits replace their layer's array. History can share every unchanged layer.
  const visible = layers.filter((layer) => layer.visible);
  if (!visible.length) return emptyCells(width, height);
  const base = normalizeCells(visible[0].cells, width, height);
  if (visible.length === 1) return base;
  const result = base.slice();
  for (let i = 1; i < visible.length; i++) {
    const cells = visible[i].cells;
    for (let j = 0; j < result.length; j++) {
      if (cells[j]) result[j] = cells[j];
    }
  }
  return result;
}

export function normalizeProject(project: BeadProject): BeadProject {
  const { width, height } = project;
  const validCells = (cells: BeadProject['cells']) => Array.isArray(cells) && cells.length === width * height &&
    cells.every((id) => id === null || typeof id === 'string');
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
      (project.name !== undefined && typeof project.name !== 'string') ||
      (project.layers != null && !Array.isArray(project.layers)) ||
      (!project.layers?.length && !validCells(project.cells))) {
    throw new Error('Incomplete pattern data');
  }
  // For layered files the composite is a cache. Rebuild it even if it was truncated.
  const ids = new Set<string>();
  for (const layer of project.layers ?? []) {
    if (typeof layer?.id !== 'string' || !layer.id.trim() || ids.has(layer.id) ||
        typeof layer.name !== 'string' || !validCells(layer.cells)) throw new Error('Invalid layer');
    ids.add(layer.id);
  }
  const fallback = createProject(width, height, project.name);
  const settings = {
    ...fallback.settings,
    ...project.settings,
    showColorCodes: Boolean(project.settings?.showColorCodes || project.settings?.beadDisplayMode === 'print'),
    beadDisplayMode: project.settings?.beadDisplayMode === 'pixel' ? 'pixel' : 'bead',
  } satisfies BeadProject['settings'];
  const layers = project.layers?.length
    ? normalizeLayers(project, width, height)
    : [{ ...fallback.layers[0], cells: normalizeCells(project.cells, width, height) }];
  return {
    ...fallback,
    ...project,
    width,
    height,
    activeBrand: 'MARD',
    settings,
    boardSettings: { ...fallback.boardSettings, ...project.boardSettings },
    layers,
    activeLayerId: layers.some((layer) => layer.id === project.activeLayerId) ? project.activeLayerId : layers[0].id,
    cells: composeVisibleCells(layers, width, height),
  };
}

function normalizeLayers(project: BeadProject, width: number, height: number): BeadLayer[] {
  return project.layers.map((layer, index) => ({
    ...layer,
    customName: Boolean(layer.customName),
    cells: normalizeCells(layer.cells ?? (index === 0 ? project.cells : undefined), width, height),
  }));
}

function normalizeCells(cells: Array<string | null> | undefined, width: number, height: number): Array<string | null> {
  const length = width * height;
  if (cells?.length === length) return cells;
  return Array.from({ length }, (_, index) => cells?.[index] ?? null);
}

function emptyCells(width: number, height: number): Array<string | null> {
  return Array(width * height).fill(null);
}

export function saveDraft(project: BeadProject): void {
  localStorage.setItem(autosaveKey, JSON.stringify(project));
}

export function loadDraft(): BeadProject | null {
  try {
    const raw = localStorage.getItem(autosaveKey);
    return raw === null ? createProject() : normalizeProject(JSON.parse(raw));
  } catch {
    // Signal an unreadable draft so the editor won't overwrite the original.
    return null;
  }
}
