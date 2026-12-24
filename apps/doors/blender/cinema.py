"""The wreck of a cinema, adrift in open sky. The screen is in the +Y direction, seats face it."""

import cat
from joinery import *

reset(31)

PALE = "#ffffff"
HULL = "#9bd8ea"
DEEP = "#4fa9c4"
RED = "#f0364f"
SHELL = "#3d9fbb"
SUIT = "#f9e6b2"
ORANGE = "#ff9d4d"
INKY = "#1d3b63"

random.seed(5)


def slab(outline, thickness, top, color, bevel=0.02):
    """A horizontal plate from an XY outline."""
    return prism([(x, -y) for x, y in outline], thickness, (0, 0, top - thickness), color, rot=(math.pi / 2, 0, 0), bevel=bevel)


def upright(outline, thickness, x, color, bevel=0.015, holes=()):
    """A wall plate from a YZ outline, its right face at `x`."""
    return prism(outline, thickness, (x, 0, 0), color, rot=(0, 0, math.pi / 2), bevel=bevel, holes=holes)


# ------------------------------------------------------------ floor

EDGE = [
    (5.9, -8.0), (5.9, 8.9), (-3.0, 8.9), (-4.6, 8.0), (-4.0, 6.9), (-6.6, 5.7), (-5.8, 4.7), (-8.3, 3.7), (-7.3, 2.8),
    (-10.2, 1.0), (-7.7, 0.5), (-6.3, 0.9), (-5.5, -0.8), (-7.2, -2.1), (-5.0, -2.5), (-4.5, -4.2), (-2.4, -4.3), (-2.9, -6.0),
    (-0.8, -6.0), (0.4, -8.6), (2.4, -7.6), (3.9, -9.2),
]
floor = slab(EDGE, 0.24, 0, PALE)
tile(floor, 2.35, 2.6)
under = slab([(x * 0.9 + 0.3, y * 0.93) for x, y in EDGE], 0.3, -0.24, HULL)
slab([(x * 0.62 + 1.6, y * 0.72 + 0.6) for x, y in EDGE], 0.5, -0.54, DEEP)
for i, y in enumerate((-6.4, -3.6, -0.9, 1.6, 4.2, 6.6)):
    reach = (-3.4, -5.9, -7.4, -9.0, -7.2, -5.0)[i]
    box((5.2 - reach, 0.2, 0.26), ((5.2 + reach) / 2, y, -0.8), DEEP, bevel=0.02)
for i, (x, y, lean, turn) in enumerate(((-6.2, 2.0, 0.5, 0.3), (-4.6, 5.3, -0.36, 1.1), (-3.4, -3.3, 0.42, -0.5), (-5.2, 0.1, -0.24, 0.8))):
    prism([(-0.75, -0.5), (0.6, -0.62), (0.95, 0.2), (0.1, 0.66), (-0.7, 0.34)], 0.09, (x, y, 0.16), PALE, rot=(math.pi / 2 + lean, 0.1, turn), bevel=0.012)
for i, (x, y, w, d) in enumerate(((1.1, 1.5, 0.9, 0.9), (-2.2, 3.9, 1.1, 0.7), (3.1, 5.7, 0.8, 0.8))):
    box((w, d, 0.035), (x, y, 0), HULL, bevel=0.012)
    for j in range(5):
        box((w - 0.24, 0.03, 0.02), (x, y - d / 2 + 0.16 + j * (d - 0.32) / 4, 0.03), DEEP)
for start, bend, end in (((-7.6, 1.2, -0.3), (-9.4, 0.4, -1.6), (-9.0, 1.2, -3.2)), ((-4.9, -3.6, -0.4), (-6.2, -4.6, -1.4), (-5.4, -5.0, -2.9)), ((-5.6, 5.0, -0.4), (-7.4, 5.8, -1.0), (-7.8, 5.2, -2.4)), ((0.2, -8.0, -0.4), (-0.4, -9.4, -1.0), (0.3, -9.8, -2.5))):
    tube((start, bend, end), (0.06, 0.055, 0.03), color=DEEP, sides=7)
    tube((start, (bend[0] + 0.5, bend[1] - 0.3, bend[2] - 0.5), (end[0] + 0.9, end[1] + 0.2, end[2] + 0.7)), 0.03, color=RED, sides=6)

# ------------------------------------------------------------ hull and right wall

