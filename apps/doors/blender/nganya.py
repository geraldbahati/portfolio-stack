"""A nganya, the loudest kind of matatu that drives through Nairobi. In its own coordinates the front
looks along -Y, the kerb is on the side of +X, and the road lies at z = 0.
"""

import re

import cat
from joinery import FONT
from kit import *

PI = math.pi
INK, PAPER, CHROME = "#22183e", "#fff6e2", "#cdd6f2"
YELLOW, AMBER, VIOLET, PLUM = "#ffb81c", "#ff8a1f", "#6d35d0", "#3c1f78"
PINK, CYAN, RED, GLASS = "#ff3fb4", "#23f0e0", "#ff2f4f", "#252a55"

LONG, HALF, LOW, HIGH = 8.4, 1.225, 0.42, 3.24
AXLES, WHEEL, ARCH = (1.55, 6.6), 0.47, 0.6
BELT, DOOR = 1.7, (2.16, 2.98)
# Where the windscreen begins and ends.
SILL, EAVES = 1.34, 2.82
LOGO = os.path.join(os.path.dirname(__file__), "..", "src", "lib", "logo.ts")


def front(z):
    """How far back the face of the bus is at a height: it leans from the belt up to the brow."""
    return float(np.interp(z, (LOW, SILL, EAVES, 2.9, HIGH), (0.1, 0.06, 0.41, 0.41, 0.47)))


RAKE = -math.atan2(front(EAVES) - front(SILL), EAVES - SILL)


def mirrored(outline):
    """The other half of a symmetrical outline whose right half runs from the bottom to the top."""
    return list(outline) + [(-x, z) for x, z in reversed(outline) if x > 1e-6]


def rounded(width, height, radius, steps=6):
    points = []
    for cx, cz, start in ((1, -1, -PI / 2), (1, 1, 0), (-1, 1, PI / 2), (-1, -1, PI)):
        for i in range(steps + 1):
            a = start + PI / 2 * i / steps
            points.append((cx * (width / 2 - radius) + radius * math.cos(a), cz * (height / 2 - radius) + radius * math.sin(a)))
    return points


def shell():
    """The body, from the rounded corners of its face to the back."""
    corner, brow, stern, edge = 0.32, 0.22, 0.14, 0.17
    levels = (LOW, 0.62, 1.0, SILL, BELT, 2.2, EAVES, 2.9)

    def ring(width, top, at):
        half = [(0, LOW)] + [(width, z) for z in levels]
        for i in range(5):
            a = PI / 2 * i / 4
            half.append((width - edge + edge * math.cos(a), top - edge + edge * math.sin(a)))
        half += [(width * 0.5, top + 0.035), (0, top + 0.05)]
        return [(x, at(z), z) for x, z in half]

    def bend(radius, d):
        d = min(d, radius)
        return radius - math.sqrt(radius ** 2 - (radius - d) ** 2)

    rings = [
        ring(HALF - bend(corner, d), HIGH - bend(brow, d), lambda z, d=d: front(z) + d)
        for d in (0, 0.02, 0.07, 0.15, 0.24, corner)
    ]
    rings += [ring(HALF, HIGH, lambda z, y=y: y) for y in (1.0, 2.6, 4.2, 5.8, 7.4)]
    rings += [
        ring(HALF - bend(stern, d), HIGH - bend(stern, d), lambda z, d=d: LONG - d - 0.05 * max(0, z - 1.4))
        for d in (stern, 0.06, 0.02, 0)
    ]
    bm = bmesh.new()
    count = len(rings[0])
    grid = []
    for points in rings:
        right = [bm.verts.new(p) for p in points]
        left = [vert if abs(vert.co.x) < 1e-6 else bm.verts.new((-vert.co.x, vert.co.y, vert.co.z)) for vert in right]
        grid.append((right, left))
    for (right, left), (right_next, left_next) in zip(grid, grid[1:]):
        for i in range(count - 1):
            bm.faces.new((right[i], right_next[i], right_next[i + 1], right[i + 1]))
            bm.faces.new((left[i + 1], left_next[i + 1], left_next[i], left[i]))
    for (right, left), turn in ((grid[0], False), (grid[-1], True)):
        for i in range(count - 1):
            corners = list(dict.fromkeys((left[i], right[i], right[i + 1], left[i + 1])))
            bm.faces.new(corners[::-1] if turn else corners)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("shell")
    bm.to_mesh(mesh)
    bm.free()
    body = adopt(mesh, "shell", color=YELLOW, smooth=24)
    paint(body, VIOLET, facing("z", limit=0.55))
    return body


