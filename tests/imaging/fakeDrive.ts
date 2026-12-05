// An in-memory stand-in for the parts of the Google Drive API the imaging store uses
// (files.list by appProperties, get, create, multipart upload/update, patch, alt=media, trash).

type Item = { id: string; name: string; mimeType: string; parents: string[]; appProperties: Record<string, string>; trashed: boolean; version: number; content?: string; createdTime: string; modifiedTime: string; size: number };

export class FakeDrive {
  items = new Map<string, Item>();
  private n = 0;
  constructor() {
    this.add({ id: "ROOTFOLDER0001", name: "Dentera Imaging", mimeType: "application/vnd.google-apps.folder", parents: [] });
  }
  add(p: Partial<Item> & { name: string }): Item {
    const id = p.id ?? `id${String(++this.n).padStart(12, "0")}`;
    const now = new Date(Date.now() + this.n).toISOString();
    const item: Item = { id, mimeType: "application/octet-stream", parents: [], appProperties: {}, trashed: false, version: 1, createdTime: now, modifiedTime: now, size: 0, ...p } as Item;
    if (item.content !== undefined) item.size = Buffer.byteLength(item.content);
    this.items.set(id, item);
    return item;
  }
  /** Trashed either itself or through a trashed folder above it. */
  isTrashed(i: Item): boolean {
    if (i.trashed) return true;
    return i.parents.some((p) => {
      const parent = this.items.get(p);
      return parent ? this.isTrashed(parent) : false;
    });
  }
  view(i: Item) {
    return { id: i.id, name: i.name, mimeType: i.mimeType, parents: i.parents, appProperties: i.appProperties, trashed: this.isTrashed(i), version: String(i.version), createdTime: i.createdTime, modifiedTime: i.modifiedTime, size: String(i.size) };
  }
  private touch(i: Item) {
    i.version++;
    i.modifiedTime = new Date().toISOString();
  }
  private setProps(i: Item, props?: Record<string, string | null>) {
    if (!props) return;
    for (const [k, v] of Object.entries(props)) {
      if (v === null) delete i.appProperties[k];
      else {
        if (Buffer.byteLength(k) + Buffer.byteLength(v) > 124) throw new Error(`appProperty too long: ${k}`);
        i.appProperties[k] = v;
      }
    }
  }
  private parseMultipart(body: string, type: string): { meta: Record<string, unknown>; content: string } {
    const boundary = type.match(/boundary=(.+)$/)![1];
    const parts = body.split(`--${boundary}`).slice(1, -1).map((p) => p.split("\r\n\r\n").slice(1).join("\r\n\r\n").replace(/\r\n$/, ""));
    return { meta: JSON.parse(parts[0]), content: parts[1] };
  }

  /** Handles a request the way Google would. */
  async handle(url: string, init: RequestInit = {}): Promise<Response> {
    const u = new URL(url, "https://www.googleapis.com");
    const method = (init.method ?? "GET").toUpperCase();
    const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
    const headers = new Headers(init.headers);
    const m = u.pathname.match(/^\/(upload\/)?drive\/v3\/files(?:\/([\w-]+))?$/);
    if (!m) return json({ error: "unknown" }, 404);
    const [, upload, id] = m;
    if (!id && method === "GET") {
      const q = u.searchParams.get("q") ?? "";
      const conds = [...q.matchAll(/appProperties has \{ key='((?:[^'\\]|\\.)*)' and value='((?:[^'\\]|\\.)*)' \}/g)].map((x) => [x[1].replace(/\\(.)/g, "$1"), x[2].replace(/\\(.)/g, "$1")]);
      const files = [...this.items.values()].filter((i) => !this.isTrashed(i) && conds.every(([k, v]) => i.appProperties[k] === v)).map((i) => this.view(i));
      return json({ files });
    }
    if (!id && method === "POST") {
      if (upload && u.searchParams.get("uploadType") === "multipart") {
        const { meta, content } = this.parseMultipart(String(init.body), headers.get("content-type") ?? "");
        const item = this.add({ name: String(meta.name), mimeType: String(meta.mimeType ?? "application/json"), parents: meta.parents as string[], content });
        this.setProps(item, meta.appProperties as Record<string, string>);
        return json(this.view(item));
      }
      const meta = JSON.parse(String(init.body));
      const item = this.add({ name: meta.name, mimeType: meta.mimeType, parents: meta.parents });
      this.setProps(item, meta.appProperties);
      return json(this.view(item));
    }
    const item = id ? this.items.get(id) : undefined;
    if (!item) return json({ error: "notFound" }, 404);
    if (method === "GET") {
      if (u.searchParams.get("alt") === "media") return new Response(item.content ?? "", { status: 200 });
      return json(this.view(item));
    }
    if (method === "PATCH") {
      if (upload) {
        const { meta, content } = this.parseMultipart(String(init.body), headers.get("content-type") ?? "");
        item.content = content;
        item.size = Buffer.byteLength(content);
        this.setProps(item, meta.appProperties as Record<string, string | null>);
      } else {
        const meta = JSON.parse(String(init.body)) as { name?: string; trashed?: boolean; appProperties?: Record<string, string | null> };
        if (meta.name) item.name = meta.name;
        if (meta.trashed !== undefined) item.trashed = meta.trashed;
        this.setProps(item, meta.appProperties);
        const add = u.searchParams.get("addParents");
        const remove = u.searchParams.get("removeParents");
        if (add && remove) item.parents = [...item.parents.filter((p) => p !== remove), add];
      }
      this.touch(item);
      return json(this.view(item));
    }
    return json({ error: "method" }, 405);
  }

  /** Mimics a finished resumable upload (what Google does when the browser sends the bytes). */
  startUpload(input: { folderId: string; name: string; mimeType: string; size: number; appProperties?: Record<string, string> }): string {
    const item = this.add({ name: input.name, mimeType: input.mimeType, parents: [input.folderId], content: "x".repeat(Math.min(input.size, 64)) });
    item.size = input.size;
    this.setProps(item, input.appProperties);
    return `https://upload.fake/session/${item.id}`;
  }
  pathOf(id: string): string {
    const parts: string[] = [];
    let i = this.items.get(id);
    while (i) {
      parts.unshift(i.name);
      i = i.parents[0] ? this.items.get(i.parents[0]) : undefined;
    }
    return parts.join("/");
  }
}
