import type { MeshStandardMaterial } from "three";

// SceneLighting supplies the active canvas's settled-camera value before each draw.
export const surfaceDetail = { value: 0 };

// Sparse cork cells with independent centres. The fruit's own coordinates keep
// a freckle attached as its skin grows or turns.
const skinCells = `
  float skinSpot(vec3 skin, float radius) {
    vec3 cell = floor(skin);
    float seed = fract(sin(dot(cell, vec3(17.1, 31.7, 13.9))) * 412.7);
    vec3 center = 0.28 + 0.44 * fract(seed * vec3(17.3, 9.7, 13.1));
    return 1.0 - smoothstep(0.06, radius, length(fract(skin) - center));
  }
`;

const pattern = {
  bark: `
    float fibre = dot(p.xz, vec2(66.0, 91.0)) + 2.1 * sin(p.y * 2.3 + p.z * 9.0);
    float ridge = sin(fibre + 0.8 * sin(fibre * 0.42 + p.y * 4.0));
    float fissure = smoothstep(0.42, 1.0, ridge);
    float grain = sin(fibre * 2.7 + sin(p.y * 5.0));
    return 1.08 - 0.32 * fissure + 0.05 * grain;
  `,
  leaf: `
    float rib = 1.0 - smoothstep(0.003, 0.018, abs(p.x));
    float veins = abs(fract(8.0 * (p.z - 0.65 * abs(p.x))) - 0.5);
    return 0.94 + 0.23 * rib + 0.09 * (1.0 - smoothstep(0.0, 0.09, veins));
  `,
  bananaLeaf: `
    float rib = 1.0 - smoothstep(0.002, 0.007, abs(p.x));
    float across = p.z - 0.24 * abs(p.x);
    float veins = cos(across * 245.0);
    float resolved = 1.0 - smoothstep(0.003, 0.012, footprint);
    return 0.98 + 0.19 * rib + 0.05 * veins * resolved;
  `,
  pear: `
    // Scattered lenticels and warmer russeting where the neck meets the stem.
    float spot = skinSpot(p * 38.0, 0.28);
    float mottling = sin(p.x * 13.0 + 1.9 * sin(8.0 * p.y)) * sin(p.z * 16.0 - 9.0 * p.y);
    float russet = smoothstep(-0.46, -0.17, p.y + 0.08 * mottling) * (0.48 + 0.29 * mottling);
    float bloom = sin(61.0*p.y + 3.0*mottling) * sin(53.0*p.z + 39.0*p.x);
    return 1.02 + 0.067 * mottling + 0.022 * bloom - 0.27 * spot - 0.29 * russet;
  `,
  durian: `
    float cork = sin(p.y * 114.0 + 2.0 * sin(45.0 * p.z)) * sin(83.0 * p.x - 19.0 * p.y);
    return 0.98 + 0.052 * cork;
  `,
  cacao: `
    float angle = atan(-p.z / 0.9, p.x + 0.00001);
    float path = angle - 0.22 * sin(3.14159 * p.y) + 0.05 * sin(3.0 * angle - 4.0 * p.y);
    float valley = pow(0.5 - 0.5 * cos(5.0 * path), 4.0);
    float rind = sin(32.0 * p.y + sin(9.0 * angle)) * sin(21.0 * angle + 14.0 * p.y);
    float cork = skinSpot(p * vec3(31.0, 19.0, 31.0), 0.37);
    float weft = sin(54.0 * angle + 17.0 * p.y + 1.7 * rind);
    return 1.045 - 0.24 * valley + 0.073 * rind + 0.031 * weft - 0.40 * cork;
  `,
  fruit: `
    vec3 cell = floor(p * 52.0);
    vec3 seed = fract(cell * vec3(0.1031, 0.1137, 0.1379));
    float fleck = fract(dot(seed, seed.yzx + 19.19));
    return 1.02 - 0.18 * smoothstep(0.82, 1.0, fleck);
  `,
};

/** Model-space detail follows each growing organ and fades out before it aliases. */
export function addSurfaceDetail(
  material: MeshStandardMaterial,
  kind: keyof typeof pattern,
) {
  const compile = material.onBeforeCompile.bind(material);
  const key = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.uniforms.uSurfaceDetail = surfaceDetail;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vSurfacePoint;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvSurfacePoint = position;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vSurfacePoint;
        uniform float uSurfaceDetail;
        ${kind === "pear" || kind === "cacao" ? skinCells : ""}
        float surfaceTone(vec3 p, float footprint) { ${pattern[kind]} }`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float footprint = length(fwidth(vSurfacePoint));
        float strength = uSurfaceDetail * (1.0 - smoothstep(0.005, 0.025, footprint))
                        * (1.0 - smoothstep(5.0, 16.0, vViewPosition.z));
        float skinTone = 1.0;
        if (strength > 0.001) skinTone = mix(1.0, surfaceTone(vSurfacePoint, footprint), strength);
        diffuseColor.rgb *= skinTone;
        ${
          kind === "cacao"
            ? `float socket = smoothstep(-0.13, -0.083, vSurfacePoint.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.145, 0.080, 0.036), socket);`
            : ""
        }`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
        ${kind === "pear" || kind === "cacao" ? "roughnessFactor = clamp(roughnessFactor + 0.75 * (1.0 - skinTone), 0.04, 1.0);" : ""}`,
      );
  };
  material.customProgramCacheKey = () => key + "-" + kind;
  return material;
}
