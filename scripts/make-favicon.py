"""Writes favicon.ico: a navy rounded tile with a white K (stdlib only)."""
import struct
import zlib
from pathlib import Path

NAVY = (31, 58, 95, 255)
WHITE = (255, 255, 255, 255)
CRIMSON = (201, 42, 42, 255)
CLEAR = (0, 0, 0, 0)


def tile(n):
    r = n * 0.2
    px = []
    for y in range(n):
        row = []
        for x in range(n):
            cx = min(max(x + 0.5, r), n - r)
            cy = min(max(y + 0.5, r), n - r)
            inside = (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r
            row.append(NAVY if inside else CLEAR)
        px.append(row)
    s = n / 32
    for y in range(n):
        for x in range(n):
            u, v = (x + 0.5) / s, (y + 0.5) / s
            if not 7 <= v <= 25:
                continue
            arm = abs(v - 16)
            if 9 <= u <= 13:
                px[y][x] = WHITE
            elif 12 + arm * 0.95 - 2.2 <= u <= 12 + arm * 0.95 + 2.2 and u <= 24:
                px[y][x] = WHITE
    for y in range(int(26 * s), int(28 * s)):
        for x in range(int(9 * s), int(24 * s)):
            px[y][x] = CRIMSON
    return px


def png(px):
    n = len(px)
    raw = b"".join(b"\x00" + bytes(c for p in row for c in p) for row in px)

    def chunk(kind, data):
        body = kind + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body) & 0xFFFFFFFF)

    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", n, n, 8, 6, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))


def ico(sizes):
    images = [png(tile(n)) for n in sizes]
    out = struct.pack("<HHH", 0, 1, len(images))
    offset = 6 + 16 * len(images)
    for n, data in zip(sizes, images):
        out += struct.pack("<BBBBHHII", n % 256, n % 256, 0, 0, 1, 32, len(data), offset)
        offset += len(data)
    return out + b"".join(images)


if __name__ == "__main__":
    Path(__file__).resolve().parent.parent.joinpath("favicon.ico").write_bytes(ico([16, 32, 48]))
