"use client";

import { setKnownDoctors } from "@/lib/imaging/client/doctors";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CloudOff,
  CloudUpload,
  Languages,
  LogOut,
  Users,
} from "lucide-react";
import {
  ApiRepo,
  LocalRepo,
  RepoError,
  type Me,
  type Repo,
} from "@/lib/imaging/client/repo";
import { UploadQueue, type QueueState } from "@/lib/imaging/client/uploads";
import {
  DEFAULT_CASE_TYPES,
  initials,
  type Patient,
} from "@/lib/imaging/types";
import { DialogsProvider, errorText, useToast } from "./ui";
import { PatientsPage } from "./PatientsPage";
import { PatientForm } from "./PatientForm";
import { PatientPage, type PatientContext, type VisitTab } from "./PatientPage";
import { isEn, tr } from "@/lib/imaging/lang";

export type AppContext = {
  repo: Repo;
  queue: UploadQueue;
  me: Me;
  linkKey: string;
  pending: QueueState["items"];
  openPost?: (ctx: PatientContext) => void;
};

type Route = { p?: string; v?: string; t: VisitTab };
const TABS: VisitTab[] = ["files", "slots", "xrays", "scans"];
const readRoute = (): Route => {
  const q = new URLSearchParams(window.location.search);
  const t = q.get("t") as VisitTab | null;
  return {
    p: q.get("p") ?? undefined,
    v: q.get("v") ?? undefined,
    t: t && TABS.includes(t) ? t : "slots",
  };
};

/** Dentera Imaging: the app shell (side rail, patients page, patient page). */
export function ImagingApp(props: {
  linkKey: string;
  local?: boolean;
  renderTab: (tab: VisitTab, ctx: PatientContext, app: AppContext) => ReactNode;
  renderActions?: (ctx: PatientContext, app: AppContext) => ReactNode;
  renderPosts?: (ctx: PatientContext, app: AppContext) => ReactNode;
}) {
  return (
    <DialogsProvider>
      <Shell {...props} />
    </DialogsProvider>
  );
}

