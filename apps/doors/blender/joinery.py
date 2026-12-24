"""Doors and frames shared by the threshold and the hallway."""

from kit import *

WIDTH = 1.3
HEIGHT = 2.5
BRASS = "#e0a83e"
FONT = os.path.join(os.path.dirname(__file__), ".cache", "Syne-ExtraBold.ttf")

PLATE = (0, -0.078, 1.685)

FOUR_PANELS = ((0.12, 0.47, 0.42, 0.93), (0.53, 0.88, 0.42, 0.93), (0.12, 0.47, 0.09, 0.33), (0.53, 0.88, 0.09, 0.33))


def leaf(width=WIDTH, height=HEIGHT, color="#ffffff", field=None, panels=FOUR_PANELS, thickness=0.06):
    """A panelled leaf standing just in front of the sill, facing the hallway."""
    mark = since()
    back = -0.01
    front = back - thickness
    middle = (front + back) / 2
    slab = box((width - 0.012, thickness * 0.45, height - 0.012), (0, middle, 0.006), field or color)
    slab.name = "slab"
    cells_x = sorted({0.0, 1.0, *(value for panel in panels for value in panel[:2])})
    cells_z = sorted({0.0, 1.0, *(value for panel in panels for value in panel[2:])})

    def covered(x, z):
        return any(x0 < x < x1 and z0 < z < z1 for x0, x1, z0, z1 in panels)

    for x0, x1 in zip(cells_x, cells_x[1:]):
        run = None
        for z0, z1 in zip(cells_z, cells_z[1:]):
            if covered((x0 + x1) / 2, (z0 + z1) / 2):
                if run:
                    _rail(x0, x1, *run, width, height, middle, thickness, color)
                run = None
            else:
                run = (run[0], z1) if run else (z0, z1)
        if run:
            _rail(x0, x1, *run, width, height, middle, thickness, color)
    for x0, x1, z0, z1 in panels:
        w, h = (x1 - x0) * width, (z1 - z0) * height
        x, z = ((x0 + x1) / 2 - 0.5) * width, z0 * height
        box((w - 0.09, thickness * 0.82, h - 0.09), (x, middle, z + 0.045), field or color, bevel=0.018)
    return since(mark)


def _rail(x0, x1, z0, z1, width, height, y, thickness, color):
    box(
        ((x1 - x0) * width, thickness, (z1 - z0) * height),
        (((x0 + x1) / 2 - 0.5) * width, y, z0 * height),
        color,
        bevel=0.006,
    )


def frame(width=WIDTH, height=HEIGHT, color="#ffffff", jamb=0.13, depth=0.2, crown=True):
    """An architrave around the opening with a stone sill and an optional moulded head."""
    mark = since()
    front = -0.15
    for side in (-1, 1):
        x = side * (width / 2 + jamb / 2)
        box((jamb, depth, height + jamb), (x, front + depth / 2, 0), color, bevel=0.012)
        box((jamb * 0.45, 0.03, height + jamb * 0.6), (x, front - 0.012, 0), color, bevel=0.008)
        box((jamb + 0.05, depth + 0.04, 0.2), (x, front + depth / 2, 0), color, bevel=0.012)
    box((width, depth, jamb), (0, front + depth / 2, height), color, bevel=0.012)
    if crown:
        box((width + jamb * 2 + 0.06, depth + 0.05, 0.05), (0, front + depth / 2, height + jamb), color, bevel=0.012)
        box((width + jamb * 2 + 0.18, depth + 0.12, 0.06), (0, front + depth / 2 - 0.02, height + jamb + 0.05), color, bevel=0.02)
    box((width + 0.04, depth + 0.06, 0.02), (0, front + depth / 2, -0.005), color, bevel=0.006)
    return since(mark)


def steps():
    """Two shallow steps up to a door."""
    mark = since()
    box((2.5, 1.3, 0.07), (0, -0.42, -0.12), "#ffffff", bevel=0.012)
    box((2.05, 0.86, 0.06), (0, -0.3, -0.05), "#ffffff", bevel=0.012)
    return since(mark)


def knob(x, z, color=BRASS, y=-0.07):
    mark = since()
    cylinder(0.048, 0.012, (x, y, z), color, rot=(math.pi / 2, 0, 0), sides=28)
    lathe(((0, 0.085), (0.024, 0.083), (0.04, 0.068), (0.042, 0.052), (0.03, 0.034), (0.014, 0.024), (0.014, 0)),
          (x, y - 0.008, z), color, rot=(math.pi / 2, 0, 0))
    box((0.022, 0.012, 0.05), (x, y - 0.006, z - 0.13), "#2a2438", bevel=0.004, centred=True)
    return since(mark)


def plate():
    """The brass plate on the leaf, with room for a word around `PLATE`."""
    return box((0.98, 0.014, 0.25), PLATE, BRASS, bevel=0.007, centred=True)


def hinges(x, height=HEIGHT, color="#cfc8bb"):
    mark = since()
    for z in (0.25, height * 0.5, height - 0.25):
        cylinder(0.014, 0.12, (x, -0.075, z - 0.06), color, sides=12)
    return since(mark)
