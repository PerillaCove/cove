import * as THREE from "three";

/** From the blossom basin, over the belly to a crooked stalk; its cut tip is the branch anchor. */
export function pearFruit(fine: boolean) {
  const basin = [
    [0, -0.965],
    [0.026, -0.972],
    [0.047, -0.987],
    [0.061, -0.981],
    [0.091, -0.995],
  ];
  const skin = [
    [0.091, -0.995],
    [0.182, -0.98],
    [0.294, -0.933],
    [0.382, -0.838],
    [0.42, -0.725],
    [0.417, -0.638],
    [0.39, -0.55],
    [0.342, -0.472],
    [0.272, -0.395],
    [0.195, -0.327],
    [0.137, -0.26],
    [0.103, -0.201],
    [0.09, -0.17],
    [0.066, -0.156],
    [0.039, -0.158],
    [0.019, -0.176],
  ];
  const stem = [
    [0.019, -0.176],
    [0.024, -0.151],
    [0.019, -0.111],
    [0.018, -0.068],
    [0.021, -0.025],
    [0.018, 0],
    [0, 0],
  ];
  const vectors = (rows: number[][]) =>
    rows.map(([r, y]) => new THREE.Vector2(r, y));
  const shoulder = new THREE.SplineCurve(vectors(skin));
  const profile = [
    ...vectors(basin).slice(0, -1),
    ...shoulder.getPoints((skin.length - 1) * (fine ? 3 : 1)),
    ...vectors(stem).slice(1),
  ];
  const geometry = new THREE.LatheGeometry(profile, fine ? 56 : 24);
  const positions = geometry.attributes.position,
    colors: number[] = [];
  const stalkStart = profile.length - stem.length;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      y = positions.getY(i),
      z = positions.getZ(i);
    const angle = Math.atan2(x, z),
      row = i % profile.length;
    const stalk = row >= stalkStart;
    const sepal =
      row < basin.length ? (0.5 + 0.5 * Math.cos(5 * angle + 0.35)) ** 3 : 0;
    const belly = Math.exp(-((y + 0.76) ** 2) / 0.045);
    const lobes =
      1 +
      0.041 * belly * Math.cos(3 * angle + 0.55) +
      0.02 * Math.sin(2 * angle - y * 3) +
      0.61 * sepal;
    const lean =
      0.085 * Math.sin(-5.4 * y) +
      (stalk ? 0.042 * Math.sin((-Math.PI * y) / 0.176) : 0);
    positions.setXYZ(
      i,
      x * lobes + lean,
      y + 0.041 * x * Math.sin(-y * Math.PI) - (row === 2 ? 0.018 * sepal : 0),
      z * lobes * 0.94,
    );
    if (stalk) {
      const fibre = 0.5 + 0.5 * Math.cos(5 * angle - 17 * y);
      colors.push(
        0.29 + 0.19 * fibre,
        0.145 + 0.09 * fibre,
        0.066 + 0.036 * fibre,
      );
    } else if (row <= 3)
      colors.push(0.31 + 0.24 * sepal, 0.16 + 0.14 * sepal, 0.062);
    else {
      // A broad warm cheek rounds into a cooler reverse side. Fine cork and
      // lenticels belong to the material and fade with their projected size.
      const cheek =
        (0.5 + 0.5 * Math.cos(angle - 0.7 + 2.1 * y)) ** 3 *
        Math.exp(-((y + 0.65) ** 2) / 0.092);
      const rust =
        Math.exp(-((y + 0.19) ** 2) / 0.009) *
        (0.52 + 0.35 * Math.sin(3 * angle - 5 * y));
      colors.push(
        0.95 + 0.41 * cheek,
        0.99 - 0.42 * cheek - 0.29 * rust,
        0.89 - 0.38 * cheek - 0.42 * rust,
      );
    }
  }
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  // UVs duplicate the closing meridian. Join its normals after deforming the fruit.
  const normals = geometry.attributes.normal;
  const normal = new THREE.Vector3(),
    closing = new THREE.Vector3();
  for (let row = 0; row < profile.length; row++) {
    const end = normals.count - profile.length + row;
    normal
      .fromBufferAttribute(normals, row)
      .add(closing.fromBufferAttribute(normals, end))
      .normalize();
    normals.setXYZ(row, normal.x, normal.y, normal.z);
    normals.setXYZ(end, normal.x, normal.y, normal.z);
  }
  return geometry;
}
