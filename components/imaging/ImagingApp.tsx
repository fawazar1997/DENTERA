"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { CloudOff, CloudUpload, CheckCircle2, LogOut, Menu, Search, X, AlertTriangle } from "lucide-react";
import { ApiRepo, LocalRepo, RepoError, type Me, type Repo } from "@/lib/imaging/client/repo";
import { UploadQueue, type QueueState } from "@/lib/imaging/client/uploads";
import type { Patient } from "@/lib/imaging/types";
import { DialogsProvider, errorText, useToast } from "./ui";
import { PatientList } from "./PatientList";
import { PatientForm } from "./PatientForm";
import { PatientPage, type PatientContext, type VisitTab } from "./PatientPage";

export type AppContext = { repo: Repo; queue: UploadQueue; me: Me; linkKey: string; pending: QueueState["items"] };

type Route = { p?: string; v?: string; t: VisitTab };
const readRoute = (): Route => {
  const q = new URLSearchParams(window.location.search);
  const t = q.get("t") as VisitTab | null;
  return { p: q.get("p") ?? undefined, v: q.get("v") ?? undefined, t: t && ["files", "slots", "xrays", "scans", "ceph"].includes(t) ? t : "slots" };
};

/** Dentera Imaging: the app shell (top bar, patient list, patient page). */
export function ImagingApp(props: {
  linkKey: string;
  local?: boolean;
  renderTab: (tab: VisitTab, ctx: PatientContext, app: AppContext) => ReactNode;
  renderActions?: (ctx: PatientContext, app: AppContext) => ReactNode;
}) {
  return (
    <DialogsProvider>
      <Shell {...props} />
    </DialogsProvider>
  );
}

