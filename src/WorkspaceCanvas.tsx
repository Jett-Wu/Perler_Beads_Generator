import { getColor } from './palette';
import { withCells } from './project';
import type { ArrowKind, BeadProject, ClipboardPattern, CopyMode, MirrorDirection, MoveMode, PaletteColor, RemoveMode, ShapeFillMode, ShapeKind, TextDirection, ToolId } from './types';

const { useEffect, useLayoutEffect, useMemo, useRef, useState } = React;

type PointerGridPoint = {
  cell: { x: number; y: number } | null;
  gridX: number;
  gridY: number;
};

type ShapeDraft = {
  kind: ShapeKind;
  fillMode: ShapeFillMode;
  arrowKind: ArrowKind;
  start: { x: number; y: number };
  end: { x: number; y: number };
};

type ReferenceImagePlacement = 'below' | 'above';

type ReferenceImageRenderOptions = {
  image: HTMLImageElement | null;
  visible: boolean;
  opacity: number;
  scale: number;
  offset: { x: number; y: number };
  placement: ReferenceImagePlacement;
};

type Props = {
  project: BeadProject;
  selectedColorId: string;
  highlightedColorId: string | null;
  highlightedCellIndices: number[];
  tool: ToolId;
  eraserSize: number;
  moveMode: MoveMode;
  removeMode: RemoveMode;
  mirrorMode: MoveMode;
  mirrorDirection: MirrorDirection;
  shapeKind: ShapeKind;
  shapeFillMode: ShapeFillMode;
  arrowKind: ArrowKind;
  textToolValue: string;
  textToolDirection: TextDirection;
  textToolSize: number;
  textToolSpacing: number;
  onTextToolSizeChange: (size: number) => void;
  referenceImageUrl: string | null;
  referenceImageVisible: boolean;
  referenceImageOpacity: number;
  referenceImageScale: number;
  referenceImageOffset: { x: number; y: number };
  referenceImageAdjusting: boolean;
  referenceImagePlacement: ReferenceImagePlacement;
  referenceAdjustHint: string;
  onReferenceOffsetChange: (offset: { x: number; y: number }) => void;
  onReferenceScaleChange: (scale: number) => void;
  clipboardPattern: ClipboardPattern | null;
  copyMode: CopyMode;
  copySelectionIndices: number[];
  onCommitStart: () => void;
  onCellsChange: (cells: Array<string | null>) => void;
  onReplaceColor: (sourceColorId: string) => void;
  onCopyPattern: (pattern: ClipboardPattern, switchToPaste?: boolean) => void;
  onCopySelectionChange: (indices: number[], pattern: ClipboardPattern | null) => void;
  onPastePattern: () => void;
  onPickColor: (colorId: string, temporary?: boolean) => void;
  onGuidePick?: (colorId: string, row: number) => void;
  guideRow?: number;
  emptyLabel: string;
  zoomInLabel: string;
  zoomOutLabel: string;
  dark: boolean;
  fitLabel: string;
  canEdit: boolean;
  lockedHint: string;
};

