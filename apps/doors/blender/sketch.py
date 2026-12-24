"""Traces a finished set into pen strokes, for the page to draw while the set itself still loads.

It looks at the model through the opening shot and finds lines by the same rule as `stage.ts`, so every
stroke ends up exactly where the site will put its ink.
"""

import json
import os

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from kit import ASSETS, INK

# Pixels to a metre in a window 900 pixels high, and samples to a pixel.
PIXELS = 189
FINE = 2
# Where the renderer looks for a change of surface and for an outline, in pixels.
INNER, OUTER = 0.73, 1.31
# Anything darker than this is filled in with ink.
DARK = 0.34


def trace(name, meshes, eye, window, things):
    """Writes `<name>.sketch.json`: for the door itself, and then for every thing on it, the strokes that
    draw it and the areas to fill in with ink.

    `window` is (left, bottom, right, top) in metres on the plane of the doorway. `things` has the boxes in
    which to look for everything that is drawn after the door, in that order. The first that holds a whole
    stroke gets it.
    """
    left, bottom, right, top = window
    step = 1 / (PIXELS * FINE)
    columns = np.arange(left, right, step)
    rows = np.arange(top, bottom, -step)
    near, normal, line, shade = _look(meshes, Vector(eye), columns, rows)
    wide, thin = _ink(near, normal, line)
    dark = (shade < DARK) & (near > 0)
    # Ink on ink does not show.
    buried = np.logical_and.reduce([np.roll(dark, way, (0, 1)) for way in ((2, 0), (-2, 0), (0, 2), (0, -2))])
    drawing = {thing: {"strokes": [], "areas": []} for thing in things}

    def place(points):
        return [(columns[0] + x * step, rows[0] - y * step) for y, x in points]

    def owner(points):
        x, z = np.transpose(points)
        for thing, boxes in things.items():
            for x0, z0, x1, z1 in boxes:
                if x.min() > x0 and x.max() < x1 and z.min() > z0 and z.max() < z1:
                    return drawing[thing]
        return next(iter(drawing.values()))

    def written(points, end=""):
        """In centimetres. The middle of the drawing is where the eye looks, and its Y points down."""
        return "M" + "L".join(f"{x * 100:.1f} {(eye[2] - z) * 100:.1f}" for x, z in points) + end

    for path in _paths(_thinned(wide | thin)):
        y, x = np.array(path).round().astype(int).T
        if buried[y, x].mean() > 0.6:
            continue
        points = place(_simplified(path, 1.1))
        length = sum(float(np.hypot(*np.subtract(a, b))) for a, b in zip(points, points[1:]))
        outline = bool(wide[y, x].mean() > 0.5)
        owner(points)["strokes"].append(
            {"path": written(points), "length": round(length, 3), "outline": outline}
        )
    for ring in _rings(dark):
        points = place(_simplified(ring, 0.8))
        owner(points)["areas"].append(written(points, "Z"))
    # A hand sets down the long lines first.
    for thing in drawing.values():
        thing["strokes"].sort(key=lambda stroke: -stroke["length"])

    path = os.path.join(ASSETS, f"{name}.sketch.json")
    with open(path, "w") as file:
        json.dump(drawing, file, separators=(",", ":"))
        file.write("\n")
    count = {thing: (len(found["strokes"]), len(found["areas"])) for thing, found in drawing.items()}
    print(f"[kit] sketch {count} {os.path.getsize(path) // 1024} KB")


# ---------------------------------------------------------------- seeing


def _look(meshes, eye, columns, rows):
    """What a ray through every sample meets: nearness, the normal across the view, line ID and shade."""
    points, triangles, normals, lines, shades = [], [], [], [], []
    for obj in meshes:
        mesh = obj.data
        mesh.calc_loop_triangles()
        turn = obj.matrix_world.to_3x3()
        offset = len(points)
        points += [obj.matrix_world @ vertex.co for vertex in mesh.vertices]
        corners = [turn @ corner.vector for corner in mesh.corner_normals]
        ink = mesh.color_attributes[INK].data
        for triangle in mesh.loop_triangles:
            triangles.append([offset + index for index in triangle.vertices])
            normals.append([corners[loop] for loop in triangle.loops])
            r, g, b, line = ink[triangle.loops[0]].color
            lines.append(line)
            shades.append(0.3 * r + 0.55 * g + 0.15 * b)
    tree = BVHTree.FromPolygons(points, triangles)
    size = (len(rows), len(columns))
    near, line, shade = np.zeros(size), np.zeros(size), np.ones(size)
    normal = np.zeros((*size, 2))
    for row, z in enumerate(rows):
        for column, x in enumerate(columns):
            at, _, index, _ = tree.ray_cast(eye, Vector((x, 0, z)) - eye)
            if index is None:
                continue
            soft = _between(at, *(points[corner] for corner in triangles[index]), normals[index])
            near[row, column] = 1 / (at.y - eye.y)
            normal[row, column] = soft.x, soft.z
            line[row, column] = lines[index]
            shade[row, column] = shades[index]
    return near, normal, line, shade


