from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from app.models.schemas import (
    EvidenceStrength,
    JDRequirement,
    ParsedJD,
    ParsedResume,
    RequirementImportance,
    ResumeEvidenceItem,
    SectionType,
)

DEFAULT_TAXONOMY_PATH = Path(__file__).resolve().parents[2] / "data" / "skill_taxonomy.json"

_PRIORITY_DIRECT_SECTIONS: Tuple[SectionType, ...] = (
    SectionType.experience,
    SectionType.projects,
    SectionType.summary,
    SectionType.skills,
)
_DEMONSTRATED_SECTIONS: Tuple[SectionType, ...] = (
    SectionType.experience,
    SectionType.projects,
)


def _compile_alias_pattern(aliases: List[str]) -> re.Pattern[str]:
    """Compile a word-boundary-safe regex handling punctuation like C++, .NET, Node.js."""
    sorted_aliases = sorted({a.strip() for a in aliases if a.strip()}, key=len, reverse=True)
    escaped = [re.escape(alias) for alias in sorted_aliases]
    joined = "|".join(escaped)
    # Use lookarounds instead of \b so tokens starting with '.' (.NET) or ending
    # with '+' / '#' (C++, C#) match reliably while preventing partial word matches.
    pattern = rf"(?<![A-Za-z0-9_])(?:{joined})(?![A-Za-z0-9_+#])"
    return re.compile(pattern, re.IGNORECASE)


def _split_into_sentences(lines: List[str]) -> List[str]:
    """Split section lines into clean sentence/bullet snippets."""
    snippets: List[str] = []
    for line in lines:
        cleaned = line.strip()
        if not cleaned:
            continue
        # Split on sentence-ending punctuation followed by whitespace, preserving abbreviations/decimals
        parts = re.split(r"(?<=[.!?])\s+(?=[A-Z0-9•\-*])", cleaned)
        for part in parts:
            s = part.strip(" •-*")
            if s:
                snippets.append(s)
    return snippets


@dataclass
class TransferRule:
    source: str
    target: str
    credit: float
    explanation: str


@dataclass
class EvidenceEvaluationResult:
    skill_score: float
    evidence_coverage_score: float
    evidence_items: List[ResumeEvidenceItem] = field(default_factory=list)
    interview_questions: List[str] = field(default_factory=list)
    claimed_skills: List[str] = field(default_factory=list)
    demonstrated_skills: List[str] = field(default_factory=list)


class SkillTaxonomy:
    """Deterministic skill normalizer and transferability lookup."""

    def __init__(self, taxonomy_path: Optional[Path] = None) -> None:
        path = Path(taxonomy_path) if taxonomy_path else DEFAULT_TAXONOMY_PATH
        data = json.loads(path.read_text(encoding="utf-8"))

        self.canonical_skills: Dict[str, List[str]] = data.get("canonical_skills", {})
        self.alias_to_canonical: Dict[str, str] = {}
        self.canonical_patterns: Dict[str, re.Pattern[str]] = {}

        for canonical, aliases in self.canonical_skills.items():
            all_aliases = list({canonical.lower(), *(a.lower() for a in aliases)})
            for alias in all_aliases:
                self.alias_to_canonical[alias] = canonical
            self.canonical_patterns[canonical] = _compile_alias_pattern(all_aliases)

        self.transfer_by_target: Dict[str, List[TransferRule]] = {}
        for entry in data.get("transferability_map", []):
            rule = TransferRule(
                source=entry["source"],
                target=entry["target"],
                credit=float(entry["credit"]),
                explanation=entry["explanation"],
            )
            self.transfer_by_target.setdefault(rule.target, []).append(rule)

        # Deterministic ordering: highest credit first, then alphabetical by source
        for target in self.transfer_by_target:
            self.transfer_by_target[target].sort(
                key=lambda r: (-r.credit, r.source.lower())
            )

    def normalize_skill(self, raw_skill: str) -> str:
        """Map a raw skill or alias to its canonical name if known."""
        stripped = raw_skill.strip()
        if not stripped:
            return ""
        lowered = stripped.lower()
        if lowered in self.alias_to_canonical:
            return self.alias_to_canonical[lowered]

        # Check if raw_skill contains a single canonical skill mention
        matches = [
            canonical
            for canonical, pattern in self.canonical_patterns.items()
            if pattern.search(stripped)
        ]
        if len(matches) == 1:
            return matches[0]
        return stripped

    def match_skill_in_text(self, skill: str, text: str) -> bool:
        """Check whether a canonical (or unmapped raw) skill appears in text."""
        canonical = self.normalize_skill(skill)
        pattern = self.canonical_patterns.get(canonical)
        if pattern is None:
            pattern = _compile_alias_pattern([skill])
        return bool(pattern.search(text))

    def extract_canonical_skills_from_text(self, text: str) -> List[str]:
        """Return all canonical skills matched in text, in deterministic order."""
        found: List[str] = []
        for canonical in sorted(self.canonical_patterns.keys()):
            if self.canonical_patterns[canonical].search(text):
                found.append(canonical)
        return found


