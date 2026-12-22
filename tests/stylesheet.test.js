import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const css = readFileSync('stylesheet.css', 'utf8');
function rule(name) {
    const match = css.match(new RegExp(`\\.${name}\\s*\\{([^}]*)\\}`));
    assert.ok(match, `missing ${name}`);
    return match[1];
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
    const palette = {
        red: '#ff0000',
        yellow: '#ffcc00',
        green: '#00cc66',
        blue: '#0088ff',
        violet: '#cc55ff',
        white: '#ffffff',
        black: '#000000',
    };
    for (const [name, color] of Object.entries(palette)) {
        assert.match(rule(`mirx-dot-${name}`), new RegExp(`background-gradient-end:\\s*${color}`));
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
    assert.match(checked, /background-color:\s*rgba\(255, 255, 255, 0\.30?\)/);
    assert.doesNotMatch(checked, /background-color:\s*#ffffff/i);
    assert.match(checked, /color:\s*#ffffff/i);
    assert.match(checked, /border:\s*1px solid rgba\(255, 255, 255, 0\.35\)/);
    assert.doesNotMatch(checked, /box-shadow:/);
    assert.match(rule('mirx-tool:checked:hover'), /background-color:\s*rgba\(255, 255, 255, 0\.38\)/);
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
    assert.match(rule('mirx-size-vertical'), /width:\s*46px;\s*height:\s*80px/);
    assert.match(rule('mirx-size-label-vertical'), /min-width:\s*0/);
});
