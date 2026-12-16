from __future__ import annotations

import re
from typing import Dict, List, Literal, Optional, Tuple

from app.models.schemas import (
    JDRequirement,
    ParsedJD,
    ParsedResume,
    RequirementImportance,
    SectionType,
)

# Fixed reference date for deterministic, reproducible "Present" calculations.
DEFAULT_REFERENCE_YM: Tuple[int, int] = (2026, 12)

MONTH_MAP: Dict[str, int] = {
    "jan": 1,
    "january": 1,
    "feb": 2,
    "february": 2,
    "mar": 3,
    "march": 3,
    "apr": 4,
    "april": 4,
    "may": 5,
    "jun": 6,
    "june": 6,
    "jul": 7,
    "july": 7,
    "aug": 8,
    "august": 8,
    "sep": 9,
    "sept": 9,
    "september": 9,
    "oct": 10,
    "october": 10,
    "nov": 11,
    "november": 11,
    "dec": 12,
    "december": 12,
}

SECTION_HEADER_PATTERNS: List[Tuple[SectionType, re.Pattern[str]]] = [
    (
        SectionType.summary,
        re.compile(
            r"^(?:professional\s+summary|executive\s+summary|career\s+summary|"
            r"summary|profile|career\s+objective|objective|about(?:\s+me)?)$",
            re.IGNORECASE,
        ),
    ),
    (
        SectionType.skills,
        re.compile(
            r"^(?:technical\s+skills|core\s+competencies|competencies|"
            r"skills(?:\s*&\s*technologies)?|tech\s+stack|technologies|"
            r"tools(?:\s*&\s*technologies)?|programming\s+languages|expertise)$",
            re.IGNORECASE,
        ),
    ),
    (
        SectionType.experience,
        re.compile(
            r"^(?:work\s+experience|professional\s+experience|relevant\s+experience|"
            r"employment(?:\s+history)?|career\s+history|work\s+history|"
            r"internships?(?:\s*&\s*experience)?|experience)$",
            re.IGNORECASE,
        ),
    ),
    (
        SectionType.projects,
        re.compile(
            r"^(?:key\s+projects|selected\s+projects|personal\s+projects|"
            r"academic\s+projects|open\s+source(?:\s+projects)?|projects)$",
            re.IGNORECASE,
        ),
    ),
    (
        SectionType.education,
        re.compile(
            r"^(?:education|academic\s+background|academic\s+qualifications|"
            r"educational\s+qualifications|qualifications|degrees)$",
            re.IGNORECASE,
        ),
    ),
    (
        SectionType.achievements,
        re.compile(
            r"^(?:achievements?|honors?(?:\s*&\s*awards?)?|awards?(?:\s*&\s*honors?)?|"
            r"competitive\s+programming|accomplishments?)$",
            re.IGNORECASE,
        ),
    ),
    (
        SectionType.leadership,
        re.compile(
            r"^(?:leadership(?:\s*&\s*activities)?|positions?\s+of\s+responsibility|"
            r"extracurricular(?:\s+activities)?|activities|volunteering|volunteer)$",
            re.IGNORECASE,
        ),
    ),
    (
        SectionType.certifications,
        re.compile(
            r"^(?:certifications?|licenses?(?:\s*&\s*certifications?)?|"
            r"certifications?\s*&\s*courses?|courses?)$",
            re.IGNORECASE,
        ),
    ),
    (
        SectionType.other,
        re.compile(
            r"^(?:publications?|languages?|interests?|references?)$",
            re.IGNORECASE,
        ),
    ),
]

_MONTH_TOKEN = (
    r"(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|"
    r"Jul(?:y)?|Aug(?:ust)?|Sep(?:t|tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)"
)
_START_TOKEN = rf"(?:(?P<s_month>{_MONTH_TOKEN})\s+|(?P<s_num_month>0?[1-9]|1[0-2])/)?(?P<s_year>(?:19|20)\d{{2}})"
_END_TOKEN = (
    rf"(?:(?P<e_present>present|current|now|ongoing)|"
    rf"(?:(?P<e_month>{_MONTH_TOKEN})\s+|(?P<e_num_month>0?[1-9]|1[0-2])/)?(?P<e_year>(?:19|20)\d{{2}}))"
)
DATE_RANGE_RE = re.compile(
    rf"\b{_START_TOKEN}\s*(?:-|–|—|to)\s*{_END_TOKEN}\b",
    re.IGNORECASE,
)

