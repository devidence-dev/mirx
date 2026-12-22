#!/usr/bin/env python3
"""Headless GL render of the arrow fragment shader, checked against a numpy distance field.

Reads the case list printed by scripts/glsl-render/cases.mjs on stdin, renders each case with moderngl
(EGL, Mesa llvmpipe) and checks the alpha coverage, premultiplied output and gradient colours.
Prints PASS/FAIL/SKIP per check and exits 1 on any FAIL. Set MIRX_RENDER_PNG_DIR to also write PNGs.

Local run in an ephemeral container (no host GL or Python packages needed):
  node scripts/glsl-render/cases.mjs | docker run --rm -i -v "$PWD":/app -w /app python:3.12-slim sh -c "apt-get update -qq && apt-get install -y -qq libegl1 libgl1 libglx-mesa0 libgl1-mesa-dri >/dev/null && pip install -q moderngl numpy pillow && python3 -I scripts/glsl-render/render.py"
"""

import json
import os
import sys
from dataclasses import dataclass

import moderngl
import numpy as np
from PIL import Image

QUAD = np.array([-1, -1, 1, -1, -1, 1, 1, 1], dtype='f4')
TOL = 0.01  # slack for the 0/1 coverage and premultiplication inequalities
COLOUR_TOL = 0.03  # gradient end colours, un-premultiplied


def unpack(value):
    return float(value[0]) if len(value) == 1 else tuple(float(v) for v in value)


def render(ctx, case):
    W, H = case['W'], case['H']
    prog = ctx.program(vertex_shader=case['vertex'], fragment_shader=case['fragment'])
    for name, value in case['uniforms'].items():
        if name in prog:
            prog[name].value = unpack(value)
        else:
            print(f"NOTE {case['name']}: uniform '{name}' is not in the program")
    vbo = ctx.buffer(QUAD)
    vao = ctx.vertex_array(prog, [(vbo, '2f', 'pos')])
    tex = ctx.texture((W, H), 4, dtype='f4')
    fbo = ctx.framebuffer(color_attachments=[tex])
    fbo.use()
    ctx.viewport = (0, 0, W, H)
    ctx.disable(moderngl.BLEND)
    fbo.clear(0.0, 0.0, 0.0, 0.0)
    vao.render(moderngl.TRIANGLE_STRIP)
    ctx.finish()
    # Row 0 is texcoord y = 0, the same space as the shader's p.
    img = np.frombuffer(fbo.read(components=4, dtype='f4'), dtype='f4').reshape(H, W, 4)
    for obj in (fbo, tex, vao, vbo, prog):
        obj.release()
    return img


def segment(X, Y, a, b):
    ab = b - a
    px, py = X - a[0], Y - a[1]
    t = np.clip((px * ab[0] + py * ab[1]) / max(ab @ ab, 1e-6), 0, 1)
    return np.hypot(px - ab[0] * t, py - ab[1] * t), t


def arrow_shaft(X, Y, tail, tip, bend, samples=2000):
    """Distance and parameter t in [0, 1] to the quadratic shaft, by dense sampling (independent of the shader's cubic solver)."""
    chord = tip - tail
    length = float(np.hypot(chord[0], chord[1]))
    if length <= 1e-6 or abs(bend) <= 1e-4:
        return segment(X, Y, tail, tip)
    tangent = chord / length
    normal = np.array([-tangent[1], tangent[0]], dtype=float)
    control = (tail + tip) * 0.5 + 2.0 * bend * normal
    best_d2 = np.full(X.shape, np.inf)
    best_t = np.zeros(X.shape)
    for i in range(samples + 1):  # loop per sample: memory stays O(W*H)
        t = i / samples
        px, py = ((1 - t) ** 2 * tail + 2 * (1 - t) * t * control + t * t * tip)
        d2 = (X - px) ** 2 + (Y - py) ** 2
        better = d2 < best_d2
        best_d2[better] = d2[better]
        best_t[better] = t
    return np.sqrt(best_d2), best_t


