"""Generated test materials only. Optional test tools: python-docx, python-pptx, reportlab."""

from io import BytesIO

from docx import Document
from PIL import Image, ImageDraw
from pptx import Presentation
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen.canvas import Canvas


def fixtures():
    png = BytesIO()
    im = Image.new("RGB", (820, 340), "white")
    pen = ImageDraw.Draw(im)
    for y in range(20, 340, 60):
        pen.line((0, y, 820, y), fill="#abc8f5")
    # Draw individual pen strokes for a handwriting test, independent of fonts.
    for line in [
        [(100, 173), (114, 71), (178, 73)],
        [(109, 123), (156, 121)],
        [(216, 111), (301, 109)],
        [(212, 141), (294, 139)],
        [
            (355, 166),
            (365, 101),
            (362, 138),
            (381, 106),
            (398, 103),
            (404, 118),
            (397, 166),
            (409, 130),
            (441, 104),
            (449, 115),
            (442, 162),
            (451, 164),
        ],
        [
            (552, 112),
            (533, 102),
            (511, 111),
            (498, 131),
            (496, 153),
            (510, 164),
            (531, 156),
            (551, 119),
            (556, 99),
            (547, 153),
            (555, 163),
            (566, 157),
        ],
    ]:
        pen.line(line, fill="#113577", width=6, joint="curve")
    im.save(png, "PNG")
    yield "hand.png", png.getvalue()
    scan = BytesIO()
    c = Canvas(scan)
    c.drawImage(ImageReader(im), 20, 400, 535, 220)
    c.save()
    yield "scan.pdf", scan.getvalue()
    pdf = BytesIO()
    c = Canvas(pdf)
    for line in ("Triangles have three sides.", "A square has four equal sides."):
        c.drawString(35, 540, line)
        c.showPage()
    c.save()
    yield "text.pdf", pdf.getvalue()
    doc = Document()
    doc.add_heading("Motion", level=1)
    doc.add_paragraph("Velocity has direction.", style="List Bullet")
    table = doc.add_table(rows=1, cols=2)
    table.cell(0, 0).text = "Speed"
    table.cell(0, 1).text = "m/s"
    out = BytesIO()
    doc.save(out)
    yield "notes.docx", out.getvalue()
    slides = Presentation()
    for title in ("Oceans", "Rivers"):
        slide = slides.slides.add_slide(slides.slide_layouts[1])
        slide.shapes.title.text = title
        slide.placeholders[1].text = "Water on Earth"
    out = BytesIO()
    slides.save(out)
    yield "slides.pptx", out.getvalue()