EMAIL_RE = re.compile(r"\b[\w.+-]+@[\w-]+\.[\w.-]+\b")
PHONE_RE = re.compile(r"(?:\+?\d[\d\s\-().]{7,}\d)")
URL_RE = re.compile(r"(?:https?://|www\.|linkedin\.com|github\.com)", re.IGNORECASE)
ANY_URL_RE = re.compile(
    r"(?:https?://[^\s<>()\"']+|(?:github\.com|linkedin\.com|codeforces\.com|leetcode\.com)/[^\s<>()\"']+)",
    re.IGNORECASE,
)
BULLET_PREFIX_RE = re.compile(r"^[\s•●▪◦‣\-*]+")


def _ym_to_index(year: int, month: int) -> int:
    return year * 12 + (month - 1)


def _detect_section_header(line: str) -> Optional[SectionType]:
    cleaned = re.sub(r"[:\-–—|]+$", "", line.strip()).strip()
    if not cleaned or len(cleaned) > 60:
        return None
    for section_type, pattern in SECTION_HEADER_PATTERNS:
        if pattern.match(cleaned):
            return section_type
    return None


def _detect_candidate_name(lines: List[str]) -> str:
    for line in lines[:10]:
        stripped = line.strip()
        if not stripped:
            continue
        name_label = re.match(r"^(?:name|candidate)\s*:\s*(.+)$", stripped, re.IGNORECASE)
        if name_label:
            return name_label.group(1).strip()
        if _detect_section_header(stripped) is not None:
            continue
        if EMAIL_RE.search(stripped) or PHONE_RE.search(stripped) or URL_RE.search(stripped):
            continue
        if re.search(r"\d", stripped):
            continue
        words = stripped.split()
        if 1 <= len(words) <= 5 and all(len(w) <= 25 for w in words):
            return stripped
    return ""


def _parse_date_ranges(
    lines: List[str], reference_ym: Tuple[int, int]
) -> Tuple[List[str], float, Literal["High", "Medium", "Low"], List[str]]:
    raw_ranges: List[str] = []
    intervals: List[Tuple[int, int, str, bool]] = []
    warnings: List[str] = []
    ref_idx = _ym_to_index(reference_ym[0], reference_ym[1])

    for line in lines:
        for match in DATE_RANGE_RE.finditer(line):
            raw_str = match.group(0).strip()
            raw_ranges.append(raw_str)

            s_year = int(match.group("s_year"))
            s_month_str = match.group("s_month")
            s_num_month = match.group("s_num_month")
            has_month_precision = False

            if s_month_str:
                s_month = MONTH_MAP[s_month_str.lower()]
                has_month_precision = True
            elif s_num_month:
                s_month = int(s_num_month)
                has_month_precision = True
            else:
                s_month = 1

            if match.group("e_present"):
                e_year, e_month = reference_ym
                has_month_precision = has_month_precision or True
            else:
                e_year = int(match.group("e_year"))
                e_month_str = match.group("e_month")
                e_num_month = match.group("e_num_month")
                if e_month_str:
                    e_month = MONTH_MAP[e_month_str.lower()]
                    has_month_precision = True
                elif e_num_month:
                    e_month = int(e_num_month)
                    has_month_precision = True
                else:
                    e_month = 1

            s_idx = _ym_to_index(s_year, s_month)
            e_idx = _ym_to_index(e_year, e_month)

            if s_idx > e_idx:
                warnings.append(
                    f"Contradictory date range detected (start after end): '{raw_str}'."
                )
                continue

            if e_idx > ref_idx:
                warnings.append(f"Future end date detected in range: '{raw_str}'.")

            intervals.append((s_idx, e_idx, raw_str, has_month_precision))

    if not intervals:
        # Check for explicit years-of-experience mention as fallback
        joined = " ".join(lines)
        exp_match = re.search(
            r"\b(\d+(?:\.\d+)?)\+?\s*years?\s+(?:of\s+)?experience\b",
            joined,
            re.IGNORECASE,
        )
        if exp_match:
            years = round(float(exp_match.group(1)), 2)
            return raw_ranges, years, "Medium", warnings
        return raw_ranges, 0.0, "Low", warnings

    # Detect overlaps and merge intervals deterministically
    sorted_intervals = sorted(intervals, key=lambda item: (item[0], item[1]))
    merged: List[Tuple[int, int]] = []
    has_overlap = False

    prev_s, prev_e, prev_raw, _ = sorted_intervals[0]
    for curr_s, curr_e, curr_raw, _ in sorted_intervals[1:]:
        # Overlap of more than 1 month
        if curr_s < prev_e - 1:
            has_overlap = True
            warnings.append(
                f"Overlapping experience date ranges detected: '{prev_raw}' and '{curr_raw}'."
            )
        if curr_s <= prev_e:
            prev_e = max(prev_e, curr_e)
        else:
            merged.append((prev_s, prev_e))
            prev_s, prev_e, prev_raw = curr_s, curr_e, curr_raw
    merged.append((prev_s, prev_e))

    total_months = 0
    for s_idx, e_idx in merged:
        diff = e_idx - s_idx
        total_months += diff if diff > 0 else 1

    total_years = round(total_months / 12.0, 2)
    any_month_precision = any(item[3] for item in intervals)

    if any_month_precision and not has_overlap and not warnings:
        confidence: Literal["High", "Medium", "Low"] = "High"
    elif intervals:
        confidence = "Medium"
    else:
        confidence = "Low"

    return raw_ranges, total_years, confidence, warnings