HOLE = [(2.9, 5.0), (3.5, 5.5), (3.3, 6.1), (3.9, 6.7), (4.5, 6.2), (4.2, 5.6), (4.7, 5.0), (4.0, 4.4), (3.6, 4.6)]
upright(
    [(8.9, -0.5), (8.9, 7.7), (7.4, 8.1), (6.6, 7.3), (5.6, 8.5), (4.4, 8.9), (3.1, 7.6), (2.2, 8.0), (0.9, 6.0), (0.2, 6.6), (-1.0, 4.4), (-2.6, 5.4), (-3.7, 3.4), (-5.4, 3.9), (-6.6, 2.0), (-8.0, 2.4), (-8.0, -0.5)],
    0.16, 6.1, HULL, holes=(HOLE,),
)
clad = upright(
    [(8.7, 0), (8.7, 6.3), (7.7, 6.6), (6.9, 5.4), (5.9, 5.9), (5.0, 3.9), (4.0, 3.7), (2.6, 4.7), (1.7, 3.5), (0.7, 4.0), (0.1, 6.0), (-0.5, 3.3), (-1.8, 3.6), (-2.6, 2.4), (-4.2, 2.9), (-5.2, 1.4), (-6.8, 1.7), (-7.8, 0.7), (-7.8, 0)],
    0.14, 5.9, PALE,
)
for y in (6.6, 4.5, 2.4, 0.3, -1.8):
    box((0.05, 0.12, 3.1 if y > 0 else 2.2), (5.74, y, 0), HULL, bevel=0.012)
    box((0.09, 0.05, 1.9), (5.72, y + 0.14, 0.7), DEEP, bevel=0.01)
box((0.14, 15.6, 0.22), (5.7, 0.6, 0), HULL, bevel=0.02)
tube(((5.62, 8.4, 3.35), (5.62, 2.0, 3.35), (5.62, -1.4, 3.1), (5.62, -2.4, 2.2)), 0.07, color=DEEP, sides=9)
tube(((5.6, 8.4, 3.6), (5.6, 3.4, 3.6), (5.5, 2.6, 4.4), (5.2, 2.3, 5.2)), 0.045, color=RED, sides=8)

# ------------------------------------------------------------ cabinets along the wall


def rounded(w, h, r, steps=4):
    points = []
    for cx, cz, start in ((w / 2 - r, h - r, 0), (-w / 2 + r, h - r, 90), (-w / 2 + r, r, 180), (w / 2 - r, r, 270)):
        for i in range(steps + 1):
            angle = math.radians(start + 90 * i / steps)
            points.append((cx + math.cos(angle) * r, cz + math.sin(angle) * r))
    return points


def on_wall(objects, y, z, x):
    """Turns things modelled facing -Y so they face -X, away from the right wall."""
    return move(objects, (x, y, z), (0, 0, -math.pi / 2))


def door_plate(w, h, r=0.12, color=PALE, depth=0.05):
    prism(rounded(w, h, r), depth, (0, -depth, 0), color, bevel=0.012)


mark = since()
box((1.5, 1.05, 3.2), (0, 0.52, 0), PALE, bevel=0.03)
door_plate(1.2, 2.0, 0.1)
move(since(mark)[-1:], (0, 0, 0.16))
box((0.5, 0.05, 0.62), (0.0, -0.06, 2.42), HULL, bevel=0.012)
for i in range(6):
    box((0.42, 0.03, 0.035), (0.0, -0.095, 2.5 + i * 0.085), DEEP, rot=(0.5, 0, 0))
tube(((0.44, -0.05, 0.95), (0.44, -0.13, 0.98), (0.44, -0.13, 1.3), (0.44, -0.05, 1.33)), 0.022, color=DEEP, sides=8)
on_wall(since(mark), 7.55, 0, 4.72)

mark = since()
box((4.3, 1.15, 2.0), (0, 0.57, 0), PALE, bevel=0.05)
box((4.36, 1.2, 0.1), (0, 0.57, 2.0), HULL, bevel=0.02)
box((3.9, 0.5, 0.36), (0, 0.9, 2.1), PALE, bevel=0.03)
first = since()
door_plate(1.75, 1.6, 0.16)
prism(rounded(1.42, 1.26, 0.1), 0.02, (0, -0.066, 0.17), INKY, bevel=0.004)
for i in range(13):
    box((0.022, 0.03, 1.2), (-0.65 + i * 0.108, -0.09, 0.2), HULL)
for i in range(9):
    box((1.36, 0.036, 0.022), (0, -0.095, 0.26 + i * 0.135), HULL)
move(since(first), (-0.9, 0, 0.2))
first = since()
door_plate(0.95, 1.6, 0.12)
cylinder(0.075, 0.07, (-0.3, -0.05, 0.86), DEEP, rot=(math.pi / 2, 0, 0), sides=20, bevel=0.012)
box((0.5, 0.02, 0.16), (0.05, -0.06, 1.3), RED, bevel=0.006)
move(since(first), (0.72, 0, 0.2))
first = since()
door_plate(0.62, 1.6, 0.1)
for i in range(5):
    box((0.4, 0.03, 0.05), (0, -0.06, 0.3 + i * 0.12), DEEP, bevel=0.01)
