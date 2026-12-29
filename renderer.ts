'use client';

import { guard, viewport, type Box, type Layer, type Page } from './engine';
import type { LocalAssets } from './export';

export type Assets = Record<string, Blob>;
const ink = '#153846';
const maxPixels = 16_000_000;
const documents = new Map<Blob, ReturnType<typeof load>>();

function asset(assets: Assets, id: string) {
  const blob = assets[id];
  if (!(blob instanceof Blob)) throw Error('E_ASSET');
  return blob;
}

export async function importPdf(file: File): Promise<{ pages: Page[]; assets: Assets }> {
  guard(file.size);
  const { PDFDocument, PDFName, PDFNumber } = await import('pdf-lib');
  // Inspect the encryption flag even for documents with an empty user password.
  const pdf = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false });
  if (pdf.isEncrypted) throw Error('E_PASSWORD');
  const id = crypto.randomUUID();
  const box = ({ x, y, width, height }: { x: number; y: number; width: number; height: number }): Box =>
    [x, y, x + width, y + height];
  const pages = pdf.getPages().map((source, index): Page => {
    const page: Page = {
      id: crypto.randomUUID(), base: { asset: id, index }, layers: [],
      media: box(source.getMediaBox()), crop: box(source.getCropBox()),
      rotation: ((source.getRotation().angle % 360 + 360) % 360) as Page['rotation'],
      userUnit: source.node.lookupMaybe(PDFName.of('UserUnit'), PDFNumber)?.asNumber() ?? 1,
    };
    viewport(page, 0.75);
    return page;
  });
  if (!pages.length) throw Error('E_EMPTY');
  return { pages, assets: { [id]: file } };
}

async function load(blob: Blob) {
  guard(blob.size);
  const [pdf, data] = await Promise.all([import('pdfjs-dist'), blob.arrayBuffer()]);
  pdf.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
  const root = new URL('/pdfjs/', location.href).href;
  return pdf.getDocument({ data, cMapUrl: root + 'cmaps/', cMapPacked: true,
    standardFontDataUrl: root + 'standard_fonts/', wasmUrl: root + 'wasm/',
    canvasMaxAreaInBytes: maxPixels * 4 });
}

async function open(blob: Blob) {
  let loading = documents.get(blob);
  if (!loading) {
    loading = load(blob);
    documents.set(blob, loading);
  }
  try {
    return await (await loading).promise;
  } catch (error) {
    if (documents.get(blob) === loading) {
      documents.delete(blob);
      await loading.then(task => task.destroy()).catch(() => {});
    }
    if (error instanceof Error && error.name === 'PasswordException') throw Error('E_PASSWORD');
    throw error;
  }
}

async function layer(ctx: CanvasRenderingContext2D, l: Layer, assets: Assets) {
  ctx.save();
  try {
    ctx.translate(l.x, l.y);
    ctx.strokeStyle = ctx.fillStyle = ink;
    if (l.kind === 'vector') {
      ctx.lineWidth = l.strokePt;
      ctx.lineJoin = ctx.lineCap = 'round';
      ctx.beginPath();
      for (const point of l.points) ctx.lineTo(point.x, point.y);
      ctx.stroke();
      return;
    }
    // Text and bitmap coordinates grow downwards from the layer's top edge.
    ctx.translate(0, l.height);
    ctx.scale(1, -1);
    if (l.kind === 'text' || l.kind === 'cjk') {
      l.lines.forEach((line, i) => {
        let x = 0;
        const baseline = i * l.leadingPt + Math.max(0, ...line.map(run => run.sizePt));
        for (const run of line) {
          ctx.font = `${run.sizePt}px ${run.resolved}`;
          ctx.fillText(run.text, x, baseline);
          x += ctx.measureText(run.text).width;
        }
      });
    } else if (l.kind === 'annotation') {
      ctx.fillStyle = l.style === 'highlight' ? 'rgba(255, 224, 0, .4)' : '#fff2a8';
      ctx.fillRect(0, 0, l.width, l.height);
      if (l.style === 'note') {
        ctx.fillStyle = ink;
        ctx.font = '12px sans-serif';
        ctx.fillText(l.body, 3, 14, Math.max(1, l.width - 6));
      }
    } else if (l.kind === 'math' || l.kind === 'image' || l.kind === 'signature') {
      const url = URL.createObjectURL(asset(assets, l.kind === 'math' ? l.previewId : l.asset));
      try {
        const image = new Image();
        image.src = url;
        await image.decode();
        ctx.drawImage(image, 0, 0, l.width, l.height);
      } finally {
        URL.revokeObjectURL(url);
      }
    }
  } finally {
    ctx.restore();
  }
}