@dataclass
class Frame:
    """Everything the per-case checks read, computed once by verify()."""
    name: str
    W: int
    H: int
    ox: float
    oy: float
    clipped: bool
    X: np.ndarray
    Y: np.ndarray
    img: np.ndarray
    R: np.ndarray
    G: np.ndarray
    B: np.ndarray
    A: np.ndarray
    tail: np.ndarray
    tip: np.ndarray
    stroke: float
    aa: float
    half: float
    d: np.ndarray
    shaft: np.ndarray
    shaft_t: np.ndarray


def _check(f, out, label, ok, detail):
    out.append(('PASS' if ok else 'FAIL', f'{f.name}: {label} -- {detail}'))


def _check_inside(f, out):
    inner = f.d < f.half - f.aa
    if inner.any():
        lo = float(f.A[inner].min())
        _check(f, out, 'coverage ~1 where d < stroke/2 - aa', lo >= 1 - TOL, f'{int(inner.sum())} px, min alpha={lo:.4f}')
    else:
        out.append(('SKIP', f'{f.name}: coverage ~1 inside -- no pixel has d < stroke/2 - aa (stroke {f.stroke}, aa {f.aa:.2f})'))


def _check_outside(f, out):
    outer = f.d > f.half + f.aa
    hi = float(f.A[outer].max()) if outer.any() else 1.0
    _check(f, out, 'coverage ~0 where d > stroke/2 + aa', outer.any() and hi < TOL, f'{int(outer.sum())} px, max alpha={hi:.2e}')


def _check_aa_band(f, out):
    band = (f.A > 0.05) & (f.A < 0.95)
    err = float(np.abs(f.d[band] - f.half).max()) if band.any() else float('inf')
    _check(f, out, 'AA band exists at stroke/2 +- aa', band.any() and err <= f.aa + TOL,
           f'{int(band.sum())} px, max |d - stroke/2| = {err:.3f} (limit {f.aa + TOL:.3f})')


def _check_border(f, out):
    if f.clipped:
        out.append(('SKIP', f'{f.name}: 1-px border ring -- clipped crop'))
        return
    ring = np.zeros((f.H, f.W), bool)
    ring[0, :] = ring[-1, :] = ring[:, 0] = ring[:, -1] = True
    rmax = float(f.A[ring].max())
    _check(f, out, '1-px border ring alpha < 0.01', rmax < TOL, f'max alpha={rmax:.2e}')


def _check_shaft(f, out):
    mask = (f.shaft <= max(f.half, 0.5)) & (f.shaft_t >= 0.25) & (f.shaft_t <= 0.75)
    if mask.any():
        smax = float(f.A[mask].max())
        _check(f, out, 'shaft mid-section alpha >= 0.5', smax >= 0.5, f'{int(mask.sum())} px, max alpha={smax:.4f}')
    elif f.clipped:
        out.append(('SKIP', f'{f.name}: shaft mid-section -- outside crop'))
    else:
        _check(f, out, 'shaft mid-section alpha >= 0.5', False, '0 px')


def _check_premultiplied(f, out):
    over = float(np.maximum.reduce([f.R - f.A, f.G - f.A, f.B - f.A]).max())
    _check(f, out, 'premultiplied: every channel <= alpha', over <= TOL, f'max(channel - alpha)={over:.2e}')


def _check_flat(f, out):
    dr = float(np.abs(f.R - f.A).max())
    dg = float(np.abs(f.G).max())
    db = float(np.abs(f.B).max())
    _check(f, out, 'flat: R = alpha, G = B = 0', dr < TOL and dg < TOL and db < TOL,
           f'max|R-A|={dr:.2e} max|G|={dg:.2e} max|B|={db:.2e}')


