"""A career in shipping containers: a scene for every job, each in a container with an open front,
and the crates of tools that all of them stand on.

Every scene is built around x = 0, with its floor at z = 0 and its front at y = 0. What moves or can
be touched is a part of its own.
"""

from joinery import FONT
from kit import *

PI = math.pi
WIDE, DEEP, STOREY = 6.06, 2.6, 2.9
FLOOR = 0.2
BACK = DEEP - 0.12
FLAT = (-PI / 2, 0, 0)
UPRIGHT = (PI / 2, 0, 0)

INK, CREAM, WHITE = "#2a2438", "#fff3dc", "#fffaf0"
STEEL, IRON, WOOD, PINE = "#8d97ad", "#4a5168", "#b9793f", "#e3b577"
GOLD, RED, GREEN, BLUE = "#ffc53a", "#ee4f45", "#35a866", "#3f7fd8"
TEAL, ORANGE, PINK, VIOLET = "#2fa39b", "#f0803a", "#f58bb0", "#8f63c9"


def rounded(w, h, r, steps=5):
    """A rectangle with round corners, standing on z = 0."""
    corners = ((w / 2 - r, h - r, 0), (-w / 2 + r, h - r, 1), (-w / 2 + r, r, 2), (w / 2 - r, r, 3))
    return [
        (x + r * math.cos(a), z + r * math.sin(a))
        for x, z, quarter in corners
        for a in (PI / 2 * (quarter + i / steps) for i in range(steps + 1))
    ]


def ring(radius, steps=24, at=(0, 0)):
    return [(at[0] + radius * math.cos(a), at[1] + radius * math.sin(a)) for a in (2 * PI * i / steps for i in range(steps))]


def disc(radius, depth, at, color, bevel=0.0, sides=28):
    """A round plate that faces the hallway, with its front at `at`."""
    return cylinder(radius, depth, at, color, rot=FLAT, sides=sides, bevel=bevel)


def flat(size, at, color, rot=(0, 0, 0)):
    """Something printed: no thickness to speak of, and no lines."""
    return box((size[0], 0.008, size[1]), at, color, rot=rot, seam="none")


def legs(w, d, h, at, color, thick=0.06):
    for sx in (-1, 1):
        for sy in (-1, 1):
            box((thick, thick, h), (at[0] + sx * (w / 2 - thick), at[1] + sy * (d / 2 - thick), at[2]), color)


def desk(w, d, h, at, color, frame):
    x, y, z = at
    box((w, d, 0.07), (x, y, z + h - 0.07), color, bevel=0.015)
    legs(w, d, h - 0.07, at, frame)


def monitor(w, h, at, shell, turn=0.0):
    """A screen on a foot. Its picture has to be put at y = -0.045 by whoever wants one."""
    mark = since()
    box((w * 0.42, 0.24, 0.03), (0, 0, 0), shell, bevel=0.01)
    box((0.09, 0.05, 0.2), (0, 0.03, 0.02), shell)
    box((w, 0.07, h), (0, 0, 0.17), shell, bevel=0.02)
    return move(since(mark), at, (0, 0, turn))


def code(w, h, at, seed, turn=0.0, lines=7):
    """A picture full of source code."""
    rng = random.Random(seed)
    mark = since()
    flat((w, h), (0, 0, 0), "#2b2a4c")
    step = h / (lines + 1)
    for line in range(lines):
        x = -w / 2 + w * 0.07 + rng.choice((0, 0, 1, 1, 2)) * w * 0.08
        for _ in range(rng.choice((1, 2, 3))):
            long = rng.uniform(0.1, 0.3) * w
            if x + long > w / 2 - w * 0.06:
                break
            flat((long, step * 0.42), (x + long / 2, -0.008, h - step * (line + 1)), rng.choice(("#ff9f6b", "#7fe0c6", "#f6d86b", "#b9a7ff", "#f4f1ff")))
            x += long + w * 0.04
    return move(since(mark), at, (0, 0, turn))


# ------------------------------------------------------------ the containers


def shell(steel, dark, wall, boards):
    """A container whose long side is open, with a roller above it."""
    mark = since()
    box((WIDE - 0.4, DEEP, 0.17), (0, DEEP / 2, 0), steel)
    box((WIDE - 0.3, DEEP - 0.2, 0.03), (0, DEEP / 2, 0.17), boards, seam="face")
    box((WIDE - 0.4, DEEP - 0.14, 0.1), (0, DEEP / 2 + 0.07, STOREY - 0.1), steel)
    box((WIDE - 0.4, 0.14, 0.3), (0, 0.07, STOREY - 0.3), steel)
    strut((-WIDE / 2 + 0.2, 0.42, STOREY - 0.3), (WIDE / 2 - 0.2, 0.42, STOREY - 0.3), 0.17, dark, sides=14)
    box((WIDE - 0.2, 0.06, STOREY - 0.2), (0, DEEP - 0.09, 0.1), wall)
    for side in (-1, 1):
        x = side * (WIDE / 2 - 0.1)
        box((0.08, DEEP - 0.2, STOREY - 0.2), (x, DEEP / 2, 0.1), wall)
        for y in (0.1, DEEP - 0.1):
            box((0.2, 0.2, STOREY), (x, y, 0), steel)
            for z in (0, STOREY - 0.17):
                box((0.24, 0.24, 0.17), (side * (WIDE / 2 - 0.11), y + (0.005 if y > 1 else -0.005), z), dark)
        for i in range(9):
            box((0.07, 0.12, STOREY - 0.3), (side * (WIDE / 2 - 0.05), 0.35 + i * 0.235, 0.15), steel)
    return since(mark)


CEILING = (((0, 1.0, STOREY - 0.35), 4.8, 0, 110), ((0, 0.1, STOREY - 0.42), 4.8, 0.9, 130))
AWNING = (((1.72, 0.85, FLOOR + 1.9), 1.6, 0.7, 30),)
FLOODLIGHT = (((0, -2.8, 2.2), 5, 1.35, 330),)


def lamps(at, turn, *lights):
    """The light on one container, which the site turns on when somebody comes to see it."""
    frame = Matrix.Translation(at) @ Matrix.Rotation(turn, 4, "Z")
    for place, width, tilt, power in lights:
        area_light("b", tuple(frame @ Vector(place)), (width, 0.5), power, (tilt, 0, turn))


# ------------------------------------------------------------ the bank


