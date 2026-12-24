"""Modelling kit for the Doors sets.

Blender is Z-up and the doorway frame maps to it like this: the sill is the origin, the hallway is
towards -Y and the room opens towards +Y. Sizes are in metres. Export converts to three.js axes.

Everything a script creates joins one static mesh, except what it hands to `part` or `glow`.
Vertex colour carries the display colour in RGB and a line ID in alpha: wherever two neighbouring
IDs differ, the site draws an ink line.
"""

import json
import math
import os
import random
import sys
import time

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

ASSETS = os.path.join(os.path.dirname(__file__), "..", "src", "assets")
CACHE = os.path.join(os.path.dirname(__file__), ".cache")
DRAFT = "--draft" in sys.argv
INK = "ink"
DENSITY = "density"

_static = []
_parts = []
_anchors = []
_lights = {"a": [], "b": []}
_ids = 0


def reset(seed=7):
    global _ids
    bpy.ops.wm.read_factory_settings(use_empty=True)
    random.seed(seed)
    _static.clear()
    _parts.clear()
    _anchors.clear()
    _lights["a"].clear()
    _lights["b"].clear()
    _ids = 0


def next_id():
    global _ids
    _ids += 1
    return ((_ids * 67) % 251 + 3) / 255


def rgb(value):
    value = value.lstrip("#")
    return tuple(int(value[i : i + 2], 16) / 255 for i in (0, 2, 4))


# ---------------------------------------------------------------- colour


def paint(obj, color, faces=None, seam=None):
    """Colours an object, or only the faces a predicate accepts.

    `seam="face"` outlines each face, `seam="none"` leaves the surface without any lines.
    """
    mesh = obj.data
    layer = mesh.color_attributes.get(INK) or mesh.color_attributes.new(INK, "FLOAT_COLOR", "CORNER")
    shared = 0.0 if seam == "none" else next_id()
    r, g, b = rgb(color)
    for polygon in mesh.polygons:
        if faces and not faces(polygon):
            continue
        line = next_id() if seam == "face" else shared
        for corner in polygon.loop_indices:
            layer.data[corner].color = (r, g, b, line)
    return obj


def tile(obj, x, y, faces=None):
    """Splits upward faces into a grid of panels that each get their own outline."""
    slice_mesh(obj, "x", x)
    slice_mesh(obj, "y", y)
    mesh = obj.data
    layer = mesh.color_attributes[INK]
    lines = {}
    for polygon in mesh.polygons:
        centre = obj.matrix_world @ polygon.center
        normal = obj.matrix_world.to_3x3() @ polygon.normal
        if normal.z < 0.7 or (faces and not faces(centre)):
            continue
        cell = (math.floor(centre.x / x), math.floor(centre.y / y))
        lines.setdefault(cell, next_id())
        for corner in polygon.loop_indices:
            r, g, b, _ = layer.data[corner].color
            layer.data[corner].color = (r, g, b, lines[cell])
    return obj


def texels(objects, density):
    """Scales the share of the light atlas some objects get. 1 is the default, 0.3 suits big floors."""
    for obj in objects if isinstance(objects, (list, tuple)) else [objects]:
        mesh = obj.data
        layer = mesh.attributes.get(DENSITY) or mesh.attributes.new(DENSITY, "FLOAT", "FACE")
        layer.data.foreach_set("value", [density - 1] * len(mesh.polygons))
    return objects


def facing(axis, sign=1, limit=0.7):
    """Predicate for `paint`: faces pointing along an axis, for example the top of a box."""
    return lambda polygon: polygon.normal["xyz".index(axis)] * sign > limit


# ---------------------------------------------------------------- shapes


def adopt(mesh, name="mesh", at=(0, 0, 0), rot=(0, 0, 0), color="#ffffff", smooth=0, seam=None):
    """Adds a mesh you built yourself to the set. `smooth` is the largest angle that stays soft."""
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.matrix_world = Matrix.Translation(at) @ Euler(rot).to_matrix().to_4x4()
    if smooth:
        mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
        mesh.set_sharp_from_angle(angle=math.radians(smooth))
    paint(obj, color, seam=seam)
    _static.append(obj)
    return obj


