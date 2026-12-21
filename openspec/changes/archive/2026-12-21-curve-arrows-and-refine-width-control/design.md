# Design

## Context

See `proposal.md` and the capability deltas for the behavior contract. `Editor` stores annotations as flat records, commits edits through `CommandHistory`, and supplies one hit target to input and cursor feedback. `arrowPoints`, `arrowBounds`, `arrowUniforms` and the arrow fragment shader currently describe three round-capped straight segments. Both on-screen and exported annotations use the same GPU actors. `DecorationActors` draws the two arrow endpoint handles separately from image content.

The capture toolbar's existing `−  N px  +` width control remains unchanged and out of scope for this change. The existing audit change has already introduced compact history and shared hit targets; use those boundaries without changing its pending verification task.

## Goals / Non-Goals

- Keep a single arrow tool and keep the existing `−  N px  +` width control unchanged.
- Represent curvature with one scalar and reuse the existing renderer, selection clipping and history machinery.
- Keep the editor independent of Shell actors, and keep all rendering and editing local. General path editing, toolbar/width control changes, settings schema changes and additional gesture modes are outside this design.

## Decisions

### A midpoint-constrained quadratic Bézier

Store an optional signed bend distance in logical stage pixels on arrow records. A missing or zero value denotes the existing straight arrow. If the endpoints are `A` and `B`, use their midpoint `M`, unit normal `N` to the chord, and control point `M + 2 * bend * N`. The actual midpoint of the curve is `M + bend * N`, so the visible handle sits on the shaft. Project the drag displacement onto `N`, preserving the initial grab offset. Snap a small near-zero band to zero for easy straightening. Translating the endpoints translates the whole curve, and dragging either endpoint keeps the signed bend distance relative to the new chord. Reject coincident endpoints.

A distinct tool or a three-click path would add a drawing mode to memorize. A free-positioned Bézier point would require more elaborate handle semantics and can produce loops or cusps. The constrained quadratic keeps a single predictable bend and its projection along the chord is monotonic, which preserves the existing tail-to-tip gradient axis.

Extend shared geometry with the curve midpoint, tangent at the tip, curve bounds and distance-to-shaft operations. Compute bounds from the actual quadratic extrema in both stage axes, both head wings and padding for stroke and antialiasing. Select the nearest overlapping arrow handle with stable endpoint precedence for ties. Keep the bend hint and handle in the non-exported decoration layer, using model hit targets for hover so the decorations do not intercept input.

### One GPU arrow actor

Extend `arrowUniforms` and the existing arrow shader to describe a curve. Compute shaft distance in chord-local coordinates from the quadratic, evaluating all stationary points of squared distance within the parameter interval and the endpoints. Use the same geometry and distance calculation for CPU hit testing and GPU coverage. A bounded solver on normalized coordinates can avoid overflow and handle near-zero bend reliably. Retain the current segment-distance branch at zero bend and the current union with the two round-capped arrowhead wings, oriented by the tip tangent. This avoids tessellation seams, shader recreation during motion and an additional actor per curve segment. Keep the existing physical-pixel antialiasing and gradient uniforms; expand the actor bounds for the curve.

## Risks / Trade-offs

- The curve can extend outside the endpoint rectangle. Compute true shaft extrema and include wings and stroke padding in the existing bounds and use the shared selection clip for rendering and body hits.
- A very short arrow may have overlapping midpoint and endpoint targets. Resolve by nearest centre with deterministic ties and preserve the initial pointer grab offset.
- An analytic quadratic distance adds shader cost compared with the three-segment shader. Keep the straight fast path, restrict rendering to the padded curve actor and exercise small, large and sharply bent cases in shader rendering probes.

## Migration Plan

No migration is required. Older annotation records without the bend field remain straight, and saved appearance preferences retain the same format and size limits. The width control remains unchanged (`−  N px  +`). The change can be reverted as an ordinary extension update. Verify the actual visual result on GNOME Shell 50 / Wayland before considering the graphical acceptance checks complete.
