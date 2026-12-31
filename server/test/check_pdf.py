"""Inspect synthetic Chromium output in memory. No application or database access."""
import base64
import io
import json
import re
import sys

import pdfplumber
from pypdf import PdfReader


def compact(value):
    return re.sub(r"\s+", "", value).casefold()


data = json.load(sys.stdin)
raw = base64.b64decode(data["pdf"])
reader = PdfReader(io.BytesIO(raw), strict=True)
count = len(reader.pages)
assert count == (3 if data["length"] == "long" else 1), count
uris, fonts = set(), set()
pages = []
for page in reader.pages:
    assert abs(float(page.mediabox.width) - 595.28) < 1
    assert abs(float(page.mediabox.height) - 841.89) < 1
    text = compact(page.extract_text())
    assert text and "\ufffd" not in text
    pages.append(text)
    for ref in page.get("/Annots", []):
        action = ref.get_object()["/A"]
        assert action["/S"] == "/URI"
        uris.add(action["/URI"])
    for ref in page["/Resources"]["/Font"].values():
        font = ref.get_object()
        fonts.add(str(font["/BaseFont"]))
        assert "/ToUnicode" in font
        child = font["/DescendantFonts"][0].get_object() if "/DescendantFonts" in font else font
        descriptor = child["/FontDescriptor"]
        assert any(key in descriptor for key in ["/FontFile", "/FontFile2", "/FontFile3"])

assert data["family"].replace(" ", "") in "".join(fonts).replace("-", ""), fonts
assert {"mailto:renee+cv@example.org", "https://linkedin.com/in/renee",
        "https://github.com/renee", "https://example.org/portfolio"} <= uris
assert all(uri.startswith(("https://", "mailto:")) for uri in uris)
actual = "".join(pages)
assert "secretskill" not in actual and "privateentry" not in actual
# Check the fixture independently of the shared mapper so losing a section
# from both preview and export still fails the test.
markers = ["Renée Patel", "renee+cv@example.org", "+1 555 012 3456", "Montréal"]
if data["length"] != "short":
    markers.extend(["Community", "Mentoring", "workshop on accessibility"])
markers.extend(["Achievements", "• Résumé • café – π Москва"])
if data["length"] != "short":
    markers.extend(["Work experience", "Engineer", "• Shipped a dashboard.",
                    "Projects", "Analytics", "Delivered the final release."])
if data["length"] == "long":
    markers.extend(["Custom section", "Research", "FinalMarker"])
    assert actual.count(compact("Collected survey responses and validated each record.")) == 102
cursor = 0
for marker in markers:
    token = compact(marker)
    cursor = actual.index(token, cursor) + len(token)
expected = ""
for block in data["blocks"]:
    fields = [compact(block.get(key, "")) for key in ("label", "name", "dates", "detail", "body")]
    if fields[0]:
        assert any(fields[0] + "".join(fields[1:])[:5] in page for page in pages)
    if block.get("detail", "").startswith("https://"):
        assert block["detail"] in uris
    expected += "".join(fields)
if actual != expected:
    i = next((i for i, pair in enumerate(zip(actual, expected)) if pair[0] != pair[1]), min(len(actual), len(expected)))
    raise AssertionError((i, actual[i:i+40], expected[i:i+40]))

with pdfplumber.open(io.BytesIO(raw)) as doc:
    margin = data["design"]["margin"] * 72 / 25.4 - 3
    for page in doc.pages:
        assert page.chars
        for char in page.chars:
            assert margin <= char["x0"] <= char["x1"] <= page.width - margin
            assert margin <= char["top"] <= char["bottom"] <= page.height - margin
print(count, "page(s),", len(fonts), "embedded fonts,", len(uris), "links")
