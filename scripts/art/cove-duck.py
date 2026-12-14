"""Rebuild the Muscovy with blender -b --factory-startup -P scripts/art/cove-duck.py."""
from pathlib import Path
from math import cos, sin, pi
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from animal_mesh import activate, apply, armature, clamp, export, join, loft
import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
parts = []
bones = {"body": ((0, 0, 0.1), None), "neck": ((0, 0.29, 0.17), "body")}
ink = (0.025, 0.043, 0.048)
ivory = (0.83, 0.80, 0.69)
face = (0.33, 0.052, 0.040)


def form(name, rows, color, joint="body", axis="forward", segments=24):
    parts.append((loft(name, axis, rows, segments), color, joint))


def oval(name, x, f, h, w, length, depth, color, joint):
    rows = []
    rings = 10 if max(w, length, depth) > .05 else 6
    for i in range(rings + 1):
        a = (i / rings - 0.5) * pi
        r = max(0.01, cos(a))
        rows.append((x, f + length*sin(a), h, w*r, depth*r))
    form(name, rows, color, joint, segments=2*rings)


def plumage(x, f, h):
    # Dark teal mantle above a lighter, faintly barred breast.
    glint = .5 + .5 * sin(8 * f + 5 * h)
    scallop = .035*sin(41*h + 3*sin(24*f)) + .021*cos(50*x + 19*f)
    bib = clamp((f - .14 - abs(x)*.52 + scallop)*6) * clamp((.51 - h + scallop)*17)
    mantle = (.019 + .016*glint, .036 + .042*glint, .047 + .039*glint)
    base = [a + (b-a)*bib for a,b in zip(mantle,ivory)]
    # Caruncles join the skin around the eye and narrow toward the bill.
    eye = ((f-.516)/.105)**2 + ((h-.509)/.046)**2
    mask = clamp((1.12-eye+scallop)*3.2) * clamp((abs(x)-.058)*32)
    return tuple(a + (b-a)*mask for a,b in zip(base,face))


form("Keel and breast", [(0,-.77,.18,.015,.014),(0,-.58,.16,.16,.08),
    (0,-.35,.11,.25,.17),(0,-.04,.08,.30,.22),(0,.19,.10,.28,.22),
    (0,.36,.14,.21,.19),(0,.46,.22,.14,.12),(0,.49,.26,.06,.06)], plumage)
form("Curved throat", [(0,.28,.10,.16,.14),(0,.33,.21,.17,.14),
    (0,.38,.34,.13,.12),(0,.41,.46,.105,.11),(0,.43,.51,.09,.09)],
    ivory,"neck","up")
form("Crown", [(0,.294,.49,.035,.037),(0,.333,.507,.100,.09),
     (0,.40,.522,.137,.108),(0,.474,.514,.144,.110),(0,.537,.495,.121,.086),
     (0,.592,.478,.087,.055),(0,.625,.467,.059,.037)],ink,"neck")
body = join([obj for obj, _, _ in parts])
activate(body)
body.data.remesh_voxel_size = .014
bpy.ops.object.voxel_remesh()
apply(body, "SMOOTH", factor=.68, iterations=3)
apply(body, "DECIMATE", ratio=.31)
parts = [(body,plumage,None)]

def neck_weights(x,f,h):
    neck = clamp((h-.18)/.19) * clamp((f-.17)/.13)
    return {"body":1-neck, "neck":neck}

form("Spatulate bill",[(0,.54,.48,.078,.045),(0,.62,.465,.067,.033),
    (0,.74,.45,.085,.025),(0,.79,.443,.063,.022),(0,.80,.441,.02,.014)],
    (.55,.32,.27),"neck")
for side,suffix in [(-1,"R"),(1,"L")]:
    oval("Dark eye",side*.140,.484,.530,.011,.021,.018,(.008,.006,.004),"neck")
    oval("Eye glint",side*.150,.490,.537,.003,.006,.005,(.75,.83,.73),"neck")
    oval("Naris",side*.039,.631,.485,.014,.025,.006,(.077,.048,.052),"neck")
    for i in range(5):
        oval("Caruncle",side*(.132-.011*i),.518+i*.018,.496+.012*cos(i),
             .014,.017,.011,(.30+.025*cos(i),.050,.035),"neck")
    # Each primary sweeps back against the narrowing flank. The pale band
    # crosses the wing coverts and ends before the exposed flight tips.
    for i in range(7):
        h = .077+i*.023
        sweep = .016*i
        pigment = (.026+.002*i,.060+.009*i,.068+.006*i)
        form("Folded primary", [
             (side*(.092+.008*i),-.706+sweep,h+.10,.005,.005),
             (side*(.187+.005*i),-.52+sweep,h+.065,.022,.027),
             (side*(.242+.002*i),-.33+sweep,h+.029,.036,.036),
             (side*(.270-.004*i),-.11+sweep,h,.037,.042),
             (side*(.243-.007*i),.156,h+.003,.016,.022)],pigment,segments=14)
    for row in range(2):
        for i in range(6):
            f = -.33 + i*.080 + row*.022
            h = .139 + .065*row + .043*sin(pi*i/5)
            flank = .244 + .044*sin(pi*(i+.45)/6) - row*.029
            def covert(x,forward,height,row=row,h=h,f=f):
                fleck = .5+.5*cos(62*(forward-f)+31*(height-h))
                pale = clamp((.080-abs(forward+.105))*22) * (.66+.20*row)
                dark = (.039+.022*fleck,.079+.043*fleck,.087+.044*fleck)
                return tuple(a + (b-a)*pale for a,b in zip(dark,ivory))
            form("Wing covert",[(side*(flank-.023),f-.153,h-.028,.004,.004),
                (side*flank,f-.070,h-.012,.021,.031),
                (side*flank,f+.014,h+.015,.027,.039),
                (side*(flank-.034),f+.095,h+.039,.014,.014)],covert,segments=12)
    leg="paddle"+suffix
    x=side*.15
    bones[leg]=((x,-.08,-.02),"body")
    form("Tarsus",[(x,-.10,-.19,.021,.024),(x,-.12,-.12,.028,.028),
         (x,-.08,-.01,.036,.038)],(.49,.25,.08),leg,"up")
    form("Webbed foot",[(x,-.14,-.19,.023,.021),(x,-.055,-.21,.046,.017),
         (x,.045,-.22,.083,.012),(x,.08,-.22,.071,.007)],(.50,.26,.09),leg)

oval("Bill nail",0,.777,.455,.039,.029,.015,(.20,.134,.135),"neck")
for i in range(-2,3):
    x = i * .045
    form("Tail fan", [(x*1.4,-.80+.017*abs(i),.205,.007,.004),
         (x*1.25,-.68,.204,.043,.012),(x,-.48,.197,.05,.028)],
         (.026,.047+.008*abs(i),.056), segments=12)
rig=armature("Cove Muscovy",bones)
export("duck",parts,bones,rig,neck_weights)
