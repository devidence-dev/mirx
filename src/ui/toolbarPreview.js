import Cairo from 'cairo';
import Gdk from 'gi://Gdk';
import GdkPixbuf from 'gi://GdkPixbuf';
import Gtk from 'gi://Gtk';
import Pango from 'gi://Pango';
import PangoCairo from 'gi://PangoCairo';
import {
    BAR_GAP,
    BUTTON_SIZE,
    CORNER_RADIUS,
    GLASS_TINT,
    ICON_SIZE,
    MAX_DOT,
    MAX_TOOLBAR_SCALE,
    SIZE_CHIP,
    SIZE_CHIP_FILL_ALPHA,
    SMALL_ICON_SIZE,
    STEP_SIZE,
    SWATCH_BLACK_RING,
    SWATCH_SIZE,
    WHITE_ALPHAS,
    WHITE_BORDER_ALPHA,
} from './tokens.js';
import { STYLE_BAR, TOP_BAR, buttonFill, glassBrightness } from './toolbarModel.js';

const SPACING = 4;
const SEPARATOR = 13;
const PADDING = 11;

function rounded(cr, x, y, w, h, radius) {
    const r = Math.min(radius, w / 2, h / 2);
    cr.newSubPath();
    cr.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
    cr.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    cr.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
    cr.arc(x + r, y + r, r, Math.PI, (3 * Math.PI) / 2);
    cr.closePath();
}