def panel(side, outline, depth, color, out=0.0, bevel=0.0, holes=()):
    """A plate on one side, `out` metres off it. Its outline runs along the bus and upwards."""
    loops = [[(side * u, v) for u, v in loop] for loop in (outline, *holes)]
    plate = prism(loops[0], depth, (0, -out - depth, 0), color, bevel=bevel, holes=loops[1:])
    return on_side(side, [plate])[0]


def on_side(side, objects):
    return move(objects, (side * HALF, 0, 0), (0, 0, side * PI / 2))


def lens(radius, at, color, depth=0.03, sides=14, rot=(PI / 2, 0, 0)):
    """A round lamp that shines forward, with its glass at `at`."""
    return cylinder(radius, depth, at, color, rot, sides=sides, top=radius * 0.86)


class Lamps(dict):
    """Lit things by the name of the group that the site switches."""

    def add(self, group, *objects):
        self.setdefault(group, []).extend(objects)


# ---------------------------------------------------------------- the face


def monogram(size, at, color):
    """The site's own badge, where others have a star."""
    path = "".join(re.findall(r'"([^"]+)"', open(LOGO).read()))
    loops = []
    for piece in path.split("z")[:-1]:
        x = y = 0.0
        loop = []
        for command, numbers in re.findall(r"([MLHV])([^MLHV]*)", piece):
            values = [float(v) for v in re.findall(r"-?[\d.]+", numbers)]
            if command == "H":
                points = [(v, None) for v in values]
            elif command == "V":
                points = [(None, v) for v in values]
            else:
                points = list(zip(values[::2], values[1::2]))
            for px, py in points:
                x, y = (x if px is None else px), (y if py is None else py)
                loop.append(((x - 247) / 355 * size, (249 - y) / 355 * size))
        loops.append(loop)
    return prism(loops[0], 0.012, at, color, holes=loops[1:])


