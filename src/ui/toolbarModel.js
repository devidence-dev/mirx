import { supportsGradient } from '../core/editor.js';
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

// The main bar sits below the selection, else above, else inside near its lower edge.
function rowY(selection, { top, bottom }, gap, h) {
    const selectionBottom = selection.y + selection.height;
    let y = selectionBottom + gap;
    if (y + h > bottom) y = selection.y - gap - h;
    if (y < top) y = Math.max(top, Math.min(selectionBottom - gap, bottom) - h);
    return y;
}

// The style bar goes right of the selection, else left, else inside its right edge.
function styleColumn(selection, { left, right }, gap, sw) {
    const selectionRight = selection.x + selection.width;
    if (selectionRight + gap + sw <= right) return { styleSide: 'right', x: selectionRight + gap };
    if (selection.x - gap - sw >= left) return { styleSide: 'left', x: selection.x - gap - sw };
    return { styleSide: 'right', x: clamp(selectionRight - gap - sw, left, right - sw) };
}

function stackedLayout(selection, bounds, main, style, gap, barGap) {
    const { left, top, right, bottom } = bounds;
    const width = Math.max(main.width, style.width);
    const height = main.height + barGap + style.height;
    const scale = Math.min(1, (right - left) / width, (bottom - top) / height);
    const x = clamp(selection.x + (selection.width - width * scale) / 2, left, right - width * scale);
    const y = rowY(selection, bounds, gap, height * scale);
    return {
        scale,
        styleSide: 'below',
        main: { x: x + ((width - main.width) * scale) / 2, y },
        style: { x: x + ((width - style.width) * scale) / 2, y: y + (main.height + barGap) * scale },
    };
}

function perpendicularLayout(selection, bounds, main, style, gap) {
    const { left, top, right, bottom } = bounds;
    const scale = Math.min(
        1,
        (right - left) / main.width,
        (bottom - top) / main.height,
        (right - left) / style.width,
        (bottom - top) / style.height,
    );
    const [mw, mh, sw, sh] = [main.width, main.height, style.width, style.height].map((n) => n * scale);
    const mainPos = {
        x: clamp(selection.x + (selection.width - mw) / 2, left, right - mw),
        y: rowY(selection, bounds, gap, mh),
    };
    const { styleSide, x } = styleColumn(selection, bounds, gap, sw);
    // Keep the style bar clear of the main bar when they share columns.
    const shared = x < mainPos.x + mw && x + sw > mainPos.x;
    let low = top;
    let high = bottom;
    if (shared) {
        if (mainPos.y + mh / 2 >= selection.y + selection.height / 2) high = Math.min(high, mainPos.y - gap);
        else low = Math.max(low, mainPos.y + mh + gap);
    }
    const fits = high - low >= sh;
    const y = fits ? clamp(selection.y + (selection.height - sh) / 2, low, high - sh) : low;
    // No vertical room beside the main bar: slide it out of the style bar's column when that clears it.
    if (shared && !fits) {
        const slid = styleSide === 'left' ? x + sw + gap : x - gap - mw;
        if (slid >= left && slid + mw <= right) mainPos.x = slid;
    }
    return { scale, styleSide, main: mainPos, style: { x, y } };
}

// Place the two measured bars. Parallel: one stacked group beside the
// selection. Perpendicular: the main bar keeps the horizontal edge and the
// vertical style bar takes a vertical edge of the selection. One uniform scale.
export function toolbarLayout(selection, monitor, main, style, perpendicular, gap, barGap) {
    const bounds = {
        left: monitor.x + gap,
        top: monitor.y + gap,
        right: monitor.x + monitor.width - gap,
        bottom: monitor.y + monitor.height - gap,
    };
    return perpendicular
        ? perpendicularLayout(selection, bounds, main, style, gap)
        : stackedLayout(selection, bounds, main, style, gap, barGap);
}

export const RESERVED_SHORTCUTS = [
    'Ctrl+A',
    'Ctrl+C',
    'Ctrl+S',
    'Ctrl+Z',
    'Ctrl+Shift+Z',
    'Delete',
    'Enter',
    'Escape',
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
];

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
