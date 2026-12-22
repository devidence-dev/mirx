import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { scaledStylesheet } from '../src/ui/toolbarScale.js';

test('toolbar size overrides scale lengths, keep borders and skip the rest of the stylesheet', () => {
    const css = scaledStylesheet(readFileSync('stylesheet.css', 'utf8'), 1.5, 'mirx-scale-150');
    assert.match(css, /\.mirx-scale-150 \.mirx-btn \{ width: 60px; height: 60px; border-radius: 1499px; \}/);
    assert.match(css, /\.mirx-scale-150\.mirx-toolbar \{ spacing: 15px; \}/);
    assert.match(css, /\.mirx-scale-150 \.mirx-btn-icon \{ icon-size: 32px; \}/);
    assert.match(css, /\.mirx-scale-150 \.mirx-glass \{ font-size: 1\.5em; \}/);
    assert.doesNotMatch(css, /border:|color|mirx-handle|mirx-tooltip/);
});
