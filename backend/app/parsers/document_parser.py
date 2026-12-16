from __future__ import annotations

import re
from pathlib import Path
from typing import List, Tuple, Union

import docx
import pymupdf as fitz

LOW_TEXT_CHAR_THRESHOLD = 50
LOW_TEXT_CHARS_PER_PAGE = 30


def _clean_text(raw_text: str) -> str:
    """Normalize line endings, whitespace, and control characters deterministically."""
    text = raw_text.replace("\r\n", "\n").replace("\r", "\n")
    text = text.replace("\xa0", " ").replace("\u200b", "")
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.split("\n")]
    cleaned = "\n".join(lines)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    return cleaned.strip()


def _extract_page_blocks_column_aware(page: fitz.Page) -> str:
    """Extract text blocks ordered top-to-bottom within left/right columns when split."""
    raw_blocks = page.get_text("blocks")
    text_blocks = [
        (float(b[0]), float(b[1]), float(b[2]), float(b[3]), str(b[4]).strip())
        for b in raw_blocks
        if len(b) >= 7 and int(b[6]) == 0 and str(b[4]).strip()
    ]
    if not text_blocks:
        return ""

    page_width = float(page.rect.width) if page.rect else 612.0
    left_threshold = page_width * 0.45
    right_threshold = page_width * 0.56

    full_width: List[Tuple[float, float, float, float, str]] = []
    left_col: List[Tuple[float, float, float, float, str]] = []
    right_col: List[Tuple[float, float, float, float, str]] = []

    for blk in text_blocks:
        x0, _, x1, _, _ = blk
        if x0 < left_threshold and x1 > right_threshold:
            full_width.append(blk)
        elif x0 < left_threshold:
            left_col.append(blk)
        else:
            right_col.append(blk)

    # Only treat as two-column layout when both columns have meaningful blocks
    if len(left_col) >= 2 and len(right_col) >= 2:
        col_top_y = min(
            min(b[1] for b in left_col),
            min(b[1] for b in right_col),
        )
        top_full = sorted(
            [b for b in full_width if b[1] < col_top_y], key=lambda b: (b[1], b[0])
        )
        bottom_full = sorted(
            [b for b in full_width if b[1] >= col_top_y], key=lambda b: (b[1], b[0])
        )
        left_sorted = sorted(left_col, key=lambda b: (b[1], b[0]))
        right_sorted = sorted(right_col, key=lambda b: (b[1], b[0]))
        ordered = top_full + left_sorted + right_sorted + bottom_full
    else:
        ordered = sorted(text_blocks, key=lambda b: (round(b[1], 1), b[0]))

    return "\n".join(blk[4] for blk in ordered)


def _extract_pdf(path: Path) -> Tuple[str, List[str]]:
    warnings: List[str] = []
    pages_text: List[str] = []
    embedded_uris: List[str] = []

    with fitz.open(str(path)) as doc:
        page_count = len(doc)
        for page in doc:
            pages_text.append(_extract_page_blocks_column_aware(page))
            for link in page.get_links():
                uri = str(link.get("uri") or "").strip()
                if uri and uri.startswith(("http://", "https://")) and uri not in embedded_uris:
                    embedded_uris.append(uri)

    cleaned = _clean_text("\n".join(pages_text))
    missing_uris = [u for u in embedded_uris if u not in cleaned]
    if missing_uris:
        cleaned = (cleaned + "\n\n" + "\n".join(missing_uris)).strip()

    if page_count == 0:
        warnings.append("PDF contains zero pages.")
    elif len(cleaned) < LOW_TEXT_CHAR_THRESHOLD or (
        page_count > 0 and (len(cleaned) / page_count) < LOW_TEXT_CHARS_PER_PAGE
    ):
        warnings.append(
            "Low text content detected; PDF may be scanned or image-based."
        )
    return cleaned, warnings


def _extract_docx(path: Path) -> Tuple[str, List[str]]:
    warnings: List[str] = []
    document = docx.Document(str(path))
    chunks: List[str] = []

    for paragraph in document.paragraphs:
        text = paragraph.text.strip()
        if text:
            chunks.append(text)

    for table in document.tables:
        for row in table.rows:
            seen_cells = set()
            row_cells_raw: List[str] = []
            for cell in row.cells:
                cell_id = id(cell._tc)
                if cell_id in seen_cells:
                    continue
                seen_cells.add(cell_id)
                raw_cell = cell.text.strip()
                if raw_cell:
                    row_cells_raw.append(raw_cell)
            if not row_cells_raw:
                continue
            if any("\n" in c for c in row_cells_raw):
                for c in row_cells_raw:
                    for line in c.splitlines():
                        cleaned_line = re.sub(r"[ \t]+", " ", line).strip()
                        if cleaned_line:
                            chunks.append(cleaned_line)
            else:
                row_cells = [re.sub(r"\s+", " ", c).strip() for c in row_cells_raw]
                chunks.append(" | ".join(row_cells))

    cleaned = _clean_text("\n".join(chunks))
    if len(cleaned) < LOW_TEXT_CHAR_THRESHOLD:
        warnings.append("Low text content detected in DOCX document.")
    return cleaned, warnings


def extract_text_from_file(file_path: Union[str, Path]) -> Tuple[str, List[str]]:
    """Extract normalized text and parse warnings from a PDF or DOCX file."""
    path = Path(file_path)
    if not path.exists():
        raise FileNotFoundError(f"File not found: {path}")

    suffix = path.suffix.lower()
    if suffix == ".pdf":
        return _extract_pdf(path)
    if suffix == ".docx":
        return _extract_docx(path)
    if suffix == ".txt":
        raw = path.read_text(encoding="utf-8", errors="replace")
        cleaned = _clean_text(raw)
        warnings: List[str] = []
        if len(cleaned) < LOW_TEXT_CHAR_THRESHOLD:
            warnings.append("Low text content detected in text document.")
        return cleaned, warnings

    raise ValueError(f"Unsupported file extension '{suffix}'. Expected .pdf or .docx.")