def face(lamps):
    """Everything under the windscreen: grille, eyes and bumper."""
    # The cheeks around the grille.
    grille = mirrored(((0, 0.74), (0.44, 0.76), (0.72, 1.0), (0.8, 1.27), (0, 1.27)))
    prism(mirrored(((0, 0.6), (0.62, 0.62), (1.13, 0.74), (1.235, 1.0), (1.2, 1.24), (0.98, 1.345), (0, 1.345))),
          0.2, (0, -0.1, 0), YELLOW, bevel=0.028, holes=(grille,))
    prism(mirrored(((0, 0.7), (0.5, 0.72), (0.8, 1.0), (0.86, 1.3), (0, 1.3))), 0.06, (0, 0.02, 0), INK)
    for i in range(4):
        z, w = 0.83 + i * 0.112, 0.5 + i * 0.088
        prism(mirrored(((0, z - 0.03), (w * 0.62, z + 0.008), (w, z + 0.075), (w - 0.02, z + 0.106), (w * 0.6, z + 0.05), (0, z + 0.02))),
              0.09, (0, -0.075, 0), YELLOW, bevel=0.008)
    for x in (-0.3, 0.3):
        for i in range(4):
            lamps.add("bullets", lens(0.018, (x, -0.074, 0.838 + i * 0.112), RED, 0.02, 8))
    # A badge.
    cylinder(0.165, 0.05, (0, -0.06, 1.05), INK, (PI / 2, 0, 0), sides=28, bevel=0.01)
    lathe(((0.15, 0), (0.172, 0), (0.172, 0.03), (0.15, 0.03)), (0, -0.105, 1.05), CHROME, (PI / 2, 0, 0), sides=28)
    monogram(0.235, (0, -0.128, 1.05), PAPER)
    # Its eyes, which have never been friendly.
    for side in (-1, 1):
        def eye(points, depth, y, color, bevel=0.0):
            return prism([(side * x, z) for x, z in points], depth, (0, y, 0), color, bevel=bevel)

        eye(((0.585, 0.75), (1.12, 0.86), (1.262, 1.0), (1.245, 1.21), (0.9, 1.075)), 0.22, -0.125, INK, 0.015)
        lamps.add("eyes",
                  eye(((0.615, 0.775), (0.66, 0.79), (0.915, 1.035), (1.232, 1.158), (1.23, 1.19), (0.9, 1.06)), 0.02, -0.142, PAPER),
                  lens(0.07, (side * 0.93, -0.125, 0.93), PAPER), lens(0.07, (side * 1.105, -0.125, 0.985), PAPER))
        lamps.add("neon", eye(((0.7, 0.785), (1.11, 0.875), (1.16, 0.93), (1.13, 0.93), (1.1, 0.9), (0.72, 0.81)), 0.02, -0.142, CYAN))
        for x, z in ((0.93, 0.93), (1.105, 0.985)):
            lathe(((0.072, 0), (0.09, 0), (0.09, 0.03), (0.072, 0.03)), (side * x, -0.125, z), CHROME, (PI / 2, 0, 0), sides=16)
        lamps.add("amber", eye(((1.205, 1.02), (1.25, 1.03), (1.24, 1.13), (1.2, 1.115)), 0.02, -0.142, AMBER))

    # The bumper, cut like a jaw.
    mouth = mirrored(((0, 0.335), (0.46, 0.335), (0.6, 0.54), (0, 0.54)))
    pods = [[(side * x, z) for x, z in ((0.77, 0.34), (1.08, 0.36), (1.17, 0.5), (1.12, 0.64), (0.9, 0.6))] for side in (-1, 1)]
    prism(mirrored(((0, 0.24), (1.12, 0.24), (1.27, 0.34), (1.3, 0.6), (1.24, 0.76), (1.0, 0.72), (0.66, 0.66), (0.56, 0.61), (0, 0.61))),
          0.5, (0, -0.27, 0), VIOLET, bevel=0.03, holes=(mouth, *pods))
    prism(mirrored(((0, 0.28), (1.2, 0.3), (1.24, 0.62), (0, 0.58))), 0.05, (0, -0.14, 0), INK)
    for x in (-0.36, -0.12, 0.12, 0.36):
        cylinder(0.1, 0.08, (x, -0.14, 0.437), INK, (PI / 2, 0, 0), sides=18)
        lathe(((0.082, 0), (0.102, 0), (0.102, 0.03), (0.082, 0.03)), (x, -0.2, 0.437), CHROME, (PI / 2, 0, 0), sides=18)
        lamps.add("eyes", lens(0.082, (x, -0.2, 0.437), PAPER, sides=18))
    for side in (-1, 1):
        for x, z in ((0.905, 0.42), (1.035, 0.43), (0.945, 0.54), (1.075, 0.55)):
            lamps.add("amber", prism([(side * x + u, z + v) for u, v in rounded(0.105, 0.085, 0.02, 2)], 0.03, (0, -0.2, 0), AMBER))
        # blades on the corners of the jaw
        for i in range(3):
            prism([(side * x, z) for x, z in ((1.19, 0.3 + i * 0.13), (1.33, 0.36 + i * 0.13), (1.34, 0.42 + i * 0.13), (1.2, 0.36 + i * 0.13))],
                  0.3, (0, -0.2, 0), PINK, bevel=0.008)
    splitter = [(-1.34, 0.2), (-1.34, -0.2), (-0.95, -0.37), (0.95, -0.37), (1.34, -0.2), (1.34, 0.2)]
    prism(splitter, 0.045, (0, 0, 0.235), PINK, (-PI / 2, 0, 0), bevel=0.01)
    lamps.add("neon", prism([(-1.0, 0.2), (1.0, 0.2), (1.0, 0.222), (-1.0, 0.222)], 0.02, (0, -0.392, 0), CYAN))
    # KDE is a real series, 254 is Kenya, and G is for Gerald.
    prism(rounded(0.66, 0.15, 0.02, 2), 0.02, (0, -0.292, 0.655), PAPER, bevel=0.005)
    text("KDE 254G", 0.074, 0, (0, -0.296, 0.655), INK, font=FONT)

    # The ledge under the windscreen with its row of lamps.
    prism(rounded(2.2, 0.1, 0.03, 2), 0.12, (0, -0.06, 1.36), INK, bevel=0.012)
    for i in range(11):
        lamps.add("bars", prism(rounded(0.11, 0.045, 0.012, 1), 0.02, ((i - 5) * 0.185, -0.075, 1.362), PAPER))


