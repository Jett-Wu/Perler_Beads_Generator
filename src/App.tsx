import WorkspaceCanvas from './WorkspaceCanvas';
import ThreePreview from './ThreePreview';
import { downloadDraftBackup, downloadPrintPdf, downloadPrintPng, downloadProjectJson, downloadUsageWorkbook } from './exporters';
import type { PrintExportOptions } from './exporters';
import { basicPalette, colorDistance, completePalette, getColor, nearestPaletteColor } from './palette';
import { autosaveKey, composeVisibleCells, createLayer, createProject, loadDraft, normalizeProject, saveDraft, withCells, withLayers } from './project';
import { findIsolatedBeads, summarizeProjectUsage, summarizeUsage } from './usage';
import { encodeGuide, guideColumns, guideRows, restoreGuide, type GuideProgress } from './guide';
import type { ArrowKind, BackgroundMode, BeadProject, ClipboardPattern, CopyMode, GenerationStyle, MirrorDirection, MoveMode, RemoveMode, RightClickAction, ShapeFillMode, ShapeKind, TextDirection, ToolId } from './types';

const { useEffect, useMemo, useRef, useState } = React;

type Language = 'zh' | 'en';

type Menu = 'board' | 'view' | 'preferences' | 'export';
type Theme = 'system' | 'light' | 'dark';
const themeKey = 'perler-beads-generator:theme';
const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
const languageKey = 'perler-beads-generator:language';
const guideKey = 'perler-beads-generator:guide';

function readPreference(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function savePreference(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* The preference still applies to this tab. */ }
}

const ui: Record<Language, any> = {
    zh: {
        appName: '拼豆图纸生成器',
        board: '拼豆板',
        view: '视图',
        preferences: '偏好设置',
        appearance: '外观',
        guideShort: '逐色',
        importSettings: '转换设置',
        conversionSummary: (w: number, n: number) => `宽 ${w || '–'} 格 · ${n} 色`,
        apply: '应用',
        commonSizes: '常用尺寸',
        rightClick: '右键',
        rightClickHint: '右键平移用于拖动画布；右键擦除只清除落点格子，不受橡皮大小影响。',
        pan: '平移',
        erase: '擦除',
        new: '新建画布',
        clear: '清空当前层',
        undo: '撤销',
        redo: '重做',
        exportPatternFull: '导出图纸',
        exportUsageFull: '导出用量',
        exportRecordFull: '保存工程',
        importRecordFull: '打开工程',
        exportPatternTitle: '导出图纸',
        exportUsageTitle: '导出用量清单 Excel',
        exportRecordTitle: '保存工程文件 JSON',
        importRecordTitle: '打开工程文件 JSON',
        usageExported: '用量清单 Excel 已导出。',
        recordExported: '已导出工程文件',
        recordImported: '已打开工程',
        saveFailed: '草稿未能自动保存，请下载工程',
        draftPaused: '无法读取旧草稿，自动保存已暂停',
        backupDraft: '下载旧草稿',
        resumeSave: '恢复自动保存',
        confirmResume: '恢复自动保存会用当前工程覆盖旧草稿。确定继续？',
        regenerate: '用原图替换当前层',
        hiddenCanvasHint: '当前图层已隐藏',
        invalidRecord: '工程数据不完整或格式有误',
        unreadableRecord: '无法读取工程文件',

        showColorCodes: '显示色号',
        showGuideLines: '辅助线',
        projectNickname: '作品昵称',
        authorNickname: '作者昵称',
        exportFormat: '导出格式',
        exportBounds: '导出范围',
        exportPatternBounds: '图案尺寸',
        exportCanvasBounds: '画布尺寸',
        optional: '可选',
        exportNow: '导出',
        preview3d: '3D 预览',
        previewEmpty: '拼豆后可旋转预览',
        previewUnavailable: '当前浏览器无法显示 3D 预览',
        theme: { system: '跟随系统', light: '浅色', dark: '深色' },
        importHint: '拖放或粘贴图片',
        usedColors: '画布用色',
        searchColors: '查色号',
        noColors: '当前色卡无此色号',
        assemble: '逐色拼豆',
        backToEdit: '返回编辑',
        placed: '已拼',
        markPlaced: '完成此色',
        unmark: '取消完成',
        allPlaced: '全部拼好',
        visiblePattern: '可见图案',
        guideViews: ['全图', '单色', '逐行'],
        previousRow: '上一行',
        nextRow: '下一行',
        undoMark: '撤销标记',
        startOver: '重新拼',
        restartHint: '清除这张图的拼豆进度？',
        guideNotSaved: '无法保存拼豆进度，刷新后将丢失',
        guideTip: '点图换色 · 拖动平移',
        rowNumber: (n: number) => `第 ${n} 行`,
        columns: '列',
        remaining: (n: number) => `剩 ${n} 颗`,
        imagePanel: '图片',
        toolsPanel: '面板',
        imageToPattern: '图片转拼豆',
        referenceImage: '参考图',
        uploadReferenceImage: '添加参考图',
        showReferenceImage: '显示参考图',
        referenceOpacity: '透明度',
        referenceAdjust: '拖动/缩放',
        referenceAdjustHint: '正在拖动/缩放参考图',
        resetReferenceTransform: '重置位置',
        referencePlacement: '显示位置',
        referenceBelow: '拼豆下方',
        referenceAbove: '拼豆上方',

        uploadImage: '选择图片',
        width: '宽度',
        colors: '色数上限',
        colorsHint: '上限越低，用色越少。相近颜色会自动合并，实际用色可能少于上限。',
        generationStyle: '生成风格',
        generationStyleCartoon: '卡通',
        generationStyleRealistic: '写实',
        tolerance: '容差',
        toleranceHint: '从图片边缘去除相近底色。容差越大，去除范围越广。',
        background: '背景',
        autoBackground: { cartoon: '自动识别白底', realistic: '自动保留背景' },
        keepBackground: '保留背景',
        removeWhite: '去除背景',
        preparingPattern: '正在生成图案',
        autoGenerateHint: '调整参数自动更新原图层。手绘或切换图层后，需手动替换。',
        palette: '调色盘',
        adjustments: '调整',
        adjustmentTitle: '当前图层调整',
        brightness: '亮度',
        contrast: '对比度',
        saturation: '饱和度',
        temperature: '色温',
        hue: '色相',
        resetAdjustments: '重置调整',
        adjustmentHint: '实时调整，可撤销。',
        colorCleanup: '颜色整理',
        colorCleanupHint: '合并相近色，减少碎色。',
        applyColorCleanup: '整理相近颜色',
        colorLimit: '色数上限',
        colorLimitHint: '限制当前图层颜色数。',
        applyColorLimit: '应用色数上限',
        layerColorsCleaned: (count: number) => (count > 0 ? `已整理 ${count} 颗拼豆。` : '当前图层没有需要整理的相近颜色。'),
        layerColorsLimited: (count: number, limit: number) => (count > 0 ? `已将当前图层限制到最多 ${limit} 色。` : `当前图层已经不超过 ${limit} 色。`),
        effects: '效果',
        invertEffect: '反色',
        grayscaleEffect: '灰阶',
        blackWhiteEffect: '黑白',
        effectApplied: (name: string, count: number) => `已应用${name}，影响 ${count} 颗拼豆。`,
        mardBasic: 'MARD 基础 · 221',
        mardComplete: 'MARD 完整 · 291',
        recentColors: '最近使用',
        layers: '图层',
        addLayer: '新建图层',
        deleteLayer: '删除',
        duplicateLayer: '复制图层',
        renameLayer: '重命名图层',
        reorderLayer: '拖动调整图层顺序',
        activeLayer: '当前图层',
        hiddenLayer: '已隐藏',
        lockedLayer: '已锁定',
        layerBeadCount: (count: number) => `${count} 颗`,
        usage: '用量',
        totalBeadsLabel: '总颗数',
        colorTypes: '颜色数',
        estimatedPacks: '预计包数',
        beadsPerPack: '每包颗数',
        countedLayerTitle: '计入图层',
        countAllLayers: '全部图层',
        countCurrentLayer: '当前图层',
        packCount: (count: number) => `${count} 包`,
        noUsage: '暂无用量',
        brandCodes: 'MARD 色卡',
        beadShape: '豆子形状',
        roundBeads: '圆形',
        squareBeads: '方形',
        layerOverlap: '重叠格子',
        showActiveLayerOnly: '只看当前图层',
        grid: '网格',
        coordinates: '坐标',
        countLayer: '计入用量',
        eye: '显示',
        lock: '锁定',
        unlock: '解锁',
        lockHint: '锁定后无法在这一层绘制或擦除',
        unlockHint: '解锁后可以继续编辑这一层',
        lockedCanvasHint: '当前图层已锁定',
        manyColors: '颜色较多，可以降低颜色数量。',
        noCountedLayers: '没有图层计入用量。',
        empty: '空',
        language: '语言',
        fit: '适配',
        close: '关闭',
        expandPreview: '放大 3D 预览',
        heightFromRatio: '高度将按图片比例计算。',
        colorCount: (n: number) => `${n} 色`,
        isolatedBeads: (count: number) => (count > 0 ? `${count} 颗拼豆无相邻，熨烫时留意。` : '没有无相邻拼豆。'),
        showIsolatedBeads: '显示无相邻拼豆',
        hideIsolatedBeads: '隐藏无相邻拼豆',
        eraserSize: '橡皮直径',
        removeScope: '消除范围',
        removeSameConnected: '同色连续',
        removeAllSameColor: '所有同色',
        removeConnected: '连续块',
        moveScope: '选中范围',
        moveLayer: '全图层',
        movePartial: '局部',
        panToolHint: '提示：使用其他工具时，右键默认用于拖动画布',
        mirrorDirection: '镜像方向',
        mirrorHorizontal: '左右',
        mirrorVertical: '上下',
        shapeType: '形状',
        shapeStyle: '样式',
        shapeOutline: '空心',
        shapeFilled: '实心',
        shapeLine: '直线',
        shapeRectangle: '矩形',
        shapeSquare: '正方',
        shapeEllipse: '椭圆',
        shapeCircle: '正圆',
        shapeTriangle: '三角',
        shapeArrow: '箭头',
        arrowStyle: '箭头',
        arrowSingle: '单向',
        arrowDouble: '双向',
        arrowBlock: '粗箭头',
        textContent: '文字内容',
        textDirection: '排列方向',
        textHorizontal: '横排',
        textVertical: '竖排',
        textSize: '文字高度',
        textSpacing: '文字间距',
        textPlaceholder: '文字 / 数字 / 字母 / 符号',
        clipboardPreview: '剪贴预览',
        clipboardEmpty: <>先用复制工具选择<br />复制范围</>,
        clipboardSize: (width: number, height: number, beads: number) => `${width} × ${height} - ${beads} 颗`,
        resetClipboard: '重置剪贴预览',
        copyScope: '复制范围',
        copyConnected: '连续块',
        copySelection: '多选拼豆',
        copySelectionHint: '左键选择或取消要复制的拼豆',
        copiedPattern: (width: number, height: number, beads: number) => `已复制 ${width} × ${height} 图案，${beads} 颗。`,
        copySelectionUpdated: (beads: number) => `已选择 ${beads} 颗拼豆。`,
        clipboardReset: '剪贴预览已重置。',
        pastedPattern: '已粘贴图案。',
        recoloredBeads: (count: number) => `已替换 ${count} 颗同色拼豆。`,
        brushCells: (count: number) => count ? `${count} 格` : '单格',
        tools: {
            pencil: { title: '画笔', hint: '绘制拼豆' },
            eraser: { title: '橡皮', hint: '清除格子，按 [ ] 调大小' },
            fill: { title: '填充', hint: '填充区域' },
            remove: { title: '消除', hint: '清除连续区域' },
            recolor: { title: '换色', hint: '替换同色拼豆' },
            eyedropper: { title: '吸管', hint: '拾取颜色，Alt + 单击可临时取色' },
            move: { title: '移动', hint: '移动当前图层图案' },
            copy: { title: '复制', hint: '复制连续图案' },
            paste: { title: '粘贴', hint: '粘贴已复制图案' },
            mirror: { title: '镜像', hint: '翻转当前图层图案' },
            shape: { title: '形状', hint: '绘制基础几何图形' },
            text: { title: '文字', hint: '插入点阵文字，按 [ ] 调高度' },
            pan: { title: '拖动', hint: '拖动画布' },
        },
    },
    en: {
        appName: <>Perler Beads<span> Generator</span></>,
        board: 'Pegboard',
        view: 'View',
        preferences: 'Preferences',
        appearance: 'Appearance',
        guideShort: 'Guide',
        importSettings: 'Conversion',
        conversionSummary: (w: number, n: number) => `${w || '–'} wide · ${n} colors`,
        apply: 'Apply',
        commonSizes: 'Presets',
        rightClick: 'Right click',
        rightClickHint: 'Right-click pan drags the canvas; right-click erase clears only the pointed cell and ignores eraser size.',
        pan: 'Pan',
        erase: 'Erase',
        new: 'New canvas',
        clear: 'Clear current layer',
        undo: 'Undo',
        redo: 'Redo',
        exportPatternFull: 'Export',
        exportUsageFull: 'Usage',
        exportRecordFull: 'Save project',
        importRecordFull: 'Open project',
        exportPatternTitle: 'Export pattern',
        exportUsageTitle: 'Export usage workbook',
        exportRecordTitle: 'Save project as JSON',
        importRecordTitle: 'Open JSON project',
        usageExported: 'Usage workbook exported.',
        recordExported: 'Project exported',
        recordImported: 'Project opened',
        invalidRecord: 'Incomplete or invalid project data',
        unreadableRecord: 'Could not read the project file',

        showColorCodes: 'Codes',
        showGuideLines: 'Guide lines',
        projectNickname: 'Pattern name',
        authorNickname: 'Author name',
        exportFormat: 'Export format',
        exportBounds: 'Export bounds',
        exportPatternBounds: 'Pattern size',
        exportCanvasBounds: 'Canvas size',
        optional: 'Optional',
        exportNow: 'Export',
        preview3d: '3D Preview',
        previewEmpty: 'Add beads to preview in 3D',
        previewUnavailable: '3D preview unavailable in this browser',
        theme: { system: 'System', light: 'Light', dark: 'Dark' },
        importHint: 'Drop or paste an image',
        usedColors: 'On canvas',
        searchColors: 'Find code',
        noColors: 'No match in this palette',
        assemble: 'Bead by color',
        backToEdit: 'Back to editor',
        placed: 'Placed',
        markPlaced: 'Finish color',
        unmark: 'Undo finish',
        allPlaced: 'All done',
        visiblePattern: 'Visible pattern',
        guideViews: ['Full', 'Color', 'By row'],
        previousRow: 'Previous row',
        nextRow: 'Next row',
        undoMark: 'Undo mark',
        startOver: 'Start over',
        restartHint: 'Reset assembly progress for this pattern?',
        guideNotSaved: 'Progress cannot be saved and will be lost on reload',
        guideTip: 'Tap to pick · Drag to pan',
        rowNumber: (n: number) => `Row ${n}`,
        columns: 'Cols',
        remaining: (n: number) => `${n} left`,
        imagePanel: 'Images',
        toolsPanel: 'Panels',
        imageToPattern: 'Import Image',
        referenceImage: 'Reference',
        uploadReferenceImage: 'Upload reference',
        showReferenceImage: 'Show reference',
        referenceOpacity: 'Transparency',
        referenceAdjust: 'Move/scale',
        referenceAdjustHint: 'Moving/scaling reference image',
        resetReferenceTransform: 'Reset position',
        referencePlacement: 'Position',
        referenceBelow: 'Below',
        referenceAbove: 'Above',

        uploadImage: 'Choose image',
        width: 'Width',
        colors: 'Color limit',
        colorsHint: 'Lower the limit for fewer colors. Similar shades may merge, so the pattern can use fewer colors than the limit.',
        generationStyle: 'Style',
        generationStyleCartoon: 'Cartoon',
        generationStyleRealistic: 'Realistic',
        tolerance: 'Tolerance',
        toleranceHint: 'Remove similar colors from the edges. Higher tolerance removes more.',
        background: 'Background',
        autoBackground: { cartoon: 'Auto · Detect white', realistic: 'Auto · Keep' },
        keepBackground: 'Keep',
        removeWhite: 'Remove',
        preparingPattern: 'Generating pattern',
        autoGenerateHint: 'Settings update the original layer until you edit it or switch layers.',
        saveFailed: 'Autosave failed. Download your project',
        draftPaused: 'Draft unreadable. Autosave paused.',
        backupDraft: 'Download old draft',
        resumeSave: 'Resume autosave',
        confirmResume: 'Resuming will replace the old draft with your current project. Continue?',
        regenerate: 'Replace layer from image',
        hiddenCanvasHint: 'Current layer hidden',
        palette: 'Palette',
        adjustments: 'Adjust',
        adjustmentTitle: 'Active layer adjustment',
        brightness: 'Brightness',
        contrast: 'Contrast',
        saturation: 'Saturation',
        temperature: 'Temperature',
        hue: 'Hue',
        resetAdjustments: 'Reset adjustments',
        adjustmentHint: 'Live changes can be undone.',
        colorCleanup: 'Color cleanup',
        colorCleanupHint: 'Merge close colors and reduce speckles.',
        applyColorCleanup: 'Merge close colors',
        colorLimit: 'Color limit',
        colorLimitHint: 'Limit colors in the active layer.',
        applyColorLimit: 'Apply color limit',
        layerColorsCleaned: (count: number) => (count > 0 ? `${count} beads cleaned up.` : 'No close colors need cleanup in the active layer.'),
        layerColorsLimited: (count: number, limit: number) => (count > 0 ? `Active layer limited to ${limit} colors.` : `Active layer already has ${limit} colors or fewer.`),
        effects: 'Effects',
        invertEffect: 'Invert',
        grayscaleEffect: 'Grayscale',
        blackWhiteEffect: 'B/W',
        effectApplied: (name: string, count: number) => `${name} applied to ${count} beads.`,
        mardBasic: 'MARD Basic · 221',
        mardComplete: 'MARD Full · 291',
        recentColors: 'Recent',
        layers: 'Layers',
        addLayer: 'New layer',
        deleteLayer: 'Delete',
        duplicateLayer: 'Duplicate layer',
        renameLayer: 'Rename layer',
        reorderLayer: 'Drag to reorder layer',
        activeLayer: 'Active',
        hiddenLayer: 'Hidden',
        lockedLayer: 'Locked',
        layerBeadCount: (count: number) => `${count} ${count === 1 ? 'bead' : 'beads'}`,
        usage: 'Usage',
        totalBeadsLabel: 'Total beads',
        colorTypes: 'Colors',
        estimatedPacks: 'Est. packs',
        beadsPerPack: 'Beads per pack',
        countedLayerTitle: 'Counted layers',
        countAllLayers: 'All layers',
        countCurrentLayer: 'Current layer',
        packCount: (count: number) => `${count} ${count === 1 ? 'pack' : 'packs'}`,
        noUsage: 'No usage yet',
        brandCodes: 'MARD palette',
        beadShape: 'Bead shape',
        roundBeads: 'Round',
        squareBeads: 'Square',
        layerOverlap: 'Overlap',
        showActiveLayerOnly: 'Current layer only',
        grid: 'Grid',
        coordinates: 'Coords',
        countLayer: 'Include in usage',
        eye: 'Eye',
        lock: 'Lock',
        unlock: 'Unlock',
        lockHint: 'Lock this layer to prevent drawing or erasing on it',
        unlockHint: 'Unlock this layer to edit it again',
        lockedCanvasHint: 'Current layer is locked',
        manyColors: 'Many colors; consider lowering max colors.',
        noCountedLayers: 'No layers counted in usage.',
        empty: 'empty',
        language: 'Language',
        fit: 'Fit',
        close: 'Close',
        expandPreview: 'Expand 3D preview',
        heightFromRatio: 'Height is calculated from the image ratio.',
        colorCount: (n: number) => `${n} ${n === 1 ? 'color' : 'colors'}`,
        isolatedBeads: (count: number) => (count > 0 ? `${count} beads have no neighbors; watch when fusing.` : 'No beads without neighbors.'),
        showIsolatedBeads: 'Show beads without neighbors',
        hideIsolatedBeads: 'Hide beads without neighbors',
        eraserSize: 'Eraser diameter',
        removeScope: 'Clear range',
        removeSameConnected: 'Same area',
        removeAllSameColor: 'All same',
        removeConnected: 'Connected',
        moveScope: 'Selection',
        moveLayer: 'Layer',
        movePartial: 'Partial',
        panToolHint: 'Tip: when using other tools, right-click drags the canvas by default.',
        mirrorDirection: 'Mirror',
        mirrorHorizontal: 'Left-right',
        mirrorVertical: 'Up-down',
        shapeType: 'Shape',
        shapeStyle: 'Style',
        shapeOutline: 'Outline',
        shapeFilled: 'Filled',
        shapeLine: 'Line',
        shapeRectangle: 'Rect',
        shapeSquare: 'Square',
        shapeEllipse: 'Oval',
        shapeCircle: 'Circle',
        shapeTriangle: 'Triangle',
        shapeArrow: 'Arrow',
        arrowStyle: 'Arrow',
        arrowSingle: 'Single',
        arrowDouble: 'Double',
        arrowBlock: 'Block',
        textContent: 'Text',
        textDirection: 'Direction',
        textHorizontal: 'Horizontal',
        textVertical: 'Vertical',
        textSize: 'Text height',
        textSpacing: 'Spacing',
        textPlaceholder: 'Text / numbers / letters / symbols',
        clipboardPreview: 'Clipboard',
        clipboardEmpty: 'Copy a pattern first',
        clipboardSize: (width: number, height: number, beads: number) => `${width} × ${height} - ${beads} beads`,
        resetClipboard: 'Reset clipboard preview',
        copyScope: 'Copy range',
        copyConnected: 'Connected',
        copySelection: 'Select beads',
        copySelectionHint: 'Left-click to select or deselect individual beads.',
        copiedPattern: (width: number, height: number, beads: number) => `Copied ${width} x ${height}, ${beads} beads.`,
        copySelectionUpdated: (beads: number) => `${beads} beads selected.`,
        clipboardReset: 'Clipboard preview reset.',
        pastedPattern: 'Pattern pasted.',
        recoloredBeads: (count: number) => `${count} matching beads recolored.`,
        brushCells: (count: number) => count ? `${count} ${count === 1 ? 'cell' : 'cells'}` : 'Single cell',
        tools: {
            pencil: { title: 'Pencil', hint: 'Paint beads' },
            eraser: { title: 'Eraser', hint: 'Clear cells, resize with [ ]' },
            fill: { title: 'Fill', hint: 'Fill an area' },
            remove: { title: 'Clear', hint: 'Clear connected area' },
            recolor: { title: 'Recolor', hint: 'Replace matching beads' },
            eyedropper: { title: 'Dropper', hint: 'Pick color or Alt + click for a temporary pick' },
            move: { title: 'Move', hint: 'Move active layer artwork' },
            copy: { title: 'Copy', hint: 'Copy connected pattern' },
            paste: { title: 'Paste', hint: 'Paste copied pattern' },
            mirror: { title: 'Mirror', hint: 'Flip active layer artwork' },
            shape: { title: 'Shape', hint: 'Draw basic geometry' },
            text: { title: 'Text', hint: 'Insert dot text, resize with [ ]' },
            pan: { title: 'Drag', hint: 'Drag canvas' },
        },
    },
};

