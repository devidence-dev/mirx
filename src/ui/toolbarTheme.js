import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';
import { scaledStylesheet } from './toolbarScale.js';

let loaded = null; // { file, scope } of the size overrides loaded into the Shell theme

// The theme object is replaced on every Main.loadTheme(), so it is never cached.
const currentTheme = () => St.ThemeContext.get_for_stage(global.stage).get_theme();

function isLoaded(theme, file) {
    return theme.get_custom_stylesheets().some((other) => other?.equal(file));
}

/** Loads the size overrides into the current Shell theme, unless this scope is already loaded there. */
export function applyToolbarScale(iconDir, factor, scope) {
    const theme = currentTheme();
    if (loaded?.scope !== scope) {
        unloadToolbarScale();
        const source = Gio.File.new_for_path(iconDir).get_parent().get_parent().get_child('stylesheet.css');
        const css = new TextDecoder().decode(source.load_contents(null)[1]);
        const file = Gio.File.new_for_path(`${GLib.get_user_runtime_dir()}/${scope}.css`);
        file.replace_contents(
            new TextEncoder().encode(scaledStylesheet(css, factor, scope)),
            null,
            false,
            Gio.FileCreateFlags.REPLACE_DESTINATION,
            null,
        );
        loaded = { file, scope };
    }
    if (!isLoaded(theme, loaded.file)) theme.load_stylesheet(loaded.file);
}

/** Removes the size overrides from the current Shell theme; safe when nothing is loaded. */
export function unloadToolbarScale() {
    if (!loaded) return;
    const theme = currentTheme();
    if (isLoaded(theme, loaded.file)) theme.unload_stylesheet(loaded.file);
    loaded = null;
}