def _from_bmesh(bm, name, at, rot, color, smooth, seam=None):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    return adopt(mesh, name, at, rot, color, smooth, seam)


def box(size, at=(0, 0, 0), color="#ffffff", rot=(0, 0, 0), bevel=0.0, name="box", centred=False, seam=None):
    """A box standing on `at`. Pass `centred=True` to place it by its middle instead."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    lift = 0 if centred else 0.5
    for vert in bm.verts:
        vert.co = Vector((vert.co.x * size[0], vert.co.y * size[1], (vert.co.z + lift) * size[2]))
    if bevel:
        width = min(bevel, min(size) * 0.45)
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=width, segments=2, profile=0.6, affect="EDGES")
    return _from_bmesh(bm, name, at, rot, color, 40 if bevel else 0, seam)


def sheet(size, at=(0, 0, 0), color="#ffffff", rot=(0, 0, 0), name="sheet", seam=None):
    """A flat rectangle centred on `at`, facing up before rotation."""
    w, h = size[0] / 2, size[1] / 2
    bm = bmesh.new()
    bm.faces.new([bm.verts.new((x, y, 0)) for x, y in ((-w, -h), (w, -h), (w, h), (-w, h))])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    return adopt(mesh, name, at, rot, color, 0, seam)


def cylinder(radius, height, at=(0, 0, 0), color="#ffffff", rot=(0, 0, 0), sides=24, top=None, bevel=0.0, name="cyl"):
    """A cylinder or cone standing on `at`, along its local Z."""
    bm = bmesh.new()
    top = radius if top is None else top
    bmesh.ops.create_cone(bm, cap_ends=True, segments=sides, radius1=radius, radius2=top, depth=height)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, height / 2))
    if bevel:
        rims = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-6]
        bmesh.ops.bevel(bm, geom=rims, offset=bevel, segments=2, profile=0.6, affect="EDGES")
    return _from_bmesh(bm, name, at, rot, color, 40)


def sphere(radius, at=(0, 0, 0), color="#ffffff", scale=(1, 1, 1), detail=2, rot=(0, 0, 0), name="sphere"):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=detail, radius=radius)
    for vert in bm.verts:
        vert.co = Vector((vert.co.x * scale[0], vert.co.y * scale[1], vert.co.z * scale[2]))
    return _from_bmesh(bm, name, at, rot, color, 180)


def prism(outline, depth, at=(0, 0, 0), color="#ffffff", rot=(0, 0, 0), bevel=0.0, name="prism", holes=()):
    """Extrudes a 2D outline drawn in the XZ plane towards +Y. Outlines may be concave."""
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "2D"
    curve.fill_mode = "BOTH"
    curve.extrude = depth / 2 - bevel
    curve.bevel_depth = bevel
    curve.bevel_resolution = 1
    curve.offset = -bevel
    for loop in (outline, *holes):
        spline = curve.splines.new("POLY")
        spline.points.add(len(loop) - 1)
        for point, (x, z) in zip(spline.points, loop):
            point.co = (x, z, 0, 1)
        spline.use_cyclic_u = True
    holder = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(holder)
    bpy.context.view_layer.update()
    mesh = bpy.data.meshes.new_from_object(holder.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(holder)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    for vert in bm.verts:
        x, z, y = vert.co
        vert.co = Vector((x, depth / 2 - y, z))
    return _from_bmesh(bm, name, at, rot, color, 30)


def lathe(profile, at=(0, 0, 0), color="#ffffff", rot=(0, 0, 0), sides=28, name="lathe"):
    """Spins an (radius, height) profile around Z."""
    bm = bmesh.new()
    rings = []
    for radius, height in profile:
        if radius < 1e-5:
            rings.append([bm.verts.new((0, 0, height))])
            continue
        rings.append(
            [
                bm.verts.new((radius * math.cos(a), radius * math.sin(a), height))
                for a in (2 * math.pi * i / sides for i in range(sides))
            ]
        )
    for low, high in zip(rings, rings[1:]):
        for i in range(sides):
            j = (i + 1) % sides
            quad = [low[i % len(low)], low[j % len(low)], high[j % len(high)], high[i % len(high)]]
            corners = list(dict.fromkeys(quad))
            if len(corners) > 2:
                bm.faces.new(corners)
    return _from_bmesh(bm, name, at, rot, color, 38)


def tube(points, radius, at=(0, 0, 0), color="#ffffff", sides=10, curved=True, closed=False, name="tube", steps=8):
    """A pipe or cable through points, `steps` from one to the next. `radius` may be one value per point."""
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = 1
    curve.bevel_resolution = max(0, sides // 4 - 1)
    curve.resolution_u = steps
    curve.use_fill_caps = True
    spline = curve.splines.new("NURBS" if curved else "POLY")
    spline.points.add(len(points) - 1)
    for index, (point, co) in enumerate(zip(spline.points, points)):
        point.co = (*co, 1)
        point.radius = radius if isinstance(radius, (int, float)) else radius[index]
    if curved:
        spline.use_endpoint_u = True
        spline.order_u = min(4, len(points))
    spline.use_cyclic_u = closed
    holder = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(holder)
    bpy.context.view_layer.update()
    mesh = bpy.data.meshes.new_from_object(holder.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(holder)
    return adopt(mesh, name, at, (0, 0, 0), color, 50)


def text(value, size, depth, at=(0, 0, 0), color="#ffffff", rot=(0, 0, 0), font=None, align="CENTER", name="text"):
    """Lettering in the XZ plane that faces the hallway (-Y), printed if it has no depth. It stays free of lines."""
    curve = bpy.data.curves.new(name, "FONT")
    curve.body = value
    curve.size = size
    curve.extrude = depth / 2
    curve.align_x = align
    curve.align_y = "CENTER"
    curve.resolution_u = 3
    if font:
        curve.font = bpy.data.fonts.load(font, check_existing=True)
    holder = bpy.data.objects.new(name, curve)
    bpy.context.collection.objects.link(holder)
    bpy.context.view_layer.update()
    mesh = bpy.data.meshes.new_from_object(holder.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(holder)
    mesh.transform(Matrix.Rotation(math.radians(90), 4, "X"))
    # Strokes are too thin for their share of the light atlas, and would take in the dark around it.
    return texels(adopt(mesh, name, at, rot, color, 30, "none"), 1 if depth else 3)


def blob(balls, at=(0, 0, 0), color="#ffffff", voxel=0.03, smooth=8, triangles=2500, name="blob"):
    """Fuses spheres `(x, y, z, radius)` into one soft body, for characters and cloth."""
    pieces = [sphere(r, (x, y, z), detail=3) for x, y, z, r in balls]
    body = join(pieces, name)
    modifiers = body.modifiers
    remesh = modifiers.new("remesh", "REMESH")
    remesh.mode = "VOXEL"
    remesh.voxel_size = voxel
    relax = modifiers.new("relax", "SMOOTH")
    relax.factor = 0.5
    relax.iterations = smooth
    bake_modifiers(body)
    excess = len(body.data.polygons) * 2
    if excess > triangles:
        decimate = modifiers.new("decimate", "DECIMATE")
        decimate.ratio = triangles / excess
        bake_modifiers(body)
    body.matrix_world = Matrix.Translation(at) @ body.matrix_world
    body.data.polygons.foreach_set("use_smooth", [True] * len(body.data.polygons))
    return paint(body, color)


def strut(a, b, radius, color="#ffffff", sides=10, name="strut"):
    """A straight rod between two points."""
    a, b = Vector(a), Vector(b)
    direction = b - a
    obj = cylinder(radius, direction.length, (0, 0, 0), color, sides=sides, name=name)
    obj.matrix_world = Matrix.Translation(a) @ direction.to_track_quat("Z", "Y").to_matrix().to_4x4()
    return obj


# ---------------------------------------------------------------- editing


def bake_modifiers(obj):
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    evaluated = obj.evaluated_get(graph)
    mesh = bpy.data.meshes.new_from_object(evaluated, preserve_all_data_layers=True, depsgraph=graph)
    obj.modifiers.clear()
    obj.data = mesh
    return obj


def cut(obj, tool):
    """Subtracts `tool` from `obj` and discards the tool. Cut faces take the tool's colour."""
    modifier = obj.modifiers.new("cut", "BOOLEAN")
    modifier.operation = "DIFFERENCE"
    modifier.solver = "EXACT"
    modifier.object = tool
    bake_modifiers(obj)
    obj.data.set_sharp_from_angle(angle=math.radians(40))
    discard(tool)
    return obj