function Shell({
  linkKey,
  local,
  renderTab,
  renderActions,
  renderPosts,
}: Parameters<typeof ImagingApp>[0]) {
  const toast = useToast();
  const repo = useMemo<Repo>(
    () => (local ? new LocalRepo() : new ApiRepo(linkKey)),
    [linkKey, local],
  );
  const queue = useMemo(
    () => new UploadQueue(repo, local ? `local-${linkKey}` : linkKey),
    [repo, linkKey, local],
  );
  const [me, setMe] = useState<Me | null>(null);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [caseTypes, setCaseTypes] = useState<string[]>(DEFAULT_CASE_TYPES);
  const [loading, setLoading] = useState(true);
  const [fatal, setFatal] = useState<string | null>(null);
  const [route, setRoute] = useState<Route>({ t: "slots" });
  const [wide, setWide] = useState(false);
  const [creating, setCreating] = useState(false);
  const [hide, setHide] = useState(false);
  const [online, setOnline] = useState(true);
  const [q, setQ] = useState<QueueState>({ waiting: 0, failed: 0, items: [] });
  const [filesVersion, setFilesVersion] = useState(0);

  const navigate = useCallback(
    (to: Partial<Route>) => {
      setRoute((r) => {
        const next = { ...r, ...to };
        if ("p" in to && !("v" in to)) next.v = undefined;
        const s = new URLSearchParams();
        if (next.p) s.set("p", next.p);
        if (next.v) s.set("v", next.v);
        if (next.t !== "slots") s.set("t", next.t);
        if (local) s.set("local", "1");
        window.history.pushState(
          null,
          "",
          `${window.location.pathname}${s.toString() ? `?${s}` : ""}`,
        );
        return next;
      });
      window.scrollTo(0, 0);
    },
    [local],
  );

  useEffect(() => {
    setRoute(readRoute());
    const pop = () => setRoute(readRoute());
    window.addEventListener("popstate", pop);
    try {
      setHide(localStorage.getItem("im-hide") === "1");
      setWide(localStorage.getItem("im-rail") === "1");
    } catch {
      // Storage blocked: defaults.
    }
    const on = () => setOnline(navigator.onLine);
    on();
    window.addEventListener("online", on);
    window.addEventListener("offline", on);
    return () => {
      window.removeEventListener("popstate", pop);
      window.removeEventListener("online", on);
      window.removeEventListener("offline", on);
    };
  }, []);

  const loadPatients = useCallback(async () => {
    try {
      setPatients(await repo.listPatients());
    } catch (e) {
      const code = e instanceof RepoError ? e.code : "";
      if (code === "signed-out") window.location.reload();
      else toast(errorText(code), "error");
    } finally {
      setLoading(false);
    }
  }, [repo, toast]);

  useEffect(() => {
    repo
      .me()
      .then((m) => {
        setKnownDoctors(m.doctors ?? []);
        setMe(m);
        if (!m.ready) return setFatal("no-folder");
        void loadPatients();
        void repo
          .caseTypes()
          .then(setCaseTypes)
          .catch(() => undefined);
      })
      .catch((e) =>
        e instanceof RepoError && e.code === "signed-out"
          ? window.location.reload()
          : setFatal(e instanceof RepoError ? e.code : "server"),
      );
  }, [repo, loadPatients]);

  useEffect(() => {
    const focus = () => me?.ready && void loadPatients();
    window.addEventListener("focus", focus);
    return () => window.removeEventListener("focus", focus);
  }, [me, loadPatients]);

  useEffect(() => queue.onChange(setQ), [queue]);
  useEffect(
    () =>
      queue.onDone((file) => {
        if (file.patientId === route.p) setFilesVersion((n) => n + 1);
        setPatients((ps) =>
          ps.map((p) =>
            p.id === file.patientId
              ? { ...p, updatedAt: new Date().toISOString() }
              : p,
          ),
        );
      }),
    [queue, route.p],
  );

  const remember = (k: string, v: boolean) => {
    try {
      localStorage.setItem(k, v ? "1" : "0");
    } catch {
      // Not kept.
    }
  };
  const setHidden = (v: boolean) => (setHide(v), remember("im-hide", v));
  const doctors = me?.doctors ?? [];
  const signOut = async () => {
    await fetch(`/api/imaging/${linkKey}/login`, { method: "DELETE" }).catch(
      () => undefined,
    );
    window.location.reload();
  };

  if (fatal)
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="im-card max-w-md p-6 text-center">
          <AlertTriangle
            className="mx-auto h-8 w-8"
            style={{ color: "var(--im-warn)" }}
          />
          <p className="mt-3 font-bold">{errorText(fatal)}</p>
        </div>
      </div>
    );
  const app: AppContext | null = me
    ? { repo, queue, me, linkKey, pending: q.items }
    : null;

  const langHref = (() => {
    if (typeof window === "undefined") return "#";
    const path = window.location.pathname;
    const next = isEn() ? path.replace(/^\/en(?=\/)/, "") : `/en${path}`;
    return `${next}${window.location.search}`;
  })();
  const myName = me ? (isEn() && me.nameEn ? me.nameEn : me.name) : "";

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      {/* Phones: a slim top bar in place of the side rail. */}
      <header
        className="sticky top-0 z-30 flex h-12 items-center gap-1.5 border-b px-3 md:hidden"
        style={{ background: "var(--im-surface)", borderColor: "var(--im-line)" }}
      >
        <button className="flex min-w-0 items-center gap-2" onClick={() => navigate({ p: undefined })} aria-label={tr("المرضى")}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/dentera-mark.svg" alt="" className="h-6 w-auto" />
          <span className="truncate text-sm font-extrabold">{tr("ملف التصوير")}</span>
        </button>
        <span className="flex-1" />
        <SyncChip online={online} q={q} local={repo.kind === "local"} wide={false} onRetry={() => void queue.retryFailed()} />
        <a className="im-icon-btn !h-8 !w-8" href={langHref} lang={isEn() ? "ar" : "en"} aria-label={isEn() ? "العربية" : "English"} title={isEn() ? "العربية" : "English"}>
          <Languages className="h-4 w-4" />
        </a>
        {me && (
          <>
            <span className="im-avatar !h-8 !w-8 text-[11px]" style={{ background: "var(--im-brand)", color: "var(--im-on-brand)" }} title={myName}>
              {initials(myName)}
            </span>
            <button className="im-icon-btn !h-8 !w-8" onClick={() => void signOut()} aria-label={tr("تسجيل الخروج")} title={tr("تسجيل الخروج")}>
              <LogOut className="h-4 w-4" />
            </button>
          </>
        )}
      </header>
      {/* Side rail (the start side): the mark, the menu, upload status and the signed-in person. */}
      <aside
        className={`sticky top-0 hidden h-screen flex-shrink-0 flex-col border-e py-3 transition-[width] md:flex ${wide ? "w-52" : "w-[60px]"}`}
        style={{
          background: "var(--im-surface)",
          borderColor: "var(--im-line)",
        }}
      >
        <div
          className={`flex items-center gap-2 px-3 ${wide ? "justify-between" : "flex-col"}`}
        >
          <span className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/dentera-mark.svg"
              alt={tr("دنتيرا")}
              className="h-7 w-auto"
            />
            {wide && (
              <span className="text-sm font-extrabold">{tr("ملف التصوير")}</span>
            )}
          </span>
          <button
            className="im-icon-btn !h-8 !w-8"
            onClick={() => (setWide(!wide), remember("im-rail", !wide))}
            aria-label={wide ? tr("تصغير القائمة") : tr("توسيع القائمة")}
          >
            {wide ? (
              <ChevronRight className="h-4 w-4 ltr:-scale-x-100" />
            ) : (
              <ChevronLeft className="h-4 w-4 ltr:-scale-x-100" />
            )}
          </button>
        </div>
        {wide && (
          <p className="im-muted mt-4 px-4 text-[11px] font-bold">{tr("القائمة")}</p>
        )}
        <nav className="mt-2 flex flex-col gap-1 px-2">
          <button
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold ${!route.p ? "bg-[var(--im-surface-2)]" : "im-ink2 hover:bg-[var(--im-surface-2)]"}`}
            onClick={() => navigate({ p: undefined })}
            aria-current={!route.p ? "page" : undefined}
            title={tr("المرضى")}
          >
            <Users className="h-5 w-5 flex-shrink-0" />
            {wide && tr("المرضى")}
          </button>
        </nav>
        <div className="mt-auto flex flex-col gap-2 px-2">
          <a
            className={`flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-bold hover:bg-[var(--im-surface-2)] ${wide ? "" : "justify-center"}`}
            href={langHref}
            title={isEn() ? "العربية" : "English"}
            lang={isEn() ? "ar" : "en"}
          >
            <Languages className="h-4 w-4 flex-shrink-0" />
            {wide ? (isEn() ? "العربية" : "English") : <span className="sr-only">{isEn() ? "العربية" : "English"}</span>}
          </a>
          <SyncChip
            online={online}
            q={q}
            local={repo.kind === "local"}
            wide={wide}
            onRetry={() => void queue.retryFailed()}
          />
          {me && (
            <div
              className={`flex items-center gap-2 border-t pt-3 ${wide ? "px-1" : "flex-col"}`}
              style={{ borderColor: "var(--im-line)" }}
            >
              <span
                className="im-avatar !h-8 !w-8"
                style={{
                  background: "var(--im-brand)",
                  color: "var(--im-on-brand)",
                }}
                title={isEn() && me.nameEn ? me.nameEn : me.name}
              >
                {initials(isEn() && me.nameEn ? me.nameEn : me.name)}
              </span>
              {wide && (
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">
                    {isEn() && me.nameEn ? me.nameEn : me.name}
                  </span>
                  <span className="im-muted block truncate text-[11px]">
                    {me.role === "manager" ? tr("مدير") : me.role === "doctor" ? tr("طبيب") : tr("مساعد")}
                  </span>
                </span>
              )}
              <button
                className="im-icon-btn !h-8 !w-8"
                onClick={() => void signOut()}
                aria-label={tr("تسجيل الخروج")}
                title={tr("تسجيل الخروج")}
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      <main className="min-w-0 flex-1">
        {route.p && app ? (
          <PatientPage
            key={route.p}
            repo={repo}
            patientId={route.p}
            visitId={route.v}
            tab={route.t}
            hide={hide}
            onHide={setHidden}
            doctors={doctors}
            caseTypes={caseTypes}
            filesVersion={filesVersion}
            onBack={() => navigate({ p: undefined })}
            onNavigate={(to) => navigate(to)}
            onPatientChanged={(p) =>
              setPatients((ps) =>
                ps.map((x) => (x.id === p.id ? { ...x, ...p } : x)),
              )
            }
            onPatientDeleted={(id) => {
              setPatients((ps) => ps.filter((x) => x.id !== id));
              navigate({ p: undefined });
            }}
            renderTab={(tab, ctx) => renderTab(tab, ctx, app)}
            renderActions={
              renderActions ? (ctx) => renderActions(ctx, app) : undefined
            }
            renderPosts={
              renderPosts ? (ctx) => renderPosts(ctx, app) : undefined
            }
          />
        ) : (
          <PatientsPage
            repo={repo}
            patients={patients}
            loading={loading}
            caseTypes={caseTypes}
            onCaseTypes={setCaseTypes}
            hide={hide}
            onHide={setHidden}
            onOpen={(id) => navigate({ p: id })}
            onNew={() => setCreating(true)}
            onPatientChanged={(p) =>
              setPatients((ps) =>
                ps.map((x) => (x.id === p.id ? { ...x, ...p } : x)),
              )
            }
            onImported={() => void loadPatients()}
            queue={queue}
            doctors={doctors}
          />
        )}
      </main>

      {creating && (
        <PatientForm
          doctors={doctors}
          caseTypes={caseTypes}
          onClose={() => setCreating(false)}
          onSave={async (p) => {
            try {
              const saved = await repo.createPatient(p);
              setPatients((ps) => [saved, ...ps]);
              setCreating(false);
              navigate({ p: saved.id });
              return null;
            } catch (e) {
              return errorText(e instanceof RepoError ? e.code : "");
            }
          }}
        />
      )}
    </div>
  );
}

function SyncChip({
  online,
  q,
  local,
  wide,
  onRetry,
}: {
  online: boolean;
  q: QueueState;
  local: boolean;
  wide: boolean;
  onRetry: () => void;
}) {
  const [Icon, text, color, bg, click] = !online
    ? [
        CloudOff,
        tr("غير متصل{0}", q.waiting ? ` · ${tr("بانتظار الرفع ({0})", q.waiting)}` : ""),
        "var(--im-warn)",
        "var(--im-warn-soft)",
        undefined,
      ]
    : q.failed
      ? [
          AlertTriangle,
          tr("تعذّر رفع {0} · إعادة", q.failed),
          "var(--im-bad)",
          "var(--im-bad-soft)",
          onRetry,
        ]
      : q.waiting
        ? [
            CloudUpload,
            tr("بانتظار الرفع ({0}){1}", q.waiting, q.sending ? ` · ${Math.round(q.sending.progress * 100)}%` : ""),
            "var(--im-ink-2)",
            "var(--im-brand-soft)",
            undefined,
          ]
        : [
            CheckCircle2,
            local ? tr("محلي (تجريبي)") : tr("متزامن مع Google Drive"),
            "var(--im-good)",
            "var(--im-good-soft)",
            undefined,
          ];
  return (
    <button
      className={`relative flex items-center gap-2 rounded-xl px-2.5 py-2 text-start text-[11px] font-bold ${wide ? "" : "justify-center"}`}
      style={{ color, background: bg }}
      onClick={click}
      title={text}
      aria-label={text}
      role="status"
    >
      <Icon className="h-4 w-4 flex-shrink-0" />
      {wide ? (
        text
      ) : q.waiting || q.failed ? (
        <span
          className="absolute -end-1 -top-1 rounded-full px-1 text-[10px] text-white"
          style={{ background: color }}
        >
          {q.waiting || q.failed}
        </span>
      ) : null}
    </button>
  );
}