move(since(first), (1.66, 0, 0.2))
on_wall(since(mark), 4.45, 0, 4.7)

mark = since()
prism(rounded(3.1, 2.55, 0.34, 6), 1.35, (0, 0, 0), PALE, bevel=0.03)
door_plate(2.3, 1.95, 0.24)
move(since(mark)[-1:], (-0.1, 0, 0.26))
box((0.04, 0.03, 1.9), (-0.1, -0.065, 0.3), DEEP)
cylinder(0.24, 0.08, (0.55, -0.05, 1.55), HULL, rot=(math.pi / 2, 0, 0), sides=32, bevel=0.02)
cylinder(0.17, 0.03, (0.55, -0.12, 1.55), INKY, rot=(math.pi / 2, 0, 0), sides=28)
for x in (-0.24, 0.05):
    box((0.05, 0.08, 0.36), (x, -0.08, 1.05), DEEP, bevel=0.014)
box((0.62, 0.02, 0.3), (-0.72, -0.06, 1.62), "#8fd17a", bevel=0.01)
for i in range(4):
    box((0.1, 0.02, 0.06), (-0.92 + i * 0.13, -0.075, 1.36), (RED, ORANGE, SUIT, PALE)[i], bevel=0.008)
on_wall(since(mark), 0.5, 0, 4.5)

mark = since()
for i, (x, turn) in enumerate(((-1.5, 0.2), (-1.12, -0.3), (0.4, 0.1))):
    lathe(((0, 0), (0.12, 0), (0.17, 0.4), (0.18, 0.41), (0.16, 0.41), (0.11, 0.02), (0, 0.02)), (x, 0.42, 2.1), RED if i % 2 else PALE, sides=20)
    for j in range(16):
        sphere(0.045, (x + random.uniform(-0.11, 0.11), 0.42 + random.uniform(-0.11, 0.11), 2.5 + random.random() * 0.08), "#fff4c8", detail=1)
box((0.5, 0.36, 0.5), (1.35, 0.42, 2.1), DEEP, bevel=0.04)
cylinder(0.1, 0.12, (1.35, 0.42, 2.6), HULL, sides=18, bevel=0.01)
on_wall(since(mark), 4.45, 0, 4.7)

# ------------------------------------------------------------ under and beside the screen


def braced(x, w, cut_left=0.0):
    mark = since()
    outline = [(-w / 2 + cut_left, 0), (w / 2, 0), (w / 2, 1.5), (-w / 2, 1.5)] if not cut_left else [
        (-w / 2 + 0.5, 0), (w / 2, 0), (w / 2, 1.5), (-w / 2 + 0.15, 1.5), (-w / 2 + 0.4, 1.12), (-w / 2, 0.86), (-w / 2 + 0.32, 0.5), (-w / 2 + 0.1, 0.24)]
    prism(outline, 0.55, (0, 0, 0), HULL, bevel=0.02)
    box((w - (0.7 if cut_left else 0.3), 0.06, 1.0), (0.16 if cut_left else 0, -0.05, 0.25), PALE, bevel=0.02)
    inner = w - (1.0 if cut_left else 0.6)
    middle = 0.16 if cut_left else 0
    for side in (-1, 1):
        strut((middle + side * inner / 2, -0.1, 0.36), (middle, -0.1, 1.14), 0.035, DEEP, sides=6)
    box((w - 0.1, 0.14, 0.12), (0.05 if cut_left else 0, -0.06, 1.44), PALE, bevel=0.02)
    for side in (-1, 1):
        box((0.09, 0.05, 0.09), (middle + side * (inner / 2 + 0.05), -0.1, 1.2), DEEP, bevel=0.01)
    return move(since(mark), (x, 7.9, 0))


braced(-3.35, 2.3, 0.5)
braced(-0.55, 3.0)
braced(2.3, 2.4)

mark = since()
column = [(-0.85, 0), (0.85, 0), (0.85, 2.4), (0.62, 2.7), (0.62, 4.0), (0.85, 4.3), (0.85, 6.7), (-0.85, 6.7), (-0.85, 4.3), (-0.62, 4.0), (-0.62, 2.7), (-0.85, 2.4)]
prism(column, 0.5, (0, 0, 0), PALE, bevel=0.025)
prism([(x * 0.74, z * 0.93 + 0.23) for x, z in column], 0.03, (0, -0.02, 0), DEEP, bevel=0.005)
for i in range(30):
    z = 0.42 + i * 0.205
    half = 0.4 if 2.6 < z < 4.1 else 0.58
    box((half * 2, 0.07, 0.05), (0, -0.05, z), HULL, rot=(0.6, 0, 0))
