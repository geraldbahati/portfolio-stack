"""A bug, the size of a hand so that nobody misses it. Its legs move in two sets of three."""

from kit import *

reset(5)

SHELL, DARK, EYES = "#f05d4e", "#2a2438", "#fbf9f4"

mark = since()
shell = sphere(1, (0, 0.012, 0.022), SHELL, scale=(0.078, 0.098, 0.074), detail=3)
sphere(1, (0, 0.013, 0.022), DARK, scale=(0.0035, 0.1, 0.0765), detail=3)
sphere(1, (0, -0.09, 0.034), DARK, scale=(0.054, 0.04, 0.044), detail=3)
for side in (-1, 1):
    sphere(0.021, (side * 0.026, -0.114, 0.054), EYES, detail=2)
    sphere(0.009, (side * 0.026, -0.132, 0.057), DARK, detail=2)
    tube([(side * 0.014, -0.112, 0.062), (side * 0.03, -0.142, 0.088), (side * 0.052, -0.15, 0.096)], 0.0032, color=DARK, sides=6)
    for x, y, size in ((0.036, -0.03, 0.019), (0.05, 0.03, 0.017), (0.026, 0.072, 0.015)):
        lift = math.sqrt(max(0, 1 - (x / 0.078) ** 2 - ((y - 0.012) / 0.098) ** 2))
        normal = Vector((side * x / 0.078**2, (y - 0.012) / 0.098**2, lift / 0.074))
        spot = cylinder(size, 0.007, (0, 0, 0), DARK, sides=16)
        spot.matrix_world = Matrix.Translation((side * x, y, 0.02 + lift * 0.074)) @ normal.to_track_quat("Z", "Y").to_matrix().to_4x4()
part("shell", since(mark), (0, 0, 0))

sets = {"legs_a": [], "legs_b": []}
for side in (-1, 1):
    for index, (y, reach) in enumerate(((-0.05, -0.05), (0.005, 0.0), (0.06, 0.055))):
        hip = (side * 0.055, y, 0.028)
        knee = (side * 0.108, y + reach * 0.6, 0.044)
        foot = (side * 0.138, y + reach, 0.0)
        name = "legs_a" if (index + (side > 0)) % 2 else "legs_b"
        sets[name].append(tube([hip, knee, foot], 0.0062, color=DARK, sides=6, curved=False))
for name, legs in sets.items():
    part(name, legs, (0, 0, 0))

finish("bug", atlas=0)
