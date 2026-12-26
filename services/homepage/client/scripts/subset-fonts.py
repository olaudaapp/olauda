"""Builds the web fonts in public/fonts and their @font-face rules.

Each family is cut to the weights, OpenType features and characters the
homepage uses, then split by unicode-range. The Latin file covers English,
Spanish, French, German, Turkish and every punctuation mark, arrow and math
glyph shown on the site so a regular visit fetches only one file per family;
the rest follows in rarely needed fallback subsets. The originals stay in
font-sources/ so this can run again after a font update.

Needs Python 3.10+ with fonttools and brotli: pip install fonttools brotli
Run from services/homepage/client/: python scripts/subset-fonts.py
"""

from __future__ import annotations

import io
from dataclasses import dataclass
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

CLIENT_DIR = Path(__file__).resolve().parent.parent
SOURCE_DIR = CLIENT_DIR / "font-sources"
OUTPUT_DIR = CLIENT_DIR / "public" / "fonts"
CSS_FILE = CLIENT_DIR / "app" / "assets" / "css" / "fonts.css"

Ranges = list[tuple[int, int]]

# Basic Latin, Latin-1 and the extra letters and punctuation/math/shortcut
# glyphs used across the homepage (en, es, fr, de, tr) so a normal visit never
# fetches a second file.
LATIN: Ranges = [
    (0x0020, 0x007E),
    (0x00A0, 0x00FF),
    (0x011E, 0x011F),  # Ğ ğ (Turkish)
    (0x0130, 0x0131),  # İ ı (Turkish)
    (0x0152, 0x0153),  # Œ œ (French)
    (0x015E, 0x015F),  # Ş ş (Turkish)
    (0x0178, 0x0178),  # Ÿ (French)
    (0x03B1, 0x03B2),  # α β (physics/math cards)
    (0x1E9E, 0x1E9E),  # ẞ (German)
    (0x2000, 0x206F),  # General punctuation (quotes, dashes, ellipsis, spaces)
    (0x2081, 0x2082),  # ₁ ₂ (subscripts)
    (0x20AC, 0x20AC),  # €
    (0x20BA, 0x20BA),  # ₺
    (0x2122, 0x2122),  # ™
    (0x2190, 0x2193),  # ← ↑ → ↓
    (0x2212, 0x2212),  # −
    (0x2318, 0x2318),  # ⌘
    (0xFEFF, 0xFEFF),
    (0xFFFD, 0xFFFD),
]
LATIN_EXT: Ranges = [
    (0x0100, 0x02FF),
    (0x0300, 0x036F),
    (0x1E00, 0x1EFF),
    (0x20A0, 0x20CF),
    (0x2C60, 0x2C7F),
    (0xA720, 0xA7FF),
    (0xAB30, 0xAB6F),
]

SUBSETS: list[tuple[str, Ranges]] = [
    ("Latin", LATIN),
    ("LatinExt", LATIN_EXT),
]

# Only what browsers apply by default, plus tnum/cv11 used by `.tabular`.
DEFAULT_FEATURES = ["kern", "mark", "mkmk", "ccmp", "locl", "liga", "calt", "rvrn"]

REQUIRED_TEXT = (
    "".join(chr(c) for c in range(0x20, 0x7F))
    + "ÀÂÆÇÈÉÊËÎÏÔŒÙÛÜŸàâæçèéêëîïôœùûüÿ"  # French
    + "ÁÉÍÑÓÚÜáéíñóúü¡¿"  # Spanish
    + "ÄÖÜẞäöüß"  # German
    + "ÇĞİÖŞÜçğıöşü"  # Turkish
    + "§·×„“”‚‘’«»‹›–—…€₺→\u00a0\u202f"
)


@dataclass(frozen=True)
class FontBuild:
    source: str
    family: str
    style: str
    file_prefix: str
    weight: tuple[int, int] | int
    features: list[str]
    subsets: list[tuple[str, Ranges]]


