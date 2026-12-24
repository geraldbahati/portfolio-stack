"""The hallway behind the front door: a door in either wall, and one at the end. All three are the front
door over again, and the site puts them in. Here is what surrounds them, and what tells them apart.
"""

from joinery import *

reset(23)

HALF, TALL, WALL = 1.9, 3.8, 0.16
START, END = -1.6, 13.4
BAY, POST = 3.9, 0.3
RIBS = [2.6 + BAY * i for i in range(3)]  # how far in there are posts on both sides, with a beam across
RISE = 0.12  # the steps of the front door
AROUND = WIDTH / 2 + 0.13  # half of a door with its frame
SIGNS = os.path.join(os.path.dirname(FONT), "Syne-Bold.ttf")

WHITE, BLACK, ENGRAVED = "#ffffff", "#2a2438", "#33200a"

DOORS = {
    "cinema": ((-HALF, RIBS[0] + BAY / 2), math.pi / 2),
    "port": ((HALF, RIBS[1] + BAY / 2), -math.pi / 2),
    "street": ((0, END), 0),
}


def place(objects, name, lift=0.0):
    """Moves what was built around a door at the origin to one of the three."""
    (x, y), turn = DOORS[name]
    return move(objects, (x, y, lift), (0, 0, turn))


def point(name, x, y, z):
    (at_x, at_y), turn = DOORS[name]
    return tuple(Matrix.Translation((at_x, at_y, 0)) @ Euler((0, 0, turn)).to_matrix().to_4x4() @ Vector((x, y, z)))


# ------------------------------------------------------------ walls


def raised(width, depth, low, high, x, bevel):
    """Woodwork on a wall. Its back is sunk into it, so that there is no groove between them."""
    sunk = 0.04
    box((width, depth + sunk, high - low), (x, (sunk - depth) / 2, low), WHITE, bevel=bevel)


def panel(width, low, high, x):
    """A field with a raised middle, as on the doors."""
    raised(width, 0.018, low, high, x, 0.007)
    raised(width - 0.1, 0.03, low + 0.05, high - 0.05, x, 0.012)


def post(x):
    raised(POST, 0.09, -0.04, TALL, x, 0.01)
    raised(POST - 0.14, 0.105, 0.42, TALL - 0.58, x, 0.01)
    raised(POST + 0.06, 0.12, -0.04, 0.26, x, 0.012)
    raised(POST + 0.06, 0.13, TALL - 0.4, TALL - 0.33, x, 0.016)


def wall(a, b, door=None, ribs=(), pictures=False):
    """A wall from `a` to `b`, clockwise around the hallway. The door and the posts are so far from `a`."""
    (x0, y0), (x1, y1) = a, b
    length = math.hypot(x1 - x0, y1 - y0)
    mark = since()
    plaster = []
    runs = [(0, length)]
    posts = [(at - POST / 2, at + POST / 2) for at in ribs]
    taken = posts
    if door:
        top = HEIGHT + RISE
        runs = [(0, door - WIDTH / 2), (door + WIDTH / 2, length)]
        taken = [*posts, (door - AROUND, door + AROUND)]
        plaster.append(box((WIDTH, WALL, TALL - top), (door, WALL / 2, top)))
        plaster.append(box((WIDTH, WALL, RISE), (door, WALL / 2, 0)))
    for start, end in runs:
        plaster.append(box((end - start, WALL, TALL), ((start + end) / 2, WALL / 2, 0)))
    paint(join(plaster), WHITE)
    for size, middle in free(length, taken):
        raised(size, 0.034, -0.04, 0.2, middle, 0.008)
        raised(size, 0.05, 1.02, 1.07, middle, 0.014)
        count = max(1, round(size / 1.2))
        step = size / count
        for i in range(count):
            x = middle - size / 2 + step * (i + 0.5)
            panel(step - 0.24, 0.3, 0.92, x)
            if not pictures:
                panel(step - 0.24, 1.2, TALL - 0.42, x)
    for size, middle in free(length, posts):
        raised(size, 0.13, TALL - 0.1, TALL + 0.04, middle, 0.03)
        raised(size, 0.05, TALL - 0.2, TALL - 0.15, middle, 0.014)
    for at in ribs:
        post(at)
    move(since(mark), (x0, y0, 0), (0, 0, math.atan2(y1 - y0, x1 - x0)))


def free(length, taken):
    """What is left of a wall, as sizes and middles."""
    edges = [0, *(edge for gap in sorted(taken) for edge in gap), length]
    return [(b - a, (a + b) / 2) for a, b in zip(edges[::2], edges[1::2])]


