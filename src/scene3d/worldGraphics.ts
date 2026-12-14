import { shoreSurfaces } from "./shoreSurface";
import { groveMaterials } from "./groveMaterials";
import { worldTexture } from "./worldTexture";
import { MathUtils, Vector3 } from "three";
import { COVE } from "./coast";

// Upper hemisphere of Poly Haven's CC0 Kloppenheim 06 sky, aligned to the cove sun.
// https://polyhaven.com/a/kloppenheim_06_puresky
const capturedSky = /* glsl */ `
  uniform sampler2D uCloudSky;
  uniform float uCloudReady;
  vec3 coastalSky(vec3 dir, vec3 sun) {
    float bearing = atan(dir.x, -dir.z) - atan(sun.x,-sun.z);
    vec2 uv = vec2(0.604 + bearing * 0.159155, asin(clamp(dir.y, 0.0, 1.0)) * 0.63662);
    vec3 clouds = texture2D(uCloudSky, uv).rgb;
    float low = (1.0 - smoothstep(0.0, 0.5, dir.y));
    float facing = smoothstep(-0.42, 1.0, dot(dir.xz, sun.xz));
    vec3 coral = mix(vec3(1.08,0.86,0.91), vec3(1.58,0.75,0.60), facing);
    vec3 sky = clouds * mix(vec3(0.84,1.02,1.24), coral, low);
    sky += uHorizon * low * (0.05 + facing * 0.14);
    return mix(sunsetSky(dir,sun), sky, uCloudReady);
  }
`;

// Hazy headlands sit beyond the modeled banks. Keep the sunward channel open.
const distantCoast = /* glsl */ `
  float bearing = atan(dir.x, -dir.z);
  float skyline = noise(vec2(bearing * 15.0, 3.4)) * 0.025
                + noise(vec2(bearing * 49.0, 1.7)) * 0.007;
  float leftCape = exp(-pow(abs(bearing + 0.19) * 3.9, 2.0));
  float rightCape = exp(-pow(abs(bearing - 0.62) * 4.9, 2.0));
  float islands = max(leftCape, rightCape);
  float ridge = islands * (0.079 + skyline) - 0.009;
  float haze = smoothstep(-0.002, 0.007, dir.y);
  vec3 farColor = mix(uDusk, uHorizon, 0.22);
  color = mix(color, farColor, (1.0 - smoothstep(ridge - 0.0015, ridge, dir.y)) * haze * 0.66);
  float foothill = islands * (0.029 + noise(vec2(bearing * 24.0, 8.1)) * 0.017) - 0.01;
  color = mix(color, mix(uDusk, uSea, 0.47) * 0.84,
              (1.0 - smoothstep(foothill - 0.001, foothill, dir.y)) * haze);
`;

const waterRipples = /* glsl */ `
  float exposure = 1.0 - smoothstep(${COVE.entrance.end[1]}.0, ${COVE.entrance.start[1]}.0, p.y);
  float amplitude = mix(0.48, 1.45, exposure) * mix(0.68, 1.0, smoothstep(0.0, 1.4, vDepth));
  vec2 capillary = vec2(cos(dot(p, vec2(7.3, 3.1)) + 1.9 * crest - uTime * 1.5),
                        sin(dot(p, vec2(-4.1, 9.2)) + chop - uTime * 1.9));
  float breeze = seaBreeze(vWorldPos.xz,uTime);
  amplitude *= 1.0 + 0.32 * breeze;
  vec2 waves = (vec2(r1,r2) + 0.21 * capillary * detail) * amplitude;
  r1 = waves.x;
  r2 = waves.y;
`;

const vertical = new Vector3(0, 1, 0);
export function createWorldGraphics() {
  const sky = worldTexture("/cove/world/sunset.webp", false);
  const sand = worldTexture("/cove/world/shore.webp"),
    stone = worldTexture("/cove/world/stone.webp");
  const bark = worldTexture("/cove/world/bark.webp");
  const surfaceDetail = { value: 0 };
  const grove = groveMaterials(bark, surfaceDetail);
  let active = false;
  return {
    skyUniforms: { uCloudSky: sky.map, uCloudReady: sky.ready },
    capturedSky,
    surfaceDetail,
    grove,
    surfaces: shoreSurfaces(sand, stone),
    activate() {
      active = true;
      sky.request();
    },
    dispose() {
      active = false;
      for (const texture of [sky, sand, stone, bark]) texture.release();
      grove.dispose();
    },
    advanceSurfaces(delta: number) {
      sand.advance(delta);
      stone.advance(delta);
      bark.advance(delta);
    },
    refineCoast() {
      if (active) {
        sand.request();
        stone.request();
      }
    },
    refineGrove() {
      if (active) bark.request();
    },
    camera: {
      position: [-0.6, 5.4, 12.2] as [number, number, number],
      target(aspect: number): [number, number, number] {
        const portrait = 1 - MathUtils.smoothstep(aspect, 0.52, 1.25);
        return [2.4 + 4.35 * portrait, 2.55 - 0.85 * portrait, -16];
      },
      // Rise over the groves, descend over the channel and pass inside the west ridge.
      orbit(position: Vector3, travel: number, target: Vector3) {
        // A resize can move the target mid-orbit. Home stays fixed in world space.
        const offset = position.fromArray(this.position).sub(target);
        const turn = travel + 0.023 * Math.sin(travel * Math.PI * 2);
        const angle = turn * Math.PI * 2;
        const rise = MathUtils.smootherstep(Math.min(turn, 1 - turn), 0, 0.2);
        const shore = Math.sin(Math.PI * turn) ** 2;
        const channel = shore ** 4;
        const inward = 1 - 0.18 * channel;
        offset.applyAxisAngle(vertical, angle);
        offset.x *= inward - 0.28 * shore * Math.max(0, -Math.sin(angle));
        offset.z *= inward;
        offset.y += 24.5 * rise - 4.5 * channel;
        offset.add(target);
      },
    },
    reflection: {
      full: { width: 960, height: 640, intervalMs: 50 },
      reduced: { width: 448, height: 320, intervalMs: 110 },
    },
    distantCoast,
    waterRipples,
  };
}