move(since(mark), (4.45, 8.05, 0))
for x in (-4.6, 2.9):
    box((0.24, 0.24, 7.6), (x, 8.62, 0), HULL, bevel=0.02)
    for z in (1.9, 3.6, 5.3, 7.0):
        box((0.34, 0.1, 0.12), (x, 8.47, z), DEEP, bevel=0.012)
box((8.2, 0.2, 0.22), (-0.85, 8.62, 7.5), HULL, bevel=0.02)
for i in range(7):
    strut((-4.6 + i * 1.07, 8.62, 7.6 if i % 2 else 6.9), (-4.6 + (i + 1) * 1.07, 8.62, 6.9 if i % 2 else 7.6), 0.05, DEEP, sides=6)

SCREEN = (-0.95, 7.7, 4.55)
SCREEN_W, SCREEN_H = 9.0, 5.0625
box((SCREEN_W + 0.36, 0.16, SCREEN_H + 0.36), (SCREEN[0], SCREEN[1] + 0.13, SCREEN[2] - (SCREEN_H + 0.36) / 2), PALE, bevel=0.03)
anchor("screen", (SCREEN[0], SCREEN[1] + 0.03, SCREEN[2]))
for x in (-5.0, 3.1):
    tube(((x, 7.9, 7.1), (x - 0.4, 7.6, 8.6), (x + 0.5, 7.0, 10.4)), 0.022, color=DEEP, sides=6)

# drawn right back, so that it never hangs in front of the picture
CURTAIN = (5.0, 7.15, 7.4)
mark = since()
strut((-1.12, 0, 0), (1.05, 0, 0.0), 0.06, BRASS, sides=12)
sphere(0.11, (-1.17, 0, 0), BRASS, detail=2)
for i in range(7):
    x = -0.84 + i * 0.28
    lathe(((0.075, 0), (0.095, 0), (0.095, 0.03), (0.075, 0.03)), (x, 0, -0.02), BRASS, rot=(0, math.pi / 2, 0), sides=14)
move(since(mark), (CURTAIN[0], CURTAIN[1], CURTAIN[2] + 0.05))


def curtain(width, height, folds, torn):
    """A heavy pleated curtain with a ripped hem, hanging from z = 0."""
    bm = bmesh.new()
    columns, rows = folds * 6, 12
    grid = []
    for i in range(columns + 1):
        u = i / columns
        hem = height * (0.92 + torn * (0.5 * math.sin(u * 9.0) + 0.5 * math.sin(u * 23.0 + 1.0)) * 0.22)
        line = []
        for j in range(rows + 1):
            v = j / rows
            sway = math.sin(u * folds * 2 * math.pi) * (0.07 + 0.09 * v)
            line.append(bm.verts.new(((u - 0.5) * width * (1 - 0.16 * v), sway, -hem * v)))
        grid.append(line)
    for i in range(columns):
        for j in range(rows):
            bm.faces.new((grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]))
    mesh = bpy.data.meshes.new("curtain")
    bm.to_mesh(mesh)
    bm.free()
    return mesh


cloth = adopt(curtain(1.84, 5.9, 5, 1.0), "curtain", color=RED, smooth=60)
paint(cloth, "#ffb74d", faces=lambda polygon: polygon.center.z < -5.05)
part("curtain", move([cloth], CURTAIN), CURTAIN)

# ------------------------------------------------------------ seats


def seat(name, at, turn=0.0, fold=0.0):
    """A theatre seat facing the screen. The cushion is its own part so it can tip up."""
    mark = since()
    lean = 0.16
    prism(rounded(0.98, 1.12, 0.2, 5), 0.2, (0, 0, 0), RED, bevel=0.05)
    prism(rounded(0.84, 0.98, 0.15, 5), 0.06, (0, -0.07, 0.03), SHELL, bevel=0.02)
    box((0.3, 0.012, 0.05), (0, -0.078, 0.86), PALE, bevel=0.004)
    move(since(mark), (0, -0.2, 0.52), (lean, 0, 0))
    for side in (-1, 1):
        box((0.11, 0.74, 0.09), (side * 0.56, 0.12, 0.78), SHELL, bevel=0.03)
        prism([(-0.26, 0), (0.24, 0), (0.18, 0.74), (-0.2, 0.74)], 0.07, (side * 0.56 + 0.035, 0.1, 0.06), DEEP, rot=(0, 0, math.pi / 2), bevel=0.012)
    box((1.05, 0.5, 0.07), (0, 0.05, 0), DEEP, bevel=0.015)
    move(since(mark), at, (0, 0, turn))
    mark = since()
    prism(rounded(0.92, 0.66, 0.12, 4), 0.19, (0, 0, 0), RED, rot=(-math.pi / 2, 0, 0), bevel=0.05)
    move(since(mark), (0, -0.08, 0.68), (fold, 0, 0))
    move(since(mark), at, (0, 0, turn))
    hinge = Matrix.Translation(at) @ Euler((0, 0, turn)).to_matrix().to_4x4() @ Vector((0, -0.08, 0.58))
    part(f"cushion_{name}", since(mark), tuple(hinge))


