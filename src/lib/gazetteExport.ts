import type { Transfer } from "./types";
import type { GazetteBracketTable, WeeklyManager } from "./news";
import { BRAND } from "./brand";

export type GazetteAward = { label: string; name: string; value: string; detail: string };
export type GazetteRecap = { manager: WeeklyManager; headline: string; description: string };
export type GazetteExport = {
  gw: number;
  season: string;
  headline: string;
  description: string;
  race: string;
  managers: WeeklyManager[];
  awards: GazetteAward[];
  bracket?: { label: string; headline: string; detail: string };
  bracketTable: GazetteBracketTable | null;
  transfers: { title: string; rows: Transfer[]; empty: string }[];
  verdict: string;
  recaps: GazetteRecap[];
  url: string;
  aiEditorial?: boolean;
  provisional?: boolean;
  snapshotAt?: string;
};

const WIDTH = 1240;
const PAGE_HEIGHT = 1754;
const MARGIN = 54;
const INNER = WIDTH - 2 * MARGIN;
const PAPER = "#f2eadc";
const INK = "#251e2c";
const BODY = "#463e3a";
const GOLD = "#80622f";
const RULE = "#bcb09b";
const LIGHT = "#e7dcc8";
const SERIF = '"Plus Jakarta Sans", Arial, sans-serif';
const SANS = SERIF;

type Context = CanvasRenderingContext2D;
type TextStyle = { size: number; family?: string; bold?: boolean; color?: string; line?: number; italic?: boolean };

function text(ctx: Context, value: string, x: number, y: number, width: number, style: TextStyle) {
  const { size, family = SANS, bold = false, italic = false, color = BODY, line = Math.ceil(size * 1.36) } = style;
  ctx.font = `${italic ? "italic " : ""}${bold ? "bold " : ""}${size}px ${family}`;
  ctx.textBaseline = "top";
  ctx.fillStyle = color;
  let current = "";
  const rows: string[] = [];
  for (const word of value.split(/\s+/)) {
    const next = current ? `${current} ${word}` : word;
    if (current && ctx.measureText(next).width > width) {
      rows.push(current);
      current = word;
    } else current = next;
    // A long unbroken name or URL must fit the column as well.
    while (ctx.measureText(current).width > width && current.length > 1) {
      let n = 1;
      while (n < current.length && ctx.measureText(current.slice(0, n + 1)).width <= width) n++;
      rows.push(current.slice(0, n));
      current = current.slice(n);
    }
  }
  if (current) rows.push(current);
  rows.forEach((row, index) => ctx.fillText(row, x, y + index * line));
  return y + rows.length * line;
}

function line(ctx: Context, x: number, y: number, width: number, color = RULE, weight = 1) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, weight);
}

function rect(ctx: Context, x: number, y: number, width: number, height: number, color: string) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, width, height);
}

function loadCrest(): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Couldn’t load the Gazette crest. Please try again."));
    img.src = BRAND.crest;
  });
}

function header(ctx: Context, data: GazetteExport, crest: HTMLImageElement, page: string) {
  line(ctx, MARGIN, 38, INNER, INK, 3);
  line(ctx, MARGIN, 45, INNER, INK);
  ctx.drawImage(crest, MARGIN, 67, 76, 88);
  text(ctx, "THE FUNDING SCHEME", MARGIN + 103, 65, 670, {size: 17, color: GOLD, bold: true});
  text(ctx, "THE GAZETTE", MARGIN + 100, 88, 800, {size: 68, family: SERIF, color: INK, bold: true, line: 77});
  text(ctx, `GW ${data.gw} • ${data.season}`, WIDTH - MARGIN - 210, 74, 210, {size: 20, bold: true, color: INK});
  text(ctx, page, WIDTH - MARGIN - 210, 110, 210, {size: 15, color: GOLD, bold: true});
  if (data.provisional) text(ctx, "PROVISIONAL", WIDTH - MARGIN - 210, 135, 210, {size: 15, color: "#9b4935", bold: true});
  line(ctx, MARGIN, 169, INNER, INK, 3);
  text(ctx, data.provisional ? "GW IN PROGRESS · SCORES AND STANDINGS MAY CHANGE" : BRAND.signature, MARGIN, 183, INNER - 300, {size: data.provisional ? 15 : 17, family: SERIF, italic: !data.provisional, bold: data.provisional});
  if (data.aiEditorial) text(ctx, "AI-WRITTEN EDITORIAL", WIDTH - MARGIN - 242, 184, 242, {size: 15, color: GOLD, bold: true});
  if (data.provisional && data.snapshotAt) text(ctx, `Snapshot: ${data.snapshotAt}`, MARGIN, 203, INNER - 300, {size: 12, color: GOLD});
  line(ctx, MARGIN, 221, INNER);
  return 247;
}