def _between(at, a, b, c, normals):
    """The normal at a point of a triangle, blended from those at its corners."""
    u, v, w = b - a, c - a, at - a
    uu, uv, vv, wu, wv = u.dot(u), u.dot(v), v.dot(v), w.dot(u), w.dot(v)
    span = uu * vv - uv * uv or 1
    s, t = (vv * wu - uv * wv) / span, (uu * wv - uv * wu) / span
    return (normals[0] * (1 - s - t) + normals[1] * s + normals[2] * t).normalized()


def _ink(near, normal, line):
    """The outlines and the thinner lines inside them. This is `inkLine` of the site's renderer."""
    inner, outer = round(INNER * FINE), round(OUTER * FINE)

    def beside(values, down, along):
        return np.roll(values, (down, along), (0, 1))

    around = [(0, outer), (0, -outer), (outer, 0), (-outer, 0)]
    sides = [beside(near, *way) for way in around]
    nearest = np.maximum(np.maximum.reduce(sides), near)
    bend = np.maximum(abs(sides[0] + sides[1] - 2 * near), abs(sides[2] + sides[3] - 2 * near))
    outline = _ramp(bend / np.maximum(nearest, 5e-4), 0.018, 0.05)
    front = line.copy()
    for side, way in zip(sides, around):
        front = np.where(side > near * 1.02, beside(line, *way), front)

    across = [(inner, inner), (-inner, -inner), (inner, -inner), (-inner, inner)]
    a, b, c, d = [beside(normal, *way) for way in across]
    crease = np.maximum(((a - b) ** 2).sum(2), ((c - d) ** 2).sum(2))
    near_lines = [beside(line, *way) for way in across]
    seam = np.maximum.reduce([abs(other - line) for other in near_lines]) >= 0.0025
    inside = np.maximum(_ramp(crease, 0.03, 0.22) * 0.85, seam * 0.7)
    inside = inside * (np.minimum.reduce(near_lines) >= 0.001)
    drawn = front > 0.001
    drawn[:outer] = drawn[-outer:] = False
    drawn[:, :outer] = drawn[:, -outer:] = False
    return (outline > 0.5) & drawn, (inside > 0.42) & drawn


def _ramp(value, start, end):
    t = np.clip((value - start) / (end - start), 0, 1)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- tracing

AROUND = ((-1, 0), (-1, 1), (0, 1), (1, 1), (1, 0), (1, -1), (0, -1), (-1, -1))


def _thinned(mask):
    """Wears bands of ink down to lines one sample wide, from both sides at once (Zhang and Suen)."""
    mask = np.pad(mask, 1)
    worn = True
    while worn:
        worn = False
        for first in (True, False):
            ring = [np.roll(mask, (-y, -x), (0, 1)) for y, x in AROUND]
            count = sum(side.astype(int) for side in ring)
            changes = sum((~a & b).astype(int) for a, b in zip(ring, ring[1:] + ring[:1]))
            north, east, south, west = ring[0], ring[2], ring[4], ring[6]
            open_side = ~(north & east & south) & ~(east & south & west)
            if not first:
                open_side = ~(north & east & west) & ~(north & south & west)
            gone = mask & (count >= 2) & (count <= 6) & (changes == 1) & open_side
            if gone.any():
                mask = mask & ~gone
                worn = True
    return mask[1:-1, 1:-1]