def windscreen(lamps):
    """The glass that the site writes on, wipers, and the lamps on the pillars next to it."""
    base = (0, front(1.39) - 0.012, 1.39)
    middle = 0.715
    mark = since()
    prism(rounded(2.2, 1.45, 0.24), 0.05, (0, -0.02, middle), INK, bevel=0.012)
    prism(rounded(2.1, 1.35, 0.2), 0.012, (0, -0.031, middle), GLASS)
    # The wipers lie low, so that they never cross what is written on the glass.
    for side in (-1, 1):
        foot, tip = (side * 0.1, -0.055, 0.035), (side * 0.92, -0.055, 0.07)
        strut(foot, tip, 0.012, INK, sides=6)
        strut((side * 0.34, -0.05, 0.02), (side * 0.6, -0.055, 0.056), 0.02, INK, sides=6)
    for side in (-1, 1):
        for i in range(7):
            at = (side * 1.142, -0.022, 0.14 + i * 0.19)
            cylinder(0.034, 0.03, at, INK, (PI / 2, 0, 0), sides=10)
            lamps.add("bullets", lens(0.024, (at[0], at[1] - 0.026, at[2]), AMBER if i % 2 else PAPER, 0.018, 10))
    move(since(mark), base, (RAKE, 0, 0))
    place = Matrix.Translation(base) @ Matrix.Rotation(RAKE, 4, "X")
    return anchor("windscreen", place @ Vector((0, -0.034, middle)), (RAKE, 0, 0))


def brow(lamps):
    """The sign that says where it goes, three rows of bullet lights, light bars and spotlights."""
    prism(rounded(2.24, 0.27, 0.06, 3), 0.2, (0, front(2.95) - 0.16, 2.965), INK, bevel=0.015)
    mark = since()
    prism([(-0.12, 0), (0.3, 0), (0.36, 0.3), (0.02, 0.32)], 2.42, (1.21, 0, 0), PLUM, (0, 0, PI / 2), bevel=0.02)
    for row in range(3):
        z = 0.06 + row * 0.095
        y = -0.12 + z * 0.39
        for i in range(16):
            x = (i - 7.5) * 0.148 + (0.037 if row % 2 else -0.037)
            red = (i + row) % 4 < 2
            cylinder(0.05, 0.05, (x, y, z), CHROME, (PI / 2 - 0.1, 0, 0), sides=10)
            lamps.add("bullets", cylinder(0.044, 0.085, (x, y - 0.045, z), RED if red else PAPER, (PI / 2 - 0.1, 0, 0), sides=8, top=0.026))
    rack = 0.32
    box((2.3, 0.16, 0.15), (0, 0.14, rack), INK, bevel=0.012)
    for i in range(8):
        x = (i - 3.5) * 0.282
        lamps.add("bars", box((0.235, 0.02, 0.085), (x, 0.055, rack + 0.032), PAPER))
    for x in (-1.05, -0.35, 0.35, 1.05):
        strut((x, 0.18, rack + 0.14), (x, 0.7, 0.05), 0.02, INK, sides=6)
    for i in range(6):
        x = (i - 2.5) * 0.37
        cylinder(0.13, 0.1, (x, 0.2, rack + 0.29), INK, (PI / 2 - 0.12, 0, 0), sides=20, top=0.135)
        lathe(((0.112, 0), (0.137, 0), (0.137, 0.025), (0.112, 0.025)), (x, 0.102, rack + 0.302), CHROME, (PI / 2 - 0.12, 0, 0), sides=20)
        lamps.add("spots", cylinder(0.113, 0.02, (x, 0.106, rack + 0.302), PAPER, (PI / 2 - 0.12, 0, 0), sides=20))
        box((0.05, 0.05, 0.12), (x, 0.17, rack + 0.12), INK)
    move(since(mark), (0, front(3.1) - 0.1, 3.115))
    return anchor("sign", (0, front(2.95) - 0.163, 2.965))


# ---------------------------------------------------------------- the sides