function section(ctx: Context, y: number, title: string) {
  line(ctx, MARGIN, y, INNER, INK, 2);
  return text(ctx, title, MARGIN, y + 14, INNER, {size: 31, family: SERIF, color: INK, bold: true}) + 17;
}

function front(ctx: Context, data: GazetteExport, crest: HTMLImageElement) {
  let y = header(ctx, data, crest, "WEEKLY EDITION");
  const sidebarWidth = 330;
  const leadWidth = INNER - sidebarWidth - 32;
  const sideX = MARGIN + leadWidth + 32;
  const rows = data.bracketTable?.rows ?? [];
  const sidebarHeight = rows.length ? 100 + 49 * rows.length : 145;
  rect(ctx, sideX, y, sidebarWidth, sidebarHeight, LIGHT);
  line(ctx, sideX, y, sidebarWidth, GOLD, 4);
  text(ctx, data.bracketTable ? `Bracket ${data.bracketTable.number} standings` : "Bracket standings", sideX + 18, y + 15, sidebarWidth - 36, {size: 23, family: SERIF, color: INK, bold: true});
  text(ctx, data.bracketTable ? `${data.bracketTable.label} · ${data.provisional ? "during" : "after"} GW ${data.gw}` : "Standings unavailable", sideX + 18, y + 47, sidebarWidth - 36, {size: 14, color: GOLD});
  if (rows.length) {
    text(ctx, `GW ${data.gw}`, sideX + 195, y + 71, 58, {size: 12, color: GOLD, bold: true});
    text(ctx, "BRACKET", sideX + 255, y + 71, 65, {size: 12, color: GOLD, bold: true});
  }
  rows.forEach((row, index) => {
    const top = y + 99 + index * 49;
    line(ctx, sideX + 18, top, sidebarWidth - 36);
    text(ctx, `${row.rank}. ${row.name}`, sideX + 18, top + 6, 170, {size: 17, bold: true, color: INK, line: 19});
    const movement = row.movement === null ? "Opening week" : row.movement === 0 ? "No change" : `${row.movement > 0 ? "↑" : "↓"}${Math.abs(row.movement)} ${Math.abs(row.movement) === 1 ? "place" : "places"}`;
    text(ctx, movement, sideX + 18, top + 27, 150, {size: 12});
    text(ctx, `${row.weeklyPoints > 0 ? "+" : ""}${row.weeklyPoints}`, sideX + 198, top + 12, 50, {size: 16, color: BODY, bold: true});
    text(ctx, String(row.total), sideX + 255, top + 9, 58, {size: 21, family: SERIF, bold: true, color: INK});
  });
  let bodyY = text(ctx, "THE LEAGUE STORY", MARGIN, y + 3, leadWidth, {size: 17, color: GOLD, bold: true}) + 12;
  bodyY = text(ctx, data.headline, MARGIN, bodyY, leadWidth, {size: 43, family: SERIF, bold: true, color: INK, line: 49}) + 17;
  bodyY = text(ctx, data.description, MARGIN, bodyY, leadWidth, {size: 24, family: SERIF, line: 32}) + 14;
  bodyY = text(ctx, data.race, MARGIN, bodyY, leadWidth, {size: 20, line: 27}) + 14;
  if (data.bracket) {
    line(ctx, MARGIN, bodyY, leadWidth);
    bodyY = text(ctx, data.bracket.label, MARGIN, bodyY + 12, leadWidth, {size: 17, bold: true, color: GOLD}) + 5;
    bodyY = text(ctx, data.bracket.headline, MARGIN, bodyY, leadWidth, {size: 24, family: SERIF, bold: true, color: INK}) + 4;
    bodyY = text(ctx, data.bracket.detail, MARGIN, bodyY, leadWidth, {size: 18});
  }
  y = Math.max(bodyY, y + sidebarHeight) + 28;
  y = section(ctx, y, data.provisional ? "The weekly honours so far" : "The weekly honours");
  const gap = 15;
  if (!data.awards.length) y = text(ctx, "Weekly awards are unavailable.", MARGIN, y, INNER, {size: 20}) + 15;
  for (let index = 0; index < data.awards.length; index += 3) {
    const group = data.awards.slice(index, index + 3);
    const cardWidth = (INNER - gap * (group.length - 1)) / group.length;
    const bottoms = group.map((award, col) => {
      const x = MARGIN + col * (cardWidth + gap), w = cardWidth - 28;
      line(ctx, x, y, cardWidth, GOLD, 3);
      let top = text(ctx, award.label, x + 14, y + 12, w, {size: 15, color: GOLD, bold: true}) + 8;
      top = text(ctx, award.name, x + 14, top, w, {size: 25, family: SERIF, color: INK, bold: true, line: 29}) + 5;
      top = text(ctx, award.value, x + 14, top, w, {size: 27, family: SERIF, color: GOLD, bold: true}) + 5;
      return text(ctx, award.detail, x + 14, top, w, {size: 17, line: 22}) + 12;
    });
    y = Math.max(...bottoms) + 12;
  }
  y = section(ctx, y + 8, "The waiver wire");
  const colWidth = (INNER - 24) / 2;
  const ends = data.transfers.map((group, index) => {
    const x = MARGIN + index * (colWidth + 24);
    let top = text(ctx, group.title, x, y, colWidth, {size: 26, family: SERIF, color: INK, bold: true}) + 10;
    if (!group.rows.length) return text(ctx, group.empty, x, top, colWidth, {size: 18});
    for (const row of group.rows) {
      top = text(ctx, `${row.playerIn} for ${row.playerOut} · ${row.netPts > 0 ? "+" : ""}${row.netPts} pts`, x, top, colWidth, {size: 22, family: SERIF, bold: true, color: row.netPts > 0 ? "#416748" : "#9b4935"}) + 5;
      top = text(ctx, `${row.team} · ${row.playerInPts} in / ${row.playerOutPts} out`, x, top, colWidth, {size: 18}) + 12;
    }
    return top;
  });
  y = Math.max(...ends) + 10;
  line(ctx, MARGIN, y, INNER, GOLD, 2);
  y = text(ctx, "THE GROUP CHAT VERDICT", MARGIN, y + 12, INNER, {size: 16, color: GOLD, bold: true}) + 8;
  y = text(ctx, data.verdict, MARGIN, y, INNER, {size: 23, family: SERIF, italic: true, line: 30}) + 12;
  return text(ctx, "Transfer returns compare both players’ scores in the gameweek the move took effect, irrespective of starting XI selection. Tied awards are shared.", MARGIN, y, INNER, {size: 15, line: 20}) + 14;
}

