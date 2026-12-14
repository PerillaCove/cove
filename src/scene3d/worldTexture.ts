import * as THREE from "three";

// Simultaneously mounted canvases share a download. Each renderer owns its GPU copy.
const textures = new Map<
  string,
  { texture: THREE.Texture; loaded: Promise<THREE.Texture>; owners: number }
>();

export function worldTexture(
  url: string,
  repeatY = true,
  colorSpace: THREE.ColorSpace = THREE.SRGBColorSpace,
) {
  const map = { value: null as THREE.Texture | null };
  const ready = { value: 0 };
  const blend = { value: 0 };
  let release: (() => void) | undefined;
  return {
    map,
    ready,
    blend,
    advance(delta: number) {
      blend.value = THREE.MathUtils.damp(
        blend.value,
        ready.value,
        6,
        Math.min(0.05, delta),
      );
    },
    request() {
      if (release) return;
      let shared = textures.get(url);
      if (!shared) {
        const texture = new THREE.Texture();
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = repeatY
          ? THREE.RepeatWrapping
          : THREE.ClampToEdgeWrapping;
        texture.anisotropy = 4;
        texture.colorSpace = colorSpace;
        const loaded = new THREE.ImageLoader().loadAsync(url).then((image) => {
          texture.image = image;
          texture.needsUpdate = true;
          return texture;
        });
        shared = { texture, loaded, owners: 0 };
        textures.set(url, shared);
      }
      const entry = shared;
      entry.owners++;
      const drop = () => {
        if (--entry.owners === 0) {
          if (textures.get(url) === entry) textures.delete(url);
          entry.texture.dispose();
        }
      };
      release = drop;
      entry.loaded.then(
        (texture) => {
          if (release === drop) {
            map.value = texture;
            ready.value = 1;
          }
        },
        () => {
          // Keep this view on its base surface. A new view may retry immediately.
          if (textures.get(url) === entry) textures.delete(url);
        },
      );
    },
    release() {
      release?.();
      release = undefined;
      map.value = null;
      ready.value = blend.value = 0;
    },
  };
}
export type WorldTexture = ReturnType<typeof worldTexture>;

// Surface gradient from screen-space derivatives, bounded at grazing angles.
export const reliefNormal = /* glsl */ `
  vec3 reliefNormal(vec3 n, vec3 position, float relief) {
    vec3 dx = dFdx(position), dy = dFdy(position);
    vec3 across = cross(dy, n), along = cross(n, dx);
    float area = dot(dx, across);
    vec3 slope = sign(area) * (dFdx(relief) * across + dFdy(relief) * along)
      / max(0.000001, abs(area));
    return normalize(n - slope / (1.0 + 1.65 * length(slope)));
  }
`;
