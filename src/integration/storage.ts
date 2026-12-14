export interface StoreParameters {
  maxStock: number;
  intake: number;
  releaseShare: number;
}
export interface OpenStoreTurn {
  stockAfterRelease: number;
  released: number;
  receivingCapacity: number;
}
const nonNegative = (value: number): number =>
  Number.isFinite(value) ? Math.max(0, value) : 0;

/** Only carried stock can become this round's supply. */
export function openStoreTurn(
  rawStock: number,
  parameters: StoreParameters,
): OpenStoreTurn {
  const maxStock = nonNegative(parameters.maxStock);
  const stock = Math.min(maxStock, nonNegative(rawStock));
  const released = stock * Math.min(1, nonNegative(parameters.releaseShare));
  const stockAfterRelease = stock - released;
  return {
    stockAfterRelease,
    released,
    receivingCapacity: Math.min(
      nonNegative(parameters.intake),
      maxStock - stockAfterRelease,
    ),
  };
}

export function closeStoreTurn(
  open: OpenStoreTurn,
  received: number,
  parameters: StoreParameters,
): number {
  return Math.min(
    nonNegative(parameters.maxStock),
    open.stockAfterRelease +
      Math.min(nonNegative(received), open.receivingCapacity),
  );
}
