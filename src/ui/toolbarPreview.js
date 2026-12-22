import Cairo from 'cairo';
import Gdk from 'gi://Gdk';
import GdkPixbuf from 'gi://GdkPixbuf';
import Gtk from 'gi://Gtk';
import Pango from 'gi://Pango';
import PangoCairo from 'gi://PangoCairo';
import { BAR_GAP, COLORS, ICON_FILES, SWATCH_SIZE, TOOLS, buttonFill, glassBrightness } from './toolbarModel.js';

const BUTTON = 42;
const STEP = 32;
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
const GLASS_BORDER = [1, 1, 1, 0.35];
const symbol = (name) => `${name}-symbolic.svg`;
const button = (file, disabled = false) => ({ type: 'icon', file, length: BUTTON, disabled });
const separator = () => ({ type: 'separator', length: SEPARATOR });

function controls(settings) {
    const action = settings.primaryAction === 'save' ? 'save' : 'copy';
    const other = action === 'save' ? 'copy' : 'save';
    const main = [
        ...TOOLS.map((tool) => button(tool.icon)),
        separator(),
        button(symbol('undo'), true),
        button(symbol('redo'), true),
        separator(),
        button(symbol(other)),
        button(symbol('close')),
        { type: 'pill', file: symbol(action), name: action === 'copy' ? 'Copy' : 'Save', length: 88 },
    ];
    const style = [
        ...COLORS.map(([color]) => ({ type: 'swatch', color, length: SWATCH_SIZE })),
        separator(),
        { ...button(symbol('minus')), length: STEP, step: true },
        { type: 'size', length: settings.perpendicular ? BUTTON : 64 },
        { ...button(symbol('plus')), length: STEP, step: true },
        separator(),
        { ...button(symbol('gradient')), checked: settings.gradient },
    ];
    return [main, style];
}

function drawSwatch(cr, x, y, color, current) {
    if (color === current.toLowerCase()) {
        rounded(cr, x - 14, y - 14, 28, 28, 14);
        cr.setSourceRGB(...(color === '#000000' ? [0.65, 0.64, 0.69] : rgb(color)));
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
    const d = Math.min(width, 16);
    const dotX = vertical ? x : x - 23;
    const dotY = vertical ? y - 12 : y;
    fillRounded(cr, dotX - d / 2, dotY - d / 2, d, d, d / 2, [...rgb(color), 1]);
    text(cr, `${width} px`, vertical ? x : x + 8, vertical ? y + 8 : y, WHITE);
}

function drawSeparator(cr, x, y, vertical) {
    const w = vertical ? 24 : 1;
    const h = vertical ? 1 : 24;
    cr.setSourceRGBA(1, 1, 1, 0.26);
    cr.rectangle(x - w / 2, y - h / 2, w, h);
    cr.fill();
}

function drawControl(cr, item, x, y, vertical, settings, icons, fill) {
    switch (item.type) {
        case 'separator':
            drawSeparator(cr, x, y, vertical);
            break;
        case 'pill': {
            const left = x - item.length / 2;
            const top = y - BUTTON / 2;
            fillRounded(cr, left, top, item.length, BUTTON, 21, [1, 1, 1, fill.rest]);
            strokeRounded(cr, left, top, item.length, BUTTON, 21, GLASS_BORDER);
            icon(cr, icons.get(item.file), x - 22, y, 18, WHITE);
            text(cr, item.name, x + 12, y, WHITE, true);
            break;
        }
        case 'swatch':
            drawSwatch(cr, x, y, item.color, settings.color);
            break;
        case 'size':
            drawSize(cr, x, y, vertical, settings);
            break;
        default:
            if (item.checked) fillRounded(cr, x - 21, y - 21, 42, 42, 21, [1, 1, 1, fill.rest]);
            else if (item.step) {
                fillRounded(cr, x - STEP / 2, y - STEP / 2, STEP, STEP, STEP / 2, [1, 1, 1, fill.rest]);
                strokeRounded(cr, x - STEP / 2, y - STEP / 2, STEP, STEP, STEP / 2, [1, 1, 1, 0.26]);
            }
            icon(cr, icons.get(item.file), x, y, item.step ? 18 : 21, item.disabled ? DISABLED : WHITE);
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
        fillRounded(cr, x - d, y + 4 - d, width + 2 * d, height + 2 * d, 30 + d, [0, 0, 0, 0.018]);
    cr.save();
    rounded(cr, x, y, width, height, 30);
    cr.clip();
    backdrop(cr, sample);
    cr.setSourceRGBA(0, 0, 0, 1 - glassBrightness(settings.translucency));
    cr.paint();
    const tint = new Cairo.LinearGradient(x, y, x, y + height);
    tint.addColorStopRGBA(0, 1, 1, 1, 0.12);
    tint.addColorStopRGBA(1, 20 / 255, 10 / 255, 30 / 255, 0.12);
    cr.setSource(tint);
    cr.paint();
    cr.restore();
    rounded(cr, x + 0.5, y + 0.5, width - 1, height - 1, 30);
    cr.setSourceRGBA(1, 1, 1, 0.3);
    cr.setLineWidth(1);
    cr.stroke();

    const fill = buttonFill(settings.buttonOpacity);
    let cursor = PADDING;
    for (const item of items) {
        const center = cursor + item.length / 2;
        drawControl(
            cr,
            item,
            x + (vertical ? width / 2 : center),
            y + (vertical ? center : height / 2),
            vertical,
            settings,
            icons,
            fill,
        );
        cursor += item.length + SPACING;
    }
}

function drawPreview(cr, width, height, settings, icons) {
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
    const scale = Math.min(1, Math.max(1, width - 32) / groupWidth, Math.max(1, height - 32) / groupHeight);
    const tx = (width - groupWidth * scale) / 2;
    const ty = (height - groupHeight * scale) / 2;
    cr.translate(tx, ty);
    cr.scale(scale, scale);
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
    const icons = new Map(
        ICON_FILES.map((file) => [file, GdkPixbuf.Pixbuf.new_from_file_at_scale(`${iconDir}/${file}`, 84, 84, true)]),
    );
    const actor = new Gtk.DrawingArea({ hexpand: true });
    let settings = initial;
    actor.set_draw_func((_area, cr, width, height) => {
        drawPreview(cr, width, height, settings, icons);
    });
    const update = (value) => {
        settings = value;
        actor.set_content_height(settings.perpendicular ? 350 : 170);
        actor.queue_draw();
    };
    update(initial);
    return { actor, update };
}
