export const GRADIENT_DECLARATIONS = `
uniform float gradient;
uniform vec2 gradStart;
uniform vec2 gradEnd;
uniform vec3 gradFrom;
uniform vec3 gradTo;

// Two-colour hue sweep along gradStart -> gradEnd; base is returned unchanged when the gradient is off.
vec3 gradientColor(vec2 p, vec3 base) {
    if (gradient < 0.5) return base;
    vec2 axis = gradEnd - gradStart;
    float length2 = dot(axis, axis);
    float t = length2 > 0.0 ? clamp(dot(p - gradStart, axis) / length2, 0.0, 1.0) : 0.5;
    return mix(gradFrom, gradTo, t);
}
`;

export const ELLIPSE_DECLARATIONS = `
${GRADIENT_DECLARATIONS}
uniform vec2 textureSize;
uniform vec2 contentOffset;
uniform vec2 extent;
uniform vec2 radii;
uniform float stroke;
uniform float antialias;
uniform vec3 ringColor;
uniform float fill;

// Find the closest ellipse point with a monotone Lagrange-multiplier root.
// Sorting the radii and handling the major axis also covers the ellipse centre.
float ellipseDistance(vec2 p, vec2 r) {
    p = abs(p);
    if (r.x < r.y) { r = r.yx; p = p.yx; }
    vec2 r2 = r * r;
    vec2 closest;
    if (p.y == 0.0) {
        float gap = r2.x - r2.y;
        if (r.x * p.x < gap) {
            float x = r2.x * p.x / gap;
            closest = vec2(x, r.y * sqrt(max(0.0, 1.0 - x * x / r2.x)));
        } else {
            closest = vec2(r.x, 0.0);
        }
    } else {
        float lo = r.y * p.y - r2.y;
        float hi = length(r * p);
        for (int i = 0; i < 24; i++) {
            float t = (lo + hi) * 0.5;
            vec2 q = r * p / (vec2(t) + r2);
            if (dot(q, q) > 1.0) lo = t; else hi = t;
        }
        closest = r2 * p / (vec2((lo + hi) * 0.5) + r2);
    }
    return length(p - closest);
}`;

export const ELLIPSE_CODE = `
vec2 p = cogl_tex_coord_in[0].xy * textureSize - contentOffset - extent * 0.5;
float distance = ellipseDistance(p, radii);
// One physical pixel of coverage around both edges of a constant-width ring.
float alpha = 1.0 - smoothstep(stroke * 0.5 - antialias * 0.5,
                              stroke * 0.5 + antialias * 0.5, distance);
if (fill > 0.5) {
    // Negative inside the ellipse, so the disc covers one physical pixel across its edge.
    float signedDistance = dot(p / radii, p / radii) < 1.0 ? -distance : distance;
    alpha = 1.0 - smoothstep(-antialias * 0.5, antialias * 0.5, signedDistance);
}
// Cogl blends premultiplied colour, so the RGB must be scaled by the alpha too.
cogl_color_out = vec4(gradientColor(p + extent * 0.5, ringColor), 1.0) * (alpha * cogl_color_in.a);
`;