const tools: Array<{ id: ToolId; shortcut: string }> = [
  { id: 'pencil', shortcut: 'B' },
  { id: 'eraser', shortcut: 'E' },
  { id: 'fill', shortcut: 'G' },
  { id: 'remove', shortcut: 'D' },
  { id: 'recolor', shortcut: 'R' },
  { id: 'eyedropper', shortcut: 'I' },
  { id: 'move', shortcut: 'M' },
  { id: 'copy', shortcut: 'C' },
  { id: 'paste', shortcut: 'V' },
  { id: 'mirror', shortcut: 'F' },
  { id: 'shape', shortcut: 'U' },
  { id: 'text', shortcut: 'T' },
  { id: 'pan', shortcut: 'H' },
];

function hasOptions(tool: ToolId) {
  return tool !== 'fill' && tool !== 'eyedropper' && tool !== 'recolor';
}

const sizePresets = [
  { label: '52 × 52', width: 52, height: 52 },
  { label: '78 × 78', width: 78, height: 78 },
  { label: '104 × 104', width: 104, height: 104 },
  { label: '156 × 156', width: 156, height: 156 },
];

const defaultImportSettings = {
  width: 52,
  maxColors: 24,
  generationStyle: 'cartoon' as GenerationStyle,
  backgroundMode: 'auto' as BackgroundMode,
  tolerance: 32,
  speckleReduction: 0,
};

const defaultColorId = 'mard-h7';
const defaultRecentColorIds = ['mard-h7', 'mard-h2'];
const defaultAdjustments: AdjustmentSettings = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  temperature: 0,
  hue: 0,
};

type DragTarget = { id: string; edge: 'before' | 'after' };
type PaletteMode = 'basic' | 'complete';
type FloatingHelp = { text: string; left: number; top: number };
type ReferencePlacement = 'below' | 'above';
type LayerEffect = 'invert' | 'grayscale' | 'blackWhite';
type AdjustmentSettings = {
  brightness: number;
  contrast: number;
  saturation: number;
  temperature: number;
  hue: number;
};

function useImageUrl(file: File | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const next = file && URL.createObjectURL(file);
    setUrl(next);
    return () => { if (next) URL.revokeObjectURL(next); };
  }, [file]);
  return url;
}

