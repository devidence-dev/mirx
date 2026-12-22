// The toolbar is resized through its CSS lengths: an actor transform would resample text and icons.
const SIZED = /^(width|height|min-width|min-height|padding|margin|spacing|icon-size|border-radius)$/;

/** Returns override rules for the px lengths of the toolbar rules, scoped under `.scope`. */
export function scaledStylesheet(css, factor, scope) {
    const rules = [`.${scope} .mirx-glass { font-size: ${factor}em; }`];
    // Plain splits and a backtracking-free comment pattern: the stylesheet has no nested blocks.
    for (const block of css.replace(/\/\*[^*]*\*+(?:[^/*][^*]*\*+)*\//g, '').split('}')) {
        const [selectors, body] = block.split('{');
        if (body === undefined) continue;
        const list = selectors.split(',').map((selector) => selector.trim());
        if (!list.every((s) => /^\.mirx-(toolbar|glass|btn|step|separator|copy|pill|size|swatch|dot)/.test(s)))
            continue;
        const sized = body
            .split(';')
            .map((declaration) => declaration.split(':').map((part) => part.trim()))
            .filter(([property, value]) => SIZED.test(property) && value.includes('px'))
            .map(([property, value]) => {
                const scaled = value
                    .split(' ')
                    .map((token) => (token.endsWith('px') ? `${Math.round(token.slice(0, -2) * factor)}px` : token))
                    .join(' ');
                return `${property}: ${scaled};`;
            });
        if (!sized.length) continue;
        const scoped = list.map((s) => (s === '.mirx-toolbar' ? `.${scope}${s}` : `.${scope} ${s}`));
        rules.push(`${scoped.join(', ')} { ${sized.join(' ')} }`);
    }
    return rules.join('\n');
}
