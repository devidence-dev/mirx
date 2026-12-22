import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import test from 'node:test';

// Tests inject names by hand, so this checks the real import graph: every relative named import must exist in its target.
const ROOT = join(import.meta.dirname, '..');
const entries = [
    'extension.js',
    'prefs.js',
    ...readdirSync(join(ROOT, 'src'), { recursive: true })
        .filter((name) => name.endsWith('.js'))
        .map((name) => join('src', name)),
];

function exportedNames(source) {
    const names = new Set();
    for (const [, name] of source.matchAll(/^export\s+(?:async\s+)?(?:function\*?|class|const|let|var)\s+([\w$]+)/gm))
        names.add(name);
    if (/^export\s+default\b/m.test(source)) names.add('default');
    for (const [, list] of source.matchAll(/^export\s*\{([^}]*)\}/gm)) {
        for (const item of list
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)) {
            names.add(item.split(/\s+as\s+/).pop());
        }
    }
    return names;
}

function namedImports(source) {
    return [...source.matchAll(/import\s+(?:[\w$]+\s*,\s*)?\{([^}]*)\}\s*from\s*['"](\.{1,2}\/[^'"]+)['"]/g)].flatMap(
        ([, list, specifier]) =>
            list
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
                .map((item) => ({ name: item.split(/\s+as\s+/)[0], specifier })),
    );
}

test('every relative named import exists in its target and the target exports it', () => {
    const problems = [];
    let checked = 0;
    for (const entry of entries) {
        const source = readFileSync(join(ROOT, entry), 'utf8');
        for (const { name, specifier } of namedImports(source)) {
            checked++;
            const target = resolve(dirname(join(ROOT, entry)), specifier);
            const where = `${entry} imports '${name}' from '${specifier}'`;
            if (!existsSync(target)) {
                problems.push(`${where}: target file missing`);
                continue;
            }
            if (!exportedNames(readFileSync(target, 'utf8')).has(name))
                problems.push(`${where}: '${relative(ROOT, target)}' does not export it`);
        }
    }
    assert.ok(checked > 50, `only ${checked} imports found; the parser may be broken`);
    assert.deepEqual(problems, []);
});

test('export parsing understands function, class, const, export lists with as, and re-exports', () => {
    const source = [
        'export function a() {}',
        'export async function b() {}',
        'export const c = 1;',
        'export class D {}',
        'export default class E {}',
        'const f = 1;',
        'export {',
        '    f as g,',
        '    h,',
        '};',
        "export { i } from './x.js';",
    ].join('\n');
    assert.deepEqual([...exportedNames(source)].sort(), ['D', 'a', 'b', 'c', 'default', 'g', 'h', 'i']);
});

test('import parsing reads multi-line and aliased named imports', () => {
    const source =
        "import Gio from 'gi://Gio';\nimport {\n    a,\n    b as c,\n} from './x.js';\nimport { d } from '../y.js';";
    assert.deepEqual(namedImports(source), [
        { name: 'a', specifier: './x.js' },
        { name: 'b', specifier: './x.js' },
        { name: 'd', specifier: '../y.js' },
    ]);
});
