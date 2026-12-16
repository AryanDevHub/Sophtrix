import { useMemo } from "react";
import { createAvatar } from "@dicebear/core";
import { personas } from "@dicebear/collection";

interface CandidateAvatarProps {
  candidateId: string;
  displayName: string;
  blindMode: boolean;
  anonymousShortId: string;
  size?: "sm" | "md" | "lg";
}

const SIZE_MAP = {
  sm: "h-9 w-9 text-xs",
  md: "h-11 w-11 text-xs",
  lg: "h-14 w-14 text-sm",
};

export function CandidateAvatar({
  candidateId,
  displayName,
  blindMode,
  anonymousShortId,
  size = "md",
}: CandidateAvatarProps) {
  const dataUri = useMemo(() => {
    const avatar = createAvatar(personas, {
      seed: candidateId,
      backgroundColor: ["0e7490", "1d4ed8", "047857", "334155", "4338ca"],
      radius: 50,
    });
    return avatar.toDataUri();
  }, [candidateId]);

  const sizeClass = SIZE_MAP[size];

  if (blindMode) {
    return (
      <div
        className={`${sizeClass} shrink-0 rounded-full border border-violet-400/30 bg-violet-500/15 flex items-center justify-center font-mono font-semibold text-violet-800 dark:text-violet-200 select-none`}
        title="Blind Screening Active"
      >
        {anonymousShortId}
      </div>
    );
  }

  return (
    <img
      src={dataUri}
      alt={displayName}
      className={`${sizeClass} shrink-0 rounded-full border border-white/60 dark:border-white/15 shadow-sm object-cover`}
    />
  );
}
