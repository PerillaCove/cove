/** Plain ledger data is read-only at every depth; render buffers stay separate. */
export type Snapshot<T> = T extends object
  ? { readonly [Key in keyof T]: Snapshot<T[Key]> }
  : T;
