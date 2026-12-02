"""
Document text extractor.
Supports PDF (.pdf), Word (.docx), and plain text (.txt).
"""

import io


def extract_text(filename: str, content: bytes) -> str:
    """Extract plain text from an uploaded file's raw bytes."""
    ext = filename.rsplit(".", 1)[-1].lower()

    if ext == "pdf":
        return _from_pdf(content)
    elif ext == "docx":
        return _from_docx(content)
    else:
        # Treat as UTF-8 text (txt, md, etc.)
        return content.decode("utf-8", errors="replace")


def _from_pdf(content: bytes) -> str:
    try:
        import pypdf  # type: ignore
        reader = pypdf.PdfReader(io.BytesIO(content))
        pages = [page.extract_text() or "" for page in reader.pages]
        return "\n".join(pages)
    except ImportError:
        return "(pypdf not installed — install it to support PDF uploads)"


def _from_docx(content: bytes) -> str:
    try:
        import docx  # type: ignore
        doc = docx.Document(io.BytesIO(content))
        return "\n".join(p.text for p in doc.paragraphs if p.text.strip())
    except ImportError:
        return "(python-docx not installed — install it to support DOCX uploads)"