def discard(obj):
    if obj in _static:
        _static.remove(obj)
    bpy.data.objects.remove(obj)


def copy(obj, at=None, rot=None):
    """Duplicates an object with its own line IDs."""
    twin = obj.copy()
    twin.data = obj.data.copy()
    bpy.context.collection.objects.link(twin)
    layer = twin.data.color_attributes[INK]
    shift = next_id()
    for corner in layer.data:
        r, g, b, line = corner.color
        corner.color = (r, g, b, (line + shift) % 0.98 + 0.012)
    if at is not None:
        twin.matrix_world.translation = Vector(at)
    if rot is not None:
        twin.matrix_world = Matrix.Translation(twin.matrix_world.translation) @ Euler(rot).to_matrix().to_4x4()
    _static.append(twin)
    return twin


def join(objects, name="joined"):
    """Merges objects into one, keeping world positions."""
    bpy.context.view_layer.update()
    target = bmesh.new()
    for obj in objects:
        mesh = obj.data.copy()
        mesh.transform(obj.matrix_world)
        if obj.matrix_world.determinant() < 0:
            mesh.flip_normals()
        target.from_mesh(mesh)
        bpy.data.meshes.remove(mesh)
    merged = bpy.data.meshes.new(name)
    target.to_mesh(merged)
    target.free()
    result = bpy.data.objects.new(name, merged)
    bpy.context.collection.objects.link(result)
    for obj in list(objects):
        discard(obj)
    _static.append(result)
    return result