function Shell({ linkKey, local, renderTab, renderActions }: Parameters<typeof ImagingApp>[0]) {
  const toast = useToast();
  const repo = useMemo<Repo>(() => (local ? new LocalRepo() : new ApiRepo(linkKey)), [linkKey, local]);
  const queue = useMemo(() => new UploadQueue(repo, local ? `local-${linkKey}` : linkKey), [repo, linkKey, local]);
  const [me, setMe] = useState<Me | null>(null);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [fatal, setFatal] = useState<string | null>(null);
  const [route, setRoute] = useState<Route>({ t: "slots" });
  const [query, setQuery] = useState("");
  const [drawer, setDrawer] = useState(false);
  const [creating, setCreating] = useState(false);
  const [hide, setHide] = useState(false);
  const [online, setOnline] = useState(true);
  const [q, setQ] = useState<QueueState>({ waiting: 0, failed: 0, items: [] });
  const [filesVersion, setFilesVersion] = useState(0);

  const navigate = useCallback((to: Partial<Route>, replace = false) => {
    setRoute((r) => {
      const next = { ...r, ...to };
      if ("p" in to && !("v" in to)) next.v = undefined;
      const s = new URLSearchParams();
      if (next.p) s.set("p", next.p);
      if (next.v) s.set("v", next.v);
      if (next.t !== "slots") s.set("t", next.t);
      if (local) s.set("local", "1");
      const url = `${window.location.pathname}${s.toString() ? `?${s}` : ""}`;
      if (replace) window.history.replaceState(null, "", url);
      else window.history.pushState(null, "", url);
      return next;
    });
  }, [local]);

  useEffect(() => {
    setRoute(readRoute());
    const pop = () => setRoute(readRoute());
    window.addEventListener("popstate", pop);
    try {
      setHide(localStorage.getItem("im-hide") === "1");
    } catch {
      // Storage blocked: details stay shown.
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
        setMe(m);
        if (!m.ready) setFatal("no-folder");
        else void loadPatients();
      })
      .catch((e) => (e instanceof RepoError && e.code === "signed-out" ? window.location.reload() : setFatal(e instanceof RepoError ? e.code : "server")));
  }, [repo, loadPatients]);

  // The list refreshes when the window is back in focus (others may have changed things).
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
        setPatients((ps) => ps.map((p) => (p.id === file.patientId ? { ...p, updatedAt: new Date().toISOString() } : p)));
      }),
    [queue, route.p]
  );

  const setHidden = (v: boolean) => {
    setHide(v);
    try {
      localStorage.setItem("im-hide", v ? "1" : "0");
    } catch {
      // Not kept; fine.
    }
  };
  const doctors = useMemo(() => [...new Set(patients.map((p) => p.doctor).filter(Boolean))].sort(), [patients]);
  const signOut = async () => {
    await fetch(`/api/imaging/${linkKey}/login`, { method: "DELETE" }).catch(() => undefined);
    window.location.reload();
  };

  if (fatal)
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="im-card max-w-md p-6 text-center">
          <AlertTriangle className="mx-auto h-8 w-8" style={{ color: "var(--im-warn)" }} />
          <p className="mt-3 font-bold">{errorText(fatal)}</p>
        </div>
      </div>
    );
  const app: AppContext | null = me ? { repo, queue, me, linkKey, pending: q.items } : null;

  const list = (
    <PatientList
      patients={patients}
      loading={loading}
      selectedId={route.p}
      query={query}
      onQuery={setQuery}
      hide={hide}
      onSelect={(id) => {
        navigate({ p: id });
        setDrawer(false);
      }}
      onNew={() => setCreating(true)}
    />
  );

  return (
    <div className="flex h-screen flex-col">
      {/* Top bar */}
      <header className="flex h-16 flex-shrink-0 items-center gap-2 border-b px-2 sm:px-4" style={{ background: "var(--im-surface)", borderColor: "var(--im-line)" }}>
        <button className="im-icon-btn min-[900px]:hidden" onClick={() => setDrawer(true)} aria-label="قائمة المرضى">
          <Menu className="h-5 w-5" />
        </button>
        <div className="flex items-baseline gap-2">
          <span className="im-brand-text text-2xl font-black">دنتيرا</span>
          <span className="im-ink2 hidden text-sm font-semibold sm:inline">ملف التصوير</span>
        </div>
        <label className="relative mx-2 hidden max-w-sm flex-1 md:block">
          <span className="sr-only">بحث عام</span>
          <Search className="im-muted pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2" />
          <input
            className="im-input !ps-9"
            placeholder="ابحث باسم المريض أو رقم الملف"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (window.innerWidth < 900) setDrawer(true);
            }}
          />
        </label>
        <div className="ms-auto flex items-center gap-1">
          <SyncChip online={online} q={q} local={repo.kind === "local"} onRetry={() => void queue.retryFailed()} />
          {me && (
            <span className="im-ink2 hidden px-2 text-sm font-semibold sm:inline" title={me.folder}>
              {me.name}
            </span>
          )}
          <button className="im-icon-btn" onClick={() => void signOut()} aria-label="تسجيل الخروج" title="تسجيل الخروج">
            <LogOut className="h-5 w-5" />
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-80 flex-shrink-0 border-e min-[900px]:block" style={{ background: "var(--im-surface)", borderColor: "var(--im-line)" }}>
          {list}
        </aside>
        {drawer && (
          <div className="fixed inset-0 z-40 bg-black/40 min-[900px]:hidden" onClick={(e) => e.target === e.currentTarget && setDrawer(false)}>
            <div className="flex h-full w-[min(22rem,88vw)] flex-col" style={{ background: "var(--im-surface)" }}>
              <div className="flex justify-end p-1">
                <button className="im-icon-btn" onClick={() => setDrawer(false)} aria-label="إغلاق">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="min-h-0 flex-1">{list}</div>
            </div>
          </div>
        )}
        <main className="im-scroll min-w-0 flex-1 overflow-y-auto">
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
              filesVersion={filesVersion}
              onNavigate={(to) => navigate(to)}
              onPatientChanged={(p) => setPatients((ps) => ps.map((x) => (x.id === p.id ? { ...x, ...p } : x)))}
              onPatientDeleted={(id) => {
                setPatients((ps) => ps.filter((x) => x.id !== id));
                navigate({ p: undefined });
              }}
              renderTab={(tab, ctx) => renderTab(tab, ctx, app)}
              renderActions={renderActions ? (ctx) => renderActions(ctx, app) : undefined}
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
              <p className="text-lg font-bold">اختر مريضاً من القائمة</p>
              <p className="im-muted text-sm">أو أضف مريضاً جديداً. كل الملفات تُحفظ في Google Drive دنتيرا{me?.folder ? ` (مجلد «${me.folder}»)` : ""}.</p>
              <div className="flex gap-2">
                <button className="im-btn min-[900px]:hidden" onClick={() => setDrawer(true)}>
                  قائمة المرضى
                </button>
                <button className="im-btn im-btn-primary" onClick={() => setCreating(true)}>
                  مريض جديد
                </button>
              </div>
            </div>
          )}
        </main>
      </div>

      {creating && (
        <PatientForm
          doctors={doctors}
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

function SyncChip({ online, q, local, onRetry }: { online: boolean; q: QueueState; local: boolean; onRetry: () => void }) {
  if (!online)
    return (
      <span className="im-chip" style={{ background: "var(--im-warn-soft)", color: "var(--im-warn)" }}>
        <CloudOff className="h-3.5 w-3.5" />
        غير متصل{q.waiting ? ` · بانتظار الرفع (${q.waiting})` : ""}
      </span>
    );
  if (q.failed)
    return (
      <button className="im-chip" style={{ background: "var(--im-bad-soft)", color: "var(--im-bad)" }} onClick={onRetry} title="إعادة المحاولة">
        <AlertTriangle className="h-3.5 w-3.5" />
        تعذّر رفع {q.failed} · إعادة
      </button>
    );
  if (q.waiting)
    return (
      <span className="im-chip" style={{ background: "var(--im-brand-soft)", color: "var(--im-brand-text)" }}>
        <CloudUpload className="h-3.5 w-3.5" />
        بانتظار الرفع ({q.waiting}){q.sending ? ` · ${Math.round(q.sending.progress * 100)}%` : ""}
      </span>
    );
  return (
    <span className="im-chip" style={{ background: "var(--im-good-soft)", color: "var(--im-good)" }}>
      <CheckCircle2 className="h-3.5 w-3.5" />
      {local ? "محلي (تجريبي)" : "متزامن مع Google Drive"}
    </span>
  );
}
