"""A street in Nairobi while the sun goes down. +Y looks along it, over the crossroads in front of the
door and towards the sun. The nganya that comes down it is built a long way off, so that neither
darkens the other.
"""

import nganya
from joinery import FONT
from kit import *

reset(254)
PI = math.pi
CREAM, INK, GLOW = "#fff4c7", "#22183e", "#ffd27a"
PINK, CYAN = "#ff3fb4", "#23f0e0"
# Where our pavement ends and the one across the road begins, and half of what the street is wide.
KERB, FAR = 11.0, 20.6
LANES, WALLS = 6.4, 9.0
ROAD = -0.14
AWAY = (300, 0, 0)
lamps, tubes = [], []


def pipe(points, radius, color, loop=False):
    return tube(points, radius, color=color, sides=6, curved=False, closed=loop)


anchor("doorway", (0, 0, 0))

# ------------------------------------------------------------ the ground

pavement = box((90, KERB + 4, 0.4), (0, (KERB - 4) / 2, -0.4), "#b9678f")
tile(pavement, 1.3, 1.3)
texels(pavement, 0.16)
texels(box((90, FAR - KERB + 0.4, 0.2), (0, (KERB + FAR) / 2, ROAD - 0.2), "#5a2a66", seam="none"), 0.12)
texels(box((LANES * 2 + 0.4, 150, 0.2), (0, FAR + 75, ROAD - 0.2), "#5a2a66", seam="none"), 0.12)
for side in (-1, 1):
    texels(box((40, 150, 0.4), (side * (LANES + 20), FAR + 75, -0.4), "#a4567f", seam="none"), 0.12)
    for i in range(44):
        box((0.24, 1.99, 0.42), (side * LANES, FAR + 1.2 + i * 2, -0.4), INK if i % 2 else CREAM)
for i in range(60):
    box((0.99, 0.24, 0.42), (i - 29.5, KERB, -0.4), CREAM if i % 2 else INK)
    if abs(i - 29.5) > LANES:
        box((0.99, 0.24, 0.42), (i - 29.5, FAR, -0.4), CREAM if i % 2 else INK)
for i in range(9):
    box((0.66, 2.7, 0.01), ((i - 4) * 1.34, FAR + 2.3, ROAD), CREAM)
for i in range(18):
    box((0.13, 2.2, 0.01), (0, FAR + 8 + i * 5, ROAD), "#ffcf7a")
for i in range(17):
    if abs(i - 8) > 1:
        box((1.9, 0.12, 0.01), ((i - 8) * 3.9, (KERB + FAR) / 2, ROAD), "#ffcf7a")

# ------------------------------------------------------------ the houses


def facade(width, height, wall, trim, lit, awning=True):
    """What makes a wall that looks along -Y a shop, with rooms to let above it."""
    window = box((width - 0.9, 0.06, 1.5), (0, -0.02, 0.85), GLOW if lit else INK)
    if lit:
        lamps.append(window)
        for i in range(3):
            box((0.05, 0.05, 1.5), ((i - 1) * (width - 0.9) / 3, -0.07, 0.85), wall)
    else:
        for i in range(6):
            box((width - 0.94, 0.05, 0.2), (0, -0.07, 0.87 + i * 0.25), trim)
    box((width - 0.7, 0.16, 0.1), (0, -0.1, 0.75), trim)
    if awning:
        stripes = round(width / 0.42)
        step = (width - 0.2) / stripes
        for i in range(stripes):
            box((step - 0.004, 1.1, 0.07), ((i - (stripes - 1) / 2) * step, -0.5, 2.46), CREAM if i % 2 else trim, (0.32, 0, 0))
    box((width - 0.5, 0.08, 0.46), (0, -0.05, 2.84), trim)
    for floor in range(int((height - 3.4) / 1.35)):
        count = round(width / 1.3)
        for i in range(count):
            on = random.random() < 0.5
            pane = box((0.66, 0.06, 0.86), ((i - (count - 1) / 2) * 1.2, -0.02, 3.62 + floor * 1.35), GLOW if on else INK)
            if on:
                lamps.append(pane)


