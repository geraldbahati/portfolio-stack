"""The black cat that has always got there first. Every space hides one."""

from kit import *

FUR = "#2b2540"
INNER = "#6b4a6e"
EYES = "#ffd84a"


def _head(at):
    x, y, z = at
    mark = since()
    blob(
        (
            (0, 0, 0, 0.088),
            (0, -0.035, -0.012, 0.074),
            (-0.036, -0.066, -0.03, 0.036),
            (0.036, -0.066, -0.03, 0.036),
            (0, -0.078, -0.022, 0.03),
        ),
        color=FUR,
        voxel=0.011,
        smooth=3,
        triangles=900,
        name="skull",
    )
    for side in (-1, 1):
        ear = cylinder(0.045, 0.085, (side * 0.056, 0.004, 0.062), FUR, rot=(0.16, side * 0.34, 0), sides=4, top=0.004)
        ear.scale = (1, 0.55, 1)
        inner = cylinder(0.027, 0.056, (side * 0.056, -0.018, 0.068), INNER, rot=(0.16, side * 0.34, 0), sides=4, top=0.003)
        inner.scale = (1, 0.4, 1)
        for lift in (-0.012, 0.008):
            strut((side * 0.03, -0.092, -0.03 + lift * 0.4), (side * 0.15, -0.1, -0.026 + lift * 2.2), 0.0014, "#d9d3e6", sides=4)
    sphere(0.011, (0, -0.108, -0.012), INNER, scale=(1.2, 0.7, 0.8), detail=1)
    move(since(mark), at)
    part("cat_head", since(mark), (x, y + 0.02, z - 0.05))

    mark = since()
    for side in (-1, 1):
        sphere(0.021, (side * 0.038, -0.082, 0.016), EYES, scale=(1.05, 0.55, 1), detail=2)
    move(since(mark), at)
    glow("cat_eyes", since(mark), (x, y - 0.08, z + 0.016))
    mark = since()
    for side in (-1, 1):
        sphere(0.0115, (side * 0.038, -0.0925, 0.016), "#14101f", scale=(0.5, 0.5, 1.3), detail=1)
    move(since(mark), at)
    glow("cat_pupils", since(mark), (x, y - 0.08, z + 0.016))


def _tail(points, at, turn):
    mark = since()
    tube(points, [0.026, 0.025, 0.024, 0.022, 0.018, 0.011][: len(points)], color=FUR, sides=8, name="tail")
    move(since(mark), at, (0, 0, turn))
    root = Matrix.Translation(at) @ Euler((0, 0, turn)).to_matrix().to_4x4() @ Vector(points[0])
    part("cat_tail", since(mark), tuple(root))


def sitting(at=(0, 0, 0), turn=0.0):
    """Upright, paws together, facing the hallway. Adds parts cat_head, cat_tail and its eyes."""
    mark = since()
    blob(
        (
            (0, 0.06, 0.1, 0.105),
            (-0.055, 0.05, 0.075, 0.075),
            (0.055, 0.05, 0.075, 0.075),
            (0, 0.02, 0.19, 0.088),
            (0, -0.015, 0.265, 0.068),
            (0, -0.02, 0.32, 0.052),
            (-0.03, -0.055, 0.15, 0.03),
            (0.03, -0.055, 0.15, 0.03),
            (-0.03, -0.065, 0.08, 0.026),
            (0.03, -0.065, 0.08, 0.026),
            (-0.032, -0.085, 0.024, 0.027),
            (0.032, -0.085, 0.024, 0.027),
            (-0.085, -0.03, 0.028, 0.03),
            (0.085, -0.03, 0.028, 0.03),
        ),
        color=FUR,
        voxel=0.013,
        smooth=3,
        triangles=1500,
        name="cat",
    )
    move(since(mark), at, (0, 0, turn))
    place = Matrix.Translation(at) @ Euler((0, 0, turn)).to_matrix().to_4x4()
    _tail(((0.05, 0.14, 0.03), (0.16, 0.15, 0.026), (0.23, 0.06, 0.026), (0.2, -0.04, 0.03), (0.12, -0.09, 0.04), (0.07, -0.1, 0.06)), at, turn)
    _face(place @ Vector((0, -0.03, 0.39)), turn)


def _face(at, turn):
    """The head is modelled facing the hallway, then turned with the body by the site."""
    _head(tuple(at))
    anchor("cat_facing", tuple(at), (0, 0, turn))