export const ARROW_DECLARATIONS = `
${GRADIENT_DECLARATIONS}
uniform vec2 textureSize;
uniform vec2 contentOffset;
uniform vec2 tail;
uniform vec2 tip;
uniform vec2 wingA;
uniform vec2 wingB;
uniform float bend;
uniform float stroke;
uniform float antialias;
uniform vec3 arrowColor;

float segmentDistance(vec2 p, vec2 a, vec2 b) {
    vec2 ab = b - a;
    float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 0.000001), 0.0, 1.0);
    return length(p - a - ab * t);
}

float shaftDist2(float rawS, float u, float v, float k) {
    float s = clamp(rawS, -1.0, 1.0);
    float du = s - u;
    float dv = k * (1.0 - s * s) - v;
    return du * du + dv * dv;
}

// Analytic distance from p to the midpoint-constrained quadratic shaft Q(s) = (s, k * (1 - s^2))
// in chord-local normalized coordinates, matching arrowShaftDistance in src/core/geometry.js.
float arrowShaftDistance(vec2 p, vec2 a, vec2 b, float curveBend) {
    vec2 chord = b - a;
    float len = length(chord);
    if (len <= 0.000001 || abs(curveBend) <= 0.0001) return segmentDistance(p, a, b);
    vec2 tangent = chord / len;
    vec2 normal = vec2(-tangent.y, tangent.x);
    vec2 chordMid = (a + b) * 0.5;
    float h = len * 0.5;
    vec2 r = p - chordMid;
    float u = dot(r, tangent) / h;
    float v = dot(r, normal) / h;
    float k = curveBend / h;
    float inv2k2 = 0.5 / (k * k);
    float pc = inv2k2 + v / k - 1.0;
    float qc = -u * inv2k2;
    float best2 = min(shaftDist2(-1.0, u, v, k), shaftDist2(1.0, u, v, k));
    if (pc >= 0.0) {
        float root;
        if (pc == 0.0) {
            root = qc == 0.0 ? 0.0 : -sign(qc) * pow(abs(qc), 1.0 / 3.0);
        } else {
            float p3 = pc / 3.0;
            float scale = sqrt(p3);
            float c = abs(qc) / (2.0 * scale * p3);
            float hyp = c >= 1.0 ? c * sqrt(1.0 + 1.0 / (c * c)) : sqrt(c * c + 1.0);
            float w = pow(c + hyp, 1.0 / 3.0);
            if (c >= 1.0) {
                root = -sign(qc) * scale * (w - 1.0 / w);
            } else {
                root = -qc / (p3 * (w * w + 1.0 + 1.0 / (w * w)));
            }
        }
        best2 = min(best2, shaftDist2(root, u, v, k));
    } else {
        float m = sqrt(-pc / 3.0);
        float cosArg = -qc / (2.0 * m * m * m);
        if (abs(cosArg) <= 1.0) {
            float theta = acos(clamp(cosArg, -1.0, 1.0)) / 3.0;
            float stepAngle = 2.094395102;
            best2 = min(best2, shaftDist2(2.0 * m * cos(theta), u, v, k));
            best2 = min(best2, shaftDist2(2.0 * m * cos(theta + stepAngle), u, v, k));
            best2 = min(best2, shaftDist2(2.0 * m * cos(theta + 2.0 * stepAngle), u, v, k));
        } else {
            float c = abs(cosArg);
            float w = pow(c + c * sqrt(max(0.0, 1.0 - 1.0 / (c * c))), 1.0 / 3.0);
            float root = -sign(qc) * m * (w + 1.0 / w);
            best2 = min(best2, shaftDist2(root, u, v, k));
        }
    }
    return sqrt(best2) * h;
}`;

export const ARROW_CODE = `
vec2 p = cogl_tex_coord_in[0].xy * textureSize - contentOffset;
// Union of the shaft (straight or quadratic curve) and two round-capped head strokes,
// so the joins at the tip never double up.
float d = min(arrowShaftDistance(p, tail, tip, bend),
              min(segmentDistance(p, tip, wingA), segmentDistance(p, tip, wingB)));
// One physical pixel of coverage across the stroke edge: rotated St widgets have no edge antialiasing.
float alpha = 1.0 - smoothstep(stroke * 0.5 - antialias * 0.5, stroke * 0.5 + antialias * 0.5, d);
// Cogl blends premultiplied colour, so the RGB must be scaled by the alpha too.
cogl_color_out = vec4(gradientColor(p, arrowColor), 1.0) * (alpha * cogl_color_in.a);
`;

export const GRADIENT_RECOLOR_DECLARATIONS = `
uniform vec2 textureSize;
uniform vec2 contentOffset;
uniform sampler2D tex;
${GRADIENT_DECLARATIONS}
`;

export const GRADIENT_RECOLOR_CODE = `
vec4 texel = cogl_color_in * texture2D(tex, vec2(cogl_tex_coord_in[0].xy));
vec2 p = cogl_tex_coord_in[0].xy * textureSize - contentOffset;
// Cogl blends premultiplied colour, so the RGB must be scaled by the alpha too.
cogl_color_out = vec4(gradientColor(p, vec3(0.0)) * texel.a, texel.a);
`;

export const PIXELATE_DECLARATIONS = `
uniform vec2 textureSize;
uniform vec2 contentOffset;
uniform vec2 extent;
uniform vec2 anchor;
uniform float block;
`;

