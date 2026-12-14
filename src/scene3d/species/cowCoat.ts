import { Color, type MeshStandardMaterial } from "three";
import { COW_TINTS, type CowTint } from "./cowRig";

/** Paint in the rig's rest coordinates so the markings bend with the skin.
 * The Blender hide channel keeps the muzzle, eyes, hooves and horns separate. */
export function paintCowCoat(material: MeshStandardMaterial, tint: CowTint) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uPigment = { value: new Color(COW_TINTS[tint].hide) };
    shader.uniforms.uSpotted = { value: tint === "spotted" ? 1 : 0 };
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute float _hide;
        varying vec4 vHide;`,
      )
      .replace(
        "#include <color_vertex>",
        `#include <color_vertex>
        vHide = vec4(position, _hide);
        vColor.rgb = mix(vColor.rgb, vec3(_hide), step(0.01, _hide));`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform vec3 uPigment;
        uniform float uSpotted;
        varying vec4 vHide;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        if (vHide.w > 0.01) {
          vec3 p = vHide.xyz;
          vec3 hair = uPigment;
          if (uSpotted > 0.5) {
            vec3 q = p * vec3(4.7, 4.6, 3.5);
            q += 0.64 * sin(q.zxy * 1.65 + vec3(1.3, 2.1, 0.5));
            float marking = sin(q.x + q.z) + 0.78 * cos(q.y - 1.28 * q.z)
                + 0.34 * sin(2.3 * q.y + q.x) + 0.095 * sin(5.1 * q.x - 3.8 * q.z);
            float edge = 0.024 + fwidth(marking);
            float cream = smoothstep(-edge,edge,marking + 0.16);
            hair = mix(vec3(0.021,0.019,0.019),hair,cream);
          }
          float fibre = sin(190.0*p.y + 55.0*p.z + 2.0*sin(41.0*p.x));
          float resolved = 1.0 - smoothstep(0.001,0.008,length(fwidth(p)));
          diffuseColor.rgb *= hair * (1.0 + 0.032*fibre*resolved);
        }`,
      );
  };
  material.customProgramCacheKey = () => "cove-cow-hide";
  material.needsUpdate = true;
}