def _extract_skills_from_lines(lines: List[str]) -> List[str]:
    skills: List[str] = []
    seen = set()
    for line in lines:
        cleaned = BULLET_PREFIX_RE.sub("", line).strip()
        if not cleaned:
            continue
        # Strip optional category prefix like "Languages: Python, Go"
        if ":" in cleaned:
            _, rhs = cleaned.split(":", 1)
            cleaned = rhs.strip()
        parts = re.split(r"[,|;/•]+", cleaned)
        for part in parts:
            token = part.strip(" .:-")
            if token and len(token) <= 60:
                key = token.lower()
                if key not in seen:
                    seen.add(key)
                    skills.append(token)
    return skills


def _classify_url_label(url: str) -> str:
    lower = url.lower()
    if "github.com" in lower:
        return "GitHub"
    if "linkedin.com" in lower:
        return "LinkedIn"
    if "codeforces.com" in lower:
        return "Codeforces"
    if "leetcode.com" in lower:
        return "LeetCode"
    if any(k in lower for k in ("vercel.app", "netlify.app", "github.io", "portfolio")):
        return "Portfolio"
    return "Link"


def _normalize_url(raw_url: str) -> str:
    cleaned = raw_url.rstrip(".,;:)")
    if not cleaned.lower().startswith(("http://", "https://")):
        return f"https://{cleaned}"
    return cleaned


def _extract_contact_and_links(
    lines: List[str], sections: Dict[SectionType, List[str]]
) -> Tuple[str, str, str, List[Dict[str, str]], List[Dict[str, str]]]:
    email = ""
    phone = ""
    location = ""

    for line in lines[:12]:
        if not email:
            em = EMAIL_RE.search(line)
            if em:
                email = em.group(0)
        if not phone:
            ph = PHONE_RE.search(line)
            if ph:
                phone = ph.group(0).strip()
        if not location and "|" in line:
            for part in line.split("|"):
                p = part.strip()
                if (
                    p
                    and not EMAIL_RE.search(p)
                    and not PHONE_RE.search(p)
                    and not ANY_URL_RE.search(p)
                    and ("," in p or len(p.split()) <= 3)
                ):
                    location = p
                    break

    # Extract project_links from projects section
    project_links: List[Dict[str, str]] = []
    project_url_set = set()
    last_title = ""
    for line in sections.get(SectionType.projects, []):
        cleaned = BULLET_PREFIX_RE.sub("", line).strip()
        urls = [_normalize_url(u) for u in ANY_URL_RE.findall(line)]
        if not urls and cleaned and not line.lstrip().startswith(("-", "•", "*")):
            last_title = cleaned[:80]
        for url in urls:
            if url not in project_url_set:
                project_url_set.add(url)
                label = "GitHub" if "github.com" in url.lower() else "Live"
                project_links.append(
                    {"title": last_title or "Project", "url": url, "label": label}
                )

    # Extract profile_links from entire resume (excluding project-specific repo links if already in project_links)
    profile_links: List[Dict[str, str]] = []
    seen_urls = set()
    for line in lines:
        for raw_u in ANY_URL_RE.findall(line):
            url = _normalize_url(raw_u)
            if url in seen_urls or url in project_url_set:
                continue
            seen_urls.add(url)
            profile_links.append({"label": _classify_url_label(url), "url": url})

    return email, phone, location, profile_links, project_links