def bank():
    """A vault whose treasure is data, a desk with a mug of Java, and a machine that pays out."""
    x, front = -1.62, 1.5
    body = box((1.95, 0.94, 2.05), (x, front + 0.48, FLOOR), "#4f8a78", bevel=0.05)
    cut(body, cylinder(0.74, 1.4, (x, front - 0.7, FLOOR + 1.04), "#1d3a38", rot=FLAT, sides=40))
    # a boolean leaves the hole open to the wall behind it
    disc(0.76, 0.03, (x, front + 0.86, FLOOR + 1.04), "#173230", sides=40)
    lathe(((0.75, 0), (0.86, 0), (0.86, 0.07), (0.75, 0.07)), (x, front + 0.01, FLOOR + 1.04), "#cfd8d2", rot=UPRIGHT, sides=40)
    for i in range(3):
        cylinder(0.3, 0.27, (x - 0.12, front + 0.42, FLOOR + 0.42 + i * 0.32), (GOLD, "#ffd977", GOLD)[i], sides=26, bevel=0.03)
        disc(0.035, 0.02, (x + 0.02, front + 0.1, FLOOR + 0.55 + i * 0.32), GREEN, sides=10)
    for dx, dy, count in ((0.34, 0.3, 5), (0.45, 0.52, 7), (-0.5, 0.4, 3)):
        for i in range(count):
            cylinder(0.1, 0.045, (x + dx + 0.01 * ((i * 7) % 3 - 1), front + dy, FLOOR + 0.46 + i * 0.05), "#ffcf4f" if i % 2 else "#f2b02e", sides=16)
    box((1.99, 0.98, 0.12), (x, front + 0.48, FLOOR), "#39685b", bevel=0.02)

    hinge = (x - 0.8, front - 0.02, FLOOR + 1.04)
    mark = since()
    disc(0.78, 0.2, (x, front - 0.2, FLOOR + 1.04), "#dfe7e2", bevel=0.04, sides=40)
    disc(0.6, 0.03, (x, front - 0.225, FLOOR + 1.04), "#a9bdb4", sides=40)
    for i in range(12):
        a = 2 * PI * i / 12
        disc(0.035, 0.03, (x + 0.69 * math.cos(a), front - 0.22, FLOOR + 1.04 + 0.69 * math.sin(a)), "#8ba399", sides=8)
    for z in (0.62, 1.32):
        box((0.22, 0.16, 0.2), (x - 0.82, front - 0.06, FLOOR + z), "#8ba399", bevel=0.02)
    disc(0.62, 0.1, (x, front, FLOOR + 1.04), "#c3d3cb", bevel=0.025, sides=40)
    disc(0.4, 0.05, (x, front + 0.1, FLOOR + 1.04), "#dfe7e2", bevel=0.02, sides=32)
    for i in range(10):
        a = 2 * PI * (i + 0.5) / 10
        ends = [(x + r * math.cos(a), front + 0.055, FLOOR + 1.04 + r * math.sin(a)) for r in (0.58, 0.71)]
        strut(*ends, 0.036, GOLD, sides=8)
    door = part("vault_door", since(mark), hinge)
    mark = since()
    centre = (x, front - 0.3, FLOOR + 1.04)
    lathe(((0.27, -0.028), (0.325, -0.028), (0.325, 0.028), (0.27, 0.028)), centre, GOLD, rot=UPRIGHT, sides=30)
    for i in range(5):
        a = 2 * PI * i / 5
        end = (centre[0] + 0.42 * math.cos(a), centre[1], centre[2] + 0.42 * math.sin(a))
        strut(centre, end, 0.024, GOLD, sides=8)
        sphere(0.045, end, "#ffdf8f", detail=1)
    disc(0.09, 0.09, (centre[0], centre[1] - 0.05, centre[2]), "#ffdf8f", bevel=0.02, sides=18)
    disc(0.05, 0.1, (centre[0], centre[1], centre[2]), STEEL, sides=14)
    wheel = part("vault_wheel", since(mark), centre)
    # It stands open for the light, and the site shuts it.
    move((door, wheel), [-v for v in hinge])
    move((door, wheel), hinge, (0, 0, -1.75))

    desk(1.6, 0.72, 0.8, (0.5, 1.75, FLOOR), PINE, "#39685b")
    top = FLOOR + 0.8
    monitor(0.86, 0.54, (0.4, 1.86, top), INK)
    code(0.78, 0.46, (0.4, 1.812, top + 0.21), 3)
    box((0.52, 0.17, 0.03), (0.38, 1.55, top), WHITE, bevel=0.01)
    box((0.5, 0.5, 0.42), (1.02, 1.85, FLOOR + 0.3), "#4f8a78", bevel=0.02)
    # the mug that keeps a bank running
    mark = since()
    lathe(((0.0, 0), (0.12, 0), (0.135, 0.03), (0.135, 0.27), (0.112, 0.27), (0.112, 0.2), (0, 0.2)), (0, 0, 0), RED, sides=22)
    cylinder(0.112, 0.012, (0, 0, 0.205), "#5a3122", sides=22)
    tube(((0.12, 0, 0.21), (0.225, 0, 0.21), (0.225, 0, 0.07), (0.12, 0, 0.07)), 0.022, color=RED, sides=8)
    move(since(mark), (1.07, 1.56, top), (0, 0, 0.3))
    part("mug", since(mark), (1.07, 1.56, top))
    # and what became of the first salary
    mark = since()
    sphere(0.17, (0, 0, 0.21), PINK, scale=(1.25, 0.9, 0.95), detail=3)
    cylinder(0.065, 0.07, (-0.19, -0.04, 0.22), "#ffb0cb", rot=(0, -PI / 2, 0.2), sides=14)
    for dx in (-0.1, 0.1):
        for dy in (-0.07, 0.07):
            cylinder(0.034, 0.1, (dx, dy, 0), PINK, sides=10)
    for dy in (-0.08, 0.06):
        prism([(-0.05, 0), (0.04, 0), (-0.02, 0.09)], 0.03, (-0.09, dy, 0.33), "#ffb0cb")
    box((0.1, 0.02, 0.008), (0.03, 0, 0.373), INK)
    sphere(0.016, (-0.15, -0.12, 0.27), INK, detail=1)
    move(since(mark), (-0.16, 1.55, top))

    x = 2.2
    box((0.98, 0.86, 1.98), (x, 1.95, FLOOR), "#e8f1e6", bevel=0.04)
    box((0.98, 0.12, 0.34), (x, 1.5, FLOOR + 1.66), GREEN, bevel=0.03)
    text("ATM", 0.25, 0, (x, 1.434, FLOOR + 1.83), WHITE, font=FONT)
    prism([(-0.4, 0), (0.4, 0), (0.4, 0.09), (-0.4, 0.09)], 0.26, (x, 1.3, FLOOR + 0.86), "#b9cdbf", bevel=0.015)
    box((0.7, 0.05, 0.5), (x - 0.06, 1.53, FLOOR + 1.06), IRON, bevel=0.015)
    flat((0.6, 0.4), (x - 0.06, 1.5, FLOOR + 1.11), "#9fe8d0")
    for i, long in enumerate((0.42, 0.3, 0.36)):
        flat((long, 0.05), (x - 0.29 + long / 2, 1.49, FLOOR + 1.4 - i * 0.1), "#1f6d57")
    for row in range(3):
        for column in range(3):
            box((0.05, 0.05, 0.02), (x - 0.3 + column * 0.075, 1.36 + row * 0.07, FLOOR + 0.95), INK)
    box((0.5, 0.05, 0.12), (x, 1.53, FLOOR + 0.62), IRON, bevel=0.01)
    mark = since()
    box((0.4, 0.34, 0.012), (0, -0.05, 0), "#8fd694", bevel=0.004)
    cylinder(0.06, 0.006, (0, -0.05, 0.012), "#4fae5c", sides=14)
    move(since(mark), (x, 1.5, FLOOR + 0.68), (0.35, 0, 0))
    part("cash", since(mark), (x, 1.5, FLOOR + 0.68))

    for px in (0.95, 2.6):
        cylinder(0.17, 0.05, (px, 0.55, FLOOR), GOLD, sides=20, bevel=0.015)
        cylinder(0.035, 0.92, (px, 0.55, FLOOR), GOLD, sides=12)
        sphere(0.07, (px, 0.55, FLOOR + 0.95), "#ffdf8f", detail=2)
    tube(((0.95, 0.55, FLOOR + 0.86), (1.4, 0.55, FLOOR + 0.52), (2.15, 0.55, FLOOR + 0.52), (2.6, 0.55, FLOOR + 0.86)), 0.045, color=RED, sides=10)
    disc(0.27, 0.05, (0.45, BACK - 0.05, FLOOR + 1.95), WHITE, bevel=0.015, sides=30)
    disc(0.3, 0.03, (0.45, BACK - 0.03, FLOOR + 1.95), INK, sides=30)
    box((0.03, 0.02, 0.19), (0.45, BACK - 0.07, FLOOR + 1.94), INK)
    box((0.14, 0.02, 0.03), (0.51, BACK - 0.07, FLOOR + 1.935), INK)


