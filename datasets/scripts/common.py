"""Shared helpers: deterministic random streams, CSV writing and hashing."""
import csv
import hashlib
import random
from pathlib import Path

from config import SEED


def stream(name):
    """Independent, version-stable random stream derived from the fixed seed."""
    return random.Random(f"{SEED}/{name}")


def shuffled(items, rng):
    """Fisher-Yates shuffle that only uses rng.random(), so it is stable across Python versions."""
    a = list(items)
    for i in range(len(a) - 1, 0, -1):
        j = int(rng.random() * (i + 1))
        a[i], a[j] = a[j], a[i]
    return a


def write_csv(path, header, rows):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", newline="", encoding="utf-8") as fh:
        writer = csv.writer(fh, lineterminator="\n")
        writer.writerow(header)
        for row in rows:
            writer.writerow(["" if v is None else v for v in row])


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def tf(value):
    return "true" if value else "false"
