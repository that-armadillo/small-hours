"""Draws the Small Hours app icon as 32x32 pixel art and writes PNG sizes plus an SVG favicon to public/.
Run: python3 scripts/make-icons.py  (no dependencies)."""
import math, os, struct, zlib

N = 32
def hexrgb(h): return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
def mix(a, b, t): return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))

TOP, MID, LOW = hexrgb('#1b1a2e'), hexrgb('#3a2f62'), hexrgb('#7a4f6e')
px = [[None] * N for _ in range(N)]
for y in range(N):
    t = y / (N - 1)
    c = mix(TOP, MID, t / 0.55) if t < 0.55 else mix(MID, LOW, (t - 0.55) / 0.45)
    for x in range(N): px[y][x] = c
for x, y in [(6, 6), (11, 3), (26, 4), (4, 13), (15, 8), (28, 15)]:
    px[y][x] = hexrgb('#e8e6ff')
moon = hexrgb('#f6d39a')
for y in range(N):
    for x in range(N):
        if math.hypot(x - 21.5, y - 10.5) <= 4.6: px[y][x] = moon
# Back hills, then the near ground, each a gentle curve.
for x in range(N):
    back = round(21 - 3 * math.sin((x + 3) / 5.5))
    near = round(25 - 1.5 * math.sin((x - 4) / 6))
    for y in range(back, N): px[y][x] = hexrgb('#4b3f66')
    for y in range(near, N): px[y][x] = hexrgb('#2f4a45')
# A path winding toward the moon.
for x, y in [(9, 31), (10, 30), (11, 29), (12, 29), (13, 28), (14, 28), (15, 27), (16, 27), (17, 26), (16, 25)]:
    px[y][x] = hexrgb('#c9a77a')
# The traveler: head, cloak, satchel.
for x, y, c in [(15, 19, '#f3ece0'), (16, 19, '#f3ece0'), (15, 20, '#f3ece0'), (16, 20, '#f3ece0'),
                (14, 21, '#f2b880'), (15, 21, '#f2b880'), (16, 21, '#f2b880'), (17, 21, '#f2b880'),
                (14, 22, '#f2b880'), (15, 22, '#f2b880'), (16, 22, '#f2b880'), (17, 22, '#8a5a3c'),
                (15, 23, '#f2b880'), (16, 23, '#f2b880'), (15, 24, '#5a3d2b'), (16, 24, '#5a3d2b')]:
    px[y][x] = hexrgb(c)

def png(size, path):
    rows = b''.join(b'\x00' + bytes(v for x in range(size) for v in px[y * N // size][x * N // size]) for y in range(size))
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    data = b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(rows, 9)) + chunk(b'IEND', b'')
    open(path, 'wb').write(data)

out = os.path.join(os.path.dirname(__file__), '..', 'public')
for size, name in [(512, 'icon-512.png'), (192, 'icon-192.png'), (180, 'apple-touch-icon.png')]:
    png(size, os.path.join(out, name))
# One rect per horizontal run of a colour keeps the favicon small.
rects = ''
for y in range(N):
    x = 0
    while x < N:
        end = x
        while end + 1 < N and px[y][end + 1] == px[y][x]: end += 1
        rects += f'<rect x="{x}" y="{y}" width="{end - x + 1}" height="1" fill="#{"%02x%02x%02x" % px[y][x]}"/>'
        x = end + 1
open(os.path.join(out, 'icon.svg'), 'w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {N} {N}" shape-rendering="crispEdges">{rects}</svg>\n')