def move(objects, at=(0, 0, 0), rot=(0, 0, 0), scale=1.0):
    """Transforms a finished group as one, around the world origin."""
    bpy.context.view_layer.update()
    matrix = Matrix.Translation(at) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Scale(scale, 4)
    for obj in objects:
        obj.matrix_world = matrix @ obj.matrix_world
    return objects


def since(mark=None):
    """`mark = since()` before building a group, then `since(mark)` returns what was added."""
    return len(_static) if mark is None else _static[mark:]


def carried(mark=None):
    """As `since`, for what has become a part. `move` takes those along with everything else."""
    return len(_parts) if mark is None else [obj for obj, _ in _parts[mark:]]


def ghost(objects):
    """Leaves objects out of the model. They only cast their shadows into it."""
    for obj in list(objects):
        _static.remove(obj)


def jagged(start, end, steps, depth, seed=0):
    """Points along a torn edge between two 2D points, excluding both ends."""
    rng = random.Random(seed)
    (x0, y0), (x1, y1) = start, end
    length = math.hypot(x1 - x0, y1 - y0)
    nx, ny = -(y1 - y0) / length, (x1 - x0) / length
    points = []
    for i in range(1, steps):
        t = (i + rng.uniform(-0.32, 0.32)) / steps
        push = rng.uniform(-1, 1) * depth * (0.45 if i % 2 else 1)
        points.append((x0 + (x1 - x0) * t + nx * push, y0 + (y1 - y0) * t + ny * push))
    return points


# ---------------------------------------------------------------- scene parts


def part(name, objects, pivot=(0, 0, 0), occludes=True):
    """Exports objects as one named node the site can animate around `pivot`."""
    obj = join(objects, name)
    obj.name = name
    obj.data.transform(Matrix.Translation(-Vector(pivot)))
    obj.matrix_world = Matrix.Translation(pivot)
    _static.remove(obj)
    _parts.append((obj, occludes))
    return obj


