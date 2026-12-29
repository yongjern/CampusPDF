import { PDFDocument, PDFName, PDFNumber, degrees, rgb } from 'pdf-lib';
import { guard, range, viewport, type Page, type Project } from './engine';

type Raster = { png: Uint8Array; width: number; height: number };
export interface LocalAssets {
  original(id: string): Promise<Uint8Array>;
  // Transparent unrotated crop, or opaque unrotated crop including the base and annotation appearances.
  paint(page: Page, includeBase: boolean): Promise<Raster>;
}
export async function exportPdf(project: Project, assets: LocalAssets, options: {
  pages: string; flatten: boolean; watermark: boolean;
}) {
  const pages = range(project.pages,options.pages);
  if (!pages.length) throw Error('E_EMPTY');
  const output = await PDFDocument.create();
  const sources = new Map<string,PDFDocument>();
  for (const p of pages) {
    const view = viewport(p,0.75);
    const [left,bottom,right,top] = p.media;
    const u = p.userUnit;
    let page;
    if (!options.flatten && p.base) {
      const {asset,index} = p.base;
      let source = sources.get(asset);
      if (!source) {
        const bytes = await assets.original(asset);
        guard(bytes.length);
        source = await PDFDocument.load(bytes);
        sources.set(asset,source);
      }
      const [copy] = await output.copyPages(source,[index]);
      page = output.addPage(copy);
    } else {
      page = output.addPage([right-left,top-bottom]);
      page.setMediaBox(left,bottom,right-left,top-bottom);
    }
    const {x,y} = view.raw({x:0,y:0});
    const width = (p.rotation%180 ? view.height : view.width)/u;
    const height = (p.rotation%180 ? view.width : view.height)/u;
    page.node.set(PDFName.of('UserUnit'),PDFNumber.of(u));
    page.setCropBox(x,y,width,height);
    page.setRotation(degrees(p.rotation));
    const layers = p.layers.filter(l=>l.visible);
    if (options.flatten || layers.length) {
      const image = await assets.paint({...p,rotation:0,layers},options.flatten);
      if (image.width<=0 || image.height<=0 || Math.abs(image.width*height-image.height*width)>width+height) throw Error('E_RASTER');
      page.drawImage(await output.embedPng(image.png),{x,y,width,height});
    }
    if (options.watermark) {
      const size = Math.min(10/u,width/12,height/4);
      page.drawText('CampusPDF',{x:x+size,y:y+size,size,color:rgb(.36,.36,.36),opacity:.6});
    }
  }
  return output.save();
}