def _check_gradient_endpoint(f, out, label, point, colour, key):
    full = f.A > 0.99
    if f.clipped:
        x0, y0 = -f.ox, -f.oy
        if not (x0 <= point[0] < x0 + f.W and y0 <= point[1] < y0 + f.H):
            out.append(('SKIP', f'{f.name}: gradient colour at {label} -- endpoint outside crop'))
            return
    dist2 = np.where(full, (f.X - point[0]) ** 2 + (f.Y - point[1]) ** 2, np.inf)
    j, i = np.unravel_index(int(np.argmin(dist2)), dist2.shape)
    got = f.img[j, i, :3] / f.img[j, i, 3]
    diff = float(np.abs(got - np.array(colour)).max())
    _check(f, out, f'gradient colour at {label} == shades.{key}', diff <= COLOUR_TOL,
           f'pixel ({f.X[j, i]:.1f}, {f.Y[j, i]:.1f}) rgb={np.round(got, 3).tolist()} '
           f'want={np.round(colour, 3).tolist()} max diff={diff:.4f}')


def _check_gradient(f, out, want):
    if not (f.A > 0.99).any():
        if f.clipped:
            out.append(('SKIP', f'{f.name}: gradient -- no pixel with alpha > 0.99 inside crop'))
        else:
            _check(f, out, 'gradient: fully covered pixels exist', False, 'no pixel with alpha > 0.99')
        return
    _check_gradient_endpoint(f, out, 'tail', f.tail, want['from'], 'from')
    _check_gradient_endpoint(f, out, 'tip', f.tip, want['to'], 'to')


def verify(case, img):
    name, W, H, u = case['name'], case['W'], case['H'], case['uniforms']
    R, G, B, A = img[..., 0], img[..., 1], img[..., 2], img[..., 3]
    ox, oy = (float(v) for v in u.get('contentOffset', (0.0, 0.0)))
    clipped = bool(case.get('clipped')) or bool(ox or oy)
    # Match the shader's p = cogl_tex_coord_in[0].xy * textureSize - contentOffset.
    X, Y = np.meshgrid(np.arange(W) + 0.5 - ox, np.arange(H) + 0.5 - oy)
    tail, tip, wing_a, wing_b = (np.array(u[k], dtype=float) for k in ('tail', 'tip', 'wingA', 'wingB'))
    bend = float(u.get('bend', [0.0])[0])
    stroke, aa = u['stroke'][0], u['antialias'][0]
    half = stroke / 2
    shaft, shaft_t = arrow_shaft(X, Y, tail, tip, bend)
    d = np.minimum(shaft, np.minimum(segment(X, Y, tip, wing_a)[0], segment(X, Y, tip, wing_b)[0]))
    f = Frame(name, W, H, ox, oy, clipped, X, Y, img, R, G, B, A, tail, tip, stroke, aa, half, d, shaft, shaft_t)

    out = []
    _check_inside(f, out)
    _check_outside(f, out)
    _check_aa_band(f, out)
    _check_border(f, out)
    _check_shaft(f, out)
    _check_premultiplied(f, out)
    if case['gradient'] is None:
        _check_flat(f, out)
    else:
        _check_gradient(f, out, case['gradient'])
    return out, (R, G, B, A)


def save_png(path, rgba):
    R, G, B, A = rgba
    rgb = np.stack([R * A + (1 - A), G * A + (1 - A), B * A + (1 - A)], -1)
    rgb = (np.clip(rgb, 0, 1) * 255).astype(np.uint8)[::-1]  # flip so the top of the image is y = 0
    h, w = rgb.shape[:2]
    Image.fromarray(rgb, 'RGB').resize((w * 4, h * 4), Image.NEAREST).save(path)


def main():
    cases = json.load(sys.stdin)
    png_dir = os.environ.get('MIRX_RENDER_PNG_DIR')
    if png_dir:
        os.makedirs(png_dir, exist_ok=True)
    ctx = moderngl.create_standalone_context(backend='egl', require=330)
    print('GL renderer:', ctx.info['GL_RENDERER'], '|', ctx.info['GL_VERSION'], flush=True)

    failed = 0
    for case in cases:
        img = render(ctx, case)
        lines, rgba = verify(case, img)
        for status, text in lines:
            print(status, text, flush=True)
            failed += status == 'FAIL'
        if png_dir:
            save_png(os.path.join(png_dir, f"{case['name']}.png"), rgba)

    print('OVERALL', 'FAIL' if failed else 'PASS', f'({failed} failed, {len(cases)} cases)', flush=True)
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
