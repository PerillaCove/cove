"""Build the Cove's beach stones and the fractured outcrop on its west bank."""
from pathlib import Path
from math import cos, sin, tau
import sys
import json
import bpy

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from animal_mesh import ROOT, EXPORT, mesh

bpy.ops.wm.read_factory_settings(use_empty=True)
# Profiles share their broad edge with the distant stone; shoulders and joints
# distinguish rounded water-worn float from rock still bedded in the bank.
forms = {
    "block": [(-.85,.43),(-.59,.87),(-.19,1),(.18,.96),(.48,.77),(.65,.33)],
    "slab": [(-.85,.74),(-.53,1),(-.09,.98),(.02,.91),(.13,.95),(.43,.81),(.54,.48)],
    "ledge": [(-.9,.7),(-.53,1),(-.21,.98),(-.10,.83),(.03,.92),(.36,.82),(.49,.48)],
}
opening = {}
sides = 36

def finish_stone(name, verts, bevel_width, smooth):
    faces = []
    for k in range(sides, len(verts)):
        row, side = divmod(k, sides)
        n = row * sides + (side + 1) % sides
        faces.append((k - sides, n - sides, n, k))
    faces.extend([tuple(reversed(range(sides))), tuple(range(len(verts) - sides, len(verts)))])
    # The opening mesh uses the same bedding and silhouette, in glTF axes.
    opening[name] = [round(v * 1000) for x, y, z in verts[::3] for v in (x, z, -y)]
    obj = mesh(name, verts, faces)
    bevel = obj.modifiers.new("Weathered arrises", "BEVEL")
    bevel.width = bevel_width
    bevel.segments = 2
    for poly in obj.data.polygons:
        poly.use_smooth = smooth
    obj.modifiers.new("Bedding normals", "WEIGHTED_NORMAL")

for idx,(name,profile) in enumerate(forms.items()):
    verts = []
    for row,(height,radius) in enumerate(profile):
        for i in range(sides):
            a=tau*i/sides
            x,y=cos(a),sin(a)
            # Broken, slightly squared edges; consistent bedding across the face.
            shape=lambda v: (1 if v>=0 else -1)*abs(v)**(.82 if name=="block" else .65)
            fracture=.92+.07*cos(3*a+idx)+.045*sin(7*a+.2*row)
            # Two planes of broken bedding cut into one shoulder of a ledge.
            joint = max(0, cos(a - .53*idx))**8 * max(0, 1 - abs(height + .05)*2.8)
            fracture -= joint * (.07 if name == "block" else .24)
            x=shape(x)*radius*fracture
            y=shape(y)*radius*(1+.065*sin(5*a+.3*row))
            z=height+.18*x-.10*y+.07*sin(4*a+.4*row) - joint*.08 + .031*cos(8*a+height)
            verts.append((x+.075*height,y,z))
    finish_stone(name, verts, .07 if name == "block" else .035, True)

# A diagonal fracture takes a bite out of the seaward face. Its high shoulder
# dives back into the headland and the other end breaks off into talus.
rim = [(1.04,.03),(.95,.59),(.59,.92),(.16,.87),(-.04,.57),(-.27,.93),
       (-.73,.79),(-1.04,.32),(-.94,-.47),(-.51,-.89),(.28,-.97),(.83,-.65)]
beds = [(-1.08,.82),(-.66,1),(-.02,.97),(.21,.92),(.29,.96),(.65,.84),(.83,.66)]
verts = []
for row, (height, radius) in enumerate(beds):
    for i in range(sides):
        j, tick = divmod(i, 3)
        t = tick / 3
        a, b = rim[j], rim[(j + 1) % len(rim)]
        x, y = [a[k] + (b[k] - a[k]) * t for k in (0, 1)]
        chip = sin(t * 3.14159) * (.022 + .016 * cos(i + row))
        x = x * (radius - chip) + .18 * height
        y = y * (radius - chip) - .16 * height
        z = height + .36 * x - .21 * y
        verts.append((x, y, z))
finish_stone("spur", verts, .032, False)

bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/"scripts/art/shore-stone.blend"),compress=True)
bpy.ops.export_scene.gltf(filepath=str(EXPORT/"shore-stone.glb"),export_apply=True,export_materials="NONE",export_texcoords=False,export_animations=False)

proxy_path = ROOT / "src/scene3d/shore-stone-rings.json"
proxy_path.write_text(json.dumps({"sides": sides // 3, "forms": opening}, separators=(",", ":")) + "\n")
