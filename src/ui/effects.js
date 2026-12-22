import { effectTextureUniforms } from '../rendering/actorGeometry.js';

export function setUniforms(effect, values) {
    effect.locations ??= new Map();
    for (const [name, value] of Object.entries(values)) {
        if (!effect.locations.has(name)) effect.locations.set(name, effect.get_uniform_location(name));
        // GIR array-length metadata hides total_count from the GJS signature.
        effect.set_uniform_float(effect.locations.get(name), value.length, value);
    }
}

export function textureUniforms(effect) {
    const actor = effect.get_actor();
    const texture = effect.get_texture();
    return effectTextureUniforms(actor, [texture.get_width(), texture.get_height()], actor.get_resource_scale());
}
