/** Links that open a chat or email. Kept apart from index.ts so client components can import it. */
import type { Channel } from "@/lib/classify";

export interface ContactOption {
  channel: Channel;
  /** For Viber the text must be pasted: its links can open a chat, not fill in a message. */
  target: string;
}

export function contactHref({ channel, target }: ContactOption, text: string, subject: string): string {
  const body = encodeURIComponent(text);
  switch (channel) {
    case "viber":
      return `viber://chat?number=${encodeURIComponent(target)}`;
    case "whatsapp":
      return `https://wa.me/${target.replace(/\D/g, "")}?text=${body}`;
    case "sms":
      return `sms:${target}?&body=${body}`;
    case "email":
      return `mailto:${target}?subject=${encodeURIComponent(subject)}&body=${body}`;
    case "call":
      return `tel:${target}`;
  }
}
