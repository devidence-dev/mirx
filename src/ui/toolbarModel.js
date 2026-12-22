import { supportsGradient } from '../core/annotationTypes.js';
import { COLORS } from '../core/palette.js';
import { clamp } from '../core/geometry.js';
import { BUTTON_FILL_DELTAS, DEFAULT_BUTTON_OPACITY, DEFAULT_TRANSLUCENCY } from './tokens.js';

export {
    BAR_GAP,
    DEFAULT_BUTTON_OPACITY,
    DEFAULT_TOOLBAR_SCALE,
    DEFAULT_TRANSLUCENCY,
    MAX_TOOLBAR_SCALE,
    MIN_TOOLBAR_SCALE,
    SWATCH_SIZE,
} from './tokens.js';

export const TOOLS = [
    { id: 'select', name: 'Select and move', key: 'V', icon: 'select-move-symbolic.svg', hint: '' },
    { id: 'arrow', name: 'Arrow', key: 'A', icon: 'arrow-symbolic.svg', hint: '' },
    { id: 'rectangle', name: 'Rectangle', key: 'R', icon: 'rectangle-symbolic.svg', hint: '' },
    { id: 'circle', name: 'Ellipse', key: 'E', icon: 'ellipse-symbolic.svg', hint: 'Shift for a circle' },
    { id: 'marker', name: 'Numbered marker', key: 'N', icon: 'marker-symbolic.svg', hint: '' },
    { id: 'highlighter', name: 'Highlighter', key: 'H', icon: 'highlighter-symbolic.svg', hint: '' },
    { id: 'pixelate', name: 'Pixelate', key: 'P', icon: 'pixelate-symbolic.svg', hint: '' },
    { id: 'text', name: 'Text', key: 'T', icon: 'text-symbolic.svg', hint: '' },
];

export { COLORS } from '../core/palette.js';

// Button order of both bars. The live toolbar and the preview build from these lists.
export const TOP_BAR = [
    ...TOOLS.map((tool) => ({ type: 'tool', tool })),
    { type: 'separator' },
    { type: 'action', id: 'undo', name: 'Undo', shortcut: 'Ctrl+Z' },
    { type: 'action', id: 'redo', name: 'Redo', shortcut: 'Ctrl+Shift+Z' },
    { type: 'separator' },
    { type: 'export', action: 'copy', name: 'Copy', shortcut: 'Ctrl+C', pill: false },
    { type: 'export', action: 'save', name: 'Save', shortcut: 'Ctrl+S', pill: false },
    { type: 'action', id: 'close', name: 'Cancel', shortcut: 'Esc' },
    { type: 'export', action: 'copy', name: 'Copy', shortcut: 'Ctrl+C', pill: true },
    { type: 'export', action: 'save', name: 'Save', shortcut: 'Ctrl+S', pill: true },
];

export const STYLE_BAR = [
    ...COLORS.map(([hex, name]) => ({ type: 'swatch', hex, name })),
    { type: 'separator' },
    { type: 'step', icon: 'minus', name: 'Decrease width', direction: -1 },
    { type: 'size' },
    { type: 'step', icon: 'plus', name: 'Increase width', direction: 1 },
    { type: 'separator' },
    { type: 'gradient', name: 'Gradient' },
];

export function glassBrightness(translucency = DEFAULT_TRANSLUCENCY) {
    return 0.42 * (clamp(translucency, 0, 100) / DEFAULT_TRANSLUCENCY);
}

export function buttonFill(opacity = DEFAULT_BUTTON_OPACITY) {
    const numeric = Number.isFinite(opacity) ? opacity : DEFAULT_BUTTON_OPACITY;
    const rest = clamp(numeric, 0, 100) / 100;
    return {
        rest,
        hover: Math.min(1, rest + BUTTON_FILL_DELTAS.hover),
        pressed: Math.min(1, rest + BUTTON_FILL_DELTAS.pressed),
        copyPressed: Math.max(0, rest + BUTTON_FILL_DELTAS.copyPressed),
    };
}

export const ICON_FILES = [
    ...TOOLS.map((tool) => tool.icon),
    ...['gradient', 'undo', 'redo', 'minus', 'plus', 'close', 'copy', 'save'].map((name) => `${name}-symbolic.svg`),
];

export function toolForKey(char) {
    if (typeof char !== 'string' || char.length !== 1) return undefined;
    return TOOLS.find((tool) => tool.key === char.toUpperCase());
}

export function tooltipText(name, shortcut, hint) {
    const shortcutPart = shortcut ? ` (${shortcut})` : '';
    const hintPart = hint ? ` · ${hint}` : '';
    return `${name}${shortcutPart}${hintPart}`;
}

export function toolbarState(editor, appearance = null, primaryAction = appearance?.primaryAction ?? 'copy') {
    const selected = editor.annotations.find((a) => a.id === editor.selectedId);
    const size =
        selected?.width ?? (editor.sizeTarget ? editor.style.width : (editor.fallbackWidth ?? editor.style.width));
    return {
        tool: editor.tool,
        ink: (selected ?? editor.style).color,
        size,
        sizeSensitive: Boolean(editor.sizeTarget),
        gradient: Boolean(selected && supportsGradient(selected.type) ? selected.gradient : editor.style.gradient),
        primaryAction,
        canUndo: editor.history.canUndo,
        canRedo: editor.history.canRedo,
        perpendicular: appearance?.perpendicular,
        translucency: appearance?.translucency,
        buttonOpacity: appearance?.buttonOpacity,
        scale: appearance?.scale,
    };
}
