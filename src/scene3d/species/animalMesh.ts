import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { visibleDiameter, showDetail } from "../screenDetail";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
type Species = "cow" | "hen" | "duck";
type Detail = "base" | "detail";
const models = new Map<string, Promise<THREE.Group>>();
export function loadModel(species: Species, detail: Detail) {
  const url = `/cove/${species}-${detail}.glb`;
  let model = models.get(url);
  if (!model) {
    model = new GLTFLoader().loadAsync(url).then(
      (gltf) => gltf.scene,
      (cause: unknown) => {
        models.delete(url);
        throw cause;
      },
    );
    models.set(url, model);
  }
  return model;
}

function useVisibleModel(species: Species, detail: Detail, visible: boolean) {
  const [model, setModel] = useState<THREE.Group>();
  useEffect(() => {
    if (model || !visible) return;
    let active = true;
    loadModel(species, detail).then(
      (loaded) => {
        if (active) setModel(loaded);
      },
      () => {
        /* Keep the fallback. A fresh visit retries the request. */
      },
    );
    return () => {
      active = false;
    };
  }, [model, visible, species, detail]);
  return model;
}

function instantiate(source: THREE.Group) {
  const scene = clone(source);
  const skin = scene.getObjectByProperty(
    "type",
    "SkinnedMesh",
  ) as THREE.SkinnedMesh;
  const material = (skin.material as THREE.MeshStandardMaterial).clone();
  skin.material = material;
  skin.castShadow = true;
  skin.receiveShadow = true;
  // GLTFLoader reads these rest bounds from the accessor; include stepping
  // and grazing without skinning every vertex on the zoom frame.
  skin.boundingBox = skin.geometry.boundingBox!.clone().expandByScalar(0.55);
  skin.boundingSphere = skin.boundingBox!.getBoundingSphere(new THREE.Sphere());
  const bones = Object.fromEntries(
    skin.skeleton.bones.map((bone) => [bone.name, bone]),
  );
  return { scene, skin, material, bones };
}

export function useAnimalMesh(species: Species, refine: boolean) {
  const [tier, setTier] = useState<"hidden" | Detail>("hidden");
  const requested = useRef(tier);
  const observe = (
    camera: THREE.Camera,
    anchor: THREE.Vector3,
    radius: number,
    height: number,
  ) => {
    const pixels = visibleDiameter(camera, anchor, radius, height);
    const inView = pixels > 0;
    const close = showDetail(pixels, 44, requested.current === "detail");
    const next =
      refine && close && inView ? "detail" : inView ? "base" : "hidden";
    if (next !== requested.current) {
      requested.current = next;
      setTier(next);
    }
  };
  const base = useVisibleModel(species, "base", tier !== "hidden");
  const detail = useVisibleModel(
    species,
    "detail",
    !!base && tier === "detail",
  );
  const source = tier === "detail" && detail ? detail : base;
  const rig = useMemo(() => source && instantiate(source), [source]);
  useEffect(
    () => () => {
      rig?.material.dispose();
      rig?.skin.skeleton.dispose();
    },
    [rig],
  );
  return { rig, observe };
}
