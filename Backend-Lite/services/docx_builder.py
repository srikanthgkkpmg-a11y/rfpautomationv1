"""
DOCX builder — generates a formatted Word document from the final draft sections.
"""

import io
from docx import Document
from docx.shared import Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH


SECTION_TITLES = {
    "executive_summary": "Executive Summary",
    "firm_overview": "Firm Overview & Credentials",
    "technology_platform": "Technology Platform",
    "service_model": "Service Model & Support",
    "fee_structure": "Fee Structure & Pricing",
    "compliance_approach": "Compliance & Regulatory Approach",
    "implementation_plan": "Implementation & Transition Plan",
}


def build_rfp_docx(
    sections: dict[str, str],
    rfp_name: str = "RFP Response",
    client: str = "",
) -> bytes:
    """
    Build a professional DOCX document from the draft sections dict.
    Returns raw bytes suitable for writing to disk or HTTP response.
    """
    doc = Document()

    # Set default font
    style = doc.styles["Normal"]
    font = style.font
    font.name = "Calibri"
    font.size = Pt(11)

    # Title page
    title = doc.add_heading(rfp_name, level=0)
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER

    if client:
        subtitle = doc.add_paragraph()
        subtitle.alignment = WD_ALIGN_PARAGRAPH.CENTER
        run = subtitle.add_run(f"Prepared for: {client}")
        run.font.size = Pt(14)
        run.font.color.rgb = RGBColor(80, 80, 80)

    doc.add_paragraph()
    doc.add_paragraph("CONFIDENTIAL", style="Intense Quote")
    doc.add_page_break()

    # Table of contents placeholder
    doc.add_heading("Table of Contents", level=1)
    for i, (key, title_text) in enumerate(SECTION_TITLES.items(), 1):
        if key in sections:
            doc.add_paragraph(f"{i}. {title_text}", style="List Number")
    doc.add_page_break()

    # Sections
    for key, title_text in SECTION_TITLES.items():
        content = sections.get(key, "")
        if not content:
            continue

        doc.add_heading(title_text, level=1)

        paragraphs = content.strip().split("\n\n")
        for para_text in paragraphs:
            para_text = para_text.strip()
            if not para_text:
                continue
            if para_text.startswith("- ") or para_text.startswith("• "):
                for line in para_text.split("\n"):
                    line = line.strip().lstrip("-•").strip()
                    if line:
                        doc.add_paragraph(line, style="List Bullet")
            else:
                doc.add_paragraph(para_text)

        doc.add_paragraph()

    buffer = io.BytesIO()
    doc.save(buffer)
    return buffer.getvalue()


def build_plain_text_docx(
    text: str,
    title: str = "RFP Source Document",
    subtitle: str = "",
) -> bytes:
    """Build a simple DOCX from plain extracted RFP text (pasted or re-exported uploads)."""
    doc = Document()
    style = doc.styles["Normal"]
    style.font.name = "Calibri"
    style.font.size = Pt(11)

    doc.add_heading(title, level=0)
    if subtitle:
        sub = doc.add_paragraph()
        sub.alignment = WD_ALIGN_PARAGRAPH.CENTER
        run = sub.add_run(subtitle)
        run.font.size = Pt(12)
        run.font.color.rgb = RGBColor(80, 80, 80)

    doc.add_paragraph()
    for block in text.strip().split("\n\n"):
        block = block.strip()
        if block:
            doc.add_paragraph(block)

    buffer = io.BytesIO()
    doc.save(buffer)
    return buffer.getvalue()
