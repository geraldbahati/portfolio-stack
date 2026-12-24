"""A container port on the Kenyan coast in the afternoon. A career is stacked at the end of its pier,
one container for every job. +Y looks along the pier, with the ships on the left and the open sea on
the right.
"""

import cat
import jobs
from joinery import FONT
from kit import *

reset(91)
PI = math.pi
INK, CREAM, WHITE = "#2a2438", "#fff3dc", "#fffaf0"
CRANE, CRANE_DARK, STEEL = "#ee5a33", "#b93a26", "#58607c"
HULL, WATER = "#273a72", "#2aa09c"
CARGO = ("#e8862f", "#2f8f9a", "#d8452f", "#f0b63c", "#3c62ae", "#7a4a9c", "#e9d9bb")
STACK = 28.0  # where the front of the containers stands
EDGE, AWAY = Vector((-11.0, 20.0, 0)), math.radians(25)


def beam(a, b, size, color):
    """A square girder from one point to another."""
    a, b = Vector(a), Vector(b)
    way = b - a
    obj = box((size, size, way.length), (0, 0, 0), color)
    obj.matrix_world = Matrix.Translation(a) @ way.to_track_quat("Z", "Y").to_matrix().to_4x4()
    return obj


def along(objects, distance):
    """Puts something built on the edge of a quay that runs along +Y where the real one runs."""
    way = Matrix.Rotation(AWAY, 3, "Z") @ Vector((0, distance, 0))
    return move(objects, EDGE + way, (0, 0, AWAY))


anchor("doorway", (0, 0, 0))

# ------------------------------------------------------------ the quay, which ends in a pier

way = Matrix.Rotation(AWAY, 3, "Z") @ Vector((0, 1, 0))
aside = Matrix.Rotation(AWAY, 3, "Z") @ Vector((24, 0, 0))
near, far = EDGE - way * 40, EDGE + way * 260
SIDE = 5.6  # where the pier ends on the right
corner = EDGE + aside
corner += way * ((SIDE - corner.x) / way.x)
bm = bmesh.new()
bm.faces.new([bm.verts.new((*spot[:2], 0)) for spot in (near, (SIDE, near.y), corner, far + aside, far)])
mesh = bpy.data.meshes.new("quay")
bm.to_mesh(mesh)
bm.free()
quay = adopt(mesh, "quay", color="#efc093")
tile(quay, 7, 7)
texels(quay, 0.045)


def kerb(length, start, step=3):
    """The edge of a quay, with something to tie a ship to. It runs along +Y at x = 0."""
    mark = since()
    box((0.5, length, 3.4), (0.25, start + length / 2, -3.4), "#c98a63", seam="none")
    for i in range(int(min(length, 190) / step)):
        box((0.7, 1.5, 0.34), (0.35, start + step * i, 0), "#ffc83d")
        box((0.7, 1.5, 0.34), (0.35, start + 1.5 + step * i, 0), INK)
    for i in range(int(min(length, 150) / 11)):
        y = start + 23 + i * 11
        cylinder(0.32, 0.55, (1.7, y, 0), INK, sides=14)
        cylinder(0.52, 0.24, (1.7, y, 0.55), INK, sides=14)
    return texels(since(mark), 0.045)


along(kerb(300, -40), 0)
move(kerb(corner.y + 40, -40), (SIDE, corner.y - 40, 0), (0, 0, PI))
move(kerb(230, 0), corner + way * 230, (0, 0, AWAY + PI))
texels(sheet((900, 700), (-100, 330, -3), WATER, seam="none"), 0.005)


def line(x, y, width, length, color, high=0.012):
    return texels(box((width, length, high), (x, y, 0), color, seam="none"), 0.2)


for i in range(7):
    line(-28 + i * 5, 18, 2.8, 0.2, WHITE, 0.01)
    line(-28 + i * 5, 9, 2.8, 0.2, "#ffc83d", 0.01)

# ------------------------------------------------------------ the career