export default function WorkspaceCanvas({
  project,
  selectedColorId,
  highlightedColorId,
  highlightedCellIndices,
  tool,
  eraserSize,
  moveMode,
  removeMode,
  mirrorMode,
  mirrorDirection,
  shapeKind,
  shapeFillMode,
  arrowKind,
  textToolValue,
  textToolDirection,
  textToolSize,
  textToolSpacing,
  onTextToolSizeChange,
  referenceImageUrl,
  referenceImageVisible,
  referenceImageOpacity,
  referenceImageScale,
  referenceImageOffset,
  referenceImageAdjusting,
  referenceImagePlacement,
  referenceAdjustHint,
  onReferenceOffsetChange,
  onReferenceScaleChange,
  clipboardPattern,
  copyMode,
  copySelectionIndices,
  onCommitStart,
  onCellsChange,
  onReplaceColor,
  onCopyPattern,
  onCopySelectionChange,
  onPastePattern,
  onPickColor,
  onGuidePick,
  guideRow,
  emptyLabel,
  zoomInLabel,
  zoomOutLabel,
  dark,
  fitLabel,
  canEdit,
  lockedHint,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const draftCellsRef = useRef<Array<string | null>>(getActiveLayerCells(project));
  const [viewport, setViewport] = useState({ width: 0, height: 0, dpr: 1 });
  const [manualView, setManualView] = useState<{ zoom: number; pan: { x: number; y: number } } | null>(null);
  const [isSpaceDown, setIsSpaceDown] = useState(false);
  const [isAltDown, setIsAltDown] = useState(false);
  const [hoverPoint, setHoverPoint] = useState<PointerGridPoint | null>(null);
  const [shapeDraft, setShapeDraft] = useState<ShapeDraft | null>(null);
  const [movePreview, setMovePreview] = useState<BeadProject | null>(null);
  const [referenceImage, setReferenceImage] = useState<HTMLImageElement | null>(null);
  const [activePointerMode, setActivePointerMode] = useState<'pan' | 'draw' | 'rightErase' | 'move' | 'shape' | 'reference' | null>(null);
  const pointerRef = useRef({
    pointerId: null as number | null,
    committed: false,
    stroke: null as PointerGridPoint | null,
    shape: null as ShapeDraft | null,
    panning: false,
    guideTap: false,
    rightErase: false,
    move: null as ReturnType<typeof startMove> | null,
    draggingReference: false,
    copySelecting: false,
    lastX: 0,
    lastY: 0,
    lastCellX: -1,
    lastCellY: -1,
    referenceOffsetX: 0,
    referenceOffsetY: 0,
    copySelectionAction: 'add' as 'add' | 'remove',
    copySelectionSet: new Set<number>(),
  });

  const cellSize = 18;
  const shortWide = viewport.height < 260 && viewport.width > viewport.height * 1.8;
  const marginY = shortWide ? 24 : Math.min(56, viewport.height * 0.18);
  const fitZoom = Math.min(
    2.4,
    Math.max(viewport.width * 0.8, viewport.width - 88) / (project.width * cellSize),
    Math.max(1, viewport.height - marginY * 2) / (project.height * cellSize),
  );
  const zoom = manualView?.zoom ?? fitZoom;
  const pitch = cellSize * zoom;
  const pan = manualView ? constrainPan(manualView.pan, zoom) : {
    x: (viewport.width - project.width * cellSize * zoom) / 2,
    y: (viewport.height - project.height * cellSize * zoom) / 2,
  };
  const hoverCell = hoverPoint?.cell;
  const sampling = isAltDown && !isSpaceDown && !onGuidePick && !referenceImageAdjusting && !activePointerMode;
  // During a move, hovering a neighbouring bead must not extend the selection.
  const previewPoint = tool === 'pencil' || tool === 'pan' || sampling || activePointerMode === 'move' ? null : hoverPoint;
  const referenceImageOptions = useMemo<ReferenceImageRenderOptions>(
    () => ({
      image: referenceImage,
      visible: referenceImageVisible,
      opacity: referenceImageOpacity,
      scale: referenceImageScale,
      offset: referenceImageOffset,
      placement: referenceImagePlacement,
    }),
    [referenceImage, referenceImageVisible, referenceImageOpacity, referenceImageScale, referenceImageOffset, referenceImagePlacement],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (event.isComposing || (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select, [role="textbox"]')))) return;
      if (event.code === 'Space') setIsSpaceDown(true);
      if (event.key === 'Alt') setIsAltDown(true);
      if (event.key === 'Escape' || ((event.ctrlKey || event.metaKey) && /^[zy]$/i.test(event.key))) resetPointer();
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space') setIsSpaceDown(false);
      if (event.key === 'Alt') setIsAltDown(false);
    };
    const onBlur = () => {
      setIsSpaceDown(false);
      setIsAltDown(false);
      setHoverPoint(null);
      resetPointer();
    };
    window.addEventListener('blur', onBlur);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  useEffect(() => {
    if (!referenceImageUrl) {
      setReferenceImage(null);
      return;
    }
    let cancelled = false;
    const image = new Image();
    image.onload = () => {
      if (!cancelled) setReferenceImage(image);
    };
    image.onerror = () => {
      if (!cancelled) setReferenceImage(null);
    };
    image.src = referenceImageUrl;
    return () => {
      cancelled = true;
    };
  }, [referenceImageUrl]);

  useLayoutEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;
    let previous = { width: 0, height: 0, dpr: 0 };
    const resize = () => {
      const width = wrapper.clientWidth;
      const height = wrapper.clientHeight;
      const dpr = window.devicePixelRatio || 1;
      if (previous.width === width && previous.height === height && previous.dpr === dpr) return;
      const dx = (width - previous.width) / 2;
      const dy = (height - previous.height) / 2;
      previous = { width, height, dpr };
      setViewport(previous);
      setManualView((view) => view && { zoom: view.zoom, pan: { x: view.pan.x + dx, y: view.pan.y + dy } });
      setHoverPoint(null);
    };
    // React's delegated wheel listener is passive. Keep trackpad zoom on the board.
    const preventScroll = (event: WheelEvent) => event.preventDefault();
    wrapper.addEventListener('wheel', preventScroll, { passive: false });
    const observer = new ResizeObserver(resize);
    resize();
    observer.observe(wrapper);
    window.addEventListener('resize', resize);
    return () => {
      wrapper.removeEventListener('wheel', preventScroll);
      observer.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, []);

  useLayoutEffect(() => {
    setManualView(null);
    setHoverPoint(null);
  }, [project.width, project.height]);

  const guiding = !!onGuidePick;
  useLayoutEffect(resetPointer, [tool, canEdit, guiding, project.activeLayerId, project.width, project.height]);

  useLayoutEffect(() => {
    if (pointerRef.current.move || pointerRef.current.guideTap) resetPointer();
    draftCellsRef.current = getActiveLayerCells(project);
  }, [project]);

  // Reveal the nearest target once on selection. Subsequent pans and zooms stay manual.
  useLayoutEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper || !guiding || !manualView || !highlightedColorId) return;
    const controls = Array.from(wrapper.querySelectorAll<HTMLElement>('.board-chip, .zoom-controls'), (node) => ({
      x: node.offsetLeft, y: node.offsetTop, width: node.offsetWidth, height: node.offsetHeight,
    }));
    // Leave room for the small-target ring when bringing a bead into view.
    const margin = pitch < 7 ? 6 : 0;
    const revealDelta = (position: number, min: number, max: number) => {
      const delta = Math.max(min, Math.min(max - pitch, position)) - position;
      return delta + Math.sign(delta) * margin;
    };
    const start = (guideRow ?? 0) * project.width;
    const end = guideRow === undefined ? project.cells.length : start + project.width;
    let nearest = pan;
    let distance = Infinity;
    for (let i = start; i < end; i++) {
      if (project.cells[i] !== highlightedColorId) continue;
      const x = pan.x + (i % project.width) * pitch;
      const y = pan.y + Math.floor(i / project.width) * pitch;
      const dx = revealDelta(x, 0, viewport.width);
      let top = 0, bottom = viewport.height;
      for (const box of controls) {
        if (x + dx + pitch + margin <= box.x || x + dx - margin >= box.x + box.width) continue;
        if (box.y < viewport.height / 2) top = box.y + box.height;
        else bottom = Math.min(bottom, box.y);
      }
      const dy = revealDelta(y, top, bottom);
      if (!dx && !dy) return;
      const d = dx * dx + dy * dy;
      if (d < distance) {
        distance = d;
        nearest = { x: pan.x + dx, y: pan.y + dy };
      }
    }
    if (nearest !== pan) {
      setManualView({ zoom, pan: nearest });
      setHoverPoint(null);
    }
  }, [guiding, highlightedColorId, guideRow, viewport]);

  const canvasProject = movePreview ?? project;
  const lastRow = useRef<number | undefined>(undefined);
  useLayoutEffect(() => {
    lastRow.current = undefined;
  }, [canvasProject, viewport, dark, zoom, pan.x, pan.y]);

  useLayoutEffect(() => {
    const context = canvasRef.current?.getContext('2d');
    if (!context || !viewport.width || !viewport.height) return;
    context.setTransform(viewport.dpr, 0, 0, viewport.dpr, 0, 0);
    drawPattern(context, canvasProject, dark, cellSize, zoom, pan, highlightedColorId, highlightedCellIndices, tool, selectedColorId, eraserSize, moveMode, removeMode, mirrorMode, clipboardPattern, copyMode, copySelectionIndices, shapeDraft, previewPoint, canEdit, referenceImageOptions, textToolValue, textToolDirection, textToolSize, textToolSpacing, guideRow, lastRow.current);
    lastRow.current = guideRow;
  }, [canvasProject, viewport, dark, cellSize, zoom, pan.x, pan.y, highlightedColorId, highlightedCellIndices, tool, selectedColorId, eraserSize, moveMode, removeMode, mirrorMode, clipboardPattern, copyMode, copySelectionIndices, shapeDraft, previewPoint, canEdit, referenceImageOptions, textToolValue, textToolDirection, textToolSize, textToolSpacing, guideRow]);

  // Only the first actual edit in a gesture should consume an undo step.
  function commitCells(next: Array<string | null>) {
    const previous = draftCellsRef.current;
    if (!next.some((value, i) => value !== previous[i])) return false;
    if (!pointerRef.current.committed) {
      onCommitStart();
      pointerRef.current.committed = true;
    }
    draftCellsRef.current = next;
    onCellsChange(next);
    return true;
  }

  function handlePointerDown(event: React.PointerEvent<HTMLCanvasElement>) {
    if (pointerRef.current.pointerId !== null || !event.isPrimary) {
      if (onGuidePick) resetPointer();
      return;
    }
    const point = canvasToGridPoint(event.clientX, event.clientY);
    const cell = point?.cell ?? null;
    const temporary = event.altKey && event.button === 0 && tool !== 'eyedropper';
    const rightClickAction = tool === 'pencil' ? project.settings.rightClickAction : 'pan';
    if (event.pointerType === 'touch') setHoverPoint(null);
    pointerRef.current.pointerId = event.pointerId;
    pointerRef.current.lastX = event.clientX;
    pointerRef.current.lastY = event.clientY;
    event.currentTarget.setPointerCapture(event.pointerId);

    if (!onGuidePick && referenceImageAdjusting && referenceImageVisible && event.button === 0) {
      pointerRef.current.draggingReference = true;
      pointerRef.current.referenceOffsetX = referenceImageOffset.x;
      pointerRef.current.referenceOffsetY = referenceImageOffset.y;
      setActivePointerMode('reference');
      return;
    }

    if (onGuidePick || (tool === 'pan' && !temporary) || event.button === 1 || isSpaceDown || (event.button === 2 && rightClickAction === 'pan')) {
      pointerRef.current.guideTap = guiding && event.button === 0 && !isSpaceDown;
      pointerRef.current.panning = true;
      setActivePointerMode('pan');
      return;
    }

    if (!point || !cell) return;
    if (event.button === 2 && rightClickAction === 'erase') {
      if (!canEdit) return;
      setActivePointerMode('rightErase');
      pointerRef.current.rightErase = true;
      drawStroke(point);
      return;
    }

    if (tool === 'eyedropper' || temporary) {
      const colorId = getTopVisibleColor(project, cell.y * project.width + cell.x);
      if (colorId && getColor(colorId)) onPickColor(colorId, temporary || undefined);
      return;
    }

    if (tool === 'copy') {
      const activeCells = getActiveLayerCells(project);
      const startIndex = cell.y * project.width + cell.x;
      if (!activeCells[startIndex]) return;
      if (copyMode === 'selection') {
        const selected = new Set(copySelectionIndices);
        pointerRef.current.copySelecting = true;
        pointerRef.current.copySelectionAction = selected.has(startIndex) ? 'remove' : 'add';
        pointerRef.current.copySelectionSet = selected;
        pointerRef.current.lastCellX = cell.x;
        pointerRef.current.lastCellY = cell.y;
        applyCopySelection([{ x: cell.x, y: cell.y }]);
        return;
      }
      const indices = collectConnectedOccupiedIndices(activeCells, project.width, project.height, cell.x, cell.y);
      const pattern = createClipboardPattern(activeCells, project.width, indices);
      if (pattern.cells.some(Boolean)) onCopyPattern(pattern);
      return;
    }

    if (!canEdit) return;

    if (tool === 'recolor') {
      const sourceColorId = getTopVisibleColor(project, cell.y * project.width + cell.x);
      if (!sourceColorId || sourceColorId === selectedColorId) return;
      onReplaceColor(sourceColorId);
      return;
    }

    if (tool === 'paste') {
      if (!clipboardPattern) return;
      const next = pasteClipboardPattern(getActiveLayerCells(project), project.width, project.height, clipboardPattern, cell.x, cell.y);
      if (commitCells(next)) onPastePattern();
      return;
    }

    if (tool === 'move') {
      const activeCells = getActiveLayerCells(project);
      const startIndex = cell.y * project.width + cell.x;
      if (!activeCells[startIndex]) return;
      pointerRef.current.move = startMove(activeCells, project.width, project.height, cell, moveMode);
      setActivePointerMode('move');
      return;
    }

    if (tool === 'mirror') {
      const activeCells = getActiveLayerCells(project);
      const startIndex = cell.y * project.width + cell.x;
      if (!activeCells[startIndex]) return;
      const selectionIndices =
        mirrorMode === 'partial'
          ? collectConnectedOccupiedIndices(activeCells, project.width, project.height, cell.x, cell.y)
          : [];
      const next = mirrorCells(activeCells, project.width, project.height, mirrorDirection, selectionIndices);
      commitCells(next);
      return;
    }

    if (tool === 'shape') {
      pointerRef.current.shape = { kind: shapeKind, fillMode: shapeFillMode, arrowKind, start: cell, end: cell };
      setShapeDraft(pointerRef.current.shape);
      setActivePointerMode('shape');
      return;
    }

    if (tool === 'text') {
      const indices = collectTextIndices(textToolValue, textToolDirection, textToolSize, textToolSpacing, cell.x, cell.y, project.width, project.height);
      if (indices.length === 0) return;
      const next = getActiveLayerCells(project).slice();
      indices.forEach((index) => {
        next[index] = selectedColorId;
      });
      commitCells(next);
      return;
    }

    if (tool === 'fill') {
      commitCells(floodFill(getActiveLayerCells(project), project.width, project.height, cell.x, cell.y, selectedColorId));
      return;
    }

    if (tool === 'remove') {
      const activeCells = getActiveLayerCells(project);
      const startIndex = cell.y * project.width + cell.x;
      if (!activeCells[startIndex]) return;
      const next = activeCells.slice();
      const indices =
        removeMode === 'same-connected'
          ? collectConnectedCellIndices(activeCells, project.width, project.height, cell.x, cell.y)
          : removeMode === 'all-same-color'
            ? collectSameColorIndices(activeCells, cell.x, cell.y, project.width)
            : collectConnectedOccupiedIndices(activeCells, project.width, project.height, cell.x, cell.y);
      indices.forEach((index) => {
        next[index] = null;
      });
      commitCells(next);
      return;
    }

    setActivePointerMode('draw');
    drawStroke(point);
  }

  function handlePointerMove(event: React.PointerEvent<HTMLCanvasElement>) {
    const pointer = pointerRef.current;
    if (!event.isPrimary || (pointer.pointerId !== null && pointer.pointerId !== event.pointerId)) return;
    const dx = event.clientX - pointer.lastX;
    const dy = event.clientY - pointer.lastY;
    if (pointer.guideTap) {
      // Keep the initial point until movement clearly becomes a drag.
      if (Math.hypot(dx, dy) < (event.pointerType === 'touch' ? 8 : 4)) return;
      pointer.guideTap = false;
    }
    pointer.lastX = event.clientX;
    pointer.lastY = event.clientY;
    if (pointer.draggingReference) {
      pointer.referenceOffsetX += dx / (cellSize * zoom);
      pointer.referenceOffsetY += dy / (cellSize * zoom);
      onReferenceOffsetChange({ x: pointer.referenceOffsetX, y: pointer.referenceOffsetY });
      return;
    }

    if (pointer.panning) {
      setHoverPoint(null);
      setManualView((current) => {
        const origin = current ? constrainPan(current.pan, current.zoom) : pan;
        return { zoom, pan: constrainPan({ x: origin.x + dx, y: origin.y + dy }, zoom) };
      });
      return;
    }

    const point = canvasToGridPoint(event.clientX, event.clientY, pointer.pointerId !== null);
    const cell = point?.cell;
    if (event.pointerType !== 'touch' || tool !== 'pencil') {
      setHoverPoint((prev) =>
        tool !== 'eraser' && prev?.cell?.x === cell?.x && prev?.cell?.y === cell?.y ? prev : point,
      );
    }
    if (!point || pointer.pointerId === null) return;
    const x = Math.floor(point.gridX);
    const y = Math.floor(point.gridY);
    if (pointer.copySelecting) {
      applyCopySelection(linePoints(pointer.lastCellX, pointer.lastCellY, x, y));
      pointer.lastCellX = x;
      pointer.lastCellY = y;
    } else if (pointer.shape) {
      const end = {
        x: Math.max(0, Math.min(project.width - 1, x)),
        y: Math.max(0, Math.min(project.height - 1, y)),
      };
      if (end.x === pointer.shape.end.x && end.y === pointer.shape.end.y) return;
      pointer.shape = { ...pointer.shape, end };
      setShapeDraft(pointer.shape);
    } else if (pointer.move) {
      const move = pointer.move;
      const dx = Math.min(move.maxDx, Math.max(move.minDx, x - move.start.x));
      const dy = Math.min(move.maxDy, Math.max(move.minDy, y - move.start.y));
      const offset = dy * project.width + dx;
      if (offset === move.offset || move.indices.some((i) => move.fixed[i + offset])) return;
      move.offset = offset;
      move.cells = move.fixed.slice();
      for (const i of move.indices) move.cells[i + offset] = draftCellsRef.current[i];
      setMovePreview(offset ? withCells(project, move.cells) : null);
    } else if (pointer.stroke) {
      drawStroke(point, event.nativeEvent.getCoalescedEvents?.());
    }
  }

  function handlePointerEnd(event: React.PointerEvent<HTMLCanvasElement>) {
    const pointer = pointerRef.current;
    if (pointer.pointerId !== event.pointerId) return;
    if (event.type === 'pointerup') {
      // A fast release may land beyond the last pointermove.
      if (event.clientX !== pointer.lastX || event.clientY !== pointer.lastY) handlePointerMove(event);
      if (pointer.guideTap) {
        const cell = canvasToGridPoint(pointer.lastX, pointer.lastY)?.cell;
        const colorId = cell && getTopVisibleColor(project, cell.y * project.width + cell.x);
        if (cell && colorId) onGuidePick?.(colorId, cell.y);
      } else if (pointer.move?.offset) {
        commitCells(pointer.move.cells);
      } else if (pointer.shape) {
        const { kind, fillMode, arrowKind, start, end } = pointer.shape;
        const next = draftCellsRef.current.slice();
        for (const index of collectShapeIndices(kind, fillMode, arrowKind, start, end, project.width, project.height)) {
          next[index] = selectedColorId;
        }
        commitCells(next);
      }
    }
    if (event.type !== 'pointerup' || event.pointerType === 'touch') setHoverPoint(null);
    resetPointer();
  }

  function resetPointer() {
    const pointer = pointerRef.current;
    const id = pointer.pointerId;
    if (id === null) return;
    pointer.pointerId = null;
    pointer.committed = false;
    pointer.stroke = null;
    pointer.shape = null;
    pointer.panning = false;
    pointer.guideTap = false;
    pointer.rightErase = false;
    pointer.move = null;
    pointer.draggingReference = false;
    pointer.copySelecting = false;
    pointer.copySelectionSet.clear();
    setShapeDraft(null);
    setMovePreview(null);
    setActivePointerMode(null);
    if (canvasRef.current?.hasPointerCapture(id)) canvasRef.current.releasePointerCapture(id);
  }

  function handlePointerLeave() {
    setHoverPoint(null);
  }

  function handleWheel(event: React.WheelEvent<HTMLCanvasElement>) {
    if (tool === 'text') {
      const nextSize = Math.min(72, Math.max(5, textToolSize + (event.deltaY > 0 ? -1 : 1)));
      if (nextSize !== textToolSize) onTextToolSizeChange(nextSize);
      return;
    }
    if (referenceImageAdjusting && referenceImageVisible) {
      const nextScale = Math.min(3, Math.max(0.25, referenceImageScale * (event.deltaY > 0 ? 0.94 : 1.06)));
      onReferenceScaleChange(nextScale);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const delta = event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 1 : 16);
    stepZoom(Math.exp(-Math.max(-180, Math.min(180, delta)) * 0.001), event.clientX - rect.left, event.clientY - rect.top);
  }

  function stepZoom(multiplier: number, x = viewport.width / 2, y = viewport.height / 2) {
    setManualView((current) => {
      const origin = current ? constrainPan(current.pan, current.zoom) : pan;
      const scale = current?.zoom ?? zoom;
      const nextZoom = Math.min(5, Math.max(Math.min(0.12, fitZoom), scale * multiplier));
      const nextPan = {
        x: x - (x - origin.x) * nextZoom / scale,
        y: y - (y - origin.y) * nextZoom / scale,
      };
      return { zoom: nextZoom, pan: constrainPan(nextPan, nextZoom) };
    });
  }

  function constrainPan(nextPan: { x: number; y: number }, nextZoom: number): { x: number; y: number } {
    const boardWidth = project.width * cellSize * nextZoom;
    const boardHeight = project.height * cellSize * nextZoom;
    const clampAxis = (value: number, viewportSize: number, contentSize: number) => {
      const visibleGuard = Math.max(32, Math.min(120, viewportSize * 0.36, contentSize * 0.55));
      const min = visibleGuard - contentSize;
      const max = viewportSize - visibleGuard;
      if (min > max) return (viewportSize - contentSize) / 2;
      return Math.min(max, Math.max(min, value));
    };
    return {
      x: clampAxis(nextPan.x, viewport.width, boardWidth),
      y: clampAxis(nextPan.y, viewport.height, boardHeight),
    };
  }

  function applyCopySelection(points: Array<{ x: number; y: number }>) {
    const activeCells = getActiveLayerCells(project);
    const selected = pointerRef.current.copySelectionSet;
    let changed = false;
    points.forEach(({ x, y }) => {
      if (x < 0 || y < 0 || x >= project.width || y >= project.height) return;
      const index = y * project.width + x;
      if (!activeCells[index]) return;
      if (pointerRef.current.copySelectionAction === 'add') {
        if (!selected.has(index)) {
          selected.add(index);
          changed = true;
        }
      } else if (selected.delete(index)) {
        changed = true;
      }
    });
    if (!changed) return;
    const indices = [...selected].filter((index) => Boolean(activeCells[index]));
    const pattern = indices.length > 0 ? createClipboardPattern(activeCells, project.width, indices) : null;
    onCopySelectionChange(indices, pattern);
  }

  function drawStroke(point: PointerGridPoint, samples: PointerEvent[] = []) {
    const pointer = pointerRef.current;
    const size = tool === 'eraser' ? eraserSize : 0;
    const value = pointer.rightErase || tool === 'eraser' ? null : selectedColorId;
    let next: Array<string | null> | undefined;

    function segment(to: PointerGridPoint) {
      const from = pointer.stroke;
      pointer.stroke = to;
      if (from && size <= 0.5 && from.cell && from.cell.x === to.cell?.x && from.cell.y === to.cell.y) return;
      const dx = to.gridX - (from?.gridX ?? to.gridX);
      const dy = to.gridY - (from?.gridY ?? to.gridY);
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 3));
      next ??= draftCellsRef.current.slice();
      for (let i = 1; i <= steps; i++) {
        const x = to.gridX - dx * (1 - i / steps);
        const y = to.gridY - dy * (1 - i / steps);
        applyBrush(next, x, y, size, value, project.width, project.height);
      }
    }

    // Preserve bends between frames and track positions outside the board.
    for (const sample of samples) {
      const intermediate = canvasToGridPoint(sample.clientX, sample.clientY, true);
      if (intermediate) segment(intermediate);
    }
    segment(point);
    if (next) commitCells(next);
  }

  function canvasToGridPoint(clientX: number, clientY: number, allowOutside = false): PointerGridPoint | null {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const world = screenToWorld(clientX - rect.left, clientY - rect.top);
    const gridX = world.x / cellSize;
    const gridY = world.y / cellSize;
    const x = Math.floor(gridX);
    const y = Math.floor(gridY);
    const cell = x < 0 || y < 0 || x >= project.width || y >= project.height ? null : { x, y };
    if (!allowOutside && !cell && (gridX < -eraserSize || gridY < -eraserSize || gridX > project.width + eraserSize || gridY > project.height + eraserSize)) {
      return null;
    }
    return { cell, gridX, gridY };
  }

  function screenToWorld(x: number, y: number): { x: number; y: number } {
    return {
      x: (x - pan.x) / zoom,
      y: (y - pan.y) / zoom,
    };
  }

  const canvasTool = activePointerMode === 'rightErase' ? 'eraser'
    : activePointerMode === 'pan' || activePointerMode === 'reference' || isSpaceDown ? 'pan'
    : sampling ? 'eyedropper' : tool;
  const canvasClassName = [
    'canvas',
    activePointerMode === 'pan' ? 'is-panning' : '',
    referenceImageAdjusting && referenceImageVisible ? 'is-reference-adjusting' : '',
    activePointerMode === 'move' ? 'is-moving' : '',
    isSpaceDown ? 'can-pan' : '',
  ].filter(Boolean).join(' ');

  return (
    <div className="workspace" ref={wrapperRef}>
      <canvas
        ref={canvasRef}
        width={Math.floor(viewport.width * viewport.dpr)}
        height={Math.floor(viewport.height * viewport.dpr)}
        className={canvasClassName}
        data-tool={canvasTool}
        onContextMenu={(event) => event.preventDefault()}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onLostPointerCapture={handlePointerEnd}
        onPointerLeave={handlePointerLeave}
        onWheel={handleWheel}
      />
      {hoverCell && canvasTool === 'pencil' && canEdit && !activePointerMode && !referenceImageAdjusting && (
        <span className="cell-cursor" aria-hidden="true" style={{
          width: pitch,
          height: pitch,
          transform: `translate(${pan.x + hoverCell.x * pitch}px, ${pan.y + hoverCell.y * pitch}px)`,
        }} />
      )}
      <div className="board-chip">
        {hoverCell
          ? `R${hoverCell.y + 1} C${hoverCell.x + 1} · ${getColor(getTopVisibleColor(canvasProject, hoverCell.y * project.width + hoverCell.x))?.primaryCode ?? emptyLabel}`
          : `${project.width} × ${project.height}`}
      </div>
      {!canEdit && lockedHint && <div className="canvas-lock-hint">{lockedHint}</div>}
      {referenceImageAdjusting && referenceImageVisible && (
        <div className="reference-adjust-hint">{referenceAdjustHint}</div>
      )}
      <div className="zoom-controls" aria-label="Canvas zoom controls">
        <button aria-label={zoomOutLabel} onClick={() => stepZoom(0.9)}>−</button>
        <span>{Math.round(zoom * 100)}%</span>
        <button aria-label={zoomInLabel} onClick={() => stepZoom(1.1)}>+</button>
        <button onClick={() => setManualView(null)}>{fitLabel}</button>
      </div>
    </div>
  );
}

