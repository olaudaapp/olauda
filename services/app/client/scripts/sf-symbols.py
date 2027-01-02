"""Sizes the symbols in src/assets/sfSymbols.json as iOS does.

A symbol is a letter of SF Pro: at one font size some are larger than others,
an X much smaller than a folder. So every path is brought to the size and height
its glyph has in the font, where the 100 units of the box are one em. An icon of
20px then looks like the system's symbol at a font size of 20.

Run after adding a symbol, with its path at any size and its code point below
(copy the symbol in Apple's SF Symbols app). Running it again changes nothing.

Needs Python 3.10+ with fonttools, and SF Pro as store/apple/SF-Pro.ttf, which
Apple's license keeps out of the repository.
Run from services/app/client: python scripts/sf-symbols.py
"""

from __future__ import annotations

import json
from pathlib import Path

from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.svgLib.path import parse_path
from fontTools.ttLib import TTFont

APP_DIR = Path(__file__).resolve().parent.parent
PATHS_FILE = APP_DIR / "src" / "assets" / "sfSymbols.json"
FONT_FILE = APP_DIR / "store" / "apple" / "SF-Pro.ttf"

BOX = 100
# As iosIcons.ts draws them: outlined symbols get a stroke on top of their path.
STROKE = 2

GLYPHS = {
    "archivebox": 0x10022D,
    "arrow.clockwise": 0x100148,
    "arrow.counterclockwise": 0x100149,
    "arrow.down": 0x100129,
    "arrow.down.to.line": 0x100140,
    "arrow.left.arrow.right": 0x10012D,
    "arrow.up": 0x100128,
    "arrow.up.arrow.down": 0x10012C,
    "arrow.up.right": 0x10012F,
    "arrow.up.to.line": 0x10013F,
    "arrow.uturn.backward": 0x10013C,
    "arrow.uturn.forward": 0x10013D,
    "book.pages": 0x10173E,
    "book.pages.fill": 0x10173F,
    "books.vertical": 0x100B12,
    "building.2": 0x100752,
    "calendar": 0x100249,
    "calendar.badge.clock": 0x1009DE,
    "calendar.badge.plus": 0x10024A,
    "camera": 0x10031E,
    "chart.bar.fill": 0x10043F,
    "chart.line.uptrend.xyaxis": 0x100441,
    "chart.pie": 0x100440,
    "checklist": 0x100DFE,
    "checkmark": 0x100185,
    "checkmark.circle": 0x100062,
    "checkmark.shield": 0x10079B,
    "chevron.down": 0x100188,
    "chevron.left": 0x100189,
    "chevron.right": 0x10018A,
    "chevron.up.chevron.down": 0x10018F,
    "circle.lefthalf.filled": 0x100002,
    "clock": 0x10042B,
    "cpu": 0x100AE5,
    "desktopcomputer": 0x100657,
    "document.badge.arrow.up": 0x101661,
    "document.on.document": 0x100241,
    "document.viewfinder": 0x1003BE,
    "door.left.hand.open": 0x1013DC,
    "ellipsis": 0x100360,
    "envelope": 0x100355,
    "equal": 0x100180,
    "eraser": 0x101740,
    "exclamationmark.circle": 0x10005E,
    "exclamationmark.shield": 0x10079F,
    "exclamationmark.shield.fill": 0x1007A0,
    "exclamationmark.triangle": 0x1001FE,
    "externaldrive": 0x100902,
    "externaldrive.fill": 0x100903,
    "eye": 0x1002ED,
    "eye.slash": 0x1002EF,
    "faceid": 0x1003BD,
    "flag": 0x1002C9,
    "gearshape": 0x1008CB,
    "globe": 0x1001AA,
    "graduationcap": 0x100AD3,
    "icloud.slash": 0x10030F,
    "info.circle": 0x100174,
    "iphone": 0x1007DC,
    "key": 0x1007D5,
    "laptopcomputer": 0x1007DB,
    "lifepreserver": 0x100866,
    "line.3.horizontal.decrease": 0x100713,
    "line.3.horizontal.decrease.circle": 0x100308,
    "link": 0x100263,
    "lock.fill": 0x1003A1,
    "macbook.and.iphone": 0x100B29,
    "magnifyingglass": 0x1002AB,
    "mappin": 0x1003AA,
    "megaphone": 0x100B32,
    "microphone.slash": 0x1002B2,
    "minus": 0x10017D,
    "minus.magnifyingglass": 0x1002AD,
    "moon": 0x1001B9,
    "nosign": 0x10037C,
    "paperclip": 0x100262,
    "pencil": 0x10020A,
    "person": 0x100269,
    "person.2": 0x10026B,
    "person.2.fill": 0x10026C,
    "person.badge.key": 0x1013FA,
    "person.badge.minus": 0x100717,
    "person.badge.plus": 0x100715,
    "person.crop.circle": 0x10026D,
    "person.crop.circle.badge.xmark": 0x100275,
    "person.text.rectangle": 0x100FD2,
    "person.text.rectangle.fill": 0x100FD3,
    "photo": 0x1003C5,
    "photo.badge.plus": 0x1010CF,
    "pin.fill": 0x1003A7,
    "pin.slash": 0x1003A8,
    "plus": 0x10017C,
    "plus.bubble": 0x100336,
    "plus.magnifyingglass": 0x1002AC,
    "puzzlepiece.extension": 0x10096D,
    "rectangle.portrait.and.arrow.right": 0x100EF5,
    "scroll": 0x10090F,
    "scroll.fill": 0x100910,
    "server.rack": 0x100AAC,
    "shield": 0x100666,
    "shield.slash": 0x1007A1,
    "sidebar.left": 0x1003DA,
    "square.3.layers.3d": 0x100BF0,
    "square.and.arrow.up": 0x100202,
    "square.and.pencil": 0x10020E,
    "square.grid.2x2": 0x1001F7,
    "square.stack.3d.up.fill": 0x10041F,
    "star": 0x1002C2,
    "sun.max": 0x1001AD,
    "tablecells": 0x1003E3,
    "text.document": 0x10023F,
    "touchid": 0x1007D2,
    "translate": 0x100B99,
    "trash": 0x100211,
    "wifi": 0x100647,
    "wifi.slash": 0x100648,
    "xmark": 0x100184,
    "xmark.circle": 0x100050,
    "xmark.shield": 0x10079D,
}