# From the ground up: how far each container is off the line, and how far it is turned.
FLOORS = ((0, 0), (0.16, 2.2), (-0.2, -1.8), (0.12, 1.4), (-0.1, -2.4), (0.1, 1.6))
STEELS = (
    ("#6a3495", "#4b2470", "#e9dcf6", "#c9966a"),
    ("#2b61b5", "#1f4684", "#d6e4fa", "#a9b7d2"),
    ("#f2a62e", "#b8741a", "#fff0cd", "#d9b98a"),
    ("#d8481f", "#992f16", "#ffe6cf", "#cdb9a6"),
    ("#15794b", "#0d5433", "#d2ebda", "#dccdb0"),
)
SCENES = (jobs.campus, jobs.helpdesk, jobs.shop, jobs.platform, jobs.bank)

for level, (off, turn) in enumerate(FLOORS):
    at, turn = (off, STACK, level * jobs.STOREY), math.radians(turn)
    anchor(f"floor_{level}", at, (0, 0, turn))
    mark, parts = since(), carried()
    if level == 0:
        jobs.crates()
        jobs.lamps(at, turn, *jobs.FLOODLIGHT)
    else:
        jobs.shell(*STEELS[level - 1])
        SCENES[level - 1]()
        jobs.lamps(at, turn, *jobs.CEILING)
        if SCENES[level - 1] is jobs.shop:
            jobs.lamps(at, turn, *jobs.AWNING)
    move(since(mark) + carried(parts), at, (0, 0, turn))
    if level == len(FLOORS) - 1:
        part("newest", since(mark), at)

# ------------------------------------------------------------ cranes


def crane(distance, reach=0):
    """A ship-to-shore crane: a portal on the quay, and a boom out over the ship."""
    mark = since()
    span, wide, high, top = 17.0, 11.0, 24.0, 39.0
    for y in (0, wide):
        for x in (2.4, 2.4 + span):
            box((1.3, 1.3, high), (x, y, 0.9), CRANE)
            box((1.7, 2.6, 0.9), (x, y, 0), INK)
        beam((2.4, y, 11), (2.4 + span, y, 11), 1.2, CRANE)
        beam((2.4, y, 11.5), (2.4 + span, y, high), 0.6, CRANE_DARK)
        beam((2.4, y, high), (4.6, y + (wide / 2 - y) * 0.6, top), 0.9, CRANE)
        beam((2.4 + span, y, high), (4.6, y + (wide / 2 - y) * 0.6, top), 0.6, CRANE)
    for x in (2.4, 2.4 + span):
        for z in (11, high):
            beam((x, 0, z), (x, wide, z), 1.0, CRANE)
    for y in (wide / 2 - 2.2, wide / 2 + 2.2):
        beam((-38, y, high + 1.4), (30, y, high + 1.4), 1.1, CRANE)
        beam((-38, y, high + 4), (-2, y, high + 4), 0.4, CRANE)
        for k in range(12):
            a, b = -38 + 3 * k, -36.5 + 3 * k
            beam((a, y, high + 1.8), (b, y, high + 4), 0.28, CRANE_DARK)
            beam((b, y, high + 4), (b + 1.5, y, high + 1.8), 0.28, CRANE_DARK)
        for x in (-37, -18, 27):
            beam((4.6, wide / 2 + (y - wide / 2) * 0.5, top), (x, y, high + 2), 0.24, INK)
    for k in range(9):
        beam((-38 + 8.5 * k, wide / 2 - 2.2, high + 1.4), (-38 + 8.5 * k, wide / 2 + 2.2, high + 1.4), 0.6, CRANE_DARK)
    box((9, 5, 4), (20, wide / 2, high + 2), WHITE)
    box((9.1, 5.1, 0.8), (20, wide / 2, high + 3), CRANE)
    x = -20 + reach
    box((3, 5, 0.8), (x, wide / 2, high + 0.2), INK)
    box((2, 2.2, 2.4), (x + 3.4, wide / 2, high - 2.2), CREAM)
    for side in (-1, 1):
        for end in (-1, 1):
            beam((x + side * 0.9, wide / 2 + end * 2, high), (x + side * 0.9, wide / 2 + end * 2, high - 7), 0.12, INK)
    box((2.4, 6.1, 0.5), (x, wide / 2, high - 7.4), "#ffc83d")
    box((2.44, 6.06, 2.6), (x, wide / 2, high - 10), CARGO[int(distance) % len(CARGO)])
    return texels(along(since(mark), distance), 0.12)


