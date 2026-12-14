import * as THREE from "three";
import { COASTAL_KEY_POSITION } from "./SceneLighting";
import { terrainHeight } from "./terrain";

// Openings between the tall crowns, ordered so a smaller budget still lights both groves.
const openings = [
  [-10.2, -9.1, 1.45],
  [24, -6.6, 1.75],
  [-18, -11.2, 1.9],
  [-11.6, -9, 0.65],
  [22.5, -7, 0.7],
  [-16.4, -11, 0.55],
].map(([x, z, width]) => {
  const direction = COASTAL_KEY_POSITION.clone().normalize();
  const length = 8 / direction.y;
  const centre = new THREE.Vector3(
    x,
    terrainHeight(x, z) + 9,
    z,
  ).addScaledVector(direction, -length / 2);
  return { centre, width, length };
});

const plane = new THREE.PlaneGeometry();
const shaftMaterial = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
  fog: false,
  uniforms: { uKey: { value: COASTAL_KEY_POSITION.clone().normalize() } },
  vertexShader: /* glsl */ `
    uniform vec3 uKey;
    varying vec2 vUv;
    varying float vLight;
    void main(){
      vUv=uv;
      vec3 centre=modelMatrix[3].xyz;
      vec3 eye=cameraPosition-centre;
      vec3 sight=eye/max(0.001,length(eye));
      vec3 across=cross(uKey,sight);
      float width=length(modelMatrix[0].xyz) * (1.5-uv.y);
      vec3 point=centre + uKey*position.y*length(modelMatrix[1].xyz)
        + across/max(0.001,length(across))*width*position.x;
      vLight=smoothstep(0.12,0.50,length(across)) * smoothstep(-0.4,0.8,-dot(sight,uKey))
        * smoothstep(2.0,7.0,length(eye)) * (1.0-smoothstep(22.0,47.0,length(eye)));
      gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
    }`,
  fragmentShader: /* glsl */ `
    varying vec2 vUv;
    varying float vLight;
    void main(){
      float falloff=smoothstep(0.,0.62,vUv.y)*(1.-smoothstep(0.65,1.,vUv.y));
      float beam=1.-smoothstep(0.04,0.5,abs(vUv.x-0.5));
      gl_FragColor=vec4(vec3(1.,0.76,0.43),0.105*falloff*beam*vLight);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
export default function LightShafts({
  count = openings.length,
}: {
  count?: number;
}) {
  return (
    <group dispose={null}>
      {openings.slice(0, count).map(({ centre, width, length }, i) => (
        <mesh
          key={i}
          geometry={plane}
          material={shaftMaterial}
          position={centre}
          scale={[width, length, 1]}
          renderOrder={5}
          raycast={() => null}
        />
      ))}
    </group>
  );
}
