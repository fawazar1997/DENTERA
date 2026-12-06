"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import { tr } from "@/lib/imaging/lang";

/** The access-code screen of the secret link. */
export function ImagingLogin({ linkKey }: { linkKey: string; local?: boolean }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async () => {
    setBusy(true);
    setError("");
    const r = await fetch(`/api/imaging/${linkKey}/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) }).catch(() => null);
    if (r?.ok) return window.location.reload();
    setBusy(false);
    setError(!r ? tr("لا يوجد اتصال بالإنترنت.") : r.status === 429 ? tr("محاولات كثيرة. انتظر ربع ساعة ثم حاول.") : tr("رمز الدخول غير صحيح."));
  };
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <form
        className="im-card w-full max-w-sm p-6 text-center shadow-sm"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p className="im-brand-text text-3xl font-black">{tr("دنتيرا")}</p>
        <p className="im-ink2 mt-1 font-semibold">{tr("ملف التصوير")}</p>
        <label className="im-label mt-6 text-start">
          {tr("رمز الدخول")}
          <input
            className="im-input mt-1 text-center text-lg tracking-[0.3em]"
            dir="ltr"
            autoComplete="one-time-code"
            autoCapitalize="characters"
            autoFocus
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="XXXX-XXXX"
          />
        </label>
        {error && (
          <p role="alert" className="mt-3 text-sm font-semibold" style={{ color: "var(--im-bad)" }}>
            {error}
          </p>
        )}
        <button className="im-btn im-btn-primary mt-5 w-full" disabled={busy || code.replace(/[^A-Z0-9]/gi, "").length < 6}>
          <KeyRound className="h-4 w-4" />
          {busy ? tr("جارٍ الدخول…") : tr("دخول")}
        </button>
        <p className="im-muted mt-4 text-xs">{tr("الرمز خاص بك، تحصل عليه من إدارة دنتيرا.")}</p>
      </form>
    </div>
  );
}
