// Job diary for the client. Owner (admin key): read and change the diary of each job.
// Client: a link with the job id and its own key (o, c) shows only that job's diary, with no money.
import crypto from "node:crypto";
import { who, readJSON, update, getFile, send, fin } from "./_lib.js";

const OID = /^[\w-]{1,40}$/;
const ctok = o => crypto.createHmac("sha256", process.env.SEGREDO || "").update("c:" + o).digest("base64url").slice(0, 22);
const same = (a, b) => { const x = Buffer.from(String(a || "")), y = Buffer.from(String(b || "")); return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y); };
const D0 = () => ({ ativo: false, proximos: "", entradas: [], ignorados: [] });
const txt = (v, n) => String(v ?? "").trim().slice(0, n);
const FOTO = /^fotos\/[a-z0-9-]+\/[\w.-]+\.jpg$/;
const first = s => String(s || "").trim().split(/\s+/)[0] || "";

async function diary(o) { const { data } = await readJSON(`diario/${o}.json`); return { ...D0(), ...(data || {}) }; }

export default async function handler(req, res) {
  try { return await run(req, res); }
  catch (e) { console.error(e); return send(res, 500, { erro: "O servidor teve um problema. Tente outra vez daqui a um momento." }); }
}

async function run(req, res) {
  const q = req.query || {};

  /* ---- client ---- */
  if (q.c !== undefined) {
    if (!process.env.SEGREDO || !OID.test(q.o || "") || !same(q.c, ctok(q.o))) return send(res, 401, { erro: "Este link não é válido. Peça o link do diário à Parâmetro Imaginário." });
    if (req.method !== "GET") return send(res, 405, { erro: "Método não permitido" });
    const d = await diary(q.o);
    if (!d.ativo) return send(res, 403, { erro: "O diário desta obra ainda não está disponível." });
    if (q.p) {
      const p = String(q.p);
      if (!FOTO.test(p) || !d.entradas.some(e => (e.fotos || []).includes(p))) return send(res, 403, { erro: "Sem permissão." });
      const f = await getFile(p); if (!f) return send(res, 404, { erro: "Foto não encontrada." });
      res.statusCode = 200; res.setHeader("Content-Type", f.type); res.setHeader("Cache-Control", "private, max-age=31536000, immutable");
      return res.end(f.buf);
    }
    const o = ((await fin()).obras || []).find(x => x.id === q.o);
    if (!o) return send(res, 404, { erro: "Obra não encontrada." });
    const et = (o.etapas || []).map(e => ({ nome: e.nome || "", grupo: e.grupo || "", desc: e.desc || "", feito: !!e.feito, data: e.feito ? e.data || "" : "" }));
    return send(res, 200, {
      obra: { nome: o.nome || "", cliente: o.cliente || "", inicio: o.inicio || "", fim: o.fim || "", estado: o.estado || "", etapas: et },
      proximos: d.proximos || "",
      entradas: d.entradas.slice().sort((a, b) => (b.data || "").localeCompare(a.data || "") || (b.criado || "").localeCompare(a.criado || ""))
        .map(e => ({ id: e.id, data: e.data, texto: e.texto, etapa: e.etapa || "", equipa: e.equipa || [], fotos: e.fotos || [] }))
    });
  }

  /* ---- owner ---- */
  const me = who(q);
  if (!me?.admin) return send(res, 401, { erro: "Esta página é só do responsável. Use o seu link." });
  if (req.method === "GET") {
    const obras = ((await fin()).obras || []).filter(o => o.estado !== "perdida");
    const all = await Promise.all(obras.map(async o => [o.id, { ...(await diary(o.id)), chave: ctok(o.id) }]));
    return send(res, 200, { diarios: Object.fromEntries(all) });
  }
  if (req.method !== "POST") return send(res, 405, { erro: "Método não permitido" });
  const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  if (!OID.test(b.obra || "")) return send(res, 400, { erro: "Obra inválida." });
  let change;
  if (b.op === "set") {
    change = d => ({ ...d, ...("ativo" in b ? { ativo: !!b.ativo } : {}), ...("proximos" in b ? { proximos: txt(b.proximos, 3000) } : {}) });
  } else if (b.op === "add") {
    const e = b.entrada || {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.data || "")) return send(res, 400, { erro: "Escolha o dia." });
    const it = { id: OID.test(e.id || "") ? e.id : "d" + Date.now().toString(36) + crypto.randomBytes(2).toString("hex"), data: e.data, texto: txt(e.texto, 3000), etapa: txt(e.etapa, 160),
      equipa: (Array.isArray(e.equipa) ? e.equipa : []).slice(0, 10).map(first).filter(Boolean), fotos: (Array.isArray(e.fotos) ? e.fotos : []).slice(0, 30).map(String).filter(p => FOTO.test(p)),
      origem: txt(e.origem, 80), criado: new Date().toISOString() };
    if (!it.texto && !it.fotos.length) return send(res, 400, { erro: "Escreva o texto ou escolha fotos." });
    change = d => ({ ...d, entradas: [...d.entradas.filter(x => x.id !== it.id), it] });
  } else if (b.op === "del") {
    change = d => ({ ...d, entradas: d.entradas.filter(x => x.id !== b.id) });
  } else if (b.op === "ignorar") {
    const o = txt(b.origem, 80); if (!o) return send(res, 400, { erro: "Registo inválido." });
    change = d => ({ ...d, ignorados: b.desfazer ? (d.ignorados || []).filter(x => x !== o) : [...new Set([...(d.ignorados || []), o])] });
  } else return send(res, 400, { erro: "Operação desconhecida." });
  const out = await update(`diario/${b.obra}.json`, d => change({ ...D0(), ...d }), D0());
  return send(res, 200, { ok: true, diario: { ...out, chave: ctok(b.obra) } });
}