# ------------------------------------------------------------ the commerce platform


def platform():
    """Orders come in from the left and leave as parcels, past a robot with a stamp."""
    y, top = 0.72, FLOOR + 0.62
    box((WIDE - 0.42, 0.74, 0.12), (0, y, top - 0.12), "#59617d", bevel=0.02)
    box((WIDE - 0.42, 0.6, 0.02), (0, y, top), "#34324a")
    for i in range(6):
        px = -2.4 + i * 0.96
        for dy in (-0.28, 0.28):
            box((0.08, 0.08, top - FLOOR - 0.1), (px, y + dy, FLOOR), "#59617d")
        box((0.08, 0.6, 0.07), (px, y, FLOOR + 0.16), "#59617d")
    for i in range(18):
        disc(0.045, 0.02, (-2.6 + i * 0.306, y - 0.39, top - 0.06), "#c8cedd", sides=10)
    for side in (-1, 1):
        x = side * (WIDE / 2 - 0.2)
        box((0.12, 1.0, 0.95), (x, y, top - 0.12), INK, bevel=0.02)
        box((0.14, 0.78, 0.7), (x - side * 0.01, y, top), "#171425")
    mark = since()
    box((0.5, 0.44, 0.4), (0, 0, 0), "#d99a57", bevel=0.012)
    box((0.09, 0.45, 0.405), (0, 0, -0.001), "#f2cf96", seam="none")
    flat((0.17, 0.12), (-0.14, -0.223, 0.2), WHITE)
    part("parcel", move(since(mark), (0, y, top + 0.02)), (0, y, top + 0.02), occludes=False)
    mark = since()
    disc(0.1, 0.006, (0, -0.226, 0.17), "#2fbf71", sides=20)
    tube(((-0.05, -0.234, 0.17), (-0.014, -0.234, 0.13), (0.055, -0.234, 0.215)), 0.013, color=WHITE, sides=6, curved=False)
    part("stamp", move(since(mark), (0, y, top + 0.02)), (0, y, top + 0.02), occludes=False)

    # everything it runs on
    x = -2.13
    box((1.06, 0.8, 2.16), (x, 1.98, FLOOR), "#3a3654", bevel=0.03)
    for i in range(7):
        z = FLOOR + 0.2 + i * 0.27
        box((0.9, 0.05, 0.21), (x, 1.57, z), "#565179" if i % 2 else "#4a4569", bevel=0.01)
        for k in range(5):
            box((0.05, 0.03, 0.09), (x + 0.02 + k * 0.075, 1.54, z + 0.06), "#2a2742")
    mark = since()
    for i in range(7):
        for k in range(3):
            box((0.05, 0.02, 0.05), (x - 0.36 + k * 0.09, 1.53, FLOOR + 0.28 + i * 0.27), ("#5dffa9", "#ffd257", "#5dffa9")[(i + k) % 3], seam="face")
    glow("leds", since(mark), (x, 1.53, FLOOR + 1))

    # the robot
    base = (-0.72, 1.62, FLOOR)
    cylinder(0.34, 0.2, base, INK, sides=26, bevel=0.03)
    mark = since()
    cylinder(0.25, 0.34, (0, 0, 0.2), ORANGE, sides=24, bevel=0.03)
    box((0.3, 0.34, 0.34), (0, 0, 0.48), ORANGE, bevel=0.05)
    cylinder(0.15, 0.42, (0, 0.21, 0.72), INK, rot=UPRIGHT, sides=20)
    part("robot_base", move(since(mark), base), base)
    shoulder = (base[0], base[1], FLOOR + 0.72)
    mark = since()
    prism(rounded(0.27, 1.02, 0.13), 0.2, (0, -0.1, -0.13), ORANGE, bevel=0.025)
    cylinder(0.125, 0.3, (0, 0.15, 0.76), INK, rot=UPRIGHT, sides=20)
    part("robot_arm", move(since(mark), shoulder), shoulder)
    elbow = (base[0], base[1], shoulder[2] + 0.76)
    mark = since()
    prism(rounded(0.21, 0.86, 0.1), 0.17, (0, -0.085, -0.1), "#ffb066", bevel=0.022)
    part("robot_reach", move(since(mark), elbow), elbow)
    wrist = (base[0], base[1], elbow[2] + 0.66)
    mark = since()
    box((0.2, 0.2, 0.13), (0, 0, -0.07), INK, bevel=0.02)
    cylinder(0.05, 0.16, (0, 0, 0.05), STEEL, sides=12)
    box((0.3, 0.26, 0.09), (0, 0, 0.19), "#2fbf71", bevel=0.02)
    part("robot_hand", move(since(mark), wrist), wrist)

    # the numbers go up
    x, z = 0.98, FLOOR + 1.16
    box((1.72, 0.08, 1.04), (x, BACK - 0.08, z), INK, bevel=0.03)
    flat((1.6, 0.92), (x, BACK - 0.125, z + 0.06), "#fff8ea")
    flat((1.6, 0.17), (x, BACK - 0.13, z + 0.81), "#ffd8bd")
    for i in range(3):
        disc(0.026, 0.01, (x - 0.71 + i * 0.09, BACK - 0.14, z + 0.895), (RED, GOLD, GREEN)[i], sides=10)
    for i, high in enumerate((0.16, 0.26, 0.21, 0.36, 0.47)):
        box((0.1, 0.02, high), (x - 0.64 + i * 0.145, BACK - 0.13, z + 0.14), (TEAL, TEAL, TEAL, TEAL, ORANGE)[i])
    tube(((x + 0.14, BACK - 0.14, z + 0.2), (x + 0.3, BACK - 0.14, z + 0.33), (x + 0.44, BACK - 0.14, z + 0.27), (x + 0.68, BACK - 0.14, z + 0.62)), 0.02, color=RED, sides=6, curved=False)

    # paid by phone
    x = 2.32
    mark = since()
    prism(rounded(0.76, 1.5, 0.11), 0.1, (0, -0.05, 0), INK, bevel=0.02)
    prism(rounded(0.67, 1.38, 0.07), 0.01, (0, -0.062, 0.06), "#3fbf6b")
    disc(0.2, 0.02, (0, -0.075, 0.94), WHITE, sides=30)
    tube(((-0.1, -0.09, 0.94), (-0.03, -0.09, 0.86), (0.11, -0.09, 1.03)), 0.024, color="#2aa159", sides=8, curved=False)
    text("KSh", 0.17, 0, (0, -0.075, 0.54), WHITE, font=FONT)
    prism(rounded(0.48, 0.15, 0.07), 0.015, (0, -0.07, 0.2), WHITE)
    move(since(mark), (x, 1.74, FLOOR + 0.12), (-0.1, 0, -0.16))
    box((0.8, 0.5, 0.14), (x, 1.72, FLOOR), "#59617d", bevel=0.03)