export default function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const referenceInputRef = useRef<HTMLInputElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const adjustmentSessionRef = useRef<{ baseCells: BeadProject['cells']; result: BeadProject['cells'] } | null>(null);
  const [language, setLanguage] = useState<Language>(() => (readPreference(languageKey) === 'en' ? 'en' : 'zh'));
  const [theme, setTheme] = useState<Theme>(() => {
    const stored = readPreference(themeKey);
    return stored === 'light' || stored === 'dark' ? stored : 'system';
  });
  const [systemDark, setSystemDark] = useState(systemTheme.matches);
  const dark = theme === 'system' ? systemDark : theme === 'dark';
  const [drawer, setDrawer] = useState<'images' | 'panels' | null>(null);
  const [hideLeft, setHideLeft] = useState(false);
  const [hideRight, setHideRight] = useState(false);
  const [guide, setGuide] = useState<GuideProgress | null>(null);
  const [previousGuide, setPreviousGuide] = useState<{ progress: GuideProgress; overview: boolean } | null>(null);
  const unsavedGuide = useRef<string | null>(null);
  const guideId = guide?.current ?? null;
  const placed = guide?.placed ?? [];
  const [showAll, setShowAll] = useState(false);
  const guiding = guideId !== null;
  const text = ui[language];
  const [draft, setProject] = useState(loadDraft);
  const [draftIssue, setDraftIssue] = useState(() => draft ? null : readPreference(autosaveKey) === null ? 'blocked' : 'corrupt');
  const project = useMemo(() => draft ?? createProject(), [draft]);
  const { layers } = project;
  const activeLayer = layers.find((layer) => layer.id === project.activeLayerId) ?? layers[0];
  const hidden = !activeLayer.visible && !project.settings.showActiveLayerOnly;
  const editBlock = activeLayer.locked ? text.lockedCanvasHint : hidden ? text.hiddenCanvasHint : '';
  const latestProject = useRef(project);
  const [saveFailed, setSaveFailed] = useState(false);
  const saveTimer = useRef<number | undefined>(undefined);
  const dragging = useRef(false);
  const [selectedColorId, setSelectedColorId] = useState(defaultColorId);
  const [recentColorIds, setRecentColorIds] = useState(defaultRecentColorIds);
  const [tool, setTool] = useState<ToolId>('pencil');
  const [eraserSize, setEraserSize] = useState(0);
  const [removeMode, setRemoveMode] = useState<RemoveMode>('same-connected');
  const [moveMode, setMoveMode] = useState<MoveMode>('layer');
  const [mirrorMode, setMirrorMode] = useState<MoveMode>('layer');
  const [mirrorDirection, setMirrorDirection] = useState<MirrorDirection>('horizontal');
  const [shapeKind, setShapeKind] = useState<ShapeKind>('line');
  const [shapeFillMode, setShapeFillMode] = useState<ShapeFillMode>('outline');
  const [arrowKind, setArrowKind] = useState<ArrowKind>('single');
  const [textToolValue, setTextToolValue] = useState('ABC');
  const [textToolDirection, setTextToolDirection] = useState<TextDirection>('horizontal');
  const [textToolSize, setTextToolSize] = useState(17);
  const [textToolSpacing, setTextToolSpacing] = useState(1);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [showUsed, setShowUsed] = useState(false);
  const [printExportOptions, setPrintExportOptions] = useState<PrintExportOptions>({
    format: 'png',
    exportBounds: 'pattern',
    showColorCodes: true,
    showGuideLines: true,
    projectName: '',
    authorName: '',
  });
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [clipboardPattern, setClipboardPattern] = useState<ClipboardPattern | null>(null);
  const [copyMode, setCopyMode] = useState<CopyMode>('connected');
  const [copySelectionIndices, setCopySelectionIndices] = useState<number[]>([]);
  const [imageRequest, setImageRequest] = useState<{ file: File; layerId: string } | null>(null);
  const [sourceCells, setSourceCells] = useState<BeadProject['cells'] | null>(null);
  const pendingFile = imageRequest?.file ?? null;
  const autoUpdate = imageRequest?.layerId === activeLayer.id && sourceCells === activeLayer.cells;
  const pendingImageUrl = useImageUrl(pendingFile);
  const [referenceFile, setReferenceFile] = useState<File | null>(null);
  const customReferenceUrl = useImageUrl(referenceFile);
  const referenceImageUrl = customReferenceUrl ?? pendingImageUrl;
  const [referenceVisible, setReferenceVisible] = useState(false);
  const [referenceOpacity, setReferenceOpacity] = useState(0.35);
  const [referenceScale, setReferenceScale] = useState(1);
  const [referenceOffset, setReferenceOffset] = useState({ x: 0, y: 0 });
  const [referenceAdjusting, setReferenceAdjusting] = useState(false);
  const [referencePlacement, setReferencePlacement] = useState<ReferencePlacement>('below');
  const [canvasWidth, setCanvasWidth] = useState(project.width);
  const [canvasHeight, setCanvasHeight] = useState(project.height);
  const [convertWidth, setConvertWidth] = useState(defaultImportSettings.width);
  const [maxColors, setMaxColors] = useState(defaultImportSettings.maxColors);
  const [generationStyle, setGenerationStyle] = useState<GenerationStyle>(defaultImportSettings.generationStyle);
  const [backgroundMode, setBackgroundMode] = useState<BackgroundMode>(defaultImportSettings.backgroundMode);
  const [tolerance, setTolerance] = useState(defaultImportSettings.tolerance);
  const [isGenerating, setIsGenerating] = useState(false);
  const [notice, setNotice] = useState('');
  const [floatingHelp, setFloatingHelp] = useState<FloatingHelp | null>(null);
  const [query, setQuery] = useState('');
  const [highlightedColorId, setHighlightedColorId] = useState<string | null>(null);
  const [showIsolatedBeads, setShowIsolatedBeads] = useState(false);
  const [rightTab, setRightTab] = useState<'palette' | 'layers' | 'usage' | 'adjustments'>('palette');
  const [editingLayerId, setEditingLayerId] = useState<string | null>(null);
  const [editingLayerName, setEditingLayerName] = useState('');
  const [draggingLayerId, setDraggingLayerId] = useState<string | null>(null);
  const [dragTarget, setDragTarget] = useState<DragTarget | null>(null);
  const [paletteMode, setPaletteMode] = useState<PaletteMode>('basic');
  const [paletteGroup, setPaletteGroup] = useState('all');
  const [adjustments, setAdjustments] = useState<AdjustmentSettings>(defaultAdjustments);
  const [colorCleanupStrength, setColorCleanupStrength] = useState(2);
  const [layerColorLimit, setLayerColorLimit] = useState(16);
  const [past, setPast] = useState<BeadProject[]>([]);
  const [future, setFuture] = useState<BeadProject[]>([]);
  const usage = useMemo(() => summarizeUsage(project), [project.layers, project.settings.beadsPerPack]);
  const totalBeads = usage.reduce((sum, row) => sum + row.count, 0);
  const totalPacks = usage.reduce((sum, row) => sum + row.packs, 0);
  const boardCount =
    Math.ceil(project.width / project.boardSettings.boardWidth) *
    Math.ceil(project.height / project.boardSettings.boardHeight);
  const isolatedBeadRefs = useMemo(
    () => (rightTab === 'usage' || showIsolatedBeads ? findIsolatedBeads(project) : []),
    [project, rightTab, showIsolatedBeads],
  );
  const isolatedBeads = isolatedBeadRefs.length;
  const isolatedCellIndices = useMemo(
    () => (!guiding && showIsolatedBeads ? [...new Set(isolatedBeadRefs.map((item) => item.index))] : []),
    [isolatedBeadRefs, showIsolatedBeads, guiding],
  );
  const selectedColor = getColor(selectedColorId);
  const activePalette = paletteMode === 'basic' ? basicPalette : completePalette;
  const recentColors = recentColorIds.map(getColor);
  const paletteGroups = useMemo(() => ['all', ...new Set(activePalette.map((color) => color.group))], [activePalette]);
  const search = query.trim().toUpperCase();
  const visiblePalette = useMemo(
    () => activePalette.filter((color) => search
      ? color.primaryCode.startsWith(search)
      : paletteGroup === 'all' || color.group === paletteGroup),
    [activePalette, paletteGroup, search],
  );

  function showFloatingHelp(anchor: HTMLElement, tooltip: string) {
    const rect = anchor.getBoundingClientRect();
    const tooltipWidth = 172;
    const left = Math.min(rect.right + 8, window.innerWidth - tooltipWidth - 10);
    setFloatingHelp({
      text: tooltip,
      left,
      top: Math.max(70, Math.min(window.innerHeight - 70, rect.top + rect.height / 2)),
    });
  }

  function imageHelpProps(tooltip: string) {
    return {
      'aria-label': tooltip,
      tabIndex: 0,
      onMouseEnter: (event: React.MouseEvent<HTMLElement>) => showFloatingHelp(event.currentTarget, tooltip),
      onMouseLeave: () => setFloatingHelp(null),
      onFocus: (event: React.FocusEvent<HTMLElement>) => showFloatingHelp(event.currentTarget, tooltip),
      onBlur: () => setFloatingHelp(null),
    };
  }

  function layerDisplayName(layer: BeadProject['layers'][number], index: number): string {
    if (layer.customName) return layer.name;
    const match = layer.name.match(/^(?:Layer|图层)\s+(\d+)$/);
    if (match) return language === 'zh' ? `图层 ${match[1]}` : `Layer ${match[1]}`;
    if (layer.id === 'base' || layer.name === 'Pattern' || layer.name === 'Base bead layer' || layer.name === '基础珠子层') {
      return systemLayerName(index);
    }
    if (!layer.name.trim()) return language === 'zh' ? `图层 ${index + 1}` : `Layer ${index + 1}`;
    return layer.name;
  }

  function systemLayerName(index: number): string {
    return language === 'zh' ? `图层 ${index + 1}` : `Layer ${index + 1}`;
  }

  function startEditingLayer(layer: BeadProject['layers'][number], index: number) {
    setEditingLayerId(layer.id);
    setEditingLayerName(layerDisplayName(layer, index));
  }

  function saveEditingLayer(layer: BeadProject['layers'][number], index: number) {
    const nextName = editingLayerName.trim();
    setEditingLayerId(null);
    if (!nextName) return;
    const isSystemName = nextName === `图层 ${index + 1}` || nextName === `Layer ${index + 1}`;
    if (isSystemName && !layer.customName) return;
    if (nextName === layer.name && layer.customName) return;
    updateLayer(layer.id, { name: nextName, customName: !isSystemName });
  }

  function layerMetaText(isActive: boolean, isVisible: boolean, isLocked: boolean, beadCount: number): string {
    const countText = text.layerBeadCount(beadCount);
    const states = [];
    if (isActive) states.push(text.activeLayer);
    if (!isVisible) states.push(text.hiddenLayer);
    if (isLocked) states.push(text.lockedLayer);
    states.push(countText);
    return states.join(' · ');
  }

  useEffect(() => {
    const sync = () => setSystemDark(systemTheme.matches);
    systemTheme.addEventListener('change', sync);
    return () => systemTheme.removeEventListener('change', sync);
  }, []);

  React.useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    savePreference(themeKey, theme);
  }, [dark, theme]);

  const flushDraft = React.useCallback(() => {
    if (saveTimer.current === undefined) return;
    window.clearTimeout(saveTimer.current);
    saveTimer.current = undefined;
    try {
      saveDraft(latestProject.current);
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  }, []);

  // Bound the cost of long strokes, and save the last point before leaving.
  React.useLayoutEffect(() => {
    latestProject.current = project;
    if (draftIssue) return;
    saveTimer.current ??= window.setTimeout(flushDraft, 200);
    if (!dragging.current) flushDraft();
  }, [project, draftIssue, flushDraft]);

  useEffect(() => {
    const start = () => { dragging.current = true; };
    const end = () => { dragging.current = false; flushDraft(); };
    const events = ['pointerup', 'pointercancel', 'blur', 'pagehide', 'visibilitychange'];
    window.addEventListener('pointerdown', start, true);
    events.forEach((name) => window.addEventListener(name, end));
    return () => {
      window.removeEventListener('pointerdown', start, true);
      events.forEach((name) => window.removeEventListener(name, end));
      flushDraft();
    };
  }, [flushDraft]);

  useEffect(() => {
    savePreference(languageKey, language);
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    if (!menu) return;
    const dismiss = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Element) || target.closest(`.${menu}-menu`)) return;
      setMenu(null);
      // The first tap on the board dismisses the menu without placing a bead.
      if (event.type === 'pointerdown' && target.matches('.canvas')) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    const breakpoint = window.matchMedia('(max-width: 980px)');
    const close = () => setMenu(null);
    window.addEventListener('pointerdown', dismiss, true);
    window.addEventListener('focusin', dismiss);
    breakpoint.addEventListener('change', close);
    return () => {
      window.removeEventListener('pointerdown', dismiss, true);
      window.removeEventListener('focusin', dismiss);
      breakpoint.removeEventListener('change', close);
    };
  }, [menu]);

  useEffect(() => {
    setCanvasWidth(project.width);
    setCanvasHeight(project.height);
  }, [project.width, project.height]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 3200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (guiding || menu) return;
    function onPaste(event: ClipboardEvent) {
      if (document.querySelector('.three-preview-modal') || (event.target instanceof Element && event.target.closest('input, textarea, [contenteditable]'))) return;
      const file = [...(event.clipboardData?.files ?? [])].find((item) => item.type.startsWith('image/'));
      if (file) handleImageFile(file);
    }
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [guiding, menu, activeLayer, editBlock, language]);

  useEffect(() => {
    // Only image or parameter changes trigger generation, never undo or a layer switch.
    if (!autoUpdate || editBlock || !Number.isInteger(convertWidth) || convertWidth < 8 || convertWidth > 180) return;
    let cancelled = false;
    setIsGenerating(true);
    const timer = window.setTimeout(() => {
      void generateFromImage(() => cancelled);
    }, 420);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      setIsGenerating(false);
    };
  }, [imageRequest, convertWidth, maxColors, generationStyle, backgroundMode, tolerance, paletteMode]);

  function endAdjustment() {
    if (!adjustmentSessionRef.current) return;
    adjustmentSessionRef.current = null;
    setAdjustments(defaultAdjustments);
  }

  function commitHistory() {
    endAdjustment();
    setPast((items) => [...items.slice(-39), project]);
    setFuture([]);
  }

  function updateProject(next: BeadProject) {
    setProject({ ...next, updatedAt: new Date().toISOString() });
  }

  const selectColor = React.useCallback((colorId: string, options: { updateRecent?: boolean } = {}) => {
    setSelectedColorId(colorId);
    setHighlightedColorId(null);
    setDrawer(null);
    if (options.updateRecent === false) return;
    setRecentColorIds((current) => [colorId, ...current.filter((id) => id !== colorId)].slice(0, 7));
  }, []);

  const swatches = useMemo(() => visiblePalette.map((color) => (
    <button key={color.id} className="swatch" aria-pressed={selectedColorId === color.id}
      title={color.name} onClick={() => selectColor(color.id)}>
      <span className="color-bead" style={{ backgroundColor: color.hex }} />
      <small>{color.primaryCode}</small>
    </button>
  )), [visiblePalette, selectedColorId, selectColor]);

  function activateTool(nextTool: ToolId, shortcut = false) {
    setMenu(null);
    setFloatingHelp(null);
    setTool(nextTool);
    const configure = nextTool === 'shape' || nextTool === 'text';
    setOptionsOpen(hasOptions(nextTool) && (nextTool === tool ? !optionsOpen : configure || !shortcut));
    setDrawer(null);
  }

  useEffect(() => {
    const active = document.querySelector(guiding ? '.guide-list [aria-pressed="true"]' : '.tool-button.active');
    if (!active?.parentElement) return;
    const observer = new ResizeObserver(() => active.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
    observer.observe(active.parentElement);
    return () => observer.disconnect();
  }, [tool, guideId]);

  function focusPalette() {
    setMenu(null);
    setRightTab('palette');
    setOptionsOpen(false);
    setHighlightedColorId(null);
    if (window.matchMedia('(max-width: 980px)').matches) setDrawer('panels');
    else setHideRight(false);
    requestAnimationFrame(() => {
      searchRef.current?.focus({ preventScroll: true });
      searchRef.current?.select();
    });
  }

  useEffect(() => {
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Element && !event.target.closest('.tool-rail')) {
        setOptionsOpen(false);
        setFloatingHelp(null);
      }
    }
    if (!optionsOpen) return;
    window.addEventListener('pointerdown', dismiss);
    return () => window.removeEventListener('pointerdown', dismiss);
  }, [optionsOpen]);

  useEffect(() => {
    function onToolKeyDown(event: KeyboardEvent) {
      if (document.querySelector('.three-preview-modal')) return;
      if (event.key === 'Escape') {
        if (menu) {
          setMenu(null);
          document.querySelector<HTMLButtonElement>('.command > button[aria-expanded="true"]')?.focus();
          return;
        }
        setHighlightedColorId(null);
        setGuide(null);
        setDrawer(null);
        setOptionsOpen(false);
        setFloatingHelp(null);
        return;
      }
      if (guiding || menu) return;
      if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select, [role="textbox"]'))) return;

      if ((event.key === '[' || event.key === ']') && (tool === 'eraser' || tool === 'text')) {
        event.preventDefault();
        const delta = event.key === '[' ? -1 : 1;
        if (tool === 'eraser') setEraserSize((n) => clampInteger(n + delta, 0, 9));
        else setTextToolSize((n) => clampInteger(n + delta, 5, 72));
        return;
      }
      if (event.repeat) return;
      if (event.key === '/') {
        event.preventDefault();
        focusPalette();
        return;
      }
      const nextTool = tools.find((item) => item.shortcut.toLowerCase() === event.key.toLowerCase());
      if (!nextTool) return;
      event.preventDefault();
      activateTool(nextTool.id, true);
    }
    window.addEventListener('keydown', onToolKeyDown);
    return () => window.removeEventListener('keydown', onToolKeyDown);
  }, [tool, guiding, optionsOpen, menu]);

  function updateCells(cells: Array<string | null>) {
    updateProject(withCells(project, cells));
  }

  function resetImportSettings() {
    setConvertWidth(defaultImportSettings.width);
    setMaxColors(defaultImportSettings.maxColors);
    setGenerationStyle(defaultImportSettings.generationStyle);
    setBackgroundMode(defaultImportSettings.backgroundMode);
    setTolerance(defaultImportSettings.tolerance);
  }

  function resetReferenceTransform() {
    setReferenceScale(1);
    setReferenceOffset({ x: 0, y: 0 });
    setReferenceAdjusting(false);
  }

  function resetAdjustments() {
    if (editBlock) return;
    const session = adjustmentSessionRef.current;
    if (session && session.baseCells !== activeLayer.cells) {
      commitHistory();
      updateCells(session.baseCells);
    } else endAdjustment();
  }

  function updateAdjustment(key: keyof AdjustmentSettings, value: number) {
    if (editBlock) return;
    const nextAdjustments = { ...adjustments, [key]: value };
    const session = adjustmentSessionRef.current;
    const baseCells = session?.baseCells ?? activeLayer.cells;
    const cells = adjustLayerCells(baseCells, nextAdjustments, activePalette);
    const changed = cells.some((color, i) => color !== activeLayer.cells[i]);
    let result = activeLayer.cells;
    if (changed) {
      if (baseCells === activeLayer.cells) commitHistory();
      result = cells.every((color, i) => color === baseCells[i]) ? baseCells : cells;
      if (result === baseCells) setPast((items) => items.slice(0, -1));
      updateCells(result);
    }
    adjustmentSessionRef.current = { baseCells, result };
    setAdjustments(nextAdjustments);
  }

  function applyColorCleanup() {
    if (editBlock) return;
    const { cells, changed } = mergeCloseLayerColors(activeLayer.cells, activePalette, colorCleanupStrength);
    if (changed > 0) {
      commitHistory();
      updateProject(withLayers(project, layers.map((layer) => (layer.id === activeLayer.id ? { ...layer, cells } : layer))));
    }
    setNotice(text.layerColorsCleaned(changed));
  }

  function applyLayerColorLimit() {
    if (editBlock) return;
    const { cells, changed } = limitLayerColors(activeLayer.cells, activePalette, layerColorLimit);
    if (changed > 0) {
      commitHistory();
      updateProject(withLayers(project, layers.map((layer) => (layer.id === activeLayer.id ? { ...layer, cells } : layer))));
    }
    setNotice(text.layerColorsLimited(changed, layerColorLimit));
  }

  function applyLayerEffect(effect: LayerEffect, label: string) {
    if (editBlock) return;
    const { cells, changed } = applyEffectToLayer(activeLayer.cells, activePalette, effect);
    if (changed > 0) {
      commitHistory();
      updateProject(withLayers(project, layers.map((layer) => (layer.id === activeLayer.id ? { ...layer, cells } : layer))));
    }
    setNotice(text.effectApplied(label, changed));
  }

  function replaceColor(sourceColorId: string) {
    if (!sourceColorId || sourceColorId === selectedColorId) return;
    let changed = 0;
    const visibleLayerIds = new Set(displayProject.layers.filter((layer) => layer.visible).map((layer) => layer.id));
    const nextLayers = layers.map((layer) => {
      if (layer.locked || !visibleLayerIds.has(layer.id)) return layer;
      let layerChanged = false;
      const cells = layer.cells.map((cell) => {
        if (cell !== sourceColorId) return cell;
        changed += 1;
        layerChanged = true;
        return selectedColorId;
      });
      return layerChanged ? { ...layer, cells } : layer;
    });
    if (changed === 0) return;
    commitHistory();
    updateProject(withLayers(project, nextLayers, project.activeLayerId));
    setNotice(text.recoloredBeads(changed));
  }

  function undo() {
    const previous = past[past.length - 1];
    if (!previous) return;
    setNotice('');
    endAdjustment();
    setPast((items) => items.slice(0, -1));
    setFuture((items) => [...items, project]);
    updateProject(previous);
  }

  function redo() {
    const next = future[future.length - 1];
    if (!next) return;
    setNotice('');
    endAdjustment();
    setFuture((items) => items.slice(0, -1));
    setPast((items) => [...items, project]);
    updateProject(next);
  }

  useEffect(() => {
    function onHistoryKeyDown(event: KeyboardEvent) {
      if (document.querySelector('.three-preview-modal')) return;
      if (event.defaultPrevented || event.isComposing || event.altKey || !(event.ctrlKey || event.metaKey)) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select, [role="textbox"]'))) return;

      const key = event.key.toLowerCase();
      if (key === 's' && !event.shiftKey) {
        event.preventDefault();
        if (!event.repeat) exportEditRecord();
      } else if (!menu && !guiding && key === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if (!menu && !guiding && key === 'y' && event.ctrlKey && !event.metaKey && !event.shiftKey) {
        event.preventDefault();
        redo();
      }
    }
    window.addEventListener('keydown', onHistoryKeyDown);
    return () => window.removeEventListener('keydown', onHistoryKeyDown);
  }, [project, past, future, guiding, menu, language]);

  function clearImageSources() {
    setImageRequest(null);
    setSourceCells(null);
    setReferenceFile(null);
    setReferenceVisible(false);
    resetReferenceTransform();
    setCopySelectionIndices([]);
  }

  function startBlank(width = 52, height = 52) {
    setDrawer(null);
    commitHistory();
    setProject(createProject(width, height));
    setClipboardPattern(null);
    setAdjustments(defaultAdjustments);
    resetImportSettings();
    setSelectedColorId(defaultColorId);
    setRecentColorIds(defaultRecentColorIds);
    setPaletteGroup('all');
    setQuery('');
    clearImageSources();
    setNotice(language === 'zh' ? `已创建 ${width} × ${height} 空白画布。` : `Blank ${width} x ${height} canvas created.`);
  }

  function clearCanvas() {
    setDrawer(null);
    if (editBlock) return;
    if (activeLayer.cells.every((cell) => cell === null)) return;
    commitHistory();
    updateProject(withCells(project, Array.from({ length: project.width * project.height }, () => null)));
    setNotice(language === 'zh' ? '已清空当前层。' : 'Current layer cleared.');
  }

  function resizeCanvas() {
    setMenu(null);
    const width = clampInteger(canvasWidth, 8, 180);
    const height = clampInteger(canvasHeight, 8, 180);
    setCanvasWidth(width);
    setCanvasHeight(height);
    if (width === project.width && height === project.height) return;

    commitHistory();
    const nextLayers = layers.map((layer) => ({
      ...layer,
      cells: resizeCells(layer.cells, project.width, project.height, width, height),
    }));
    updateProject({
      ...project,
      width,
      height,
      layers: nextLayers,
      cells: composeVisibleCells(nextLayers, width, height),
    });
    setNotice(language === 'zh' ? `画布已调整为 ${width} × ${height}。` : `Canvas resized to ${width} x ${height}.`);
  }

  function applyPreset(value: string) {
    const preset = sizePresets.find((item) => item.label === value);
    if (!preset) return;
    setCanvasWidth(preset.width);
    setCanvasHeight(preset.height);
  }

  function handleImageFile(file: File) {
    if (!file.type.match(/^image\/(png|jpeg|jpg|webp)$/)) {
      setNotice(language === 'zh' ? '请使用 PNG、JPG、JPEG 或 WebP 图片。' : 'Use a PNG, JPG, JPEG, or WebP image.');
      return;
    }
    if (!requestImage(file)) return;
    setReferenceFile(null);
    resetReferenceTransform();
  }

  function requestImage(file: File) {
    if (editBlock) {
      setNotice(editBlock);
      return false;
    }
    setDrawer(null);
    setImageRequest({ file, layerId: activeLayer.id });
    setSourceCells(activeLayer.cells);
    setNotice('');
    return true;
  }

  function handleReferenceImageFile(file: File) {
    if (!file.type.match(/^image\/(png|jpeg|jpg|webp)$/)) {
      setNotice(language === 'zh' ? '请使用 PNG、JPG、JPEG 或 WebP 图片。' : 'Use a PNG, JPG, JPEG, or WebP image.');
      return;
    }
    setReferenceFile(file);
    resetReferenceTransform();
    setReferenceVisible(true);
    setDrawer(null);
    setNotice(language === 'zh' ? `${file.name} 已设为参考图。` : `${file.name} set as reference image.`);
  }

  async function generateFromImage(cancelled: () => boolean) {
    if (!pendingFile) return;
    // Edits made during the debounce or image decode take precedence.
    function changed() {
      if (latestProject.current === project) return false;
      setSourceCells(null);
      setNotice(language === 'zh' ? '画布已有新改动，已取消生成。' : 'Canvas edited. Generation cancelled.');
      return true;
    }
    try {
      const { imageFileToBeads, checkImageSize } = await import('./imageToBeads.js');
      if (cancelled()) return;
      if (changed()) return;
      const result = await imageFileToBeads(pendingFile, {
        width: convertWidth,
        maxColors,
        palette: activePalette,
        generationStyle,
        backgroundMode,
        backgroundColor: [255, 255, 255],
        tolerance,
        speckleReduction: defaultImportSettings.speckleReduction,
      });
      if (cancelled() || changed()) return;
      const nextWidth = Math.max(project.width, result.width);
      const nextHeight = Math.max(project.height, result.height);
      checkImageSize(nextWidth, nextHeight);
      commitHistory();
      const cells = resizeCells(result.cells, result.width, result.height, nextWidth, nextHeight);
      setSourceCells(cells);
      const nextLayers = layers.map((layer) => layer.id === activeLayer.id
        ? { ...layer, cells }
        : { ...layer, cells: resizeCells(layer.cells, project.width, project.height, nextWidth, nextHeight) });
      const nextProject = {
        ...project,
        width: nextWidth,
        height: nextHeight,
        layers: nextLayers,
        cells: composeVisibleCells(nextLayers, nextWidth, nextHeight),
      };
      updateProject(nextProject);
      setNotice('');
    } catch (error) {
      if (cancelled()) return;
      setNotice(error instanceof RangeError && language === 'zh'
        ? '图片过长，请减小生成宽度或裁剪图片。'
        : error instanceof Error ? error.message : 'Could not generate this image.');
    } finally {
      if (!cancelled()) setIsGenerating(false);
    }
  }

  async function importJson(file: File) {
    let imported: BeadProject;
    try {
      const text = await file.text();
      imported = JSON.parse(text) as BeadProject;
    } catch {
      throw new Error(text.unreadableRecord);
    }
    try {
      imported = normalizeProject(imported);
    } catch {
      throw new Error(text.invalidRecord);
    }
    if (project !== latestProject.current) {
      setNotice(language === 'zh' ? '画布已有新改动，请重新打开工程。' : 'Canvas edited. Open the project again.');
      return;
    }
    commitHistory();
    setDrawer(null);
    setProject(imported);
    clearImageSources();
    setNotice(text.recordImported);
  }

  function exportUsageList() {
    setMenu(null);
    downloadUsageWorkbook(project);
    setNotice(text.usageExported);
  }

  function exportEditRecord() {
    downloadProjectJson(project);
    setNotice(text.recordExported);
  }

  function resetClipboard() {
    setClipboardPattern(null);
    setCopySelectionIndices([]);
    setNotice(text.clipboardReset);
  }

  function addLayer() {
    commitHistory();
    const nextLayer = createLayer(project.width, project.height, `${text.layers} ${layers.length + 1}`);
    updateProject(withLayers(project, [...layers, nextLayer], nextLayer.id));
  }

  function duplicateLayer(layerId: string) {
    const sourceIndex = layers.findIndex((layer) => layer.id === layerId);
    const source = layers[sourceIndex];
    if (!source) return;
    commitHistory();
    const displayName = layerDisplayName(source, sourceIndex);
    const nextLayer = {
      ...source,
      id: `layer-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: uniqueDuplicateLayerName(displayName),
      customName: true,
      locked: false,
      cells: source.cells.slice(),
    };
    const nextLayers = layers.slice();
    nextLayers.splice(sourceIndex + 1, 0, nextLayer);
    updateProject(withLayers(project, nextLayers, nextLayer.id));
  }

  function uniqueDuplicateLayerName(baseName: string): string {
    const suffix = language === 'zh' ? '复制' : 'copy ';
    const existingNames = new Set(layers.map((layer, index) => layerDisplayName(layer, index)));
    for (let index = 1; index < 1000; index += 1) {
      const candidate = `${baseName}-${suffix}${index}`;
      if (!existingNames.has(candidate)) return candidate;
    }
    return `${baseName}-${suffix}${Date.now()}`;
  }

  function updateLayer(layerId: string, changes: Partial<BeadProject['layers'][number]>) {
    commitHistory();
    const next = withLayers(project, layers.map((layer) => (layer.id === layerId ? { ...layer, ...changes } : layer)));
    if (changes.visible !== undefined) next.settings = { ...next.settings, showActiveLayerOnly: false };
    updateProject(next);
  }

  function updateUsageLayerSelection(includedLayerIds: Set<string>) {
    const nextLayers = layers.map((layer) => ({
      ...layer,
      includeInUsage: includedLayerIds.has(layer.id),
    }));
    const changed = nextLayers.some((layer, index) => layer.includeInUsage !== layers[index].includeInUsage);
    if (!changed) return;
    commitHistory();
    updateProject(withLayers(project, nextLayers, project.activeLayerId));
  }

  function toggleUsageLayer(layerId: string) {
    const includedLayerIds = new Set(countedLayers.map((layer) => layer.id));
    if (includedLayerIds.has(layerId)) {
      includedLayerIds.delete(layerId);
    } else {
      includedLayerIds.add(layerId);
    }
    updateUsageLayerSelection(includedLayerIds);
  }

  function toggleActiveLayerOnly() {
    updateProject({
      ...project,
      settings: { ...project.settings, showActiveLayerOnly: !project.settings.showActiveLayerOnly },
    });
  }

  function deleteLayer(layerId: string) {
    if (layers.length <= 1) return;
    commitHistory();
    updateProject(withLayers(project, layers.filter((layer) => layer.id !== layerId)));
  }

  function moveLayer(sourceId: string, target: DragTarget) {
    if (sourceId === target.id) return;
    const originalDisplayLayers = [...layers].reverse();
    const nextDisplayLayers = originalDisplayLayers.slice();
    const sourceIndex = nextDisplayLayers.findIndex((layer) => layer.id === sourceId);
    if (sourceIndex < 0) return;
    const [movedLayer] = nextDisplayLayers.splice(sourceIndex, 1);
    const targetIndex = nextDisplayLayers.findIndex((layer) => layer.id === target.id);
    if (targetIndex < 0) return;
    const insertIndex = target.edge === 'after' ? targetIndex + 1 : targetIndex;
    nextDisplayLayers.splice(insertIndex, 0, movedLayer);
    const originalOrder = originalDisplayLayers.map((layer) => layer.id).join('|');
    const nextOrder = nextDisplayLayers.map((layer) => layer.id).join('|');
    if (originalOrder === nextOrder) return;
    commitHistory();
    updateProject(withLayers(project, nextDisplayLayers.reverse(), project.activeLayerId));
  }

  function dragTargetFromEvent(event: React.DragEvent<HTMLElement>, layerId: string): DragTarget {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      id: layerId,
      edge: event.clientY < rect.top + rect.height / 2 ? 'before' : 'after',
    };
  }

  function selectLayer(layerId: string) {
    if (layerId !== activeLayer.id) updateProject({ ...project, activeLayerId: layerId });
  }

  function setBeadsPerPack(value: number) {
    updateProject({
      ...project,
      settings: {
        ...project.settings,
        beadsPerPack: clampInteger(value, 1, 10000),
      },
    });
  }

  function stepBeadsPerPack(direction: -1 | 1) {
    const current = project.settings.beadsPerPack;
    const step = 500;
    const next = direction > 0 ? Math.floor(current / step) + 1 : Math.ceil(current / step) - 1;
    setBeadsPerPack(next * step);
  }

  const countedLayers = layers.filter((layer) => layer.includeInUsage);
  useEffect(() => {
    setCopySelectionIndices([]);
  }, [activeLayer.id, project.width, project.height]);

  // A new layer or an external edit ends the previous slider adjustment.
  React.useLayoutEffect(() => {
    const session = adjustmentSessionRef.current;
    if (session && session.result !== activeLayer.cells) endAdjustment();
  }, [activeLayer.cells]);
  const displayProject = useMemo(() => {
    if (!project.settings.showActiveLayerOnly) {
      return project;
    }
    const displayLayers = layers.map((layer) => ({
      ...layer,
      visible: layer.id === activeLayer.id,
    }));
    return {
      ...project,
      layers: displayLayers,
      cells: activeLayer.cells,
    };
  }, [activeLayer.id, layers, project]);
  const canvasColors = useMemo(() => summarizeProjectUsage(displayProject), [displayProject.cells]);
  const activeIndex = canvasColors.findIndex(({ color }) => color.id === guideId);
  const activeColor = canvasColors[activeIndex];
  const rows = useMemo(() => guideId ? guideRows(displayProject, guideId) : [], [displayProject.cells, guideId]);
  const rowIndex = rows.findIndex((item) => item.row === guide?.row);
  const line = rows[rowIndex];
  const placedCount = canvasColors.reduce((sum, { color, count }) => sum + (placed.includes(color.id) ? count : 0), 0);
  const visibleCount = canvasColors.reduce((sum, row) => sum + row.count, 0);
  const finished = placed.length === canvasColors.length;
  const dimensions = `${project.width} × ${project.height}`;
  const beadStatus = text.layerBeadCount(guiding ? visibleCount : totalBeads);
  const colorStatus = text.colorCount(guiding ? canvasColors.length : usage.length);

  // Keep assembly separate from the drawing, its undo stack and its exported JSON.
  useEffect(() => { setGuide(null); }, [displayProject.cells]);

  function startGuide() {
    if (!canvasColors.length || isGenerating) return;
    setMenu(null);
    setOptionsOpen(false);
    const saved = restoreGuide(displayProject, unsavedGuide.current ?? readPreference(guideKey));
    const done = saved?.placed ?? [];
    const next = canvasColors.find(({ color }) => !done.includes(color.id));
    const resume = saved?.current && getColor(saved.current) && !(next && done.includes(saved.current));
    const current = resume ? saved.current : (next ?? canvasColors[0]).color.id;
    setGuide({ current, placed: done, row: resume && next ? saved.row : null });
    setPreviousGuide(null);
    setShowAll(!next);
    setDrawer(null);
    setHighlightedColorId(null);
    setNotice('');
  }

  function updateGuide(next: GuideProgress, overview = false) {
    setShowAll(overview);
    if (guide && next.current === guide.current && next.row === guide.row && next.placed === guide.placed) return;
    setGuide(next);
    const raw = encodeGuide(displayProject, next);
    try {
      localStorage.setItem(guideKey, raw);
      unsavedGuide.current = null;
    } catch {
      if (!unsavedGuide.current) setNotice(text.guideNotSaved);
      unsavedGuide.current = raw;
    }
  }

  function pickGuideColor(id: string, clickedRow?: number) {
    if (!guide || !getColor(id)) return;
    const row = line ? clickedRow ?? (id === guideId ? line.row : guideRows(displayProject, id)[0].row) : null;
    updateGuide({ ...guide, current: id, row });
  }

  function togglePlaced() {
    if (!guide) return;
    setPreviousGuide({ progress: guide, overview: showAll });
    const id = guide.current;
    if (placed.includes(id)) {
      updateGuide({ ...guide, placed: placed.filter((item) => item !== id) });
      return;
    }
    const done = [...placed, id];
    const next = canvasColors.find(({ color }, i) => i > activeIndex && !done.includes(color.id))
      ?? canvasColors.find(({ color }) => !done.includes(color.id));
    const current = next?.color.id ?? id;
    const row = next && line ? guideRows(displayProject, current)[0].row : null;
    updateGuide({ current, placed: done, row }, !next);
  }

  function undoMark() {
    if (!previousGuide) return;
    updateGuide(previousGuide.progress, previousGuide.overview);
    setPreviousGuide(null);
  }

  function stepRow(delta: number) {
    if (!guide) return;
    const target = rows[rowIndex < 0 ? 0 : rowIndex + delta];
    if (target) updateGuide({ ...guide, row: target.row });
  }

  useEffect(() => {
    if (!guide || menu) return;
    function navigate(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey) return;
      const key = event.key;
      if (event.ctrlKey || event.metaKey) {
        if (key.toLowerCase() !== 'z') return;
        undoMark();
      } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
        const n = canvasColors.length;
        pickGuideColor(canvasColors[(activeIndex + (key === 'ArrowLeft' ? -1 : 1) + n) % n].color.id);
      } else if (key === 'ArrowUp' || key === 'ArrowDown') {
        stepRow(key === 'ArrowUp' ? -1 : 1);
      } else return;
      event.preventDefault();
    }
    window.addEventListener('keydown', navigate);
    return () => window.removeEventListener('keydown', navigate);
  }, [guide, previousGuide, showAll, canvasColors, language, menu]);

  const shapeLabel = {
    line: text.shapeLine,
    rectangle: text.shapeRectangle,
    square: text.shapeSquare,
    ellipse: text.shapeEllipse,
    circle: text.shapeCircle,
    triangle: text.shapeTriangle,
    arrow: text.shapeArrow,
  } satisfies Record<ShapeKind, string>;
  const arrowLabel = {
    single: text.arrowSingle,
    double: text.arrowDouble,
    block: text.arrowBlock,
  } satisfies Record<ArrowKind, string>;
  const selectedSizePreset = sizePresets.find((item) => item.width === canvasWidth && item.height === canvasHeight)?.label ?? '';
  const defaultPrintNickname = useMemo(() => {
    const date = new Date();
    const stamp = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}${String(date.getHours()).padStart(2, '0')}${String(date.getMinutes()).padStart(2, '0')}`;
    return language === 'zh' ? `拼豆图纸_${stamp}` : `Perler_Beads_${stamp}`;
  }, [language]);

  function exportPrintPattern() {
    const exportOptions = {
      ...printExportOptions,
      projectName: printExportOptions.projectName?.trim() || defaultPrintNickname,
      layerLabelPrefix: language === 'en' ? 'Layer' : '图层',
    };
    if (printExportOptions.format === 'pdf') {
      downloadPrintPdf(project, exportOptions);
    } else {
      downloadPrintPng(project, exportOptions);
    }
    setMenu(null);
  }

  const menus = {
    menu,
    closeLabel: text.close,
    onToggle(next: Menu | null) {
      setDrawer(null);
      setOptionsOpen(false);
      setHighlightedColorId(null);
      if (next === 'board' || next === 'view') {
        setCanvasWidth(project.width);
        setCanvasHeight(project.height);
      }
      setMenu(next);
    },
  };
  const boardEditor = (
    <form className="topbar-params" onSubmit={(event) => { event.preventDefault(); resizeCanvas(); }}>
      <span className="topbar-control-label">{text.board}</span>
      <div className="topbar-dimension-group">
        <input aria-label={language === 'zh' ? '画布宽度' : 'Canvas width'} type="number" min={8} max={180} value={canvasWidth || ''} required onChange={(event) => setCanvasWidth(Number(event.target.value))} />
        <span className="size-times">×</span>
        <input aria-label={language === 'zh' ? '画布高度' : 'Canvas height'} type="number" min={8} max={180} value={canvasHeight || ''} required onChange={(event) => setCanvasHeight(Number(event.target.value))} />
      </div>
      <select className="canvas-preset-select" aria-label={text.commonSizes} value={selectedSizePreset || ''} onChange={(event) => applyPreset(event.target.value)}>
        <option value="" disabled hidden>{text.commonSizes}</option>
        {sizePresets.map((preset) => (
          <option key={preset.label} value={preset.label}>{preset.label}</option>
        ))}
      </select>
      <button className="primary" type="submit">{text.apply}</button>
    </form>
  );
  const shapeToggle = (
    <div className="segments view-shape-toggle" role="group" aria-label={text.beadShape}>
      {(['bead', 'pixel'] as const).map((mode) => (
        <button key={mode} aria-pressed={project.settings.beadDisplayMode === mode}
          onClick={() => updateProject({ ...project, settings: { ...project.settings, beadDisplayMode: mode } })}>
          <i className={mode} />{mode === 'bead' ? text.roundBeads : text.squareBeads}
        </button>
      ))}
    </div>
  );
  const usageExport = (
    <button className="usage-export" title={text.exportUsageTitle} onClick={exportUsageList}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11M4 6h.5M4 12h.5M4 18h.5" /></svg>
      {text.exportUsageFull} Excel
    </button>
  );

  return (
    <>
    <main
      className={guiding ? 'app-shell guiding' : 'app-shell'}
      data-drawer={drawer}
      data-hide-left={hideLeft || undefined}
      data-hide-right={hideRight || undefined}
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        if (guiding || menu || document.querySelector('.three-preview-modal')) return;
        const file = [...event.dataTransfer.files].find((item) => item.type.startsWith('image/'));
        if (!file) return;
        if (event.target instanceof Element && event.target.closest('.reference-card')) handleReferenceImageFile(file);
        else handleImageFile(file);
      }}
    >
      <input
        ref={fileInputRef}
        className="hidden-input"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) handleImageFile(file);
          event.currentTarget.value = '';
        }}
      />
      <input
        ref={referenceInputRef}
        className="hidden-input"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) handleReferenceImageFile(file);
          event.currentTarget.value = '';
        }}
      />
      <input
        ref={jsonInputRef}
        className="hidden-input"
        type="file"
        accept="application/json,.json"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) importJson(file).catch((error) => setNotice(error.message));
          event.currentTarget.value = '';
        }}
      />

      <header className="topbar">
        <div className="brand-lockup" aria-label="Perler Beads Generator">
          <BeadFlower />
          <div>
            <strong>{text.appName}</strong>
            <small title={`${dimensions} · ${beadStatus} · ${colorStatus}`}>{beadStatus}<span> · {colorStatus}</span></small>
          </div>
        </div>

        {guiding && <button className="exit-guide" autoFocus onClick={() => setGuide(null)}><CloseIcon />{text.backToEdit}</button>}
        <div className="topbar-workspace">
          <button className="file-action" title={text.importRecordTitle} aria-label={text.importRecordFull}
            onClick={() => jsonInputRef.current?.click()}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10V8a2 2 0 0 0-2-2h-7L9 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h15l3-10H7l-3 9" /></svg>
            <span>{text.importRecordFull}</span>
          </button>
          <button className="file-action" aria-label={text.exportRecordFull} title={`${text.exportRecordTitle} (Ctrl+S / ⌘S)`}
            aria-keyshortcuts="Control+S Meta+S" onClick={exportEditRecord}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h11l5 5v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM8 3v6h7V3M7 21v-7h10v7" /></svg>
            <span>{text.exportRecordFull}</span>
          </button>
          <ToolbarMenu {...menus} id="board" label={text.board} trigger={<>{text.board}<b>{dimensions}</b></>}>
            {boardEditor}
          </ToolbarMenu>
          <span className="command-divider" />
          <button className="guide-start" title={text.assemble} aria-label={text.assemble}
            disabled={!canvasColors.length || isGenerating} onClick={startGuide}>
            <GridIcon /><span>{text.assemble}</span><span>{text.guideShort}</span>
          </button>
          <ToolbarMenu {...menus} id="export" label={text.exportPatternTitle} trigger={<>
            <ExportIcon /><span>{text.exportPatternFull}</span><span>{text.exportNow}</span></>}>
            <label className="export-text-field">
              <span>{text.exportFormat}</span>
              <select
                className="export-format-select"
                value={printExportOptions.format ?? 'png'}
                onChange={(event) => setPrintExportOptions((current) => ({ ...current, format: event.target.value as 'png' | 'pdf' }))}
              >
                <option value="png">PNG</option>
                <option value="pdf">PDF</option>
              </select>
            </label>
            <label className="export-text-field">
              <span>{text.exportBounds}</span>
              <select
                className="export-format-select"
                value={printExportOptions.exportBounds ?? 'pattern'}
                onChange={(event) => setPrintExportOptions((current) => ({ ...current, exportBounds: event.target.value as 'pattern' | 'canvas' }))}
              >
                <option value="pattern">{text.exportPatternBounds}</option>
                <option value="canvas">{text.exportCanvasBounds}</option>
              </select>
            </label>
            <label className="export-text-field">
              <span>{text.projectNickname}</span>
              <input
                value={printExportOptions.projectName ?? ''}
                placeholder={defaultPrintNickname}
                onChange={(event) => setPrintExportOptions((current) => ({ ...current, projectName: event.target.value }))}
              />
            </label>
            <label className="export-text-field">
              <span>{text.authorNickname}</span>
              <input
                value={printExportOptions.authorName ?? ''}
                placeholder={text.optional}
                onChange={(event) => setPrintExportOptions((current) => ({ ...current, authorName: event.target.value }))}
              />
            </label>
            <label className="switch-row">
              <span>{text.showColorCodes}</span>
              <input
                type="checkbox"
                checked={printExportOptions.showColorCodes}
                onChange={(event) => setPrintExportOptions((current) => ({ ...current, showColorCodes: event.target.checked }))}
              />
            </label>
            <label className="switch-row">
              <span>{text.showGuideLines}</span>
              <input
                type="checkbox"
                checked={printExportOptions.showGuideLines}
                onChange={(event) => setPrintExportOptions((current) => ({ ...current, showGuideLines: event.target.checked }))}
              />
            </label>
            <button className="export-submit-button" onClick={exportPrintPattern}>
              {text.exportNow} {(printExportOptions.format ?? 'png').toUpperCase()}
            </button>
            {usageExport}
          </ToolbarMenu>
        </div>
        <div className="topbar-right">
          <a
            className="github-link"
            href="https://github.com/Jett-Wu/Perler_Beads_Generator"
            target="_blank"
            rel="noreferrer"
            aria-label="GitHub"
            title="GitHub"
          >
            <GitHubIcon />
          </a>
          <ToolbarMenu {...menus} id="preferences" label={text.preferences} trigger={<>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h3m4 0h9M4 17h9m4 0h3"/><circle cx="9" cy="7" r="2.5"/><circle cx="15" cy="17" r="2.5"/></svg>
            <span>中 / EN</span></>}>
            <span>{text.appearance}</span>
            <div className="segments theme-toggle" role="group" aria-label={text.appearance}>
              {(['light', 'dark', 'system'] as const).map((mode) => (
                <button key={mode} aria-pressed={theme === mode} onClick={() => setTheme(mode)}>
                  <ThemeIcon mode={mode} />{text.theme[mode]}
                </button>
              ))}
            </div>
            <span>{text.language}</span>
            <div className="segments language-toggle" role="group" aria-label={text.language}>
              <button aria-pressed={language === 'zh'} onClick={() => setLanguage('zh')}>中文</button>
              <button aria-pressed={language === 'en'} onClick={() => setLanguage('en')}>English</button>
            </div>
          </ToolbarMenu>
        </div>
      </header>

      <div className="project-toolbar" role="toolbar" aria-label={language === 'zh' ? '编辑操作' : 'Edit actions'}>
        <div className="display-controls">
          <PanelToggle side="left" language={language} hidden={hideLeft} onToggle={() => setHideLeft(!hideLeft)} />
          {shapeToggle}
        </div>
        <button className="drawer-button" aria-label={text.imagePanel} title={text.imagePanel}
          aria-expanded={drawer === 'images'} onClick={() => setDrawer(drawer === 'images' ? null : 'images')}>
          <ImageIcon /><span>{text.imagePanel}</span>
        </button>
        <div className="project-actions">
          <button className="project-action-button" aria-label={text.new} title={text.new} onClick={() => startBlank()}>
            <PlusIcon /><span>{text.new}</span>
          </button>
          <span className="command-divider" />
          <button className="project-action-button history-action" onClick={undo} disabled={past.length === 0} title={`${text.undo} (Ctrl+Z / ⌘Z)`} aria-keyshortcuts="Control+Z Meta+Z"><UndoIcon /><span>{text.undo}</span></button>
          <button className="project-action-button history-action" onClick={redo} disabled={future.length === 0} title={`${text.redo} (Ctrl+Shift+Z / ⌘⇧Z / Ctrl+Y)`} aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z Control+Y"><RedoIcon /><span>{text.redo}</span></button>
          <span className="command-divider" />
          <button className="project-action-button clear-layer" aria-label={text.clear} title={text.clear}
            disabled={!!editBlock || !activeLayer.cells.some(Boolean)} onClick={clearCanvas}>
            <TrashIcon /><span>{text.clear}</span>
          </button>
        </div>
        <div className="panel-actions">
          <ToolbarMenu {...menus} id="view" label={text.view} trigger={<><EyeIcon visible />{text.view}</>}>
            {shapeToggle}
            <div className="view-options">
              {([['showGrid', text.grid], ['showCoordinates', text.coordinates], ['showColorCodes', text.showColorCodes], ['showLayerOverlap', text.layerOverlap]] as const).map(([key, label]) => (
                <label className="switch-row" key={key}>
                  {label}
                  <input type="checkbox" checked={project.settings[key]}
                    onChange={(event) => updateProject({ ...project, settings: { ...project.settings, [key]: event.target.checked } })} />
                </label>
              ))}
            </div>
            {boardEditor}
          </ToolbarMenu>
          {selectedColor && (
            <button className="current-ink" aria-label={`${text.searchColors} · ${selectedColor.name}`} title={`${text.searchColors} (/)`} onClick={focusPalette}>
              <span className="color-bead" style={{ backgroundColor: selectedColor.hex }} />{selectedColor.primaryCode}
            </button>
          )}
          <PanelToggle side="right" language={language} hidden={hideRight} onToggle={() => {
            setHighlightedColorId(null);
            setHideRight(!hideRight);
          }} />
          <button className="drawer-button" aria-expanded={drawer === 'panels'} onClick={() => setDrawer(drawer === 'panels' ? null : 'panels')}>{text.toolsPanel}</button>
        </div>
      </div>

      {drawer && <button className="drawer-shade" aria-label={text.close} onClick={() => setDrawer(null)} />}
      <aside id="left-panel" className="left-panel">
        <section className="left-card image-card">
          <h2>
            <ImageIcon />{text.imageToPattern}
            <span className="help-dot" {...imageHelpProps(text.autoGenerateHint)}>?</span>
          </h2>
          <button className={`upload-zone${isGenerating ? ' is-generating' : ''}`} onClick={() => fileInputRef.current?.click()}>
            {pendingImageUrl ? <img src={pendingImageUrl} alt="" /> : <UploadIcon />}
            <span className="upload-zone-text">
              <strong>{isGenerating ? text.preparingPattern : pendingFile?.name ?? text.uploadImage}</strong>
              <span>{pendingFile ? 'PNG · JPG · WebP' : text.importHint}</span>
            </span>
          </button>

          <details className="conversion" key={pendingFile ? 'loaded' : 'empty'} open={!!pendingFile}>
            <summary>{text.importSettings}<small>{text.conversionSummary(convertWidth, maxColors)}</small><Chevron /></summary>
            <div className="image-field-grid">
              <label className="image-number-field">
                <span className="field-label-with-help">
                  {text.width}
                  <span className="help-dot image-help-dot" {...imageHelpProps(text.heightFromRatio)}>?</span>
                </span>
                <input aria-label="Output width" type="number" min={8} max={180} value={convertWidth || ''} onChange={(event) => setConvertWidth(Number(event.target.value))}
                  onBlur={() => setConvertWidth(clampInteger(convertWidth || defaultImportSettings.width, 8, 180))} />
              </label>
              <label className="image-range-field">
                <span>
                  <span className="field-label-with-help">
                    {text.colors}
                    <span className="help-dot image-help-dot" {...imageHelpProps(text.colorsHint)}>?</span>
                  </span>
                  <strong>{maxColors}</strong>
                </span>
                <Slider aria-label="Color limit" min={6} max={48} step={1} value={maxColors} onChange={(event) => setMaxColors(Number(event.target.value))} />
              </label>
            </div>

            <div className="stacked-field">
              <span>{text.generationStyle}</span>
              <div className="segments" role="group" aria-label={text.generationStyle}>
                {(['cartoon', 'realistic'] as const).map((style) => (
                  <button key={style} aria-pressed={generationStyle === style} onClick={() => setGenerationStyle(style)}>
                    {style === 'cartoon' ? text.generationStyleCartoon : text.generationStyleRealistic}
                  </button>
                ))}
              </div>
            </div>
            <label className="stacked-field image-background-field">
              <span>{text.background}</span>
              <select aria-label="Background handling" value={backgroundMode} onChange={(event) => setBackgroundMode(event.target.value as BackgroundMode)}>
                <option value="auto">{text.autoBackground[generationStyle]}</option>
                <option value="keep">{text.keepBackground}</option>
                <option value="remove-white">{text.removeWhite}</option>
              </select>
            </label>
            {backgroundMode === 'remove-white' && (
              <label className="image-range-field">
                <span>
                  <span className="field-label-with-help">
                    {text.tolerance}
                    <span className="help-dot image-help-dot" {...imageHelpProps(text.toleranceHint)}>?</span>
                  </span>
                  <strong>{tolerance}</strong>
                </span>
                <Slider aria-label="Background tolerance" min={0} max={120} step={1} value={tolerance} onChange={(event) => setTolerance(Number(event.target.value))} />
              </label>
            )}
          </details>
          {pendingFile && !autoUpdate && (
            <button className="regenerate" disabled={!!editBlock || isGenerating} title={editBlock}
              onClick={() => requestImage(pendingFile)}>{text.regenerate}</button>
          )}
        </section>

        <section className="left-card preview-card">
          <h2><CubeIcon />{text.preview3d}</h2>
          <ThreePreview
            project={displayProject}
            title={text.preview3d}
            emptyLabel={text.previewEmpty}
            unavailableLabel={text.previewUnavailable}
            closeLabel={text.close}
            expandLabel={text.expandPreview}
          />
        </section>

        <section className="left-card reference-card">
          <h2><DuplicateIcon />{text.referenceImage}
            {referenceImageUrl && (
              <label className="switch-row reference-switch">
                <input type="checkbox" aria-label={text.showReferenceImage} title={text.showReferenceImage}
                  checked={referenceVisible} onChange={(event) => setReferenceVisible(event.target.checked)} />
              </label>
            )}
          </h2>
          <button className="upload-zone reference-upload-zone" onClick={() => referenceInputRef.current?.click()}>
            {referenceImageUrl ? <img src={referenceImageUrl} alt="" /> : <PlusIcon />}
            <span className="upload-zone-text">{referenceFile?.name ?? pendingFile?.name ?? text.uploadReferenceImage}</span>
          </button>
          {referenceImageUrl && referenceVisible && (
            <>
              <label className="image-range-field reference-opacity-field">
                <span>
                  <span>{text.referenceOpacity}</span>
                  <strong>{Math.round((1 - referenceOpacity) * 100)}%</strong>
                </span>
                <Slider
                  aria-label="Reference opacity"
                  min={0.1}
                  max={0.95}
                  step={0.05}
                  value={1 - referenceOpacity}
                  onChange={(event) => setReferenceOpacity(1 - Number(event.target.value))}
                />
              </label>

              <div className="reference-adjust-row">
                <label className="switch-row reference-switch">
                  <span>{text.referenceAdjust}</span>
                  <input
                    type="checkbox"
                    checked={referenceAdjusting}
                    onChange={(event) => setReferenceAdjusting(event.target.checked)}
                  />
                </label>
                <button
                  type="button"
                  className="reference-reset-button"
                  onClick={resetReferenceTransform}
                >
                  {text.resetReferenceTransform}
                </button>
              </div>

              <div className="stacked-field">
                <span>{text.referencePlacement}</span>
                <div className="segments" role="group" aria-label={text.referencePlacement}>
                  {(['below', 'above'] as const).map((placement) => (
                    <button key={placement} aria-pressed={referencePlacement === placement} onClick={() => setReferencePlacement(placement)}>
                      {placement === 'below' ? text.referenceBelow : text.referenceAbove}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </section>
      </aside>

      <aside className="tool-rail">
        <div className="tool-buttons">
          {tools.map((item) => (
            <button
              key={item.id}
              className={tool === item.id ? 'tool-button active' : 'tool-button'}
              aria-label={text.tools[item.id].title}
              title={`${text.tools[item.id].title} (${item.shortcut}) — ${text.tools[item.id].hint}`}
              aria-keyshortcuts={item.shortcut.toLowerCase()}
              aria-pressed={tool === item.id}
              aria-expanded={hasOptions(item.id) ? tool === item.id && optionsOpen : undefined}
              type="button"
              onClick={() => activateTool(item.id)}
            >
              {item.id === 'shape' && shapeKind !== 'line' ? <ShapeOptionIcon shape={shapeKind} /> : <ToolIcon tool={item.id} />}
              <span>{text.tools[item.id].title}</span>
            </button>
          ))}
        </div>
        {optionsOpen && hasOptions(tool) && (
          <div key={tool} className={`tool-options ${tool}-options`} role="group" aria-label={text.tools[tool].title}>
            <div className="tool-heading">
              <strong>{text.tools[tool].title}</strong>
              <button className="tool-options-close" aria-label={text.close} title={text.close} onClick={() => setOptionsOpen(false)}>
                <CloseIcon />
              </button>
            </div>
            {tool === 'pencil' && (
              <ToolChoices<RightClickAction> label={text.rightClick} value={project.settings.rightClickAction}
                help={<span className="help-dot" {...imageHelpProps(text.rightClickHint)}>?</span>}
                options={[['pan', text.pan], ['erase', text.erase]]}
                onChange={(rightClickAction) => updateProject({ ...project, settings: { ...project.settings, rightClickAction } })} />
            )}
            {tool === 'eraser' && (
              <>
                <div className="tool-options-header">
                  <span>{text.eraserSize}</span>
                  <strong>{text.brushCells(eraserSize)}</strong>
                </div>
                <div className="brush-preview" aria-hidden="true">
                  {eraserSize > 0 ? (
                    <span style={{ width: `${10 + eraserSize * 3}px`, height: `${10 + eraserSize * 3}px` }} />
                  ) : (
                    <span className="brush-preview-dot" />
                  )}
                </div>
                <Slider
                  aria-label={text.eraserSize}
                  min={0}
                  max={9}
                  step={1}
                  value={eraserSize}
                  onChange={(event) => setEraserSize(Number(event.target.value))}
                />
              </>
            )}
            {tool === 'remove' && (
              <ToolChoices label={text.removeScope} value={removeMode} onChange={setRemoveMode}
                options={[['same-connected', text.removeSameConnected], ['all-same-color', text.removeAllSameColor], ['connected', text.removeConnected]]} />
            )}
            {(tool === 'move' || tool === 'mirror') && (
              <ToolChoices label={text.moveScope} value={tool === 'move' ? moveMode : mirrorMode}
                onChange={tool === 'move' ? setMoveMode : setMirrorMode}
                options={[['layer', text.moveLayer], ['partial', text.movePartial]]} />
            )}
            {(tool === 'copy' || tool === 'paste') && (
              <>
                {tool === 'copy' && (
                  <ToolChoices<CopyMode> label={text.copyScope} value={copyMode}
                    options={[['connected', text.copyConnected], ['selection', text.copySelection]]}
                    onChange={(mode) => { setCopyMode(mode); setCopySelectionIndices([]); }} />
                )}
                {tool === 'copy' && copyMode === 'selection' && <p className="tool-hint">{text.copySelectionHint}</p>}
                <div className="clipboard-tool-header">
                  <div>
                    <strong>{text.clipboardPreview}</strong>
                    {clipboardPattern && (
                      <span>{text.clipboardSize(clipboardPattern.width, clipboardPattern.height, clipboardPattern.cells.filter(Boolean).length)}</span>
                    )}
                  </div>
                  <button
                    className="clipboard-reset-button"
                    type="button"
                    aria-label={text.resetClipboard}
                    title={text.resetClipboard}
                    disabled={!clipboardPattern && copySelectionIndices.length === 0}
                    onClick={resetClipboard}
                  >
                    <ResetIcon />
                  </button>
                </div>
                {clipboardPattern ? (
                  <ClipboardPreview pattern={clipboardPattern} />
                ) : (
                  <div className="clipboard-empty">{text.clipboardEmpty}</div>
                )}
              </>
            )}
            {tool === 'mirror' && (
              <ToolChoices label={text.mirrorDirection} value={mirrorDirection} onChange={setMirrorDirection}
                options={[['horizontal', text.mirrorHorizontal], ['vertical', text.mirrorVertical]]} />
            )}
            {tool === 'shape' && (
              <>
                <div className="shape-picker" aria-label={text.shapeType}>
                  <div>
                    {(['line', 'rectangle', 'square', 'ellipse', 'circle', 'triangle', 'arrow'] as ShapeKind[]).map((kind) => (
                      <button
                        key={kind}
                        className={shapeKind === kind ? 'active' : ''}
                        type="button"
                        aria-pressed={shapeKind === kind}
                        onClick={() => setShapeKind(kind)}
                      >
                        <ShapeOptionIcon shape={kind} />
                        <span>{shapeLabel[kind]}</span>
                      </button>
                    ))}
                  </div>
                </div>
                {shapeKind === 'arrow' && (
                  <div className="shape-picker arrow-picker" aria-label={text.arrowStyle}>
                    <span>{text.arrowStyle}</span>
                    <div>
                      {(['single', 'double', 'block'] as ArrowKind[]).map((kind) => (
                        <button
                          key={kind}
                          className={arrowKind === kind ? 'active' : ''}
                          type="button"
                          aria-pressed={arrowKind === kind}
                          onClick={() => setArrowKind(kind)}
                        >
                          <ArrowOptionIcon arrow={kind} />
                          <span>{arrowLabel[kind]}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {shapeKind !== 'line' && shapeKind !== 'arrow' && (
                  <ToolChoices label={text.shapeStyle} value={shapeFillMode} onChange={setShapeFillMode}
                    options={[['outline', text.shapeOutline], ['filled', text.shapeFilled]]} />
                )}
              </>
            )}
            {tool === 'text' && (
              <>
                <input type="text" maxLength={32} aria-label={text.textContent} value={textToolValue}
                  onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) setOptionsOpen(false); }}
                  placeholder={text.textPlaceholder} onChange={(event) => setTextToolValue(event.target.value)} />
                <ToolChoices label={text.textDirection} value={textToolDirection} onChange={setTextToolDirection}
                  options={[['horizontal', text.textHorizontal], ['vertical', text.textVertical]]} />
                <TextMeasure label={text.textSize} min={5} max={72} value={textToolSize} setValue={setTextToolSize} />
                <TextMeasure label={text.textSpacing} min={0} max={24} value={textToolSpacing} setValue={setTextToolSpacing} />
              </>
            )}
            {tool === 'pan' && (
              <p className="tool-hint">{text.panToolHint}</p>
            )}
          </div>
        )}
      </aside>

      <WorkspaceCanvas
        project={displayProject}
        selectedColorId={selectedColorId}
        highlightedColorId={guiding ? (showAll ? null : guideId) : highlightedColorId}
        dark={dark}
        highlightedCellIndices={isolatedCellIndices}
        tool={guiding ? 'pan' : tool}
        eraserSize={eraserSize}
        moveMode={moveMode}
        removeMode={removeMode}
        mirrorMode={mirrorMode}
        mirrorDirection={mirrorDirection}
        shapeKind={shapeKind}
        shapeFillMode={shapeFillMode}
        arrowKind={arrowKind}
        textToolValue={textToolValue}
        textToolDirection={textToolDirection}
        textToolSize={textToolSize}
        textToolSpacing={textToolSpacing}
        onTextToolSizeChange={setTextToolSize}
        referenceImageUrl={referenceImageUrl}
        referenceImageVisible={!guiding && referenceVisible && !isGenerating}
        referenceImageOpacity={referenceOpacity}
        referenceImageScale={referenceScale}
        referenceImageOffset={referenceOffset}
        referenceImageAdjusting={!guiding && referenceAdjusting && referenceVisible && !isGenerating}
        referenceImagePlacement={referencePlacement}
        referenceAdjustHint={text.referenceAdjustHint}
        onReferenceOffsetChange={setReferenceOffset}
        onReferenceScaleChange={setReferenceScale}
        onCommitStart={() => {
          commitHistory();
        }}
        onCellsChange={updateCells}
        onReplaceColor={replaceColor}
        clipboardPattern={clipboardPattern}
        copyMode={copyMode}
        copySelectionIndices={copySelectionIndices}
        onCopyPattern={(pattern, switchToPaste = true) => {
          const beads = pattern.cells.filter(Boolean).length;
          setClipboardPattern(pattern);
          if (switchToPaste) setTool('paste');
          setOptionsOpen(false);
          setNotice(text.copiedPattern(pattern.width, pattern.height, beads));
        }}
        onCopySelectionChange={(indices, pattern) => {
          setCopySelectionIndices(indices);
          setClipboardPattern(pattern);
          setNotice(pattern ? text.copySelectionUpdated(pattern.cells.filter(Boolean).length) : text.clipboardReset);
        }}
        onPastePattern={() => setNotice(text.pastedPattern)}
        guideRow={showAll ? undefined : line?.row}
        onGuidePick={guiding ? pickGuideColor : undefined}
        onPickColor={(colorId, temporary) => {
          selectColor(colorId);
          if (!temporary) setTool('pencil');
          setOptionsOpen(false);
          setNotice(getColor(colorId)?.name ?? '');
        }}
        emptyLabel={text.empty}
        zoomInLabel={language === 'zh' ? '放大' : 'Zoom in'}
        zoomOutLabel={language === 'zh' ? '缩小' : 'Zoom out'}
        fitLabel={text.fit}
        canEdit={!guiding && !editBlock}
        lockedHint={guiding ? '' : editBlock}
      />

      {guide && activeColor && (
        <aside className="guide-panel">
          <h2>{text.assemble}<small>{text.guideTip}</small></h2>
          <div className="guide-progress">
            <strong>{finished ? text.allPlaced : `${text.placed} ${placed.length} / ${canvasColors.length}`}</strong>
            <span>{finished ? text.layerBeadCount(visibleCount) : text.remaining(visibleCount - placedCount)}</span>
            <progress aria-label={text.placed} value={placedCount} max={visibleCount} />
          </div>
          <div className="guide-controls">
            <div className="segments guide-views" role="group" aria-label={text.visiblePattern}>
              {text.guideViews.map((label: string, i: number) => (
                <button key={i} className={i === 0 ? 'guide-overview' : undefined}
                  aria-pressed={i === (showAll ? 0 : line ? 2 : 1)}
                  onClick={() => updateGuide({ ...guide, row: i === 2 ? line?.row ?? rows[0].row : null }, i === 0)}>
                  {label}
                </button>
              ))}
            </div>
            <button className="guide-undo" aria-label={text.undoMark} title={`${text.undoMark} (Ctrl+Z / ⌘Z)`}
              disabled={!previousGuide} onClick={undoMark}><UndoIcon /></button>
            <button className="guide-reset" aria-label={text.startOver} title={text.startOver} disabled={!placed.length}
              onClick={() => {
                if (!window.confirm(text.restartHint)) return;
                setPreviousGuide({ progress: guide, overview: showAll });
                updateGuide({ current: canvasColors[0].color.id, placed: [], row: null });
              }}><ResetIcon /></button>
          </div>
          <div className="guide-current" aria-live="polite">
            <span className="color-bead" style={{ backgroundColor: activeColor.color.hex }} />
            <strong>{activeColor.color.primaryCode}</strong>
            <span>{text.layerBeadCount(activeColor.count)}</span>
            <button className={placed.includes(guide.current) ? '' : 'primary'} onClick={togglePlaced}>
              {placed.includes(guide.current) ? text.unmark : text.markPlaced}
            </button>
          </div>
          {line && !showAll && (
            <div className="guide-row">
              <button title={text.previousRow + ' (↑)'} aria-label={text.previousRow} disabled={!rowIndex} onClick={() => stepRow(-1)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 15 6-6 6 6" /></svg>
              </button>
              <div aria-live="polite">
                <strong>{text.rowNumber(line.row + 1)} · {text.layerBeadCount(line.count)}</strong>
                <small>{rowIndex + 1} / {rows.length}</small>
              </div>
              <button title={text.nextRow + ' (↓)'} aria-label={text.nextRow} disabled={rowIndex === rows.length - 1} onClick={() => stepRow(1)}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
              </button>
              <p key={guideId + '-' + line.row} className="guide-columns">
                <b>{text.columns}</b>{guideColumns(displayProject, line).map((range) => <span key={range}>{range}</span>)}
              </p>
            </div>
          )}
          <div className="guide-list" aria-label={text.usedColors} aria-keyshortcuts="ArrowLeft ArrowRight">
            {canvasColors.map(({ color, count }) => (
              <button key={color.id} aria-pressed={color.id === guideId} onClick={() => pickGuideColor(color.id)}>
                <span className="color-bead" style={{ backgroundColor: color.hex }} />
                <strong>{color.primaryCode}</strong>
                <span>{text.layerBeadCount(count)}</span>
                <span aria-label={placed.includes(color.id) ? text.placed : undefined}>{placed.includes(color.id) && '✓'}</span>
              </button>
            ))}
          </div>
        </aside>
      )}

      <aside id="right-panel" className="right-panel">
        <div className="right-tabs segments" role="tablist" aria-label={text.toolsPanel}>
          {(['palette', 'layers', 'usage', 'adjustments'] as const).map((tab) => (
            <button key={tab} role="tab" aria-selected={rightTab === tab} onClick={() => {
              setRightTab(tab);
              setHighlightedColorId(null);
            }}>{text[tab]}</button>
          ))}
        </div>

        {rightTab === 'palette' && (
          <section className="panel-section palette-section">
            <div className="palette-head">
              <div className="palette-selected-card">
                <span className="color-bead" style={{ backgroundColor: selectedColor?.hex }} />
                <strong>{selectedColor?.name}</strong>
                <small>{selectedColor?.hex}</small>
              </div>
              <div className="recent-color-row" role="group" aria-label={text.recentColors}>
                {recentColors.map((color) => color && (
                  <button key={color.id} title={color.name} aria-label={text.recentColors + ' ' + color.primaryCode}
                    aria-pressed={selectedColorId === color.id} onClick={() => selectColor(color.id, { updateRecent: false })}>
                    <span className="color-bead" style={{ backgroundColor: color.hex }} />
                  </button>
                ))}
              </div>
            </div>
            {canvasColors.length > 0 && (
              <div className="canvas-colors-section" onMouseLeave={() => setHighlightedColorId(null)}>
                <button className="used-toggle" aria-expanded={showUsed} onClick={() => {
                  setShowUsed(!showUsed);
                  setHighlightedColorId(null);
                }}>
                  {text.usedColors} <small>{canvasColors.length}</small><Chevron />
                </button>
                <div className="canvas-colors-list">
                  {(showUsed ? canvasColors : canvasColors.slice(0, 5)).map(({ color, count }) => (
                    <button key={color.id} title={`${color.name} · ${text.layerBeadCount(count)}`}
                      aria-label={`${color.primaryCode} · ${text.layerBeadCount(count)}`}
                      onClick={() => selectColor(color.id)} onMouseEnter={() => setHighlightedColorId(color.id)}
                      onMouseLeave={() => setHighlightedColorId(null)}>
                      <span className="color-bead" style={{ backgroundColor: color.hex }} />
                      {showUsed && <><strong>{color.primaryCode}</strong><small>{count}</small></>}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="palette-controls">
              <select aria-label={text.brandCodes} value={paletteMode} onChange={(event) => {
                setPaletteMode(event.target.value as PaletteMode);
                setPaletteGroup('all');
              }}>
                <option value="basic">{text.mardBasic}</option>
                <option value="complete">{text.mardComplete}</option>
              </select>
              <input ref={searchRef} type="search" aria-label={text.searchColors} placeholder={text.searchColors}
                aria-keyshortcuts="/" title={`${text.searchColors} (/)`}
                onFocus={(event) => event.currentTarget.scrollIntoView({ block: 'center' })}
                value={query} onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.nativeEvent.isComposing && search && visiblePalette.length) {
                    selectColor(visiblePalette[0].id);
                    event.currentTarget.blur();
                  }
                }} />
            </div>
            <div className="palette-filter" aria-label="Palette groups">
              {paletteGroups.map((group) => (
                <button key={group} aria-pressed={!search && paletteGroup === group}
                  onClick={() => { setPaletteGroup(group); setQuery(''); }}>
                  {group === 'all' ? (language === 'zh' ? '全' : 'All') : group}
                </button>
              ))}
            </div>
            <div className="palette-grid" key={paletteMode + paletteGroup + search}>
              {swatches}
              {!visiblePalette.length && <div className="usage-empty">{text.noColors}</div>}
            </div>
          </section>
        )}

        {rightTab === 'layers' && (
          <section className="panel-section panel-tab-body layers-section">
            <div className="layers-header">
              <h2>{text.layers}</h2>
              <button onClick={addLayer}>{text.addLayer}</button>
            </div>
            <button
              className={project.settings.showActiveLayerOnly ? 'layer-solo-toggle active' : 'layer-solo-toggle'}
              type="button"
              aria-pressed={project.settings.showActiveLayerOnly}
              onClick={toggleActiveLayerOnly}
            >
              <EyeIcon visible={project.settings.showActiveLayerOnly} />
              <span>{text.showActiveLayerOnly}</span>
            </button>
            <div
              className="layer-list"
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragTarget(null);
              }}
            >
              {[...layers].reverse().map((layer) => {
                const layerIndex = layers.findIndex((item) => item.id === layer.id);
                const isActive = layer.id === activeLayer.id;
                const visible = project.settings.showActiveLayerOnly ? isActive : layer.visible;
                const beadCount = layer.cells.filter(Boolean).length;
                const displayName = layerDisplayName(layer, layerIndex);
                const rowClassName = [
                  'layer-row',
                  isActive ? 'active' : '',
                  draggingLayerId === layer.id ? 'dragging' : '',
                  dragTarget?.id === layer.id && draggingLayerId !== layer.id ? `drag-over-${dragTarget.edge}` : '',
                ].filter(Boolean).join(' ');
                return (
                  <div
                    key={layer.id}
                    className={rowClassName}
                    title={layerMetaText(isActive, visible, layer.locked, beadCount)}
                    onDragOver={(event) => {
                      if (!draggingLayerId || draggingLayerId === layer.id) return;
                      event.preventDefault();
                      event.dataTransfer.dropEffect = 'move';
                      const nextTarget = dragTargetFromEvent(event, layer.id);
                      setDragTarget((current) =>
                        current?.id === nextTarget.id && current.edge === nextTarget.edge ? current : nextTarget,
                      );
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      const sourceId = event.dataTransfer.getData('text/plain') || draggingLayerId;
                      const nextTarget = dragTargetFromEvent(event, layer.id);
                      setDraggingLayerId(null);
                      setDragTarget(null);
                      if (sourceId) moveLayer(sourceId, nextTarget);
                    }}
                  >
                    <button
                      className="layer-drag-handle"
                      draggable
                      title={text.reorderLayer}
                      aria-label={text.reorderLayer}
                      onDragStart={(event) => {
                        event.dataTransfer.effectAllowed = 'move';
                        event.dataTransfer.setData('text/plain', layer.id);
                        const dragImage = document.createElement('canvas');
                        dragImage.width = 1;
                        dragImage.height = 1;
                        event.dataTransfer.setDragImage(dragImage, 0, 0);
                        setDraggingLayerId(layer.id);
                      }}
                      onDragEnd={() => {
                        setDraggingLayerId(null);
                        setDragTarget(null);
                      }}
                    >
                      <DragHandleIcon />
                    </button>
                    <button
                      className={visible ? 'mini-icon-toggle visibility-toggle active' : 'mini-icon-toggle visibility-toggle'}
                      title={visible ? text.eye : text.hiddenLayer}
                      aria-label={visible ? text.eye : text.hiddenLayer}
                      aria-pressed={visible}
                      onClick={(event) => {
                        event.stopPropagation();
                        updateLayer(layer.id, { visible: !visible });
                      }}
                    >
                      <EyeIcon visible={visible} />
                    </button>
                    {editingLayerId === layer.id ? (
                      <form
                        className="layer-main layer-name-editor"
                        onSubmit={(event) => {
                          event.preventDefault();
                          saveEditingLayer(layer, layerIndex);
                        }}
                      >
                        <input
                          value={editingLayerName}
                          aria-label={text.renameLayer}
                          autoFocus
                          onChange={(event) => setEditingLayerName(event.target.value)}
                          onBlur={() => saveEditingLayer(layer, layerIndex)}
                          onFocus={(event) => event.currentTarget.select()}
                          onKeyDown={(event) => {
                            if (event.key === 'Escape') {
                              event.preventDefault();
                              setEditingLayerId(null);
                            }
                          }}
                        />
                        <span className="layer-meta">{text.layerBeadCount(beadCount)}</span>
                        <label className="checkline layer-count" onClick={(event) => event.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={layer.includeInUsage}
                            onChange={(event) => updateLayer(layer.id, { includeInUsage: event.target.checked })}
                          />
                          {text.countLayer}
                        </label>
                      </form>
                    ) : (
                      <div className="layer-main layer-main-static" onClick={() => selectLayer(layer.id)}>
                        <div className="layer-title-row">
                          <strong>
                            <span>{displayName}</span>
                            <button
                              className="layer-rename-button"
                              type="button"
                              title={text.renameLayer}
                              aria-label={text.renameLayer}
                              onClick={(event) => {
                                event.stopPropagation();
                                startEditingLayer(layer, layerIndex);
                              }}
                            >
                              <PencilIcon />
                            </button>
                          </strong>
                        </div>
                        <span className="layer-meta">{text.layerBeadCount(beadCount)}</span>
                        <label className="checkline layer-count" onClick={(event) => event.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={layer.includeInUsage}
                            onChange={(event) => updateLayer(layer.id, { includeInUsage: event.target.checked })}
                          />
                          {text.countLayer}
                        </label>
                      </div>
                    )}
                    <div className="layer-actions">
                      <button
                        className={layer.locked ? 'mini-icon-toggle active' : 'mini-icon-toggle'}
                        aria-label={layer.locked ? text.unlock : text.lock}
                        title={layer.locked ? text.unlockHint : text.lockHint}
                        onClick={() => updateLayer(layer.id, { locked: !layer.locked })}
                      >
                        <LockIcon locked={layer.locked} />
                      </button>
                      <button
                        className="mini-icon-toggle"
                        aria-label={text.duplicateLayer}
                        title={text.duplicateLayer}
                        onClick={() => duplicateLayer(layer.id)}
                      >
                        <DuplicateIcon />
                      </button>
                      <button
                        className="mini-icon-toggle danger"
                        disabled={layers.length <= 1}
                        aria-label={text.deleteLayer}
                        title={text.deleteLayer}
                        onClick={() => deleteLayer(layer.id)}
                      >
                        <TrashIcon />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {rightTab === 'usage' && (
          <section className="panel-section panel-tab-body usage-section">
            <h2>{text.usage}<small>{boardCount} {language === 'zh' ? '块拼豆板' : boardCount === 1 ? 'board' : 'boards'}</small>{usageExport}</h2>
            <div className="usage-overview">
              <div>
                <span>{text.totalBeadsLabel}</span>
                <strong>{totalBeads}</strong>
              </div>
              <div>
                <span>{text.colorTypes}</span>
                <strong>{usage.length}</strong>
              </div>
              <div>
                <span>{text.estimatedPacks}</span>
                <strong>{totalPacks}</strong>
              </div>
            </div>
            <div className="usage-pack-setting">
              <label htmlFor="beads-per-pack">{text.beadsPerPack}</label>
              <div className="usage-pack-stepper">
                <button disabled={project.settings.beadsPerPack <= 500} onClick={() => stepBeadsPerPack(-1)}>−</button>
                <NumberField id="beads-per-pack" label={text.beadsPerPack} min={1} max={10000}
                  value={project.settings.beadsPerPack} setValue={setBeadsPerPack} />
                <button disabled={project.settings.beadsPerPack >= 10000} onClick={() => stepBeadsPerPack(1)}>+</button>
              </div>
            </div>
            <div className="usage-summary-card">
              <div className="usage-summary-head">
                <strong>{text.countedLayerTitle}</strong>
                <span>{countedLayers.length} / {layers.length}</span>
              </div>
              {layers.length > 1 && <div className="usage-layer-actions">
                <button
                  type="button"
                  className={countedLayers.length === layers.length ? 'active' : ''}
                  onClick={() => updateUsageLayerSelection(new Set(layers.map((layer) => layer.id)))}
                >
                  {text.countAllLayers}
                </button>
                <button
                  type="button"
                  className={countedLayers.length === 1 && countedLayers[0]?.id === activeLayer.id ? 'active' : ''}
                  onClick={() => updateUsageLayerSelection(new Set([activeLayer.id]))}
                >
                  {text.countCurrentLayer}
                </button>
              </div>}
              <div className="usage-layer-chips">
                {layers.map((layer) => {
                  const isIncluded = layer.includeInUsage;
                  return (
                    <button
                      key={layer.id}
                      type="button"
                      className={isIncluded ? 'active' : ''}
                      aria-pressed={isIncluded}
                      onClick={() => toggleUsageLayer(layer.id)}
                    >
                      {layerDisplayName(layer, layers.findIndex((item) => item.id === layer.id))}
                    </button>
                  );
                })}
              </div>
              {countedLayers.length === 0 && <div className="usage-no-layers">{text.noCountedLayers}</div>}
              {(usage.length > 32 || isolatedBeads > 0) && (
                <div className="usage-notes">
                  {usage.length > 32 && <span>{text.manyColors}</span>}
                  {isolatedBeads > 0 && (
                    <span className="usage-note-line">
                      <span>{text.isolatedBeads(isolatedBeads)}</span>
                      <button
                        className={showIsolatedBeads ? 'usage-note-eye active' : 'usage-note-eye'}
                        type="button"
                        title={showIsolatedBeads ? text.hideIsolatedBeads : text.showIsolatedBeads}
                        aria-label={showIsolatedBeads ? text.hideIsolatedBeads : text.showIsolatedBeads}
                        aria-pressed={showIsolatedBeads}
                        onClick={() => setShowIsolatedBeads((current) => !current)}
                      >
                        <EyeIcon visible={showIsolatedBeads} />
                      </button>
                    </span>
                  )}
                </div>
              )}
            </div>
            <div className="usage-list">
              {usage.map((row) => (
                <button
                  key={row.color.id}
                  onClick={() => selectColor(row.color.id)}
                  title={row.color.name}
                  onMouseEnter={() => setHighlightedColorId(row.color.id)}
                  onMouseLeave={() => setHighlightedColorId(null)}
                >
                  <span className="color-bead" style={{ backgroundColor: row.color.hex }} />
                  <span className="usage-color-info">
                    <strong>{row.color.primaryCode}</strong>
                    <small>{row.color.hex}</small>
                  </span>
                  <span className="usage-count">
                    <strong>{row.count}</strong>
                    <small>{text.packCount(row.packs)}</small>
                  </span>
                </button>
              ))}
              {usage.length === 0 && <div className="usage-empty">{text.noUsage}</div>}
            </div>
          </section>
        )}

        {rightTab === 'adjustments' && (
          <section className="panel-section panel-tab-body adjustment-section">
            <div className="adjustment-header">
              <h2>{text.adjustmentTitle}</h2>
              <span>{layerDisplayName(activeLayer, layers.findIndex((item) => item.id === activeLayer.id))}</span>
            </div>
            <div className="adjustment-help">{editBlock || text.adjustmentHint}</div>
            {([
              ['brightness', text.brightness, -50, 50, '%'],
              ['contrast', text.contrast, -50, 50, '%'],
              ['saturation', text.saturation, -50, 50, '%'],
              ['temperature', text.temperature, -50, 50, '%'],
              ['hue', text.hue, -180, 180, 'deg'],
            ] as const).map(([key, label, min, max, unit]) => (
              <label className="adjustment-range" key={key}>
                <span>
                  <span>{label}</span>
                  <strong>{adjustments[key]}{unit}</strong>
                </span>
                <Slider
                  min={min}
                  max={max}
                  step={key === 'hue' ? 5 : 1}
                  value={adjustments[key]}
                  disabled={!!editBlock}
                  onChange={(event) => updateAdjustment(key, Number(event.target.value))}
                />
              </label>
            ))}
            <div className="adjustment-actions">
              <button type="button" onClick={resetAdjustments} disabled={!!editBlock || !hasAdjustments(adjustments)}>
                {text.resetAdjustments}
              </button>
            </div>
            <div className="adjustment-effect-card">
              <strong>{text.effects}</strong>
              <div className="adjustment-effect-grid">
                <button type="button" onClick={() => applyLayerEffect('invert', text.invertEffect)} disabled={!!editBlock}>
                  {text.invertEffect}
                </button>
                <button type="button" onClick={() => applyLayerEffect('grayscale', text.grayscaleEffect)} disabled={!!editBlock}>
                  {text.grayscaleEffect}
                </button>
                <button type="button" onClick={() => applyLayerEffect('blackWhite', text.blackWhiteEffect)} disabled={!!editBlock}>
                  {text.blackWhiteEffect}
                </button>
              </div>
            </div>
            <div className="adjustment-tool-card">
              <div className="adjustment-tool-heading">
                <strong>{text.colorCleanup}</strong>
                <b>{colorCleanupStrength}</b>
              </div>
              <span>{text.colorCleanupHint}</span>
              <Slider
                aria-label="Color cleanup strength"
                min={1}
                max={4}
                step={1}
                value={colorCleanupStrength}
                disabled={!!editBlock}
                onChange={(event) => setColorCleanupStrength(Number(event.target.value))}
              />
              <button type="button" onClick={applyColorCleanup} disabled={!!editBlock}>
                {text.applyColorCleanup}
              </button>
            </div>
            <div className="adjustment-tool-card">
              <div className="adjustment-tool-heading">
                <strong>{text.colorLimit}</strong>
                <b>{layerColorLimit}</b>
              </div>
              <span>{text.colorLimitHint}</span>
              <Slider
                aria-label="Layer color limit"
                min={2}
                max={48}
                step={1}
                value={layerColorLimit}
                disabled={!!editBlock}
                onChange={(event) => setLayerColorLimit(Number(event.target.value))}
              />
              <button type="button" onClick={applyLayerColorLimit} disabled={!!editBlock}>
                {text.applyColorLimit}
              </button>
            </div>
          </section>
        )}

      </aside>
      {notice && <div className="notice" role="status">{notice}</div>}
      {floatingHelp && (
        <div className="floating-help-tooltip" style={{ left: floatingHelp.left, top: floatingHelp.top }}>
          {floatingHelp.text}
        </div>
      )}
    </main>
    {(draftIssue || saveFailed) && (
      <div className="save-warning" role="alert">
        {draftIssue === 'corrupt' ? <>
          <span>{text.draftPaused}</span>
          <button onClick={() => {
            const raw = readPreference(autosaveKey);
            if (raw !== null) downloadDraftBackup(raw);
            else setNotice(text.unreadableRecord);
          }}>{text.backupDraft}</button>
          <button onClick={() => { if (window.confirm(text.confirmResume)) setDraftIssue(null); }}>{text.resumeSave}</button>
        </> : <button onClick={exportEditRecord}><ExportIcon />{text.saveFailed}</button>}
      </div>
    )}
    </>
  );
}

function hasAdjustments(adjustments: AdjustmentSettings): boolean {
  return (
    adjustments.brightness !== 0 ||
    adjustments.contrast !== 0 ||
    adjustments.saturation !== 0 ||
    adjustments.temperature !== 0 ||
    adjustments.hue !== 0
  );
}

function adjustLayerCells(
  cells: Array<string | null>,
  adjustments: AdjustmentSettings,
  activePalette: NonNullable<ReturnType<typeof getColor>>[],
): Array<string | null> {
  if (!hasAdjustments(adjustments)) return cells;
  const cache = new Map<string, string>();
  return cells.map((colorId) => {
    if (!colorId) return null;
    const cached = cache.get(colorId);
    if (cached) return cached;
    const color = getColor(colorId);
    if (!color) return colorId;
    const adjustedRgb = adjustRgb(color.rgb, adjustments);
    const mapped = nearestPaletteColor(adjustedRgb, activePalette);
    cache.set(colorId, mapped.id);
    return mapped.id;
  });
}

function adjustRgb(rgb: [number, number, number], adjustments: AdjustmentSettings): [number, number, number] {
  const contrastValue = adjustments.contrast * 2.55;
  const contrastFactor = (259 * (contrastValue + 255)) / (255 * (259 - contrastValue));
  const warmed: [number, number, number] = [
    clampByte(rgb[0] + adjustments.temperature * 1.35),
    clampByte(rgb[1] + adjustments.temperature * 0.28),
    clampByte(rgb[2] - adjustments.temperature * 1.35),
  ];
  const contrasted = warmed.map((channel) => clampByte(contrastFactor * (channel - 128) + 128 + adjustments.brightness * 2.55)) as [number, number, number];
  const hsl = rgbToHsl(contrasted);
  hsl.h = (hsl.h + adjustments.hue + 360) % 360;
  hsl.s = Math.max(0, Math.min(1, hsl.s * (1 + adjustments.saturation / 100)));
  return hslToRgb(hsl.h, hsl.s, hsl.l);
}

function mergeCloseLayerColors(
  cells: Array<string | null>,
  activePalette: NonNullable<ReturnType<typeof getColor>>[],
  strength: number,
): { cells: Array<string | null>; changed: number } {
  const stats = collectLayerColorStats(cells, activePalette);
  if (stats.length < 2) return { cells, changed: 0 };
  const level = Math.max(1, Math.min(4, Math.round(strength)));
  const replacements = new Map<string, string>();
  const sorted = [...stats].sort((a, b) => a.count - b.count);
  sorted.forEach((source) => {
    const target = stats
      .filter((candidate) => candidate.id !== source.id && candidate.count >= source.count)
      .map((candidate) => ({
        candidate,
        distance: colorDistance(source.color.rgb, candidate.color.rgb),
      }))
      .filter((item) => areLayerColorsClose(source.color, item.candidate.color, level))
      .sort((a, b) => {
        const aScore = a.distance - Math.min(18, Math.log2(a.candidate.count + 1) * 2.2);
        const bScore = b.distance - Math.min(18, Math.log2(b.candidate.count + 1) * 2.2);
        return aScore - bScore;
      })[0]?.candidate;
    if (target) replacements.set(source.id, replacements.get(target.id) ?? target.id);
  });
  if (replacements.size === 0) return { cells, changed: 0 };
  let changed = 0;
  const next = cells.map((colorId) => {
    if (!colorId) return null;
    const replacement = replacements.get(colorId);
    if (!replacement || replacement === colorId) return colorId;
    changed += 1;
    return replacement;
  });
  return { cells: next, changed };
}

function areLayerColorsClose(
  from: NonNullable<ReturnType<typeof getColor>>,
  to: NonNullable<ReturnType<typeof getColor>>,
  strength: number,
): boolean {
  const level = Math.max(1, Math.min(4, Math.round(strength)));
  const fromChroma = rgbChroma(from.rgb);
  const toChroma = rgbChroma(to.rgb);
  const fromLum = rgbLuminance(from.rgb);
  const toLum = rgbLuminance(to.rgb);
  const fromHsl = rgbToHsl(from.rgb);
  const toHsl = rgbToHsl(to.rgb);
  const neutral = fromChroma < 34 && toChroma < 34;
  const vivid = fromChroma > 72 || toChroma > 72;
  const luminanceGap = Math.abs(fromLum - toLum);
  const chromaGap = Math.abs(fromChroma - toChroma);
  const hueGap = Math.min(Math.abs(fromHsl.h - toHsl.h), 360 - Math.abs(fromHsl.h - toHsl.h));
  const distance = colorDistance(from.rgb, to.rgb);

  if (neutral) {
    return distance <= [0, 48, 68, 88, 108][level] && luminanceGap <= [0, 30, 44, 60, 76][level];
  }

  if (vivid && hueGap > [0, 12, 18, 28, 38][level]) return false;
  if (chromaGap > [0, 30, 44, 60, 76][level]) return false;
  if (luminanceGap > [0, 34, 50, 68, 84][level]) return false;

  const distanceLimit = vivid ? [0, 34, 50, 66, 82][level] : [0, 44, 64, 84, 104][level];
  if (distance <= distanceLimit) return true;

  return hueGap <= [0, 14, 24, 36, 48][level] && distance <= distanceLimit * 1.18;
}

function limitLayerColors(
  cells: Array<string | null>,
  activePalette: NonNullable<ReturnType<typeof getColor>>[],
  limit: number,
): { cells: Array<string | null>; changed: number } {
  const targetLimit = Math.max(2, Math.min(48, Math.round(limit)));
  const stats = collectLayerColorStats(cells, activePalette);
  if (stats.length <= targetLimit) return { cells, changed: 0 };
  const kept = selectLayerColorRepresentatives(stats, targetLimit);
  const keptIds = new Set(kept.map((row) => row.id));
  const keptColors = kept.map((row) => row.color);
  let changed = 0;
  const next = cells.map((colorId) => {
    if (!colorId || keptIds.has(colorId)) return colorId;
    const color = getColor(colorId);
    if (!color) return colorId;
    const replacement = nearestPaletteColor(color.rgb, keptColors).id;
    if (replacement !== colorId) changed += 1;
    return replacement;
  });
  return { cells: next, changed };
}

function applyEffectToLayer(
  cells: Array<string | null>,
  activePalette: NonNullable<ReturnType<typeof getColor>>[],
  effect: LayerEffect,
): { cells: Array<string | null>; changed: number } {
  const cache = new Map<string, string>();
  let changed = 0;
  const next = cells.map((colorId) => {
    if (!colorId) return null;
    const cached = cache.get(colorId);
    if (cached) {
      if (cached !== colorId) changed += 1;
      return cached;
    }
    const color = getColor(colorId);
    if (!color) return colorId;
    const mapped = nearestPaletteColor(effectRgb(color.rgb, effect), activePalette).id;
    cache.set(colorId, mapped);
    if (mapped !== colorId) changed += 1;
    return mapped;
  });
  return { cells: next, changed };
}

function effectRgb(rgb: [number, number, number], effect: LayerEffect): [number, number, number] {
  const luminance = clampByte(rgbLuminance(rgb));
  if (effect === 'invert') return [255 - rgb[0], 255 - rgb[1], 255 - rgb[2]];
  if (effect === 'blackWhite') {
    const value = luminance >= 150 ? 255 : 0;
    return [value, value, value];
  }
  return [luminance, luminance, luminance];
}

function collectLayerColorStats(
  cells: Array<string | null>,
  activePalette: NonNullable<ReturnType<typeof getColor>>[],
): Array<{ id: string; color: NonNullable<ReturnType<typeof getColor>>; count: number }> {
  const paletteIds = new Set(activePalette.map((color) => color.id));
  const counts = new Map<string, number>();
  cells.forEach((colorId) => {
    if (!colorId) return;
    counts.set(colorId, (counts.get(colorId) ?? 0) + 1);
  });
  return [...counts.entries()]
    .flatMap(([id, count]) => {
      const color = getColor(id);
      if (!color) return [];
      const normalized = paletteIds.has(id) ? color : nearestPaletteColor(color.rgb, activePalette);
      return [{ id, color: normalized, count }];
    })
    .sort((a, b) => b.count - a.count);
}

function selectLayerColorRepresentatives(
  stats: Array<{ id: string; color: NonNullable<ReturnType<typeof getColor>>; count: number }>,
  limit: number,
) {
  const kept = [stats[0]];
  const keptIds = new Set([stats[0].id]);
  while (kept.length < limit) {
    const next = stats
      .filter((row) => !keptIds.has(row.id))
      .map((row) => {
        const nearestDistance = Math.min(...kept.map((item) => colorDistance(row.color.rgb, item.color.rgb)));
        const chroma = rgbChroma(row.color.rgb);
        const luminance = rgbLuminance(row.color.rgb);
        const accentBoost = chroma > 70 || luminance < 42 ? 1.8 : chroma > 45 ? 1.25 : 1;
        const score = Math.sqrt(row.count) * Math.max(0.4, nearestDistance / 18) * accentBoost;
        return { row, score };
      })
      .sort((a, b) => b.score - a.score)[0]?.row;
    if (!next) break;
    kept.push(next);
    keptIds.add(next.id);
  }
  return kept;
}

function rgbChroma(rgb: [number, number, number]): number {
  return Math.max(rgb[0], rgb[1], rgb[2]) - Math.min(rgb[0], rgb[1], rgb[2]);
}

function rgbLuminance(rgb: [number, number, number]): number {
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function rgbToHsl([r, g, b]: [number, number, number]): { h: number; s: number; l: number } {
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const lightness = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l: lightness };
  const delta = max - min;
  const saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
  let hue = 0;
  if (max === red) hue = (green - blue) / delta + (green < blue ? 6 : 0);
  else if (max === green) hue = (blue - red) / delta + 2;
  else hue = (red - green) / delta + 4;
  return { h: hue * 60, s: saturation, l: lightness };
}

function hslToRgb(hue: number, saturation: number, lightness: number): [number, number, number] {
  if (saturation === 0) {
    const value = clampByte(lightness * 255);
    return [value, value, value];
  }
  const q = lightness < 0.5 ? lightness * (1 + saturation) : lightness + saturation - lightness * saturation;
  const p = 2 * lightness - q;
  const hk = hue / 360;
  const convert = (t: number) => {
    let value = t;
    if (value < 0) value += 1;
    if (value > 1) value -= 1;
    if (value < 1 / 6) return p + (q - p) * 6 * value;
    if (value < 1 / 2) return q;
    if (value < 2 / 3) return p + (q - p) * (2 / 3 - value) * 6;
    return p;
  };
  return [clampByte(convert(hk + 1 / 3) * 255), clampByte(convert(hk) * 255), clampByte(convert(hk - 1 / 3) * 255)];
}

function clampInteger(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function ToolChoices<T extends string>({ label, help, value, options, onChange }: {
  label: string; help?: React.ReactNode; value: T; options: [T, string][]; onChange: (next: T) => void;
}) {
  return (
    <div className="tool-choices" role="group" aria-label={label}>
      <span className="field-label-with-help">{label}{help}</span>
      <div>
        {options.map(([key, name]) => (
          <button key={key} aria-pressed={key === value} onClick={() => onChange(key)}>{name}</button>
        ))}
      </div>
    </div>
  );
}

type NumberFieldProps = {
  id?: string; label: string; min: number; max: number; value: number; setValue: (value: number) => void;
};

function NumberField({ id, label, min, max, value, setValue }: NumberFieldProps) {
  const [entry, setEntry] = useState<string | null>(null);
  return (
    <input id={id} type="number" inputMode="numeric" aria-label={label} min={min} max={max} value={entry ?? value}
      onChange={({ currentTarget: field }) => {
        setEntry(field.value);
        if (field.value && field.validity.valid) setValue(field.valueAsNumber);
      }}
      onBlur={() => {
        if (entry && Number(entry) !== value) setValue(clampInteger(Number(entry), min, max));
        setEntry(null);
      }}
      onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
    />
  );
}

function Slider(props: React.InputHTMLAttributes<HTMLInputElement> & { min: number; max: number; value: number }) {
  const fill = (props.value - props.min) / (props.max - props.min);
  return <input type="range" {...props} style={{ '--fill': `${fill * 100}%` } as React.CSSProperties} />;
}

function TextMeasure(props: NumberFieldProps) {
  const { min, max, value, label, setValue } = props;
  return (
    <div className="text-measure">
      <div className="tool-options-header">
        <span>{label}</span>
        <NumberField {...props} />
      </div>
      <Slider aria-label={label} min={min} max={max} value={value} onChange={(event) => setValue(event.target.valueAsNumber)} />
    </div>
  );
}

function ToolbarMenu({ id, label, trigger, menu, onToggle, closeLabel, children }: {
  id: Menu; label: string; trigger: React.ReactNode; menu: Menu | null;
  onToggle: (menu: Menu | null) => void; closeLabel: string; children: React.ReactNode;
}) {
  const open = menu === id;
  return (
    <div className={`command ${id}-menu`}>
      <button className={`command-button ${id === 'export' ? 'print-export-button' : ''}`}
        title={label} aria-label={label} aria-expanded={open} aria-controls={open ? id + '-panel' : undefined}
        onClick={() => onToggle(open ? null : id)}>
        {trigger}
        {id !== 'export' && id !== 'preferences' && <Chevron />}
      </button>
      {open && (
        <div className="command-popover" id={id + '-panel'} role="group" aria-label={label}>
          <div className="command-heading">
            <strong>{label}</strong>
            <button className="print-export-close" aria-label={closeLabel} onClick={() => onToggle(null)}><CloseIcon /></button>
          </div>
          {children}
        </div>
      )}
    </div>
  );
}

function Chevron() {
  return <svg className="chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" /></svg>;
}

function PanelToggle({ side, language, hidden, onToggle }: {
  side: 'left' | 'right'; language: Language; hidden: boolean; onToggle: () => void;
}) {
  const left = side === 'left';
  const label = language === 'zh'
    ? `${hidden ? '展开' : '收起'}${left ? '图片' : '编辑'}面板`
    : `${hidden ? 'Show' : 'Hide'} ${left ? 'image' : 'editing'} panel`;
  return (
    <button className="panel-toggle" aria-expanded={!hidden} aria-controls={`${side}-panel`} aria-label={label} title={label} onClick={onToggle}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="2.5" y="4" width="19" height="16" rx="3" />
        <path d={left ? 'M9 4v16' : 'M15 4v16'} />
        {!hidden && <rect x={left ? 4 : 16.5} y="5.5" width="3.5" height="13" rx="1" fill="currentColor" stroke="none" />}
      </svg>
    </button>
  );
}

function BeadFlower() {
  return (
    <svg className="logo-mark" viewBox="0 0 40 40" aria-hidden="true" fill="none" strokeWidth="4.5">
      {[0, 60, 120, 180, 240, 300].map((angle) => (
        <circle key={angle} cx="20" cy="7" r="4.1" stroke={angle < 180 ? '#ef7554' : '#f39266'} transform={`rotate(${angle} 20 20)`} />
      ))}
      <circle cx="20" cy="20" r="4.1" stroke="#ffca55" />
    </svg>
  );
}

function ThemeIcon({ mode }: { mode: Theme }) {
  const paths = {
    light: 'M13 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0M10 2v1.6M10 16.4V18M2 10h1.6M16.4 10H18M4.3 4.3l1.2 1.2m9 9 1.2 1.2M4.3 15.7l1.2-1.2m9-9 1.2-1.2',
    dark: 'M17.2 12.1A7.5 7.5 0 0 1 7.9 2.8a7.5 7.5 0 1 0 9.3 9.3Z',
    system: 'M4 3.5h12a2 2 0 0 1 2 2V12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5.5a2 2 0 0 1 2-2ZM10 14v3M7 17h6',
  };
  return <svg viewBox="0 0 20 20" aria-hidden="true"><path d={paths[mode]} /></svg>;
}

function ImageIcon() {
  return <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2.5" y="3" width="15" height="14" rx="3" /><circle cx="7" cy="7.5" r="1.4" /><path d="m3 15 4-4 2.5 2.5 4-5 4 4" /></svg>;
}

function UploadIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3m-5 5 5-5 5 5M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" /></svg>;
}

function CubeIcon() {
  return <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m10 1.5 7.5 4.3v8.4L10 18.5l-7.5-4.3V5.8L10 1.5Zm0 17V10m7.5-4.2L10 10 2.5 5.8" /></svg>;
}

function GridIcon() {
  return <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="6" cy="6" r="3" /><circle cx="14" cy="6" r="3" /><circle cx="6" cy="14" r="3" /><path d="m11 14 2.2 2.2 4-4.5" /></svg>;
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M10 4.5v11" />
      <path d="M4.5 10h11" />
    </svg>
  );
}

function UndoIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M7.5 4.5 4 8l3.5 3.5" />
      <path d="M4 8h7.2a4 4 0 0 1 0 8H8.6" />
    </svg>
  );
}

function RedoIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M12.5 4.5 16 8l-3.5 3.5" />
      <path d="M16 8H8.8a4 4 0 0 0 0 8h2.6" />
    </svg>
  );
}

function ExportIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M10 3v9" />
      <path d="m6.8 8.8 3.2 3.2 3.2-3.2" />
      <path d="M4 13.2v2.6c0 .7.5 1.2 1.2 1.2h9.6c.7 0 1.2-.5 1.2-1.2v-2.6" />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2.5a9.5 9.5 0 0 0-3 18.5c.48.08.66-.2.66-.46v-1.7c-2.68.58-3.25-1.14-3.25-1.14-.44-1.1-1.07-1.4-1.07-1.4-.88-.6.07-.58.07-.58.97.07 1.48 1 1.48 1 .86 1.47 2.25 1.04 2.8.8.09-.62.34-1.04.61-1.28-2.14-.24-4.39-1.07-4.39-4.76 0-1.05.38-1.91 1-2.58-.1-.25-.43-1.24.1-2.55 0 0 .81-.26 2.66.99a9.16 9.16 0 0 1 4.84 0c1.85-1.25 2.66-.99 2.66-.99.53 1.31.2 2.3.1 2.55.62.67 1 1.53 1 2.58 0 3.7-2.26 4.51-4.4 4.75.35.3.66.9.66 1.81v2.5c0 .26.17.55.67.46A9.5 9.5 0 0 0 12 2.5z" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M6 6l8 8" />
      <path d="M14 6l-8 8" />
    </svg>
  );
}

function resizeCells(
  cells: Array<string | null>,
  oldWidth: number,
  oldHeight: number,
  newWidth: number,
  newHeight: number,
): Array<string | null> {
  if (oldWidth === newWidth && oldHeight === newHeight) return cells;
  const next = Array<string | null>(newWidth * newHeight).fill(null);
  const copyWidth = Math.min(oldWidth, newWidth);
  const copyHeight = Math.min(oldHeight, newHeight);
  for (let y = 0; y < copyHeight; y += 1) {
    for (let x = 0; x < copyWidth; x += 1) {
      next[y * newWidth + x] = cells[y * oldWidth + x] ?? null;
    }
  }
  return next;
}

function LockIcon({ locked }: { locked: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="5.5" y="10" width="13" height="10" rx="2" />
      <path d={locked ? 'M8.5 10V7.7a3.5 3.5 0 017 0V10' : 'M8.5 10V7.7a3.5 3.5 0 016.4-2'} />
    </svg>
  );
}

function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 20l4.6-1 9.8-9.8-3.6-3.6L5 15.4 4 20z" />
      <path d="M13.8 4.6l1.5-1.5c.7-.7 1.8-.7 2.5 0l1.1 1.1c.7.7.7 1.8 0 2.5l-1.5 1.5" />
    </svg>
  );
}

function DuplicateIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="8" y="8" width="11" height="11" rx="2" />
      <path d="M5 16V6.8C5 5.8 5.8 5 6.8 5H16" />
    </svg>
  );
}

function DragHandleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 5h.1M15 5h.1M9 12h.1M15 12h.1M9 19h.1M15 19h.1" />
    </svg>
  );
}

function EyeIcon({ visible }: { visible: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M2.8 12s3.3-5.5 9.2-5.5 9.2 5.5 9.2 5.5-3.3 5.5-9.2 5.5S2.8 12 2.8 12z" />
      <circle cx="12" cy="12" r="2.5" />
      {!visible && <path d="M4 4l16 16" />}
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 7h16" />
      <path d="M9 7V4.8h6V7" />
      <path d="M7 7l.8 13h8.4L17 7" />
      <path d="M10 11v5M14 11v5" />
    </svg>
  );
}

function ResetIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4.5 11a7.5 7.5 0 1 1 2.2 5.3" />
      <path d="M4.5 5.5V11h5.5" />
    </svg>
  );
}

