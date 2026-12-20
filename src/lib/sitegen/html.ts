/** Tiny HTML templating: everything interpolated is escaped unless it comes from html`` or raw(). */
export class SafeHtml {
  constructor(readonly value: string) {}
  toString() {
    return this.value;
  }
}

export const raw = (value: string) => new SafeHtml(value);

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

type Value = string | number | SafeHtml | false | null | undefined | Value[];

function toHtml(v: Value): string {
  if (v === false || v === null || v === undefined) return "";
  if (Array.isArray(v)) return v.map(toHtml).join("");
  return v instanceof SafeHtml ? v.value : escapeHtml(String(v));
}

export function html(strings: TemplateStringsArray, ...values: Value[]): SafeHtml {
  return new SafeHtml(strings.reduce((out, s, i) => out + s + (i < values.length ? toHtml(values[i]) : ""), ""));
}