# ------------------------------------------------------------ the first version of a shop


def shop():
    """Open before it is finished: half the wall is painted, and somebody is still talking to a duck."""
    edge = [(-2.72, 0), (0.55, 0)] + jagged((0.55, 0), (0.95, 2.3), 9, 0.16, 6) + [(0.95, 2.3), (-2.72, 2.3)]
    prism(edge, 0.014, (0, BACK - 0.06, FLOOR), "#79d3c4")
    # shelves, of which one has given up
    x = -1.75
    for side in (-1, 1):
        box((0.07, 0.5, 2.05), (x + side * 0.92, 2.1, FLOOR), PINE)
    for i, z in enumerate((0.42, 0.98, 1.54)):
        box((1.82, 0.5, 0.06), (x, 2.1, FLOOR + z), PINE, rot=(0, 0.085 if i == 1 else 0, 0))
    for dx, w, h, color in ((-0.66, 0.3, 0.34, RED), (-0.3, 0.26, 0.24, BLUE), (0.08, 0.34, 0.3, GOLD), (0.52, 0.28, 0.36, VIOLET)):
        box((w, 0.3, h), (x + dx, 2.06, FLOOR + 1.6), color, bevel=0.015)
        flat((w * 0.5, h * 0.3), (x + dx, 1.9, FLOOR + 1.6 + h * 0.4), WHITE)
    for dx, r, h, color in ((-0.62, 0.1, 0.27, TEAL), (-0.36, 0.1, 0.27, TEAL), (0.56, 0.12, 0.2, ORANGE)):
        cylinder(r, h, (x + dx, 2.02, FLOOR + 1.045 - dx * 0.085), color, rot=(0, 0.085, 0), sides=16, bevel=0.015)
    for k in range(3):
        box((0.42, 0.34, 0.075), (x - 0.5 + 0.02 * k, 2.04, FLOOR + 0.48 + k * 0.08), (PINK, WHITE, BLUE)[k], bevel=0.025)
    box((0.5, 0.36, 0.34), (x + 0.42, 2.04, FLOOR + 0.48), "#d99a57", bevel=0.012)

    # a stall under an awning
    x, y = 1.72, 1.15
    box((1.9, 0.66, 0.92), (x, y + 0.25, FLOOR), "#ffd98a", bevel=0.02)
    box((2.02, 0.78, 0.08), (x, y + 0.25, FLOOR + 0.92), WOOD, bevel=0.02)
    for i in range(6):
        box((0.02, 0.02, 0.86), (x - 0.8 + i * 0.32, y - 0.085, FLOOR + 0.03), "#e6b85f")
    for side in (-1, 1):
        cylinder(0.035, 1.32, (x + side * 0.94, y + 0.05, FLOOR + 0.98), WHITE, sides=10)
    stripes = 8
    for i in range(stripes):
        w = 2.16 / stripes
        px = x - 1.08 + w * (i + 0.5)
        color = RED if i % 2 == 0 else WHITE
        prism([(0, 0), (0.86, 0.36), (0.86, 0.41), (0, 0.05)], w, (px + w / 2, y - 0.38, FLOOR + 1.98), color, rot=(0, 0, PI / 2))
        prism([(-w / 2, 0), (w / 2, 0), (w / 2, -0.09)] + [(w / 2 * math.cos(a), -0.09 - w / 2 * math.sin(a)) for a in (PI * k / 6 for k in range(1, 6))] + [(-w / 2, -0.09)], 0.03, (px, y - 0.4, FLOOR + 2.03), color)
    top = FLOOR + 1.0
    # its till
    box((0.5, 0.42, 0.18), (x - 0.5, y + 0.3, top), TEAL, bevel=0.02)
    prism([(0, 0), (0.42, 0), (0.42, 0.3), (0.16, 0.12)], 0.46, (x - 0.27, y + 0.1, top + 0.18), TEAL, rot=(0, 0, PI / 2), bevel=0.012)
    box((0.3, 0.03, 0.17), (x - 0.5, y + 0.44, top + 0.44), INK, bevel=0.01)
    text("0.00", 0.1, 0, (x - 0.5, y + 0.418, top + 0.525), "#7dffb0", font=FONT)
    # a rubber duck, who has heard it all
    mark = since()
    blob(((0, 0, 0.13, 0.13), (0.07, 0, 0.12, 0.12), (0.17, 0, 0.17, 0.06), (-0.06, 0, 0.29, 0.1)), color=GOLD, voxel=0.018, smooth=3, triangles=700)
    prism([(-0.02, -0.03), (0.1, 0.0), (-0.02, 0.03)], 0.08, (-0.13, 0.04, 0.275), ORANGE, rot=(0, 0, PI), bevel=0.01)
    for dy in (-0.062, 0.062):
        sphere(0.018, (-0.115, dy, 0.325), INK, detail=1)
    place = (x + 0.42, y + 0.12, top)
    part("duck", move(since(mark), place, (0, 0, 0.5), 1.25), place, occludes=False)
    # version zero
    mark = since()
    box((0.86, 0.05, 0.42), (0, 0, -0.5), WHITE, bevel=0.02)
    text("v0.1", 0.3, 0, (0, -0.032, -0.285), RED, font=FONT)
    for side in (-1, 1):
        strut((side * 0.32, 0, -0.09), (side * 0.2, 0, 0.12), 0.012, INK, sides=6)
    place = (-0.12, 1.0, STOREY - 0.42)
    part("version", move(since(mark), place), place)

    # what is still to be done
    foot = (0.42, 1.62, FLOOR)
    mark = since()
    for lean, depth in ((-0.2, -0.05), (0.2, 0.1)):
        for side in (-1, 1):
            strut((side * 0.3, depth * 4, 0), (side * 0.2, depth, 1.5), 0.028, "#f3a53a", sides=8)
    for i in range(4):
        z = 0.28 + i * 0.33
        t = z / 1.5
        box((0.56 - 0.2 * t, 0.11, 0.035), (0, -0.2 + 0.15 * t, z), "#ffc872")
    box((0.5, 0.36, 0.05), (0, 0.02, 1.5), "#f3a53a", bevel=0.01)
    lathe(((0, 0), (0.13, 0), (0.15, 0.26), (0.13, 0.26), (0.125, 0.22), (0, 0.22)), (0, 0.02, 1.55), STEEL, sides=20)
    cylinder(0.124, 0.01, (0, 0.02, 1.775), "#79d3c4", sides=20)
    prism([(-0.05, 0), (0.06, 0), (0.05, -0.13), (0.01, -0.2), (-0.03, -0.12)], 0.02, (0.02, -0.142, 1.8), "#79d3c4")
    move(since(mark), foot, (0, 0, -0.15))
    # a cart for a cart
    mark = since()
    high, low = [(-0.42, -0.27), (0.42, -0.3), (0.42, 0.3), (-0.42, 0.27)], [(-0.3, -0.2), (0.34, -0.22), (0.34, 0.22), (-0.3, 0.2)]
    for loop, z in ((high, 0.86), (low, 0.42)):
        for (ax, ay), (bx, by) in zip(loop, loop[1:] + loop[:1]):
            strut((ax, ay, z), (bx, by, z), 0.018, STEEL, sides=6)
    for t in (0.33, 0.66):
        ring_at = [(l[0] + (h[0] - l[0]) * t, l[1] + (h[1] - l[1]) * t) for h, l in zip(high, low)]
        for (ax, ay), (bx, by) in zip(ring_at, ring_at[1:] + ring_at[:1]):
            strut((ax, ay, 0.42 + 0.44 * t), (bx, by, 0.42 + 0.44 * t), 0.011, STEEL, sides=5)
    for k in range(6):
        t = k / 5
        for i, j in ((0, 1), (2, 3)):
            a = [low[i][n] + (low[j][n] - low[i][n]) * t for n in (0, 1)]
            b = [high[i][n] + (high[j][n] - high[i][n]) * t for n in (0, 1)]
            strut((*a, 0.42), (*b, 0.86), 0.011, STEEL, sides=5)
    box((0.62, 0.4, 0.02), (0.02, 0, 0.42), "#aab4c8")
    strut((0.42, -0.3, 0.86), (0.6, -0.3, 1.02), 0.02, STEEL, sides=6)
    strut((0.42, 0.3, 0.86), (0.6, 0.3, 1.02), 0.02, STEEL, sides=6)
    strut((0.6, -0.34, 1.02), (0.6, 0.34, 1.02), 0.034, RED, sides=8)
    for sx in (-0.28, 0.34):
        for sy in (-0.2, 0.2):
            strut((sx, sy, 0.42), (sx, sy, 0.13), 0.018, STEEL, sides=6)
            cylinder(0.075, 0.05, (sx, sy - 0.025, 0.075), INK, rot=FLAT, sides=14)
    box((0.3, 0.26, 0.36), (-0.06, 0, 0.44), VIOLET, bevel=0.015)
    box((0.2, 0.22, 0.28), (0.2, 0.02, 0.44), GREEN, bevel=0.015)
    move(since(mark), (-0.72, 0.72, FLOOR), (0, 0, 0.2))
    # do not merge
    mark = since()
    box((0.4, 0.4, 0.05), (0, 0, 0), ORANGE, bevel=0.015)
    lathe(((0.15, 0.05), (0.105, 0.26), (0.074, 0.4), (0.03, 0.6), (0, 0.6)), (0, 0, 0), ORANGE, sides=20)
    lathe(((0.112, 0.245), (0.082, 0.385), (0.07, 0.385)), (0, 0, 0), WHITE, sides=20)
    move(since(mark), (-2.35, 0.75, FLOOR), (0, 0, 0.3))


