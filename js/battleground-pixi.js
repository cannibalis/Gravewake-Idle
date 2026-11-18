// Battleground sprites on PixiJS (js/vendor/pixi.min.js).
// battleground-art.js still draws every monster, hero and minion live each frame, so motion is unchanged. Each
// sprite is drawn into its own small canvas, sent to the GPU as a texture, and finished there by one shader: the
// top light, rim light, tint and ink outline that bgArt.finish composites on the CPU (the title screen still uses
// finish). The stage has three layers: backdrop and ground below (bgCanvas), these sprites, then effects and text
// on top (bgTopCanvas). Pixels are device pixels, the same units as the 2D layers.

const BG_SPRITE_VERTEX = `
in vec2 aPosition;
in vec2 aUV;
out vec2 vUV;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main() {
    mat3 mvp = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
    gl_Position = vec4((mvp * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
    vUV = aUV;
}`;

// Same steps and colours as bgArt.finish, on premultiplied colour.
// uBox: top and feet of the sprite (uv y). uOpts: rim offset, ink offset (uv), alpha, plain. uTint: colour, strength.
const BG_SPRITE_FRAGMENT = `
in vec2 vUV;
out vec4 finalColor;
uniform sampler2D uTexture;
uniform vec4 uTint;
uniform vec4 uBox;
uniform vec4 uOpts;
float cover(vec2 uv) {
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 0.0;
    return texture(uTexture, uv).a;
}
// One copy of the outline: the silhouette in ink, under what is already there.
vec4 ink(vec4 under, vec2 uv, float alpha) {
    float a = cover(uv) * 0.9 * alpha;
    return vec4(vec3(0.039, 0.027, 0.035) * a, a) + under * (1.0 - a);
}
void main() {
    vec4 s = texture(uTexture, vUV);
    vec3 c = s.rgb;
    float a = s.a, alpha = uOpts.z;
    bool plain = uOpts.w > 0.5;
    if (!plain) {
        float t = clamp((vUV.y - uBox.x) / max(uBox.y - uBox.x, 1e-5), 0.0, 1.0);
        // Canvas blends gradient stops before premultiplying.
        vec4 g = t < 0.45 ? mix(vec4(1.0, 0.925, 0.808, 0.16), vec4(0.0), t / 0.45)
                          : mix(vec4(0.0), vec4(0.0235, 0.0157, 0.0392, 0.5), (t - 0.45) / 0.55);
        c = g.rgb * g.a * a + c * (1.0 - g.a);
        float rim = a * (1.0 - cover(vUV + vec2(uOpts.x, -uOpts.x))) * 0.38;
        c = vec3(0.914, 0.945, 1.0) * rim * a + c * (1.0 - rim);
    }
    c = uTint.rgb * uTint.a * a + c * (1.0 - uTint.a);
    vec4 outColor = vec4(0.0);
    if (!plain) {
        float o = uOpts.y;
        outColor = ink(outColor, vUV + vec2(o, 0.0), alpha);
        outColor = ink(outColor, vUV - vec2(o, 0.0), alpha);
        outColor = ink(outColor, vUV + vec2(0.0, o), alpha);
        outColor = ink(outColor, vUV - vec2(0.0, o), alpha);
    }
    float sa = a * alpha;
    finalColor = vec4(c * alpha, sa) + outColor * (1.0 - sa);
}`;

const bgGl = { renderer: null, stage: null, layer: null, program: null, slots: [], tints: {}, failed: false };

// Starts the renderer on the sprite canvas. onReady runs once it can draw.
function bgGlInit(canvas, onReady) {
    PIXI.autoDetectRenderer({ canvas, width: Math.max(1, canvas.width), height: Math.max(1, canvas.height), resolution: 1, autoDensity: false,
        backgroundAlpha: 0, antialias: false, preference: "webgl" }).then(renderer => {
        bgGl.renderer = renderer;
        bgGl.stage = new PIXI.Container();
        bgGl.layer = bgGl.stage.addChild(new PIXI.Container());
        bgGl.program = PIXI.GlProgram.from({ vertex: BG_SPRITE_VERTEX, fragment: BG_SPRITE_FRAGMENT, name: "bg-sprite" });
        onReady()
    }).catch(() => { bgGl.failed = true; onReady() })
}