def rooftop(width, height, depth):
    """Everybody in Nairobi keeps water on the roof, and most a dish."""
    if random.random() < 0.7:
        x, y = random.uniform(-0.25, 0.25) * width, depth * 0.35
        for u, v in ((-0.4, -0.4), (0.4, -0.4), (-0.4, 0.4), (0.4, 0.4)):
            box((0.09, 0.09, 0.6), (x + u, y + v, height), INK)
        cylinder(0.66, 1.05, (x, y, height + 0.6), INK, sides=14, bevel=0.06)
        cylinder(0.2, 0.12, (x, y, height + 1.65), INK, sides=10)
    if random.random() < 0.5:
        x = random.uniform(-0.4, 0.4) * width
        strut((x, 0.6, height), (x, 0.6, height + 1.7), 0.03, INK, sides=5)
        for i in range(3):
            strut((x - 0.4 + i * 0.1, 0.6, height + 1.1 + i * 0.22), (x + 0.4 - i * 0.1, 0.6, height + 1.1 + i * 0.22), 0.02, INK, sides=4)


def house(at, turn, width, height, wall, trim, lit, depth=5.0, awning=True, fine=1.0):
    """A house whose front looks along -Y before it is turned."""
    mark = since()
    box((width - 0.05, depth, height), (0, depth / 2, 0), wall)
    box((width + 0.06, depth + 0.1, 0.18), (0, depth / 2, height), trim)
    facade(width, height, wall, trim, lit, awning)
    rooftop(width, height, depth)
    return move(texels(since(mark), fine), at, (0, 0, turn))


def windows(x, y, width, height, turn):
    """A blank side wall gets a few as well."""
    mark = since()
    for floor in range(int((height - 3.4) / 1.35)):
        for i in range(3):
            on = random.random() < 0.5
            pane = box((0.66, 0.06, 0.86), ((i - 1) * width / 3.2, -0.02, 3.62 + floor * 1.35), GLOW if on else INK)
            if on:
                lamps.append(pane)
    move(since(mark), (x, y, 0), (0, 0, turn))


CORNER = FAR + 2.4
for side in (-1, 1):
    # the ones that look at the door
    x = WALLS
    for width, height, wall, trim, lit in (
        ((5.2, 6.6, "#e56356", "#5b2a78", True), (4.4, 3.6, "#3f8f9c", "#ffe2a4", True), (4.6, 5.0, "#8f4a9c", "#ffc05e", False), (5.0, 6.4, "#4f58ac", "#ff8f7a", True), (4.4, 3.6, "#b33a75", "#ffc05e", True))
        if side < 0 else
        ((5.2, 5.2, "#b33a75", "#ffc05e", True), (4.4, 3.6, "#ffb85c", "#5b2a78", True), (4.6, 6.4, "#4f58ac", "#7fe0d0", False), (5.0, 3.7, "#e8705c", "#5b2a78", True), (4.4, 5.0, "#8f4a9c", "#ffc05e", True))
    ):
        house((side * (x + width / 2), CORNER, 0), 0, width, height, wall, trim, lit)
        if x == WALLS:
            windows(side * WALLS, CORNER + 2.5, 5, height, -side * PI / 2)
        x += width
    # and the two rows along the street, which get lower towards the sun
    y = CORNER + 5
    for i, (width, height, wall, trim, lit) in enumerate(
        ((5.0, 9.2, "#4f58ac", "#ffb85c", True), (4.4, 6.4, "#ffb85c", "#b33a75", False), (5.2, 7.8, "#c04a7c", "#ffe2a4", True), (4.6, 5.1, "#3f8f9c", "#ffe2a4", True), (5.0, 6.5, "#e8705c", "#5b2a78", False), (4.4, 5.0, "#8f4a9c", "#7fe0d0", True), (5.4, 3.7, "#4f58ac", "#ff8f7a", True), (4.6, 5.0, "#b33a75", "#ffc05e", False), (6, 3.6, "#e56356", "#5b2a78", True), (6, 4.9, "#8f4a9c", "#ffc05e", True), (6, 3.6, "#ffb85c", "#b33a75", True), (7, 3.6, "#4f58ac", "#ff8f7a", False))
        if side < 0 else
        ((4.6, 7.8, "#8f4a9c", "#7fe0d0", True), (5.0, 9.2, "#e56356", "#5b2a78", True), (4.4, 6.5, "#3f8f9c", "#ffe2a4", False), (5.2, 7.7, "#ffb85c", "#b33a75", True), (4.6, 5.0, "#4f58ac", "#ff8f7a", True), (5.0, 6.4, "#b33a75", "#ffc05e", False), (4.8, 3.7, "#8f4a9c", "#ffc05e", True), (5.4, 5.0, "#e8705c", "#5b2a78", True), (6, 3.6, "#3f8f9c", "#ffe2a4", True), (6, 4.9, "#4f58ac", "#ff8f7a", False), (6, 3.6, "#c04a7c", "#ffe2a4", True), (7, 3.6, "#e56356", "#5b2a78", True))
    ):
        house((side * WALLS, y + width / 2, 0), -side * PI / 2, width, height, wall, trim, lit, awning=i < 6, fine=0.6 if i < 4 else 0.35)
        y += width