def glow(name, objects, pivot=(0, 0, 0)):
    """A part that shines: it keeps its flat colour and blooms."""
    return part(f"glow_{name}", objects, pivot, occludes=False)


def anchor(name, at, rot=(0, 0, 0)):
    """A named point with no geometry, for cameras, doorways and effects."""
    empty = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(empty)
    empty.matrix_world = Matrix.Translation(at) @ Euler(rot).to_matrix().to_4x4()
    _anchors.append(empty)
    return empty


def area_light(group, at, size, power, rot=(0, 0, 0)):
    """A soft rectangle that shines along its local -Z. `group` is "a" (atlas G) or "b" (atlas B)."""
    data = bpy.data.lights.new("area", "AREA")
    data.shape = "RECTANGLE"
    data.size, data.size_y = size
    data.energy = power
    return _add_light(group, data, at, rot)


def sun_light(group, rot, power, softness=0.1):
    data = bpy.data.lights.new("sun", "SUN")
    data.energy = power
    data.angle = softness
    return _add_light(group, data, (0, 0, 0), rot)


def _add_light(group, data, at, rot):
    obj = bpy.data.objects.new(data.name, data)
    bpy.context.collection.objects.link(obj)
    obj.matrix_world = Matrix.Translation(at) @ Euler(rot).to_matrix().to_4x4()
    _lights[group].append(obj)
    return obj


# ---------------------------------------------------------------- baking


def _select(objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]


def _unwrap(objects, margin):
    _select(objects)
    for obj in objects:
        if not obj.data.uv_layers:
            obj.data.uv_layers.new(name="atlas")
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode="OBJECT")
    for obj in objects:
        _weigh_islands(obj.data)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.uv.pack_islands(rotate=True, margin_method="FRACTION", margin=margin, shape_method="AABB")
    bpy.ops.object.mode_set(mode="OBJECT")


def _weigh_islands(mesh):
    layer = mesh.attributes.get(DENSITY)
    if not layer:
        return
    weights = np.empty(len(mesh.polygons), dtype=np.float32)
    layer.data.foreach_get("value", weights)
    totals = np.empty(len(mesh.polygons), dtype=np.int32)
    mesh.polygons.foreach_get("loop_total", totals)
    uv = np.empty(len(mesh.loops) * 2, dtype=np.float32)
    mesh.uv_layers.active.uv.foreach_get("vector", uv)
    scaled = uv.reshape(-1, 2) * np.repeat(weights + 1, totals)[:, None]
    mesh.uv_layers.active.uv.foreach_set("vector", scaled.ravel())


def _use_gpu(scene):
    preferences = bpy.context.preferences.addons["cycles"].preferences
    preferences.compute_device_type = "METAL"
    preferences.get_devices()
    for device in preferences.devices:
        device.use = device.type == "METAL"
    scene.cycles.device = "GPU"


def _bake(objects, size, samples, distance, exposure):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    _use_gpu(scene)
    scene.cycles.max_bounces = 3
    scene.cycles.diffuse_bounces = 2
    world = bpy.data.worlds.new("world")
    world.light_settings.distance = distance
    world.color = (0, 0, 0)
    scene.world = world

    material = bpy.data.materials.new("bake")
    material.use_nodes = True
    tree = material.node_tree
    tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.7, 0.7, 0.7, 1)
    tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 1
    target = tree.nodes.new("ShaderNodeTexImage")
    tree.nodes.active = target
    for obj in objects:
        obj.data.materials.clear()
        obj.data.materials.append(material)

    channels = []
    for group in (None, "a", "b"):
        if group and not _lights[group]:
            channels.append(np.zeros(size * size, dtype=np.float32))
            continue
        image = bpy.data.images.new(f"bake_{group}", size, size, alpha=True, float_buffer=True)
        image.colorspace_settings.name = "Non-Color"
        target.image = image
        for name, lamps in _lights.items():
            for lamp in lamps:
                lamp.hide_render = name != group
        _select(objects)
        started = time.time()
        if group is None:
            scene.cycles.samples = samples
            bpy.ops.object.bake(type="AO", margin=0)
        else:
            scene.cycles.samples = samples * 2
            bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, margin=0)
        pixels = np.empty(size * size * 4, dtype=np.float32)
        image.pixels.foreach_get(pixels)
        level, covered = pixels[0::4].reshape(size, size), pixels[3::4].reshape(size, size) > 0
        level = _despeckle(_spread(level, covered, 1))
        level = _spread(level, covered, 8).ravel()
        channels.append(level if group is None else 1 - np.exp(-level * exposure))
        print(f"[kit] baked {group or 'ambient'} in {time.time() - started:.1f}s")
    return channels