function drawPattern(
  context: CanvasRenderingContext2D,
  project: BeadProject,
  dark: boolean,
  cellSize: number,
  zoom: number,
  pan: { x: number; y: number },
  highlightedColorId: string | null,
  highlightedCellIndices: number[],
  tool: ToolId,
  selectedColorId: string,
  eraserSize: number,
  moveMode: MoveMode,
  removeMode: RemoveMode,
  mirrorMode: MoveMode,
  clipboardPattern: ClipboardPattern | null,
  copyMode: CopyMode,
  copySelectionIndices: number[],
  shapeDraft: ShapeDraft | null,
  hoverPoint: PointerGridPoint | null,
  canEdit: boolean,
  referenceImage: ReferenceImageRenderOptions,
  textToolValue: string,
  textToolDirection: TextDirection,
  textToolSize: number,
  textToolSpacing: number,
  guideRow?: number,
  previousRow?: number,
): void {
  const dpr = window.devicePixelRatio || 1;
  const canvasWidth = context.canvas.width / dpr;
  const canvasHeight = context.canvas.height / dpr;
  const pitch = cellSize * zoom;
  context.save();
  let topEdge = 0, bottomEdge = canvasHeight;
  // Between row steps all other beads stay dim. Include the marker rim and
  // clip on device pixels to avoid seams at fractional zoom.
  if (guideRow !== undefined && previousRow !== undefined) {
    topEdge = Math.max(0, Math.floor((pan.y + Math.min(guideRow, previousRow) * pitch - 7) * dpr) / dpr);
    bottomEdge = Math.min(canvasHeight, Math.ceil((pan.y + (Math.max(guideRow, previousRow) + 1) * pitch + 7) * dpr) / dpr);
    context.beginPath();
    context.rect(0, topEdge, canvasWidth, bottomEdge - topEdge);
    context.clip();
  }
  context.clearRect(0, 0, canvasWidth, canvasHeight);
  context.translate(pan.x, pan.y);
  context.scale(zoom, zoom);
  const board = dark ? '#32383a' : '#fffefa';
  const width = project.width * cellSize;
  const height = project.height * cellSize;
  context.fillStyle = board;
  context.fillRect(0, 0, width, height);
  context.strokeStyle = dark ? '#626d70' : '#c1bdb1';
  context.lineWidth = 1 / zoom;
  context.strokeRect(0, 0, width, height);
  if (guideRow !== undefined) {
    context.fillStyle = dark ? '#86dabb26' : '#116e5c1f';
    context.fillRect(0, guideRow * cellSize, width, cellSize);
  }
  const visibleLayers = (project.layers ?? []).filter((layer) => layer.visible);
  const highlightedCells = highlightedCellIndices.length > 0 ? new Set(highlightedCellIndices) : null;
  if (referenceImage.visible && referenceImage.placement === 'below') {
    drawReferenceImage(context, project, cellSize, referenceImage);
  }

  const startX = Math.max(0, Math.floor(-pan.x / pitch));
  const startY = Math.max(0, Math.floor((topEdge - pan.y) / pitch));
  const endX = Math.min(project.width, Math.ceil((canvasWidth - pan.x) / pitch));
  const endY = Math.min(project.height, Math.ceil((bottomEdge - pan.y) / pitch));
  const stack: string[] = [];
  const smallTargets: number[] = [];
  for (let y = startY; y < endY; y += 1) {
    for (let x = startX; x < endX; x += 1) {
      const index = y * project.width + x;
      stack.length = 0;
      let opacity = 1;
      for (const layer of visibleLayers) {
        const id = layer.cells[index];
        if (!id) continue;
        stack.push(id);
        opacity = layer.opacity;
      }
      const topColorId = stack[stack.length - 1] ?? null;
      const topColor = getColor(topColorId);
      const left = x * cellSize;
      const top = y * cellSize;

      const dim = (guideRow !== undefined && y !== guideRow) || (highlightedColorId && topColorId !== highlightedColorId);
      const codes = project.settings.showColorCodes && !dim;
      if (topColor && project.settings.beadDisplayMode === 'bead') {
        drawBead(context, topColor, opacity, left, top, cellSize, dark, !codes && pitch >= 16);
      } else if (topColor) {
        context.fillStyle = topColor.hex;
        context.fillRect(left, top, cellSize, cellSize);
      }

      if (stack.length > 1 && project.settings.showLayerOverlap) {
        drawStackOverlay(context, stack, left, top, cellSize);
      }

      if (dim && topColor) {
        context.fillStyle = dark ? 'rgba(50,56,58,0.88)' : 'rgba(255,254,250,0.88)';
        context.fillRect(left, top, cellSize, cellSize);
      } else if (highlightedColorId && topColor) {
        context.strokeStyle = dark ? '#a1f1d4' : '#126558';
        context.lineWidth = Math.min(cellSize * 0.35, 1.15 / zoom);
        context.strokeRect(left + 1.5, top + 1.5, cellSize - 3, cellSize - 3);
        if (pitch < 7 && smallTargets.length <= 8) smallTargets.push(index);
      }

      if (highlightedCells?.has(index) && topColorId) {
        drawCellAlert(context, left, top, cellSize);
      }

      if (codes && topColor) {
        context.fillStyle = readableTextColor(topColor.rgb);
        context.font = topColor.primaryCode.length > 2 ? 'bold 6px Arial' : 'bold 8px Arial';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(topColor.primaryCode, left + cellSize / 2, top + cellSize / 2);
      }
    }
  }

  if (referenceImage.visible && referenceImage.placement === 'above') {
    drawReferenceImage(context, project, cellSize, referenceImage);
  }

  if (tool === 'copy' && copyMode === 'selection' && copySelectionIndices.length > 0) {
    drawCopySelectionSet(context, copySelectionIndices, project.width, cellSize);
  }
  if (hoverPoint && (canEdit || tool === 'eyedropper' || tool === 'copy')) {
    drawToolImpactPreview(context, project, tool, selectedColorId, hoverPoint, eraserSize, moveMode, removeMode, mirrorMode, clipboardPattern, copyMode, copySelectionIndices, textToolValue, textToolDirection, textToolSize, textToolSpacing, cellSize);
  }
  if (shapeDraft && canEdit) {
    const indices = collectShapeIndices(shapeDraft.kind, shapeDraft.fillMode, shapeDraft.arrowKind, shapeDraft.start, shapeDraft.end, project.width, project.height);
    drawShapePreview(context, indices, project.width, cellSize, selectedColorId);
  } else if (tool === 'shape' && hoverPoint?.cell && canEdit) {
    const index = hoverPoint.cell.y * project.width + hoverPoint.cell.x;
    drawShapePreview(context, [index], project.width, cellSize, selectedColorId);
  }
  if (project.settings.showGrid) drawGrid(context, project, cellSize, zoom, dark);
  if (project.settings.showPegboardBoundaries) drawPegboardBoundaries(context, project, cellSize, zoom, dark);
  if (guideRow !== undefined) {
    context.fillStyle = dark ? '#86dabb' : '#116e5c';
    const line = Math.min(cellSize / 4, 1 / zoom);
    for (const edge of [guideRow, guideRow + 1]) context.fillRect(0, edge * cellSize - line / 2, width, line);
  }
  if (smallTargets.length && smallTargets.length <= 8) {
    // Merge overlapping markers so their outlines never cross a neighbouring bead.
    const boxes: Array<{ left: number; top: number; right: number; bottom: number }> = [];
    const radius = 5 / zoom;
    for (const i of smallTargets) {
      const x = (i % project.width + 0.5) * cellSize;
      const y = (Math.floor(i / project.width) + 0.5) * cellSize;
      const box = { left: x - radius, top: y - radius, right: x + radius, bottom: y + radius };
      for (let j = boxes.length - 1; j >= 0; j--) {
        const other = boxes[j];
        if (other.right < box.left || other.left > box.right || other.bottom < box.top || other.top > box.bottom) continue;
        box.left = Math.min(box.left, other.left);
        box.top = Math.min(box.top, other.top);
        box.right = Math.max(box.right, other.right);
        box.bottom = Math.max(box.bottom, other.bottom);
        boxes.splice(j, 1);
        j = boxes.length;
      }
      boxes.push(box);
    }
    context.strokeStyle = dark ? '#a1f1d4' : '#126558';
    context.lineWidth = 1.25 / zoom;
    for (const { left, top, right, bottom } of boxes) {
      context.beginPath();
      if (typeof context.roundRect === 'function') context.roundRect(left, top, right - left, bottom - top, radius);
      else context.rect(left, top, right - left, bottom - top);
      context.stroke();
    }
  }
  if (project.settings.showCoordinates && pitch >= 2) drawCoordinates(context, project, cellSize, zoom, dark);
  if (tool === 'eraser' && hoverPoint && canEdit && eraserSize > 0) {
    drawBrushCursor(context, hoverPoint.gridX, hoverPoint.gridY, eraserSize, cellSize);
  }
  context.restore();
}

