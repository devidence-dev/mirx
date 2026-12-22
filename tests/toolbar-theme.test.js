import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { scaledStylesheet } from '../src/ui/toolbarScale.js';

const source = readFileSync('src/ui/toolbarTheme.js', 'utf8')
    .replace(/^import .*;\n/gm, '')
    .replace(/^export /gm, '');

const stylesheet = readFileSync('stylesheet.css');

class FakeFile {
    constructor(path) {
        this.path = path;
    }
    load_contents() {
        return [true, stylesheet];
    }
    replace_contents() {}
    equal(other) {
        return other.path === this.path;
    }
    get_parent() {
        return new FakeFile(this.path.slice(0, this.path.lastIndexOf('/')));
    }
    get_child(name) {
        return new FakeFile(`${this.path}/${name}`);
    }
}

class FakeTheme {
    constructor(sheets = []) {
        this.sheets = [...sheets];
    }
    load_stylesheet(file) {
        this.sheets.push(file);
    }
    unload_stylesheet(file) {
        const index = this.sheets.findIndex((sheet) => sheet?.equal(file));
        if (index !== -1) this.sheets.splice(index, 1);
    }
    get_custom_stylesheets() {
        return [...this.sheets];
    }
}

function fixture() {
    let theme = new FakeTheme();
    const context = {
        TextDecoder,
        TextEncoder,
        global: { stage: {} },
        St: { ThemeContext: { get_for_stage: () => ({ get_theme: () => theme }) } },
        Gio: {
            File: { new_for_path: (path) => new FakeFile(path) },
            FileCreateFlags: { REPLACE_DESTINATION: 1 },
        },
        GLib: { get_user_runtime_dir: () => '/run/user/1000' },
        scaledStylesheet,
    };
    vm.runInNewContext(
        `${source}\nthis.applyToolbarScale = applyToolbarScale;\nthis.unloadToolbarScale = unloadToolbarScale;`,
        context,
    );
    return {
        apply: (scope) => context.applyToolbarScale('/ext/icons/hicolor', 1.5, scope),
        unload: () => context.unloadToolbarScale(),
        theme: () => theme,
        // Simulates Main.loadTheme(): a new theme object that copies the previous custom stylesheets.
        reload: () => {
            theme = new FakeTheme(theme.get_custom_stylesheets());
        },
        // Simulates the Shell theme with no overrides at all.
        fresh: () => {
            theme = new FakeTheme();
        },
        count: () => theme.get_custom_stylesheets().filter(Boolean).length,
        paths: () => theme.get_custom_stylesheets().map((sheet) => sheet?.path),
    };
}

test('same scope loads the overrides once into the current theme', () => {
    const t = fixture();
    t.apply('mirx-scale-150');
    t.apply('mirx-scale-150');
    t.apply('mirx-scale-150');
    assert.equal(t.count(), 1);
    assert.deepEqual(t.paths(), ['/run/user/1000/mirx-scale-150.css']);
});

test('after a theme reload the next apply keeps one copy and unload leaves none', () => {
    const t = fixture();
    t.apply('mirx-scale-150');
    t.reload();
    assert.equal(t.count(), 1);
    t.apply('mirx-scale-150');
    assert.equal(t.count(), 1);
    t.unload();
    assert.equal(t.count(), 0);
});

test('a theme reload with the overrides missing loads them again', () => {
    const t = fixture();
    t.apply('mirx-scale-150');
    t.fresh();
    t.apply('mirx-scale-150');
    assert.equal(t.count(), 1);
});

test('changing scope leaves only the new overrides in the theme', () => {
    const t = fixture();
    t.apply('mirx-scale-150');
    t.reload();
    t.apply('mirx-scale-200');
    assert.deepEqual(t.paths(), ['/run/user/1000/mirx-scale-200.css']);
    t.unload();
    assert.equal(t.count(), 0);
});

test('unload is safe when nothing is loaded', () => {
    const t = fixture();
    t.unload();
    assert.equal(t.count(), 0);
});

test('null entries in the theme list are ignored', () => {
    const t = fixture();
    t.apply('mirx-scale-150');
    t.theme().sheets.unshift(null);
    t.apply('mirx-scale-150');
    assert.equal(t.count(), 1);
    t.unload();
    assert.deepEqual(t.theme().get_custom_stylesheets(), [null]);
});
