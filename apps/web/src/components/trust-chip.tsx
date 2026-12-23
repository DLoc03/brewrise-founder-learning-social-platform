import { ShieldIcon } from "./icons";
import { isTrustLabel } from "@/lib/profile";

/**
 * Provenance chip. The localized label comes from the existing
 * projects.trust messages (self_declared / document_checked /
 * confirmed_by_related_party / system_recorded) — one wording everywhere.
 * Teal is reserved for checked/confirmed/system trust states; a
 * self-declared claim stays muted. Unknown keys render nothing rather
 * than leaking a raw enum to the screen.
 */
export function TrustChip({
  trustLabel,
  label,
}: {
  trustLabel: string | null | undefined;
  label: string;
}) {
  if (!isTrustLabel(trustLabel)) return null;
  const trusted = trustLabel !== "self_declared";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
        trusted ? "bg-teal-brand/10 text-teal-brand" : "bg-mist text-ink/60"
      }`}
    >
      <ShieldIcon className="h-3.5 w-3.5" />
      {label}
    </span>
  );
}
