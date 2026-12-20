"use client";

import { useFormStatus } from "react-dom";

export function SubmitButton({ label, pendingLabel, secondary = false }: { label: string; pendingLabel: string; secondary?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium hover:opacity-90 disabled:opacity-50 ${
        secondary ? "border" : "bg-foreground text-background"
      }`}
    >
      {pending ? pendingLabel : label}
    </button>
  );
}
