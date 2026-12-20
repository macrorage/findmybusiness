"use client";

import { useState } from "react";
import { contactHref, type ContactOption } from "@/lib/outreach/links";

export interface MessageLabels {
  copy: string;
  copied: string;
  copyFailed: string;
  open: Record<ContactOption["channel"], string>;
  pasteHint: string;
  editHint: string;
}

/**
 * An editable message with copy and open buttons. Opening only fills in the chat or email:
 * the human presses send there.
 */
export function MessageBox({
  title,
  text: initial,
  subject,
  options,
  enabled,
  labels,
}: {
  title: string;
  text: string;
  subject: string;
  options: ContactOption[];
  enabled: boolean;
  labels: MessageLabels;
}) {
  const [text, setText] = useState(initial);
  const [status, setStatus] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus(labels.copied);
    } catch {
      setStatus(labels.copyFailed);
    }
  }

  const button = "rounded-md border px-3 py-1.5 text-sm font-medium hover:opacity-80 disabled:opacity-40";
  const usable = options.filter((o) => o.channel !== "call");
  return (
    <div className="grid gap-2">
      <label className="grid gap-1 text-sm">
        <span className="font-medium">{title}</span>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={7}
          // Grows with the text: the whole message must be visible for review.
          className="field-sizing-content min-h-40 rounded-md border bg-transparent px-3 py-2 text-base leading-relaxed"
        />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={copy} disabled={!enabled} className={button}>
          {labels.copy}
        </button>
        {usable.map((o) => (
          <button
            key={o.channel}
            type="button"
            disabled={!enabled}
            className={button}
            onClick={async () => {
              // Viber can't take a text from a link, so put it on the clipboard first.
              if (o.channel === "viber") await copy();
              const href = contactHref(o, text, subject);
              if (href.startsWith("https:")) window.open(href, "_blank", "noopener");
              else window.location.href = href;
            }}
          >
            {labels.open[o.channel]}
          </button>
        ))}
        <span role="status" className="text-sm opacity-80">
          {status}
        </span>
      </div>
      <p className="text-sm opacity-70">
        {usable.some((o) => o.channel === "viber") && `${labels.pasteHint} `}
        {labels.editHint}
      </p>
    </div>
  );
}