def hoarding(at, size, color, lines):
    """A sign that sticks out over the street, where it can be read from the door."""
    mark = since()
    width, height = size
    box((width, 0.24, height), (0, 0, 0), INK, bevel=0.03)
    box((width - 0.16, 0.27, height - 0.16), (0, 0, 0.08), "#3b1650")
    for x in (-width / 2 + 0.12, width / 2 - 0.12):
        tubes.append(box((0.05, 0.05, height - 0.3), (x, -0.16, 0.15), color))
    for value, letter, z in lines:
        tubes.append(text(value, letter, 0.05, (0, -0.17, z), color, font=FONT))
    move(since(mark), at)


hoarding((WALLS - 1.15, CORNER + 9.4, 4.3), (2.0, 3.6), PINK, (("HOTEL", 0.38, 3.0), ("404", 0.68, 2.2), ("ROOM", 0.33, 1.28), ("NOT", 0.33, 0.86), ("FOUND", 0.33, 0.44)))
hoarding((-WALLS + 1.1, CORNER + 12, 4.0), (1.9, 2.5), CYAN, (("COPY", 0.42, 1.98), ("PASTE", 0.36, 1.36), ("PRINT", 0.36, 0.78)))

# ------------------------------------------------------------ the town behind it

SHADE, HAZE = "#7c2a6d", "#a53b78"
for i in range(40):
    height = random.uniform(6, 13)
    texels(box((random.uniform(4, 8), 5, height), ((i - 19.5) * 5.4 + random.uniform(-1, 1), random.uniform(172, 186), 0), random.choice((HAZE, "#98357a"))), 0.1)


def panes(x, y, z, columns, rows, dx, dz, chance=0.3):
    for row in range(rows):
        for column in range(columns):
            if random.random() < chance:
                lamps.append(box((dx * 0.5, 0.1, dz * 0.45), (x + (column - (columns - 1) / 2) * dx, y, z + row * dz), GLOW))


def kicc():
    """The conference centre: a round tower under a wide brim, and the bowl next to it."""
    cylinder(2.5, 17, (0, 0, 0), SHADE, sides=28)
    for k in range(9):
        cylinder(2.66, 0.34, (0, 0, 2.4 + k * 1.6), HAZE, sides=28)
    cylinder(2.7, 1.4, (0, 0, 17), SHADE, top=3.7, sides=28)
    cylinder(3.75, 0.5, (0, 0, 18.4), HAZE, sides=28)
    cylinder(1.5, 1.1, (0, 0, 18.9), SHADE, sides=20)
    cylinder(0.07, 3.4, (0, 0, 20), SHADE, sides=6)