def wheel(name, side, y):
    """Too much chrome, and it still turns."""
    mark = since()
    lathe(((0.29, 0.0), (0.35, 0.02), (0.44, 0.015), (0.47, 0.06), (0.47, 0.2), (0.44, 0.25), (0.3, 0.25)), (0, 0, 0), INK, sides=30)
    lathe(((0.3, 0.245), (0.315, 0.262), (0.29, 0.262), (0.27, 0.16), (0.0, 0.15)), (0, 0, 0), CHROME, sides=30)
    for i in range(9):
        a = 2 * PI * i / 9
        for turn in (-0.1, 0.1):
            strut((0.07 * math.cos(a), 0.07 * math.sin(a), 0.225), (0.285 * math.cos(a + turn), 0.285 * math.sin(a + turn), 0.215), 0.017, YELLOW, sides=5)
    cylinder(0.085, 0.1, (0, 0, 0.15), INK, sides=16, bevel=0.012)
    cylinder(0.045, 0.03, (0, 0, 0.25), PINK, sides=12)
    # White marks on the tyre and a tread, or nobody would see the rubber turn.
    for i in range(5):
        a = 2 * PI * i / 5
        stripe = arc(0.418, a, a + 0.62, 6, (0, 0)) + arc(0.372, a + 0.62, a, 6, (0, 0))
        prism(stripe, 0.006, (0, 0, 0.254), PAPER, (-PI / 2, 0, 0))
    for i in range(20):
        a = 2 * PI * i / 20
        box((0.012, 0.055, 0.13), (0.464 * math.cos(a), 0.464 * math.sin(a), 0.065), "#4a3b78", (0, 0, a))
    move(since(mark), (side * (HALF - 0.2), y, WHEEL), (0, side * PI / 2, 0))
    part(name, since(mark), (side * (HALF - 0.2), y, WHEEL))


def arc(radius, start, end, steps, centre):
    return [(centre[0] + radius * math.cos(a), centre[1] + radius * math.sin(a)) for a in (start + (end - start) * i / steps for i in range(steps + 1))]


def flank(side, body, lamps):
    """One side: arches, skirts, the cab with its window and mirrors, and on the kerb the door."""
    for y in AXLES:
        well = cylinder(ARCH, 0.75, (side * (HALF - 0.62), y, WHEEL), INK, (0, side * PI / 2, 0), sides=36)
        cut(body, well)
        flare = arc(0.72, -0.12, PI + 0.12, 18, (y, WHEEL)) + arc(0.585, PI + 0.12, -0.12, 18, (y, WHEEL))
        panel(side, flare, 0.085, VIOLET, -0.01, bevel=0.014)
        lamps.add("neon", panel(side, arc(0.612, 0.02, PI - 0.02, 16, (y, WHEEL)) + arc(0.594, PI - 0.02, 0.02, 16, (y, WHEEL)), 0.015, PINK, 0.077))
    for a, b in ((AXLES[0] + 0.7, AXLES[1] - 0.7), (AXLES[1] + 0.7, LONG - 0.06)):
        skirt = [(0, 0.63), (0.05, 0.61), (0.075, 0.5), (0.15, 0.4), (0.12, 0.27), (0.02, 0.25), (-0.1, 0.25), (-0.1, 0.63)]
        prism([(side * (HALF + x), z) for x, z in skirt], b - a, (0, a, 0), VIOLET, bevel=0.008)
        prism([(side * (HALF + x), z) for x, z in ((0.075, 0.5), (0.16, 0.41), (0.165, 0.44), (0.085, 0.53))], b - a, (0, a, 0), PINK)
        lamps.add("neon", box((0.02, b - a - 0.04, 0.025), (side * (HALF + 0.128), (a + b) / 2, 0.285), CYAN))
    # belt and gutter
    start = DOOR[1] + 0.03 if side > 0 else 2.1
    panel(side, [(start, BELT - 0.035), (LONG - 0.12, BELT - 0.035), (LONG - 0.12, BELT + 0.035), (start, BELT + 0.035)], 0.04, CHROME, 0.0, bevel=0.012)
    panel(side, [(0.8, 2.92), (LONG - 0.14, 2.92), (LONG - 0.14, 2.99), (0.8, 2.99)], 0.055, PLUM, 0.0, bevel=0.012)
    for i in range(34):
        y = 0.86 + i * 0.2175
        lamps.add("bullets", cylinder(0.03, 0.05, (side * (HALF + 0.05), y, 2.955), RED if i % 4 < 2 else PAPER, (0, side * PI / 2, 0), sides=7, top=0.018))

    # the window of the cab, and what covers the door under it
    glass = [(0.62, 1.72), (0.9, 1.47), (1.98, 1.47), (1.98, 2.76), (0.78, 2.76), (0.6, 2.4)]
    grown = [(0.55, 1.7), (0.87, 1.41), (2.04, 1.41), (2.04, 2.82), (0.75, 2.82), (0.53, 2.41)]
    panel(side, grown, 0.022, INK, 0.0, bevel=0.006)
    panel(side, glass, 0.01, GLASS, 0.02)
    panel(side, [(1.2, 1.47), (1.32, 1.47), (1.66, 2.76), (1.54, 2.76)], 0.003, "#4a53a0", 0.03)
    panel(side, [(1.38, 1.47), (1.42, 1.47), (1.76, 2.76), (1.72, 2.76)], 0.003, "#4a53a0", 0.03)
    for i, color in enumerate((VIOLET, PINK, INK)):
        shift = i * 0.17
        panel(side, [(0.42, 1.02 + shift * 0.62), (0.66, 1.0 + shift * 0.62), (0.98, 1.24 + shift * 0.35), (2.06, 1.255 + shift * 0.35), (2.06, 1.3 + shift * 0.35), (0.9, 1.3 + shift * 0.35)],
              0.004, color, i * 0.004)
    # mirrors
    x = side * HALF
    tube(((x * 0.93, 0.66, 2.84), (x + side * 0.2, 0.2, 2.98), (x + side * 0.33, -0.02, 2.9), (x + side * 0.34, -0.06, 2.6)), 0.032, color=INK, sides=8, steps=5)
    tube(((x * 0.98, 0.42, 1.45), (x + side * 0.22, 0.1, 1.46), (x + side * 0.34, -0.03, 1.6)), 0.026, color=INK, sides=8, steps=5)
    for z, h in ((2.05, 0.6), (1.58, 0.35)):
        prism(rounded(0.25, h, 0.06, 3), 0.17, (x + side * 0.35, -0.12, z + h / 2 - 0.02), INK, bevel=0.02)
        prism(rounded(0.2, h - 0.08, 0.04, 2), 0.01, (x + side * 0.35, -0.128, z + h / 2 - 0.02), YELLOW)
    lamps.add("amber", box((0.03, 0.1, 0.16), (x + side * 0.485, -0.03, 2.1), AMBER))

    if side < 0:
        for i in range(6):
            a = 2.2 + i * 1.0
            panel(side, [(a, BELT + 0.08), (a + 0.92, BELT + 0.08), (a + 0.92, 2.8), (a, 2.8)], 0.012, GLASS, 0.0, bevel=0.003)
        return
    panel(side, [(1.1, 1.285), (2.0, 1.285), (2.0, 1.412), (1.1, 1.412)], 0.004, INK, 0.012)


