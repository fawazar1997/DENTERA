"use client";

import { forwardRef, useImperativeHandle, useRef, useState } from "react";
import { ImageUp, Loader2, PenLine, Bookmark } from "lucide-react";
import type { EsignText } from "@/lib/esignText";
import { prepareSignatureUploadAction } from "@/lib/esignSignActions";
import { SignaturePad, type SignaturePadHandle } from "./SignaturePad";

type Method = "saved" | "draw" | "upload";

/** What the page signs with: the saved signature, or an image (drawn or uploaded). */
export type ChosenSignature = { ok: true; useSaved: boolean; png?: string; saveMine: boolean } | { ok: false; message: string };
export type SignatureChooserHandle = { read: () => ChosenSignature };

/** A checkerboard, so a transparent background shows as transparent. */
const CHECKER = {
  backgroundImage: "conic-gradient(#eef0f4 25%, #ffffff 0 50%, #eef0f4 0 75%, #ffffff 0)",
  backgroundSize: "16px 16px",
};

/**
 * How the signer signs, for every signer: draw now, or upload a signature image they keep (a PNG
 * with no background, or a picture of it on white paper, cleaned on the server and previewed).
 * Signers saved in the control panel with a signature also get «توقيعي المحفوظ».
 */
export const SignatureChooser = forwardRef<
  SignatureChooserHandle,
  { token: string; all?: boolean; t: EsignText; savedSignature?: string; canSave?: boolean; /** The signer changed how they sign (an old message no longer applies). */ onChange?: () => void }
>(function SignatureChooser({ token, all = false, t, savedSignature, canSave = false, onChange }, ref) {
  const [method, setMethod] = useState<Method>(savedSignature ? "saved" : "draw");
  const [uploaded, setUploaded] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [saveMine, setSaveMine] = useState(false);
  const pad = useRef<SignaturePadHandle>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useImperativeHandle(ref, () => ({
    read: () => {
      if (method === "saved" && savedSignature) return { ok: true, useSaved: true, saveMine: false };
      if (method === "upload") return uploaded ? { ok: true, useSaved: false, png: uploaded, saveMine } : { ok: false, message: t.needUpload };
      const png = pad.current?.toPng();
      return png ? { ok: true, useSaved: false, png, saveMine } : { ok: false, message: t.needDrawing };
    },
  }));

  async function upload(file: File | undefined) {
    if (!file) return;
    setUploadError("");
    onChange?.();
    setUploading(true);
    const form = new FormData();
    form.set("token", token);
    if (all) form.set("all", "1");
    form.set("image", file);
    const result = await prepareSignatureUploadAction(form).catch(() => ({ ok: false as const, error: "upload" as const }));
    setUploading(false);
    if (fileInput.current) fileInput.current.value = "";
    if (result.ok) setUploaded(result.png);
    else setUploadError(result.error === "turn" ? t.turnChanged : t.uploadFailed);
  }

  const methods: { key: Method; label: string; icon: typeof PenLine }[] = [
    ...(savedSignature ? [{ key: "saved" as const, label: t.methodSaved, icon: Bookmark }] : []),
    { key: "draw", label: t.methodDraw, icon: PenLine },
    { key: "upload", label: t.methodUpload, icon: ImageUp },
  ];

  return (
    <div className="mt-4">
      <div role="tablist" className={`grid gap-1 rounded-xl bg-ink-50 p-1 text-xs font-bold ${methods.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
        {methods.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={method === key}
            onClick={() => {
              setMethod(key);
              onChange?.();
            }}
            className={`flex min-h-[2.75rem] items-center justify-center gap-1 rounded-lg px-1.5 py-2 text-center leading-tight transition ${method === key ? "bg-white text-ink-950 shadow" : "text-ink-500"}`}
          >
            <Icon className="h-3.5 w-3.5 flex-shrink-0" />
            {label}
          </button>
        ))}
      </div>

      {method === "saved" && savedSignature && (
        <div className="mt-3 rounded-xl border-2 border-primary-300 bg-white p-4">
          <p className="text-xs font-bold text-ink-500">{t.savedSigTitle}</p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={savedSignature} alt={t.savedSigTitle} className="mx-auto mt-2 h-28 w-auto max-w-full object-contain" />
        </div>
      )}

      {method === "draw" && (
        <div className="mt-3">
          <SignaturePad ref={pad} labels={{ hint: t.drawHere, clear: t.clear }} />
        </div>
      )}

      {method === "upload" && (
        <div className="mt-3">
          <input
            ref={fileInput}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            id={`sig-upload-${all ? "all" : "one"}`}
            onChange={(e) => upload(e.target.files?.[0])}
          />
          {uploaded ? (
            <div className="rounded-xl border-2 border-primary-300 p-3">
              <p className="text-xs font-bold text-ink-500">{t.uploadPreview}</p>
              <div className="mt-2 rounded-lg p-2" style={CHECKER}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={uploaded} alt={t.uploadPreview} className="mx-auto h-28 w-auto max-w-full object-contain" />
              </div>
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-ink-500">{t.uploadHint}</p>
          )}
          <label
            htmlFor={`sig-upload-${all ? "all" : "one"}`}
            className={`btn-outline mt-3 w-full cursor-pointer ${uploading ? "pointer-events-none opacity-70" : ""}`}
          >
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageUp className="h-4 w-4" />}
            {uploading ? t.uploadBusy : uploaded ? t.uploadChange : t.uploadChoose}
          </label>
          {uploadError && (
            <p role="alert" className="mt-2 rounded-lg bg-accent-100 px-3 py-2 text-xs font-bold text-ink-900">
              {uploadError}
            </p>
          )}
        </div>
      )}

      {canSave && !savedSignature && method !== "saved" && (
        <label className="mt-3 flex items-start gap-2 text-sm text-ink-700">
          <input type="checkbox" checked={saveMine} onChange={(e) => setSaveMine(e.target.checked)} className="mt-0.5 h-4 w-4 flex-shrink-0 accent-primary-600" />
          {t.saveMine}
        </label>
      )}
    </div>
  );
});