# ------------------------------------------------------------ the help desk


def helpdesk():
    """Cables, a printer that will not, and a computer that has to be turned off and on again."""
    x, y = -2.05, 1.95
    for sx in (-1, 1):
        for sy in (-1, 1):
            box((0.07, 0.07, 2.1), (x + sx * 0.52, y + sy * 0.34, FLOOR), "#3d4766")
    for z in (0, 2.05):
        box((1.12, 0.76, 0.06), (x, y, FLOOR + z), "#3d4766", bevel=0.01)
    colors = (GOLD, RED, GREEN, "#ff9ecb", "#7fd0ff", ORANGE, WHITE)
    for i in range(5):
        z = FLOOR + 0.36 + i * 0.36
        box((0.98, 0.5, 0.24), (x, y + 0.02, z), "#6d7896" if i % 2 else "#7f8aa8", bevel=0.012)
        for k in range(8):
            box((0.07, 0.02, 0.09), (x - 0.4 + k * 0.114, y - 0.235, z + 0.07), INK)
    rng = random.Random(4)
    for i in range(13):
        row, port = rng.randrange(5), rng.randrange(8)
        a = (x - 0.4 + port * 0.114, y - 0.25, FLOOR + 0.47 + row * 0.36)
        out = y - 0.42 - rng.uniform(0, 0.2)
        if i % 3 == 0:
            other = max(0, row - rng.choice((1, 2)))
            b = (x - 0.4 + rng.randrange(8) * 0.114, y - 0.25, FLOOR + 0.47 + other * 0.36)
            points = (a, (a[0], out, a[2]), ((a[0] + b[0]) / 2 + rng.uniform(-0.2, 0.2), out - 0.1, min(a[2], b[2]) - 0.25), (b[0], out, b[2]), b)
        else:
            end = x + rng.uniform(-0.3, 1.1)
            points = (a, (a[0], out, a[2]), (a[0] + rng.uniform(-0.1, 0.25), out - 0.12, a[2] * 0.5), (end - 0.2, out - 0.2, FLOOR + 0.05), (end, out - 0.45, FLOOR + 0.03), (end + rng.uniform(0.3, 0.8), out - 0.35 + rng.uniform(-0.3, 0.2), FLOOR + 0.03))
        tube(points, 0.022, color=colors[i % len(colors)], sides=6, steps=4)
    for k, color in enumerate((RED, "#7fd0ff", GOLD)):
        tube([(x + 0.5 + 0.34 * math.cos(a) * (1 + 0.1 * k) + 0.12 * k, 0.72 + 0.17 * math.sin(a), FLOOR + 0.03 + 0.045 * k) for a in (2 * PI * i / 9 for i in range(9))], 0.024, color=color, sides=6, closed=True, steps=4)

    desk(2.0, 0.84, 0.8, (0.35, 1.72, FLOOR), "#cfd8ea", "#3d4766")
    top = FLOOR + 0.8
    # beige, and older than the intern
    mark = since()
    box((0.94, 0.12, 0.78), (0, -0.3, 0.1), "#efe5c8", bevel=0.035)
    prism([(0, 0), (0.55, 0.12), (0.55, 0.52), (0, 0.72)], 0.8, (0.4, -0.24, 0.13), "#e2d6b4", rot=(0, 0, PI / 2), bevel=0.02)
    box((0.5, 0.46, 0.11), (0, -0.06, 0), "#e2d6b4", bevel=0.02)
    box((0.78, 0.02, 0.6), (0, -0.362, 0.21), INK, bevel=0.01)
    disc(0.025, 0.02, (0.38, -0.375, 0.15), GREEN, sides=8)
    move(since(mark), (0.3, 1.84, top))
    screen = (0.3, 1.84 - 0.378, top + 0.51)
    mark = since()
    flat((0.72, 0.54), (0, 0, -0.27), "#2f74e6")
    glow("blue", move(since(mark), screen), screen)
    for name, bend in (("sad", -1), ("happy", 1)):
        mark = since()
        for dz in (0.07, -0.07):
            disc(0.036, 0.008, (-0.12, -0.012, dz), WHITE, sides=16)
        bow = [(0.1 + bend * (0.07 * math.cos(a) - 0.035), -0.014, 0.13 * math.sin(a)) for a in (PI * (i / 8 - 0.5) for i in range(9))]
        tube(bow, 0.02, color=WHITE, sides=6, steps=2)
        glow(name, move(since(mark), screen), screen)
    box((0.7, 0.24, 0.045), (0.24, 1.42, top), "#efe5c8", bevel=0.012)
    for row in range(3):
        box((0.6, 0.045, 0.02), (0.24, 1.36 + row * 0.06, top + 0.045), "#cbbf9d")
    for dx, dz, color in ((-0.52, 0.72, "#ffe25e"), (0.52, 0.5, "#ff9ecb"), (0.53, 0.78, "#ffe25e")):
        flat((0.15, 0.15), (0.3 + dx * 0.86, 1.462, top + dz), color, rot=(0, dx * 0.2, 0))
    # somebody is still on the line
    box((0.3, 0.3, 0.09), (1.06, 1.66, top), RED, bevel=0.025)
    cylinder(0.08, 0.02, (1.06, 1.62, top + 0.09), WHITE, sides=18)
    tube([(1.2 + 0.03 * math.cos(i * 1.9), 1.34 + 0.03 * math.sin(i * 1.9), top + 0.02 - i * 0.03) for i in range(22)], 0.012, color=INK, sides=4, steps=2)
    mark = since()
    prism([(-0.17, 0), (-0.17, 0.09), (-0.09, 0.13), (0.09, 0.13), (0.17, 0.09), (0.17, 0), (0.09, 0), (0.08, 0.05), (-0.08, 0.05), (-0.09, 0)], 0.08, (0, -0.04, 0), RED, bevel=0.012)
    move(since(mark), (1.2, 1.34, top - 0.76), (0, PI / 2 + 0.2, 0))

    x = 2.16
    box((1.02, 0.8, 0.66), (x, 1.75, FLOOR), "#5c6b93", bevel=0.02)
    for z in (0.08, 0.36):
        box((0.86, 0.03, 0.22), (x, 1.345, FLOOR + z), "#7f8fb8", bevel=0.01)
        box((0.2, 0.03, 0.03), (x, 1.32, FLOOR + z + 0.13), INK)
    z = FLOOR + 0.66
    box((0.94, 0.7, 0.44), (x, 1.75, z), WHITE, bevel=0.04)
    box((0.94, 0.5, 0.12), (x, 1.85, z + 0.44), "#c9d3e8", bevel=0.03)
    box((0.7, 0.05, 0.09), (x, 1.39, z + 0.12), INK)
    prism([(0, 0), (0.42, 0.3), (0.42, 0.33), (0, 0.03)], 0.6, (x + 0.3, 2.02, z + 0.52), "#c9d3e8", rot=(0, 0, PI / 2))
    for i, (dx, dy, dz, tilt, turn) in enumerate(((0, 1.24, 0.14, 0.35, 0.05), (0.03, 1.2, 0.18, 0.1, -0.12))):
        box((0.56, 0.42, 0.012), (x + dx, dy, z + dz), "#fffdf6", rot=(tilt, 0, turn))
    # crumpled on its way
    prism([(-0.28, 0)] + jagged((-0.28, 0), (0.28, 0.02), 7, 0.09, 3) + [(0.28, 0.02), (0.24, 0.42), (-0.26, 0.4)], 0.012, (x, 1.98, z + 0.62), "#fffdf6", rot=(-0.3, 0, 0))
    for dx, dy, turn in ((-0.5, 0.75, 0.4), (0.18, 0.55, -0.3), (-0.1, 0.95, 1.0), (0.45, 0.85, 0.15)):
        box((0.36, 0.5, 0.01), (x + dx, dy, FLOOR + 0.012 + 0.004 * dx), "#fffdf6", rot=(0, 0, turn))
    mark = since()
    disc(0.045, 0.03, (x + 0.36, 1.37, z + 0.34), "#ff5a4d", sides=14)
    glow("jam", since(mark), (x + 0.36, 1.37, z + 0.34))
    # searching
    r = (1.02, BACK - 0.12, FLOOR + 1.62)
    box((0.62, 0.16, 0.13), r, INK, bevel=0.025)
    for dx in (-0.24, 0, 0.24):
        strut((r[0] + dx, r[1], r[2] + 0.1), (r[0] + dx * 1.35, r[1], r[2] + 0.44), 0.02, INK, sides=8)
    for k in range(3):
        mark = since()
        reach = 0.13 + k * 0.12
        tube([(r[0] + reach * math.sin(a), r[1] - 0.02, r[2] + 0.43 + reach * math.cos(a)) for a in (-0.75 + 1.5 * i / 8 for i in range(9))], 0.024, color="#ffb52e", sides=6, steps=2)
        part(f"wifi_{k}", since(mark), (r[0], r[1], r[2] + 0.43), occludes=False)


