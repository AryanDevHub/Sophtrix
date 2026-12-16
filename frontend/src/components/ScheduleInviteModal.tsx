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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
      <div className="w-full max-w-4xl rounded-xl border border-[#1E293B] bg-[#111827] text-slate-100 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1E293B] px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Prepare & Schedule Interview
              {draft ? ` — ${draft.candidate_name}` : ""}
            </h2>
            <p className="text-xs text-slate-400">
              Draft-first workflow: review the evidence-linked prep brief and confirm before updating pipeline status.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-[#1E293B] hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          {loadingDraft ? (
            <div className="flex items-center justify-center py-12 gap-2 text-xs text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
              Generating evidence-grounded interview prep brief...
            </div>
          ) : (
            draft && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Left: Interview Prep Brief */}
                <div className="lg:col-span-5 space-y-4">
                  <div className="rounded-xl border border-[#1E293B] bg-[#090D16] p-4 space-y-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-400">
                      <Sparkles className="h-3.5 w-3.5" />
                      Structured Interview Prep Brief
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-slate-300">
                        Demonstrated Strengths (Verify Depth)
                      </div>
                      {draft.prep_brief.demonstrated_strengths.length > 0 ? (
                        <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                          {draft.prep_brief.demonstrated_strengths.map((s) => (
                            <div
                              key={s.skill}
                              className="rounded-md border border-[#1E293B] bg-[#111827] p-2 text-[11px]"
                            >
                              <div className="font-semibold text-emerald-300">
                                {s.skill} ({s.section})
                              </div>
                              <div className="text-slate-400 italic line-clamp-2">
                                “{s.snippet}”
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500">
                          No demonstrated snippets captured.
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-slate-300">
                        Suggested Focus Areas
                      </div>
                      {draft.prep_brief.focus_areas.length > 0 ? (
                        <ul className="list-disc pl-4 space-y-1 text-[11px] text-amber-300/90">
                          {draft.prep_brief.focus_areas.slice(0, 4).map((f, i) => (
                            <li key={i}>{f}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-[11px] text-slate-500">
                          No major requirement gaps flagged.
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-slate-300">
                        Evidence-Linked Questions
                      </div>
                      <ul className="list-disc pl-4 space-y-1 text-[11px] text-slate-400">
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
                      <label className="block text-[11px] text-slate-400">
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
                        className="w-full rounded-lg border border-[#1E293B] bg-[#090D16] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-emerald-500/60 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] text-slate-400">
                        Start Time (HH:MM)
                      </label>
                      <input
                        type="time"
                        value={schedule.start_time}
                        onChange={(e) =>
                          setSchedule({ ...schedule, start_time: e.target.value })
                        }
                        className="w-full rounded-lg border border-[#1E293B] bg-[#090D16] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-emerald-500/60 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] text-slate-400">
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
                        className="w-full rounded-lg border border-[#1E293B] bg-[#090D16] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-emerald-500/60 focus:outline-none"
                      >
                        <option value={30}>30 min</option>
                        <option value={45}>45 min</option>
                        <option value={60}>60 min</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] text-slate-400">
                        Timezone
                      </label>
                      <input
                        type="text"
                        value={schedule.timezone}
                        onChange={(e) =>
                          setSchedule({ ...schedule, timezone: e.target.value })
                        }
                        className="w-full rounded-lg border border-[#1E293B] bg-[#090D16] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-emerald-500/60 focus:outline-none"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] text-slate-400">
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
                        className="w-full rounded-lg border border-[#1E293B] bg-[#090D16] px-2.5 py-1.5 text-xs text-slate-100 focus:border-emerald-500/60 focus:outline-none"
                      >
                        <option value="Technical Screen">Technical Screen</option>
                        <option value="System Design">System Design</option>
                        <option value="Hiring Manager">Hiring Manager</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] text-slate-400">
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
                        className="w-full rounded-lg border border-[#1E293B] bg-[#090D16] px-2.5 py-1.5 text-xs text-slate-100 focus:border-emerald-500/60 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] text-slate-400">
                      Meeting Link
                    </label>
                    <input
                      type="text"
                      value={schedule.meeting_link}
                      onChange={(e) =>
                        setSchedule({ ...schedule, meeting_link: e.target.value })
                      }
                      className="w-full rounded-lg border border-[#1E293B] bg-[#090D16] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-emerald-500/60 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] text-slate-400">
                      Editable Email Subject
                    </label>
                    <input
                      type="text"
                      value={emailSubject}
                      onChange={(e) => setEmailSubject(e.target.value)}
                      className="w-full rounded-lg border border-[#1E293B] bg-[#090D16] px-2.5 py-1.5 text-xs text-slate-100 focus:border-emerald-500/60 focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] text-slate-400">
                      Editable Invitation Email Body
                    </label>
                    <textarea
                      rows={6}
                      value={emailBody}
                      onChange={(e) => setEmailBody(e.target.value)}
                      className="w-full rounded-lg border border-[#1E293B] bg-[#090D16] px-3 py-2 text-xs text-slate-100 focus:border-emerald-500/60 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            )
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1E293B] bg-[#090D16] px-6 py-3.5">
          <div className="flex items-center gap-2">
            {confirmed && (
              <>
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#111827] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-500/40"
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copied ? "Copied Email" : "Copy Invitation Email"}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadIcs}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/25"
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
              className="rounded-lg px-3.5 py-1.5 text-xs font-medium text-slate-400 hover:bg-[#1E293B] hover:text-slate-100"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={confirming || loadingDraft || !draft}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-40"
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
