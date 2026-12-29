"use client";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { drag, select, viewport, type Page, type Point } from "../engine";
import { draw, type Assets } from "../renderer";

export function Bitmap({
  page,
  assets,
  scale,
  thumb = false,
}: {
  page: Page;
  assets: Assets;
  scale: number;
  thumb?: boolean;
}) {
  const target = useRef<HTMLDivElement>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    const el = target.current!;
    let current = true;
    const canvas = document.createElement("canvas");
    const render = () =>
      draw(canvas, page, assets, scale)
        .then(() => {
          if (current) {
            el.replaceChildren(canvas);
            setError(false);
          }
        })
        .catch(() => {
          if (current) {
            el.replaceChildren();
            setError(true);
          }
        });
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          observer.disconnect();
          void render();
        }
      },
      { rootMargin: "100px" },
    );
    if (thumb) observer.observe(el);
    else void render();
    return () => {
      current = false;
      observer.disconnect();
    };
  }, [page, assets, scale, thumb]);
  return (
    <>
      <div ref={target} className="bitmap" />
      {error && <span role="alert">E_RENDER</span>}
    </>
  );
}
export function Sheet({
  page,
  assets,
  zoom,
  id,
  choose,
  commit,
  pen,
}: {
  page: Page;
  assets: Assets;
  zoom: number;
  id?: string;
  choose: (s?: string) => void;
  commit: (p: Page) => void;
  pen: boolean;
}) {
  const area = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState([600, 740]);
  const [ghost, setGhost] = useState<Page>();
  const origin = useRef<{ point: Point; id?: string; path: Point[] } | null>(
    null,
  );
  useEffect(() => {
    const observer = new ResizeObserver(([e]) =>
      setSize([e.contentRect.width, e.contentRect.height]),
    );
    observer.observe(area.current!);
    return () => observer.disconnect();
  }, []);
  const natural = viewport(page, 0.75);
  const scale =
    Math.min(
      (Math.max(200, size[0]) - 48) / natural.width,
      (Math.max(280, size[1]) - 52) / natural.height,
      1.8,
    ) * zoom;
  const v = viewport(page, scale * 0.75);
  const unrotated = viewport({ ...page, rotation: 0 }, 0.75);
  const loc = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  function down(e: PointerEvent<HTMLDivElement>) {
    if (!e.isPrimary || e.button !== 0) return;
    const point = loc(e),
      q = v.inverse(point),
      hit = pen ? undefined : select(page, q);
    choose(hit);
    if (!hit && !pen) return;
    origin.current = { point, id: hit, path: [q] };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const start = origin.current;
    if (!start || !e.isPrimary) return;
    const copy = structuredClone(page),
      end = loc(e);
    if (start.id)
      drag(copy, start.id, start.point, end, scale * 0.75, {
        x: [0, 42, unrotated.width / 2],
        y: [0, 42, unrotated.height / 2],
      });
    else {
      const path = start.path;
      path.push(v.inverse(end));
      const xs = path.map((q) => q.x),
        ys = path.map((q) => q.y),
        x = Math.min(...xs) - 2,
        y = Math.min(...ys) - 2;
      copy.layers.push({
        id: "ink",
        kind: "vector",
        x,
        y,
        width: Math.max(...xs) - x + 2,
        height: Math.max(...ys) - y + 2,
        points: path.map((q) => ({ x: q.x - x, y: q.y - y })),
        strokePt: 2,
        visible: true,
        locked: false,
      });
    }
    setGhost(copy);
  }
  const layer = (ghost ?? page).layers.find((l) => l.id === id && l.visible);
  const a = layer && v.screen(layer),
    b =
      layer &&
      v.screen({ x: layer.x + layer.width, y: layer.y + layer.height });
  function cancel() {
    origin.current = null;
    setGhost(undefined);
  }
  return (
    <main ref={area} className="stage">
      <div
        className="sheet"
        style={{
          width: v.width,
          height: v.height,
          cursor: pen ? "crosshair" : layer ? "move" : "default",
        }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerCancel={cancel}
        onPointerUp={(e) => {
          if (!e.isPrimary) return;
          if (ghost) {
            if (!origin.current?.id)
              ghost.layers.at(-1)!.id = crypto.randomUUID();
            commit(ghost);
          }
          cancel();
        }}
      >
        <Bitmap
          page={ghost ?? page}
          assets={assets}
          scale={scale * Math.min(2, globalThis.devicePixelRatio || 1)}
        />
        {ghost && !pen && <div className="guides" />}
        {a && b && (
          <div
            className="selection"
            style={{
              left: Math.min(a.x, b.x),
              top: Math.min(a.y, b.y),
              width: Math.abs(a.x - b.x),
              height: Math.abs(a.y - b.y),
            }}
          />
        )}
      </div>
    </main>
  );
}