# ------------------------------------------------------------ the university


def campus():
    """A blackboard with a tree on it, and a hat that has been earned."""
    x, z = -0.15, FLOOR + 0.92
    box((2.9, 0.07, 1.36), (x, BACK - 0.07, z), WOOD, bevel=0.02)
    flat((2.74, 1.2), (x, BACK - 0.115, z + 0.08), "#2f5a4c")
    box((2.7, 0.16, 0.05), (x, BACK - 0.14, z - 0.02), WOOD, bevel=0.01)
    for dx, color in ((-0.7, WHITE), (-0.5, "#ffd9e4"), (0.9, WHITE)):
        box((0.13, 0.03, 0.03), (x + dx, BACK - 0.17, z + 0.03), color)
    nodes = [(-0.62, 1.1), (-0.98, 0.78), (-0.26, 0.78), (-1.17, 0.44), (-0.8, 0.44), (-0.44, 0.44), (-0.08, 0.44)]
    plane = BACK - 0.125
    for i in range(1, 7):
        a, b = nodes[(i - 1) // 2], nodes[i]
        way = Vector((b[0] - a[0], b[1] - a[1])).normalized() * 0.075
        start, end = (x + a[0] + way.x, plane, z + a[1] + way.y), (x + b[0] - way.x, plane, z + b[1] - way.y)
        paint(strut(start, end, 0.011, WHITE, sides=5), WHITE, seam="none")
    for i, (nx, nz) in enumerate(nodes):
        color = "#ffd257" if i in (0, 2, 5) else WHITE
        paint(prism(ring(0.076), 0.012, (x + nx, plane - 0.01, z + nz), color, holes=(ring(0.052),)), color, seam="none")
    text("O(log n)", 0.27, 0, (x + 0.66, plane, z + 0.92), WHITE, font=FONT)
    paint(strut((x + 0.1, plane, z + 0.74), (x + 1.22, plane, z + 0.76), 0.012, "#ffd257", sides=5), "#ffd257", seam="none")
    for dx, dz, long in ((0.34, 0.5, 0.46), (0.45, 0.37, 0.68), (0.28, 0.24, 0.34)):
        flat((long, 0.045), (x + 0.11 + long / 2, plane, z + dz), "#7fa796")

    # everything that had to be read
    foot, z = (-2.08, 1.25), FLOOR
    for i, (w, d, h, turn, color) in enumerate((
        (1.12, 0.84, 0.21, 0.08, "#c4453c"),
        (1.02, 0.78, 0.17, -0.12, "#2f7f8f"),
        (1.06, 0.76, 0.24, 0.16, "#f0b63c"),
        (0.92, 0.7, 0.15, -0.05, "#5a4fa8"),
        (0.96, 0.7, 0.2, 0.22, "#3f9b62"),
        (0.84, 0.62, 0.15, 0.02, "#e2734f"),
    )):
        mark = since()
        box((w, d, h), (0, 0, 0), color, bevel=0.02)
        box((w - 0.04, d - 0.03, h - 0.06), (0.035, -0.03, 0.03), "#fff6e0")
        box((0.05, d + 0.004, h), (-w / 2 + 0.03, 0, 0), color, bevel=0.015)
        flat((w * 0.3, h * 0.3), (0.05, -d / 2 - 0.018, h * 0.36), "#e5d5b0")
        move(since(mark), (foot[0], foot[1], z), (0, 0, turn))
        z += h
    top = (foot[0], foot[1], z)
    mark = since()
    lathe(((0.27, 0), (0.285, 0.17), (0.2, 0.2), (0, 0.2)), (0, 0, 0), INK, sides=26)
    box((0.86, 0.86, 0.035), (0, 0, 0.19), "#3a3350", rot=(0, 0, PI / 4 + 0.2), bevel=0.008)
    cylinder(0.035, 0.03, (0, 0, 0.225), GOLD, sides=12)
    tube(((0, 0, 0.24), (0.18, -0.2, 0.245), (0.33, -0.36, 0.23), (0.35, -0.39, 0.05), (0.35, -0.39, -0.1)), 0.014, color=GOLD, sides=6)
    cylinder(0.032, 0.14, (0.35, -0.39, -0.22), GOLD, sides=10, top=0.018)
    part("cap", move(since(mark), top, (0.05, -0.04, 0)), top)

    # the last all-nighter
    desk(1.62, 0.8, 0.8, (1.86, 1.62, FLOOR), WOOD, "#6b4a8a")
    top = FLOOR + 0.8
    mark = since()
    box((0.82, 0.54, 0.035), (0, 0, 0), STEEL, bevel=0.012)
    box((0.7, 0.28, 0.01), (0, 0.06, 0.035), INK)
    lid = box((0.82, 0.03, 0.54), (0, 0, 0), STEEL, bevel=0.012)
    glass = box((0.75, 0.012, 0.47), (0, -0.018, 0.035), "#fff0f0", seam="none")
    move([lid, glass], (0, 0.27, 0.03), (-0.24, 0, 0))
    move(since(mark), (1.66, 1.6, top), (0, 0, 0.06))
    # HealthMate: the project it was for
    mark = since()
    heart = [
        (0.187 * math.sin(t) ** 3, 0.02 + 0.0117 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)))
        for t in (2 * PI * i / 32 for i in range(32))
    ]
    prism(heart, 0.02, (0, -0.02, 0), "#f2455c", bevel=0.004)
    tube(((-0.17, -0.03, 0), (-0.07, -0.03, 0), (-0.035, -0.03, 0.08), (0.02, -0.03, -0.07), (0.055, -0.03, 0), (0.17, -0.03, 0)), 0.012, color=WHITE, sides=6, curved=False)
    place = (1.65, 1.6 + 0.27 + 0.045, top + 0.29)
    glow("heart", move(since(mark), place, (-0.24, 0, 0.06)), place)
    # it lit up more than one night
    base = (2.45, 1.75, top)
    cylinder(0.13, 0.035, base, GOLD, sides=20, bevel=0.01)
    strut((base[0], base[1], top + 0.03), (base[0] + 0.12, base[1], top + 0.44), 0.02, GOLD, sides=8)
    strut((base[0] + 0.12, base[1], top + 0.44), (base[0] - 0.12, base[1] - 0.06, top + 0.72), 0.02, GOLD, sides=8)
    cylinder(0.17, 0.2, (base[0] - 0.29, base[1] - 0.1, top + 0.56), GOLD, rot=(0, 0.75, 0.24), sides=22, top=0.055)
    lathe(((0, 0), (0.085, 0), (0.11, 0.2), (0.095, 0.2), (0.09, 0.15), (0, 0.15)), (1.12, 1.44, top), WHITE, sides=18)
    for dx in (0, 0.04):
        strut((1.1 + dx, 1.46, top + 0.12), (1.2 + dx, 1.5, top + 0.4), 0.008, WOOD, sides=5)
    # first class
    x, z = 2.2, FLOOR + 1.9
    for side in (-1, 1):
        prism([(-0.075, 0), (0.075, 0), (0.09, -0.4), (0, -0.32), (-0.09, -0.4)], 0.02, (x + side * 0.09, BACK - 0.08, z - 0.12), "#e8a81c", rot=(0, side * -0.2, 0))
    prism([((0.27 if i % 2 else 0.225) * math.cos(PI * i / 14), (0.27 if i % 2 else 0.225) * math.sin(PI * i / 14)) for i in range(28)], 0.03, (x, BACK - 0.11, z), GOLD)
    disc(0.18, 0.02, (x, BACK - 0.13, z), WHITE, sides=28)
    text("1st", 0.17, 0, (x, BACK - 0.14, z + 0.005), "#6a3495", font=FONT)
    # and somewhere to sit
    mark = since()
    box((0.52, 0.5, 0.06), (0, 0, 0.46), VIOLET, bevel=0.02)
    legs(0.52, 0.5, 0.46, (0, 0, 0), INK, 0.045)
    for sx in (-1, 1):
        box((0.045, 0.045, 0.55), (sx * 0.215, -0.22, 0.5), INK)
    box((0.48, 0.04, 0.26), (0, -0.22, 0.78), VIOLET, bevel=0.015)
    move(since(mark), (2.3, 0.78, FLOOR), (0, 0, -0.55))