function applyBrush(
  cells: Array<string | null>,
  centerX: number,
  centerY: number,
  size: number,
  value: string | null,
  width: number,
  height: number,
): void {
  if (size <= 0.5) {
    const x = Math.floor(centerX);
    const y = Math.floor(centerY);
    if (x >= 0 && y >= 0 && x < width && y < height) cells[y * width + x] = value;
    return;
  }
  const diameter = Math.max(1, Math.round(size));
  const radius = diameter / 2;
  const minX = Math.max(0, Math.floor(centerX - radius - 0.5));
  const maxX = Math.min(width - 1, Math.ceil(centerX + radius - 0.5));
  const minY = Math.max(0, Math.floor(centerY - radius - 0.5));
  const maxY = Math.min(height - 1, Math.ceil(centerY + radius - 0.5));
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      if (circleIntersectsCell(centerX, centerY, radius, x, y)) {
        cells[y * width + x] = value;
      }
    }
  }
}

function drawBrushCursor(
  context: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  size: number,
  cellSize: number,
): void {
  const diameter = Math.max(0.25, size);
  const radius = (diameter * cellSize) / 2;
  const x = centerX * cellSize;
  const y = centerY * cellSize;
  const visibleRadius = Math.max(2, radius);
  context.save();
  context.beginPath();
  context.arc(x, y, visibleRadius, 0, Math.PI * 2);
  context.fillStyle = 'rgba(255, 255, 255, 0.12)';
  context.fill();
  context.lineWidth = Math.max(1, cellSize * 0.055);
  context.strokeStyle = 'rgba(17, 24, 39, 0.48)';
  context.setLineDash([cellSize * 0.22, cellSize * 0.18]);
  context.stroke();
  context.beginPath();
  context.arc(x, y, visibleRadius, 0, Math.PI * 2);
  context.strokeStyle = 'rgba(255, 255, 255, 0.68)';
  context.lineWidth = Math.max(0.6, cellSize * 0.025);
  context.setLineDash([]);
  context.stroke();
  context.restore();
}

function drawShapePreview(
  context: CanvasRenderingContext2D,
  indices: number[],
  width: number,
  cellSize: number,
  selectedColorId: string,
): void {
  if (indices.length === 0) return;
  const color = getColor(selectedColorId);
  context.save();
  if (color) {
    context.fillStyle = hexToRgba(color.hex, 0.32);
    indices.forEach((index) => {
      const x = index % width;
      const y = Math.floor(index / width);
      context.fillRect(x * cellSize + 2, y * cellSize + 2, cellSize - 4, cellSize - 4);
    });
  }
  drawCellBoundarySet(context, indices, width, cellSize);
  context.restore();
}

function drawClipboardPatternPreview(
  context: CanvasRenderingContext2D,
  pattern: ClipboardPattern,
  startX: number,
  startY: number,
  boardWidth: number,
  boardHeight: number,
  cellSize: number,
): void {
  const indices: number[] = [];
  context.save();
  pattern.cells.forEach((colorId, index) => {
    if (!colorId) return;
    const x = startX + (index % pattern.width);
    const y = startY + Math.floor(index / pattern.width);
    if (x < 0 || y < 0 || x >= boardWidth || y >= boardHeight) return;
    const color = getColor(colorId);
    if (color) {
      context.fillStyle = hexToRgba(color.hex, 0.34);
      context.fillRect(x * cellSize + 2, y * cellSize + 2, cellSize - 4, cellSize - 4);
    }
    indices.push(y * boardWidth + x);
  });
  drawCellBoundarySet(context, indices, boardWidth, cellSize);
  context.restore();
}

function collectShapeIndices(
  kind: ShapeKind,
  fillMode: ShapeFillMode,
  arrowKind: ArrowKind,
  start: { x: number; y: number },
  end: { x: number; y: number },
  width: number,
  height: number,
): number[] {
  const add = (points: Array<{ x: number; y: number }>) => uniqueInBounds(points, width, height);
  const squareEnd = constrainToSquare(start, end);
  if (kind === 'line') return add(linePoints(start.x, start.y, end.x, end.y));
  if (kind === 'rectangle') return add(fillMode === 'filled' ? filledRectanglePoints(start.x, start.y, end.x, end.y) : rectanglePoints(start.x, start.y, end.x, end.y));
  if (kind === 'square') return add(fillMode === 'filled' ? filledRectanglePoints(start.x, start.y, squareEnd.x, squareEnd.y) : rectanglePoints(start.x, start.y, squareEnd.x, squareEnd.y));
  if (kind === 'ellipse') return add(fillMode === 'filled' ? filledEllipsePoints(start.x, start.y, end.x, end.y) : ellipsePoints(start.x, start.y, end.x, end.y));
  if (kind === 'circle') return add(fillMode === 'filled' ? filledCirclePoints(start.x, start.y, squareEnd.x, squareEnd.y) : circlePoints(start.x, start.y, squareEnd.x, squareEnd.y));
  if (kind === 'triangle') return add(fillMode === 'filled' ? filledTrianglePoints(start.x, start.y, end.x, end.y) : trianglePoints(start.x, start.y, end.x, end.y));
  return add(arrowPoints(start.x, start.y, end.x, end.y, arrowKind));
}

function uniqueInBounds(points: Array<{ x: number; y: number }>, width: number, height: number): number[] {
  const seen = new Set<number>();
  points.forEach(({ x, y }) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    seen.add(y * width + x);
  });
  return [...seen];
}

type TextGlyph = {
  points: Array<{ x: number; y: number }>;
  width: number;
  height: number;
};

const textPatternCache = new Map<string, Array<{ x: number; y: number }>>();
const textGlyphCache = new Map<string, TextGlyph>();

function collectTextIndices(
  value: string,
  direction: TextDirection,
  size: number,
  spacing: number,
  startX: number,
  startY: number,
  width: number,
  height: number,
): number[] {
  const points = rasterizeTextPoints(value, direction, size, spacing).map((point) => ({
    x: startX + point.x,
    y: startY + point.y,
  }));
  return uniqueInBounds(points, width, height);
}

function rasterizeTextPoints(value: string, direction: TextDirection, size: number, spacing: number): Array<{ x: number; y: number }> {
  const text = value.trim().length > 0 ? value : 'ABC';
  const normalizedText = text.replace(/\r/g, '');
  const normalizedSpacing = Math.max(0, Math.round(spacing));
  const key = `${direction}:${size}:${normalizedSpacing}:${normalizedText}`;
  const cached = textPatternCache.get(key);
  if (cached) return cached;

  const points: Array<{ x: number; y: number }> = [];
  if (direction === 'vertical') {
    let yCursor = 0;
    Array.from(normalizedText.replace(/\n/g, '')).forEach((char) => {
      const glyph = rasterizeTextGlyph(char, size);
      glyph.points.forEach((point) => points.push({ x: point.x, y: yCursor + point.y }));
      yCursor += glyphVisibleHeight(glyph) + normalizedSpacing;
    });
  } else {
    let yCursor = 0;
    normalizedText.split('\n').forEach((line) => {
      let xCursor = 0;
      let lineHeight = size;
      Array.from(line.length > 0 ? line : ' ').forEach((char) => {
        const glyph = rasterizeTextGlyph(char, size);
        glyph.points.forEach((point) => points.push({ x: xCursor + point.x, y: yCursor + point.y }));
        xCursor += glyph.width + normalizedSpacing;
        lineHeight = Math.max(lineHeight, glyph.height);
      });
      yCursor += lineHeight + normalizedSpacing;
    });
  }

  if (textPatternCache.size > 80) textPatternCache.clear();
  textPatternCache.set(key, points);
  return points;
}

