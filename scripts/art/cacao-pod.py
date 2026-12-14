"""Two cacao pods, each hanging one unit from its local stem socket."""
from math import cos, pi, sin, tau
from pathlib import Path
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from animal_mesh import ROOT, EXPORT, mesh
import bpy


def pod(name, profile, furrow_depth, hook, phase):
    vertices, faces = [], []
    segments = 80
    for row, (depth, radius) in enumerate(profile):
        for side in range(segments):
            angle = tau * side / segments
            flesh = sin(pi * max(0, (depth - .09) / .91)) ** .55
            path = angle + .22 * sin(pi * depth) + .053 * sin(3 * angle + 4 * depth + phase)
            # Five pairs of uneven ribs turn together down the length of the pod.
            lobe = cos(5 * path)
            ridge = (.5 + .5 * cos(10 * path + .32 * sin(5 * path))) ** 1.5
            furrow = (.5 - .5 * lobe) ** 5
            ripple = .028 * sin(7 * angle + phase + 12 * depth)
            rind = flesh * (furrow_depth * (ridge - .43) - .11 * furrow + ripple)
            r = radius * (1 + rind)
            # Bent peduncle broadens into a woody cushion against the trunk.
            bend = .031 * sin(pi * min(1, depth / .13)) + hook * depth ** 3
            vertices.append((r * cos(angle) + bend, r * .9 * sin(angle), -depth))
            if row:
                here = row * segments + side
                after = row * segments + (side + 1) % segments
                faces.append((here - segments, after - segments, after, here))

    faces.extend([tuple(range(segments)), tuple(range(len(vertices) - segments, len(vertices)))])
    obj = mesh(name, vertices, faces)
    for polygon in obj.data.polygons:
        polygon.use_smooth = True
    return obj


bpy.ops.wm.read_factory_settings(use_empty=True)
socket = [(0, .039), (.018, .047), (.04, .028), (.074, .025), (.098, .044)]
hooked = pod("Hooked", socket + [
    (.12,.10),(.16,.173),(.22,.225),(.31,.261),(.41,.277),(.51,.275),
    (.62,.255),(.73,.216),(.82,.167),(.89,.116),(.94,.071),(.977,.032),(1,.005)
], .32, .117, .4)
round_pod = pod("Blunt", socket + [
    (.12,.13),(.15,.206),(.21,.273),(.30,.309),(.42,.317),(.54,.298),
    (.65,.268),(.76,.228),(.85,.176),(.92,.119),(.963,.082),(.99,.046),(1,.009)
], .20, -.041, 1.9)
# Side by side in the source file. Geometry remains in each fruit's socket frame.
hooked.location.x, round_pod.location.x = -.44, .44
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / "scripts/art/cacao-pod.blend"), compress=True)
bpy.ops.export_scene.gltf(filepath=str(EXPORT / "cacao-pod.glb"), export_materials="NONE",
                          export_texcoords=False, export_animations=False)
