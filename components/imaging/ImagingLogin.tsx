"use client";

import { useState } from "react";
import { ArrowLeft, Box, Camera, FileText, KeyRound, Languages, Loader2, ShieldCheck } from "lucide-react";
import { isEn, tr } from "@/lib/imaging/lang";

/** Codes are 8 characters shown as XXXX-XXXX; typing fills the dash in. */
const formatCode = (v: string) => {
  const s = v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
  return s.length > 4 ? `${s.slice(0, 4)}-${s.slice(4)}` : s;
};

/** The other language's address of this same page (the key and codes work in both). */
function otherLangHref() {
  if (typeof window === "undefined") return "#";
  const path = window.location.pathname;
  return `${isEn() ? path.replace(/^\/en(?=\/)/, "") : `/en${path}`}${window.location.search}`;
}

/** The access-code screen of the secret link: the Dentera brand panel and the sign-in form. */
export function ImagingLogin({ linkKey }: { linkKey: string; local?: boolean }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ready = code.replace(/[^A-Z0-9]/g, "").length >= 6;
  const submit = async () => {
    setBusy(true);
    setError("");
    const r = await fetch(`/api/imaging/${linkKey}/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) }).catch(() => null);
    if (r?.ok) return window.location.reload();
    setBusy(false);
    setError(!r ? tr("لا يوجد اتصال بالإنترنت.") : r.status === 429 ? tr("محاولات كثيرة. انتظر ربع ساعة ثم حاول.") : tr("رمز الدخول غير صحيح."));
  };
  const features = [
    { icon: Camera, text: tr("صور وأشعة كل زيارة، مرتبة في خاناتها") },
    { icon: Box, text: tr("مسح ثلاثي الأبعاد ونماذج دراسية تلقائية") },
    { icon: FileText, text: tr("تقارير PDF ومنشورات قبل وبعد") },
  ];

  return (
    <div className="flex min-h-screen items-center justify-center p-4 sm:p-8">
      <div className="im-card grid w-full max-w-4xl overflow-hidden shadow-[0_24px_60px_-28px_rgba(20,20,128,0.35)] md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        {/* Brand panel: always Dentera navy, in light and dark mode alike. */}
        <section className="relative overflow-hidden bg-[#141480] px-7 py-7 text-[#fcf3e8] md:px-9 md:py-10">
          <img src="/brand/fingerprint-corner.svg" alt="" aria-hidden="true" className="pointer-events-none absolute -bottom-10 -end-10 w-64 opacity-[0.14] ltr:-scale-x-100" />
          <img src="/brand/dentera-logo-bone.png" alt={tr("دنتيرا")} width={784} height={327} className="h-10 w-auto md:h-12" />
          <h1 className="mt-6 text-2xl font-extrabold md:mt-10 md:text-3xl">{tr("ملف التصوير")}</h1>
          <p className="mt-2 max-w-xs text-sm leading-relaxed text-[#fcf3e8]/80">{tr("ملف حالات التقويم في مكان واحد، محفوظ في Google Drive الخاص بالعيادة.")}</p>
          <ul className="mt-7 hidden space-y-3 md:block">
            {features.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm">
                <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-white/10 text-[#5fd3e1]">
                  <Icon className="h-4 w-4" />
                </span>
                {text}
              </li>
            ))}
          </ul>
          <div className="mt-8 hidden h-1 w-16 rounded-full bg-[#0cb8cd] md:block" />
        </section>

        {/* Sign-in form. */}
        <form
          className="relative flex flex-col justify-center px-7 py-8 md:px-10 md:py-12"
          onSubmit={(e) => {
            e.preventDefault();
            if (ready && !busy) void submit();
          }}
        >
          <a href={otherLangHref()} lang={isEn() ? "ar" : "en"} className="im-btn im-btn-sm absolute end-4 top-4 !gap-1.5 text-xs">
            <Languages className="h-3.5 w-3.5" />
            {isEn() ? "العربية" : "English"}
          </a>
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--im-brand-soft)] text-[var(--im-brand-text)]">
            <KeyRound className="h-6 w-6" />
          </span>
          <h2 className="mt-4 text-xl font-extrabold">{tr("تسجيل الدخول")}</h2>
          <p className="im-muted mt-1 text-sm">{tr("أدخل رمز الدخول الخاص بك للمتابعة.")}</p>

          <label className="im-label mt-6" htmlFor="imaging-code">
            {tr("رمز الدخول")}
          </label>
          <input
            id="imaging-code"
            className="im-input mt-1.5 !h-14 text-center font-mono text-2xl font-bold tracking-[0.35em] placeholder:tracking-[0.35em] placeholder:text-[var(--im-slot)]"
            dir="ltr"
            inputMode="text"
            autoComplete="one-time-code"
            autoCapitalize="characters"
            spellCheck={false}
            autoFocus
            maxLength={9}
            value={code}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "imaging-code-error" : "imaging-code-help"}
            onChange={(e) => {
              setCode(formatCode(e.target.value));
              if (error) setError("");
            }}
            placeholder="XXXX-XXXX"
          />
          {error ? (
            <p id="imaging-code-error" role="alert" className="mt-2 rounded-lg px-3 py-2 text-sm font-semibold" style={{ color: "var(--im-bad)", background: "var(--im-bad-soft)" }}>
              {error}
            </p>
          ) : (
            <p id="imaging-code-help" className="im-muted mt-2 text-xs">
              {tr("الرمز خاص بك، تحصل عليه من إدارة دنتيرا.")}
            </p>
          )}

          <button className="im-btn im-btn-primary mt-6 !h-12 w-full text-base" disabled={busy || !ready}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {busy ? tr("جارٍ الدخول…") : tr("دخول")}
            {!busy && <ArrowLeft className="h-4 w-4 ltr:-scale-x-100" />}
          </button>

          <p className="im-muted mt-6 flex items-center gap-2 border-t border-[var(--im-line)] pt-4 text-xs">
            <ShieldCheck className="h-4 w-4 flex-shrink-0 text-[var(--im-good)]" />
            {tr("اتصال آمن، والجلسة خاصة بهذا الجهاز.")}
          </p>
        </form>
      </div>
    </div>
  );
}