def _find_best_snippet(
    skill: str,
    section_sentences: Dict[SectionType, List[str]],
    sections_to_search: Tuple[SectionType, ...],
    taxonomy: SkillTaxonomy,
) -> Optional[Tuple[SectionType, str]]:
    for section in sections_to_search:
        for sentence in section_sentences.get(section, []):
            if taxonomy.match_skill_in_text(skill, sentence):
                return section, sentence
    return None


def _normalize_jd_requirements(
    parsed_jd: ParsedJD, taxonomy: SkillTaxonomy
) -> List[JDRequirement]:
    raw_reqs = list(parsed_jd.requirements)
    if not raw_reqs:
        for s in parsed_jd.required_skills:
            raw_reqs.append(
                JDRequirement(
                    skill=s,
                    importance=RequirementImportance.mandatory,
                    weight=float(RequirementImportance.mandatory.value),
                )
            )
        for s in parsed_jd.preferred_skills:
            raw_reqs.append(
                JDRequirement(
                    skill=s,
                    importance=RequirementImportance.preferred,
                    weight=float(RequirementImportance.preferred.value),
                )
            )

    deduped: Dict[str, JDRequirement] = {}
    for req in raw_reqs:
        canonical = taxonomy.normalize_skill(req.skill)
        if not canonical:
            continue
        key = canonical.lower()
        if key not in deduped:
            deduped[key] = JDRequirement(
                skill=canonical,
                importance=req.importance,
                weight=float(req.importance.value),
                source_text=req.source_text,
            )
        elif req.importance == RequirementImportance.mandatory:
            deduped[key] = JDRequirement(
                skill=canonical,
                importance=RequirementImportance.mandatory,
                weight=float(RequirementImportance.mandatory.value),
                source_text=req.source_text,
            )
    return list(deduped.values())


