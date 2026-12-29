import type { Layer, Page, Project } from "../engine";

export const blank = (id: string): Page => ({
  id,
  base: null,
  media: [0, 0, 480, 630],
  crop: [0, 0, 480, 630],
  userUnit: 1,
  rotation: 0,
  layers: [],
});
export function text(
  id: string,
  value: string,
  x: number,
  y: number,
  width: number,
  size: number,
  font = "Georgia",
): Layer {
  const lines = value
    .split("\n")
    .map((line) => [
      {
        text: line,
        script: "Latn" as const,
        preferred: font,
        resolved: font,
        fallback: ["serif"],
        sizePt: size,
      },
    ]);
  return {
    id,
    kind: "text",
    lines,
    x,
    y,
    width,
    height: lines.length * size * 1.3,
    leadingPt: size * 1.3,
    locked: false,
    visible: true,
  };
}
const landscape = `<svg xmlns="http://www.w3.org/2000/svg" width="1188" height="690" viewBox="0 0 396 230">
<rect width="396" height="230" fill="#d7e9e7"/><circle cx="300" cy="61" r="34" fill="#ed9756"/><path fill="#9ac2c1" d="M0 114L42 87L83 104L170 32L202 67L224 57L294 125L338 86L396 112V230H0Z"/><path fill="#f9faf6" d="M110 82L170 32L202 67L224 57L253 85L225 74L203 87L168 60L154 81L149 69Z"/><path fill="#508986" d="M0 85L68 120L107 109L177 148L250 115L292 131L396 76V230H0Z"/><path fill="#276264" d="M0 130L44 140L124 170L177 165L210 179L304 144L396 163V230H0Z"/><path fill="#133d46" d="M0 152Q90 164 160 202Q260 173 396 134V230H0Z"/><path fill="#adcac2" d="M110 230Q214 202 175 194Q146 186 203 174Q168 186 195 191Q238 201 161 230Z"/><path fill="#133d46" d="M24 176L41 117L58 176ZM49 180L62 137L75 180ZM306 170L323 112L340 170ZM328 164L340 128L352 164ZM345 158L364 98L383 158Z"/></svg>`;
export function sample() {
  const pages = ["Above the treeline", "Field observations", "References"].map(
    (title, i) => {
      const p = blank("page" + i);
      p.layers.push(
        text(
          "head",
          "E A R T H   S C I E N C E     /     FIELD NOTES",
          42,
          579,
          320,
          10,
          "Arial",
        ),
        text("title", title, 42, 502, 396, 42),
        text(
          "sub",
          [
            "高山生態觀察    /    Alpine ecology",
            "Local conditions    /    Transect 01",
            "Reading list    /    Alpine ecology",
          ][i],
          42,
          467,
          396,
          15,
          "Arial",
        ),
        text(
          "foot",
          `FIELD OBSERVATIONS                                                                                      0${i + 1}`,
          42,
          28,
          396,
          9,
          "Arial",
        ),
      );
      if (!i)
        p.layers.push(
          {
            id: "landscape",
            x: 42,
            y: 220,
            width: 396,
            height: 230,
            kind: "image",
            asset: "landscape",
            visible: true,
            locked: false,
          },
          text("heading", "Where the forest ends", 42, 168, 396, 21, "Arial"),
          text(
            "body",
            "At the edge of the forest, the last trees lean into the slope.\nA few steps higher, low shrubs and grasses take their place.\nWind and snow shape the boundary as much as altitude.",
            42,
            95,
            396,
            14,
          ),
        );
      else
        p.layers.push(
          text(
            "notes",
            i === 1
              ? "01    Wind direction\n\n02    Slope angle\n\n03    Vegetation cover"
              : "01    Maps and survey records\n\n02    Field journals",
            42,
            253,
            396,
            19,
          ),
        );
      return p;
    },
  );
  const doc: Project = { id: "sample", version: 1, pages, fonts: [] };
  return {
    doc,
    assets: { landscape: new Blob([landscape], { type: "image/svg+xml" }) },
    name: "Field notes.pdf",
  };
}