BUILDS = [
    FontBuild(
        source="InterVariable.woff2",
        family="Inter Variable",
        style="normal",
        file_prefix="Inter",
        # Homepage body/UI uses 400, 500, 600 and 700; clamping removes unused
        # Thin/ExtraLight/Black masters.
        weight=(400, 700),
        features=[*DEFAULT_FEATURES, "tnum", "cv11"],
        subsets=SUBSETS,
    ),
]


def instantiate(build: FontBuild) -> bytes:
    font = TTFont(SOURCE_DIR / build.source)
    axes = {axis.axisTag for axis in font["fvar"].axes}
    limits: dict[str, object] = {tag: None for tag in axes if tag != "wght"}
    limits["wght"] = build.weight
    instancer.instantiateVariableFont(font, limits, inplace=True)
    font.flavor = None
    buffer = io.BytesIO()
    font.save(buffer)
    return buffer.getvalue()


def in_ranges(codepoint: int, ranges: Ranges) -> bool:
    return any(start <= codepoint <= end for start, end in ranges)


def split_codepoints(
    codepoints: set[int], subsets: list[tuple[str, Ranges]]
) -> list[tuple[str, list[int]]]:
    remaining = set(codepoints)
    split = []
    for name, ranges in subsets:
        claimed = sorted(c for c in remaining if in_ranges(c, ranges))
        remaining.difference_update(claimed)
        if claimed:
            split.append((name, claimed))
    return split


def unicode_range(codepoints: list[int]) -> str:
    runs: Ranges = []
    for codepoint in codepoints:
        if runs and runs[-1][1] == codepoint - 1:
            runs[-1] = (runs[-1][0], codepoint)
        else:
            runs.append((codepoint, codepoint))
    return ", ".join(
        f"U+{start:X}" if start == end else f"U+{start:X}-{end:X}"
        for start, end in runs
    )


def write_subset(
    instance: bytes, build: FontBuild, codepoints: list[int], path: Path
) -> None:
    font = TTFont(io.BytesIO(instance))
    options = subset.Options()
    options.layout_features = build.features
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=codepoints)
    subsetter.subset(font)
    font.flavor = "woff2"
    font.save(path)


def font_face(build: FontBuild, file_name: str, codepoints: list[int]) -> str:
    weight = (
        f"{build.weight[0]} {build.weight[1]}"
        if isinstance(build.weight, tuple)
        else str(build.weight)
    )
    lines = [
        "@font-face {",
        f"  font-family: '{build.family}';",
        f"  src: url('/fonts/{file_name}') format('woff2');",
        f"  font-weight: {weight};",
        f"  font-style: {build.style};",
        "  font-display: swap;",
        f"  unicode-range: {unicode_range(codepoints)};",
        "}",
    ]
    return "\n".join(lines)


def report_missing(build: FontBuild, available: set[int]) -> None:
    missing = sorted({c for c in map(ord, REQUIRED_TEXT) if c not in available})
    if missing:
        listed = " ".join(f"{chr(c)} (U+{c:04X})" for c in missing)
        print(f"  note: {build.source} has no {listed}")


def main() -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    for stale in OUTPUT_DIR.glob("*.woff2"):
        stale.unlink()

    faces = []
    for build in BUILDS:
        instance = instantiate(build)
        available = set(TTFont(io.BytesIO(instance)).getBestCmap())
        report_missing(build, available)
        split = split_codepoints(available, build.subsets)

        for name, codepoints in split:
            file_name = f"{build.file_prefix}-{name}.woff2"
            path = OUTPUT_DIR / file_name
            write_subset(instance, build, codepoints, path)
            faces.append(font_face(build, file_name, codepoints))
            size = path.stat().st_size / 1024
            print(f"{file_name:24} {len(codepoints):5} chars {size:7.1f} KB")

    header = (
        "/* Generated by scripts/subset-fonts.py; edit that script, not this"
        " file. */"
    )
    CSS_FILE.write_text(header + "\n\n" + "\n\n".join(faces) + "\n", newline="\n")


if __name__ == "__main__":
    main()
