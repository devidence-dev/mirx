import { clamp } from '../core/geometry.js';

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

// Below this the bars are unreadable, so an overlap is the lesser problem.
const MIN_PERPENDICULAR_SCALE = 0.3;

// Shrinks until the style bar covers none of the main bar's buttons.
function perpendicularLayout(selection, bounds, main, style, gap) {
    const { left, top, right, bottom } = bounds;
    let scale = Math.min(
        1,
        (right - left) / main.width,
        (bottom - top) / main.height,
        (right - left) / style.width,
        (bottom - top) / style.height,
    );
    let layout = placePerpendicular(selection, bounds, main, style, gap, scale);
    while (layout.overlaps && scale > MIN_PERPENDICULAR_SCALE) {
        scale *= 0.95;
        layout = placePerpendicular(selection, bounds, main, style, gap, scale);
    }
    const { overlaps: _overlaps, ...placed } = layout;
    return placed;
}

function placePerpendicular(selection, bounds, main, style, gap, scale) {
    const { left, top, right, bottom } = bounds;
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
    // No vertical room beside the main bar: move it out of the style bar's column, on either side.
    if (shared && !fits) {
        const sides = [x - gap - mw, x + sw + gap];
        if (styleSide === 'left') sides.reverse();
        mainPos.x = sides.find((slid) => slid >= left && slid + mw <= right) ?? mainPos.x;
    }
    const overlaps = x < mainPos.x + mw && x + sw > mainPos.x && y < mainPos.y + mh && y + sh > mainPos.y;
    return { scale, styleSide, main: mainPos, style: { x, y }, overlaps };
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
