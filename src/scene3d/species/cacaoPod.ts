import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Mesh, type BufferGeometry } from "three";
import { hash01 } from "./rng";

let pending: Promise<BufferGeometry[]> | undefined;

/** Local mesh coordinates start at the socket. The .blend displays the two forms side by side. */
export function cacaoPodGeometry(seed: number) {
  pending ??= new GLTFLoader()
    .loadAsync("/cove/cacao-pod.glb")
    .then(({ scene }) =>
      ["Hooked", "Blunt"].map((name) => {
        const mesh = scene.getObjectByName(name);
        if (!(mesh instanceof Mesh))
          throw new Error(`Missing cacao pod: ${name}`);
        mesh.material.dispose();
        return mesh.geometry as BufferGeometry;
      }),
    )
    .catch((error: unknown) => {
      pending = undefined;
      throw error;
    });
  return pending.then(
    (forms) => forms[Math.floor(hash01(seed) * forms.length)],
  );
}
