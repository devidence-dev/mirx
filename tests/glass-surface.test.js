import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/ui/glassSurface.js', import.meta.url), 'utf8')
    .replace(/^import .*;\n/gm, '')
    .replaceAll('export ', '');
const { backdropTransform } = vm.runInNewContext(`${source}\n({ backdropTransform });`, {
    GObject: { registerClass: (_metadata, klass) => klass },
    Clutter: { Actor: class {} },
    Shell: { GLSLEffect: class {} },
    St: { Widget: class {} },
});

test('backdrop aligns the capture with the surface at natural and reduced scale', () => {
    for (const scale of [1, 0.5]) {
        const pad = 60;
        const transform = backdropTransform(100, 200, 10, 20, scale, pad);
        assert.equal(transform.scale, 1 / scale);
        assert.equal(100 + (transform.x - pad) * scale, 10);
        assert.equal(200 + (transform.y - pad) * scale, 20);
    }
});
