// The toolbar is resized through its CSS lengths: an actor transform would resample text and icons.
const SIZED = /^(width|height|min-width|min-height|padding|margin|spacing|icon-size|border-radius)$/;

/** Returns override rules for the px lengths of the toolbar rules, scoped under `.scope`. */
export function scaledStylesheet(css, factor, scope) {
    const rules = [`.${scope} .mirx-glass { font-size: ${factor}em; }`];
    for (const [, selectors, body] of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^}]*)\}/g)) {
        const list = selectors.split(',').map((selector) => selector.trim());
        if (!list.every((s) => /^\.mirx-(toolbar|glass|btn|step|separator|copy|pill|size|swatch|dot)/.test(s)))
            continue;
        const sized = body
            .split(';')
            .map((declaration) => declaration.split(':').map((part) => part.trim()))
            .filter(([property, value]) => SIZED.test(property) && value.includes('px'))
            .map(([property, value]) => {
                const scaled = value.replace(/([\d.]+)px/g, (_, n) => `${Math.round(n * factor)}px`);
                return `${property}: ${scaled};`;
            });
        if (!sized.length) continue;
        const scoped = list.map((s) => (s === '.mirx-toolbar' ? `.${scope}${s}` : `.${scope} ${s}`));
        rules.push(`${scoped.join(', ')} { ${sized.join(' ')} }`);
    }
    return rules.join('\n');
}
