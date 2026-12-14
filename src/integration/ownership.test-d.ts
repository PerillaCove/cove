import type { CoveSession } from "./simulation";
import type { ExchangeView } from "../scene3d/exchangePresentation";

declare const session: CoveSession;
declare const view: ExchangeView;

// @ts-expect-error Presentation cannot change credited turnover.
session.current.total.matched = 1;
// @ts-expect-error A snapshot's elemental accounts are read-only.
session.current.elements.fire.supply = 1;
// @ts-expect-error Presentation cannot change a participant's renewal.
session.sample().placements["durian:0"].rotations = 1;
// @ts-expect-error Nested receiving accounts are read-only too.
session.current.placements["durian:0"].elements.earth.matched = 1;
// @ts-expect-error Flower credit belongs to the simulation.
session.current.flowers["flower:0"].fill = 1;
// @ts-expect-error Accumulation in a published reading is not a render buffer.
session.current.accumulation.elements.water = 1;
// @ts-expect-error A trace cannot modify its source in the ledger.
view.traces[0].source.amount = 1;
// @ts-expect-error A scene receipt cannot change its receiver's identity.
view.receipts[0].receiver.owner = "other";
// @ts-expect-error Return amounts cannot be rewritten by a visual effect.
session.current.returns[0].amount = 1;
// @ts-expect-error A return site's identity is stable.
session.current.returns[0].site.owner = "other";

// Private presentation buffers remain reusable and mutable.
const buffer = session.accumulationAt();
buffer.elements.fire = 0;
view.receptions.set("durian:0", { element: "fire", strength: 0.2 });
