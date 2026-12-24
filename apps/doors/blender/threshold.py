"""One door standing alone on blank paper. The hallway behind it has three more of its kind."""

import cat
from joinery import *
from sketch import trace

reset(11)

part("ground", [texels(sheet((8, 8), (0.6, -0.4, -0.12), seam="none"), 0.5)])
part("steps", steps())
frame()

box((0.98, 0.42, 0.018), (0, -0.46, 0.008), "#3a3350", bevel=0.006)
box((0.86, 0.3, 0.006), (0, -0.46, 0.026), "#f05d4e", bevel=0.002)

part("number", [text("254", 0.13, 0.008, (0, -0.156, HEIGHT + 0.076), "#2a2438", font=FONT)])

part("leaf", leaf() + knob(WIDTH / 2 - 0.1, 1.08) + hinges(-WIDTH / 2), (-WIDTH / 2, -0.04, 0))
word = text("PORTFOLIO", 0.105, 0.004, (0, -0.086, 1.685), "#33200a", font=FONT)
part("plate", [plate(), word], PLATE)

glow("gap", [box((WIDTH - 0.02, 0.01, 0.022), (0, 0.002, 0), "#8fdcff")])

mark = since()
cat.sitting((0.86, -0.62, -0.05), -0.35)
part("cat_body", since(mark))

anchor("doorway", (0, 0, 0))
sun_light("a", (math.radians(50), 0, math.radians(-42)), 11, 0.05)
meshes = finish("threshold", atlas=1024, samples=128, distance=1.1, hidden=lambda centre, normal: normal.z < -0.9 and centre.z < 0)

# The page draws the door while it loads, from where `OPENING_SHOT` in threshold-view.ts stands.
trace(
    "threshold",
    meshes,
    eye=(0, -10.5, 1.45),
    window=(-1.6, -0.3, 1.6, 2.95),
    things={
        "door": [(0.6, -0.02, 0.84, 0.23)],
        "mat": [(-0.56, -0.12, 0.56, 0.04)],
        "knob": [(0.46, 0.88, 0.64, 1.18)],
        "cat": [(0.62, -0.25, 1.3, 0.56)],
        "number": [(-0.3, 2.5, 0.3, 2.7)],
        "word": [(-0.48, 1.58, 0.48, 1.8)],
    },
)
