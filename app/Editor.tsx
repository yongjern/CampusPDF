"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { get, set } from "idb-keyval";
import {
  FileText,
  Undo2,
  Redo2,
  MousePointer2,
  Type,
  ImagePlus,
  Highlighter,
  PenLine,
  Sigma,
  Signature,
  Minus,
  Plus,
  ChevronUp,
  ChevronDown,
  RotateCw,
  Trash2,
  Lock,
  Unlock,
  Eye,
  EyeOff,
  Download,
  LogOut,
  ShieldCheck,
  FilePlus2,
  FolderOpen,
  Files,
} from "lucide-react";
import { ChangeLanguageButton, useLanguage } from "../Language";
import {
  arrange,
  change,
  guard,
  viewport,
  type History,
  type Project,
  type Page,
  type Layer,
  type Rotation,
} from "../engine";
import { exportPdf } from "../export";
import {
  importPdf,
  localAssets,
  dispose,
  formula,
  type Assets,
} from "../renderer";
import { Bitmap, Sheet } from "./Sheet";
import { blank, sample, text } from "./sample";
import { labels } from "./labels";

type Draft = { doc: Project; assets: Assets; name: string };
const uuid = () => crypto.randomUUID();
function Icon({
  label,
  children,
  onClick,
  disabled = false,
}: {
  label: string;
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      title={label}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}
function used(doc: Project, assets: Assets) {
  const result: Assets = {};
  for (const p of doc.pages) {
    if (p.base) result[p.base.asset] = assets[p.base.asset];
    for (const l of p.layers) {
      if ("asset" in l) result[l.asset] = assets[l.asset];
      if (l.kind === "math") result[l.previewId] = assets[l.previewId];
    }
  }
  return result;
}
export default function Editor({
  uid,
  plan,
}: {
  uid: string;
  plan: "Free" | "Pro";
}) {
  const { locale, t } = useLanguage(),
    L = labels(locale),
    key = `campus:1:${uid}`;
  const [history, update] = useState<History>(() => ({
    past: [],
    now: sample().doc,
    future: [],
  }));
  const [assets, store] = useState<Assets>({}),
    [name, rename] = useState("Field notes.pdf");
  const [ready, start] = useState(false),
    [saved, save] = useState(false),
    [busy, wait] = useState(false),
    [error, report] = useState("");
  const [index, go] = useState(0),
    [id, choose] = useState<string | undefined>("title"),
    [zoom, magnify] = useState(1),
    [pen, draw] = useState(false);
  const pdf = useRef<HTMLInputElement>(null),
    image = useRef<HTMLInputElement>(null),
    merge = useRef(false),
    signature = useRef(false),
    exportDialog = useRef<HTMLDialogElement>(null);
  const doc = history.now,
    pages = doc.pages,
    n = Math.min(index, pages.length - 1),
    page = pages[n],
    layer = page.layers.find((l) => l.id === id);
  const bounds = viewport({ ...page, rotation: 0 }, 0.75);
  function load(d: Draft) {
    update({ past: [], now: d.doc, future: [] });
    rename(d.name);
    store(d.assets);
    go(0);
    choose(d.doc.id === "sample" ? "title" : undefined);
    draw(false);
    magnify(1);
  }
  useEffect(() => {
    let alive = true;
    get<Draft>(key)
      .then((d) => {
        if (alive) load(d ?? sample());
      })
      .catch(() => {
        if (alive) {
          load(sample());
          report("E_STORAGE");
        }
      })
      .finally(() => {
        if (alive) start(true);
      });
    return () => {
      alive = false;
      void dispose();
    };
  }, [key]);
  useEffect(() => {
    if (!ready) return;
    let current = true;
    save(false);
    const timer = setTimeout(() => {
      void set(key, { doc, name, assets: used(doc, assets) })
        .then(() => {
          if (current) save(true);
        })
        .catch(() => report("E_STORAGE"));
    }, 180);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [doc, assets, name, ready, key]);
  function edit(op: Parameters<typeof change>[1]) {
    update((h) => change(h, op));
  }
  function modify(fn: (p: Page) => void) {
    edit((d) => fn(d.pages[n]));
  }
  function patch(fn: (l: Layer) => void) {
    modify((p) => {
      const l = p.layers.find((l) => l.id === id);
      if (l && !l.locked) fn(l);
    });
  }
  function add(l: Layer) {
    modify((p) => p.layers.push(l));
    choose(l.id);
    draw(false);
  }
  function remove() {
    if (layer && !layer.locked) {
      modify((p) => (p.layers = p.layers.filter((l) => l.id !== id)));
      choose(undefined);
    }
  }
  function navigate(i: number) {
    go(i);
    choose(undefined);
    draw(false);
  }
  function reorder(i: number) {
    edit((d) => arrange(d.pages, n, i));
    navigate(i);
  }
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (
        busy ||
        !ready ||
        e.isComposing ||
        document.querySelector("dialog[open]") ||
        (e.target as HTMLElement)?.closest(
          "input,textarea,select,[contenteditable]",
        )
      )
        return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z")
        edit(e.shiftKey ? "redo" : "undo");
      else if (e.key === "Delete") remove();
      else if (e.key === "Escape") {
        choose(undefined);
        draw(false);
      } else if (
        layer &&
        ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)
      )
        patch((l) => {
          l.x += Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft");
          l.y += Number(e.key === "ArrowUp") - Number(e.key === "ArrowDown");
        });
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  });
  async function run(action: () => Promise<void>) {
    wait(true);
    report("");
    try {
      await action();
    } catch (e) {
      const code =
        e instanceof Error && /^E_[A-Z_]+$/.test(e.message)
          ? e.message
          : "E_DOCUMENT";
      report(code);
    } finally {
      wait(false);
    }
  }
  function replace() {
    return confirm(L("replace"));
  }
  async function open(file: File) {
    const input = await importPdf(file);
    if (merge.current) {
      store({ ...assets, ...input.assets });
      edit((d) => d.pages.push(...input.pages));
      navigate(pages.length);
    } else if (replace()) {
      await dispose();
      load({
        doc: { ...doc, id: uuid(), pages: input.pages, fonts: [] },
        assets: input.assets,
        name: file.name,
      });
    }
  }
  const center = {
    x: bounds.width * 0.2,
    y: bounds.height * 0.5,
    visible: true,
    locked: false,
  };
  async function picture(blob: Blob, tex?: string) {
    guard(blob.size);
    const url = URL.createObjectURL(blob),
      img = new Image();
    try {
      img.src = url;
      await img.decode();
    } finally {
      URL.revokeObjectURL(url);
    }
    const ratio = img.naturalHeight / img.naturalWidth,
      width = Math.min(bounds.width * 0.55, (bounds.height * 0.4) / ratio),
      height = width * ratio;
    const asset = uuid(),
      base = { ...center, id: uuid(), width, height };
    store({ ...assets, [asset]: blob });
    add(
      tex
        ? {
            ...base,
            kind: "math",
            tex,
            engineVersion: "MathJax 3",
            previewId: asset,
            baselinePt: 0,
          }
        : { ...base, kind: signature.current ? "signature" : "image", asset },
    );
  }
  async function download(data: FormData) {
    const bytes = await exportPdf(doc, localAssets(assets), {
      pages: String(data.get("pages") ?? ""),
      flatten: data.has("flatten"),
      watermark: false,
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
    );
    a.download = name.replace(/\.pdf$/i, "") + "-edited.pdf";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  if (!ready)
    return <div className="loading">CampusPDF · {L("processing")}</div>;
  const run0 = layer && "lines" in layer ? layer.lines[0][0] : null;
  function type(value: string, size: number, font: string) {
    patch((l) => {
      const next = text(
        l.id,
        value,
        l.x,
        l.y + l.height - value.split("\n").length * size * 1.3,
        l.width,
        size,
        font,
      );
      Object.assign(l, next, { visible: l.visible });
    });
  }
  const value =
    layer && "lines" in layer
      ? layer.lines.map((line) => line.map((r) => r.text).join("")).join("\n")
      : "";
  return (
    <div className="editor" aria-busy={busy}>
      <div className="shell" inert={busy}>
        <header>
          <b className="brand">
            <FileText />
            CampusPDF
          </b>
          <span className="filename">{name}</span>
          <small>{saved ? "✓ " + L("saved") : "…"}</small>
          <i />
          <ChangeLanguageButton />
          <button
            className="primary"
            onClick={() => exportDialog.current?.showModal()}
          >
            <Download />
            {t.export}
          </button>
          <form action="/api/logout" method="post">
            <button
              disabled={!saved && error !== "E_STORAGE"}
              aria-label={L("logout")}
              title={L("logout")}
            >
              <LogOut />
            </button>
          </form>
        </header>
        <input
          hidden
          ref={pdf}
          type="file"
          accept="application/pdf"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void run(() => open(f));
            e.target.value = "";
          }}
        />
        <input
          hidden
          ref={image}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f)
              void run(() => {
                if (!["image/png", "image/jpeg", "image/webp"].includes(f.type))
                  throw Error("E_IMAGE");
                return picture(f);
              });
            e.target.value = "";
          }}
        />
        <nav>
          <button
            onClick={() => {
              merge.current = false;
              pdf.current?.click();
            }}
          >
            <FolderOpen />
            {t.open}
          </button>
          <Icon
            label={L("new")}
            onClick={() => {
              if (replace()) {
                void dispose();
                load({
                  name: "Untitled.pdf",
                  assets: {},
                  doc: {
                    version: 1,
                    id: uuid(),
                    fonts: [],
                    pages: [blank(uuid())],
                  },
                });
              }
            }}
          >
            <FilePlus2 />
          </Icon>
          <button
            onClick={() => {
              merge.current = true;
              pdf.current?.click();
            }}
          >
            <Files />
            {L("merge")}
          </button>
          <em />
          <Icon
            label={L("undo")}
            disabled={!history.past.length}
            onClick={() => edit("undo")}
          >
            <Undo2 />
          </Icon>
          <Icon
            label={L("redo")}
            disabled={!history.future.length}
            onClick={() => edit("redo")}
          >
            <Redo2 />
          </Icon>
          <em />
          <button aria-pressed={!pen} onClick={() => draw(false)}>
            <MousePointer2 />
            {L("select")}
          </button>
          <button
            onClick={() =>
              add(
                text(
                  uuid(),
                  L("text"),
                  center.x,
                  center.y,
                  bounds.width * 0.6,
                  24,
                ),
              )
            }
          >
            <Type />
            {L("text")}
          </button>
          <button
            onClick={() => {
              signature.current = false;
              image.current?.click();
            }}
          >
            <ImagePlus />
            {L("image")}
          </button>
          <button
            aria-pressed={pen}
            onClick={() => {
              choose(undefined);
              draw(!pen);
            }}
          >
            <PenLine />
            {L("vector")}
          </button>
          <Icon
            label={L("annotation")}
            onClick={() =>
              add({
                ...center,
                id: uuid(),
                kind: "annotation",
                style: "highlight",
                width: 140,
                height: 22,
                body: "",
              })
            }
          >
            <Highlighter />
          </Icon>
          <button
            onClick={() => {
              signature.current = true;
              image.current?.click();
            }}
          >
            <Signature />
            {L("signature")}
          </button>
          <button
            onClick={() => {
              const tex = prompt("TeX", "E = mc^2");
              if (tex?.trim())
                void run(async () => picture(await formula(tex), tex));
            }}
          >
            <Sigma />
            {L("math")}
          </button>
          <i />
          <Icon label="−" onClick={() => magnify(Math.max(0.25, zoom - 0.25))}>
            <Minus />
          </Icon>
          <button onClick={() => magnify(1)} title={L("fit")}>
            {zoom === 1 ? L("fit") : zoom * 100 + "%"}
          </button>
          <Icon label="+" onClick={() => magnify(Math.min(4, zoom + 0.25))}>
            <Plus />
          </Icon>
        </nav>
        <div className="workspace">
          <aside className="pages">
            <div className="row">
              <strong>
                {L("pages")} · {pages.length}
              </strong>
              <Icon
                label={L("add")}
                onClick={() => {
                  const p = blank(uuid());
                  edit((d) => d.pages.push(p));
                  navigate(pages.length);
                }}
              >
                <Plus />
              </Icon>
            </div>
            <div className="tools">
              <Icon
                label={L("up")}
                disabled={n === 0}
                onClick={() => reorder(n - 1)}
              >
                <ChevronUp />
              </Icon>
              <Icon
                label={L("down")}
                disabled={n === pages.length - 1}
                onClick={() => reorder(n + 1)}
              >
                <ChevronDown />
              </Icon>
              <Icon
                label={L("rotate")}
                onClick={() =>
                  modify(
                    (p) => (p.rotation = ((p.rotation + 90) % 360) as Rotation),
                  )
                }
              >
                <RotateCw />
              </Icon>
              <Icon
                label={L("del")}
                disabled={pages.length === 1}
                onClick={() => {
                  edit((d) => d.pages.splice(n, 1));
                  navigate(Math.min(n, pages.length - 2));
                }}
              >
                <Trash2 />
              </Icon>
            </div>
            <div className="strip">
              {pages.map((p, j) => {
                const v = viewport(p, 0.75);
                return (
                  <button
                    key={p.id}
                    aria-current={n === j}
                    onClick={() => navigate(j)}
                  >
                    <div
                      className="mini"
                      style={{ aspectRatio: `${v.width}/${v.height}` }}
                    >
                      <Bitmap
                        thumb
                        page={p}
                        assets={assets}
                        scale={180 / v.width}
                      />
                    </div>
                    {j + 1}
                  </button>
                );
              })}
            </div>
          </aside>
          <Sheet
            key={page.id}
            page={page}
            assets={assets}
            zoom={zoom}
            id={id}
            choose={choose}
            pen={pen}
            commit={(p) => edit((d) => (d.pages[n] = p))}
          />
          <aside className="inspector">
            <section>
              <strong>{L("properties")}</strong>
              {!layer ? (
                <p>
                  {pen
                    ? L("drawHint")
                    : `${Math.round(bounds.width)} × ${Math.round(bounds.height)} pt`}
                </p>
              ) : (
                <fieldset disabled={layer.locked}>
                  {run0 && (
                    <>
                      <textarea
                        aria-label={L("text")}
                        value={value}
                        onChange={(e) =>
                          type(e.target.value, run0.sizePt, run0.resolved)
                        }
                      />
                      <label>
                        {L("font")}
                        <select
                          value={run0.resolved}
                          onChange={(e) =>
                            type(value, run0.sizePt, e.target.value)
                          }
                        >
                          {[
                            "Georgia",
                            "Arial",
                            "Times New Roman",
                            "Courier New",
                            "Microsoft JhengHei",
                            "Microsoft YaHei",
                            "Yu Gothic",
                            "Malgun Gothic",
                            "serif",
                            "sans-serif",
                          ].map((f) => (
                            <option key={f}>{f}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        pt
                        <input
                          type="number"
                          min={1}
                          max={500}
                          value={run0.sizePt}
                          onChange={(e) =>
                            type(
                              value,
                              Math.min(500, Math.max(1, +e.target.value)),
                              run0.resolved,
                            )
                          }
                        />
                      </label>
                    </>
                  )}
                  <div className="coords">
                    {(["x", "y", "width", "height"] as const).map((k, j) => (
                      <label key={k}>
                        {"XYWH"[j]}
                        <input
                          type="number"
                          disabled={
                            (!!run0 && j > 1) ||
                            (layer.kind === "vector" && j > 1)
                          }
                          value={+layer[k].toFixed(1)}
                          onChange={(e) => {
                            const val = +e.target.value;
                            patch(
                              (l) =>
                                (l[k] = Math.max(
                                  j > 1 ? 1 : -10000,
                                  Math.min(val, 10000),
                                )),
                            );
                          }}
                        />
                      </label>
                    ))}
                  </div>
                  <div className="row">
                    {[-1, 1].map((step) => {
                      const a = page.layers.indexOf(layer),
                        b = a + step;
                      return (
                        <Icon
                          key={step}
                          label={L(step === 1 ? "up" : "down")}
                          disabled={!page.layers[b]}
                          onClick={() => modify((p) => arrange(p.layers, a, b))}
                        >
                          {step === 1 ? <ChevronUp /> : <ChevronDown />}
                        </Icon>
                      );
                    })}
                    <Icon label={L("del")} onClick={remove}>
                      <Trash2 />
                    </Icon>
                  </div>
                </fieldset>
              )}
            </section>
            <section>
              <strong>{L("layers")}</strong>
              {page.layers.toReversed().map((l) => (
                <div
                  key={l.id}
                  className={"row layer " + (l.id === id ? "current" : "")}
                >
                  <button
                    onClick={() => {
                      choose(l.id);
                      draw(false);
                    }}
                  >
                    {"lines" in l ? l.lines[0][0].text || L("text") : L(l.kind)}
                  </button>
                  <Icon
                    label={L("hide")}
                    onClick={() =>
                      modify((p) => {
                        const a = p.layers.find((x) => x.id === l.id)!;
                        a.visible = !a.visible;
                      })
                    }
                  >
                    {l.visible ? <Eye /> : <EyeOff />}
                  </Icon>
                  <Icon
                    label={L("lock")}
                    onClick={() =>
                      modify((p) => {
                        const a = p.layers.find((x) => x.id === l.id)!;
                        a.locked = !a.locked;
                      })
                    }
                  >
                    {l.locked ? <Lock /> : <Unlock />}
                  </Icon>
                </div>
              ))}
            </section>
          </aside>
        </div>
        <footer>
          <ShieldCheck />
          {L("private")}
          <i />
          {n + 1} / {pages.length}
          <em />
          {plan}
        </footer>
        <dialog ref={exportDialog}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              exportDialog.current?.close();
              void run(() => download(data));
            }}
          >
            <h2>{t.export}</h2>
            <label>
              {L("range")}
              <input name="pages" placeholder={`${L("all")} · 1,3-5`} />
            </label>
            <label>
              <input name="flatten" type="checkbox" /> {L("flatten")}
            </label>
            <div className="row">
              <button
                type="button"
                onClick={() => exportDialog.current?.close()}
              >
                {t.close}
              </button>
              <button className="primary">{t.export}</button>
            </div>
          </form>
        </dialog>
      </div>
      {busy && (
        <div className="loading" role="status">
          {L("processing")}
        </div>
      )}
      {error && (
        <div role="alert" className="error">
          {error === "E_SIZE"
            ? L("size")
            : error === "E_PASSWORD"
              ? L("password")
              : error === "E_RANGE"
                ? L("range")
                : L("fail")}{" "}
          · {error} <button onClick={() => report("")}>{t.close}</button>
        </div>
      )}
    </div>
  );
}
