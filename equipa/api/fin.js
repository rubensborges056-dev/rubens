// Finances: only the owner (admin key). GET: everything. POST: set settings, or add/change/remove one item of a list.
import { who, update, send, fin, FIN0, DATE } from "./_lib.js";

const LISTS = ["obras", "movs", "fixos", "carros", "colabs", "creditos", "fornecedores", "impostos", "iva", "docs"];
const ITEM_ID = /^[\w-]{1,40}$/;

export default async function handler(req, res) {
  try { return await run(req, res); }
  catch (e) { console.error(e); return send(res, 500, { erro: "O servidor teve um problema a guardar. Tente outra vez daqui a um momento." }); }
}

async function run(req, res) {
  const me = who(req.query || {});
  if (!me?.admin) return send(res, 401, { erro: "Esta página é só do responsável. Use o seu link." });
  if (req.method === "GET") return send(res, 200, { fin: await fin() });
  if (req.method !== "POST") return send(res, 405, { erro: "Método não permitido" });

  const b = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  let change;
  if (b.op === "set") {
    const s = b.set && typeof b.set === "object" ? b.set : {};
    for (const k of Object.keys(s)) if (!["inicio", "saldoInicial", "metas", "carro", "contab"].includes(k)) return send(res, 400, { erro: "Campo inválido: " + k });
    if ("inicio" in s && !DATE.test(s.inicio || "")) return send(res, 400, { erro: "Data de início inválida." });
    if ("saldoInicial" in s && !Number.isFinite(Number(s.saldoInicial))) return send(res, 400, { erro: "Saldo inválido." });
    if ("metas" in s) s.metas = { mensal: Number(s.metas?.mensal) || 0, anual: Number(s.metas?.anual) || 0 };
    if ("saldoInicial" in s) s.saldoInicial = Number(s.saldoInicial);
    if ("carro" in s) { const c = s.carro || {}; s.carro = { gasoleoMes: Number(c.gasoleoMes) || 0, manutModo: c.manutModo === "pct" ? "pct" : "fixo", manutValor: Number(c.manutValor) || 0, manutPct: Math.min(100, Number(c.manutPct) || 0) }; }
    if ("contab" in s) s.contab = { regime: s.contab?.regime === "mensal" ? "mensal" : "trimestral" };
    change = d => ({ ...d, ...s });
  } else if (b.op === "upsert" || b.op === "remove") {
    if (!LISTS.includes(b.key)) return send(res, 400, { erro: "Lista desconhecida." });
    const id = b.op === "upsert" ? b.item?.id : b.id;
    if (!ITEM_ID.test(id || "")) return send(res, 400, { erro: "Identificador inválido." });
    if (b.op === "upsert") {
      if (typeof b.item !== "object" || JSON.stringify(b.item).length > 30000) return send(res, 400, { erro: "Dados inválidos." });
      if (b.key === "movs" && (!DATE.test(b.item.data || "") || !Number.isFinite(Number(b.item.valor)) || !["entrada", "saida"].includes(b.item.tipo))) return send(res, 400, { erro: "Movimento inválido: falta dia, valor ou tipo." });
    }
    change = d => {
      const L = (d[b.key] || []).filter(x => x.id !== id);
      if (b.op === "upsert") { const i = (d[b.key] || []).findIndex(x => x.id === id); L.splice(i < 0 ? L.length : i, 0, b.item); }
      return { ...d, [b.key]: L };
    };
  } else return send(res, 400, { erro: "Operação desconhecida." });

  const out = await update("fin.json", d => change({ ...FIN0(), ...d }), FIN0());
  return send(res, 200, { ok: true, fin: out });
}