box((5.6, 4.0, 0.34), (3.1, -6.2, 0), PALE, bevel=0.03)
box((5.6, 0.06, 0.1), (3.1, -4.17, 0.2), DEEP, bevel=0.01)
FRONT = -2.7
for i, x in enumerate((-0.6, 0.62, 1.84, 3.06)):
    seat(f"a{i}", (x, FRONT, 0))
for i, x in enumerate((1.1, 2.32, 3.54, 4.76)):
    seat(f"b{i}", (x, -4.9, 0.34))
seat("c0", (4.1, -7.0, 0.34))
glow("aisle", [box((0.5, 0.03, 0.05), (x, -4.21, 0.1), "#ffd98a") for x in (0.9, 2.3, 3.7, 5.0)])

LOOSE = (-11.6, 1.6, -1.5)
mark = since()
seat("adrift", LOOSE, 0.5)
prism([(-0.6, -0.55), (0.55, -0.7), (0.8, 0.1), (0.3, 0.62), (-0.66, 0.4)], 0.12, (LOOSE[0], LOOSE[1], LOOSE[2] - 0.12), PALE, rot=(math.pi / 2, 0, 0.5), bevel=0.015)
part("seat_adrift", since(mark), (LOOSE[0], LOOSE[1], LOOSE[2] + 0.5))

# ------------------------------------------------------------ the audience

VIEWER = (-0.6, FRONT, 0)
HEAD = (-0.6, FRONT + 0.03, 1.62)
SHOULDER = (-0.6 - 0.29, FRONT + 0.03, 1.31)


def cuff(at, radius, rot=(0, 0, 0), color=ORANGE):
    """A sealed ring where two pieces of the suit meet."""
    lathe(((radius * 0.92, 0), (radius * 1.08, 0.014), (radius * 1.08, 0.046), (radius * 0.92, 0.06)), at, color, rot=rot, sides=24)


mark = since()
blob(
    (
        (0, 0.08, 0.78, 0.26), (0, 0.06, 0.96, 0.285), (0, 0.04, 1.14, 0.275), (-0.2, 0.03, 1.28, 0.17), (0.2, 0.03, 1.28, 0.17), (0, 0.03, 1.36, 0.19),
        (-0.15, 0.3, 0.83, 0.165), (-0.18, 0.5, 0.86, 0.16), (-0.2, 0.68, 0.82, 0.15), (0.15, 0.3, 0.83, 0.165), (0.18, 0.5, 0.86, 0.16), (0.2, 0.68, 0.82, 0.15),
        (-0.21, 0.76, 0.62, 0.135), (-0.21, 0.79, 0.44, 0.135), (0.21, 0.76, 0.62, 0.135), (0.21, 0.79, 0.44, 0.135),
        (0.37, 0.03, 1.22, 0.14), (0.49, 0.04, 1.09, 0.128), (0.55, 0.1, 0.98, 0.12), (0.56, 0.22, 0.94, 0.112), (0.56, 0.33, 0.93, 0.104),
    ),
    color=SUIT, voxel=0.024, smooth=7, triangles=4200, name="suit",
)
for side in (-1, 1):
    blob(((side * 0.21, 0.8, 0.22, 0.145), (side * 0.21, 0.9, 0.17, 0.135), (side * 0.21, 1.01, 0.15, 0.12)), color=PALE, voxel=0.022, smooth=5, triangles=800)
    cuff((side * 0.21, 0.79, 0.31), 0.142)
blob(((0.56, 0.44, 0.93, 0.082), (0.56, 0.53, 0.915, 0.074), (0.5, 0.49, 0.905, 0.045)), color=PALE, voxel=0.017, smooth=4, triangles=600)
cuff((0.56, 0.345, 0.93), 0.108, (-math.pi / 2, 0, 0))
cuff((0, 0.03, 1.47), 0.215)
prism(rounded(0.26, 0.17, 0.035), 0.05, (0, 0.355, 1.06), PALE, bevel=0.012)
for i, color in enumerate((RED, ORANGE, SHELL)):
    cylinder(0.02, 0.018, (-0.07 + i * 0.07, 0.36, 1.18), color, rot=(-math.pi / 2, 0, 0), sides=14)