def entrance(body, lamps):
    """The door, which nobody has ever seen shut."""
    a, b = DOOR
    room = box((1.0, b - a, 2.3), (HALF - 0.4, (a + b) / 2, 0.5), "#7a2f86")
    cut(body, room)
    x = HALF
    for i in range(3):
        box((0.3, b - a - 0.02, 0.3), (x - 0.24 - i * 0.24, (a + b) / 2, 0.36 + i * 0.28), INK)
        box((0.31, b - a - 0.02, 0.035), (x - 0.235 - i * 0.24, (a + b) / 2, 0.66 + i * 0.28), YELLOW)
    for y in (a - 0.02, b + 0.02):
        box((0.06, 0.06, 2.32), (x + 0.005, y, 0.5), CHROME, bevel=0.012)
    box((0.06, b - a + 0.1, 0.07), (x + 0.005, (a + b) / 2, 2.8), CHROME, bevel=0.012)
    strut((x + 0.045, b - 0.05, 0.95), (x + 0.045, b - 0.05, 2.1), 0.022, YELLOW, sides=8)
    for z in (0.95, 2.1):
        strut((x + 0.045, b - 0.05, z), (x, b + 0.02, z), 0.018, YELLOW, sides=6)
    # a step for the one who hangs out of it
    box((0.34, b - a + 0.08, 0.05), (x + 0.12, (a + b) / 2, 0.36), INK, bevel=0.012)
    lamps.add("neon", box((0.02, b - a, 0.03), (x + 0.29, (a + b) / 2, 0.37), PINK),
              box((0.02, b - a - 0.1, 0.03), (x - 0.75, (a + b) / 2, 2.6), PINK),
              box((0.02, 0.03, 1.3), (x - 0.86, a + 0.1, 1.2), CYAN), box((0.02, 0.03, 1.3), (x - 0.86, b - 0.1, 1.2), CYAN))
    # What everybody knows, and nobody sticks to.
    prism(rounded(0.62, 0.6, 0.05, 3), 0.008, (x - 0.38, b - 0.008, 1.98), YELLOW)
    for word, size, z in (("NO", 0.19, 2.07), ("FRIDAY", 0.095, 1.91), ("DEPLOYS", 0.078, 1.785)):
        text(word, size, 0, (x - 0.38, b - 0.011, z), INK, font=FONT)
    for i in range(5):
        box((0.03, 0.035, 2.92 - BELT), (x + 0.012, DOOR[1] + 0.06 + i * 1.26, BELT), CHROME, bevel=0.006)
    # The site paints what covers the windows and the wall behind the door.
    return anchor("mural", (x + 0.006, DOOR[1] + 0.06, 0.64), (0, 0, PI / 2))