def parse_resume_sections(
    candidate_id: str,
    file_name: str,
    raw_text: str,
    reference_ym: Tuple[int, int] = DEFAULT_REFERENCE_YM,
) -> ParsedResume:
    """Deterministically parse resume text into sections, skills, and experience."""
    lines = [line.strip() for line in raw_text.splitlines() if line.strip()]
    warnings: List[str] = []

    candidate_name = _detect_candidate_name(lines)
    if not candidate_name:
        warnings.append("Candidate name could not be reliably detected.")

    sections: Dict[SectionType, List[str]] = {section: [] for section in SectionType}
    current_section = SectionType.other

    for line in lines:
        detected = _detect_section_header(line)
        if detected is not None:
            current_section = detected
            continue
        if candidate_name and line == candidate_name and current_section == SectionType.other:
            continue
        sections[current_section].append(line)

    exp_lines = sections[SectionType.experience]
    date_ranges, total_years, exp_confidence, date_warnings = _parse_date_ranges(
        exp_lines, reference_ym=reference_ym
    )
    warnings.extend(date_warnings)

    if not exp_lines:
        warnings.append("No dedicated Experience section detected.")

    extracted_skills = _extract_skills_from_lines(sections[SectionType.skills])
    email, phone, location, profile_links, project_links = _extract_contact_and_links(
        lines, sections
    )

    return ParsedResume(
        candidate_id=candidate_id,
        file_name=file_name,
        candidate_name=candidate_name,
        email=email,
        phone=phone,
        location=location,
        profile_links=profile_links,
        project_links=project_links,
        raw_text=raw_text,
        sections=sections,
        extracted_skills=extracted_skills,
        total_experience_years=total_years,
        experience_confidence=exp_confidence,
        date_ranges=date_ranges,
        parse_warnings=warnings,
    )


_JD_REQUIRED_HEADER_RE = re.compile(
    r"^(?:required\s+skills|requirements|must\s+have|mandatory\s+skills|"
    r"required\s+qualifications|minimum\s+qualifications|qualifications|essential\s+skills)$",
    re.IGNORECASE,
)
_JD_PREFERRED_HEADER_RE = re.compile(
    r"^(?:preferred\s+skills|preferred\s+qualifications|nice\s+to\s+have|"
    r"desired\s+skills|bonus(?:\s+skills)?|optional(?:\s+skills)?|good\s+to\s+have|plus)$",
    re.IGNORECASE,
)
_JD_RESPONSIBILITIES_HEADER_RE = re.compile(
    r"^(?:responsibilities|key\s+responsibilities|what\s+you(?:'ll|\s+will)\s+do|"
    r"duties|role\s+overview|job\s+duties)$",
    re.IGNORECASE,
)

_MANDATORY_CUES = ("must have", "required", "mandatory", "essential")
_PREFERRED_CUES = ("nice to have", "preferred", "bonus", "optional", "good to have", "plus")


def _extract_jd_skills_from_line(line: str) -> List[str]:
    cleaned = BULLET_PREFIX_RE.sub("", line).strip()
    if not cleaned:
        return []
    # Remove leading cue phrases like "Must have:", "Nice to have:", "Required:"
    cleaned = re.sub(
        r"^(?:must\s+have|required(?:\s+skills)?|mandatory|essential|"
        r"nice\s+to\s+have|preferred(?:\s+skills)?|bonus|optional)\s*[:\-]?\s*",
        "",
        cleaned,
        flags=re.IGNORECASE,
    ).strip()
    if not cleaned:
        return []

    # If the line is a comma/semicolon/pipe-separated list of skills, split it
    if any(sep in cleaned for sep in (",", ";", "|", "/")):
        parts = re.split(r"[,;|/]+", cleaned)
        result: List[str] = []
        for part in parts:
            # Also split trailing "and X" inside lists like "Python, FastAPI, and Docker"
            subparts = re.split(r"\band\b", part, flags=re.IGNORECASE)
            for sub in subparts:
                token = sub.strip(" .:-")
                if token and len(token) <= 60:
                    result.append(token)
        return result

    return [cleaned.strip(" .:-")]


