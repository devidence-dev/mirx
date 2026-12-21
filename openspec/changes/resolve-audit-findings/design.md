# Design

## Context

The editor owns logical geometry and annotations, the overlay translates pointer events and presents them, and CaptureSession coordinates the platform output. Existing tests use model and injected adapter boundaries. The audit found independent click-target decisions, geometry derived directly from a resize pointer instead of displacement, and file operations performed on the Shell event loop.

## Decisions

- Use a shared half-open monitor lookup for model and presentation. For pointer feedback and editing, reuse the same hit target and preserve existing control/handle priority. Test arrow tip wings using shared render geometry, evaluate ellipse outline proximity, and clip annotation body hits to the selection. Preserve handle offset by applying gesture displacement to the original handle position. Area tools require positive width and height, including at resize.
- Keep annotation records as primitive fields and preserve undo/redo isolation using per-edit changes and their order. This avoids retaining independent copies of every annotation after each edit. No-op gestures do not clear redo history. Marker labels continue to derive from current array order.
- A copy sequence must outlive a CaptureSession instance within an extension lifecycle. CaptureSession keeps its existing generation guard for view ownership and allows captured output to finish in the background. A superseded copy never writes to the clipboard.
- Keep unique file reservation prior to GPU paint so preparation errors can leave the editor open. Use asynchronous Gio filesystem and GdkPixbuf encoding operations. Allow cancellation while preparation waits. Recheck cancellation after preparation and before synchronous GPU paint, and release/delete the reserved file on cancellation or failure. Keep the existing compositor PNG and reuse it for PNG delivery. JPEG uses the pixbuf already returned by the compositor. The GPU paint and readback remain synchronous where their existing API requires it.
- Use selected annotation state for the gradient control when supported. Explicit toolbar edits still update the shared preference. Selection and history operations do not write preferences.

## Verification

Use the ordinary editor input paths and existing adapter doubles to cover the audit cases, then run full Node, lint, schema and packaging checks. Graphical capture accuracy, actual responsiveness of the GNOME 50 Shell event loop with slow storage, and mixed-scale monitor appearances need a GNOME Shell 50 / Wayland session. Record those checks as pending if the environment lacks the session. Review platform API signatures using available declarations or official API references.

The async method argument order and completion APIs were reviewed against Gio's [directory creation](https://docs.gtk.org/gio/method.File.make_directory_async.html), [exclusive file creation](https://docs.gtk.org/gio/method.File.create_async.html), [stream transfer](https://docs.gtk.org/gio/method.OutputStream.splice_async.html), [stream close](https://docs.gtk.org/gio/method.OutputStream.close_async.html) and [file deletion](https://docs.gtk.org/gio/method.File.delete_async.html), and GdkPixbuf's [asynchronous save](https://docs.gtk.org/gdk-pixbuf/method.Pixbuf.save_to_streamv_async.html) and [static finish function](https://docs.gtk.org/gdk-pixbuf/type_func.Pixbuf.save_to_stream_finish.html). The PNG transfer holds the compositor bytes through a [memory input stream](https://docs.gtk.org/gio/ctor.MemoryInputStream.new_from_bytes.html). Direct target-runtime execution remains a graphical integration check.