function ClipboardPreview({ pattern }: { pattern: ClipboardPattern }) {
  const maxSide = Math.max(pattern.width, pattern.height, 1);
  const beadSize = Math.max(3, Math.min(10, Math.floor(76 / maxSide)));
  return (
    <div
      className="clipboard-preview"
      style={{
        gridTemplateColumns: `repeat(${pattern.width}, ${beadSize}px)`,
        gridAutoRows: `${beadSize}px`,
      }}
      aria-hidden="true"
    >
      {pattern.cells.map((colorId, index) => {
        const color = colorId ? getColor(colorId) : null;
        return <span key={index} style={{ background: color?.hex ?? 'transparent' }} />;
      })}
    </div>
  );
}

function ToolIcon({ tool }: { tool: ToolId }) {
  if (tool === 'pencil') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 20l4.7-1 9.8-9.8-3.7-3.7L5 15.3 4 20z" />
        <path d="M13.8 4.5l1.7-1.7c.7-.7 1.8-.7 2.5 0l1.2 1.2c.7.7.7 1.8 0 2.5l-1.7 1.7" />
      </svg>
    );
  }
  if (tool === 'eraser') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4.3 14.6l7.9-7.9c.8-.8 2-.8 2.8 0l4.3 4.3c.8.8.8 2 0 2.8l-5.9 5.9H8.6l-4.3-4.3c-.2-.2-.2-.6 0-.8z" />
        <path d="M9.8 19.7h10" />
      </svg>
    );
  }
  if (tool === 'fill') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 12.5l6.5-6.5 7 7-6 6c-.8.8-2 .8-2.8 0L5 14.3c-.5-.5-.5-1.3 0-1.8z" />
        <path d="M8.5 8.5l-2-2" />
        <path d="M17.5 17.2c.8 1.1 1.2 1.9 1.2 2.4 0 1-.7 1.6-1.6 1.6s-1.6-.6-1.6-1.6c0-.5.4-1.3 1.2-2.4.2-.3.6-.3.8 0z" />
      </svg>
    );
  }
  if (tool === 'remove') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 12.5l6.5-6.5 7 7-6 6c-.8.8-2 .8-2.8 0L5 14.3c-.5-.5-.5-1.3 0-1.8z" />
        <path d="M8.5 8.5l-2-2" />
        <path d="M15.5 17.5l4 4M19.5 17.5l-4 4" />
      </svg>
    );
  }
  if (tool === 'recolor') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 7.5h7.2c2.2 0 4 1.8 4 4v.3" />
        <path d="M9 4.5 6 7.5l3 3" />
        <path d="M18 16.5h-7.2c-2.2 0-4-1.8-4-4v-.3" />
        <path d="M15 19.5l3-3-3-3" />
        <path d="M8 16.2c.9 1.2 1.3 2 1.3 2.6 0 1-.7 1.7-1.7 1.7S6 19.8 6 18.8c0-.6.4-1.4 1.3-2.6.2-.3.5-.3.7 0z" />
      </svg>
    );
  }
  if (tool === 'eyedropper') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M14.8 4.3l4.9 4.9-3.1 3.1-1.5-1.5-7.9 7.9H4.8v-2.4l7.9-7.9-1.1-1.1 3.2-3z" />
        <path d="M5 20h6" />
      </svg>
    );
  }
  if (tool === 'move') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3v18" />
        <path d="M8.5 6.5 12 3l3.5 3.5" />
        <path d="M8.5 17.5 12 21l3.5-3.5" />
        <path d="M3 12h18" />
        <path d="M6.5 8.5 3 12l3.5 3.5" />
        <path d="M17.5 8.5 21 12l-3.5 3.5" />
      </svg>
    );
  }
  if (tool === 'copy') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect x="8" y="8" width="11" height="11" rx="2" />
        <path d="M5 16V6.8C5 5.8 5.8 5 6.8 5H16" />
        <path d="M11 12h5M13.5 9.5v5" />
      </svg>
    );
  }
  if (tool === 'paste') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9 5h6l1 2h2.2c.9 0 1.8.8 1.8 1.8v9.4c0 1-.8 1.8-1.8 1.8H5.8c-1 0-1.8-.8-1.8-1.8V8.8C4 7.8 4.8 7 5.8 7H8z" />
        <path d="M9 5c0-1.1.8-2 2-2h2c1.2 0 2 .9 2 2" />
        <path d="M8 12h8M8 16h5" />
      </svg>
    );
  }
  if (tool === 'mirror') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 4v16" />
        <path d="M5 7.5h4v9H5z" />
        <path d="M19 7.5h-4v9h4z" />
        <path d="M9 12h6" />
        <path d="M7 5.5 5 7.5l2 2" />
        <path d="M17 5.5l2 2-2 2" />
      </svg>
    );
  }
  if (tool === 'shape') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4.5 16.5 9 8.5l4 7.5z" />
        <path d="M13.8 5.2h5v5h-5z" />
        <path d="M14.8 17.4a2.8 2.8 0 1 0 5.6 0 2.8 2.8 0 0 0-5.6 0z" />
      </svg>
    );
  }
  if (tool === 'text') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 6h14" />
        <path d="M12 6v12" />
        <path d="M8.5 18h7" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8.5 11.5V6.8a2 2 0 0 1 4 0v4.5" />
      <path d="M12.5 11V5.5a2 2 0 0 1 4 0V12" />
      <path d="M16.5 12V8.2a2 2 0 0 1 4 0v6.3c0 3.8-2.7 6.5-6.7 6.5h-1.5c-2.1 0-3.6-.8-4.9-2.4L4.6 15c-.6-.8-.4-1.9.4-2.4.6-.4 1.4-.3 1.9.2l1.6 1.7v-3z" />
    </svg>
  );
}

function ShapeOptionIcon({ shape }: { shape: ShapeKind }) {
  if (shape === 'line') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 19 19 5" />
      </svg>
    );
  }
  if (shape === 'rectangle') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 7h14v10H5z" />
      </svg>
    );
  }
  if (shape === 'square') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6.5 6.5h11v11h-11z" />
      </svg>
    );
  }
  if (shape === 'ellipse') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4.5 12a7.5 5.2 0 1 0 15 0 7.5 5.2 0 0 0-15 0z" />
      </svg>
    );
  }
  if (shape === 'circle') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5.5 12a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0z" />
      </svg>
    );
  }
  if (shape === 'triangle') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 5 19 18H5z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 12h12" />
      <path d="M13 8l4 4-4 4" />
    </svg>
  );
}

function ArrowOptionIcon({ arrow }: { arrow: ArrowKind }) {
  if (arrow === 'double') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M6 12h12" />
        <path d="M10 8 6 12l4 4" />
        <path d="M14 8l4 4-4 4" />
      </svg>
    );
  }
  if (arrow === 'block') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M5 9h8V6l6 6-6 6v-3H5z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 12h12" />
      <path d="M13 8l4 4-4 4" />
    </svg>
  );
}