function reports(ctx: Context, data: GazetteExport, crest: HTMLImageElement, recaps: GazetteRecap[], start: number) {
  let y = section(ctx, header(ctx, data, crest, "DRESSING ROOM"), "From every dressing room");
  const gap = 30, column = (INNER - gap) / 2;
  for (let index = 0; index < recaps.length; index += 2) {
    const ends = recaps.slice(index, index + 2).map((report, col) => {
      const row = report.manager, x = MARGIN + col * (column + gap);
      line(ctx, x, y, column, RULE, 2);
      let top = text(ctx, `${row.name.toUpperCase()} · ${row.points ?? "—"} GW pts · #${row.position} overall`, x, y + 12, column, {size: 17, color: GOLD, bold: true}) + 10;
      top = text(ctx, report.headline, x, top, column, {size: 32, family: SERIF, bold: true, color: INK, line: 37}) + 12;
      top = text(ctx, report.description, x, top, column, {size: 23, line: 30}) + 18;
      if (row.performance?.players.length) {
        top = text(ctx, "SCORING XI", x, top, column, {size: 15, bold: true, color: GOLD}) + 7;
        const players = row.performance.players;
        for (let i = 0; i < players.length; i += 2) {
          const cells = players.slice(i, i + 2).map((player, cell) => text(ctx, `${player.name}  ${player.points} pts`, x + cell * column / 2, top, column / 2 - 14, {size: 20, line: 26}));
          top = Math.max(...cells) + 6;
        }
      }
      return top;
    });
    y = Math.max(...ends) + 30;
  }
  return text(ctx, `Reports ${start + 1}–${start + recaps.length} of ${data.recaps.length} · ${data.provisional ? "Provisional lineups and scores may change." : "Published league points and reconciled scoring XIs."}`, MARGIN, y, INNER, {size: 16}) + 10;
}

