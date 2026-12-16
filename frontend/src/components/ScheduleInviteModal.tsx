import { useEffect, useState } from "react";
import {
  CalendarCheck,
  Check,
  Copy,
  Download,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";
import { confirmInterviewInvite, draftInterviewInvite } from "../api";
import type {
  InterviewConfirmResponse,
  InterviewDraftResponse,
  InterviewRound,
  InterviewScheduleInput,
} from "../types";

interface ScheduleInviteModalProps {
  open: boolean;
  sessionId: string | null;
  candidateId: string | null;
  blindMode: boolean;
  onClose: () => void;
  onConfirmed: (confirmed: InterviewConfirmResponse) => void;
}

export function ScheduleInviteModal({
  open,
  sessionId,
  candidateId,
  blindMode,
  onClose,
  onConfirmed,
}: ScheduleInviteModalProps) {
  const [draft, setDraft] = useState<InterviewDraftResponse | null>(null);
  const [loadingDraft, setLoadingDraft] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [confirmed, setConfirmed] = useState<InterviewConfirmResponse | null>(
    null
  );
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [emailSubject, setEmailSubject] = useState("");
  const [emailBody, setEmailBody] = useState("");
  const [schedule, setSchedule] = useState<InterviewScheduleInput>({
    interview_date: "2026-12-18",
    start_time: "11:00",
    duration_minutes: 45,
    timezone: "Asia/Kolkata",
    interviewer_name: "Hiring Panel",
    interview_round: "Technical Screen",
    meeting_link: "https://meet.google.com/sophtrix-interview",
  });

  useEffect(() => {
    if (!open || !sessionId || !candidateId) return;
    let active = true;
    setLoadingDraft(true);
    setConfirmed(null);
    setCopied(false);
    setError(null);

    draftInterviewInvite(sessionId, candidateId, blindMode)
      .then((res) => {
        if (!active) return;
        setDraft(res);
        setEmailSubject(res.email_subject);
        setEmailBody(res.email_body);
        setSchedule(res.suggested_schedule);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to generate invite draft"
        );
      })
      .finally(() => {
        if (active) setLoadingDraft(false);
      });

    return () => {
      active = false;
    };
  }, [open, sessionId, candidateId, blindMode]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open || !sessionId || !candidateId) return null;

  const handleConfirm = async () => {
    setConfirming(true);
    setError(null);
    try {
      const res = await confirmInterviewInvite(sessionId, candidateId, {
        ...schedule,
        email_subject: emailSubject,
        email_body: emailBody,
      });
      setConfirmed(res);
      onConfirmed(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to confirm schedule"
      );
    } finally {
      setConfirming(false);
    }
  };

  const handleCopyEmail = async () => {
    await navigator.clipboard.writeText(
      `Subject: ${emailSubject}\n\n${emailBody}`
    );
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadIcs = () => {
    if (!confirmed) return;
    const blob = new Blob([confirmed.ics_content], {
      type: "text/calendar;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = confirmed.ics_filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-sm p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Prepare and Schedule Interview"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel-strong w-full max-w-4xl rounded-3xl overflow-hidden flex flex-col max-h-[90vh] shadow-2xl animate-fade-slide">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--glass-border)] px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Prepare & Schedule Interview
              {draft ? ` — ${draft.candidate_name}` : ""}
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Draft-first workflow: review the evidence-linked prep brief and confirm before updating pipeline status.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-xl p-1.5 text-[var(--text-secondary)] hover:bg-[var(--glass-subtle-bg)] hover:text-[var(--text-primary)] transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200">
              {error}
            </div>
          )}

          {loadingDraft ? (
            <div className="flex items-center justify-center py-12 gap-2 text-xs text-[var(--text-secondary)]">
              <Loader2 className="h-4 w-4 animate-spin text-violet-500" />
              Generating evidence-grounded interview prep brief...
            </div>
          ) : (
            draft && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Left: Interview Prep Brief */}
                <div className="lg:col-span-5 space-y-4">
                  <div className="glass-subtle rounded-2xl p-4 space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                      <Sparkles className="h-3.5 w-3.5" />
                      Structured Interview Prep Brief
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-[var(--text-primary)]">
                        Demonstrated Strengths (Verify Depth)
                      </div>
                      {draft.prep_brief.demonstrated_strengths.length > 0 ? (
                        <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                          {draft.prep_brief.demonstrated_strengths.map((s) => (
                            <div
                              key={s.skill}
                              className="rounded-xl border border-[var(--glass-border)] bg-[var(--glass-bg)] p-2.5 text-[11px]"
                            >
                              <div className="font-semibold text-emerald-700 dark:text-emerald-300">
                                {s.skill} ({s.section})
                              </div>
                              <div className="text-[var(--text-secondary)] italic line-clamp-2">
                                “{s.snippet}”
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-[var(--text-muted)]">
                          No demonstrated snippets captured.
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-[var(--text-primary)]">
                        Suggested Focus Areas
                      </div>
                      {draft.prep_brief.focus_areas.length > 0 ? (
                        <ul className="list-disc pl-4 space-y-1 text-[11px] text-amber-700 dark:text-amber-300">
                          {draft.prep_brief.focus_areas.slice(0, 4).map((f, i) => (
                            <li key={i}>{f}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-[11px] text-[var(--text-muted)]">
                          No major requirement gaps flagged.
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-[var(--text-primary)]">
                        Evidence-Linked Questions
                      </div>
                      <ul className="list-disc pl-4 space-y-1 text-[11px] text-[var(--text-secondary)]">
                        {draft.prep_brief.interview_questions
                          .slice(0, 3)
                          .map((q, i) => (
                            <li key={i}>{q}</li>
                          ))}
                      </ul>
                    </div>
                  </div>
                </div>

                {/* Right: Schedule Form & Editable Email */}
                <div className="lg:col-span-7 space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="block text-[11px] text-[var(--text-secondary)]">
                        Date (YYYY-MM-DD)
                      </label>
                      <input
                        type="date"
                        value={schedule.interview_date}
                        onChange={(e) =>
                          setSchedule({
                            ...schedule,
                            interview_date: e.target.value,
                          })
                        }
                        className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-subtle-bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)] focus:border-violet-500/60 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] text-[var(--text-secondary)]">
                        Start Time (HH:MM)
                      </label>
                      <input
                        type="time"
                        value={schedule.start_time}
                        onChange={(e) =>
                          setSchedule({ ...schedule, start_time: e.target.value })
                        }
                        className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-subtle-bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)] focus:border-violet-500/60 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] text-[var(--text-secondary)]">
                        Duration
                      </label>
                      <select
                        value={schedule.duration_minutes}
                        onChange={(e) =>
                          setSchedule({
                            ...schedule,
                            duration_minutes: Number(e.target.value) as
                              | 30
                              | 45
                              | 60,
                          })
                        }
                        className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-subtle-bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)] focus:border-violet-500/60 focus:outline-none"
                      >
                        <option value={30}>30 min</option>
                        <option value={45}>45 min</option>
                        <option value={60}>60 min</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] text-[var(--text-secondary)]">
                        Timezone
                      </label>
                      <input
                        type="text"
                        value={schedule.timezone}
                        onChange={(e) =>
                          setSchedule({ ...schedule, timezone: e.target.value })
                        }
                        className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-subtle-bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)] focus:border-violet-500/60 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] text-[var(--text-secondary)]">
                        Round
                      </label>
                      <select
                        value={schedule.interview_round}
                        onChange={(e) =>
                          setSchedule({
                            ...schedule,
                            interview_round: e.target.value as InterviewRound,
                          })
                        }
                        className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-subtle-bg)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-violet-500/60 focus:outline-none"
                      >
                        <option value="Technical Screen">Technical Screen</option>
                        <option value="System Design">System Design</option>
                        <option value="Hiring Manager">Hiring Manager</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] text-[var(--text-secondary)]">
                        Interviewer
                      </label>
                      <input
                        type="text"
                        value={schedule.interviewer_name}
                        onChange={(e) =>
                          setSchedule({
                            ...schedule,
                            interviewer_name: e.target.value,
                          })
                        }
                        className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-subtle-bg)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-violet-500/60 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] text-[var(--text-secondary)]">
                      Meeting Link
                    </label>
                    <input
                      type="text"
                      value={schedule.meeting_link}
                      onChange={(e) =>
                        setSchedule({ ...schedule, meeting_link: e.target.value })
                      }
                      className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-subtle-bg)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)] focus:border-violet-500/60 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] text-[var(--text-secondary)]">
                      Editable Email Subject
                    </label>
                    <input
                      type="text"
                      value={emailSubject}
                      onChange={(e) => setEmailSubject(e.target.value)}
                      className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-subtle-bg)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] focus:border-violet-500/60 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] text-[var(--text-secondary)]">
                      Editable Invitation Email Body
                    </label>
                    <textarea
                      rows={6}
                      value={emailBody}
                      onChange={(e) => setEmailBody(e.target.value)}
                      className="w-full rounded-xl border border-[var(--glass-border)] bg-[var(--glass-subtle-bg)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-violet-500/60 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            )
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--glass-border)] px-6 py-4">
          <div className="flex items-center gap-2">
            {confirmed && (
              <>
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="glass-subtle inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-sky-500/45 transition"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copied ? "Copied Email" : "Copy Invitation Email"}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadIcs}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/35 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300 hover:bg-sky-500/25 transition"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download .ics Calendar Invite
                </button>
              </>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--glass-subtle-bg)] hover:text-[var(--text-primary)] transition"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={confirming || loadingDraft || !draft}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-sky-500 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:opacity-95 disabled:opacity-40 transition"
            >
              {confirming ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CalendarCheck className="h-3.5 w-3.5" />
              )}
              Confirm Schedule & Generate Calendar Invite
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
