"""Rebuild the Cove's dairy cow: blender -b -noaudio -P scripts/art/cove-cow.py

Authoring coordinates are lateral, forward, height (metres). Cross sections set
the animal's outline. A voxel union joins the shoulder, barrel and haunches
before skinning; both exports use the same joints and rest pose.
"""

from pathlib import Path
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from animal_mesh import activate, apply, armature, clamp, export, join, loft
from math import sin, cos, tau
from mathutils import Vector, noise
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)

# From the tailhead along the topline through the poll to the muzzle.
skin = [
    loft(
        "Coat",
        "forward",
        [
            (0, f, (hi + lo) / 2, w, (hi - lo) / 2)
            for f, hi, lo, w in [
                (-1.04, 1.19, 0.92, 0.11),
                (-0.95, 1.37, 0.74, 0.245),
                (-0.78, 1.43, 0.67, 0.33),
                (-0.57, 1.39, 0.57, 0.345),
                (-0.28, 1.36, 0.51, 0.36),
                (0.05, 1.37, 0.53, 0.37),
                (0.32, 1.41, 0.59, 0.34),
                (0.54, 1.46, 0.64, 0.29),
                (0.71, 1.4, 0.72, 0.24),
                (0.88, 1.38, 0.84, 0.195),
                (1.04, 1.43, 0.99, 0.15),
                (1.17, 1.51, 1.08, 0.16),
                (1.29, 1.49, 1.04, 0.175),
                (1.4, 1.41, 1.02, 0.145),
                (1.53, 1.27, 0.98, 0.114),
                (1.64, 1.16, 0.96, 0.124),
                (1.68, 1.12, 1.0, 0.094),
            ]
        ],
    )
]
legs = []
for fore, station in [(True, 0.5), (False, -0.69)]:
    for side in [-1, 1]:
        x = side * 0.225
        name = ("fore" if fore else "hind") + ("L" if side == 1 else "R")
        knee = station + (0.015 if fore else -0.12)
        legs.append((name, x, station, knee))
        skin.append(
            loft(
                name,
                "up",
                [
                    (x, station, 0.062, 0.052, 0.075),
                    (x, station - 0.015, 0.135, 0.047, 0.056),
                    (x, knee - 0.018, 0.25, 0.036, 0.045),
                    (x, knee, 0.43, 0.052, 0.063),
                    (x, station + (0.005 if fore else 0.10), 0.67, 0.075, 0.10),
                    (x, station + 0.032, 0.87, 0.116, 0.16),
                    (x * 0.9, station, 1.05, 0.145, 0.2),
                    (x * 0.87, station, 1.23, 0.109, 0.14),
                ],
            )
        )
skin.append(
    loft(
        "Udder",
        "forward",
        [
            (0, f, h, w, d)
            for f, h, w, d in [
                (-0.82, 0.64, 0.06, 0.08),
                (-0.69, 0.59, 0.16, 0.14),
                (-0.52, 0.57, 0.19, 0.16),
                (-0.33, 0.59, 0.16, 0.12),
                (-0.21, 0.63, 0.07, 0.06),
            ]
        ],
    )
)
coat = join(skin)
activate(coat)
coat.data.remesh_voxel_size = 0.018
bpy.ops.object.voxel_remesh()
apply(coat, "SMOOTH", factor=0.65, iterations=4)
apply(coat, "DECIMATE", ratio=0.37)

bones = {
    "body": ((0, 0, 1), None),
    "neck": ((0, 0.58, 1.17), "body"),
    "head": ((0, 1.16, 1.27), "neck"),
    "jaw": ((0, 1.26, 1.12), "head"),
    "tail": ((0, -0.97, 1.24), "body"),
}
for name, x, f, knee in legs:
    bones[name] = ((x, f, 0.92), "body")
    bones[name + "Shin"] = ((x, knee, 0.43), name)
    bones[name + "Hoof"] = ((x, f, 0.06), name + "Shin")
for sign, label in [(-1, "R"), (1, "L")]:
    bones["ear" + label] = ((sign * 0.12, 1.19, 1.37), "head")

rig = armature("Cove dairy cow", bones)


def weights(x, f, h):
    head = clamp((f - 1.02) / 0.22)
    neck = clamp((f - 0.45) / 0.40)
    result = {"head": head, "neck": (1 - head) * neck, "body": (1 - head) * (1 - neck)}
    if h < 1.12 and abs(x) > 0.075 and f < 0.86:
        name, lateral, station, knee = min(
            legs, key=lambda leg: (x - leg[1]) ** 2 + (f - leg[2]) ** 2
        )
        leg = clamp((1.12 - h) / 0.38) * clamp((0.31 - abs(f - station)) / 0.12)
        shin = clamp((0.52 - h) / 0.17)
        result = {key: value * (1 - leg) for key, value in result.items()}
        result[name] = leg * (1 - shin)
        hoof = clamp((0.145 - h) / 0.065)
        result[name + "Shin"] = leg * shin * (1 - hoof)
        result[name + "Hoof"] = leg * shin * hoof
    return result