function makePage(draw: (ctx: Context) => number, footer: string, page: string) {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = PAGE_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Image export isn’t available in this browser.");
  // Measure content using the same text wrapping as the final render.
  const bottom = draw(ctx);
  canvas.height = Math.max(PAGE_HEIGHT, Math.ceil(bottom + 112));
  rect(ctx, 0, 0, WIDTH, canvas.height, PAPER);
  draw(ctx);
  const footerY = canvas.height - 83;
  line(ctx, MARGIN, footerY, INNER, INK, 2);
  text(ctx, footer, MARGIN, footerY + 13, INNER - 170, {size: 16, color: GOLD, line: 21});
  text(ctx, page, WIDTH - MARGIN - 135, footerY + 13, 135, {size: 16, color: GOLD, bold: true});
  return canvas;
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob), link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export async function downloadGazette(data: GazetteExport, format: "image" | "pdf") {
  await Promise.all([document.fonts.load('400 24px "Plus Jakarta Sans"'), document.fonts.load('700 24px "Plus Jakarta Sans"')]);
  const crest = await loadCrest();
  const filename = `funding-scheme-gazette-${data.season.replace(/[^\d-]+/g, "-")}-gw-${String(data.gw).padStart(2, "0")}${data.provisional ? "-provisional" : ""}`;
  const frontPage = makePage(ctx => front(ctx, data, crest), data.url, format === "image" ? "FRONT PAGE" : "PAGE 1");
  if (format === "image") {
    const blob = await new Promise<Blob | null>(resolve => frontPage.toBlob(resolve, "image/jpeg", 0.94));
    if (!blob) throw new Error("Couldn’t create the Gazette image.");
    saveBlob(blob, `${filename}.jpg`);
    return;
  }
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4", compress: true });
  pdf.setProperties({ title: `The Funding Scheme Gazette · GW ${data.gw}`, subject: data.season, author: BRAND.name });
  function addPage(canvas: HTMLCanvasElement) {
    const width = 210, height = 297;
    const scale = Math.min(width / canvas.width, height / canvas.height);
    const w = canvas.width * scale, h = canvas.height * scale;
    pdf.setFillColor(PAPER);
    pdf.rect(0, 0, width, height, "F");
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.95), "JPEG", (width-w)/2, (height-h)/2, w, h);
  }
  addPage(frontPage);
  for (let index = 0; index < data.recaps.length; index += 4) {
    pdf.addPage();
    const pageNumber = Math.floor(index / 4) + 2;
    const canvas = makePage(ctx => reports(ctx, data, crest, data.recaps.slice(index, index + 4), index), data.url, `PAGE ${pageNumber}`);
    addPage(canvas);
  }
  saveBlob(pdf.output("blob"), `${filename}.pdf`);
}
