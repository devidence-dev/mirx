import GdkPixbuf from 'gi://GdkPixbuf';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import St from 'gi://St';

// The glycin JPEG encoder behind gdk-pixbuf 2.44+ rejects RGBA, so drop the alpha channel first.
// The capture is opaque, so compositing over white changes no pixel.
function opaque(pixbuf) {
    if (!pixbuf.get_has_alpha()) return pixbuf;
    const width = pixbuf.get_width(),
        height = pixbuf.get_height();
    const rgb = GdkPixbuf.Pixbuf.new(GdkPixbuf.Colorspace.RGB, false, 8, width, height);
    rgb.fill(0xffffffff);
    pixbuf.composite(rgb, 0, 0, width, height, 0, 0, 1, 1, GdkPixbuf.InterpType.NEAREST, 255);
    return rgb;
}

function resolveFolder(folder) {
    if (folder === '~') return GLib.get_home_dir();
    if (folder.startsWith('~/')) return GLib.build_filenamev([GLib.get_home_dir(), folder.slice(2)]);
    return folder;
}

// Keep the callback-based bindings local instead of changing GNOME Shell's Gio prototypes.
function io(object, method, ...args) {
    return new Promise((resolve, reject) => {
        object[`${method}_async`](...args, GLib.PRIORITY_DEFAULT, null, (_source, result) => {
            try {
                resolve(object[`${method}_finish`](result));
            } catch (error) {
                reject(error);
            }
        });
    });
}

async function makeDirectory(dir) {
    try {
        await io(dir, 'make_directory');
    } catch (error) {
        if (error.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.EXISTS)) return;
        if (!error.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND)) throw error;
        const parent = dir.get_parent();
        if (!parent) throw error;
        await makeDirectory(parent);
        // Another save may create this directory while we await its parent.
        try {
            await io(dir, 'make_directory');
        } catch (retryError) {
            if (!retryError.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.EXISTS)) throw retryError;
        }
    }
}

async function ensureDirectory(directory) {
    if (!GLib.path_is_absolute(directory)) throw new Error('The folder must be an absolute path or start with ~/');
    const dir = Gio.File.new_for_path(directory);
    await makeDirectory(dir);
    return dir;
}

// Creates the first free Screenshot_<timestamp>[-n].<extension>; an existing file bumps the suffix.
async function createUniqueFile(dir, timestamp, extension, isCancelled) {
    let n = 0;
    while (!isCancelled()) {
        const suffix = n ? `-${n}` : '';
        const file = dir.get_child(`Screenshot_${timestamp}${suffix}.${extension}`);
        try {
            return { file, stream: await io(file, 'create', Gio.FileCreateFlags.NONE) };
        } catch (error) {
            if (!error.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.EXISTS)) throw error;
        }
        n++;
    }
    return null;
}

async function discardFile(file, stream) {
    try {
        await io(stream, 'close');
    } catch (_) {
        /* preserve original error */
    }
    try {
        await io(file, 'delete');
    } catch (_) {
        /* preserve original error */
    }
}

function saveJpeg(pixbuf, stream) {
    return new Promise((resolve, reject) => {
        opaque(pixbuf).save_to_streamv_async(stream, 'jpeg', [], [], null, (_source, result) => {
            try {
                resolve(GdkPixbuf.Pixbuf.save_to_stream_finish(result));
            } catch (error) {
                reject(error);
            }
        });
    });
}

export class ImageOutput {
    constructor({ notify = () => {}, perfLog = () => false } = {}) {
        this._notify = notify;
        this._perfLog = perfLog;
    }

    _time(phase, details = '') {
        if (!this._perfLog()) return () => {};
        const start = GLib.get_monotonic_time();
        return () => {
            const elapsed = (GLib.get_monotonic_time() - start) / 1000;
            const suffix = details ? ` ${details}` : '';
            console.debug(`mirx-perf ${phase} ms=${elapsed}${suffix}`);
        };
    }

    async render() {
        throw new Error('render() must be implemented by a subclass');
    }

    async copy(snapshot, selection, monitor, operation = {}) {
        const { isCancelled = () => false } = operation;
        const { pngBytes } = await this.render(snapshot, selection, monitor, operation);
        if (isCancelled()) return;
        const delivered = this._time('export-clipboard');
        St.Clipboard.get_default().set_content(St.ClipboardType.CLIPBOARD, 'image/png', pngBytes);
        delivered();
        operation.onComplete?.();
        this._notify('Capture copied', 'The image was copied to the clipboard.');
    }

    async save(snapshot, selection, monitor, { folder, format = 'PNG' }, operation = {}) {
        const { isCancelled = () => false } = operation;
        // Validate the folder before rendering: render() may close the overlay, and a configuration
        // error must still leave the session open so the user can retry.
        const prepared = this._time('export-file-prepare');
        const dir = await ensureDirectory(resolveFolder(folder));
        const jpeg = ['jpg', 'jpeg'].includes(format.toLowerCase());
        const extension = jpeg ? 'jpg' : 'png';
        const timestamp = snapshot.capturedAt ?? GLib.DateTime.new_now_local().format('%Y-%m-%d_%H-%M-%S');
        const reserved = await createUniqueFile(dir, timestamp, extension, isCancelled);
        prepared();
        if (!reserved) return null;
        const { file, stream } = reserved;
        try {
            // The overlay may have been destroyed while the directory or file was being created.
            if (isCancelled()) {
                await discardFile(file, stream);
                return null;
            }
            const { pixbuf, pngBytes } = await this.render(snapshot, selection, monitor, operation);
            if (isCancelled()) {
                await discardFile(file, stream);
                return null;
            }
            const written = this._time(jpeg ? 'export-jpeg-and-write' : 'export-png-write');
            if (jpeg) await saveJpeg(pixbuf, stream);
            else {
                // The input stream owns GBytes for the full asynchronous transfer.
                const source = Gio.MemoryInputStream.new_from_bytes(pngBytes);
                await io(stream, 'splice', source, Gio.OutputStreamSpliceFlags.CLOSE_SOURCE);
            }
            await io(stream, 'close');
            written();
        } catch (error) {
            await discardFile(file, stream);
            throw error;
        }
        operation.onComplete?.();
        const path = file.get_path();
        this._notify('Capture saved', path);
        return path;
    }
}