def _around(level):
    """What lies next to every texel, and the texel itself."""
    return [np.roll(level, (dy, dx), (0, 1)) for dy in (-1, 0, 1) for dx in (-1, 0, 1)]


def _despeckle(level):
    """A median over each texel's neighbours, so noise does not turn into flecks of coloured light."""
    return np.median(np.stack(_around(level)), axis=0)


def _spread(level, covered, steps):
    """Carries the light of every island over its edge. Cycles would paint over the other objects."""
    known = covered.astype(np.float32)
    level = level * known
    for _ in range(steps):
        total, count = sum(_around(level)), sum(_around(known))
        fresh = (known == 0) & (count > 0)
        level[fresh] = total[fresh] / count[fresh]
        known[fresh] = 1
    return level


def _save_atlas(name, channels, size, output):
    pixels = np.ones(size * size * 4, dtype=np.float32)
    for index, channel in enumerate(channels):
        pixels[index::4] = np.clip(channel, 0, 1)
    atlas = bpy.data.images.new("atlas", size, size, alpha=False)
    atlas.colorspace_settings.name = "Non-Color"
    atlas.pixels.foreach_set(pixels)
    if output != size:
        atlas.scale(output, output)
    settings = bpy.context.scene.render.image_settings
    settings.file_format = "WEBP"
    settings.quality = 90
    settings.color_mode = "RGB"
    bpy.context.scene.view_settings.view_transform = "Raw"
    path = os.path.join(ASSETS, f"{name}.webp")
    atlas.save_render(path)
    print(f"[kit] atlas {output}px {os.path.getsize(path) // 1024} KB")


# ---------------------------------------------------------------- export


AXES = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
# Steps to a metre. A quarter of a millimetre is close enough, and packs far better than every last bit.
GRID = 4096


def _arrays(obj, has_atlas):
    """Corners as whole numbers: place, normal, colour and line ID, place on the atlas. And triangles."""
    mesh = obj.data
    mesh.calc_loop_triangles()
    corners = np.empty(len(mesh.loop_triangles) * 3, dtype=np.int32)
    mesh.loop_triangles.foreach_get("loops", corners)
    points = np.empty(len(mesh.vertices) * 3, dtype=np.float32)
    mesh.vertices.foreach_get("co", points)
    owners = np.empty(len(mesh.loops), dtype=np.int32)
    mesh.loops.foreach_get("vertex_index", owners)
    normals = np.empty(len(mesh.loops) * 3, dtype=np.float32)
    mesh.corner_normals.foreach_get("vector", normals)
    colors = np.empty(len(mesh.loops) * 4, dtype=np.float32)
    mesh.color_attributes[INK].data.foreach_get("color", colors)

    turned = np.array(AXES.to_3x3().transposed())
    rows = np.zeros((len(mesh.loops), 12), dtype=np.int32)
    rows[:, 0:3] = np.round(points.reshape(-1, 3)[owners] @ turned * GRID)
    rows[:, 3:6] = np.round(np.clip(normals.reshape(-1, 3) @ turned, -1, 1) * 127)
    rows[:, 6:10] = np.round(np.clip(colors.reshape(-1, 4), 0, 1) * 255)
    if has_atlas and mesh.uv_layers:
        uv = np.empty(len(mesh.loops) * 2, dtype=np.float32)
        mesh.uv_layers.active.uv.foreach_get("vector", uv)
        uv = uv.reshape(-1, 2)
        flipped = np.stack([uv[:, 0], 1 - uv[:, 1]], axis=1)
        rows[:, 10:12] = np.round(np.clip(flipped, 0, 1) * 65535)

    unique, inverse = np.unique(rows, axis=0, return_inverse=True)
    return unique, inverse.reshape(-1)[corners]