box((0.17, 0.014, 0.03), (0, 0.362, 1.09), INKY)
bucket_at = (-0.03, 0.44, 0.98)
lathe(((0, 0), (0.125, 0), (0.18, 0.33), (0.19, 0.335), (0.17, 0.335), (0.115, 0.02), (0, 0.02)), bucket_at, PALE, sides=28)
for i in range(9):
    angle = i * 2 * math.pi / 9
    strut((bucket_at[0] + math.cos(angle) * 0.127, bucket_at[1] + math.sin(angle) * 0.127, bucket_at[2] + 0.005), (bucket_at[0] + math.cos(angle) * 0.182, bucket_at[1] + math.sin(angle) * 0.182, bucket_at[2] + 0.325), 0.015, RED, sides=5)
for i in range(30):
    away, angle = 0.14 * math.sqrt(random.random()), random.uniform(0, 2 * math.pi)
    sphere(0.042, (bucket_at[0] + math.cos(angle) * away, bucket_at[1] + math.sin(angle) * away, bucket_at[2] + 0.31 + (0.14 - away) * 0.5), "#fff4c8", detail=1)
move(since(mark), VIEWER)
part("astronaut_body", since(mark), (VIEWER[0], VIEWER[1], 0.8))

mark = since()
sphere(0.3, (0, 0, 0.2), SUIT, scale=(1, 1, 0.97), detail=4)
sphere(0.252, (0, 0.097, 0.205), INKY, scale=(0.99, 0.95, 0.83), detail=4)
sphere(0.05, (0.12, 0.305, 0.3), PALE, scale=(1.3, 0.3, 0.62), detail=2)
sphere(0.02, (0.03, 0.335, 0.33), PALE, scale=(1.2, 0.3, 0.7), detail=2)
for side in (-1, 1):
    cylinder(0.086, 0.05, (side * 0.278, -0.01, 0.2), ORANGE, rot=(0, side * math.pi / 2, 0), sides=26, bevel=0.012)
    cylinder(0.045, 0.02, (side * 0.328, -0.01, 0.2), PALE, rot=(0, side * math.pi / 2, 0), sides=20, bevel=0.006)
strut((0.3, -0.03, 0.24), (0.33, -0.1, 0.56), 0.01, DEEP, sides=6)
sphere(0.034, (0.332, -0.105, 0.575), RED, detail=2)
move(since(mark), HEAD)
part("astronaut_head", since(mark), (HEAD[0], HEAD[1], HEAD[2] - 0.02))

mark = since()
blob(((0, 0, 0, 0.145), (-0.09, 0.04, -0.11, 0.13), (-0.14, 0.12, -0.2, 0.12), (-0.07, 0.24, -0.2, 0.11), (0.04, 0.33, -0.15, 0.1)), color=SUIT, voxel=0.02, smooth=6, triangles=1500)
blob(((0.11, 0.39, -0.1, 0.078), (0.17, 0.43, -0.06, 0.066), (0.1, 0.45, -0.06, 0.045)), color=PALE, voxel=0.016, smooth=4, triangles=600)
cuff((0.045, 0.335, -0.147), 0.104, (-1.05, 0.72, 0))
slope = Vector((0.58, 0, 0.81))
for i, (color, tall) in enumerate((("#1f1a2e", 0.034), ("#ffffff", 0.01), ("#d3202f", 0.034), ("#ffffff", 0.01), ("#1d7a3a", 0.034))):
    box((0.014, 0.17, tall), tuple(Vector((-0.135, 0.02, 0.062)) - slope * (i * 0.0245)), color, rot=(0, 0.62, 0), centred=True)
move(since(mark), SHOULDER)
part("astronaut_arm", since(mark), SHOULDER)

ELBOW = Vector(SHOULDER) + Vector((-0.25, 0.17, 0.02))
mark = since()
blob(((0.25, -0.17, -0.02, 0.145), (0.13, -0.09, -0.02, 0.134), (0, 0, 0, 0.122)), color=SUIT, voxel=0.02, smooth=5, triangles=700)
move(since(mark), tuple(ELBOW))
part("astronaut_sleeve", since(mark), SHOULDER)
mark = since()
blob(((0, 0, 0, 0.12), (-0.02, 0.012, 0.13, 0.112), (-0.045, 0.025, 0.26, 0.102)), color=SUIT, voxel=0.02, smooth=5, triangles=900)
cuff((-0.045, 0.025, 0.255), 0.108, (-0.1, -0.15, 0))
OPEN_HAND = (
    (0, 0.37, 0.068), (-0.035, 0.43, 0.074), (0.035, 0.43, 0.07),
    (-0.085, 0.51, 0.038), (-0.108, 0.575, 0.036), (-0.034, 0.53, 0.039), (-0.042, 0.61, 0.038),
    (0.022, 0.53, 0.039), (0.027, 0.61, 0.038), (0.074, 0.505, 0.037), (0.097, 0.565, 0.034),
    (0.092, 0.395, 0.04), (0.143, 0.44, 0.037),
)
blob(
    [(across * 0.7 - 0.05 - (up - 0.37) * 0.15, across * -0.7 + 0.03, up, radius) for across, up, radius in OPEN_HAND],
    color=PALE, voxel=0.0105, smooth=2, triangles=1500,
)
move(since(mark), tuple(ELBOW))
part("astronaut_wave", since(mark), tuple(ELBOW))