(_, left), _ = DOORS["cinema"]
(_, right), _ = DOORS["port"]
wall((-HALF, START), (-HALF, END), left - START, [at - START for at in RIBS])
wall((-HALF, END), (HALF, END), HALF, pictures=True)
wall((HALF, END), (HALF, START), END - right, [END - at for at in RIBS])
anchor("corner", (HALF, END, TALL))
for at in RIBS:
    box((2 * HALF, POST, 0.27), (0, at, TALL - 0.27), WHITE, bevel=0.01)
    box((2 * HALF, POST + 0.08, 0.05), (0, at, TALL - 0.33), WHITE, bevel=0.014)

BOARD, BOARDS = 2.4, 14
ACROSS = 2 * HALF / BOARDS
for i in range(BOARDS):
    x = -HALF + ACROSS * i
    start = START - (i * 0.77) % 1 * BOARD
    while start < END:
        a, b = max(start, START), min(start + BOARD, END)
        start += BOARD
        if b - a < 0.02:
            continue
        bm = bmesh.new()
        bm.faces.new([bm.verts.new((*spot, 0)) for spot in ((x, a), (x + ACROSS, a), (x + ACROSS, b), (x, b))])
        mesh = bpy.data.meshes.new("board")
        bm.to_mesh(mesh)
        bm.free()
        adopt(mesh, "board", color=WHITE)
texels(sheet((2 * HALF, END - START), (0, (START + END) / 2, TALL), WHITE, rot=(math.pi, 0, 0), seam="none"), 0.4)

LAMPS = [RIBS[0] - BAY / 2, left, right, (RIBS[2] + END) / 2]
for at in LAMPS:
    lathe(((0, 0), (0.1, -0.004), (0.11, -0.03), (0.014, -0.045), (0.014, -0.15), (0.07, -0.16), (0.075, -0.2), (0, -0.2)),
          (0, at, TALL), BRASS)
    sphere(0.17, (0, at, TALL - 0.35), "#fffdf6", detail=3)

# ------------------------------------------------------------ names


def fitted(value, font, width, at, thick):
    """Lettering of a given width."""
    letters = text(value, 1, thick, color=BLACK, font=font)
    scale = width / letters.dimensions.x
    letters.data.transform(Matrix.Diagonal((scale, 1, scale, 1)))
    letters.matrix_world = Matrix.Translation(at)
    return letters


def sign(name, value, width):
    """A board on a bracket above a door in a side wall, for whoever comes along the hallway."""
    (wall_x, y), _ = DOORS[name]
    side = math.copysign(1, wall_x)
    y += 0.42
    x, high = wall_x - side * 0.8, 3.38
    cylinder(0.05, 0.02, (wall_x, y, high), BLACK, rot=(0, -side * math.pi / 2, 0))
    strut((wall_x, y, high), (wall_x - side * 1.5, y, high), 0.013, BLACK)
    sphere(0.032, (wall_x - side * 1.52, y, high), BLACK)
    curl = [(0.02, 0.26), (0.16, 0.25), (0.42, 0.17), (0.6, 0.03), (0.74, 0.03), (0.78, 0.1), (0.72, 0.15), (0.65, 0.12), (0.66, 0.07)]
    tube([(wall_x - side * out, y, high + up) for out, up in curl], 0.011, color=BLACK)
    mark = since()
    for hook in (-0.5, 0.5):
        strut((x + hook, y, high - 0.1), (x + hook, y, high), 0.009, BLACK)
    half, tall = 0.66, 0.31
    box((2 * half, 0.034, tall), (x, y, high - 0.08 - tall), WHITE, bevel=0.01)
    rim = [(-half + 0.03, -tall / 2 + 0.03), (half - 0.03, -tall / 2 + 0.03), (half - 0.03, tall / 2 - 0.03), (-half + 0.03, tall / 2 - 0.03)]
    inner = [(u - math.copysign(0.012, u), v - math.copysign(0.012, v)) for u, v in rim]
    middle = high - 0.08 - tall / 2
    prism(rim, 0.006, (x, y - 0.022, middle), BLACK, holes=[inner])
    fitted(value, SIGNS, width, (x, y - 0.02, middle), 0.008)
    part(f"sign_{name}", since(mark), (x, y, high))


sign("cinema", "PROJECTS", 1.0)
sign("port", "EXPERIENCE", 1.12)
fitted("CONTACT", FONT, 1.95, (0, END - 0.006, 3.2), 0.01)

# ------------------------------------------------------------ what a door is told by


def rule(side):
    """A fine line on the plate, from its picture to its edge."""
    return box((0.27, 0.004, 0.008), (side * 0.285, 0, 0), ENGRAVED, centred=True)