function rgb(hex) {
    const n = Number.parseInt(hex.slice(1), 16);
    return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function fillRounded(cr, x, y, w, h, radius, color) {
    rounded(cr, x, y, w, h, radius);
    cr.setSourceRGBA(...color);
    cr.fill();
}

function strokeRounded(cr, x, y, w, h, radius, color) {
    rounded(cr, x + 0.5, y + 0.5, w - 1, h - 1, radius);
    cr.setSourceRGBA(...color);
    cr.setLineWidth(1);
    cr.stroke();
}

// Synthetic wallpaper. Smooth colour transitions give the preview a sample of
// the frozen, blurred backdrop without needing access to the desktop.
function backdrop(cr, { x, y, width, height }) {
    const gradient = new Cairo.LinearGradient(x, y + height, x + width, y);
    gradient.addColorStopRGBA(0, 0.09, 0.18, 0.35, 1);
    gradient.addColorStopRGBA(0.42, 0.15, 0.56, 0.7, 1);
    gradient.addColorStopRGBA(0.75, 0.83, 0.64, 0.78, 1);
    gradient.addColorStopRGBA(1, 0.98, 0.94, 0.8, 1);
    cr.setSource(gradient);
    cr.rectangle(x, y, width, height);
    cr.fill();
    const glow = new Cairo.RadialGradient(
        x + width * 0.72,
        y + height * 0.34,
        0,
        x + width * 0.72,
        y + height * 0.34,
        width * 0.43,
    );
    glow.addColorStopRGBA(0, 1, 1, 1, 0.9);
    glow.addColorStopRGBA(1, 1, 1, 1, 0);
    cr.setSource(glow);
    cr.rectangle(x, y, width, height);
    cr.fill();
}

function icon(cr, pixbuf, x, y, size, color) {
    cr.save();
    cr.translate(x - size / 2, y - size / 2);
    cr.scale(size / pixbuf.get_width(), size / pixbuf.get_height());
    Gdk.cairo_set_source_pixbuf(cr, pixbuf, 0, 0);
    const mask = cr.getSource();
    cr.setSourceRGBA(...color);
    cr.mask(mask);
    cr.restore();
}

function text(cr, label, x, y, color, bold = false) {
    const layout = PangoCairo.create_layout(cr);
    layout.set_font_description(Pango.FontDescription.from_string(bold ? 'Sans Bold 11' : 'Sans 11'));
    layout.set_text(label, -1);
    const [w, h] = layout.get_pixel_size();
    cr.setSourceRGBA(...color);
    cr.moveTo(x - w / 2, y - h / 2);
    PangoCairo.show_layout(cr, layout);
}

const WHITE = [1, 1, 1, 1];
const DISABLED = [1, 1, 1, 0.38];
const GLASS_BORDER = [1, 1, 1, WHITE_BORDER_ALPHA];
const symbol = (name) => `${name}-symbolic.svg`;
const button = (file, disabled = false) => ({ type: 'icon', file, length: BUTTON_SIZE, disabled });
const separator = () => ({ type: 'separator', length: SEPARATOR });

function topItem(item) {
    switch (item.type) {
        case 'tool':
            return button(item.tool.icon);
        case 'separator':
            return separator();
        case 'action':
            // History is inert in the preview; close stays live.
            return item.id === 'close' ? button(symbol(item.id)) : button(symbol(item.id), true);
        default:
            return item.pill
                ? { type: 'pill', file: symbol(item.action), name: item.name, length: 88 }
                : button(symbol(item.action));
    }
}

function styleItem(item, settings) {
    switch (item.type) {
        case 'swatch':
            return { type: 'swatch', color: item.hex, length: SWATCH_SIZE };
        case 'separator':
            return separator();
        case 'step':
            return { ...button(symbol(item.icon)), length: STEP_SIZE, step: true };
        case 'size':
            return { type: 'size', length: settings.perpendicular ? SIZE_CHIP.verticalHeight : SIZE_CHIP.width };
        default:
            return { ...button(symbol('gradient')), checked: settings.gradient };
    }
}

function controls(settings) {
    const action = settings.primaryAction === 'save' ? 'save' : 'copy';
    // Only the export button for the primary action shows as a pill; the other shows as an icon.
    const main = TOP_BAR.filter((item) => item.type !== 'export' || item.pill === (item.action === action)).map(
        topItem,
    );
    const style = STYLE_BAR.map((item) => styleItem(item, settings));
    return [main, style];
}

function drawSwatch(cr, x, y, color, current) {
    if (color === current.toLowerCase()) {
        rounded(cr, x - 14, y - 14, 28, 28, 14);
        cr.setSourceRGB(...rgb(color === '#000000' ? SWATCH_BLACK_RING : color));
        cr.setLineWidth(2);
        cr.stroke();
    }
    const base = rgb(color);
    const sheen = new Cairo.LinearGradient(x, y - 10, x, y + 10);
    sheen.addColorStopRGBA(0, ...base.map((channel) => channel + (1 - channel) * 0.32), 1);
    sheen.addColorStopRGBA(1, ...base, 1);
    rounded(cr, x - 10, y - 10, 20, 20, 10);
    cr.setSource(sheen);
    cr.fillPreserve();
    cr.setSourceRGBA(1, 1, 1, 0.28);
    cr.setLineWidth(1);
    cr.stroke();
}

function drawSize(cr, x, y, vertical, { color, width }) {
    const w = vertical ? SIZE_CHIP.verticalWidth : SIZE_CHIP.width;
    const h = vertical ? SIZE_CHIP.verticalHeight : SIZE_CHIP.height;
    const radius = Math.min(w, h) / 2;
    fillRounded(cr, x - w / 2, y - h / 2, w, h, radius, [0, 0, 0, SIZE_CHIP_FILL_ALPHA]);
    strokeRounded(cr, x - w / 2, y - h / 2, w, h, radius, [1, 1, 1, WHITE_ALPHAS.chipBorder]);
    const d = Math.min(width, MAX_DOT);
    const dotX = vertical ? x : x - 23;
    const dotY = vertical ? y - 19 : y;
    fillRounded(cr, dotX - d / 2, dotY - d / 2, d, d, d / 2, [...rgb(color), 1]);
    if (vertical) {
        text(cr, `${width}`, x, y + 6, WHITE);
        text(cr, 'px', x, y + 21, WHITE);
    } else {
        text(cr, `${width} px`, x + 8, y, WHITE);
    }
}

function drawSeparator(cr, x, y, vertical) {
    const w = vertical ? 24 : 1;
    const h = vertical ? 1 : 24;
    cr.setSourceRGBA(1, 1, 1, 0.26);
    cr.rectangle(x - w / 2, y - h / 2, w, h);
    cr.fill();
}

function drawControl(cr, item, x, y, ctx) {
    const { vertical, settings, icons, fill } = ctx;
    switch (item.type) {
        case 'separator':
            drawSeparator(cr, x, y, vertical);
            break;
        case 'pill': {
            const left = x - item.length / 2;
            const top = y - BUTTON_SIZE / 2;
            fillRounded(cr, left, top, item.length, BUTTON_SIZE, BUTTON_SIZE / 2, [1, 1, 1, fill.rest]);
            strokeRounded(cr, left, top, item.length, BUTTON_SIZE, BUTTON_SIZE / 2, GLASS_BORDER);
            icon(cr, icons(item.file, SMALL_ICON_SIZE), x - 22, y, SMALL_ICON_SIZE, WHITE);
            text(cr, item.name, x + 12, y, WHITE, true);
            break;
        }
        case 'swatch':
            drawSwatch(cr, x, y, item.color, settings.color);
            break;
        case 'size':
            drawSize(cr, x, y, vertical, settings);
            break;
        default: {
            if (item.checked)
                fillRounded(cr, x - BUTTON_SIZE / 2, y - BUTTON_SIZE / 2, BUTTON_SIZE, BUTTON_SIZE, BUTTON_SIZE / 2, [
                    1,
                    1,
                    1,
                    fill.rest,
                ]);
            else if (item.step) {
                fillRounded(cr, x - STEP_SIZE / 2, y - STEP_SIZE / 2, STEP_SIZE, STEP_SIZE, STEP_SIZE / 2, [
                    1,
                    1,
                    1,
                    fill.rest,
                ]);
                strokeRounded(
                    cr,
                    x - STEP_SIZE / 2,
                    y - STEP_SIZE / 2,
                    STEP_SIZE,
                    STEP_SIZE,
                    STEP_SIZE / 2,
                    [1, 1, 1, 0.26],
                );
            }
            const size = item.step ? SMALL_ICON_SIZE : ICON_SIZE;
            icon(cr, icons(item.file, size), x, y, size, item.disabled ? DISABLED : WHITE);
        }
    }
}

function barSize(items, vertical) {
    const length = items.reduce((n, item) => n + item.length, 0) + SPACING * (items.length - 1) + 2 * PADDING;
    return vertical ? { width: 60, height: length } : { width: length, height: 60 };
}

function drawBar(cr, box, items, vertical, sample, settings, icons) {
    const { x, y, width, height } = box;
    // A soft shadow and the same darkened backdrop/highlight as the Shell surface.
    for (let d = 12; d > 0; d -= 1)
        fillRounded(cr, x - d, y + 4 - d, width + 2 * d, height + 2 * d, CORNER_RADIUS + d, [0, 0, 0, 0.018]);
    cr.save();
    rounded(cr, x, y, width, height, CORNER_RADIUS);
    cr.clip();
    backdrop(cr, sample);
    cr.setSourceRGBA(0, 0, 0, 1 - glassBrightness(settings.translucency));
    cr.paint();
    const tint = new Cairo.LinearGradient(x, y, x, y + height);
    tint.addColorStopRGBA(0, 1, 1, 1, 0.12);
    tint.addColorStopRGBA(1, GLASS_TINT.r / 255, GLASS_TINT.g / 255, GLASS_TINT.b / 255, GLASS_TINT.a);
    cr.setSource(tint);
    cr.paint();
    cr.restore();
    rounded(cr, x + 0.5, y + 0.5, width - 1, height - 1, CORNER_RADIUS);
    cr.setSourceRGBA(1, 1, 1, 0.3);
    cr.setLineWidth(1);
    cr.stroke();

    const fill = buttonFill(settings.buttonOpacity);
    let cursor = PADDING;
    for (const item of items) {
        const center = cursor + item.length / 2;
        drawControl(cr, item, x + (vertical ? width / 2 : center), y + (vertical ? center : height / 2), {
            vertical,
            settings,
            icons,
            fill,
        });
        cursor += item.length + SPACING;
    }
}

function drawPreview(cr, width, height, settings, raster, density = 1) {
    const background = { x: 0, y: 0, width, height };
    cr.save();
    rounded(cr, 0, 0, width, height, 12);
    cr.clip();
    backdrop(cr, background);
    const [main, style] = controls(settings);
    const mainSize = barSize(main, false);
    const styleSize = barSize(style, settings.perpendicular);
    const perpendicular = settings.perpendicular;
    // Bars hug a mock selection: the right-angle style bar sits on its side edge.
    const groupWidth = perpendicular ? mainSize.width + BAR_GAP + styleSize.width : mainSize.width;
    const groupHeight = perpendicular
        ? Math.max(styleSize.height, mainSize.height + BAR_GAP + 60)
        : mainSize.height + BAR_GAP + styleSize.height + BAR_GAP + 60;
    // Fit the largest size, so every step of the size slider stays visible.
    const largest = MAX_TOOLBAR_SCALE / 100;
    const fit = Math.min(
        1,
        Math.max(1, width - 32) / (groupWidth * largest),
        Math.max(1, height - 32) / (groupHeight * largest),
    );
    const scale = (fit * settings.scale) / 100;
    const tx = (width - groupWidth * scale) / 2;
    const ty = (height - groupHeight * scale) / 2;
    cr.translate(tx, ty);
    cr.scale(scale, scale);
    // Icons are rasterised from their SVG at the exact device size they are painted at.
    const icons = (file, size) => raster(file, Math.max(1, Math.ceil(size * scale * density)));
    const sample = { x: -tx / scale, y: -ty / scale, width: width / scale, height: height / scale };
    const selectionHeight = 60;
    cr.setSourceRGBA(1, 1, 1, 0.9);
    cr.setLineWidth(1.5);
    cr.setDash([6, 4], 0);
    cr.rectangle(0, 0, mainSize.width, selectionHeight);
    cr.stroke();
    cr.setDash([], 0);
    const mainY = selectionHeight + BAR_GAP;
    drawBar(cr, { x: 0, y: mainY, ...mainSize }, main, false, sample, settings, icons);
    if (perpendicular)
        drawBar(cr, { x: mainSize.width + BAR_GAP, y: 0, ...styleSize }, style, true, sample, settings, icons);
    else {
        const x = (mainSize.width - styleSize.width) / 2;
        drawBar(cr, { x, y: mainY + mainSize.height + BAR_GAP, ...styleSize }, style, false, sample, settings, icons);
    }
    cr.restore();
}

export function createToolbarPreview(iconDir, initial) {
    const cache = new Map();
    const raster = (file, pixels) => {
        const key = `${file}@${pixels}`;
        if (!cache.has(key))
            cache.set(key, GdkPixbuf.Pixbuf.new_from_file_at_scale(`${iconDir}/${file}`, pixels, pixels, true));
        return cache.get(key);
    };
    const actor = new Gtk.DrawingArea({ hexpand: true });
    let settings = initial;
    actor.set_draw_func((_area, cr, width, height) => {
        drawPreview(cr, width, height, settings, raster, actor.get_scale_factor());
    });
    const update = (value) => {
        settings = value;
        actor.set_content_height(settings.perpendicular ? 440 : 240);
        actor.queue_draw();
    };
    update(initial);
    return { actor, update };
}
