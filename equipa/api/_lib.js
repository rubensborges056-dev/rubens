// Shared helpers: who is calling, and JSON files in the private Blob store.
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const SEG = () => process.env.SEGREDO || "";
const ADM = () => process.env.CHAVE_ADMIN || "";
const LOCAL = () => process.env.LOCAL_DIR || ""; // only for testing on a computer

export const tok = id => crypto.createHmac("sha256", SEG()).update("w:" + id).digest("base64url").slice(0, 22);
const same = (a, b) => { const x = Buffer.from(String(a || "")), y = Buffer.from(String(b || "")); return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y); };
export const ID = /^[a-z0-9-]{1,40}$/;
export const DATE = /^\d{4}-\d{2}-\d{2}$/;

/* admin key -> {admin:true}; worker id + its key -> {key:id} */
export function who(q) {
  if (!SEG() || !ADM()) return null;
  if (same(q.k, ADM())) return { admin: true };
  if (ID.test(q.w || "") && same(q.k, tok(q.w))) return { admin: false, key: q.w };
  return null;
}

let blob = null;
const B = async () => blob || (blob = await import("@vercel/blob"));

export async function readJSON(p) {
  if (LOCAL()) {
    try { const t = await fs.readFile(path.join(LOCAL(), p), "utf8"); return { data: JSON.parse(t), etag: String(t.length) + ":" + crypto.createHash("md5").update(t).digest("hex") }; }
    catch { return { data: null, etag: null }; }
  }
  const { get } = await B();
  let r = null;
  try { r = await get(p, { access: "private", useCache: false, headers: { "accept-encoding": "identity" } }); } catch (e) { if (e?.constructor?.name === "BlobNotFoundError") return { data: null, etag: null }; throw e; }
  if (!r || r.statusCode !== 200) return { data: null, etag: null };
  return { data: JSON.parse(await new Response(r.stream).text()), etag: String(r.blob.etag || "").replace(/^W\//, "") || null };
}

export class Conflict extends Error {}
export async function writeJSON(p, data, etag) {
  const body = JSON.stringify(data);
  if (LOCAL()) {
    const f = path.join(LOCAL(), p);
    if (etag) { const cur = await readJSON(p); if (cur.etag && cur.etag !== etag) throw new Conflict(); }
    await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, body); return;
  }
  const { put } = await B();
  try {
    await put(p, body, { access: "private", allowOverwrite: true, addRandomSuffix: false, contentType: "application/json", cacheControlMaxAge: 60, ...(etag ? { ifMatch: etag } : {}) });
  } catch (e) { if (e?.constructor?.name === "BlobPreconditionFailedError") { console.warn("conflict", p, etag); throw new Conflict(); } throw e; }
}

/* read-modify-write that retries if someone else wrote in between.
   Each file has very few writers (a worker writes only their own), so if the
   check keeps failing the last try writes without it rather than losing the save. */
export async function update(p, fn, empty) {
  for (let i = 0; i < 5; i++) {
    const { data, etag } = await readJSON(p);
    const next = await fn(data ?? structuredClone(empty));
    try { await writeJSON(p, next, i < 4 ? etag : null); return next; }
    catch (e) { if (!(e instanceof Conflict)) throw e; await new Promise(r => setTimeout(r, 250 * (i + 1))); }
  }
}

export async function putFile(p, buf, type) {
  if (LOCAL()) { const f = path.join(LOCAL(), p); await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, buf); return; }
  const { put } = await B();
  await put(p, buf, { access: "private", addRandomSuffix: false, contentType: type, cacheControlMaxAge: 31536000 });
}
export async function getFile(p) {
  if (LOCAL()) { try { return { buf: await fs.readFile(path.join(LOCAL(), p)), type: "image/jpeg" }; } catch { return null; } }
  const { get } = await B();
  let r = null;
  try { r = await get(p, { access: "private" }); } catch { return null; }
  if (!r || r.statusCode !== 200) return null;
  return { buf: Buffer.from(await new Response(r.stream).arrayBuffer()), type: r.blob.contentType || "image/jpeg" };
}

export const EMPTY_CFG = { obra: "", inicio: "", bonus: 50, pct: 90, sabado: false, equipa: [], taxas: {}, plano: {}, pag: {}, comb: [] };
/* used only until the owner saves settings for the first time */
const START = { equipa: [{ id: "almir", nome: "Almir", funcao: "Pedreiro" }, { id: "enus", nome: "Enus", funcao: "Ajudante" }, { id: "ibrahima", nome: "Ibrahima", funcao: "Ajudante" }], taxas: { almir: 90, enus: 60, ibrahima: 60 } };
export const firstCfg = () => ({ ...structuredClone(EMPTY_CFG), ...structuredClone(START) });
export async function config() { const { data } = await readJSON("config.json"); return data ? { ...structuredClone(EMPTY_CFG), ...data } : firstCfg(); }

export function send(res, code, obj) { res.statusCode = code; res.setHeader("Content-Type", "application/json; charset=utf-8"); res.setHeader("Cache-Control", "no-store"); res.end(JSON.stringify(obj)); }

/* ---------- finances (fin.json) ---------- */
export const FIN0 = () => ({
  inicio: "2026-12-17", saldoInicial: 0, metas: { mensal: 0, anual: 0 },
  obras: [], movs: [], fixos: [], carros: [], creditos: [], fornecedores: [], impostos: [], iva: [], docs: [], contab: { regime: "trimestral" },
  carro: { gasoleoMes: 0, manutModo: "fixo", manutValor: 250, manutPct: 3 },
  colabs: [
    { id: "welton", nome: "Welton", funcao: "", mensal: 2000, quinzena: 1000, equipa: "" },
    { id: "almir", nome: "Almir", funcao: "Pedreiro", mensal: 1800, quinzena: 900, equipa: "almir" },
    { id: "enus", nome: "Enus", funcao: "Ajudante", mensal: 1200, quinzena: 600, equipa: "enus" },
    { id: "ibrahima", nome: "Ibrahima", funcao: "Ajudante", mensal: 1200, quinzena: 600, equipa: "ibrahima" }
  ]
});
export async function fin() { const { data } = await readJSON("fin.json"); return { ...FIN0(), ...(data || {}) }; }
