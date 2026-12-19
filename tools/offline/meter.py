"""Measure swing-meter cadence from native reference frames at 30 Hz."""
import argparse
import json
from pathlib import Path

import cv2
import numpy as np
from scipy.optimize import least_squares


def locate(folder, frame):
    image = cv2.imread(str(folder / f"{frame}.png"))
    if image is None or image.shape[:2] != (360, 640):
        raise ValueError(f"Missing 640 × 360 reference frame {frame}")
    # Mask the two fixed white ticks. Ignore the broad highlights when
    # glare from the sky covers the transparent dial.
    crop = image[199:259, 548:582].astype("float32")
    blue, green, red = crop.transpose(2, 0, 1)
    value = .34 * red + .4 * green + .26 * blue
    y, x = np.where((value > 184) & (red > 199))
    if len(y) < 2 or np.std(y) > 4:
        return None
    return (x.mean() - 16) / 31, (y.mean() - 29.3) / 31


def fit(folder, contact):
    observations = []
    for frame in range(int(contact) + 2, int(contact) + 34):
        bead = locate(folder, frame)
        if bead is not None:
            observations.append((frame - contact, *bead))
    if len(observations) < 7:
        return None
    time, x, y = np.array(observations).T
    distance = np.copysign(np.hypot(x, y), y)

    def travel(a, b):
        t = np.clip((time - a) / (b - a), 0, 1)
        return t + .19 * t * (1 - t) * (2 * t - 1)

    prior = np.array([3.5, 13., 15., 24.5])

    def residual(knots):
        begin, bottom, back, top = knots
        error = travel(begin, bottom) - 2 * travel(back, top) - distance
        return np.r_[error, (knots - prior) * .011, min(back - bottom, 0)]

    solution = least_squares(
        residual, prior, bounds=([0, 8, 10, 16], [8, 20, 25, 35]),
        loss="soft_l1", f_scale=.06
    )
    if np.median(np.abs(solution.fun[:-5])) >= .1:
        return None
    result = solution.x.round(2).tolist()
    result[2] = max(result[1], result[2])
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("frames", type=Path)
    parser.add_argument("shots", type=Path)
    args = parser.parse_args()
    cv2.setNumThreads(1)
    shots = json.loads(args.shots.read_text())
    print(json.dumps([fit(args.frames, shot["contact"]) for shot in shots]))
