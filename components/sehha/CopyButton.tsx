"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers, and pages opened inside another app.
    const area = document.createElement("textarea");
    area.value = text;
    area.style.cssText = "position:fixed;top:0;opacity:0;font-size:16px";
    document.body.appendChild(area);
    area.select();
    try {
      return document.execCommand("copy");
    } catch {
      return false;
    } finally {
      area.remove();
    }
  }
}

/** Copies a value at once; the icon turns to a tick for a moment. With `children`, a labelled button. */
export function CopyButton({ text, label, done, children }: { text: string; label: string; done: string; children?: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  const Icon = copied ? Check : Copy;
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={async () => {
        if (!(await copy(text))) return;
        setCopied(true);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), 1500);
      }}
      className={`inline-flex shrink-0 items-center justify-center gap-1.5 text-xs font-bold transition ${children ? "rounded-full px-3 py-1" : "h-9 min-w-9 rounded-lg px-2"} ${
        copied ? "bg-emerald-600 text-white" : "bg-ink-50 text-ink-800 hover:bg-ink-100"
      }`}
    >
      <Icon className={children ? "h-3.5 w-3.5" : "h-4 w-4"} />
      {children && <span>{copied ? done : children}</span>}
      <span role="status" className="sr-only">
        {copied ? done : ""}
      </span>
    </button>
  );
}