function rasterizeTextGlyph(char: string, size: number): TextGlyph {
  const normalizedSize = Math.max(5, Math.round(size));
  if (char === ' ') {
    return { points: [], width: Math.max(2, Math.round(normalizedSize * 0.45)), height: normalizedSize };
  }
  const key = `${normalizedSize}:${char}`;
  const cached = textGlyphCache.get(key);
  if (cached) return cached;
  const cellPixel = 5;
  const fontSize = Math.max(16, Math.round(normalizedSize * cellPixel));
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) return { points: [], width: normalizedSize, height: normalizedSize };

  const font = `500 ${fontSize}px Arial, "Microsoft YaHei", "PingFang SC", sans-serif`;
  context.font = font;
  const metrics = context.measureText(char);
  const padding = cellPixel * 3;
  canvas.width = Math.max(cellPixel * 2, Math.ceil(metrics.width + padding * 2));
  canvas.height = Math.max(cellPixel * 2, Math.ceil(fontSize * 1.32 + padding * 2));

  context.clearRect(0, 0, canvas.width, canvas.height);
  context.font = font;
  context.fillStyle = '#ffffff';
  context.textAlign = 'left';
  context.textBaseline = 'alphabetic';
  context.fillText(char, padding, padding + fontSize);

  const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
  const cols = Math.ceil(canvas.width / cellPixel);
  const rows = Math.ceil(canvas.height / cellPixel);
  const raw: Array<{ x: number; y: number }> = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      let alphaTotal = 0;
      let samples = 0;
      const fromX = col * cellPixel;
      const fromY = row * cellPixel;
      const toX = Math.min(canvas.width, fromX + cellPixel);
      const toY = Math.min(canvas.height, fromY + cellPixel);
      for (let y = fromY; y < toY; y += 1) {
        for (let x = fromX; x < toX; x += 1) {
          alphaTotal += data[(y * canvas.width + x) * 4 + 3];
          samples += 1;
        }
      }
      if (samples > 0 && alphaTotal / (samples * 255) > 0.3) raw.push({ x: col, y: row });
    }
  }

  if (raw.length === 0) {
    return { points: [], width: Math.max(1, Math.ceil(metrics.width / cellPixel)), height: normalizedSize };
  }
  const minX = Math.min(...raw.map((point) => point.x));
  const maxX = Math.max(...raw.map((point) => point.x));
  const lineTop = Math.max(0, Math.floor(padding / cellPixel));
  const points = raw
    .map((point) => ({ x: point.x - minX, y: point.y - lineTop }))
    .filter((point) => point.y >= 0);
  const glyphHeight = Math.max(normalizedSize + 2, ...points.map((point) => point.y + 1));
  const glyph = { points, width: maxX - minX + 1, height: glyphHeight };
  if (textGlyphCache.size > 160) textGlyphCache.clear();
  textGlyphCache.set(key, glyph);
  return glyph;
}

function glyphVisibleHeight(glyph: TextGlyph): number {
  if (glyph.points.length === 0) return glyph.height;
  const minY = Math.min(...glyph.points.map((point) => point.y));
  const maxY = Math.max(...glyph.points.map((point) => point.y));
  return Math.max(1, maxY - minY + 1);
}

function linePoints(x0: number, y0: number, x1: number, y1: number): Array<{ x: number; y: number }> {
  const points: Array<{ x: number; y: number }> = [];
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const steps = Math.max(dx, dy, 1);
  for (let step = 0; step <= steps; step += 1) {
    points.push({
      x: Math.round(x0 + ((x1 - x0) * step) / steps),
      y: Math.round(y0 + ((y1 - y0) * step) / steps),
    });
  }
  return points;
}

function rectanglePoints(x0: number, y0: number, x1: number, y1: number): Array<{ x: number; y: number }> {
  const minX = Math.min(x0, x1);
  const maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1);
  const maxY = Math.max(y0, y1);
  const points: Array<{ x: number; y: number }> = [];
  for (let x = minX; x <= maxX; x += 1) {
    points.push({ x, y: minY }, { x, y: maxY });
  }
  for (let y = minY + 1; y < maxY; y += 1) {
    points.push({ x: minX, y }, { x: maxX, y });
  }
  return points;
}

function filledRectanglePoints(x0: number, y0: number, x1: number, y1: number): Array<{ x: number; y: number }> {
  const minX = Math.min(x0, x1);
  const maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1);
  const maxY = Math.max(y0, y1);
  const points: Array<{ x: number; y: number }> = [];
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) points.push({ x, y });
  }
  return points;
}

function constrainToSquare(start: { x: number; y: number }, end: { x: number; y: number }): { x: number; y: number } {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const size = Math.max(0, Math.min(Math.abs(dx), Math.abs(dy)));
  return {
    x: start.x + Math.sign(dx || 1) * size,
    y: start.y + Math.sign(dy || 1) * size,
  };
}

function ellipsePoints(x0: number, y0: number, x1: number, y1: number): Array<{ x: number; y: number }> {
  const minX = Math.min(x0, x1);
  const maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1);
  const maxY = Math.max(y0, y1);
  const width = maxX - minX;
  const height = maxY - minY;
  if (width <= 1 || height <= 1) return rectanglePoints(x0, y0, x1, y1);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const rx = Math.max(1, Math.round(width / 2));
  const ry = Math.max(1, Math.round(height / 2));
  return midpointEllipsePoints(cx, cy, rx, ry);
}

function circlePoints(x0: number, y0: number, x1: number, y1: number): Array<{ x: number; y: number }> {
  const minX = Math.min(x0, x1);
  const maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1);
  const maxY = Math.max(y0, y1);
  const size = Math.min(maxX - minX, maxY - minY);
  if (size <= 1) return rectanglePoints(x0, y0, x1, y1);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const radius = Math.max(1, Math.round(size / 2));
  return midpointCirclePoints(cx, cy, radius);
}

function midpointCirclePoints(cx: number, cy: number, radius: number): Array<{ x: number; y: number }> {
  const points: Array<{ x: number; y: number }> = [];
  let x = radius;
  let y = 0;
  let decision = 1 - radius;
  while (x >= y) {
    pushSymmetricCirclePoints(points, cx, cy, x, y);
    y += 1;
    if (decision < 0) {
      decision += 2 * y + 1;
    } else {
      x -= 1;
      decision += 2 * (y - x) + 1;
    }
  }
  return points;
}

function midpointEllipsePoints(cx: number, cy: number, rx: number, ry: number): Array<{ x: number; y: number }> {
  const points: Array<{ x: number; y: number }> = [];
  const rx2 = rx * rx;
  const ry2 = ry * ry;
  let x = 0;
  let y = ry;
  let px = 0;
  let py = 2 * rx2 * y;
  let p = ry2 - rx2 * ry + 0.25 * rx2;

  while (px < py) {
    pushSymmetricEllipsePoints(points, cx, cy, x, y);
    x += 1;
    px += 2 * ry2;
    if (p < 0) {
      p += ry2 + px;
    } else {
      y -= 1;
      py -= 2 * rx2;
      p += ry2 + px - py;
    }
  }

  p = ry2 * (x + 0.5) * (x + 0.5) + rx2 * (y - 1) * (y - 1) - rx2 * ry2;
  while (y >= 0) {
    pushSymmetricEllipsePoints(points, cx, cy, x, y);
    y -= 1;
    py -= 2 * rx2;
    if (p > 0) {
      p += rx2 - py;
    } else {
      x += 1;
      px += 2 * ry2;
      p += rx2 - py + px;
    }
  }

  return points;
}

function pushSymmetricCirclePoints(points: Array<{ x: number; y: number }>, cx: number, cy: number, x: number, y: number): void {
  points.push(
    { x: Math.round(cx + x), y: Math.round(cy + y) },
    { x: Math.round(cx + y), y: Math.round(cy + x) },
    { x: Math.round(cx - y), y: Math.round(cy + x) },
    { x: Math.round(cx - x), y: Math.round(cy + y) },
    { x: Math.round(cx - x), y: Math.round(cy - y) },
    { x: Math.round(cx - y), y: Math.round(cy - x) },
    { x: Math.round(cx + y), y: Math.round(cy - x) },
    { x: Math.round(cx + x), y: Math.round(cy - y) },
  );
}

function pushSymmetricEllipsePoints(points: Array<{ x: number; y: number }>, cx: number, cy: number, x: number, y: number): void {
  points.push(
    { x: Math.round(cx + x), y: Math.round(cy + y) },
    { x: Math.round(cx - x), y: Math.round(cy + y) },
    { x: Math.round(cx + x), y: Math.round(cy - y) },
    { x: Math.round(cx - x), y: Math.round(cy - y) },
  );
}

function filledEllipsePoints(x0: number, y0: number, x1: number, y1: number): Array<{ x: number; y: number }> {
  const minX = Math.min(x0, x1);
  const maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1);
  const maxY = Math.max(y0, y1);
  const width = maxX - minX;
  const height = maxY - minY;
  if (width <= 1 || height <= 1) return filledRectanglePoints(x0, y0, x1, y1);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const rx = Math.max(0.5, width / 2);
  const ry = Math.max(0.5, height / 2);
  const points: Array<{ x: number; y: number }> = [];
  const edgeBias = 1.02;
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const nx = (x - cx) / rx;
      const ny = (y - cy) / ry;
      if (nx * nx + ny * ny <= edgeBias) points.push({ x, y });
    }
  }
  return points;
}

function filledCirclePoints(x0: number, y0: number, x1: number, y1: number): Array<{ x: number; y: number }> {
  const minX = Math.min(x0, x1);
  const maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1);
  const maxY = Math.max(y0, y1);
  const size = Math.min(maxX - minX, maxY - minY);
  if (size <= 1) return filledRectanglePoints(x0, y0, x1, y1);
  const cx = Math.round((minX + maxX) / 2);
  const cy = Math.round((minY + maxY) / 2);
  const radius = Math.max(1, Math.round(size / 2));
  const points: Array<{ x: number; y: number }> = [];
  const limit = (radius + 0.2) * (radius + 0.2);
  for (let y = cy - radius; y <= cy + radius; y += 1) {
    for (let x = cx - radius; x <= cx + radius; x += 1) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= limit) points.push({ x, y });
    }
  }
  return points;
}

function trianglePoints(x0: number, y0: number, x1: number, y1: number): Array<{ x: number; y: number }> {
  const vertices = triangleVertices(x0, y0, x1, y1);
  return [...linePoints(vertices.apex.x, vertices.apex.y, vertices.left.x, vertices.left.y), ...linePoints(vertices.left.x, vertices.left.y, vertices.right.x, vertices.right.y), ...linePoints(vertices.right.x, vertices.right.y, vertices.apex.x, vertices.apex.y)];
}

function filledTrianglePoints(x0: number, y0: number, x1: number, y1: number): Array<{ x: number; y: number }> {
  const vertices = triangleVertices(x0, y0, x1, y1);
  return [...filledPolygonPoints([vertices.apex, vertices.left, vertices.right]), ...polygonEdgePoints([vertices.apex, vertices.left, vertices.right])];
}

function triangleVertices(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): { apex: { x: number; y: number }; left: { x: number; y: number }; right: { x: number; y: number } } {
  const minX = Math.min(x0, x1);
  const maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1);
  const maxY = Math.max(y0, y1);
  const width = maxX - minX;
  const centerX = minX + Math.round(width / 2);
  return {
    apex: { x: centerX, y: minY },
    left: { x: minX, y: maxY },
    right: { x: maxX, y: maxY },
  };
}

