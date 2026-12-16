from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field, field_validator, model_validator


class SectionType(str, Enum):
    summary = "summary"
    skills = "skills"
    experience = "experience"
    projects = "projects"
    education = "education"
    achievements = "achievements"
    leadership = "leadership"
    certifications = "certifications"
    other = "other"


class EvidenceStrength(float, Enum):
    demonstrated = 1.0
    skills_only = 0.6
    transferable = 0.5
    missing = 0.0


class RequirementImportance(float, Enum):
    mandatory = 2.0
    preferred = 1.0


class JDRequirement(BaseModel):
    skill: str
    importance: RequirementImportance = RequirementImportance.mandatory
    weight: float = Field(default=2.0, ge=0.0)
    source_text: str = ""

    @model_validator(mode="after")
    def _sync_weight(self) -> "JDRequirement":
        if self.weight == 2.0 and self.importance == RequirementImportance.preferred:
            self.weight = float(self.importance.value)
        return self


class ParsedJD(BaseModel):
    role_title: str = ""
    min_experience_years: float = Field(default=0.0, ge=0.0)
    required_skills: List[str] = Field(default_factory=list)
    preferred_skills: List[str] = Field(default_factory=list)
    requirements: List[JDRequirement] = Field(default_factory=list)
    responsibilities: List[str] = Field(default_factory=list)
    raw_text: str = ""


class ResumeEvidenceItem(BaseModel):
    requirement: str
    section: SectionType
    strength: EvidenceStrength
    score: float = Field(default=0.0, ge=0.0, le=1.0)
    snippet: str = ""
    rationale: str = ""
    transfer_note: str = ""


class ParsedResume(BaseModel):
    candidate_id: str
    file_name: str
    candidate_name: str = ""
    email: str = ""
    phone: str = ""
    location: str = ""
    profile_links: List[Dict[str, str]] = Field(default_factory=list)
    project_links: List[Dict[str, str]] = Field(default_factory=list)
    raw_text: str = ""
    sections: Dict[SectionType, List[str]] = Field(
        default_factory=lambda: {section: [] for section in SectionType}
    )
    extracted_skills: List[str] = Field(default_factory=list)
    total_experience_years: float = Field(default=0.0, ge=0.0)
    experience_confidence: Literal["High", "Medium", "Low"] = "Low"
    date_ranges: List[str] = Field(default_factory=list)
    parse_warnings: List[str] = Field(default_factory=list)


class ScoringWeights(BaseModel):
    skills: float = Field(default=0.45, ge=0.0, le=1.0)
    semantic: float = Field(default=0.30, ge=0.0, le=1.0)
    experience: float = Field(default=0.15, ge=0.0, le=1.0)
    reranker: float = Field(default=0.10, ge=0.0, le=1.0)

    @model_validator(mode="after")
    def _validate_sum(self) -> "ScoringWeights":
        total = self.skills + self.semantic + self.experience + self.reranker
        if total <= 0.0:
            raise ValueError("ScoringWeights must sum to a positive value.")
        return self


class CandidateScoreBreakdown(BaseModel):
    candidate_id: str
    candidate_name: str = ""
    file_name: str = ""
    final_score: float = Field(default=0.0, ge=0.0, le=100.0)
    skills_score: float = Field(default=0.0, ge=0.0, le=100.0)
    semantic_score: float = Field(default=0.0, ge=0.0, le=100.0)
    experience_score: float = Field(default=0.0, ge=0.0, le=100.0)
    reranker_score: float = Field(default=0.0, ge=0.0, le=100.0)
    evidence_items: List[ResumeEvidenceItem] = Field(default_factory=list)
    evidence_coverage_score: float = Field(default=0.0, ge=0.0, le=100.0)
    stability_ranks: Dict[str, int] = Field(default_factory=dict)
    stability_label: str = "Stable"
    interview_questions: List[str] = Field(default_factory=list)
    parse_warnings: List[str] = Field(default_factory=list)


InterviewRound = Literal["Technical Screen", "System Design", "Hiring Manager"]
InterviewDuration = Literal[30, 45, 60]


class InterviewScheduleInput(BaseModel):
    interview_date: str
    start_time: str
    duration_minutes: InterviewDuration = 45
    timezone: str = Field(default="Asia/Kolkata", min_length=1, max_length=64)
    interviewer_name: str = Field(default="Hiring Panel", min_length=1, max_length=128)
    interview_round: InterviewRound = "Technical Screen"
    meeting_link: str = Field(
        default="https://meet.google.com/sophtrix-interview", max_length=512
    )

    @field_validator("interview_date")
    @classmethod
    def _validate_date(cls, value: str) -> str:
        datetime.strptime(value.strip(), "%Y-%m-%d")
        return value.strip()

    @field_validator("start_time")
    @classmethod
    def _validate_time(cls, value: str) -> str:
        datetime.strptime(value.strip(), "%H:%M")
        return value.strip()


class InterviewPrepBrief(BaseModel):
    demonstrated_strengths: List[Dict[str, str]] = Field(default_factory=list)
    focus_areas: List[str] = Field(default_factory=list)
    interview_questions: List[str] = Field(default_factory=list)


class InterviewDraftResponse(BaseModel):
    session_id: str
    candidate_id: str
    candidate_name: str
    email_subject: str
    email_body: str
    prep_brief: InterviewPrepBrief
    suggested_schedule: InterviewScheduleInput


class InterviewConfirmRequest(InterviewScheduleInput):
    email_subject: Optional[str] = None
    email_body: Optional[str] = None
    reviewer: str = "Recruiter"


class InterviewConfirmResponse(BaseModel):
    session_id: str
    candidate_id: str
    status: str
    schedule: InterviewScheduleInput
    confirmed_at: str
    ics_content: str
    ics_filename: str
    review_history: List[Dict[str, Any]] = Field(default_factory=list)