async function render(canvas: HTMLCanvasElement, p: Page, assets: Assets, scale: number, includeBase: boolean) {
  if (!Number.isFinite(scale) || scale <= 0) throw Error('E_GEOMETRY');
  const { width, height } = viewport(p, 0.75);
  scale = Math.min(scale, 8192 / width, 8192 / height, Math.sqrt(maxPixels / width / height));
  const view = viewport(p, scale * 0.75);
  canvas.width = Math.max(1, Math.floor(view.width));
  canvas.height = Math.max(1, Math.floor(view.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('E_RASTER');
  if (includeBase) {
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (p.base) {
      const pdf = await open(asset(assets, p.base.asset));
      const page = await pdf.getPage(p.base.index + 1);
      const base = page.getViewport({ scale, rotation: p.rotation });
      await page.render({ canvas, canvasContext: ctx, viewport: base, background: 'white' }).promise;
    }
  }
  const origin = view.screen({ x: 0, y: 0 });
  const x = view.screen({ x: 1, y: 0 }), y = view.screen({ x: 0, y: 1 });
  ctx.setTransform(x.x - origin.x, x.y - origin.y, y.x - origin.x, y.y - origin.y, origin.x, origin.y);
  for (const l of p.layers) if (l.visible) await layer(ctx, l, assets);
}

export async function draw(canvas: HTMLCanvasElement, p: Page, assets: Assets, scale: number): Promise<void> {
  await render(canvas, p, assets, scale, true);
}

export function localAssets(assets: Assets): LocalAssets {
  return {
    async original(id) {
      return new Uint8Array(await asset(assets, id).arrayBuffer());
    },
    async paint(page, includeBase) {
      const canvas = document.createElement('canvas');
      try {
        await render(canvas, { ...page, rotation: 0 }, assets, 2, includeBase);
        const blob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob(value => value ? resolve(value) : reject(Error('E_RASTER')), 'image/png'));
        return { png: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height };
      } finally {
        canvas.width = canvas.height = 0;
      }
    },
  };
}

async function mathRenderer() {
  const [{ mathjax }, { TeX }, { SVG }, { liteAdaptor }, { RegisterHTMLHandler }] = await Promise.all([
    import('mathjax-full/js/mathjax.js'), import('mathjax-full/js/input/tex.js'),
    import('mathjax-full/js/output/svg.js'), import('mathjax-full/js/adaptors/liteAdaptor.js'),
    import('mathjax-full/js/handlers/html.js'), import('mathjax-full/js/input/tex/ams/AmsConfiguration.js'),
  ]);
  const adaptor = liteAdaptor();
  RegisterHTMLHandler(adaptor);
  return (tex: string) => {
    const doc = mathjax.document('', {
      InputJax: new TeX({ packages: ['base', 'ams'], maxBuffer: 4096, maxMacros: 500 }),
      OutputJax: new SVG({ fontCache: 'none' }),
    });
    return adaptor.outerHTML(doc.convert(tex, { display: true }));
  };
}

let math: ReturnType<typeof mathRenderer> | undefined;

export async function formula(tex: string): Promise<Blob> {
  if (!tex.trim() || tex.length > 2048 || /\\(?:href|url|require|includegraphics|class|style|cssId|html\w*|def|newcommand)\b/i.test(tex))
    throw Error('E_FORMULA');
  const convert = await (math ??= mathRenderer());
  const markup = convert(tex);
  if (markup.length > 2_000_000) throw Error('E_FORMULA');
  const svg = new DOMParser().parseFromString(markup, 'text/html').querySelector('svg');
  if (!svg || svg.querySelector('[data-mml-node="merror"], [data-mjx-error]')) throw Error('E_FORMULA');
  for (const node of [svg, ...Array.from(svg.querySelectorAll('*'))]) {
    if (!/^(svg|g|path|rect|line|text|polygon|polyline|circle|ellipse|title|defs|clipPath)$/.test(node.localName))
      throw Error('E_FORMULA');
    for (const attr of Array.from(node.attributes)) {
      if (/^(on|href|style)/i.test(attr.localName) || /url\s*\(/i.test(attr.value)) node.removeAttribute(attr.name);
    }
  }
  const { width, height } = svg.viewBox.baseVal;
  if (!(width > 0 && height > 0 && width <= 200000 && height <= 100000)) throw Error('E_FORMULA');
  const ratio = Math.min(0.1, 4096 / width, 2048 / height);
  svg.setAttribute('width', String(Math.ceil(width * ratio)));
  svg.setAttribute('height', String(Math.ceil(height * ratio)));
  svg.setAttribute('color', ink);
  return new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' });
}

export async function dispose(): Promise<void> {
  const pending = [...documents.values()];
  documents.clear();
  await Promise.allSettled(pending.map(async task => (await task).destroy()));
}