function arrowPoints(x0: number, y0: number, x1: number, y1: number, arrowKind: ArrowKind): Array<{ x: number; y: number }> {
  if (arrowKind === 'block') return blockArrowPoints(x0, y0, x1, y1);
  const stair = stairArrowPoints(x0, y0, x1, y1, arrowKind);
  if (stair) return stair;
  const shaft = linePoints(x0, y0, x1, y1);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const length = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / length;
  const uy = dy / length;
  const headLength = Math.max(2, Math.min(6, Math.round(length * 0.32)));
  const wing = Math.max(1, Math.round(headLength * 0.65));
  const baseX = Math.round(x1 - ux * headLength);
  const baseY = Math.round(y1 - uy * headLength);
  const perpX = -uy;
  const perpY = ux;
  return [
    ...shaft,
    ...linePoints(x1, y1, Math.round(baseX + perpX * wing), Math.round(baseY + perpY * wing)),
    ...linePoints(x1, y1, Math.round(baseX - perpX * wing), Math.round(baseY - perpY * wing)),
    ...(arrowKind === 'double'
      ? [
          ...linePoints(x0, y0, Math.round(x0 + ux * headLength + perpX * wing), Math.round(y0 + uy * headLength + perpY * wing)),
          ...linePoints(x0, y0, Math.round(x0 + ux * headLength - perpX * wing), Math.round(y0 + uy * headLength - perpY * wing)),
        ]
      : []),
  ];
}

function stairArrowPoints(x0: number, y0: number, x1: number, y1: number, arrowKind: ArrowKind): Array<{ x: number; y: number }> | null {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const length = Math.max(Math.abs(dx), Math.abs(dy));
  if (length < 3) return null;
  const headSize = Math.max(2, Math.min(7, Math.round(length * 0.28)));
  if (Math.abs(dx) >= Math.abs(dy) * 2) {
    const dir = Math.sign(dx || 1);
    const centerY = Math.round((y0 + y1) / 2);
    const tipX = x1;
    const shaftStart = arrowKind === 'double' ? x0 + dir * headSize : x0;
    const shaftEnd = x1;
    const points = linePoints(shaftStart, centerY, shaftEnd, centerY);
    points.push(...stairArrowHeadPoints(tipX, centerY, dir, 0, headSize));
    if (arrowKind === 'double') points.push(...stairArrowHeadPoints(x0, centerY, -dir, 0, headSize));
    return points;
  }
  if (Math.abs(dy) >= Math.abs(dx) * 2) {
    const dir = Math.sign(dy || 1);
    const centerX = Math.round((x0 + x1) / 2);
    const tipY = y1;
    const shaftStart = arrowKind === 'double' ? y0 + dir * headSize : y0;
    const shaftEnd = y1;
    const points = linePoints(centerX, shaftStart, centerX, shaftEnd);
    points.push(...stairArrowHeadPoints(centerX, tipY, 0, dir, headSize));
    if (arrowKind === 'double') points.push(...stairArrowHeadPoints(centerX, y0, 0, -dir, headSize));
    return points;
  }
  return null;
}

function stairArrowHeadPoints(tipX: number, tipY: number, dirX: number, dirY: number, size: number): Array<{ x: number; y: number }> {
  const points: Array<{ x: number; y: number }> = [];
  for (let step = 0; step <= size; step += 1) {
    if (dirX !== 0) {
      points.push({ x: tipX - dirX * step, y: tipY - step }, { x: tipX - dirX * step, y: tipY + step });
    } else {
      points.push({ x: tipX - step, y: tipY - dirY * step }, { x: tipX + step, y: tipY - dirY * step });
    }
  }
  return points;
}

function blockArrowPoints(x0: number, y0: number, x1: number, y1: number): Array<{ x: number; y: number }> {
  const cardinal = cardinalBlockArrowPoints(x0, y0, x1, y1);
  if (cardinal) return cardinal;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const length = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / length;
  const uy = dy / length;
  const perpX = -uy;
  const perpY = ux;
  const thickness = Math.max(1, Math.round(length * 0.12));
  const headLength = Math.max(2, Math.min(8, Math.round(length * 0.34)));
  const headWidth = Math.max(thickness + 1, Math.round(length * 0.26));
  const shaftEnd = {
    x: x1 - ux * headLength,
    y: y1 - uy * headLength,
  };
  const shaft = [
    { x: x0 + perpX * thickness, y: y0 + perpY * thickness },
    { x: shaftEnd.x + perpX * thickness, y: shaftEnd.y + perpY * thickness },
    { x: shaftEnd.x - perpX * thickness, y: shaftEnd.y - perpY * thickness },
    { x: x0 - perpX * thickness, y: y0 - perpY * thickness },
  ];
  const head = [
    { x: x1, y: y1 },
    { x: shaftEnd.x + perpX * headWidth, y: shaftEnd.y + perpY * headWidth },
    { x: shaftEnd.x - perpX * headWidth, y: shaftEnd.y - perpY * headWidth },
  ];
  return [...filledPolygonPoints(shaft), ...filledPolygonPoints(head), ...polygonEdgePoints(shaft), ...polygonEdgePoints(head)];
}

function cardinalBlockArrowPoints(x0: number, y0: number, x1: number, y1: number): Array<{ x: number; y: number }> | null {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const length = Math.max(Math.abs(dx), Math.abs(dy));
  if (length < 4) return null;
  const thickness = Math.max(1, Math.round(length * 0.12));
  const headSize = Math.max(thickness + 2, Math.min(9, Math.round(length * 0.28)));
  const points: Array<{ x: number; y: number }> = [];
  if (Math.abs(dx) >= Math.abs(dy) * 2) {
    const dir = Math.sign(dx || 1);
    const centerY = Math.round((y0 + y1) / 2);
    const shaftEnd = x1 - dir * headSize;
    for (let y = centerY - thickness; y <= centerY + thickness; y += 1) {
      const from = Math.min(x0, shaftEnd);
      const to = Math.max(x0, shaftEnd);
      for (let x = from; x <= to; x += 1) points.push({ x, y });
    }
    for (let offset = -headSize; offset <= headSize; offset += 1) {
      const baseX = x1 - dir * headSize;
      const edgeX = x1 - dir * Math.abs(offset);
      const from = Math.min(baseX, edgeX);
      const to = Math.max(baseX, edgeX);
      for (let x = from; x <= to; x += 1) points.push({ x, y: centerY + offset });
    }
    return points;
  }
  if (Math.abs(dy) >= Math.abs(dx) * 2) {
    const dir = Math.sign(dy || 1);
    const centerX = Math.round((x0 + x1) / 2);
    const shaftEnd = y1 - dir * headSize;
    for (let x = centerX - thickness; x <= centerX + thickness; x += 1) {
      const from = Math.min(y0, shaftEnd);
      const to = Math.max(y0, shaftEnd);
      for (let y = from; y <= to; y += 1) points.push({ x, y });
    }
    for (let offset = -headSize; offset <= headSize; offset += 1) {
      const baseY = y1 - dir * headSize;
      const edgeY = y1 - dir * Math.abs(offset);
      const from = Math.min(baseY, edgeY);
      const to = Math.max(baseY, edgeY);
      for (let y = from; y <= to; y += 1) points.push({ x: centerX + offset, y });
    }
    return points;
  }
  return null;
}

function filledPolygonPoints(vertices: Array<{ x: number; y: number }>): Array<{ x: number; y: number }> {
  const minX = Math.floor(Math.min(...vertices.map((point) => point.x)));
  const maxX = Math.ceil(Math.max(...vertices.map((point) => point.x)));
  const minY = Math.floor(Math.min(...vertices.map((point) => point.y)));
  const maxY = Math.ceil(Math.max(...vertices.map((point) => point.y)));
  const points: Array<{ x: number; y: number }> = [];
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      if (pointInPolygon(x, y, vertices)) points.push({ x, y });
    }
  }
  return points;
}

function polygonEdgePoints(vertices: Array<{ x: number; y: number }>): Array<{ x: number; y: number }> {
  const points: Array<{ x: number; y: number }> = [];
  vertices.forEach((point, index) => {
    const next = vertices[(index + 1) % vertices.length];
    points.push(...linePoints(Math.round(point.x), Math.round(point.y), Math.round(next.x), Math.round(next.y)));
  });
  return points;
}

function pointInPolygon(x: number, y: number, vertices: Array<{ x: number; y: number }>): boolean {
  let inside = false;
  for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i, i += 1) {
    const a = vertices[i];
    const b = vertices[j];
    const intersects = a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y || 1) + a.x;
    if (intersects) inside = !inside;
  }
  return inside;
}