crane(47)
crane(88, 7)
crane(134, -5)

# ------------------------------------------------------------ the ship


def ship(distance, length=150, wide=27):
    mark = since()
    left = -2 - wide
    middle = left + wide / 2
    box((wide, length, 9.4), (middle, length / 2, -3), HULL, bevel=0.5)
    box((wide + 0.06, length, 1.9), (middle, length / 2, -3.2), "#d8452f")
    box((wide + 0.1, length, 0.6), (middle, length / 2, 5.6), WHITE)
    text("HELLO WORLD", 2.6, 0, (middle, -0.1, 2.9), WHITE, font=FONT)
    text("MOMBASA", 1.3, 0, (middle, -0.1, 0.8), WHITE, font=FONT)
    for i in range(18):
        for end in (0.5, length - 0.5):
            box((0.12, 0.12, 1.1), (left + 0.8 + i * (wide - 1.6) / 17, end, 6.4), WHITE)
    box((wide - 1.2, 0.1, 0.12), (middle, 0.5, 7.4), WHITE)
    random.seed(5)
    for row in range(9):
        y = 5 + row * 13 + (15 if row > 1 else 0)
        for column in range(10):
            for level in range(random.randint(3, 6)):
                box((2.4, 12, 2.5), (left + 2.2 + column * 2.52, y + 6, 6.6 + level * 2.6), random.choice(CARGO))
    y = 34
    box((wide - 2, 9, 19), (middle, y, 6.4), WHITE)
    box((wide + 3, 6, 2.8), (middle, y - 1.6, 25.4), WHITE)
    box((wide + 2.6, 0.1, 1.1), (middle, y - 4.7, 26.2), INK)
    for level in range(6):
        for i in range(9):
            box((1.3, 0.1, 1.1), (left + 3.2 + i * 2.55, y - 4.55, 8 + level * 2.8), "#4a6fa8")
    box((5, 5, 7), (middle + 5, y + 7, 25), "#ee5a33")
    box((5.1, 5.1, 1.6), (middle + 5, y + 7, 28.6), WHITE)
    for x in (middle - 6, middle - 3):
        cylinder(0.14, 7, (x, y, 28.2), WHITE, sides=6)
    return texels(along(since(mark), distance), 0.08)


ship(38)

# ------------------------------------------------------------ the far shore, and somebody under sail


def dhow(at, size):
    mark = since()
    prism([(-4, 0.9), (-3.2, -0.6), (2.6, -0.6), (5, 1.6)], 2.2, (0, -1.1, 0), "#8a4a2c")
    beam((0.4, 0, 0), (0.1, 0, 7), 0.16, "#5c2f1f")
    prism([(4.4, 1.4), (-3.7, 9.6), (-3.1, 1.7), (0, 1.0)], 0.06, (0, 0, 0), WHITE)
    return texels(move(since(mark), at, (0, 0, 0.12), size), 0.2)


dhow((-66, 118, -3), 1.7)
dhow((-104, 190, -3), 1.7)
profile = [(-260, 0)] + jagged((-260, 7), (120, 4), 46, 3.2, 4) + [(120, 0)]
texels(prism(profile, 4, (0, 330, -3), "#4f9c8a"), 0.02)
mark = since()
random.seed(21)
for i in range(34):
    x = -250 + i * 9 + random.uniform(-3, 3)
    high = random.uniform(9, 16)
    lean = random.uniform(-2, 2)
    beam((x, 326, 2), (x + lean, 326, high), 0.7, "#3a6f6a")
    for k in range(7):
        a = k * PI / 6
        beam((x + lean, 326, high), (x + lean + 5 * math.cos(a), 326, high + 2.4 * math.sin(a) - 1.4), 0.8, "#2f7f6d")
texels(since(mark), 0.1)

# ------------------------------------------------------------ too heavy for anybody