def evaluate_candidate_evidence(
    parsed_jd: ParsedJD,
    parsed_resume: ParsedResume,
    taxonomy: Optional[SkillTaxonomy] = None,
) -> EvidenceEvaluationResult:
    """Verify resume evidence against JD requirements deterministically."""
    tax = taxonomy or SkillTaxonomy()
    requirements = _normalize_jd_requirements(parsed_jd, tax)

    section_sentences: Dict[SectionType, List[str]] = {
        section: _split_into_sentences(parsed_resume.sections.get(section, []))
        for section in SectionType
    }

    evidence_items: List[ResumeEvidenceItem] = []
    weighted_sum = 0.0
    total_weight = 0.0

    for req in requirements:
        total_weight += req.weight
        direct_match = _find_best_snippet(
            req.skill, section_sentences, _PRIORITY_DIRECT_SECTIONS, tax
        )

        if direct_match is not None:
            matched_section, snippet = direct_match
            if matched_section in _DEMONSTRATED_SECTIONS:
                strength = EvidenceStrength.demonstrated
                score = float(EvidenceStrength.demonstrated.value)
                rationale = (
                    f"Demonstrated '{req.skill}' in {matched_section.value} section."
                )
            else:
                strength = EvidenceStrength.skills_only
                score = float(EvidenceStrength.skills_only.value)
                rationale = (
                    f"Listed '{req.skill}' in {matched_section.value} section without "
                    f"experience or project demonstration."
                )
            item = ResumeEvidenceItem(
                requirement=req.skill,
                section=matched_section,
                strength=strength,
                score=score,
                snippet=snippet,
                rationale=rationale,
                transfer_note="",
            )
        else:
            # Check transferability_map for demonstrated source skills
            transfer_hit: Optional[Tuple[TransferRule, SectionType, str]] = None
            for rule in tax.transfer_by_target.get(req.skill, []):
                source_match = _find_best_snippet(
                    rule.source, section_sentences, _DEMONSTRATED_SECTIONS, tax
                )
                if source_match is not None:
                    transfer_hit = (rule, source_match[0], source_match[1])
                    break

            if transfer_hit is not None:
                rule, matched_section, snippet = transfer_hit
                transfer_note = f"{rule.source} -> {rule.target}: {rule.explanation}"
                item = ResumeEvidenceItem(
                    requirement=req.skill,
                    section=matched_section,
                    strength=EvidenceStrength.transferable,
                    score=round(rule.credit, 4),
                    snippet=snippet,
                    rationale=(
                        f"Transferable credit ({rule.credit:.2f}x) via demonstrated "
                        f"'{rule.source}' in {matched_section.value}."
                    ),
                    transfer_note=transfer_note,
                )
            else:
                item = ResumeEvidenceItem(
                    requirement=req.skill,
                    section=SectionType.other,
                    strength=EvidenceStrength.missing,
                    score=float(EvidenceStrength.missing.value),
                    snippet="",
                    rationale=f"No direct or transferable evidence found for '{req.skill}'.",
                    transfer_note="",
                )

        weighted_sum += req.weight * item.score
        evidence_items.append(item)

    skill_score = round(100.0 * weighted_sum / total_weight, 2) if total_weight > 0 else 0.0

    # Compute evidence_coverage_score (0-100):
    # % of claimed skills backed by at least one experience or projects snippet.
    claimed_skills: List[str] = []
    claimed_seen = set()

    for raw_skill in parsed_resume.extracted_skills:
        norm = tax.normalize_skill(raw_skill)
        if norm and norm.lower() not in claimed_seen:
            claimed_seen.add(norm.lower())
            claimed_skills.append(norm)

    skills_section_text = "\n".join(parsed_resume.sections.get(SectionType.skills, []))
    for canonical in tax.extract_canonical_skills_from_text(skills_section_text):
        if canonical.lower() not in claimed_seen:
            claimed_seen.add(canonical.lower())
            claimed_skills.append(canonical)

    demo_text = "\n".join(
        section_sentences.get(SectionType.experience, [])
        + section_sentences.get(SectionType.projects, [])
    )
    demonstrated_skills = tax.extract_canonical_skills_from_text(demo_text)

    if not claimed_skills:
        evidence_coverage_score = 100.0 if demonstrated_skills else 0.0
    else:
        backed = sum(
            1 for skill in claimed_skills if tax.match_skill_in_text(skill, demo_text)
        )
        evidence_coverage_score = round(100.0 * backed / len(claimed_skills), 2)

    # Generate deterministic, evidence-linked interview questions
    interview_questions: List[str] = []
    demonstrated_items = [
        (req, item)
        for req, item in zip(requirements, evidence_items)
        if item.strength == EvidenceStrength.demonstrated
    ]
    if demonstrated_items:
        # Pick highest-weighted demonstrated item (first in JD order on tie)
        demonstrated_items.sort(key=lambda pair: -pair[0].weight)
        top_req, top_item = demonstrated_items[0]
        interview_questions.append(
            f"Verify {top_req.skill}: In your {top_item.section.value} section you stated "
            f"\"{top_item.snippet}\". Can you walk through your exact architecture, "
            f"key trade-offs, and measurable outcomes?"
        )

    for req, item in zip(requirements, evidence_items):
        if (
            req.importance == RequirementImportance.mandatory
            and item.strength == EvidenceStrength.missing
        ):
            interview_questions.append(
                f"Gap Probe ({req.skill}): This is a mandatory requirement not evidenced in "
                f"your resume. What hands-on experience do you have with {req.skill}, and "
                f"how would you apply it in this role?"
            )

    return EvidenceEvaluationResult(
        skill_score=skill_score,
        evidence_coverage_score=evidence_coverage_score,
        evidence_items=evidence_items,
        interview_questions=interview_questions,
        claimed_skills=claimed_skills,
        demonstrated_skills=demonstrated_skills,
    )
