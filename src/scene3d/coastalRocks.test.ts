import { expect, it } from "vitest";
import { coastalRocks, rockCoverAt } from "./coastalRockModel";
import { buildGardenPlants } from "./gardenModel";

it("shares rock footprints with planting so flowers cannot emerge through stone", () => {
  expect(coastalRocks.length).toBeGreaterThan(20);
  for (const rock of coastalRocks)
    expect(rockCoverAt(rock.x, rock.z)).toBe(true);
  for (const rock of coastalRocks) {
    const x = rock.scale[0] * 0.95,
      z = rock.scale[2] * 0.8;
    const c = Math.cos(rock.rotation),
      s = Math.sin(rock.rotation);
    expect(rockCoverAt(rock.x + x * c + z * s, rock.z - x * s + z * c)).toBe(
      true,
    );
  }
  const plants = buildGardenPlants();
  expect(new Set(plants.map((p) => p.form)).size).toBe(3);
  for (const plant of plants)
    expect(rockCoverAt(plant.x, plant.z, 0.3)).toBe(false);
});
