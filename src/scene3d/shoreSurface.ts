import * as THREE from "three";
import { reliefNormal, type WorldTexture } from "./worldTexture";
import { COVE } from "./coast";

// RGB is scanned albedo, alpha is the matching relief. Both datasets are CC0.
// https://polyhaven.com/a/coast_sand_rocks_02 and https://polyhaven.com/a/rock_boulder_dry
export function shoreSurfaces(shore: WorldTexture, rock: WorldTexture) {
  function refine(material: THREE.MeshStandardMaterial, stone: boolean) {
    const baseCompile = material.onBeforeCompile.bind(material);
    const baseKey = material.customProgramCacheKey();
    material.customProgramCacheKey = () =>
      baseKey + (stone ? "-wet-stone" : "-coastal-bank");
    material.onBeforeCompile = (shader, renderer) => {
      baseCompile(shader, renderer);
      Object.assign(shader.uniforms, {
        uBeachScan: shore.map,
        uRockScan: rock.map,
        uHasBeach: shore.blend,
        uHasRock: rock.blend,
        uWaterline: { value: COVE.waterLevel },
      });
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying vec3 vCoastPoint, vCoastNormal;",
        )
        .replace(
          "#include <project_vertex>",
          `#include <project_vertex>
          vec4 coastPoint = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            coastPoint = instanceMatrix * coastPoint;
          #endif
          vCoastPoint = (modelMatrix * coastPoint).xyz;
          vCoastNormal = inverseTransformDirection(transformedNormal, viewMatrix);`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          varying vec3 vCoastPoint, vCoastNormal;
          uniform sampler2D uBeachScan, uRockScan;
          uniform float uHasBeach, uHasRock, uWaterline;
          ${reliefNormal}`,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>
          vec3 p = vCoastPoint;
          vec3 face = normalize(vCoastNormal);
          vec3 weights = pow(abs(face), vec3(4.0));
          weights /= max(0.001, dot(weights, vec3(1.0)));
          float elevation = p.y - uWaterline;
          float beach = ${stone ? "0.0" : "(1.0 - smoothstep(0.22, 1.25, elevation)) * uHasBeach"};
          float rockFace = ${stone ? "1.0" : "smoothstep(0.07, 0.29, 1.0 - abs(face.y))"};
          float cliff = rockFace * uHasRock;
          vec4 grit = texture2D(uBeachScan, p.xz * 0.42);
          vec4 bed = texture2D(uRockScan, p.zy * 0.45) * weights.x
                   + texture2D(uRockScan, p.xz * 0.45) * weights.y
                   + texture2D(uRockScan, p.xy * 0.45) * weights.z;
          float wet = 1.0 - smoothstep(0.03, 0.48, elevation + 0.08 * (grit.a - 0.5));
          diffuseColor.rgb = mix(diffuseColor.rgb, grit.rgb * vec3(1.12,1.05,0.93), 0.81 * beach);
          diffuseColor.rgb = mix(diffuseColor.rgb, bed.rgb * vec3(0.87,0.92,0.93), 0.82 * cliff);
          // Strata follow the cut bank; growth breaks across damp, upward-facing shelves.
          float fold = sin(p.x * 0.44 + p.z * 0.21) + sin(p.z * 0.83 - p.x * 0.16);
          float pockets = sin(p.x * 1.7 + fold) * sin(p.z * 1.19 - p.y * 1.8 + fold);
          // Colour the broad mineral beds even where the scan is still too small to see.
          vec3 limestone = vec3(0.23, 0.21, 0.18) * (0.92 + 0.22 * pockets + 0.07 * fold);
          diffuseColor.rgb = mix(diffuseColor.rgb, limestone, 0.64 * rockFace * (1.0 - uHasRock));
          float strata = elevation + 0.19 * fold + 0.055 * pockets;
          float joint = abs(fract(strata * 0.74 + pockets * 0.09) - 0.5);
          float beddingCrack = 1.0 - smoothstep(0.005, 0.035 + fwidth(joint), joint);
          float reliefGrain = (bed.a - 0.5) * uHasRock;
          float iron = (1.0 - smoothstep(0.03, 0.24, abs(strata - 0.85))) * rockFace;
          diffuseColor.rgb *= mix(vec3(1.0), vec3(1.14, 0.84, 0.67), iron * 0.75);
          float shelf = smoothstep(0.18, 0.77, face.y) * smoothstep(0.12, 0.8, elevation);
          float growth = smoothstep(0.03, 0.80, 0.31 * fold + 0.72 * pockets + 1.35 * reliefGrain);
          float moss = shelf * growth * max(rockFace,0.42 * (1.0 - beach));
          diffuseColor.rgb *= 1.0 - rockFace * (0.16 * beddingCrack + 0.12 * pockets);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.61, 0.81, 0.43) + vec3(0.016, 0.024, 0.006), moss);
          diffuseColor.rgb *= 1.0 - 0.48 * wet * max(beach, rockFace);
          roughnessFactor = mix(roughnessFactor, 0.24 + 0.09 * pockets, wet * max(beach, rockFace));
          float coastalRelief = mix(grit.a * beach * 0.031, bed.a * 0.078, cliff) - rockFace * beddingCrack * 0.011;`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>
          normal = reliefNormal(normal, -vViewPosition, coastalRelief);`,
        );
    };
  }
  return { refine };
}