def _paths(mask):
    """Follows thin lines from fork to fork, and joins those that run on in the same direction."""
    dots = {(int(y), int(x)) for y, x in zip(*np.nonzero(mask))}

    def beside(dot):
        """Neighbours, without the diagonal ones that a straight one already leads to."""
        y, x = dot
        found = [(y + dy, x + dx) for dy, dx in AROUND if (y + dy, x + dx) in dots]
        straight = {(b, a) for b, a in found if b == y or a == x}
        return [(b, a) for b, a in found if (b, a) in straight or not {(b, x), (y, a)} & straight]

    links = {dot: beside(dot) for dot in dots}
    forks = {dot for dot in dots if len(links[dot]) != 2}
    used, paths = set(), []

    def follow(start, onward):
        path = [start, onward]
        used.add(frozenset(path))
        while path[-1] not in forks and path[-1] != start:
            onward = next((dot for dot in links[path[-1]] if dot != path[-2]), None)
            if onward is None or frozenset((path[-1], onward)) in used:
                break
            used.add(frozenset((path[-1], onward)))
            path.append(onward)
        paths.append(path)

    for fork in sorted(forks):
        for onward in links[fork]:
            if frozenset((fork, onward)) not in used:
                follow(fork, onward)
    for dot in sorted(dots - forks):
        for onward in links[dot][:1]:
            if not any(frozenset((dot, other)) in used for other in links[dot]):
                follow(dot, onward)
    return [path for path in _joined(paths) if len(path) > 5 * FINE]


def _joined(paths):
    """Paths that meet and go straight on become one stroke, however many others branch off there."""
    paths = [[tuple(map(float, dot)) for dot in path] for path in paths]
    reach, straight = 2.5 * FINE, -0.94
    # Stubs between two forks that lie next to each other only get in the way.
    paths = [path for path in paths if len(path) > reach]
    while True:
        best = None
        ends = [(index, end) for index, path in enumerate(paths) for end in (0, -1)]
        for i, (first, a) in enumerate(ends):
            for second, b in ends[i + 1 :]:
                gap = np.hypot(*np.subtract(paths[first][a], paths[second][b]))
                if first == second or gap > reach:
                    continue
                turn = float(np.dot(_leaving(paths[first], a), _leaving(paths[second], b)))
                if turn < straight and (best is None or turn < best[0]):
                    best = (turn, first, a, second, b)
        if not best:
            return paths
        _, first, a, second, b = best
        head = paths[first][::-1] if a == 0 else paths[first]
        tail = paths[second] if b == 0 else paths[second][::-1]
        paths = [path for index, path in enumerate(paths) if index not in (first, second)]
        paths.append(head + tail)


def _leaving(path, end):
    """The direction in which a path comes away from one of its ends."""
    reach = min(len(path) - 1, 8 * FINE)
    start, along = (path[0], path[reach]) if end == 0 else (path[-1], path[-1 - reach])
    way = np.subtract(along, start)
    return way / (np.hypot(*way) or 1)


def _simplified(path, slack):
    """Leaves out points that a straight line between the others passes within `slack` samples."""
    path = np.array(path, dtype=float)
    keep, spans = {0, len(path) - 1}, [(0, len(path) - 1)]
    if np.allclose(path[0], path[-1]):
        far = int(np.argmax(np.hypot(*(path - path[0]).T)))
        keep.add(far)
        spans = [(0, far), (far, len(path) - 1)]
    while spans:
        start, end = spans.pop()
        if end - start < 2:
            continue
        way = path[end] - path[start]
        rest = path[start + 1 : end] - path[start]
        away = abs(way[0] * rest[:, 1] - way[1] * rest[:, 0]) / (np.hypot(*way) or 1)
        worst = int(np.argmax(away))
        if away[worst] > slack:
            middle = start + 1 + worst
            keep.add(middle)
            spans += [(start, middle), (middle, end)]
    return path[sorted(keep)]


def _rings(mask):
    """The borders of filled areas and of the holes in them, walked along the edges between samples."""
    mask = np.pad(mask, 1)
    onward = {}
    for y, x in zip(*np.nonzero(mask)):
        for (dy, dx), start, end in (
            ((-1, 0), (0, 0), (0, 1)),
            ((0, 1), (0, 1), (1, 1)),
            ((1, 0), (1, 1), (1, 0)),
            ((0, -1), (1, 0), (0, 0)),
        ):
            if not mask[y + dy, x + dx]:
                onward.setdefault((y + start[0], x + start[1]), []).append((y + end[0], x + end[1]))
    rings = []
    while onward:
        start = min(onward)
        ring, spot = [start], start
        while spot in onward:
            spot = onward[spot].pop()
            ring.append(spot)
            if not onward[ring[-2]]:
                del onward[ring[-2]]
            if spot == start:
                break
        if len(ring) > 8 * FINE:
            rings.append([(y - 1.5, x - 1.5) for y, x in ring])
    return rings
