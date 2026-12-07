import Link from "next/link";

/**
 * Privacy link on every public form, and the acknowledgement box when the requireConsent
 * setting is on (FR-ENQ-010).
 */
export function ConsentField({
  required,
  dealershipName,
  error,
}: {
  required: boolean;
  dealershipName: string;
  error?: string;
}) {
  const privacy = (
    <Link
      href="/privacy"
      className="text-electric-300 underline underline-offset-4"
      target="_blank"
    >
      Privacy notice
    </Link>
  );
  if (!required) {
    return (
      <p className="text-text-subtle text-xs">
        We use your details only to reply to you. See our {privacy}.
      </p>
    );
  }
  return (
    <div className="space-y-1.5">
      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          name="consent"
          value="true"
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "f-consent-error" : undefined}
          className="accent-electric-500 mt-0.5 size-4 shrink-0"
        />
        <span className="text-text-muted">
          I agree that {dealershipName} may use these details to contact me about this request, as
          described in the {privacy}.
        </span>
      </label>
      {error && (
        <p id="f-consent-error" className="text-danger text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