def tower(width, height, top, color=SHADE):
    box((width, width, height), (0, 0, 0), color)
    for k in range(int(height / 1.7)):
        box((width + 0.12, width + 0.12, 0.22), (0, 0, 1.6 + k * 1.7), HAZE)
    panes(0, -width / 2 - 0.05, 2.1, 3, int(height / 1.7) - 1, width / 3.4, 1.7)
    top(height)


def peak(z):
    cylinder(2.7, 3.6, (0, 0, z), SHADE, rot=(0, 0, PI / 4), top=0.05, sides=4)


def blade(z):
    prism([(-1.9, 0), (1.9, 0), (1.9, 4.6)], 3.4, (0, -1.7, z), SHADE)
    cylinder(0.08, 4, (1.8, 0, z + 4.2), SHADE, sides=6)


def crown(z):
    box((2.6, 2.6, 1.5), (0, 0, z), SHADE)
    cylinder(0.07, 3.2, (0, 0, z + 1.5), SHADE, sides=6)


for at, size, make in (
    ((42, 150), 1.75, kicc),
    ((-34, 156), 1.7, lambda: tower(4.2, 18.5, peak)),
    ((-52, 150), 1.7, lambda: tower(4.0, 20.5, crown)),
    ((64, 156), 1.7, lambda: tower(4.1, 17.5, blade)),
    ((-19, 164), 1.5, lambda: tower(3.4, 12.2, crown, HAZE)),
    ((22, 164), 1.5, lambda: tower(3.6, 13.4, peak, HAZE)),
):
    mark = since()
    make()
    move(texels(since(mark), 0.12), (*at, 0), scale=size)

# ------------------------------------------------------------ what grows and hangs over the street


def tree(at, size, leaves, seed):
    """Branches that fan out, and puffs of leaves on them."""
    random.seed(seed)
    mark = since()
    pipe([(0, 0, 0), (0.2, 0, 1.8), (-0.13, 0.1, 2.77), (0, 0.1, 3.8)], [0.24, 0.17, 0.14, 0.06], INK)
    for k in range(9):
        a, d = k * 2.4, 0.46 + k * 0.27
        u, v = d * math.cos(a), d * math.sin(a)
        z = 4.6 - d * 0.5 + random.uniform(-0.2, 0.2)
        pipe([(0.03, 0, 2.27), (u * 0.63, v * 0.63, z - 0.85), (u, v, z)], [0.098, 0.076, 0.015], INK)
        for n in range(3):
            sphere(random.uniform(0.72, 1.2), (u + random.uniform(-0.48, 0.48), v + random.uniform(-0.6, 0.6), z + n * 0.17),
                   random.choice(leaves), (1.2, 0.92, 0.62), detail=2)
    return move(texels(since(mark), 0.4), at, scale=size)


JACARANDA = ("#9d5cf0", "#b98aff", "#8046dc", "#c86cf0")
TREE = (-7.9, FAR + 0.6)
anchor("tree", (*TREE, 0))
tree((*TREE, 0), 1.25, JACARANDA, 3)
tree((7.8, CORNER + 26, 0), 1.3, JACARANDA, 5)
random.seed(11)
for i in range(60):
    a, d = random.uniform(0, 2 * PI), random.uniform(0.3, 3.2) ** 1.1
    x, y = TREE[0] + 1.2 + d * math.cos(a), TREE[1] - 0.6 + d * 0.9 * math.sin(a)
    sheet((0.15, 0.09), (x, y, (ROAD if y < FAR or abs(x) < LANES else 0) + 0.012), "#b98aff", (0, 0, a))