# ------------------------------------------------------------ boulders


def boulder(name, at, seed, planes=26):
    """Rock with real facets: a ball planed flat from many sides, in two lumps grown together."""
    rng = random.Random(seed)

    def lump(centre, radius, stretch):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1)
        for _ in range(planes):
            normal = Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 0.8))).normalized()
            depth = rng.uniform(0.6, 0.88)
            for vertex in bm.verts:
                over = vertex.co.dot(normal) - depth
                if over > 0:
                    vertex.co -= normal * over
        for vertex in bm.verts:
            vertex.co = Vector(centre) + Vector([vertex.co[i] * radius * stretch[i] for i in range(3)])
        mesh = bpy.data.meshes.new("lump")
        bm.to_mesh(mesh)
        bm.free()
        return adopt(mesh, "lump", color=SHELL)

    mark = since()
    lump((0, 0, 0), 0.78, (1.0, 0.86, 1.18))
    lump((rng.uniform(-0.4, 0.4), rng.uniform(-0.3, 0.3), rng.uniform(-0.5, 0.2)), 0.62, (1.1, 0.9, 1.0))
    rock = join(since(mark), "lumps")
    remesh = rock.modifiers.new("remesh", "REMESH")
    remesh.mode = "VOXEL"
    remesh.voxel_size = 0.05
    facets = rock.modifiers.new("facets", "DECIMATE")
    facets.decimate_type = "DISSOLVE"
    facets.angle_limit = math.radians(11)
    bake_modifiers(rock)
    paint(rock, SHELL)
    paint(rock, SHELL, faces=lambda polygon: polygon.area > 0.02, seam="face")
    texels(rock, 0.5)
    move([rock], at)
    part(name, [rock], at)


for i in range(4):
    boulder(f"rock{i}", (40 + i * 6, 40, 0), 11 + i * 7)

# ------------------------------------------------------------ projector on its broken balcony

mark = since()
slab([(-1.9, -1.1), (-0.6, -1.7), (0.9, -1.35), (2.1, -1.6), (2.4, 0.2), (1.7, 1.3), (0.5, 1.05), (-0.4, 1.5), (-1.6, 0.9), (-2.3, 0.1)], 0.22, 0, PALE)
slab([(-1.3, -0.7), (0.9, -0.95), (1.7, 0.3), (0.4, 0.8), (-1.1, 0.6)], 0.4, -0.22, DEEP)
for x, y in ((-0.42, -0.3), (0.42, -0.3), (0, 0.42)):
    strut((x * 1.5, y * 1.5, 0), (x * 0.4, y * 0.4, 1.12), 0.05, DEEP, sides=8)
box((0.62, 1.15, 0.72), (0, -0.05, 1.12), HULL, bevel=0.05)
box((0.5, 0.5, 0.4), (0, -0.42, 1.84), PALE, bevel=0.04)
for i in range(5):
    box((0.02, 0.36, 0.05), (0.315, -0.2, 1.26 + i * 0.1), DEEP, bevel=0.006)
lathe(((0, 0), (0.16, 0), (0.16, 0.12), (0.2, 0.14), (0.2, 0.34), (0.235, 0.36), (0.235, 0.46), (0.19, 0.46), (0.17, 0.3), (0, 0.28)), (0, 0.5, 1.5), ORANGE, rot=(-math.pi / 2, 0, 0), sides=30)
for y, z in ((-0.62, 2.62), (0.5, 2.5)):
    strut((0.12, y * 0.5, 1.8), (0.12, y, z), 0.045, DEEP, sides=8)
stand = since(mark)
BOOTH = (1.6, -13.2, 4.7)
AIM = -math.atan2(SCREEN[0] - BOOTH[0], SCREEN[1] - BOOTH[1])
move(stand, BOOTH, (0, 0, AIM))


