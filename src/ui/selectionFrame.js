import { handles, physicalRect } from '../core/geometry.js';
import { decorationRect } from './decorations.js';

/** Selection chrome: shade bands, frame, frame ring, eight handles and the dimensions label. */
export class SelectionFrame {
    constructor({ createActor, createLabel }) {
        this.shades = [0, 1, 2, 3].map(() => createActor({ style_class: 'mirx-shade' }));
        // St draws box-shadow as a filled copy of the box, which would darken the whole selection,
        // so the dark outer ring is its own 1 px bordered widget just outside the blue frame.
        this.ring = createActor({ style_class: 'mirx-frame-ring', visible: false });
        this.frame = createActor({ style_class: 'mirx-frame', visible: false });
        this.handleActors = [0, 1, 2, 3, 4, 5, 6, 7].map(() =>
            createActor({ style_class: 'mirx-handle', width: 10, height: 10, visible: false }),
        );
        this.dimensions = createLabel({ style_class: 'mirx-dimensions', visible: false });
        // Stacking order above the guides, bottom to top.
        this.actors = [this.ring, this.frame, ...this.handleActors, this.dimensions];
    }

    update(editor, width, height) {
        let rect = decorationRect(editor);
        if (rect && editor.monitor) {
            // Snap to the physical pixel grid so outline edges match the export crop and never sit mid-pixel.
            const scale = editor.monitor.scale ?? 1;
            const p = physicalRect(rect, scale);
            rect = { x: p.x / scale, y: p.y / scale, width: p.width / scale, height: p.height / scale };
        }
        const W = width,
            H = height;
        if (rect) {
            const { x, y, width: w, height: h } = rect;
            const bands = [
                [0, 0, W, y],
                [0, y + h, W, H - y - h],
                [0, y, x, h],
                [x + w, y, W - x - w, h],
            ];
            this.shades.forEach((shade, i) => {
                const [sx, sy, sw, sh] = bands[i];
                shade.set_position(sx, sy);
                shade.set_size(Math.max(0, sw), Math.max(0, sh));
                shade.show();
            });
            this.frame.set_position(x, y);
            this.frame.set_size(w, h);
            this.frame.show();
            this.ring.set_position(x - 1, y - 1);
            this.ring.set_size(w + 2, h + 2);
            this.ring.show();
        } else {
            this.shades[0].set_position(0, 0);
            this.shades[0].set_size(W, H);
            this.shades[0].show();
            this.shades.slice(1).forEach((shade) => {
                shade.hide();
            });
            this.frame.hide();
            this.ring.hide();
        }
        const selection = editor.selection;
        if (selection) {
            handles(selection).forEach(({ x, y }, i) => {
                this.handleActors[i].set_position(x - 5, y - 5);
                this.handleActors[i].show();
            });
        } else {
            this.handleActors.forEach((handle) => {
                handle.hide();
            });
        }
    }

    showDimensions(selection, monitor) {
        const physical = physicalRect(selection, monitor.scale);
        this.dimensions.text = `${physical.width} × ${physical.height}`;
        this.dimensions.show();
        const [, w] = this.dimensions.get_preferred_width(-1);
        const [, h] = this.dimensions.get_preferred_height(w);
        this.dimensions.set_position(
            Math.max(monitor.x, Math.min(selection.x, monitor.x + monitor.width - w)),
            Math.max(monitor.y, selection.y - h - 4),
        );
    }
}
