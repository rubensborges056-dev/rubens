// GET: the data the caller may see. POST: save a day record, or (admin) change settings.
import { who, tok, config, readJSON, update, send, ID, DATE, EMPTY_CFG, firstCfg, fin } from "./_lib.js";

const txt = (v, n = 4000) => String(v ?? "").trim().slice(0, n);
const REQ = [["onde", "Onde trabalhei"], ["feito", "O que trabalhei"], ["estado", "Como ficou"], ["falta", "O que falta fazer"]];
const ESTADOS = ["Concluído", "Em curso", "Parado"];

/* only the names of the stages go to the team, never values */
const etapasOf = o => (o.etapas || []).filter(e => e.id).map(e => ({ id: e.id, nome: String(e.nome || "").slice(0, 120), feito: !!e.feito }));
async function regsOf(id) { const { data } = await readJSON(`reg/${id}.json`); return Object.values(data?.regs || {}); }

export default async function handler(req, res) {
  try { return await run(req, res); }
  catch (e) { console.error(e); return send(res, 500, { erro: "O servidor teve um problema a guardar. Tente outra vez daqui a um momento." }); }
}

async function run(req, res) {
  const q = req.query || {};
  const me = who(q);
  if (!me) return send(res, 401, { erro: "Link inválido. Peça o seu link ao responsável." });
  const cfg = await config();
  if (!me.admin && !cfg.equipa.some(w => w.id === me.key)) return send(res, 403, { erro: "Este link já não está ativo." });

  if (req.method === "GET") {
    const obras = (await fin()).obras || [];
    if (me.admin) {
      const regs = (await Promise.all(cfg.equipa.map(w => regsOf(w.id)))).flat();
      return send(res, 200, { admin: true, cfg, registos: regs, chaves: Object.fromEntries(cfg.equipa.map(w => [w.id, tok(w.id)])), obras: obras.map(o => ({ id: o.id, nome: o.nome, estado: o.estado, etapas: etapasOf(o) })) });
    }
    const w = cfg.equipa.find(x => x.id === me.key);
    return send(res, 200, {
      admin: false,
      // each worker sees only their own part of the day plans
      config: { obra: cfg.obra, inicio: cfg.inicio, bonus: cfg.bonus, pct: cfg.pct, sabado: cfg.sabado, pag: cfg.pag,
        plano: Object.fromEntries(Object.entries(cfg.plano || {}).map(([dt, p]) => { const { por, ...rest } = p || {}; return [dt, por?.[w.id] ? { ...rest, por: { [w.id]: por[w.id] } } : rest]; })) },
      eu: { id: w.id, nome: w.nome, funcao: w.funcao || "", inicio: w.inicio || "", diaria: Number(cfg.taxas[w.id]) || 0, combinados: cfg.comb.filter(c => c.key === w.id) },
      registos: await regsOf(w.id),
      obras: obras.filter(o => o.estado === "curso").map(o => ({ id: o.id, nome: o.nome, etapas: etapasOf(o) }))
    });
  }
  if (req.method !== "POST") return send(res, 405, { erro: "Método não permitido" });

  const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});

  if (b.op === "registo") {
    const key = me.admin ? b.key : me.key;
    if (!ID.test(key || "") || !cfg.equipa.some(w => w.id === key)) return send(res, 400, { erro: "Trabalhador desconhecido." });
    if (!DATE.test(b.date || "")) return send(res, 400, { erro: "Dia inválido." });
    const presenca = [0, 0.5, 1].includes(Number(b.presenca)) ? Number(b.presenca) : 1;
    const fotos = (Array.isArray(b.fotos) ? b.fotos : []).slice(0, 30).map(f => String(f?.id || "")).filter(id => id.startsWith(`fotos/${key}/`) && !id.includes("..")).map(id => ({ id }));
    const r = { date: b.date, key, presenca, obra: /^[\w-]{1,40}$/.test(b.obra || "") ? b.obra : "", etapa: b.obra && /^[\w-]{1,40}$/.test(b.etapa || "") ? b.etapa : "", onde: txt(b.onde, 300), estado: ESTADOS.includes(b.estado) ? b.estado : "", feito: txt(b.feito), falta: txt(b.falta), precisa: txt(b.precisa, 2000), fotos };
    if (presenca > 0) {
      const miss = REQ.filter(([k]) => !r[k]).map(x => x[1]);
      if (miss.length) return send(res, 400, { erro: "Falta preencher: " + miss.join(", ") + "." });
    }
    const now = new Date().toISOString();
    let saved;
    await update(`reg/${key}.json`, d => {
      const old = d.regs[r.date];
      saved = { ...r, resolvido: old && old.precisa === r.precisa ? !!old.resolvido : false, criado: old?.criado || now, alterado: now };
      d.regs[r.date] = saved; return d;
    }, { regs: {} });
    return send(res, 200, { ok: true, registo: saved });
  }

  if (!me.admin) return send(res, 403, { erro: "Sem permissão." });

  if (b.op === "resolver") {
    if (!ID.test(b.key || "") || !DATE.test(b.date || "")) return send(res, 400, { erro: "Pedido inválido." });
    await update(`reg/${b.key}.json`, d => { const r = d.regs[b.date]; if (r) r.resolvido = !r.resolvido; return d; }, { regs: {} });
    return send(res, 200, { ok: true });
  }

  if (b.op === "cfg") {
    const set = b.set && typeof b.set === "object" ? b.set : {};
    const TOP = ["obra", "inicio", "bonus", "pct", "sabado", "equipa", "taxas", "comb"];
    for (const p of Object.keys(set)) {
      const [a, c] = p.split(".");
      if (!(TOP.includes(a) && !c) && !((a === "plano" || a === "pag") && DATE.test(c || ""))) return send(res, 400, { erro: "Campo inválido: " + p });
    }
    if (set.equipa && (!Array.isArray(set.equipa) || set.equipa.some(w => !ID.test(w?.id || "") || !txt(w.nome, 80)))) return send(res, 400, { erro: "Equipa inválida." });
    const out = await update("config.json", d => {
      d = { ...structuredClone(EMPTY_CFG), ...d };
      for (const [p, v] of Object.entries(set)) {
        const [a, c] = p.split(".");
        if (c) { if (v == null) delete d[a][c]; else d[a][c] = v; } else d[a] = v;
      }
      return d;
    }, firstCfg());
    return send(res, 200, { ok: true, cfg: out });
  }
  return send(res, 400, { erro: "Operação desconhecida." });
}