def shine(at):
    """What the tubes under it throw back at it from the road, and the light behind the door."""
    for place, size, power, rot in (
        ((HALF + 1.0, 4.4, 0.04), (0.5, 7.4), 90, (0, PI - 0.95, 0)),
        ((0, -1.2, 0.04), (2.4, 0.4), 26, (PI + 0.9, 0, 0)),
        ((HALF - 0.5, sum(DOOR) / 2, 2.7), (0.7, 0.6), 16, (0, 0, 0)),
    ):
        area_light("b", Vector(at) + Vector(place), size, power, rot)


def roof():
    """Rails all around, and at the back what is left of a wing."""
    for side in (-1, 1):
        rail = [(side * 1.02, 0.95, HIGH), (side * 1.06, 1.05, HIGH + 0.2), (side * 1.06, 4.4, HIGH + 0.22), (side * 1.06, 7.6, HIGH + 0.2), (side * 1.02, 7.75, HIGH)]
        tube(rail, 0.026, color=CHROME, sides=6, curved=False)
        for i in range(1, 7):
            y = 1.05 + i * 0.94
            strut((side * 1.06, y, HIGH), (side * 1.06, y, HIGH + 0.21), 0.018, CHROME, sides=5)
    for i in range(6):
        box((2.12, 0.05, 0.03), (0, 1.6 + i * 1.1, HIGH + 0.19), CHROME)
    prism([(-0.5, 0), (0.12, 0), (0.42, 0.42), (0.3, 0.46), (-0.05, 0.12)], 2.36, (1.18, 7.9, HIGH - 0.02), YELLOW, (0, 0, PI / 2), bevel=0.02)
    for side in (-1, 1):
        panel(side, [(7.45, 3.02), (8.38, 2.9), (8.62, 3.5), (8.36, 3.62), (8.02, 3.2)], 0.05, VIOLET, -0.03, bevel=0.012)
    strut((-0.9, 4.2, HIGH), (-0.9, 4.2, HIGH + 1.4), 0.018, INK, sides=6)
    return anchor("flag", (-0.9, 4.2, HIGH + 1.37))


def build(at=(0, 0, 0)):
    """Puts it together as the part `nganya`, four wheels, and one glowing part per group of lamps."""
    lamps = Lamps()
    mark, parts = since(), carried()
    body = shell()
    for side in (-1, 1):
        flank(side, body, lamps)
    places = [entrance(body, lamps), windscreen(lamps), brow(lamps), roof()]
    face(lamps)
    box((1.3, LONG - 0.5, 0.3), (0, LONG / 2, 0.2), INK)
    sticker = text("33 TABS MAX", 0.088, 0, (0, -0.018, 0), YELLOW, font=FONT)
    on_side(1, [move([sticker], (1.55, 0, 1.348))[0]])
    for group, objects in lamps.items():
        glow(group, objects)
    part("nganya", since(mark), occludes=True)
    for side, name in ((1, "near"), (-1, "far")):
        for index, y in enumerate(AXLES):
            wheel(f"wheel_{name}_{index}", side, y)
    # Whoever hangs out of the door and collects the fares.
    seat = (HALF - 0.26, sum(DOOR) / 2, 0.98)
    cat.sitting(seat, math.radians(50))
    part("cat_body", since(mark), seat)
    move([*carried(parts), *places], at)
    shine(at)