def _transform(obj):
    location, rotation, scale = (AXES @ obj.matrix_world @ AXES.inverted()).decompose()
    return {
        "at": list(location),
        "turn": [rotation.x, rotation.y, rotation.z, rotation.w],
        "size": list(scale),
    }


def _save_set(name, meshes, has_atlas):
    """Leaves the set to pack.py, which needs more than the Python inside Blender has."""
    arrays, nodes, triangles = {}, [], 0
    for index, obj in enumerate(meshes):
        rows, indices = _arrays(obj, has_atlas)
        arrays[f"rows_{index}"], arrays[f"indices_{index}"] = rows, indices
        triangles += len(indices) // 3
        nodes.append({"name": obj.name, "mesh": index, **_transform(obj)})
    nodes.extend({"name": empty.name, **_transform(empty)} for empty in _anchors)
    description = json.dumps({"nodes": nodes, "meshes": len(meshes), "atlas": has_atlas})
    np.savez(os.path.join(CACHE, f"{name}.npz"), description=description, **arrays)
    print(f"[kit] {name}: {triangles} triangles, {len(nodes)} nodes")


def slice_mesh(obj, axis, step):
    """Cuts a mesh at regular world intervals, for tiling or so a vertex shader can bend long faces."""
    index = "xyz".index(axis)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.transform(obj.matrix_world)
    heights = [vert.co[index] for vert in bm.verts]
    normal = Vector([1.0 if i == index else 0.0 for i in range(3)])
    for cut_at in range(math.ceil(min(heights) / step), math.floor(max(heights) / step) + 1):
        geometry = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=geometry, plane_co=normal * cut_at * step, plane_no=normal, dist=1e-4)
    bm.transform(obj.matrix_world.inverted())
    bm.to_mesh(obj.data)
    bm.free()


def _drop_faces(obj, hidden):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    unseen = [face for face in bm.faces if hidden(face.calc_center_median(), face.normal)]
    bmesh.ops.delete(bm, geom=unseen, context="FACES")
    bm.to_mesh(obj.data)
    bm.free()


def finish(name, atlas=2048, samples=96, distance=1.6, exposure=1.0, margin=1.2, slices=None, hidden=None):
    """Bakes the light atlas into `<name>.webp` and saves the set for pack.py. `--draft` is a fast pass.

    `margin` is what stays free around every island, in texels.
    `slices=("y", 0.5)` cuts everything every half metre along Y for sets that bend at run time.
    `hidden(centre, normal)` returns True for static faces no visitor can see. Dropping them leaves
    more of the atlas to the rest. Answers the finished meshes.
    """
    os.makedirs(ASSETS, exist_ok=True)
    meshes = []
    if _static:
        meshes.append(join(list(_static), "set"))
        if hidden:
            _drop_faces(meshes[0], hidden)
    meshes += [obj for obj, _ in _parts]
    if slices:
        for obj in meshes:
            slice_mesh(obj, *slices)
    baked = [obj for obj in meshes if not obj.name.startswith("glow_")]
    for obj, occludes in _parts:
        if not occludes:
            for ray in ("camera", "diffuse", "glossy", "transmission", "volume_scatter", "shadow"):
                setattr(obj, f"visible_{ray}", False)
    if atlas and baked:
        size = 1024 if DRAFT else atlas
        _unwrap(baked, margin / size)
        channels = _bake(baked, size, 16 if DRAFT else samples, distance, exposure)
        _save_atlas(name, channels, size, size)
    _save_set(name, meshes, bool(atlas and baked))
    return meshes
