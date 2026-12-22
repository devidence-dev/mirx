import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { COLORS } from '../src/core/palette.js';
import {
    BUTTON_FILL_DELTAS,
    BUTTON_SIZE,
    CORNER_RADIUS,
    DEFAULT_BUTTON_OPACITY,
    GLASS_TINT,
    ICON_SIZE,
    SIZE_CHIP,
    SIZE_CHIP_FILL_ALPHA,
    SMALL_ICON_SIZE,
    STEP_SIZE,
    SWATCH_BLACK_RING,
    WHITE_ALPHAS,
    WHITE_BORDER_ALPHA,
} from '../src/ui/tokens.js';
import { buttonFill } from '../src/ui/toolbarModel.js';

const css = readFileSync('stylesheet.css', 'utf8');
function rule(name) {
    const match = css.match(new RegExp(`\\.${name}\\s*\\{([^}]*)\\}`));
    assert.ok(match, `missing ${name}`);
    return match[1];
}
function px(body, prop) {
    const clean = body.replace(/\/\*[\s\S]*?\*\//g, '');
    const match = clean.match(new RegExp(`(?:^|;)\\s*${prop}:\\s*([0-9.]+)px`));
    assert.ok(match, `missing ${prop}`);
    return Number(match[1]);
}
function borderWidth(body) {
    const match = body.match(/border:\s*([0-9.]+)px\s+solid/);
    assert.ok(match, 'missing border');
    return Number(match[1]);
}
function whiteAlpha(body, prop = 'background-color') {
    const match = body.match(new RegExp(`${prop}:\\s*rgba\\(255,\\s*255,\\s*255,\\s*([0-9.]+)\\)`));
    assert.ok(match, `missing white rgba for ${prop}`);
    return Number(match[1]);
}
test('glass toolbar rules use Shell-compatible properties and rounded controls', () => {
    for (const name of [
        'mirx-toolbar',
        'mirx-glass-shadow',
        'mirx-glass',
        'mirx-btn',
        'mirx-separator',
        'mirx-copy',
        'mirx-size',
        'mirx-swatch',
        'mirx-dot',
        'mirx-tooltip',
    ])
        rule(name);
    assert.doesNotMatch(css, /var\(|--|calc\(|linear-gradient\(|backdrop-filter|hsl\(|#[0-9a-f]{8}\b|\{[^}]*\{/i);
    for (const match of css.matchAll(/box-shadow:\s*([^;]+);/g)) {
        assert.doesNotMatch(match[1].replace(/rgba?\([^)]*\)/g, ''), /,/);
    }
    for (const name of ['mirx-glass', 'mirx-glass-shadow']) assert.match(rule(name), /border-radius:\s*30px/);
    for (const name of ['mirx-btn', 'mirx-copy', 'mirx-swatch', 'mirx-dot'])
        assert.match(rule(name), /border-radius:\s*999px/);
    for (const state of ['hover', 'active', 'focus', 'insensitive']) rule(`mirx-btn:${state}`);
    // St adds 1 px on either side, giving 42 px outer buttons and a 42 px pill.
    assert.match(rule('mirx-btn'), /width:\s*40px;\s*height:\s*40px/);
    assert.match(rule('mirx-copy'), /height:\s*40px/);
    assert.match(rule('mirx-step'), /width:\s*30px;\s*height:\s*30px/);
    assert.match(rule('mirx-swatch'), /width:\s*30px;\s*height:\s*30px/);
});

test('swatch dot gradients end at the seven MIRX annotation colours', () => {
    for (const [color, label] of COLORS) {
        const name = label.toLowerCase();
        const dot = rule(`mirx-dot-${name}`);
        assert.match(dot, new RegExp(`background-gradient-end:\\s*${color}`, 'i'));
        const start = dot.match(/background-gradient-start:\s*(#[0-9a-f]{6})\b/i);
        assert.ok(start, `missing #rrggbb background-gradient-start on mirx-dot-${name}`);
        if (color.toLowerCase() !== '#ffffff') {
            assert.notEqual(
                start[1].toLowerCase(),
                color.toLowerCase(),
                `mirx-dot-${name} gradient start should differ from end`,
            );
        }
        rule(`mirx-swatch-${name}:checked`);
    }
});

test('frame and handle dimensions', () => {
    assert.match(rule('mirx-frame'), /border:\s*2px solid rgb\(51, 166, 255\)/);
    // St renders box-shadow as a filled box: on the frame it darkened the whole selection.
    assert.doesNotMatch(rule('mirx-frame'), /box-shadow:/);
    assert.match(rule('mirx-frame-ring'), /border:\s*1px solid rgba\(0, 0, 0, 0\.45\)/);
    assert.doesNotMatch(rule('mirx-frame-ring'), /background|box-shadow/);
    assert.match(rule('mirx-handle'), /width:\s*10px/);
    assert.match(rule('mirx-handle'), /height:\s*10px/);
    assert.match(rule('mirx-handle'), /border-radius:\s*5px/);
});

test('active tool and primary pill use light glass styling with white foreground and border', () => {
    assert.match(rule('mirx-btn'), /border:\s*1px solid transparent/);
    const checked = rule('mirx-tool:checked');
    assert.match(checked, /background-color:\s*rgba\(255, 255, 255, 0\.28\)/);
    assert.doesNotMatch(checked, /background-color:\s*#ffffff/i);
    assert.match(checked, /color:\s*#ffffff/i);
    assert.match(checked, /border:\s*1px solid rgba\(255, 255, 255, 0\.35\)/);
    assert.doesNotMatch(checked, /box-shadow:/);
    assert.match(rule('mirx-tool:checked:hover'), /background-color:\s*rgba\(255, 255, 255, 0\.36\)/);
    assert.match(rule('mirx-tool:checked:focus'), /box-shadow:\s*inset 0 0 0 2px rgba\(255, 255, 255, 0\.85\)/);

    const copy = rule('mirx-copy');
    assert.match(copy, /background-color:\s*rgba\(255, 255, 255, 0\.28\)/);
    assert.doesNotMatch(copy, /background-color:\s*#ffffff/i);
    assert.match(copy, /color:\s*#ffffff/i);
    assert.match(copy, /border:\s*1px solid rgba\(255, 255, 255, 0\.35\)/);
    assert.match(rule('mirx-copy:hover'), /background-color:\s*rgba\(255, 255, 255, 0\.36\)/);
    assert.match(rule('mirx-copy:active'), /background-color:\s*rgba\(255, 255, 255, 0\.20?\)/);
    assert.match(rule('mirx-copy:focus'), /box-shadow:\s*inset 0 0 0 2px rgba\(255, 255, 255, 0\.85\)/);
});

test('vertical glass separators turn across the bar and the width indicator becomes a narrow stacked chip', () => {
    assert.match(rule('mirx-glass-vertical'), /padding:\s*10px 8px/);
    assert.match(rule('mirx-separator-vertical'), /width:\s*24px;\s*height:\s*1px/);
    assert.match(rule('mirx-size-vertical'), /width:\s*40px;\s*height:\s*80px/);
    assert.match(rule('mirx-size-label-vertical'), /min-width:\s*0/);
});

test('stylesheet critical literals match JS design tokens', () => {
    assert.equal(px(rule('mirx-glass'), 'border-radius'), CORNER_RADIUS);

    const btn = rule('mirx-btn');
    const btnBorder = borderWidth(btn);
    assert.equal(px(btn, 'width') + 2 * btnBorder, BUTTON_SIZE);
    assert.equal(px(btn, 'height') + 2 * btnBorder, BUTTON_SIZE);
    assert.equal(px(rule('mirx-btn-icon'), 'icon-size'), ICON_SIZE);

    const step = rule('mirx-step');
    const stepBorder = borderWidth(step);
    assert.equal(px(step, 'width') + 2 * stepBorder, STEP_SIZE);
    assert.equal(px(step, 'height') + 2 * stepBorder, STEP_SIZE);
    assert.equal(px(rule('mirx-step \\.mirx-btn-icon'), 'icon-size'), SMALL_ICON_SIZE);
    assert.equal(px(rule('mirx-pill-icon'), 'icon-size'), SMALL_ICON_SIZE);

    for (const selector of ['mirx-tool:checked', 'mirx-copy']) {
        const match = rule(selector).match(/border:\s*1px solid rgba\(255, 255, 255, ([0-9.]+)\)/);
        assert.ok(match, `missing border rgba on ${selector}`);
        assert.equal(Number(match[1]), WHITE_BORDER_ALPHA);
    }
    assert.equal(whiteAlpha(rule('mirx-swatch:hover'), 'border-color'), WHITE_BORDER_ALPHA);

    const fill = buttonFill(DEFAULT_BUTTON_OPACITY);
    assert.equal(whiteAlpha(rule('mirx-copy')), Number(fill.rest.toFixed(4)));
    assert.equal(whiteAlpha(rule('mirx-copy:hover')), Number(fill.hover.toFixed(4)));
    assert.equal(whiteAlpha(rule('mirx-copy:active')), Number(fill.copyPressed.toFixed(4)));

    const checkedRest = whiteAlpha(rule('mirx-tool:checked'));
    const checkedHover = whiteAlpha(rule('mirx-tool:checked:hover'));
    assert.ok(Math.abs(checkedHover - checkedRest - BUTTON_FILL_DELTAS.hover) < 1e-9);

    const stepHover = whiteAlpha(rule('mirx-step:hover'));
    const toggleChecked = whiteAlpha(rule('mirx-toggle:checked'));
    assert.ok(stepHover > 0 && stepHover <= 1);
    assert.ok(toggleChecked > 0 && toggleChecked <= 1);

    assert.match(rule('mirx-swatch-black:checked'), new RegExp(`border-color:\\s*${SWATCH_BLACK_RING}\\b`, 'i'));
    const glassTint = `rgba(${GLASS_TINT.r}, ${GLASS_TINT.g}, ${GLASS_TINT.b}, ${GLASS_TINT.a})`;
    assert.ok(rule('mirx-glass').includes(glassTint), `missing ${glassTint} in .mirx-glass`);
});

test('every white rgba alpha in stylesheet belongs to the closed WHITE_ALPHAS scale', () => {
    const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const allowed = new Set(
        [...Object.values(WHITE_ALPHAS), ...Object.values(buttonFill(DEFAULT_BUTTON_OPACITY))].map((v) =>
            Number(v.toFixed(4)),
        ),
    );
    const matches = [...clean.matchAll(/rgba\(\s*255\s*,\s*255\s*,\s*255\s*,\s*([0-9.]+)\s*\)/gi)];
    assert.ok(matches.length > 0, 'expected at least one white rgba literal');
    for (const match of matches) {
        const value = Number(Number(match[1]).toFixed(4));
        assert.ok(allowed.has(value), `unlisted white rgba alpha ${match[1]} in stylesheet.css`);
    }
});

test('size chip dimensions and fill alpha match tokens', () => {
    const size = rule('mirx-size');
    assert.equal(px(size, 'width'), SIZE_CHIP.width);
    assert.equal(px(size, 'height'), SIZE_CHIP.height);
    assert.match(size, new RegExp(`background-color:\\s*rgba\\(0,\\s*0,\\s*0,\\s*${SIZE_CHIP_FILL_ALPHA}\\)`));

    const vertical = rule('mirx-size-vertical');
    assert.equal(px(vertical, 'width'), SIZE_CHIP.verticalWidth);
    assert.equal(px(vertical, 'height'), SIZE_CHIP.verticalHeight);
});

test('toolbar focus rules all share WHITE_ALPHAS.focusRing and never use #ffffff', () => {
    const focusAlpha = `rgba(255, 255, 255, ${WHITE_ALPHAS.focusRing})`;
    for (const selector of ['mirx-btn:focus', 'mirx-tool:checked:focus', 'mirx-copy:focus']) {
        assert.match(
            rule(selector),
            new RegExp(`box-shadow:\\s*inset 0 0 0 2px ${focusAlpha.replace(/[()]/g, '\\$&')}`),
        );
    }
    for (const selector of ['mirx-step:focus', 'mirx-swatch:focus']) {
        assert.match(rule(selector), new RegExp(`border-color:\\s*${focusAlpha.replace(/[()]/g, '\\$&')}`));
    }
    for (const match of css.matchAll(/:focus\s*\{([^}]*)\}/g)) {
        assert.doesNotMatch(match[1], /#ffffff\b/i);
    }
});