for y, sag in ((CORNER + 3.4, 1.0), (CORNER + 14, 1.1), (CORNER + 27, 1.2), (CORNER + 42, 1.2)):
    high = 6.0
    reach = WALLS + 0.1
    line = [(reach * t, y, high - sag * (1 - t * t)) for t in np.linspace(-1, 1, 25)]
    pipe(line, 0.022, INK)
    for point in line[1:-1]:
        lamps.append(sphere(0.095, (point[0], point[1], point[2] - 0.12), "#fff0b8", detail=1))

for side, y in ((1, FAR + 0.7), (-1, CORNER + 19), (1, CORNER + 22), (-1, CORNER + 40), (1, CORNER + 44)):
    x = side * (LANES + 0.55)
    cylinder(0.16, 0.5, (x, y, 0), INK, sides=12, top=0.1)
    pipe([(x, y, 0.4), (x, y, 5.0), (x - side * 0.2, y, 5.5), (x - side * 0.7, y, 5.75), (x - side * 1.4, y, 5.7)], [0.085, 0.07, 0.06, 0.05, 0.05], INK)
    cylinder(0.32, 0.2, (x - side * 1.45, y, 5.5), INK, top=0.09, sides=16)
    lamps.append(cylinder(0.26, 0.05, (x - side * 1.45, y, 5.46), "#fff0b8", sides=16))

# Where a matatu stops is called a stage. This one comes before production.
STOP = (-LANES - 0.35, 31.5)
mark = since()
cylinder(0.055, 3.2, (0, 0, 0), CREAM, sides=12)
cylinder(0.16, 0.05, (0, 0, 0), INK, sides=16)
box((1.3, 0.05, 1.04), (0, -0.06, 2.1), INK, bevel=0.012)
box((1.22, 0.02, 0.96), (0, -0.09, 2.14), "#ffb81c")
text("STAGING", 0.225, 0, (0, -0.102, 2.33), INK, font=FONT)
prism([(x * 0.62, z * 0.62) for x, z in ((-0.5, 0.1), (0.5, 0.1), (0.5, 0.36), (0.44, 0.62), (-0.44, 0.62), (-0.5, 0.5))], 0.01, (0, -0.108, 2.54), INK, bevel=0.004)
for x in (-0.17, 0.0, 0.17):
    box((0.12, 0.012, 0.12), (x, -0.112, 2.74), "#ffb81c")
for x in (-0.17, 0.18):
    cylinder(0.06, 0.012, (x, -0.104, 2.6), INK, (PI / 2, 0, 0), sides=14)
texels(move(since(mark), (*STOP, 0)), 1.0)

glow("lamps", lamps)
glow("tubes", tubes)

# ------------------------------------------------------------ light

for side in (-1, 1):
    for y in (CORNER + 7.5, CORNER + 17, CORNER + 28, CORNER + 39):
        area_light("a", (side * (WALLS - 0.2), y, 1.7), (1.4, 3.2), 110, (0, side * PI / 2, 0))
    for x in (WALLS + 2.6, WALLS + 7.4):
        area_light("a", (side * x, CORNER - 0.2, 1.7), (3.2, 1.4), 110, (PI / 2, 0, PI))
area_light("a", (LANES - 0.9, FAR + 0.7, 5.4), (0.5, 0.5), 260)
area_light("a", (-LANES + 0.9, CORNER + 19, 5.4), (0.5, 0.5), 260)

nganya.build(AWAY)
stand = texels(sheet((16, 24), (AWAY[0], 4, 0), "#000000"), 0.01)
ghost([stand])


def hidden(centre, normal):
    if normal.z < -0.9 and centre.z < 0.1:
        return True
    if centre.z < ROAD - 0.01:
        return True
    # Nobody gets to see the backs of the houses.
    return abs(centre.x) > WALLS + 4.9 and abs(normal.x) > 0.9 and centre.y > CORNER + 0.2 or normal.y > 0.7 and centre.y > KERB + 1


finish("street", atlas=2048, samples=72, distance=0.9, hidden=hidden)
