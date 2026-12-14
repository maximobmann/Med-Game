"""Build a portable Helix preview that can be opened directly in a browser."""
from base64 import b64encode
from pathlib import Path

root = Path(__file__).resolve().parent


def embed(name, mime):
    data = b64encode((root / name).read_bytes()).decode("ascii")
    return f"data:{mime};base64,{data}"


def export():
    html = (root / "index.html").read_text()
    css = (root / "style.css").read_text()
    for font in ("dm.woff2",):
        css = css.replace(font, embed(font, "font/woff2"))
    for sprite in ("studies.webp", "specimens.webp"):
        css = css.replace(sprite, embed(sprite, "image/webp"))
    license_text = "\n".join((root / f).read_text() for f in ("FONT-LICENSE.txt",))
    html = html.replace('<link rel="stylesheet" href="style.css">',
                        f"<!--\n{license_text}\n-->\n<style>{css}</style>")
    for name in ("demo.js", "helix.js", "ui.js"):
        script = (root / name).read_text()
        html = html.replace(f'<script src="{name}"></script>', f"<script>{script}</script>")
    path = root / "previews" / "Helix.html"
    path.parent.mkdir(exist_ok=True)
    path.write_text(html)


if __name__ == "__main__":
    export()