# ------------------------------------------------------------ what all of it stands on


def crates():
    """The tools of the trade, in six crates."""
    w, h = (WIDE - 0.06) / 3, (STOREY - 0.02) / 2
    box((WIDE - 0.3, DEEP - 0.4, STOREY - 0.05), (0, DEEP / 2 + 0.15, 0), INK)
    picks = (
        ("AI, realtime", VIOLET, spark), ("Payments", GREEN, payment), ("Cloud", BLUE, cloud),
        ("Frontend", TEAL, window), ("Backend", ORANGE, gears), ("Data", "#e2a92c", drums),
    )
    for i, (name, color, picture) in enumerate(picks):
        row, column = divmod(i, 3)
        x, z = (column - 1) * w, (1 - row) * h
        box((w - 0.05, DEEP - 0.12, h - 0.03), (x, DEEP / 2 + 0.05, z), PINE)
        front = 0.1
        for dz in (0.0, h - 0.17):
            box((w - 0.03, 0.09, 0.14), (x, front, z + dz), WOOD, bevel=0.012)
        for side in (-1, 1):
            box((0.14, 0.09, h - 0.03), (x + side * (w / 2 - 0.085), front - 0.008, z), WOOD, bevel=0.012)
            for dz in (0.07, h - 0.1):
                disc(0.022, 0.012, (x + side * (w / 2 - 0.085), front - 0.062, z + dz), INK, sides=8)
        box((w - 0.32, 0.03, h - 0.3), (x, front + 0.02, z + 0.135), color)
        mark = since()
        picture()
        move(since(mark), (x, front, z + h * 0.6))
        text(name, 0.21, 0, (x, front - 0.004, z + 0.33), WHITE, font=FONT)