def coat_color(x, f, h):
    if -.79 < f < -.32 and h < .54 and abs(x) < .17:
        return (.64, .36, .29)
    p = Vector((x * 2.9 + .7, f * 2.3, h * 2.7))
    field = noise.noise_vector(p)[0] + 0.22 * noise.noise_vector(p * 3)[1]
    cream = (
        clamp((field + 0.09) * 16)
        if f < 0.96
        else clamp((0.09 - abs(x)) / 0.06) * clamp((1.54 - f) * 8)
    )
    shade = 0.91 + 0.17 * noise.noise_vector(p * 5)[2]
    return tuple(
        shade * (a + (b - a) * cream)
        for a, b in zip((0.023, 0.022, 0.021), (0.91, 0.875, 0.79))
    )


# Assemble all topology before assigning vertex groups. This also keeps the
# paint and joint assignments tied to stable vertex indices during export.
parts = [(coat, coat_color, None)]


def detail(name, axis, rows, color, bone):
    parts.append((loft(name, axis, rows, 16), color, bone))


def oval(name, x, f, h, rx, rf, rh, color, bone):
    rows = []
    for i in range(11):
        angle = -tau / 4 + tau / 2 * i / 10
        r = max(0.015, cos(angle))
        rows.append((x, f, h + rh * sin(angle), rx * r, rf * r))
    detail(name, "up", rows, color, bone)


for sign, label in [(-1, "R"), (1, "L")]:

    def side_rows(rows):
        return [(sign * x, f, h, a, b) for x, f, h, a, b in rows]

    detail(
        "Ear",
        "side",
        side_rows(
            [
                (0.12, 1.21, 1.37, 0.056, 0.05),
                (0.21, 1.17, 1.38, 0.092, 0.063),
                (0.31, 1.13, 1.40, 0.078, 0.053),
                (0.405, 1.10, 1.43, 0.019, 0.011),
            ]
        ),
        (0.34, 0.15, 0.079),
        "ear" + label,
    )
    oval("Inner ear", sign * .247, 1.214, 1.397, .10, .034, .026,
         (.43, .255, .21), "ear" + label)
    detail(
        "Horn",
        "side",
        side_rows(
            [
                (0.096, 1.19, 1.465, 0.047, 0.046),
                (0.15, 1.18, 1.49, 0.039, 0.038),
                (0.205, 1.15, 1.53, 0.029, 0.03),
                (0.25, 1.15, 1.59, 0.018, 0.022),
                (0.265, 1.18, 1.645, 0.003, 0.003),
            ]
        ),
        (0.58, 0.45, 0.28),
        "head",
    )
    oval(
        "Eye socket",
        sign * 0.15,
        1.321,
        1.32,
        0.024,
        0.047,
        0.035,
        (0.08, 0.041, 0.027),
        "head",
    )
    oval(
        "Eye",
        sign * 0.168,
        1.326,
        1.32,
        0.011,
        0.034,
        0.023,
        (0.021, 0.013, 0.008),
        "head",
    )
    oval(
        "Catchlight",
        sign * 0.178,
        1.338,
        1.329,
        0.002,
        0.007,
        0.005,
        (0.68, 0.64, 0.51),
        "head",
    )
    oval(
        "Nostril",
        sign * 0.077,
        1.686,
        1.085,
        0.031,
        0.012,
        0.019,
        (0.026, 0.017, 0.014),
        "head",
    )
    for f in [-0.62, -0.48]:
        oval(
            "Teat",
            sign * 0.079,
            f,
            0.433,
            0.024,
            0.026,
            0.061,
            (0.59, 0.32, 0.23),
            "body",
        )
oval("Lower lip", 0, 1.565, 1.003, .116, .132, .047, (.18,.112,.096), "jaw")
oval("Muzzle", 0, 1.636, 1.065, 0.13, 0.069, 0.084, (0.20, 0.126, 0.10), "head")
detail(
    "Tail",
    "up",
    [
        (0.035, -1.025, 0.33, 0.032, 0.03),
        (0.03, -1.06, 0.49, 0.024, 0.021),
        (0.035, -1.08, 0.78, 0.018, 0.02),
        (0.022, -1.06, 1.04, 0.026, 0.027),
        (0, -0.97, 1.29, 0.048, 0.049),
    ],
    (0.29, 0.12, 0.05),
    "tail",
)
oval(
    "Tail switch",
    0.035,
    -1.029,
    0.33,
    0.044,
    0.042,
    0.116,
    (0.085, 0.045, 0.023),
    "tail",
)
for name, x, f, knee in legs:
    for digit in [-1, 1]:
        oval(
            "Claw",
            x + digit * 0.029,
            f + 0.02,
            0.06,
            0.03,
            0.089,
            0.058,
            (0.080, 0.058, 0.040),
            name + "Hoof",
        )

def hide(obj, x, f, h):
    # Carry the hair region through both exports. Muzzle, pink skin, eyes
    # and horn retain their own paint on solid-coated herd members.
    name = obj.name.split(".")[0]
    if name == "Coat" and -.79 < f < -.32 and h < .54 and abs(x) < .17:
        return 0
    if name not in ("Coat", "Ear", "Tail", "Tail switch"):
        return 0
    grain = noise.noise_vector(Vector((x * 6, f * 6, h * 9)))[2]
    return .85 + .07 * grain + .07 * clamp(h / 1.4)


export("cow", parts, bones, rig, weights, hide=hide)
