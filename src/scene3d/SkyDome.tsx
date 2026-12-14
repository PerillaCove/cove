import { WorldGraphicsContext } from "./worldGraphicsContext";
import { type ContextType, useContext, useEffect, useMemo } from "react";
import * as THREE from "three";

import { sunsetGradient, sunsetUniforms } from "./sunset";

const DOME_RADIUS = 170;

/** The photographed and procedural skies share the same horizon and sun. */
const createSkyMaterial = (
  sunDirection: THREE.Vector3,
  world: ContextType<typeof WorldGraphicsContext>,
) =>
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    uniforms: {
      uSunDir: { value: sunDirection.clone().normalize() },
      ...sunsetUniforms,
      ...world?.skyUniforms,
      uSunCore: { value: new THREE.Color("#ffedbc") },
      uCloudShade: { value: new THREE.Color("#79809b") },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      ${sunsetGradient}
      ${world?.capturedSky ?? ""}
      uniform vec3 uSunCore;
      uniform vec3 uCloudShade;
      varying vec3 vDir;

      float hash(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * 0.1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }

      float noise(vec2 p) {
        vec2 cell = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(cell), hash(cell + vec2(1.0, 0.0)), f.x),
                   mix(hash(cell + vec2(0.0, 1.0)), hash(cell + 1.0), f.x), f.y);
      }

      void main() {
        vec3 dir = normalize(vDir);
        vec3 upper = vec3(dir.x, abs(dir.y), dir.z);
        vec3 sky = ${world ? "coastalSky" : "sunsetSky"}(upper, uSunDir);
        vec3 color = sky;
        float sunAmount = max(dot(dir, uSunDir), 0.0);
        color = mix(color, uSunCore, 0.24 * pow(sunAmount, 1800.0));
        color = mix(color, uSunCore, smoothstep(0.99990, 0.99997, sunAmount));

        if (dir.y > 0.008 ${world ? "&& uCloudReady < 0.5" : ""}) {
          // Perspective packs the distant banks together near the waterline.
          vec2 plane = dir.xz / (dir.y + 0.10);
          mat2 windAxes = mat2(1.65, 1.25, -0.48, 4.0);
          vec2 p = windAxes * plane;
          float wind = noise(plane * 0.72 + 8.0);
          p.y += 1.8 * wind;
          float bank = noise(p);
          float folds = noise(p * vec2(2.3, 2.9) + 17.0);
          float grain = noise(p * vec2(5.2, 7.1) + 31.0);
          float density = bank * 0.56 + folds * 0.29 + grain * 0.15;
          float cover = smoothstep(0.49, 0.67, density + (wind - 0.5) * 0.22);
          float haze = smoothstep(0.008, 0.055, dir.y);

          // Thin cloud and the edge facing the low sun transmit the warmest light.
          vec2 sunStep = windAxes * uSunDir.xz * 0.075;
          float rim = clamp((bank - noise(p + sunStep)) * 3.4, 0.0, 1.0);
          float transmission = 1.0 - smoothstep(0.54, 0.78, density);
          float warmth = smoothstep(0.10, 0.97, sunAmount);
          vec3 shade = mix(uCloudShade, uHorizon, 0.22 * warmth);
          vec3 edge = mix(uHorizon, uSunGlow, 0.24 + 0.42 * rim);
          vec3 bankColor = mix(shade, edge, warmth * max(rim, transmission));
          color = mix(color, bankColor, cover * haze * 0.84);
        }

        // The distant sea continues below the horizon without another mesh.
        color = mix(distantSea(sky, dot(upper, uSunDir)), color, smoothstep(-0.004, 0.002, dir.y));
        ${world?.distantCoast ?? ""}
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

interface SkyDomeProps {
  sunDirection: THREE.Vector3;
}

export default function SkyDome({ sunDirection }: SkyDomeProps) {
  const world = useContext(WorldGraphicsContext);
  const skyMaterial = useMemo(
    () => createSkyMaterial(sunDirection, world),
    [sunDirection, world],
  );
  useEffect(() => () => skyMaterial.dispose(), [skyMaterial]);

  return (
    <mesh material={skyMaterial} frustumCulled={false} renderOrder={1}>
      <sphereGeometry args={[DOME_RADIUS, 32, 20]} />
    </mesh>
  );
}