def parse_job_description(raw_text: str) -> ParsedJD:
    """Deterministically parse a job description into title, experience, and requirements."""
    lines = [line.strip() for line in raw_text.splitlines() if line.strip()]

    role_title = ""
    for line in lines[:8]:
        title_match = re.match(
            r"^(?:job\s+title|role|position|title)\s*:\s*(.+)$", line, re.IGNORECASE
        )
        if title_match:
            role_title = title_match.group(1).strip()
            break
    if not role_title and lines:
        first = lines[0]
        if len(first.split()) <= 10 and not re.match(
            r"^job\s+description$", first, re.IGNORECASE
        ):
            role_title = first

    min_exp = 0.0
    exp_patterns = [
        re.compile(
            r"(?:minimum(?:\s+of)?|at\s+least)\s+(\d+(?:\.\d+)?)\+?\s*years?",
            re.IGNORECASE,
        ),
        re.compile(
            r"(\d+(?:\.\d+)?)\+?\s*(?:[-–]|to)?\s*(?:\d+(?:\.\d+)?)?\s*years?\s+"
            r"(?:of\s+)?(?:[\w\s]{0,25})?experience",
            re.IGNORECASE,
        ),
    ]
    for pattern in exp_patterns:
        m = pattern.search(raw_text)
        if m:
            min_exp = float(m.group(1))
            break

    responsibilities: List[str] = []
    required_skills: List[str] = []
    preferred_skills: List[str] = []
    requirements: List[JDRequirement] = []

    req_seen = set()
    pref_seen = set()

    current_bucket: Literal["other", "responsibilities", "mandatory", "preferred"] = "other"

    for line in lines:
        header_candidate = re.sub(r"[:\-–—|]+$", "", line).strip()

        if _JD_RESPONSIBILITIES_HEADER_RE.match(header_candidate):
            current_bucket = "responsibilities"
            continue
        if _JD_REQUIRED_HEADER_RE.match(header_candidate):
            current_bucket = "mandatory"
            continue
        if _JD_PREFERRED_HEADER_RE.match(header_candidate):
            current_bucket = "preferred"
            continue

        lower_line = line.lower()

        # Line-level cue override
        line_bucket = current_bucket
        if any(cue in lower_line for cue in _PREFERRED_CUES):
            line_bucket = "preferred"
        elif any(cue in lower_line for cue in _MANDATORY_CUES):
            line_bucket = "mandatory"

        if line_bucket == "responsibilities":
            cleaned_resp = BULLET_PREFIX_RE.sub("", line).strip()
            if cleaned_resp:
                responsibilities.append(cleaned_resp)
        elif line_bucket == "mandatory":
            for skill in _extract_jd_skills_from_line(line):
                key = skill.lower()
                if key not in req_seen:
                    req_seen.add(key)
                    required_skills.append(skill)
                    requirements.append(
                        JDRequirement(
                            skill=skill,
                            importance=RequirementImportance.mandatory,
                            weight=float(RequirementImportance.mandatory.value),
                            source_text=line,
                        )
                    )
        elif line_bucket == "preferred":
            for skill in _extract_jd_skills_from_line(line):
                key = skill.lower()
                if key not in req_seen and key not in pref_seen:
                    pref_seen.add(key)
                    preferred_skills.append(skill)
                    requirements.append(
                        JDRequirement(
                            skill=skill,
                            importance=RequirementImportance.preferred,
                            weight=float(RequirementImportance.preferred.value),
                            source_text=line,
                        )
                    )

    return ParsedJD(
        role_title=role_title,
        min_experience_years=min_exp,
        required_skills=required_skills,
        preferred_skills=preferred_skills,
        requirements=requirements,
        responsibilities=responsibilities,
        raw_text=raw_text,
    )
