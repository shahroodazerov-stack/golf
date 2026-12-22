"""Pack Poly Haven "pure sky" HDRIs into the panoramas used by src/render/sky.js.

    python skies.py hdr ../golf/public/assets

Use the 8k "puresky" files for the four skies with clouds and 4k for the
other two, saved without the suffix. The land in them was painted out in
streaks near the horizon, so those rows are blurred along the horizon.

Each panorama is rolled to put its sun in the middle column, scaled to a
common diffuse irradiance and stored as sRGB(L/(1+L)). The disc itself is
drawn by the game at its own bearing, so its few pixels are replaced with
the surrounding aureole. Rows run from the zenith to 5.625 degrees below
the horizon.
"""
import json, os, sys
import cv2
import numpy as np

TARGET = 1.15          # horizontal irradiance of the dome without the disc
SOURCES = {            # name: (file, saturation, gain on RGB)
    'clear':  ('syferfontein_18d_clear', .80, (1.02, 1.0, .97)),
    'puffs':  ('rustig_koppie', .74, (1.0, 1.035, .97)),
    'marine': ('table_mountain_1', .82, (.99, 1.02, .97)),
    'broken': ('table_mountain_2', .80, (1.0, 1.01, .97)),
    'cirrus': ('hilly_terrain_01', .92, (1.02, .98, 1.02)),
    'haze':   ('qwantani_late_afternoon', 1.0, (1.0, 1.0, 1.0)),
}

WIDTH = {'clear': 4096, 'haze': 4096}   # the rest hold clouds

def main(source, out, quality=97):
    table = {}
    for name, (file, saturation, gain) in SOURCES.items():
        im = cv2.imread(f'{source}/{file}.hdr', cv2.IMREAD_UNCHANGED)[:, :, ::-1].astype(np.float32)
        h, w, _ = im.shape
        width = WIDTH.get(name, 6144)
        lum = im @ np.float32([.2126, .7152, .0722])
        soft = cv2.GaussianBlur(lum, (0, 0), w / 512)
        y, x = np.unravel_index(soft[:h // 2].argmax(), (h // 2, w))
        elevation = 90 - (y + .5) * 180 / h
        im = np.roll(im, w // 2 - x, axis=1)
        im = im[:h // 2 + h // 32]
        rows = im.shape[0]
        el = np.radians(90 - (np.arange(rows) + .5) * 180 / h)[:, None]
        az = ((np.arange(w) + .5) / w - .5)[None] * 2 * np.pi
        se = np.radians(elevation)
        cos = np.sin(el) * np.sin(se) + np.cos(el) * np.cos(se) * np.cos(az)
        angle = np.degrees(np.arccos(np.clip(cos, -1, 1)))
        # Aureole colour on a ring just outside the glare of the disc.
        ring = (angle > 2.2) & (angle < 3.2)
        edge = im[ring].mean(0)
        t = np.clip((2.6 - angle) / 1.4, 0, 1)[..., None]
        t = t * t * (3 - 2 * t)
        # The aureole keeps rising toward the disc as light scatters forward.
        rise = (2.7 / np.clip(angle, .35, 2.7)) ** 1.15
        im = im * (1 - t) + edge * rise[..., None] * t
        low = np.degrees(el[:, 0])
        for row in np.where(low < 4.6)[0]:
            t = np.clip((4.6 - low[row]) / 3.6, 0, 1)
            reach = max(1, int(w * .045 * t * t))
            pad = np.concatenate([im[row, -3 * reach:], im[row], im[row, :3 * reach]])
            for _ in range(3):
                pad = cv2.blur(pad[None], (2 * reach // 2 * 2 + 1, 1))[0]
            im[row] = pad[3 * reach:3 * reach + w]
        lum = im @ np.float32([.2126, .7152, .0722])
        im = np.maximum(0, lum[..., None] + saturation * (im - lum[..., None])) * np.float32(gain)
        sky = el[:, 0] > 0
        weight = np.sin(el) * np.cos(el) * (np.pi / h) * (2 * np.pi / w)
        lum = im @ np.float32([.2126, .7152, .0722])
        E = (lum * weight)[sky].sum()
        im *= TARGET / E
        im = np.minimum(im, 60)
        if w != width:
            im = cv2.resize(im, (width, rows * width // w), interpolation=cv2.INTER_AREA)
        e = im / (1 + im)
        s = np.where(e <= .0031308, e * 12.92, 1.055 * np.maximum(e, 1e-8) ** (1 / 2.4) - .055)
        rng = np.random.default_rng(7)
        s8 = np.clip(s * 255 + rng.random(s.shape[:2])[..., None] - .5 + .5, 0, 255).astype(np.uint8)
        path = f'{out}/sky-{name}.webp'
        cv2.imwrite(path, s8[:, :, ::-1], [cv2.IMWRITE_WEBP_QUALITY, quality])
        level = np.interp(np.linspace(0, 1, len(im)), np.linspace(0, 1, rows), el[:, 0])
        horizon = im[(level > .01) & (level < .05)].reshape(-1, 3).mean(0)
        table[name] = {'elevation': round(float(elevation), 2), 'horizon': [round(float(v), 4) for v in horizon]}
        print(name, table[name], os.path.getsize(path) // 1024, 'KB', s8.shape)
    json.dump(table, open(f'{out}/skies.json', 'w'), indent=1)

if __name__ == '__main__':
    main(*sys.argv[1:3])
