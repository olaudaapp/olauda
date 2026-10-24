"""Builds the web fonts in src/assets/fonts and their @font-face rules.

Each family is cut to the weights and OpenType features the app uses, then
split by unicode-range. The first file covers regular text in English,
Spanish, French, German and Turkish, so those never fetch a second file; the
rest of each font follows in rarely needed files. The originals stay in
font-sources/ so this can run again after a font update.

Needs Python 3.10+ with fonttools and brotli: pip install fonttools brotli
Run from app/: python scripts/subset-fonts.py
"""

from __future__ import annotations

import io
from dataclasses import dataclass
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

APP_DIR = Path(__file__).resolve().parent.parent
SOURCE_DIR = APP_DIR / "font-sources"
OUTPUT_DIR = APP_DIR / "src" / "assets" / "fonts"
CSS_FILE = APP_DIR / "src" / "assets" / "css" / "fonts.css"

Ranges = list[tuple[int, int]]

# Basic Latin and Latin-1 cover English, Spanish, French and German except for
# the few letters added below; quotes, dashes and the narrow no-break space
# Intl uses in dates and numbers live in General Punctuation.
LATIN: Ranges = [
    (0x0020, 0x007E),
    (0x00A0, 0x00FF),
    (0x011E, 0x011F),  # Ğ ğ (Turkish)
    (0x0130, 0x0131),  # İ ı (Turkish)
    (0x0152, 0x0153),  # Œ œ (French)
    (0x015E, 0x015F),  # Ş ş (Turkish)
    (0x0178, 0x0178),  # Ÿ (French)
    (0x1E9E, 0x1E9E),  # ẞ (German)
    (0x2000, 0x206F),
    (0x20AC, 0x20AC),  # €
    (0x20BA, 0x20BA),  # ₺
    (0x2122, 0x2122),  # ™
    (0x2190, 0x2193),  # ← ↑ → ↓
    (0x2212, 0x2212),  # minus sign, which Intl uses for negative numbers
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
CYRILLIC: Ranges = [
    (0x0400, 0x052F),
    (0x1C80, 0x1C8F),
    (0x2DE0, 0x2DFF),
    (0xA640, 0xA69F),
]
GREEK: Ranges = [(0x0370, 0x03FF), (0x1F00, 0x1FFF)]

# Earlier subsets claim their characters first, so the files never overlap;
# None takes whatever the font has left.
SUBSETS: list[tuple[str, Ranges | None]] = [
    ("Latin", LATIN),
    ("LatinExt", LATIN_EXT),
    ("Cyrillic", CYRILLIC),
    ("Greek", GREEK),
    ("Symbols", None),
]

# Only what browsers apply by default, so text looks exactly as before.
DEFAULT_FEATURES = ["kern", "mark", "mkmk", "ccmp", "locl", "liga", "calt", "rvrn"]

# Letters the Latin file must hold for the five languages; a font that lacks
# one is reported, since that text would then fall back to another font.
REQUIRED_TEXT = (
    "".join(chr(c) for c in range(0x20, 0x7F))
    + "ÀÂÆÇÈÉÊËÎÏÔŒÙÛÜŸàâæçèéêëîïôœùûüÿ"  # French
    + "ÁÉÍÑÓÚÜáéíñóúü¡¿"  # Spanish
    + "ÄÖÜẞäöüß"  # German
    + "ÇĞİÖŞÜçğıöşü"  # Turkish
    + "„“”‚‘’«»‹›–—…€₺  "
)


@dataclass(frozen=True)
class FontBuild:
    source: str
    family: str
    style: str
    file_prefix: str
    # A (min, max) range keeps the weight axis; a number makes a static font.
    weight: tuple[int, int] | int
    features: list[str]
    subsets: list[tuple[str, Ranges | None]]
    # Characters to keep instead of subsets, for a one-word font.
    text: str | None = None


BUILDS = [
    FontBuild(
        source="InterVariable.woff2",
        family="Inter",
        style="normal",
        file_prefix="Inter",
        # 400 is the font's default master: below it a whole master's outlines
        # would ship for weights the app never uses.
        weight=(400, 900),
        features=[*DEFAULT_FEATURES, "tnum"],
        subsets=SUBSETS,
    ),
    FontBuild(
        source="InterVariable-Italic.woff2",
        family="Inter",
        style="italic",
        file_prefix="Inter-Italic",
        # Only the dashboard tagline (medium) and admin report reasons use
        # italics; other scripts fall back to the system italic.
        weight=500,
        features=["kern", "mark", "mkmk", "ccmp", "locl", "liga"],
        subsets=[("Latin", LATIN)],
    ),
    FontBuild(
        source="Satoshi-Variable.woff2",
        family="Satoshi",
        style="normal",
        file_prefix="Satoshi",
        # Headings are bold or semibold.
        weight=(600, 700),
        features=[*DEFAULT_FEATURES, "tnum"],
        subsets=SUBSETS,
    ),
    FontBuild(
        source="Satoshi-Variable.woff2",
        family="Satoshi Logo",
        style="normal",
        file_prefix="Satoshi-Logo",
        # The wordmark in the header and on the loading screen, small enough
        # to arrive before the app does.
        weight=700,
        features=["kern"],
        subsets=[("", None)],
        text="Olauda",
    ),
]


def instantiate(build: FontBuild) -> bytes:
    font = TTFont(SOURCE_DIR / build.source)
    axes = {axis.axisTag for axis in font["fvar"].axes}
    # Unlisted axes other than weight (Inter's optical size) are pinned to
    # their default: the app's text sizes sit at its default anyway.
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
    codepoints: set[int], subsets: list[tuple[str, Ranges | None]]
) -> list[tuple[str, list[int]]]:
    remaining = set(codepoints)
    split = []
    for name, ranges in subsets:
        claimed = sorted(
            c for c in remaining if ranges is None or in_ranges(c, ranges)
        )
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
        f"  src: url('@/assets/fonts/{file_name}') format('woff2');",
        f"  font-weight: {weight};",
        f"  font-style: {build.style};",
        "  font-display: swap;",
    ]
    if build.text is None:
        lines.append(f"  unicode-range: {unicode_range(codepoints)};")
    lines.append("}")
    return "\n".join(lines)


def report_missing(build: FontBuild, available: set[int]) -> None:
    missing = sorted({c for c in map(ord, REQUIRED_TEXT) if c not in available})
    if missing:
        listed = " ".join(f"{chr(c)} (U+{c:04X})" for c in missing)
        print(f"  note: {build.source} has no {listed}")


def main() -> None:
    for stale in OUTPUT_DIR.glob("*.woff2"):
        stale.unlink()
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    faces = []
    for build in BUILDS:
        instance = instantiate(build)
        available = set(TTFont(io.BytesIO(instance)).getBestCmap())
        if build.text is not None:
            split = [("", sorted({ord(c) for c in build.text}))]
        else:
            report_missing(build, available)
            split = split_codepoints(available, build.subsets)

        for name, codepoints in split:
            file_name = "-".join(filter(None, [build.file_prefix, name])) + ".woff2"
            path = OUTPUT_DIR / file_name
            write_subset(instance, build, codepoints, path)
            faces.append(font_face(build, file_name, codepoints))
            size = path.stat().st_size / 1024
            print(f"{file_name:28} {len(codepoints):5} chars {size:7.1f} KB")

    header = (
        "/* Generated by scripts/subset-fonts.py; edit that script, not this"
        " file. */"
    )
    CSS_FILE.write_text(header + "\n\n" + "\n\n".join(faces) + "\n", newline="\n")


if __name__ == "__main__":
    main()