export const PIXELATE_CODE = `
vec2 p = cogl_tex_coord.xy * textureSize - contentOffset;
cogl_texel = vec4(0.0);
if (all(greaterThanEqual(p, vec2(0.0))) && all(lessThan(p, extent))) {
    // The grid stays anchored to the original bounds even after clipping.
    vec2 start = floor((p + anchor) / block) * block - anchor;
    vec2 lo = max(start, vec2(0.0));
    vec2 hi = min(start + vec2(block), extent);
    vec3 sum = vec3(0.0);
    for (int y = 0; y < 4; y++) {
        for (int x = 0; x < 4; x++) {
            vec2 samplePoint = mix(lo, hi, (vec2(float(x), float(y)) + 0.5) / 4.0);
            // Avoid transparent offscreen padding, including partial edge blocks.
            vec2 inset = min(vec2(0.5), extent * 0.5);
            samplePoint = clamp(samplePoint, inset, extent - inset);
            vec4 sampleColor = texture2D(cogl_sampler, (contentOffset + samplePoint) / textureSize);
            sum += sampleColor.rgb / max(sampleColor.a, 0.00001);
        }
    }
    // Replace every covered fragment with the average; never mix in the source.
    cogl_texel = vec4(sum / 16.0, 1.0);
}
`;

export const GUIDE_DECLARATIONS = `
uniform vec2 textureSize;
uniform vec2 contentOffset;
uniform float guidePixel;
uniform float guideVertical;
uniform float guideCore;
uniform sampler2D tex;
`;

export const GUIDE_CODE = `
// Strip-local physical pixels.
vec2 q = (cogl_tex_coord_in[0].xy * textureSize - contentOffset) / guidePixel;
float across = guideVertical > 0.5 ? q.x : q.y;
bool core = across >= guideCore && across < guideCore + 1.0;
// One mid-grey line with a softer halo of the same grey: no light/dark inversion, so it never reads as a
// double line, and the extra width keeps it visible over the dimmed area outside the selection.
vec4 color = vec4(vec3(0.62), 1.0) * (core ? 0.95 : 0.3);
// The offscreen texture is padded unevenly around the strip; its alpha masks the padding so the halo stays symmetric.
float coverage = texture2D(tex, vec2(cogl_tex_coord_in[0].xy)).a;
cogl_color_out = color * coverage * cogl_color_in.a;
`;

export const MASK_DECLARATIONS = `
uniform vec2 textureSize;
uniform vec2 contentOffset;
uniform vec2 extent;
uniform float radius;
uniform sampler2D tex;
`;

export const MASK_CODE = `
vec4 texel = cogl_color_in * texture2D(tex, vec2(cogl_tex_coord_in[0].xy));
vec2 p = cogl_tex_coord_in[0].xy * textureSize - contentOffset;
vec2 q = abs(p - extent * 0.5) - (extent * 0.5 - vec2(radius));
float d = length(max(q, vec2(0.0)));
// One resource pixel of antialiasing along the arc.
float a = clamp(radius - d + 0.5, 0.0, 1.0);
// Cogl blends premultiplied colour, so every channel is scaled.
cogl_color_out = texel * a;
`;

export const CROSS_DECLARATIONS = `
uniform vec2 textureSize;
uniform vec2 contentOffset;
uniform float crossPixel;
uniform float crossHalf;
uniform float crossOuter;
`;

export const CROSS_CODE = `
// Cross-local physical pixels, centred on the target pixel centre.
vec2 p = (cogl_tex_coord_in[0].xy * textureSize - contentOffset) / crossPixel - vec2(crossHalf + 0.5);
vec2 a = abs(p);
float d = min(max(a.y, a.x - crossOuter), max(a.x, a.y - crossOuter));
float core = 1.0 - step(0.5, d);
float outline = 1.0 - step(1.5, d);
// One white physical pixel with a narrow dark edge; all space between the arms is transparent.
vec4 edge = vec4(vec3(0.04), 1.0) * 0.85;
cogl_color_out = (vec4(1.0) * core + edge * (outline - core)) * cogl_color_in.a;
`;

export const ROUNDED_MASK_DECLARATIONS = 'uniform vec2 size; uniform float radius; uniform float pixels;';

export const ROUNDED_MASK_CODE = `vec2 p = cogl_tex_coord_in[0].xy * size;
vec2 q = abs(p - size * 0.5) - (size * 0.5 - vec2(radius));
float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
// One physical pixel of coverage at any display density.
cogl_color_out *= clamp(0.5 - d * pixels, 0.0, 1.0);`;