def forklift():
    """It has tried to lift the one crate that every project has. Its front wheels stand on x = 0."""
    yellow, dark = "#ffc12e", "#d1881c"
    mark = since()
    prism([(-1.75, 0.28), (0.12, 0.28), (0.12, 0.72), (-0.28, 0.78), (-0.42, 0.52), (-0.72, 0.52), (-0.8, 1.05), (-1.62, 1.12), (-1.8, 0.95)], 1.0, (0, -0.5, 0), yellow, bevel=0.04)
    box((0.62, 0.86, 0.14), (-1.2, 0, 1.08), INK, bevel=0.04)
    box((0.14, 0.8, 0.52), (-1.52, 0, 1.18), INK, rot=(0, -0.12, 0), bevel=0.04)
    for side in (-1, 1):
        for a, b in (((-1.62, 1.1), (-1.5, 2.12)), ((0.06, 0.7), (-0.32, 2.12))):
            strut((a[0], side * 0.44, a[1]), (b[0], side * 0.44, b[1]), 0.04, dark, sides=8)
        for x, r in ((0, 0.31), (-1.4, 0.24)):
            cylinder(r, 0.24, (x, side * 0.48 + 0.12, r), INK, rot=(PI / 2, 0, 0), sides=22, bevel=0.03)
            cylinder(r * 0.5, 0.26, (x, side * 0.48 + 0.13, r), "#e8e3d3", rot=(PI / 2, 0, 0), sides=14)
        box((0.12, 0.12, 2.2), (0.36, side * 0.3, 0.1), "#59617d")
        box((1.1, 0.13, 0.06), (0.92, side * 0.3, 0.1), "#59617d")
    box((1.3, 1.0, 0.07), (-0.9, 0, 2.1), yellow, bevel=0.02)
    for z in (0.5, 1.2, 1.95):
        box((0.1, 0.66, 0.1), (0.36, 0, z), "#59617d")
    strut((-0.32, 0, 0.75), (-0.5, 0, 1.15), 0.03, INK, sides=8)
    lathe(((0.14, 0), (0.18, 0), (0.18, 0.03), (0.14, 0.03)), (-0.5, 0, 1.15), INK, rot=(0, -0.5, 0), sides=18)
    move(since(mark), (0, 0, 0), (0, 0.2, 0))
    x, w, d, h = 1.95, 2.5, 1.7, 1.75
    box((w, d, h), (x, 0, 0.12), "#e3b577")
    for dy in (-d / 2 + 0.1, 0, d / 2 - 0.1):
        box((w, 0.16, 0.12), (x, dy, 0), "#b9793f")
    front = -d / 2 - 0.02
    for z in (0.12, h - 0.05):
        box((w + 0.06, 0.06, 0.17), (x, front, z), "#b9793f", bevel=0.01)
    for side in (-1, 1):
        box((0.17, 0.06, h), (x + side * (w / 2 - 0.06), front - 0.01, 0.12), "#b9793f", bevel=0.01)
    text("node_modules", 0.2, 0, (x, front + 0.012, 1.12), "#5c2f1f", font=FONT)
    for dx in (-0.22, 0.02):
        prism([(-0.07, 0), (0.07, 0), (0.07, 0.17), (0.13, 0.17), (0, 0.33), (-0.13, 0.17), (-0.07, 0.17)], 0.02, (x + 0.75 + dx * 1.3, front - 0.012, 0.46), "#5c2f1f")


mark = since()
forklift()
texels(move(since(mark), (-7.2, 17.4, 0), (0, 0, -0.16)), 0.6)

# ------------------------------------------------------------ somebody who ships containers, too


