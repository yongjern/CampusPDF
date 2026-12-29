export type Point = { x: number; y: number };
export type Box = readonly [left: number, bottom: number, right: number, top: number];
export type Rotation = 0 | 90 | 180 | 270;
export type Script = 'Latn' | 'Hant' | 'Hans' | 'Jpan' | 'Kore';
export type Font = { id: string; source: 'builtin' | 'local'; version: string; embedding: 'subset' | 'full' | 'forbidden' };
export type Run = { text: string; script: Script; preferred: string; fallback: string[]; resolved: string; sizePt: number };
export type Layer = Point & { id: string; width: number; height: number; locked: boolean; visible: boolean } & (
  | { kind: 'text' | 'cjk'; lines: Run[][]; leadingPt: number }
  | { kind: 'math'; tex: string; engineVersion: string; baselinePt: number; previewId: string }
  | { kind: 'image' | 'signature'; asset: string }
  | { kind: 'vector'; points: Point[]; strokePt: number }
  | { kind: 'annotation'; style: 'highlight' | 'note'; body: string }
);
export type Page = { id: string; base: null | { asset: string; index: number }; media: Box; crop: Box; rotation: Rotation; userUnit: number; layers: Layer[] };
export type Project = { version: 1; id: string; fonts: Font[]; pages: Page[] };

export function guard(size: number) {
  if (!Number.isSafeInteger(size) || size <= 0 || size >= 10_000_000) throw Error('E_SIZE');
}

// Model coordinates are physical points relative to the effective crop's lower left.
export function viewport(p: Page, zoom: number, origin: Point = { x: 0, y: 0 }) {
  const [l,b,r,t] = p.media, [x0,y0,x1,y1] = p.crop, u = p.userUnit;
  const x = Math.max(l,x0), y = Math.max(b,y0);
  const w = (Math.min(r,x1)-x)*u, h = (Math.min(t,y1)-y)*u, s = zoom*96/72;
  if (![...p.media,...p.crop,u,w,h,s,origin.x,origin.y].every(Number.isFinite) || Math.min(w,h,u,s)<=0 || ![0,90,180,270].includes(p.rotation)) throw Error('E_GEOMETRY');
  const [a,c,d,e,tx,ty] = ({0:[1,0,0,-1,0,h],90:[0,1,1,0,0,0],180:[-1,0,0,1,w,0],270:[0,-1,-1,0,h,w]})[p.rotation];
  const det = a*e-c*d;
  return {
    width: (p.rotation%180 ? h : w)*s, height: (p.rotation%180 ? w : h)*s,
    raw: (q: Point) => ({x:x+q.x/u, y:y+q.y/u}),
    pt: (q: Point) => ({x:(q.x-x)*u, y:(q.y-y)*u}),
    screen: (q: Point) => ({x:origin.x+s*(a*q.x+c*q.y+tx), y:origin.y+s*(d*q.x+e*q.y+ty)}),
    inverse(q: Point) {
      const X = (q.x-origin.x)/s-tx, Y = (q.y-origin.y)/s-ty;
      return {x:(e*X-c*Y)/det,y:(a*Y-d*X)/det};
    }
  };
}

export type History = { past: Project[]; now: Project; future: Project[] };
export function change(h: History, op: 'undo' | 'redo' | ((doc: Project) => void)): History {
  const {past, now, future} = h;
  if (op === 'undo') return past.length ? {past:past.slice(0,-1),now:past.at(-1)!,future:[now,...future]} : h;
  if (op === 'redo') return future.length ? {past:[...past,now],now:future[0],future:future.slice(1)} : h;
  const next = structuredClone(now);
  op(next);
  return {past:[...past.slice(-49),now],now:next,future:[]};
}

export function arrange<T>(items: T[], from: number, to: number) {
  if (![from,to].every(i => Number.isInteger(i) && i>=0 && i<items.length)) throw Error('E_INDEX');
  items.splice(to,0,items.splice(from,1)[0]);
}

export function select(p: Page, q: Point) {
  return p.layers.findLast(l => l.visible && !l.locked && q.x>=l.x && q.x<=l.x+l.width && q.y>=l.y && q.y<=l.y+l.height)?.id;
}

export function drag(p: Page, id: string, start: Point, end: Point, zoom: number, guides: {x:number[];y:number[]}) {
  const layer = p.layers.find(l=>l.id===id);
  if (!layer?.visible || layer.locked) return;
  const v = viewport(p,zoom), a = v.inverse(start), b = v.inverse(end);
  function snap(value:number, lines:number[]) {
    const nearest = lines.reduce<number | undefined>((best,n)=>best===undefined || Math.abs(n-value)<Math.abs(best-value) ? n : best, undefined);
    return nearest!==undefined && Math.abs(nearest-value)*zoom*96/72<=5 ? nearest : value;
  }
  layer.x = snap(layer.x+b.x-a.x,guides.x);
  layer.y = snap(layer.y+b.y-a.y,guides.y);
}

export function range(pages: Page[], input: string): Page[] {
  if (!input.trim()) return pages.slice();
  const result = new Set<Page>();
  for (const token of input.split(',')) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(token.trim());
    if (!m) throw Error('E_RANGE');
    const first = Number(m[1]), last = Number(m[2] ?? m[1]);
    if (first<1 || last<first || last>pages.length) throw Error('E_RANGE');
    for (let i=first;i<=last;i++) result.add(pages[i-1]);
  }
  return [...result];
}
