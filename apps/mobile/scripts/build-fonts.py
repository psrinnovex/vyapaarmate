"""Makes the app's static fonts (React Native can't use variable or woff fonts).

  python3 scripts/build-fonts.py [--indic DIR]

Latin and Instrument Sans come from the website's variable fonts (app/fonts). The signboard
scripts (Telugu, Kannada, Devanagari) come from the full Anek variable fonts in Google Fonts
(OFL), because app/fonts only has the few letters the demo shop names use; a phone has to show
any shop's name. Pass --indic with a folder holding AnekTelugu.ttf, AnekKannada.ttf and
AnekDevanagari.ttf, or the script downloads them from github.com/google/fonts.

Every instance gets its own family and PostScript name (the name the app loads it under), so iOS
can register them side by side. Output: assets/fonts/*.ttf plus the OFL licence files.
"""

import argparse
import pathlib
import shutil
import tempfile
import urllib.request

from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

APP = pathlib.Path(__file__).resolve().parent.parent
WEB_FONTS = APP.parent.parent / "app" / "fonts"
OUT = APP / "assets" / "fonts"

LATIN = WEB_FONTS / "AnekLatin-var.woff"
INSTRUMENT = WEB_FONTS / "InstrumentSans-var.woff"
GOOGLE = "https://raw.githubusercontent.com/google/fonts/main/ofl"
INDIC = {
    "AnekTelugu": "anektelugu/AnekTelugu%5Bwdth%2Cwght%5D.ttf",
    "AnekKannada": "anekkannada/AnekKannada%5Bwdth%2Cwght%5D.ttf",
    "AnekDevanagari": "anekdevanagari/AnekDevanagari%5Bwdth%2Cwght%5D.ttf",
}

# name -> (source, axes). Names are the font family names the app uses (src/ui/theme.ts).
STATIC = {
    # Headlines as app/vm.css .d draws them (the boards measure at width 108, weight 760).
    "AnekHeadline": (LATIN, {"wdth": 108, "wght": 760}),
    # English names on signboards (.board .en).
    "AnekSign": (LATIN, {"wdth": 114, "wght": 700}),
    # Counter numbers as app/vm.css .num draws them.
    "AnekCounter": (LATIN, {"wdth": 82, "wght": 650}),
    "AnekLabel": (LATIN, {"wdth": 100, "wght": 600}),
    "AnekBody": (LATIN, {"wdth": 100, "wght": 500}),
    "Instrument400": (INSTRUMENT, {"wdth": 100, "wght": 400}),
    "Instrument500": (INSTRUMENT, {"wdth": 100, "wght": 500}),
    "Instrument600": (INSTRUMENT, {"wdth": 100, "wght": 600}),
    "Instrument700": (INSTRUMENT, {"wdth": 100, "wght": 700}),
}


def rename(font: TTFont, name: str):
    table = font["name"]
    for record in list(table.names):
        if record.nameID in (1, 2, 3, 4, 6, 16, 17, 21, 22, 25):
            table.removeNames(nameID=record.nameID)
    for platform in ((3, 1, 0x409), (1, 0, 0)):
        table.setName(name, 1, *platform)
        table.setName("Regular", 2, *platform)
        table.setName(f"{name};VyapaarMate app instance", 3, *platform)
        table.setName(name, 4, *platform)
        table.setName(name, 6, *platform)
    os2 = font["OS/2"]
    os2.fsSelection = (os2.fsSelection & ~0b1100001) | 0b1000000  # Regular, not bold or italic
    font["head"].macStyle = 0
    for table_tag in ("STAT",):
        if table_tag in font:
            del font[table_tag]


def instance(source: pathlib.Path, axes: dict, name: str):
    font = TTFont(source)
    font.flavor = None  # woff -> plain TrueType
    if "fvar" in font:
        present = {a.axisTag for a in font["fvar"].axes}
        font = instantiateVariableFont(font, {k: v for k, v in axes.items() if k in present}, updateFontNames=False)
    rename(font, name)
    target = OUT / f"{name}.ttf"
    font.save(target)
    return target


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--indic", type=pathlib.Path, help="folder with the full Anek Telugu, Kannada and Devanagari variable fonts")
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)

    for name, (source, axes) in STATIC.items():
        print("made", instance(source, axes, name).name)

    with tempfile.TemporaryDirectory() as tmp:
        folder = args.indic or pathlib.Path(tmp)
        for name, path in INDIC.items():
            source = folder / f"{name}.ttf"
            if not source.exists():
                urllib.request.urlretrieve(f"{GOOGLE}/{path}", source)
            print("made", instance(source, {"wdth": 100, "wght": 700}, name).name)
        licence = folder / "OFL-indic.txt"
        if not licence.exists():
            urllib.request.urlretrieve(f"{GOOGLE}/anektelugu/OFL.txt", licence)
        shutil.copy(licence, OUT / "AnekIndic-OFL.txt")

    shutil.copy(WEB_FONTS / "Anek-OFL.txt", OUT / "Anek-OFL.txt")
    shutil.copy(WEB_FONTS / "InstrumentSans-OFL.txt", OUT / "InstrumentSans-OFL.txt")


if __name__ == "__main__":
    main()