function hexToRgba(hex: string, alpha: number): string {
  const value = hex.replace('#', '');
  const r = Number.parseInt(value.slice(0, 2), 16);
  const g = Number.parseInt(value.slice(2, 4), 16);
  const b = Number.parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function drawToolImpactPreview(
  context: CanvasRenderingContext2D,
  project: BeadProject,
  tool: ToolId,
  selectedColorId: string,
  hoverPoint: PointerGridPoint,
  eraserSize: number,
  moveMode: MoveMode,
  removeMode: RemoveMode,
  mirrorMode: MoveMode,
  clipboardPattern: ClipboardPattern | null,
  copyMode: CopyMode,
  copySelectionIndices: number[],
  textToolValue: string,
  textToolDirection: TextDirection,
  textToolSize: number,
  textToolSpacing: number,
  cellSize: number,
): void {
  if (tool === 'eraser') {
    if (eraserSize <= 0) return;
    const indices = collectBrushIndices(hoverPoint.gridX, hoverPoint.gridY, eraserSize, project.width, project.height);
    drawCellSet(context, indices, project.width, cellSize, {
      fill: 'rgba(185, 58, 50, 0.08)',
      stroke: 'rgba(185, 58, 50, 0.42)',
      lineWidth: 1,
    });
    return;
  }

  if (tool === 'fill') {
    if (!hoverPoint.cell) return;
    const indices = collectFloodFillIndices(
      getActiveLayerCells(project),
      project.width,
      project.height,
      hoverPoint.cell.x,
      hoverPoint.cell.y,
      selectedColorId,
    );
    drawCellSet(context, indices, project.width, cellSize, {
      fill: 'rgba(23, 101, 106, 0.06)',
      stroke: 'rgba(23, 101, 106, 0.34)',
      lineWidth: 1,
    });
    return;
  }

  if (tool === 'remove') {
    if (!hoverPoint.cell) return;
    const cells = getActiveLayerCells(project);
    const startIndex = hoverPoint.cell.y * project.width + hoverPoint.cell.x;
    if (!cells[startIndex]) return;
    const indices =
      removeMode === 'same-connected'
        ? collectConnectedCellIndices(cells, project.width, project.height, hoverPoint.cell.x, hoverPoint.cell.y)
        : removeMode === 'all-same-color'
          ? collectSameColorIndices(cells, hoverPoint.cell.x, hoverPoint.cell.y, project.width)
          : collectConnectedOccupiedIndices(cells, project.width, project.height, hoverPoint.cell.x, hoverPoint.cell.y);
    drawCellSet(context, indices, project.width, cellSize, {
      fill: 'rgba(185, 58, 50, 0.065)',
      stroke: 'rgba(185, 58, 50, 0.34)',
      lineWidth: 1,
    });
    return;
  }

  if (tool === 'move') {
    if (!hoverPoint.cell) return;
    const cells = getActiveLayerCells(project);
    const startIndex = hoverPoint.cell.y * project.width + hoverPoint.cell.x;
    if (!cells[startIndex]) return;
    const indices =
      moveMode === 'partial'
        ? collectConnectedOccupiedIndices(cells, project.width, project.height, hoverPoint.cell.x, hoverPoint.cell.y)
        : cells.flatMap((colorId, index) => (colorId ? [index] : []));
    drawCellBoundarySet(context, indices, project.width, cellSize);
    return;
  }

  if (tool === 'copy') {
    if (!hoverPoint.cell) return;
    const cells = getActiveLayerCells(project);
    const startIndex = hoverPoint.cell.y * project.width + hoverPoint.cell.x;
    if (!cells[startIndex]) return;
    if (copyMode === 'selection') {
      if (copySelectionIndices.includes(startIndex)) return;
      drawCopySelectionSet(context, [startIndex], project.width, cellSize, 0.7);
      return;
    }
    const indices = collectConnectedOccupiedIndices(cells, project.width, project.height, hoverPoint.cell.x, hoverPoint.cell.y);
    drawCellBoundarySet(context, indices, project.width, cellSize);
    return;
  }

  if (tool === 'paste') {
    if (!hoverPoint.cell || !clipboardPattern) return;
    drawClipboardPatternPreview(context, clipboardPattern, hoverPoint.cell.x, hoverPoint.cell.y, project.width, project.height, cellSize);
    return;
  }

  if (tool === 'mirror') {
    if (!hoverPoint.cell) return;
    const cells = getActiveLayerCells(project);
    const startIndex = hoverPoint.cell.y * project.width + hoverPoint.cell.x;
    if (!cells[startIndex]) return;
    const indices =
      mirrorMode === 'partial'
        ? collectConnectedOccupiedIndices(cells, project.width, project.height, hoverPoint.cell.x, hoverPoint.cell.y)
        : cells.flatMap((colorId, index) => (colorId ? [index] : []));
    drawCellBoundarySet(context, indices, project.width, cellSize);
    return;
  }

  if (tool === 'recolor') {
    if (!hoverPoint.cell) return;
    const sourceColorId = getTopVisibleColor(project, hoverPoint.cell.y * project.width + hoverPoint.cell.x);
    if (!sourceColorId || sourceColorId === selectedColorId) return;
    const indices = collectRecolorIndices(project, sourceColorId);
    drawCellSet(context, indices, project.width, cellSize, {
      fill: 'rgba(240, 200, 75, 0.18)',
      stroke: 'rgba(23, 101, 106, 0.74)',
      lineWidth: 1.55,
    });
    return;
  }

  if (tool === 'text') {
    if (!hoverPoint.cell) return;
    const indices = collectTextIndices(textToolValue, textToolDirection, textToolSize, textToolSpacing, hoverPoint.cell.x, hoverPoint.cell.y, project.width, project.height);
    drawShapePreview(context, indices, project.width, cellSize, selectedColorId);
    return;
  }

  if (tool === 'pencil') return;

  if (tool !== 'eyedropper' || !hoverPoint.cell) return;
  drawCellSet(context, [hoverPoint.cell.y * project.width + hoverPoint.cell.x], project.width, cellSize, {
    stroke: 'rgba(90, 78, 38, 0.62)',
    lineWidth: 1.2,
  });
}

function drawCellBoundarySet(
  context: CanvasRenderingContext2D,
  indices: number[],
  width: number,
  cellSize: number,
): void {
  if (indices.length === 0) return;
  const selected = new Set(indices);
  context.save();
  context.fillStyle = 'rgba(23, 101, 106, 0.045)';
  indices.forEach((index) => {
    const x = index % width;
    const y = Math.floor(index / width);
    context.fillRect(x * cellSize + 1, y * cellSize + 1, cellSize - 2, cellSize - 2);
  });
  context.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  context.lineWidth = Math.max(2.4, cellSize * 0.16);
  context.lineCap = 'square';
  context.lineJoin = 'miter';
  strokeCellBoundary(context, indices, selected, width, cellSize);
  context.strokeStyle = 'rgba(23, 101, 106, 0.92)';
  context.lineWidth = Math.max(1.2, cellSize * 0.075);
  strokeCellBoundary(context, indices, selected, width, cellSize);
  context.restore();
}

function drawCopySelectionSet(
  context: CanvasRenderingContext2D,
  indices: number[],
  width: number,
  cellSize: number,
  alpha = 1,
): void {
  if (indices.length === 0) return;
  context.save();
  indices.forEach((index) => {
    const x = index % width;
    const y = Math.floor(index / width);
    const centerX = x * cellSize + cellSize / 2;
    const centerY = y * cellSize + cellSize / 2;
    const radius = cellSize * 0.39;
    context.beginPath();
    context.arc(centerX, centerY, radius, 0, Math.PI * 2);
    context.fillStyle = `rgba(23, 101, 106, ${0.16 * alpha})`;
    context.fill();
    context.lineWidth = Math.max(2.2, cellSize * 0.13);
    context.strokeStyle = `rgba(255, 255, 255, ${0.92 * alpha})`;
    context.stroke();
    context.beginPath();
    context.arc(centerX, centerY, radius, 0, Math.PI * 2);
    context.lineWidth = Math.max(1.25, cellSize * 0.075);
    context.strokeStyle = `rgba(23, 101, 106, ${0.96 * alpha})`;
    context.stroke();
    context.beginPath();
    context.arc(centerX, centerY, Math.max(1.8, cellSize * 0.12), 0, Math.PI * 2);
    context.fillStyle = `rgba(23, 101, 106, ${0.9 * alpha})`;
    context.fill();
  });
  context.restore();
}

function strokeCellBoundary(
  context: CanvasRenderingContext2D,
  indices: number[],
  selected: Set<number>,
  width: number,
  cellSize: number,
): void {
  indices.forEach((index) => {
    const x = index % width;
    const y = Math.floor(index / width);
    const left = x * cellSize;
    const top = y * cellSize;
    const right = left + cellSize;
    const bottom = top + cellSize;
    const topNeighbor = index - width;
    const bottomNeighbor = index + width;
    const leftNeighbor = x > 0 ? index - 1 : -1;
    const rightNeighbor = x < width - 1 ? index + 1 : -1;
    if (!selected.has(topNeighbor)) {
      context.beginPath();
      context.moveTo(left, top);
      context.lineTo(right, top);
      context.stroke();
    }
    if (!selected.has(rightNeighbor)) {
      context.beginPath();
      context.moveTo(right, top);
      context.lineTo(right, bottom);
      context.stroke();
    }
    if (!selected.has(bottomNeighbor)) {
      context.beginPath();
      context.moveTo(left, bottom);
      context.lineTo(right, bottom);
      context.stroke();
    }
    if (!selected.has(leftNeighbor)) {
      context.beginPath();
      context.moveTo(left, top);
      context.lineTo(left, bottom);
      context.stroke();
    }
  });
}

function drawCellSet(
  context: CanvasRenderingContext2D,
  indices: number[],
  width: number,
  cellSize: number,
  style: { fill?: string; stroke: string; lineWidth: number },
): void {
  if (indices.length === 0) return;
  context.save();
  if (style.fill) context.fillStyle = style.fill;
  context.strokeStyle = style.stroke;
  context.lineWidth = style.lineWidth;
  indices.forEach((index) => {
    const x = index % width;
    const y = Math.floor(index / width);
    const left = x * cellSize;
    const top = y * cellSize;
    if (style.fill) context.fillRect(left + 1, top + 1, cellSize - 2, cellSize - 2);
    context.strokeRect(left + 1.5, top + 1.5, cellSize - 3, cellSize - 3);
  });
  context.restore();
}

function collectRecolorIndices(project: BeadProject, sourceColorId: string): number[] {
  const indices = new Set<number>();
  (project.layers ?? []).forEach((layer) => {
    if (!layer.visible || layer.locked) return;
    layer.cells.forEach((colorId, index) => {
      if (colorId === sourceColorId) indices.add(index);
    });
  });
  return [...indices];
}

function collectBrushIndices(centerX: number, centerY: number, size: number, width: number, height: number): number[] {
  if (size <= 0.5) {
    const x = Math.floor(centerX);
    const y = Math.floor(centerY);
    return x >= 0 && y >= 0 && x < width && y < height ? [y * width + x] : [];
  }
  const diameter = Math.max(1, Math.round(size));
  const radius = diameter / 2;
  const minX = Math.max(0, Math.floor(centerX - radius - 0.5));
  const maxX = Math.min(width - 1, Math.ceil(centerX + radius - 0.5));
  const minY = Math.max(0, Math.floor(centerY - radius - 0.5));
  const maxY = Math.min(height - 1, Math.ceil(centerY + radius - 0.5));
  const indices: number[] = [];
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      if (circleIntersectsCell(centerX, centerY, radius, x, y)) {
        indices.push(y * width + x);
      }
    }
  }
  return indices;
}

function circleIntersectsCell(centerX: number, centerY: number, radius: number, cellX: number, cellY: number): boolean {
  const activationInset = 0.3;
  const closestX = Math.max(cellX + activationInset, Math.min(cellX + 1 - activationInset, centerX));
  const closestY = Math.max(cellY + activationInset, Math.min(cellY + 1 - activationInset, centerY));
  const dx = closestX - centerX;
  const dy = closestY - centerY;
  return dx * dx + dy * dy <= radius * radius;
}

function collectFloodFillIndices(
  cells: Array<string | null>,
  width: number,
  height: number,
  x: number,
  y: number,
  selectedColorId: string,
): number[] {
  const startIndex = y * width + x;
  const target = cells[startIndex];
  if (target === selectedColorId) return [startIndex];
  return collectConnectedCellIndices(cells, width, height, x, y);
}

function collectConnectedCellIndices(
  cells: Array<string | null>,
  width: number,
  height: number,
  x: number,
  y: number,
): number[] {
  const startIndex = y * width + x;
  const target = cells[startIndex];
  const seen = new Set<number>();
  const stack = [[x, y]];
  while (stack.length > 0) {
    const [cx, cy] = stack.pop() as [number, number];
    if (cx < 0 || cy < 0 || cx >= width || cy >= height) continue;
    const index = cy * width + cx;
    if (seen.has(index) || cells[index] !== target) continue;
    seen.add(index);
    stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
  }
  return [...seen];
}

function collectSameColorIndices(
  cells: Array<string | null>,
  x: number,
  y: number,
  width: number,
): number[] {
  const target = cells[y * width + x];
  if (!target) return [];
  return cells.flatMap((colorId, index) => (colorId === target ? [index] : []));
}

function createClipboardPattern(cells: Array<string | null>, width: number, indices: number[]): ClipboardPattern {
  if (indices.length === 0) return { width: 0, height: 0, cells: [] };
  let minX = width;
  let maxX = -1;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = -1;
  indices.forEach((index) => {
    const x = index % width;
    const y = Math.floor(index / width);
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  });
  const patternWidth = maxX - minX + 1;
  const patternHeight = maxY - minY + 1;
  const patternCells = Array<string | null>(patternWidth * patternHeight).fill(null);
  indices.forEach((index) => {
    const colorId = cells[index];
    if (!colorId) return;
    const x = index % width;
    const y = Math.floor(index / width);
    patternCells[(y - minY) * patternWidth + (x - minX)] = colorId;
  });
  return { width: patternWidth, height: patternHeight, cells: patternCells };
}

function pasteClipboardPattern(
  cells: Array<string | null>,
  width: number,
  height: number,
  pattern: ClipboardPattern,
  startX: number,
  startY: number,
): Array<string | null> {
  const next = cells.slice();
  pattern.cells.forEach((colorId, index) => {
    if (!colorId) return;
    const x = startX + (index % pattern.width);
    const y = startY + Math.floor(index / pattern.width);
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    next[y * width + x] = colorId;
  });
  return next;
}

// Compute the allowed travel and stationary beads only once per drag.
function startMove(cells: BeadProject['cells'], width: number, height: number, start: { x: number; y: number }, mode: MoveMode) {
  const indices = mode === 'partial'
    ? collectConnectedOccupiedIndices(cells, width, height, start.x, start.y)
    : cells.flatMap((id, i) => id ? [i] : []);
  const fixed = cells.slice();
  let minDx = -width, maxDx = width, minDy = -height, maxDy = height;
  for (const i of indices) {
    fixed[i] = null;
    const x = i % width;
    const y = Math.floor(i / width);
    minDx = Math.max(minDx, -x);
    maxDx = Math.min(maxDx, width - 1 - x);
    minDy = Math.max(minDy, -y);
    maxDy = Math.min(maxDy, height - 1 - y);
  }
  return { start, indices, fixed, minDx, maxDx, minDy, maxDy, offset: 0, cells };
}