def window():
    prism(rounded(0.72, 0.5, 0.05), 0.03, (0, -0.02, -0.25), WHITE, bevel=0.006)
    prism(rounded(0.72, 0.13, 0.05), 0.034, (0, -0.026, 0.12), INK)
    for i in range(3):
        disc(0.022, 0.012, (-0.28 + i * 0.075, -0.038, 0.185), (RED, GOLD, GREEN)[i], sides=10)
    text("</>", 0.21, 0, (0, -0.028, -0.07), TEAL, font=FONT)


def gears():
    for x, z, r, teeth, turn in ((-0.13, -0.02, 0.23, 10, 0.0), (0.225, 0.09, 0.145, 7, 0.3)):
        outline = []
        for i in range(teeth):
            for k, reach in ((0.0, 0.8), (0.24, 0.8), (0.34, 1.05), (0.62, 1.05), (0.72, 0.8)):
                a = 2 * PI * (i + k) / teeth + turn
                outline.append((r * reach * math.cos(a), r * reach * math.sin(a)))
        prism(outline, 0.04, (x, -0.03, z), WHITE, bevel=0.005, holes=(ring(r * 0.34, 18),))


def drums():
    for i in range(3):
        z = -0.25 + i * 0.165
        prism(rounded(0.52, 0.14, 0.065), 0.04, (0, -0.03, z), WHITE, bevel=0.006)
        disc(0.022, 0.012, (0.18, -0.042, z + 0.07), INK, sides=10)


def cloud():
    outline = [(-0.36, -0.17), (0.34, -0.17)]
    for x, z, r, a0, a1 in ((0.32, -0.04, 0.14, -PI / 2, PI * 0.55), (0.07, 0.07, 0.21, PI * 0.12, PI * 0.93), (-0.22, 0.0, 0.17, PI * 0.42, PI * 1.45)):
        outline += [(x + r * math.cos(a0 + (a1 - a0) * i / 9), z + r * math.sin(a0 + (a1 - a0) * i / 9)) for i in range(10)]
    prism(outline[2:], 0.04, (0, -0.03, 0), WHITE, bevel=0.006)


def payment():
    prism(rounded(0.3, 0.54, 0.055), 0.04, (-0.13, -0.03, -0.27), WHITE, bevel=0.006)
    flat((0.22, 0.34), (-0.13, -0.036, -0.17), "#bfe8c6")
    disc(0.17, 0.04, (0.16, -0.055, -0.03), GOLD, bevel=0.01, sides=26)
    text("KSh", 0.115, 0, (0.16, -0.064, -0.028), INK, font=FONT)


def spark():
    for x, z, r in ((-0.07, -0.01, 0.29), (0.25, 0.17, 0.12), (0.22, -0.18, 0.09)):
        outline = []
        for i in range(4):
            a = PI / 2 * i
            outline.append((x + r * math.cos(a), z + r * math.sin(a)))
            for k in range(1, 6):
                t = k / 6
                b = a + PI / 2 * t
                reach = r * (0.24 + 0.76 * abs(1 - 2 * t) ** 2.2)
                outline.append((x + reach * math.cos(b), z + reach * math.sin(b)))
        prism(outline, 0.04, (0, -0.03, 0), WHITE)
