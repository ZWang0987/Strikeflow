"""Combine the editable dist/ tree into one offline file using Python 3.
Run 'python build.py' after editing. The normal game does not require Python.
"""
from base64 import b64encode
from html import escape
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "dist"
OUTPUT = ROOT / "Play-Strikeflow.html"


def read(name):
    return (SRC / name).read_text(encoding="utf-8")


def data_url(name):
    file = SRC / name
    mime = {".png": "image/png", ".svg": "image/svg+xml", ".ttf": "font/ttf"}[file.suffix]
    return "data:" + mime + ";base64," + b64encode(file.read_bytes()).decode("ascii")


def styles(match):
    """Inline font assets. All screen sizes share the same stadium texture."""
    def asset(token):
        name = token.group(1).strip("'\"")
        if name == "arena.png":
            return "var(--arena-image)"
        return 'url("' + data_url(name) + '")'
    css = re.sub(r"url\(([^)]+)\)", asset, read(match.group(1)))
    return "<style>\n" + css + "\n</style>"


def script(match):
    """Preserve the script order and avoid HTML end tags inside JS strings."""
    js = read(match.group(1))
    js = re.sub(r"""(['"])arena\.png\1""", """document.querySelector('link[as="image"]').href""", js)
    js = js.replace("</script", "<\\/script")
    return "<script>\n" + js + "\n</script>"


def build():
    html = read("index.html")
    html = re.sub(r'<link rel="stylesheet" href="([^"]+)"\s*/?>', styles, html)
    html = re.sub(r'<script src="([^"]+)"\s*></script>', script, html)
    for name in ("icon.svg", "logo.svg", "arena.png"):
        html = html.replace('"' + name + '"', '"' + data_url(name) + '"')
    # Derive the CSS image from the existing preload tag rather than embedding
    # the stadium three times. Include the font license even if copied alone.
    art = """<script>
    const stadiumArtwork = document.querySelector('link[as="image"]').href;
    // Substitute a literal URL. A full-resolution PNG can be too large for
    // the browser's custom-property storage even when the image is valid.
    for (const sheet of document.querySelectorAll('style')) {
      if (sheet.textContent.includes('var(--arena-image)')) {
        sheet.textContent=sheet.textContent.replaceAll('var(--arena-image)', 'url("'+stadiumArtwork+'")');
      }
    }
    </script>"""
    html = html.replace("</head>", art + "\n</head>")
    license_text = escape(read("barlow-license.txt"))
    html = html.replace("</body>", '<template id="font-license">' + license_text + "</template>\n</body>")
    if re.search(r'<(?:link|img|script)\b[^>]* (?:src|href)="(?!data:)', html):
        raise ValueError("An asset is still external. Update the inlining rules before shipping.")
    OUTPUT.write_text(html, encoding="utf-8")
    print("Built", OUTPUT.name, "from", SRC.name)


if __name__ == "__main__":
    build()
