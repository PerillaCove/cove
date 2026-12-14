"""Rebuild the hen using blender -b --factory-startup -P scripts/art/cove-hen.py."""

from pathlib import Path
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from animal_mesh import activate, apply, armature, clamp, export, join, loft
from math import sin, cos, tau
from mathutils import noise, Vector
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
# Upright neck rises through the forward breast; the rear saddle pitches up
# to the tail fan. The largest dimension is the folded wing, not the head.
body = loft(
    "Breast and saddle",
    "forward",
    [
        (0, f, h, w, d)
        for f, h, w, d in [
            (-0.46, 0.60, 0.08, 0.09),
            (-0.35, 0.54, 0.18, 0.16),
            (-0.21, 0.48, 0.24, 0.20),
            (-0.03, 0.43, 0.27, 0.24),
            (0.16, 0.43, 0.25, 0.235),
            (0.28, 0.47, 0.20, 0.21),
            (0.36, 0.53, 0.15, 0.17),
            (0.39, 0.60, 0.10, 0.10),
        ]
    ],
)
throat = loft(
    "Hackle",
    "up",
    [
        (0, f, h, w, d)
        for f, h, w, d in [
            (0.24, 0.42, 0.17, 0.15),
            (0.27, 0.52, 0.18, 0.16),
            (0.30, 0.65, 0.145, 0.127),
            (0.32, 0.75, 0.108, 0.097),
            (0.34, 0.83, 0.10, 0.10),
            (0.35, 0.90, 0.09, 0.085),
            (0.345, 0.933, 0.061, 0.056),
        ]
    ],
)
coat = join([body, throat])
activate(coat)
coat.data.remesh_voxel_size = 0.012
bpy.ops.object.voxel_remesh()
apply(coat, "SMOOTH", factor=0.6, iterations=3)
apply(coat, "DECIMATE", ratio=0.23)
bones = {
    "body": ((0, 0, 0.45), None),
    "neck": ((0, 0.20, 0.50), "body"),
    "head": ((0, 0.33, 0.78), "neck"),
    "tail": ((0, -0.28, 0.53), "body"),
}


def weights(x, f, h):
    neck = clamp((h - 0.47) / 0.23) * clamp((f - 0.12) / 0.14)
    head = clamp((h - 0.73) / 0.10) * neck
    return {"head": head, "neck": neck - head, "body": 1 - neck}


def plumage(x, f, h):
    n = noise.noise_vector(Vector((x * 12, f * 9, h * 14)))[0]
    gold = clamp((h - 0.49) * 3) * clamp((f + 0.03) * 4)
    return (
        0.37 + 0.13 * n + 0.10 * gold,
        0.126 + 0.045 * n + 0.11 * gold,
        0.044 + 0.02 * n + 0.024 * gold,
    )


parts = [(coat, plumage, None)]


def detail(name, axis, rows, color, bone):
    parts.append((loft(name, axis, rows, 14), color, bone))


def oval(name, x, f, h, w, l, d, color, bone):
    rows = []
    for i in range(11):
        a = (i / 10 - 0.5) * tau / 2
        r = max(0.01, cos(a))
        rows.append((x, f, h + d * sin(a), w * r, l * r))
    detail(name, "up", rows, color, bone)


for i in range(5):
    f = 0.28 + i * 0.032
    detail(
        "Comb point",
        "up",
        [
            (0, f, 0.912, 0.025, 0.037),
            (0, f, 0.945, 0.021, 0.030),
            (0, f + 0.006, 0.975 + 0.024 * sin(i * 0.9), 0.006, 0.008),
        ],
        (0.52, 0.034, 0.020),
        "head",
    )
detail(
    "Beak",
    "forward",
    [
        (0, 0.412, 0.856, 0.063, 0.037),
        (0, 0.464, 0.845, 0.046, 0.027),
        (0, 0.532, 0.824, 0.003, 0.004),
    ],
    (0.63, 0.39, 0.114),
    "head",
)
for side in [-1, 1]:
    suffix = "L" if side == 1 else "R"
    oval(
        "Wattle",
        side * 0.037,
        0.408,
        0.782,
        0.032,
        0.040,
        0.067,
        (0.54, 0.039, 0.022),
        "head",
    )
    oval(
        "Iris",
        side * 0.098,
        0.36,
        0.869,
        0.012,
        0.026,
        0.025,
        (0.71, 0.40, 0.099),
        "head",
    )
    oval(
        "Pupil",
        side * 0.109,
        0.36,
        0.869,
        0.005,
        0.015,
        0.016,
        (0.014, 0.009, 0.006),
        "head",
    )
    for i in range(7):
        # Overlapping tapered flight feathers lie along the folded wing.
        z = 0.40 + i * 0.023
        tip = -0.43 - i * 0.009
        detail(
            "Primary",
            "forward",
            [
                (side * 0.158, tip, z + 0.083, 0.006, 0.005),
                (side * 0.218, tip + 0.14, z + 0.036, 0.018, 0.030),
                (side * (0.26 - 0.0015 * i), -0.055, z, 0.029, 0.046),
                (side * 0.206, 0.155, z + 0.022, 0.029, 0.038),
            ],
            (0.21 + i * 0.020, 0.068 + i * 0.009, 0.025 + i * 0.003),
            "body",
        )
    for i in range(3):
        detail(
            "Tail fan",
            "forward",
            [
                (
                    side * (0.095 + 0.028 * i),
                    -0.66 + 0.031 * i,
                    0.85 - 0.036 * i,
                    0.005,
                    0.006,
                ),
                (side * (0.076 + 0.025 * i), -0.53, 0.81 - 0.04 * i, 0.051, 0.031),
                (side * (0.04 + 0.023 * i), -0.36, 0.65 - 0.014 * i, 0.057, 0.050),
                (side * 0.055, -0.24, 0.55, 0.034, 0.028),
            ],
            (0.073 + 0.03 * i, 0.049 + 0.013 * i, 0.032),
            "tail",
        )
    x = side * 0.10
    thigh = "thigh" + suffix
    shank = "shank" + suffix
    bones[thigh] = ((x, 0, 0.34), "body")
    bones[shank] = ((x, -0.032, 0.162), thigh)
    detail(
        "Feathered thigh",
        "up",
        [
            (x, -0.032, 0.15, 0.032, 0.030),
            (x, -0.024, 0.22, 0.066, 0.061),
            (x, 0.010, 0.31, 0.078, 0.085),
            (x, 0.0, 0.37, 0.059, 0.072),
        ],
        (0.31, 0.103, 0.036),
        thigh,
    )
    detail(
        "Shank",
        "up",
        [
            (x, 0.014, 0.028, 0.021, 0.019),
            (x, 0.007, 0.069, 0.016, 0.017),
            (x, -0.032, 0.162, 0.022, 0.025),
        ],
        (0.53, 0.328, 0.084),
        shank,
    )
    for spread in [-1, 0, 1]:
        detail(
            "Toe",
            "forward",
            [
                (x, 0.004, 0.027, 0.015, 0.012),
                (x + spread * 0.025, 0.064, 0.019, 0.010, 0.008),
                (x + spread * 0.055, 0.139 - 0.023 * abs(spread), 0.009, 0.003, 0.003),
            ],
            (0.59, 0.365, 0.11),
            shank,
        )
rig = armature("Cove hen", bones)
export("hen", parts, bones, rig, weights)
