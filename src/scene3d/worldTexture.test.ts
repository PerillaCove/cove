import { ImageLoader } from "three";
import { afterEach, expect, it, vi } from "vitest";
import { worldTexture } from "./worldTexture";

afterEach(() => vi.restoreAllMocks());

it("keeps a shared texture alive until its last view closes", async () => {
  const image = {} as HTMLImageElement;
  const load = vi
    .spyOn(ImageLoader.prototype, "loadAsync")
    .mockResolvedValue(image);
  const inline = worldTexture("/cove/world/shore.webp");
  const expanded = worldTexture("/cove/world/shore.webp");
  inline.request();
  expanded.request();
  await vi.waitFor(() => expect(inline.ready.value).toBe(1));
  expect(expanded.map.value).toBe(inline.map.value);
  const dispose = vi.spyOn(inline.map.value!, "dispose");
  inline.release();
  expect(dispose).not.toHaveBeenCalled();
  expect(expanded.map.value!.image).toBe(image);
  expanded.release();
  expect(load).toHaveBeenCalledTimes(1);
  expect(dispose).toHaveBeenCalledOnce();
});

it("lets a later view recover a missing map while the first keeps its fallback", async () => {
  const load = vi
    .spyOn(ImageLoader.prototype, "loadAsync")
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({} as HTMLImageElement);
  const panel = worldTexture("/cove/world/bark.webp");
  const expanded = worldTexture("/cove/world/bark.webp");
  try {
    panel.request();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expanded.request();
    expect(load).toHaveBeenCalledTimes(2);
    await vi.waitFor(() => expect(expanded.ready.value).toBe(1));
    expect(panel.map.value).toBeNull();
  } finally {
    panel.release();
    expanded.release();
  }
});

it("fades detail independently when a second view joins a loaded shore", async () => {
  vi.spyOn(ImageLoader.prototype, "loadAsync").mockResolvedValue(
    {} as HTMLImageElement,
  );
  const first = worldTexture("/cove/world/shore.webp");
  const second = worldTexture("/cove/world/shore.webp");
  try {
    first.request();
    await vi.waitFor(() => expect(first.ready.value).toBe(1));
    first.advance(0.05);
    first.advance(0.05);
    second.request();
    await vi.waitFor(() => expect(second.ready.value).toBe(1));
    expect(second.blend.value).toBe(0);
    second.advance(0.05);
    expect(second.blend.value).toBeGreaterThan(0);
    expect(second.blend.value).toBeLessThan(first.blend.value);
    second.release();
    expect(second.blend.value).toBe(0);
  } finally {
    first.release();
    second.release();
  }
});
