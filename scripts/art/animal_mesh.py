from math import sin, cos, tau
from pathlib import Path
import bmesh
import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
EXPORT = ROOT / "public/cove"


def point(x, forward, height):
    return (x, -forward, height)


def mesh(name, vertices, faces):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    bm = bmesh.new()
    bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(data)
    bm.free()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    return obj


def loft(name, axis, rows, segments=24):
    # Each section gives its centre and the two transverse radii.
    verts, faces = [], []
    for x, f, h, a, b in rows:
        for i in range(segments):
            u, v = a * cos(tau * i / segments), b * sin(tau * i / segments)
            offsets = {"forward": (u, 0, v), "up": (u, v, 0), "side": (0, u, v)}
            dx, df, dh = offsets[axis]
            verts.append(point(x + dx, f + df, h + dh))
    for row in range(len(rows) - 1):
        for i in range(segments):
            j = row * segments + i
            k = row * segments + (i + 1) % segments
            faces.append((j, k, k + segments, j + segments))
    faces += [tuple(range(segments)), tuple(range(len(verts) - segments, len(verts)))]
    return mesh(name, verts, faces)


def activate(obj):
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def apply(obj, kind, **props):
    activate(obj)
    mod = obj.modifiers.new(kind, kind)
    for key, value in props.items():
        setattr(mod, key, value)
    bpy.ops.object.modifier_apply(modifier=mod.name)


def join(objects):
    activate(objects[0])
    for obj in objects:
        obj.select_set(True)
    bpy.ops.object.join()
    return objects[0]


def clamp(t):
    return max(0, min(1, t))


def armature(name, bones):
    arm = bpy.data.armatures.new(name + " skeleton")
    rig = bpy.data.objects.new(name, arm)
    bpy.context.collection.objects.link(rig)
    activate(rig)
    bpy.ops.object.mode_set(mode="EDIT")
    for name, (origin, parent) in bones.items():
        bone = arm.edit_bones.new(name)
        bone.head = point(*origin)
        bone.tail = bone.head + Vector((0, 0.1, 0))
        if parent:
            bone.parent = arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")

    return rig


def export(species, parts, bones, rig, weights, hide=None):
    verts, faces, paints = [], [], []
    hide_values = []
    for obj, color, bone in parts:
        offset = len(verts)
        for vertex in obj.data.vertices:
            co = tuple(vertex.co)
            verts.append(co)
            x, y, h = co
            if hide:
                hide_values.append(hide(obj, x, -y, h))
            paints.append(
                (
                    color(x, -y, h) if callable(color) else color,
                    {bone: 1} if bone else weights(x, -y, h),
                )
            )
        faces.extend(
            tuple(offset + i for i in poly.vertices) for poly in obj.data.polygons
        )
        bpy.data.objects.remove(obj, do_unlink=True)
    animal = mesh(species, verts, faces)
    groups = {name: animal.vertex_groups.new(name=name) for name in bones}
    weighted = bmesh.new()
    weighted.from_mesh(animal.data)
    deform = weighted.verts.layers.deform.verify()
    for vert in weighted.verts:
        for name, weight in paints[vert.index][1].items():
            if weight > 0.001:
                vert[deform][groups[name].index] = weight
    weighted.to_mesh(animal.data)
    weighted.free()
    colors = animal.data.color_attributes.new(
        name="Coat color", type="BYTE_COLOR", domain="POINT"
    )
    for index, (color, _) in enumerate(paints):
        colors.data[index].color = (*color, 1)
    if hide:
        mask = animal.data.attributes.new(name="_hide", type="FLOAT", domain="POINT")
        mask.data.foreach_set("value", hide_values)
    for face in animal.data.polygons:
        face.use_smooth = True
    animal.name = species + " skin"
    animal.parent = rig
    modifier = animal.modifiers.new("Skin", "ARMATURE")
    modifier.object = rig
    material = bpy.data.materials.new(species + " surface")
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = 0.79
    vertex = material.node_tree.nodes.new("ShaderNodeVertexColor")
    vertex.layer_name = "Coat color"
    material.node_tree.links.new(vertex.outputs["Color"], shader.inputs["Base Color"])
    animal.data.materials.clear()
    animal.data.materials.append(material)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(
        filepath=str(ROOT / f"scripts/art/cove-{species}.blend"), compress=True
    )
    for tier in ["detail", "base"]:
        if tier == "base":
            apply(animal, "DECIMATE", ratio=0.24)
        bpy.ops.export_scene.gltf(
            filepath=str(EXPORT / f"{species}-{tier}.glb"),
            export_animations=False,
            export_attributes=hide is not None,
            export_vertex_color="ACTIVE",
            export_texcoords=False,
        )