def play():
    prism(((-0.045, -0.062), (0.066, 0), (-0.045, 0.062)), 0.004, color=ENGRAVED)


def briefcase():
    box((0.17, 0.004, 0.05), (0, 0, -0.066), ENGRAVED)
    box((0.17, 0.004, 0.046), (0, 0, -0.006), ENGRAVED)
    prism(((-0.04, 0.04), (0.04, 0.04), (0.04, 0.068), (-0.04, 0.068)), 0.004, color=ENGRAVED,
          holes=[((-0.025, 0.04), (0.025, 0.04), (0.025, 0.054), (-0.025, 0.054))])


def envelope():
    half, high = 0.09, 0.062
    prism(((-half, high), (half, high), (half, high - 0.008), (0, -0.012), (-half, high - 0.008)), 0.004, color=ENGRAVED)
    prism(((-half, high - 0.026), (0, -0.03), (half, high - 0.026), (half, -high), (-half, -high)), 0.004, color=ENGRAVED)


for name, picture, number in (("cinema", play, "200"), ("port", briefcase, "201"), ("street", envelope, None)):
    mark = since()
    picture()
    engraving = [*since(mark), rule(-1), rule(1)]
    for piece in engraving:
        paint(piece, ENGRAVED, seam="none")
    move(engraving, (0, -0.0865, PLATE[2]))
    pieces = place([plate(), *engraving], name, RISE)
    part(f"plate_{name}", pieces, point(name, *PLATE[:2], PLATE[2] + RISE), occludes=False)
    if number:
        figures = text(number, 0.13, 0.008, (0, -0.156, HEIGHT + 0.076), BLACK, font=FONT)
        part(f"number_{name}", place([figures], name, RISE), occludes=False)

# ------------------------------------------------------------ frames for what has been found

SIDE, GAP = 0.4, 0.12
for index in range(6):
    column, row = divmod(index, 3)
    x, z = (1.44 if column else -1.44), 2.34 - row * (SIDE + GAP)
    half = SIDE / 2
    border = [(-half, -half), (half, -half), (half, half), (-half, half)]
    prism(border, 0.06, (x, END - 0.035, z), WHITE, bevel=0.006, holes=[[(0.76 * u, 0.76 * v) for u, v in border]])
    anchor(f"frame_{index}", (x, END - 0.01, z))

# ------------------------------------------------------------ the light switches, one near either end


def switch(index, at, turn):
    """Between two panels, or beside the last door."""
    mark = since()
    box((0.13, 0.014, 0.2), (0, -0.007, -0.1), BRASS, bevel=0.007)
    box((0.04, 0.006, 0.084), (0, -0.016, -0.042), ENGRAVED, bevel=0.002)
    move(since(mark), at, (0, 0, turn))
    lever = box((0.028, 0.07, 0.03), (0, -0.034, 0), BRASS, bevel=0.01, centred=True)
    part(f"switch_{index}", move([lever], at, (0, 0, turn)), at)


switch(0, (HALF, RIBS[0] + POST / 2 + (BAY - POST) / 3, 1.34), -math.pi / 2)
switch(1, (-1.05, END, 1.34), 0)

# ------------------------------------------------------------ shadows and light

for name, ((x, y), turn) in DOORS.items():
    # The front door brings its own steps, because its cat sits on them.
    if name != "street":
        place(steps(), name, RISE)
    mark = since()
    frame()
    box((0.98, 0.42, 0.02), (0, -0.46, 0.008))
    box((WIDTH, 0.05, HEIGHT), (0, -0.04, 0))
    if name == "street":
        steps()
    ghost(place(since(mark), name, RISE))
    anchor(f"door_{name}", (x, y, RISE), (0, 0, turn))
    facing_in = (math.pi / 2, 0, turn + math.pi)
    area_light("b", point(name, 0, -0.2, HEIGHT / 2 + RISE), (WIDTH * 0.94, HEIGHT * 0.94), 60, facing_in)
area_light("a", (0, START + 0.1, 2.3), (2 * HALF - 0.4, 2.6), 900, (math.radians(84), 0, 0))
area_light("a", (0, START + 0.9, TALL - 0.4), (2 * HALF - 1, 1.6), 160)
for at in LAMPS:
    area_light("a", (0, at, TALL - 0.56), (1.2, 1.2), 70)


def hidden(centre, normal):
    outside = abs(centre.x) > HALF + 0.1 and centre.x * normal.x > 0
    under = centre.z < 0.004 and normal.z < -0.9
    return outside or under or centre.y > END + 0.1 or (centre.z > TALL - 0.01 and normal.z > 0.9)


finish("hallway", atlas=2048, samples=128, distance=0.9, hidden=hidden)