function mirrorCells(
  cells: Array<string | null>,
  width: number,
  height: number,
  direction: MirrorDirection,
  selectionIndices: number[] = [],
): Array<string | null> {
  const moveIndices = selectionIndices.length > 0 ? selectionIndices : cells.flatMap((colorId, index) => (colorId ? [index] : []));
  if (moveIndices.length === 0) return cells;
  let minX = width;
  let maxX = -1;
  let minY = height;
  let maxY = -1;
  moveIndices.forEach((index) => {
    const x = index % width;
    const y = Math.floor(index / width);
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  });
  const selected = new Set(moveIndices);
  const next = selectionIndices.length > 0 ? cells.slice() : Array<string | null>(width * height).fill(null);
  if (selectionIndices.length > 0) {
    const canMirror = moveIndices.every((index) => {
      const x = index % width;
      const y = Math.floor(index / width);
      const nextX = direction === 'horizontal' ? minX + maxX - x : x;
      const nextY = direction === 'vertical' ? minY + maxY - y : y;
      const nextIndex = nextY * width + nextX;
      return selected.has(nextIndex) || !cells[nextIndex];
    });
    if (!canMirror) return cells;
    moveIndices.forEach((index) => {
      next[index] = null;
    });
  }
  moveIndices.forEach((index) => {
    const colorId = cells[index];
    if (!colorId) return;
    const x = index % width;
    const y = Math.floor(index / width);
    const nextX = direction === 'horizontal' ? minX + maxX - x : x;
    const nextY = direction === 'vertical' ? minY + maxY - y : y;
    next[nextY * width + nextX] = colorId;
  });
  return next;
}

function collectConnectedOccupiedIndices(
  cells: Array<string | null>,
  width: number,
  height: number,
  x: number,
  y: number,
): number[] {
  const startIndex = y * width + x;
  if (!cells[startIndex]) return [];
  const seen = new Set<number>();
  const stack = [[x, y]];
  const neighbors = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  while (stack.length > 0) {
    const [cx, cy] = stack.pop() as [number, number];
    if (cx < 0 || cy < 0 || cx >= width || cy >= height) continue;
    const index = cy * width + cx;
    if (seen.has(index) || !cells[index]) continue;
    seen.add(index);
    neighbors.forEach(([dx, dy]) => stack.push([cx + dx, cy + dy]));
  }
  return [...seen];
}

function drawReferenceImage(
  context: CanvasRenderingContext2D,
  project: BeadProject,
  cellSize: number,
  reference: ReferenceImageRenderOptions,
): void {
  if (!reference.image) return;
  const bounds = { x: 0, y: 0, width: project.width, height: project.height };
  if (bounds.width <= 0 || bounds.height <= 0) return;
  context.save();
  context.globalAlpha = Math.max(0.05, Math.min(0.9, reference.opacity));
  context.imageSmoothingEnabled = true;
  const scale = Math.max(0.25, Math.min(3, reference.scale));
  const imageWidth = reference.image.naturalWidth || reference.image.width;
  const imageHeight = reference.image.naturalHeight || reference.image.height;
  const imageRatio = imageWidth > 0 && imageHeight > 0 ? imageWidth / imageHeight : bounds.width / bounds.height;
  const boundsRatio = bounds.width / bounds.height;
  const fitWidth = imageRatio >= boundsRatio ? bounds.width : bounds.height * imageRatio;
  const fitHeight = imageRatio >= boundsRatio ? bounds.width / imageRatio : bounds.height;
  const drawWidth = fitWidth * scale;
  const drawHeight = fitHeight * scale;
  const drawX = bounds.x + (bounds.width - drawWidth) / 2 + reference.offset.x;
  const drawY = bounds.y + (bounds.height - drawHeight) / 2 + reference.offset.y;
  context.drawImage(
    reference.image,
    drawX * cellSize,
    drawY * cellSize,
    drawWidth * cellSize,
    drawHeight * cellSize,
  );
  context.restore();
}

function drawGrid(context: CanvasRenderingContext2D, project: BeadProject, cellSize: number, zoom: number, dark: boolean) {
  context.strokeStyle = dark ? '#ffffff21' : '#56463126';
  context.lineWidth = Math.min(1.25, 0.9 / zoom);
  context.beginPath();
  for (let x = 1; x < project.width; x++) {
    context.moveTo(x * cellSize, 0);
    context.lineTo(x * cellSize, project.height * cellSize);
  }
  for (let y = 1; y < project.height; y++) {
    context.moveTo(0, y * cellSize);
    context.lineTo(project.width * cellSize, y * cellSize);
  }
  context.stroke();
}

// Keep the rulers legible at any zoom without covering edge beads.
function drawCoordinates(context: CanvasRenderingContext2D, project: BeadProject, cellSize: number, zoom: number, dark: boolean) {
  const step = 5 * Math.ceil(28 / (5 * cellSize * zoom));
  context.fillStyle = dark ? '#b1bdba' : '#696c64';
  context.font = `${12 / zoom}px system-ui`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  for (let x = 0; x < project.width; x += step) {
    context.fillText(String(x + 1), (x + 0.5) * cellSize, -15 / zoom);
  }
  context.textAlign = 'right';
  for (let y = 0; y < project.height; y += step) {
    context.fillText(String(y + 1), -9 / zoom, (y + 0.5) * cellSize);
  }
}

function drawPegboardBoundaries(context: CanvasRenderingContext2D, project: BeadProject, cellSize: number, zoom: number, dark: boolean) {
  const verticalGuides = guideLineCenters(project.width, project.boardSettings.boardWidth, cellSize);
  const horizontalGuides = guideLineCenters(project.height, project.boardSettings.boardHeight, cellSize);

  context.save();
  context.strokeStyle = dark ? '#9bdfcf4f' : '#2974664f';
  context.lineWidth = Math.min(1.7, 1 / zoom);
  verticalGuides.forEach((x, index) => {
    context.setLineDash(index % 2 === 0 ? [] : [4, 6]);
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, project.height * cellSize);
    context.stroke();
  });
  horizontalGuides.forEach((y, index) => {
    context.setLineDash(index % 2 === 0 ? [] : [4, 6]);
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(project.width * cellSize, y);
    context.stroke();
  });
  context.setLineDash([]);
  context.restore();
}

function guideLineCenters(totalCells: number, boardCells: number, cellSize: number): number[] {
  const centers = new Set<number>();
  const boardSize = Math.max(1, boardCells);
  for (let boardStart = 0; boardStart < totalCells; boardStart += boardSize) {
    const segmentLength = Math.min(boardSize, totalCells - boardStart);
    for (let offset = 1; offset < segmentLength; offset += 5) {
      centers.add((boardStart + offset) * cellSize);
    }
    if (segmentLength > 1) {
      centers.add((boardStart + segmentLength - 1) * cellSize);
    }
  }
  return [...centers].sort((a, b) => a - b);
}

function drawBead(
  context: CanvasRenderingContext2D,
  color: PaletteColor,
  opacity: number,
  left: number,
  top: number,
  cellSize: number,
  dark: boolean,
  showHole: boolean,
): void {
  context.globalAlpha = Number.isFinite(opacity) ? opacity : 1;
  context.beginPath();
  context.fillStyle = color.hex;
  const cx = left + cellSize / 2;
  const cy = top + cellSize / 2;
  context.arc(cx, cy, cellSize * 0.44, 0, Math.PI * 2);
  if (showHole) {
    context.moveTo(cx + cellSize * 0.13, cy);
    context.arc(cx, cy, cellSize * 0.13, 0, Math.PI * 2);
  }
  context.fill('evenodd');
  if (dark ? Math.max(...color.rgb) < 95 : isLightColor(color.rgb)) {
    context.strokeStyle = dark ? '#ffffff59' : '#11182738';
    context.lineWidth = Math.max(1, cellSize * 0.055);
    context.stroke();
  }
  context.globalAlpha = 1;
}

function isLightColor(rgb: [number, number, number]): boolean {
  const luminance = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  return luminance > 218;
}

function drawStackOverlay(
  context: CanvasRenderingContext2D,
  stack: string[],
  left: number,
  top: number,
  cellSize: number,
): void {
  const count = stack.length;
  const badgeRadius = Math.max(3.5, Math.min(5.5, cellSize * 0.25));
  const badgeX = left + badgeRadius + 1;
  const badgeY = top + badgeRadius + 1;
  const stripColors = stack.slice(-4);
  const stripWidth = Math.max(2, Math.min(3.2, cellSize * 0.15));
  const stripHeight = cellSize - 6;
  const stripLeft = left + cellSize - stripWidth - 2;
  const stripTop = top + 3;
  const segmentHeight = stripHeight / stripColors.length;

  context.save();
  context.beginPath();
  context.fillStyle = 'rgba(17, 24, 39, 0.72)';
  context.arc(badgeX, badgeY, badgeRadius, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#ffffff';
  context.font = `${Math.max(7, badgeRadius * 1.35)}px Arial`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(String(Math.min(count, 9)), badgeX, badgeY + 0.2);
  if (count > 9) {
    context.beginPath();
    context.fillStyle = '#ffffff';
    context.arc(badgeX + badgeRadius * 0.78, badgeY - badgeRadius * 0.78, Math.max(1, badgeRadius * 0.22), 0, Math.PI * 2);
    context.fill();
  }
  context.fillStyle = 'rgba(17, 24, 39, 0.42)';
  context.fillRect(stripLeft - 0.5, stripTop - 0.5, stripWidth + 1, stripHeight + 1);
  stripColors.forEach((colorId, index) => {
    const color = getColor(colorId);
    if (!color) return;
    context.fillStyle = color.hex;
    context.fillRect(stripLeft, stripTop + index * segmentHeight, stripWidth, Math.ceil(segmentHeight));
  });
  if (count > stripColors.length) {
    context.fillStyle = 'rgba(255, 255, 255, 0.92)';
    context.fillRect(stripLeft, stripTop + stripHeight - Math.max(1, stripHeight * 0.12), stripWidth, Math.max(1, stripHeight * 0.12));
  }
  context.restore();
}

function drawCellAlert(context: CanvasRenderingContext2D, left: number, top: number, cellSize: number): void {
  const centerX = left + cellSize / 2;
  const centerY = top + cellSize / 2;
  const radius = cellSize * 0.43;
  const badgeRadius = Math.max(4.2, cellSize * 0.23);
  const badgeX = left + cellSize - badgeRadius - 1.4;
  const badgeY = top + badgeRadius + 1.4;
  context.save();
  context.beginPath();
  context.fillStyle = 'rgba(255, 193, 7, 0.28)';
  context.arc(centerX, centerY, radius, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = 'rgba(185, 58, 50, 0.95)';
  context.lineWidth = Math.max(1.6, cellSize * 0.11);
  context.stroke();
  context.beginPath();
  context.fillStyle = '#b93a32';
  context.arc(badgeX, badgeY, badgeRadius, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#ffffff';
  context.font = `${Math.max(8, badgeRadius * 1.65)}px Arial`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('!', badgeX, badgeY + 0.3);
  context.restore();
}

function getActiveLayerCells(project: BeadProject): Array<string | null> {
  return (project.layers ?? []).find((layer) => layer.id === project.activeLayerId)?.cells ?? project.cells;
}

function getTopVisibleColor(project: BeadProject, index: number): string | null {
  const layers = project.layers ?? [];
  for (let layerIndex = layers.length - 1; layerIndex >= 0; layerIndex -= 1) {
    const layer = layers[layerIndex];
    if (!layer.visible) continue;
    const colorId = layer.cells?.[index];
    if (colorId) return colorId;
  }
  return null;
}

function floodFill(
  cells: Array<string | null>,
  width: number,
  height: number,
  x: number,
  y: number,
  selectedColorId: string,
): Array<string | null> {
  const next = cells.slice();
  const startIndex = y * width + x;
  const target = next[startIndex];
  if (target === selectedColorId) return next;
  const replacement = selectedColorId;
  const stack = [[x, y]];
  while (stack.length > 0) {
    const [cx, cy] = stack.pop() as [number, number];
    if (cx < 0 || cy < 0 || cx >= width || cy >= height) continue;
    const index = cy * width + cx;
    if (next[index] !== target) continue;
    next[index] = replacement;
    stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
  }
  return next;
}

function readableTextColor(rgb: [number, number, number]): string {
  const luminance = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
  return luminance < 130 ? '#ffffff' : '#111827';
}