// Sizes the drawing buffer (device pixels; the stylesheet sizes the canvas box).
function bgGlResize(width, height) {
    if (bgGl.renderer && (bgGl.renderer.width !== width || bgGl.renderer.height !== height)) bgGl.renderer.resize(width, height, 1)
}

// One sprite canvas + texture + quad per size, reused frame to frame; sizes unused for a few seconds are freed.
function bgGlSlot(px, now) {
    let slot = bgGl.slots.find(s => s.px === px && s.frame !== bgGl.frame);
    if (!slot) {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = px;
        const source = new PIXI.CanvasSource({ resource: canvas, resolution: 1 }),
            texture = new PIXI.Texture({ source }),
            uniforms = new PIXI.UniformGroup({
                uTint: { value: new Float32Array(4), type: "vec4<f32>" },
                uBox: { value: new Float32Array(4), type: "vec4<f32>" },
                uOpts: { value: new Float32Array(4), type: "vec4<f32>" }
            }),
            shader = new PIXI.Shader({ glProgram: bgGl.program, resources: { uTexture: source, uSampler: source.style, bgSprite: uniforms } }),
            geometry = new PIXI.MeshGeometry({ positions: new Float32Array([0, 0, px, 0, px, px, 0, px]), uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) });
        slot = { px, canvas, ctx: canvas.getContext("2d"), source, texture, uniforms, mesh: new PIXI.Mesh({ geometry, shader, texture }), frame: -1, used: now };
        bgGl.slots.push(slot)
    }
    slot.frame = bgGl.frame;
    slot.used = now;
    return slot
}

function bgGlTint(color) {
    if (bgGl.tints[color]) return bgGl.tints[color];
    const c = new PIXI.Color(color);
    return bgGl.tints[color] = [c.red, c.green, c.blue]
}

// Queues a drawn slot at (dx, dy) with the finish settings of bgArt.finish.
function bgGlSprite(slot, dx, dy, { top, feet, unit, tint, alpha = 1, plain }) {
    const { px, uniforms, mesh } = slot, u = uniforms.uniforms;
    slot.source.update();
    u.uBox[0] = top / px; u.uBox[1] = feet / px;
    u.uOpts[0] = Math.max(1, unit * 1.3) / px; u.uOpts[1] = Math.max(1, unit * .9) / px; u.uOpts[2] = alpha; u.uOpts[3] = plain ? 1 : 0;
    if (tint) { u.uTint.set(bgGlTint(tint[0])); u.uTint[3] = tint[1] } else u.uTint.fill(0);
    uniforms.update();
    mesh.position.set(dx, dy);
    bgGl.layer.addChild(mesh)
}

// Frame bookkeeping: begin clears the queue, end draws it (offset by the stage shake, device pixels).
function bgGlBegin() {
    bgGl.frame = (bgGl.frame || 0) + 1;
    bgGl.layer?.removeChildren()
}
function bgGlEnd(shakeX, shakeY, now) {
    if (!bgGl.renderer) return;
    bgGl.layer.position.set(shakeX, shakeY);
    bgGl.renderer.render(bgGl.stage);
    if (bgGl.slots.some(s => now - s.used > 3000)) bgGl.slots = bgGl.slots.filter(s => now - s.used <= 3000 || (bgGlFree(s), false))
}
function bgGlFree(slot) {
    slot.mesh.destroy();
    slot.texture.destroy(true)
}
// A sprite canvas whose memory the browser dropped draws nothing; start them all afresh.
function bgGlFresh() {
    bgGl.slots.forEach(bgGlFree);
    bgGl.slots = []
}
const bgGlLost = () => bgGl.slots.some(s => canvasLost(s.canvas));