def reel(name, y, z, radius):
    mark = since()
    ring = [(math.cos(a) * radius, math.sin(a) * radius) for a in np.linspace(0, 2 * math.pi, 40, endpoint=False)]
    windows = []
    for i in range(5):
        base = 2 * math.pi * i / 5
        arc = [(math.cos(base + a) * radius * 0.84, math.sin(base + a) * radius * 0.84) for a in np.linspace(-0.42, 0.42, 7)]
        arc += [(math.cos(base + a) * radius * 0.34, math.sin(base + a) * radius * 0.34) for a in np.linspace(0.3, -0.3, 4)]
        windows.append(arc)
    for x in (0.0, 0.16):
        prism(ring, 0.025, (x, 0, 0), PALE, rot=(0, 0, math.pi / 2), bevel=0.004, holes=windows)
    cylinder(radius * 0.72, 0.12, (0.015, 0, 0), INKY, rot=(0, math.pi / 2, 0), sides=36)
    cylinder(0.07, 0.26, (-0.05, 0, 0), RED, rot=(0, math.pi / 2, 0), sides=16)
    move(since(mark), (0.12, y, z))
    move(since(mark), BOOTH, (0, 0, AIM))
    pivot = Matrix.Translation(BOOTH) @ Euler((0, 0, AIM)).to_matrix().to_4x4() @ Vector((0.12, y, z))
    part(name, since(mark), tuple(pivot))


reel("reel_back", -0.62, 2.62, 0.62)
reel("reel_front", 0.5, 2.5, 0.5)
lens = Matrix.Translation(BOOTH) @ Euler((0, 0, AIM)).to_matrix().to_4x4() @ Vector((0, 0.98, 1.5))
glow("lens", [sphere(0.15, tuple(lens - Vector((0, 0.06, 0))), "#fffbe6", detail=2)])
anchor("lens", tuple(lens), (0, 0, AIM + math.pi))
anchor("booth", BOOTH, (0, 0, AIM))

# ------------------------------------------------------------ the doorway, torn out of the hallway

DOOR_AT = (0, -62.0, 19.0)
DOOR_TURN = (0, 0, math.radians(45))
mark = since()
frame(color=PALE, crown=False)
move(since(mark), (0, 0, 0), (0, 0, math.pi))
porch = slab([(-1.5, -0.12), (1.45, -0.12), (1.7, 0.4), (1.1, 0.75), (0.8, 1.15), (0.2, 0.86), (-0.4, 1.35), (-0.8, 0.8), (-1.6, 0.7)], 0.14, 0, PALE)
tile(porch, 0.4, 9.0)
for side, points in ((-1, [(-0.78, 0), (-1.5, 0), (-1.72, 0.9), (-1.42, 1.5), (-1.62, 2.3), (-1.2, 2.86), (-0.78, 2.76)]), (1, [(0.78, 0), (0.78, 2.76), (1.3, 3.02), (1.66, 2.2), (1.38, 1.7), (1.74, 0.8), (1.5, 0)])):
    prism(points, 0.14, (0, -0.14, 0), PALE, bevel=0.012)
prism([(-0.78, 2.63), (-0.78, 2.84), (-0.3, 3.1), (0.2, 2.9), (0.78, 3.06), (0.78, 2.63)], 0.14, (0, -0.14, 0), PALE, bevel=0.012)
move(since(mark), DOOR_AT, DOOR_TURN)
mark = since()
for direction in (-1, 1):
    centre = direction * WIDTH / 4
    prism(rounded(WIDTH / 2 - 0.012, HEIGHT - 0.012, 0.01, 1), 0.05, (centre, -0.06, 0.006), RED, bevel=0.008)
    lathe(((0.0, 0.0), (0.2, 0.0), (0.2, 0.03), (0.165, 0.04), (0.0, 0.04)), (centre, -0.012, 1.62), BRASS, rot=(-math.pi / 2, 0, 0), sides=30)
    cylinder(0.16, 0.01, (centre, 0.02, 1.62), "#fff6e0", rot=(-math.pi / 2, 0, 0), sides=28)
move(since(mark), DOOR_AT, DOOR_TURN)
part("shut", since(mark), DOOR_AT)
anchor("doorway", DOOR_AT, DOOR_TURN)

# ------------------------------------------------------------ cat, light, bake

cat.sitting((2.32, -5.0, 1.93), 0.12)

area_light("a", (SCREEN[0], SCREEN[1] - 0.15, SCREEN[2]), (SCREEN_W, SCREEN_H), 1700, (math.pi / 2, 0, math.pi))
area_light("a", (CURTAIN[0] - 0.7, CURTAIN[1] - 1.5, SCREEN[2] + 0.3), (0.5, 4.6), 260, (math.radians(75), 0, math.radians(-25)))
for x in (0.9, 2.3, 3.7, 5.0):
    area_light("b", (x, -4.1, 0.14), (0.5, 0.05), 6, (math.radians(70), 0, math.pi))
area_light("b", (4.4, 4.4, 2.9), (3.4, 0.2), 60, (0, math.radians(20), 0))

finish("cinema", atlas=2048, samples=128, distance=2.2,
       hidden=lambda centre, normal: normal.z < -0.9 and -0.25 < centre.z < 0.01 and centre.y > -9)
