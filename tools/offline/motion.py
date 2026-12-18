"""Estimate camera and foreground motion at the native 640 x 360 resolution."""
import argparse
import csv
import math
from pathlib import Path
import time

import cv2
import numpy as np

cv2.setNumThreads(1)
WIDTH, HEIGHT = 640, 360
HEADER = ('frame', 'change', 'score_error', 'shirt_px', 'shirt_x', 'shirt_y',
          'shirt_angle', 'motion_x', 'motion_y', 'roll', 'scale', 'inliers',
          'tracks', 'foreground_motion', 'highlights', 'shadows', 'sharpness')
CENTER = np.array([320., 180.])
MASK = np.full((HEIGHT, WIDTH), 255, dtype=np.uint8)
# Avoid tracking the fixed scoreboard, watermark, impact meter and power bar.
MASK[:50, :201] = MASK[180:, 440:] = MASK[333:, :110] = 0


def motion(old, new, shirt):
    empty = (0., 0., 0., 1., 0, 0)
    if old is None:
        return empty
    mask = MASK.copy()
    if shirt is not None:
        x, y, w, h = shirt
        # Track background features outside the moving torso.
        mask[max(0, y-35):y+3*h, max(0, x-25):x+w+25] = 0
    a = cv2.goodFeaturesToTrack(old, 160, .015, 12, mask=mask, blockSize=5)
    if a is None or len(a) < 6:
        return empty
    b, status, err = cv2.calcOpticalFlowPyrLK(old, new, a, None, winSize=(17, 17), maxLevel=3)
    ok = ((status == 1) & (err < 22)).ravel()
    count = int(ok.sum())
    if count < 6:
        return (*empty[:5], count)
    affine, inliers = cv2.estimateAffinePartial2D(a[ok], b[ok], method=cv2.RANSAC,
                                                   ransacReprojThreshold=1.9)
    if affine is None or inliers.sum() < 5:
        return (*empty[:5], count)
    dx, dy = affine[:, :2] @ CENTER + affine[:, 2] - CENTER
    rot = math.degrees(math.atan2(affine[1, 0], affine[0, 0]))
    scale = math.hypot(*affine[:, 0])
    return round(dx, 3), round(dy, 3), round(rot, 4), round(scale, 6), int(inliers.sum()), count


def analyze(im, old):
    gray = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
    b, g, r = cv2.split(im.astype(np.int16))
    shirt = ((r > 43) & (r > 1.8*g) & (r > 1.66*b)).astype(np.uint8)
    shirt[:53] = shirt[330:] = shirt[:, 490:] = 0
    _, records, boxes, centers = cv2.connectedComponentsWithStats(shirt)
    region = None
    pixels = cx = cy = angle = 0
    if len(boxes) > 1:
        i = 1 + boxes[1:, 4].argmax()
        if boxes[i, 4] > 90:
            x, y, w, h, pixels = map(int, boxes[i])
            region = (x, y, w, h)
            cx, cy = centers[i]
            moments = cv2.moments((records[y:y+h, x:x+w] == i).astype(np.uint8))
            angle = .5 * math.degrees(math.atan2(2*moments['mu11'], moments['mu20']-moments['mu02']))
    diff = cv2.absdiff(old, gray) if old is not None else np.zeros_like(gray)
    score = np.linalg.norm(im[20:35, 65:145].mean(axis=(0, 1)) - [103, 56, 6])
    detail = cv2.Laplacian(gray, cv2.CV_16S).var()
    return (round(diff.mean(), 3), round(score, 2), pixels, round(cx, 2), round(cy, 2),
            round(angle, 2), *motion(old, gray, region), int((diff[66:318, 118:401] > 25).sum()),
            int((gray > 232).sum()), int((gray < 29).sum()), round(detail, 2)), gray


def read(folder, n, wait):
    path = folder / f'{n}.png'
    while not path.is_file():
        if not wait:
            raise FileNotFoundError(path)
        time.sleep(1)
    frame = cv2.imread(str(path))
    if frame is None or frame.shape != (HEIGHT, WIDTH, 3):
        raise ValueError(f'Expected a 640 x 360 image at {path}')
    return frame


def main():
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('folder', type=Path)
    args.add_argument('output', type=Path)
    args.add_argument('--stop', type=int, default=41936)
    args.add_argument('--wait', action='store_true')
    opts = args.parse_args()
    start = 0
    if opts.output.exists() and opts.output.stat().st_size:
        with opts.output.open(newline='') as f:
            rows = csv.reader(f)
            if tuple(next(rows)) != HEADER:
                raise ValueError('Unexpected columns')
            for row in rows:
                if len(row) != len(HEADER) or int(row[0]) != start:
                    raise ValueError(f'Broken sequence at {start}')
                start += 1
    old = None
    if start:
        old = cv2.cvtColor(read(opts.folder, start-1, opts.wait), cv2.COLOR_BGR2GRAY)
    with opts.output.open('a', newline='') as f:
        writer = csv.writer(f)
        if f.tell() == 0:
            writer.writerow(HEADER)
        for n in range(start, opts.stop):
            row, old = analyze(read(opts.folder, n, opts.wait), old)
            writer.writerow((n, *row))
            if n % 30 == 0:
                f.flush()


if __name__ == '__main__':
    main()
