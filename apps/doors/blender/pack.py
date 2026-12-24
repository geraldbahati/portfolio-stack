# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "zopfli"]
# ///
"""Packs a baked set for the web: uv run pack.py <name>. src/engine/model.ts unpacks it.

Nothing gets lost. Every corner is stored as how far it is from where one would expect it, which is
on the fourth corner of a parallelogram, or else where the corner before it was. What is left over is
mostly zeros, and bytes of one kind stand together, because that is what gzip is good at.
"""

import json
import os
import struct
import sys

import numpy as np
from zopfli import gzip

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, "..", "src", "assets")


def zigzag(values):
    """Small numbers of either sign become small numbers."""
    return np.where(values >= 0, values * 2, -values * 2 - 1).astype(np.uint32)


def split(values, count):
    """The lowest byte of every number, then the next one, and so on."""
    return [(values >> 8 * place & 255).astype(np.uint8) for place in range(count)]


def predict(rows, indices):
    """Puts corners in the order in which triangles use them, and leaves what nobody could expect.

    A triangle names a corner by how many new ones there have been since. 0 is the next new one.
    """
    order = np.full(len(rows), -1, np.int64)
    sorted_rows, surprises = np.zeros_like(rows), np.zeros_like(rows)
    names = np.zeros(len(indices), np.int64)
    known, before = 0, ()
    for start in range(0, len(indices), 3):
        triangle = []
        for side in range(3):
            corner = indices[start + side]
            if order[corner] >= 0:
                names[start + side] = known - order[corner]
                triangle.append(int(order[corner]))
                continue
            opposite = [other for other in before if other not in triangle]
            if side == 2 and len(opposite) == 1:
                expected = sorted_rows[triangle[0]] + sorted_rows[triangle[1]] - sorted_rows[opposite[0]]
            elif side > 0:
                expected = sorted_rows[triangle[side - 1]]
            else:
                expected = sorted_rows[known - 1] if known else 0
            sorted_rows[known] = rows[corner]
            surprises[known] = rows[corner] - expected
            order[corner] = known
            triangle.append(known)
            known += 1
        before = triangle
    return surprises[:known], names


def pack(nodes, meshes, atlas):
    """`meshes` are pairs of rows, twelve whole numbers for a corner, and of indices."""
    corners, sides, sizes = [], [], []
    for rows, indices in meshes:
        surprises, names = predict(rows.astype(np.int64), indices)
        corners.append(surprises)
        sides.append(names.reshape(-1, 3))
        sizes.append([len(surprises), len(names) // 3])
    rows, names = np.concatenate(corners), np.concatenate(sides)
    planes = [*split(zigzag(rows[:, 0:3]), 3), *split(rows[:, 3:10], 1)]
    if atlas:
        around = (rows[:, 10:12] + 32768) % 65536 - 32768
        planes += split(zigzag(around), 2)
    planes += split(names, 3)
    header = json.dumps({"nodes": nodes, "meshes": sizes, "atlas": atlas}, separators=(",", ":")).encode()
    # Column after column, so that neighbours in the file are of the same kind.
    body = b"".join(plane.T.tobytes() for plane in planes)
    return gzip.compress(struct.pack("<I", len(header)) + header + body, numiterations=15)


def write(name, nodes, meshes, atlas):
    path = os.path.join(ASSETS, f"{name}.model.gz")
    with open(path, "wb") as file:
        file.write(pack(nodes, meshes, atlas))
    print(f"[kit] packed {name}: {os.path.getsize(path) // 1024} KB")


if __name__ == "__main__":
    name = sys.argv[1]
    baked = np.load(os.path.join(HERE, ".cache", f"{name}.npz"))
    description = json.loads(str(baked["description"]))
    meshes = [(baked[f"rows_{i}"], baked[f"indices_{i}"]) for i in range(description["meshes"])]
    write(name, description["nodes"], meshes, description["atlas"])