# Drawn for the app. They take the size of the symbol they stand in for.
STAND_INS = {
    "calendar.tab.fill": "calendar",
    "house.tab.fill": "square.3.layers.3d",
}


def path_bounds(path: str) -> tuple[float, float, float, float]:
    pen = BoundsPen(None)
    parse_path(path, pen)
    return pen.bounds


def move(path: str, scale: float, dx: float, dy: float) -> str:
    def number(value: float) -> str:
        return f"{value:.2f}".rstrip("0").rstrip(".")

    pen = SVGPathPen(None, ntos=number)
    parse_path(path, TransformPen(pen, (scale, 0, 0, scale, dx, dy)))
    return pen.getCommands()


def main() -> None:
    paths: dict[str, str] = json.loads(PATHS_FILE.read_text("utf-8"))
    font = TTFont(FONT_FILE, lazy=True)
    em = font["head"].unitsPerEm
    cap_middle = font["OS/2"].sCapHeight / 2
    cmap = font.getBestCmap()
    glyphs = font.getGlyphSet(location={"wght": 400})

    for name, path in paths.items():
        pen = BoundsPen(glyphs)
        glyphs[cmap[GLYPHS[STAND_INS.get(name, name)]]].draw(pen)
        left, bottom, right, top = pen.bounds
        x0, y0, x1, y1 = path_bounds(path)

        # By the longer side, which rounding and small differences in the
        # drawing matter least for.
        length = max(right - left, top - bottom) / em * BOX
        stroke = 0 if name.endswith(".fill") else STROKE
        scale = (length - stroke) / max(x1 - x0, y1 - y0)
        # The system centers symbols on the middle of a capital letter.
        rise = ((top + bottom) / 2 - cap_middle) / em * BOX
        dx = BOX / 2 - scale * (x0 + x1) / 2
        dy = BOX / 2 - rise - scale * (y0 + y1) / 2
        # Already in place but for the rounding, which would creep.
        if max(abs(scale - 1) * BOX, abs(dx), abs(dy)) > 0.1:
            paths[name] = move(path, scale, dx, dy)

    text = json.dumps(paths, indent=2, ensure_ascii=False) + "\n"
    PATHS_FILE.write_text(text, "utf-8")


if __name__ == "__main__":
    main()