def whale():
    """It looks to the left. The surface of the sea is at z = 0."""
    mark = since()
    skin = blob(
        ((-2.3, 0, 0.35, 1.55), (-1.1, 0, 0.45, 1.75), (0.3, 0, 0.35, 1.6), (1.6, 0, 0.2, 1.2), (2.7, 0, 0.3, 0.8), (3.6, 0, 0.75, 0.5), (4.1, 0, 1.15, 0.36)),
        color="#3f8fd6", voxel=0.16, smooth=5, triangles=1600,
    )
    paint(skin, "#e4f3fb", faces=lambda polygon: polygon.normal.z < -0.15 and polygon.center.x < 1.8)
    for side in (-1, 1):
        sphere(0.15, (-2.55, side * 1.42, 0.72), WHITE, scale=(1, 0.6, 1.15), detail=2)
        sphere(0.085, (-2.6, side * 1.51, 0.73), INK, detail=2)
        tube([(-3.55 + 1.5 * i / 6, side * (0.98 + 0.55 * math.sin(PI * min(1, i / 4.5) / 2)), 0.14 - 0.17 * math.sin(PI * i / 6)) for i in range(7)], 0.04, color=INK, sides=6, steps=3)
        prism([(0, 0), (1.15, -0.25), (1.5, -0.6), (0.5, -0.5)], 0.14, (-1.3, side * 1.6 - 0.07, -0.05), "#3480c4", rot=(side * 0.5, 0, 0), bevel=0.03)
    rows = ((-1.75, -0.6, 0.55, 1.6), (-1.15, 0.0, 1.05), (-0.6,))
    for level, row in enumerate(rows):
        for i, x in enumerate(row):
            for dy in (-0.52, 0.52):
                box((1.06, 0.98, 0.84), (x, dy, 1.95 + level * 0.86 - 0.12 * max(0, x)), CARGO[(level * 3 + i * 2 + (dy > 0)) % len(CARGO)])
    box((4.6, 2.2, 0.16), (-0.1, 0, 1.82), "#3480c4", rot=(0, 0.035, 0), bevel=0.04)
    part("whale", texels(since(mark), 0.4), (0, 0, 0), occludes=False)

    mark = since()
    root = (4.25, 0, 1.35)
    for side in (-1, 1):
        prism([(-0.1, 0), (0.3, 0.12), (1.2, 0.95), (1.55, 1.7), (0.95, 1.45), (0.1, 1.05), (-0.12, 0.7)], 0.16, (0, -0.08, 0), "#3f8fd6", rot=(0, 0, side * PI / 2 - PI / 2 + PI / 2 * 0.86), bevel=0.04)
    move(since(mark), root, (0, -0.2, 0))
    part("whale_tail", since(mark), root, occludes=False)

    mark = since()
    root = (-2.35, 0, 1.85)
    for side in (-1, 1):
        for reach, high in ((0.62, 1.55), (1.0, 1.15)):
            tube(((0, 0, 0), (side * 0.06, 0, high * 0.8), (side * reach * 0.55, 0, high * 1.1), (side * reach, 0, high * 0.72)), [0.1, 0.12, 0.13, 0.05], color="#e9fbff", sides=8, steps=4)
        sphere(0.1, (side * 1.12, 0, 0.45), "#e9fbff", detail=2)
        sphere(0.07, (side * 0.72, 0, 0.75), "#e9fbff", detail=2)
    move(since(mark), root)
    part("whale_spout", since(mark), root, occludes=False)


whale()

# ------------------------------------------------------------ what brings the newest container

mark = since()
box((6, 2.3, 0.34), (0, STACK + 1.3, 0.2), "#ffc83d", bevel=0.05)
box((2.2, 1.7, 0.7), (0, STACK + 1.3, 0.54), "#ee5a33", bevel=0.08)
for side in (-1, 1):
    box((0.5, 2.44, 0.5), (side * 2.86, STACK + 1.3, 0), "#ffc83d", bevel=0.05)
    for depth in (0.7, 1.9):
        texels(box((0.09, 0.09, 40), (side * 0.8, STACK + depth, 1.2), INK, seam="none"), 0.1)
part("spreader", since(mark), (0, STACK + 1.3, 0), occludes=False)

mark = since()
SEAT = (0, STACK + 1.2, 0)
cat.sitting(SEAT, math.radians(-8))
part("cat_body", since(mark), SEAT, occludes=False)


def hidden(centre, normal):
    """Undersides, and the back of the stack."""
    behind = normal.y > 0.9 and centre.y > STACK and centre.y < STACK + 3 and abs(centre.x) < 4
    return (normal.z < -0.9 and centre.z < 0.5) or behind


finish("port", atlas=1536, samples=72, distance=2.2, hidden=hidden)
