import { BufferGeometry, Mesh } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { ROCK_FORMS, type RockForm } from "./coastalRockModel";

let request: Promise<Map<RockForm, BufferGeometry>> | undefined;

export function shoreStone() {
  request ??= new GLTFLoader()
    .loadAsync("/cove/shore-stone.glb")
    .then(({ scene }) => {
      scene.updateMatrixWorld();
      const forms = new Map<RockForm, BufferGeometry>();
      for (const name of ROCK_FORMS) {
        const part = scene.getObjectByName(name);
        if (!(part instanceof Mesh))
          throw new Error("Missing shore stone " + name);
        forms.set(name, part.geometry.applyMatrix4(part.matrixWorld));
        part.material.dispose();
      }
      return forms;
    })
    .catch((error: unknown) => {
      request = undefined;
      throw error;
    });
  return request;
}
