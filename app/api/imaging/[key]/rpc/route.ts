import { NextResponse, type NextRequest } from "next/server";
import { DriveError } from "@/lib/googleDrive";
import { doctorsFor, scopeFor } from "@/lib/imaging/access";
import { imagingGuard } from "@/lib/imaging/guard";
import { ConflictError, ImagingStore, InputError } from "@/lib/imaging/driveStore";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Body = { op: string; args?: Record<string, unknown> };

/** Every read and write of the case record (the browser's ApiRepo), checked against the session. */
export async function POST(req: NextRequest, { params }: { params: { key: string } }) {
  const g = await imagingGuard(params.key);
  if (g instanceof NextResponse) return g;
  const { op, args = {} } = (await req.json().catch(() => ({}))) as Body;
  const doctors = doctorsFor(g.settings, g.user);
  const store = new ImagingStore(g.settings, g.user.name, scopeFor(g.settings, g.user), doctors);
  const a = args as never as Record<string, never>;
  try {
    // Everything about one patient is checked against whose patients this person may see.
    const any = args as { patientId?: unknown; visit?: { patientId?: unknown }; ceph?: { patientId?: unknown }; post?: { patientId?: unknown }; file?: { patientId?: unknown } };
    const patientId = any.patientId ?? any.visit?.patientId ?? any.ceph?.patientId ?? any.post?.patientId ?? any.file?.patientId;
    if (patientId !== undefined) await store.assertPatient(String(patientId));
    const result = await (async () => {
      switch (op) {
        case "me":
          return { name: g.user.name, nameEn: g.user.nameEn, role: g.user.role, doctors, folder: g.settings.rootFolderName ?? "", ready: Boolean(g.settings.rootFolderId), keepOriginalScans: Boolean(g.settings.keepOriginalScans) };
        case "caseTypes":
          return store.caseTypes();
        case "saveCaseTypes":
          return store.saveCaseTypes(a.list);
        case "listPatients":
          return store.listPatients();
        case "getPatient":
          return store.getPatient(a.id);
        case "createPatient":
          return store.createPatient(a.patient);
        case "updatePatient":
          return store.updatePatient(a.patient);
        case "deletePatient":
          return store.deletePatient(a.id, a.fileNo).then(() => ({ ok: true }));
        case "listVisits":
          return store.listVisits(a.patientId);
        case "getVisit":
          return store.getVisit(a.patientId, a.visitId);
        case "createVisit":
          return store.createVisit(a.visit);
        case "updateVisit":
          return store.updateVisit(a.visit);
        case "deleteVisit":
          return store.deleteVisit(a.patientId, a.visitId).then(() => ({ ok: true }));
        case "listFiles":
          return store.listFiles(a.patientId);
        case "getFile":
          return store.getFile(a.id);
        case "startUpload":
          return { url: await store.startFileUpload({ ...(a.file as object), origin: req.headers.get("origin") ?? undefined } as never) };
        case "assignSlot":
          return store.assignSlot(a.id, a.slot ?? null);
        case "updateFile":
          return store.updateFile(a.id, a.change);
        case "trashFile":
          return store.trashFile(a.id).then(() => ({ ok: true }));
        case "getCeph":
          return store.getCeph(a.patientId, a.visitId);
        case "saveCeph":
          return store.saveCeph(a.ceph);
        case "listPosts":
          return store.listPosts(a.patientId);
        case "savePost":
          return store.savePost(a.post);
        case "deletePost":
          return store.deletePost(a.patientId, a.postId).then(() => ({ ok: true }));
        default:
          throw new InputError("unknown-op");
      }
    })();
    return NextResponse.json({ ok: true, result: result ?? null });
  } catch (e) {
    if (e instanceof ConflictError) return NextResponse.json({ error: "conflict" }, { status: 409 });
    if (e instanceof InputError) return NextResponse.json({ error: e.message }, { status: 400 });
    if (e instanceof DriveError) return NextResponse.json({ error: "drive", status: e.status ?? 0 }, { status: 502 });
    console.error("imaging rpc", op, e instanceof Error ? e.message : "");
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
