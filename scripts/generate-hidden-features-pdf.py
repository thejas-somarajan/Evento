"""Build the hidden-feature register PDF. Requires the Python reportlab package."""

import json
from html import escape
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.platypus import (
    KeepTogether,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

ROOT = Path(__file__).resolve().parents[1]
REGISTER = ROOT / "Docs/hidden-features.json"
OUTPUT = ROOT / "output/pdf/evento-hidden-features.pdf"
record = json.loads(REGISTER.read_text())
OUTPUT.parent.mkdir(parents=True, exist_ok=True)

INK = colors.HexColor("#172033")
MUTED = colors.HexColor("#536078")
BRAND = colors.HexColor("#4338CA")
PALE = colors.HexColor("#F0EEFF")
LINE = colors.HexColor("#DDE2EC")
styles = getSampleStyleSheet()
styles.add(ParagraphStyle("TitleCustom", fontName="Helvetica-Bold", fontSize=25, leading=30, textColor=INK, spaceAfter=8))
styles.add(ParagraphStyle("DeckCustom", fontName="Helvetica", fontSize=10, leading=15, textColor=MUTED, spaceAfter=15))
styles.add(ParagraphStyle("SectionCustom", fontName="Helvetica-Bold", fontSize=12, leading=16, textColor=INK, spaceBefore=13, spaceAfter=6))
styles.add(ParagraphStyle("BodyCustom", fontName="Helvetica", fontSize=9.5, leading=14, textColor=INK, spaceAfter=7, alignment=TA_LEFT))
styles.add(ParagraphStyle("SmallCustom", fontName="Helvetica", fontSize=8.3, leading=12, textColor=MUTED, spaceAfter=5))
styles.add(ParagraphStyle("TagCustom", fontName="Helvetica-Bold", fontSize=9, leading=13, textColor=BRAND, spaceAfter=0))


def p(text, style="BodyCustom"):
    return Paragraph(escape(text), styles[style])


def heading(text):
    return p(text, "SectionCustom")


def panel(text):
    table = Table([[p(text, "TagCustom")]], colWidths=[A4[0] - 84])
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), PALE),
        ("BOX", (0, 0), (-1, -1), 0.5, LINE),
        ("LEFTPADDING", (0, 0), (-1, -1), 11),
        ("RIGHTPADDING", (0, 0), (-1, -1), 11),
        ("TOPPADDING", (0, 0), (-1, -1), 9),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 9),
    ]))
    return table


def furniture(canvas, doc):
    canvas.saveState()
    canvas.setFont("Helvetica-Bold", 8)
    canvas.setFillColor(BRAND)
    canvas.drawString(42, A4[1] - 29, "EVENTO / PRODUCT RECORD")
    canvas.setStrokeColor(LINE)
    canvas.line(42, 39, A4[0] - 42, 39)
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(MUTED)
    canvas.drawString(42, 25, f"Kaifan Group | {record['displayDate']} | Register v{record['version']}")
    canvas.drawRightString(A4[0] - 42, 25, f"Page {doc.page}")
    canvas.restoreState()


active = record["entries"][0]
paused_count = sum(entry.get("kind") == "paused" for entry in record["entries"])
unsupported_count = sum(entry.get("kind") == "unsupported" for entry in record["entries"])
story = [
    p(record["title"], "TitleCustom"),
    p("What is hidden, why it is hidden, and how to bring it back.", "DeckCustom"),
    panel(f"{paused_count} temporarily hidden interface items | {unsupported_count} previously omitted controls"),
    heading(f"{active['id']} | {active['name']}"),
    p(f"Status: {active['status']}. Recorded: {record['displayDate']}.", "SmallCustom"),
    p(active["reason"]),
    heading("Controls hidden from everyday screens"),
]
for text in active["hiddenControls"]:
    story.append(p(f"- {text}"))
story += [
    heading("The simple stock workflow"),
    p(active["simplifiedFlow"]),
    heading("Existing stock and bookings"),
    p(active["existingRecords"]),
    heading("Data and backend impact"),
    p(active["dataImpact"]),
    Spacer(1, 6),
    panel(active["switch"]),
    PageBreak(),
    ]
for entry in [row for row in record["entries"][1:] if row.get("kind") == "paused"]:
    story += [
        p(entry.get("sectionTitle", "Interface simplification"), "TitleCustom"),
        p(entry.get("summary", "What is hidden, why, and how to restore it."), "DeckCustom"),
        heading(f"{entry['id']} | {entry['name']}"),
        p(f"Status: {entry['status']}. Recorded: {entry['recordedOn']}.", "SmallCustom"),
        p(entry["reason"]),
        heading("Controls hidden"),
        *[p(f"- {text}") for text in entry["hiddenControls"]],
        heading("The simplified booking workflow"),
        p(entry["simplifiedFlow"]),
        heading("Existing bookings and backend impact"),
        p(entry["existingRecords"]),
        p(entry["dataImpact"]),
        panel(entry["switch"]),
        heading(f"Restoring {entry['id']}"),
        *[p(f"{number}. {text}") for number, text in enumerate(entry["restore"], 1)],
        heading("Verification"),
        p(entry["verification"], "SmallCustom"),
        PageBreak(),
    ]
story += [
    p("Other controls & restoration", "TitleCustom"),
    p("Keep this record when features return, so earlier decisions stay traceable.", "DeckCustom"),
]
for entry in [row for row in record["entries"][1:] if row.get("kind") != "paused"]:
    story.append(KeepTogether([
        heading(f"{entry['id']} | {entry['name']}"),
        p(entry["status"], "SmallCustom"),
        p(entry["reason"]),
        *[p(f"Hidden: {control}", "SmallCustom") for control in entry.get("hiddenControls", [])],
        *[p(entry[key], "SmallCustom") for key in ("existingRecords", "dataImpact") if key in entry],
        *[p(f"Restore: {step}", "SmallCustom") for step in (entry["restore"] if isinstance(entry["restore"], list) else [entry["restore"]])],
    ]))
story.append(heading(f"Restoring {active['id']}"))
for number, text in enumerate(active["restore"], 1):
    story.append(p(f"{number}. {text}"))
story += [
    heading("Verification and maintenance"),
    p(active["verification"], "SmallCustom"),
    p(record["maintenance"], "SmallCustom"),
    p("Regenerate: python3 scripts/generate-hidden-features-pdf.py", "SmallCustom"),
    heading("Scope and sources"),
    p(record["scope"], "SmallCustom"),
]
story += [p(source, "SmallCustom") for source in record["sources"]]

doc = SimpleDocTemplate(
    str(OUTPUT), pagesize=A4, leftMargin=42, rightMargin=42,
    topMargin=49, bottomMargin=51,
    title="Evento - Hidden features register", author="Rhevez LLP",
    subject="Frontend simplification decisions and restoration instructions",
)
doc.build(story, onFirstPage=furniture, onLaterPages=furniture)
print(OUTPUT)
