import { Color } from "three";
import { SEA_HORIZON_COLOR } from "./coast";
import { LOGO_CORAL, LOGO_SKY } from "./logoColors";

// The logo's blue and coral are strongest overhead and towards the setting sun.
export const sunsetUniforms = {
  uZenith: { value: new Color(LOGO_SKY).lerp(new Color("#536eb3"), 0.56) },
  uSea: { value: new Color(SEA_HORIZON_COLOR) },
  uDusk: { value: new Color("#879ebd") },
  uHorizon: { value: new Color(LOGO_CORAL).lerp(new Color("#d98191"), 0.35) },
  uSunGlow: { value: new Color("#ffba7e") },
};

export const sunsetGradient = /* glsl */ `
  uniform vec3 uSea;
  uniform vec3 uZenith;
  uniform vec3 uDusk;
  uniform vec3 uHorizon;
  uniform vec3 uSunGlow;
  vec3 sunsetSky(vec3 dir, vec3 sun) {
    float facing = max(dot(dir.xz, sun.xz), 0.0);
    float height = max(dir.y, 0.0);
    float glow = pow(max(dot(dir, sun), 0.0), 175.0);
    vec3 horizon = mix(uDusk, uHorizon, 0.08 + 0.84 * facing * facing);
    vec3 sky = mix(horizon, uZenith, smoothstep(0.025, 0.23, height));
    return mix(sky, uSunGlow, 0.85 * glow * (1.0 - smoothstep(0.055, 0.21, height)));
  }

  vec3 distantSea(vec3 reflectedSky, float sunAmount) {
    return mix(uSea, reflectedSky, 0.34)
         + uSunGlow * (0.24 * pow(max(sunAmount, 0.0), 340.0));
  }
`;
