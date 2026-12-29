/* Finanças · Parâmetro Imaginário
   Income, expenses, cash flow, fixed costs, cars, jobs and revenue goals.
   Linked to the team page: salaries come from the days each worker records,
   and marking a pay day as paid here or there is the same thing. */
(() => {
const $ = i => document.getElementById(i);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const num = v => Number(v) || 0;
// money with dots for thousands and a comma for cents: 5.549,91 €
const eur = n => new Intl.NumberFormat("de-DE",{style:"currency",currency:"EUR",useGrouping:"always",minimumFractionDigits:Number.isInteger(Math.round((n||0)*100)/100)?0:2,maximumFractionDigits:2}).format(n||0);
const pct = (a, b) => b ? Math.round(a / b * 100) + "%" : "—";
const sum = (L, f = x => x) => L.reduce((a, x) => a + num(f(x)), 0);
const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
function toast(t){ const e = $("toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("on"), 2200); }

/* ---------- access: same key as the owner's team page ---------- */
let K = null;
{
  const m = location.hash.match(/k=([\w-]+)/);
  try {
    // the key stays in the address (#k=…) so that "Add to Home Screen" on iPhone keeps it
    if (m) { K = m[1]; localStorage.setItem("equipa-k-admin", K); }
    else if ((K = localStorage.getItem("equipa-k-admin"))) history.replaceState(null, "", location.pathname + location.search + "#k=" + K);
  } catch (_) { if (m) K = m[1]; }
}
async function api(method, path, body) {
  const r = await fetch(`/api/${path}?k=${encodeURIComponent(K || "")}`, { method, headers: body ? {"Content-Type":"application/json"} : {}, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.erro || "Não foi possível falar com o servidor."); e.status = r.status; throw e; }
  return j;
}

/* ---------- fixed lists ---------- */
const CAT_OUT = ["Salários","Combustível","Carro – manutenção","Carro – seguro","Carro – IUC","Carro – inspeção","Marketing","Vídeo maker","Material","Ferramentas e equipamento","Subempreitadas","Crédito – parcela","Cartão de crédito","Impostos e contabilidade","Outros gastos"];
const CAT_IN = ["Pagamento de cliente","Sinal / adjudicação","Outras entradas"];
const CAR_CATS = ["Combustível","Carro – manutenção","Carro – seguro","Carro – IUC","Carro – inspeção"];
const ESTADOS = { orcamento:"Orçamento", fechada:"Fechada, por começar", curso:"Em curso", concluida:"Concluída", perdida:"Não avançou" };
const FATURA = ["fechada","curso","concluida"]; // jobs that count as revenue
/* VAT on a job: none, 23% or 6% (housing works), charged on the whole budget or on 50% / 30% of it */
const IVA_TAXAS = [["0","Sem IVA"],["23","Com IVA a 23%"],["6","Com IVA a 6% (habitação / primeira casa)"]];
const IVA_PARTES = [["100","Sobre o total do orçamento"],["50","Sobre 50% do orçamento"],["30","Sobre 30% do orçamento"]];
/* extra work the client asked for during the job: approved ones are added to what the client pays */
const EXTRAS = o => o.extras || [];
const extrasAp = o => sum(EXTRAS(o).filter(x => x.aprovado), x => x.valor);
const obraIvaX = o => obraIva({ ...o, valor: num(o.valor) + extrasAp(o) });
const eid = () => "e" + Math.random().toString(36).slice(2, 9);
/* stage costs: invoices/movements and worker days linked to the stage, plus what was typed by hand */
const LAB_CATS = ["Salários", "Subempreitadas"];
function etCost(o, e){
  const M = e.id ? FIN.movs.filter(m => m.tipo === "saida" && m.obra === o.id && m.etapa === e.id) : [];
  const fatMat = sum(M.filter(m => !LAB_CATS.includes(m.cat)), m => m.valor), fatMao = sum(M.filter(m => LAB_CATS.includes(m.cat)), m => m.valor);
  const R = e.id ? EQ.registos.filter(r => r.obra === o.id && r.etapa === e.id) : [];
  const dias = sum(R, r => calc.pres(r)), diasV = sum(R, r => calc.pres(r) * num(EQ.taxas[r.key]));
  const mat = fatMat + num(e.material), mao = fatMao + diasV + num(e.mao);
  return { M, R, fatMat, fatMao, dias, diasV, mat, mao, margem: num(e.fechado) - mat - mao };
}
function obraIva(o){
  const taxa = [23, 6].includes(num(o.ivaTaxa)) ? num(o.ivaTaxa) : 0, parte = [50, 30].includes(num(o.ivaParte)) ? num(o.ivaParte) : 100, base = num(o.valor);
  const sobre = taxa ? base * parte / 100 : 0, iva = Math.round(sobre * taxa) / 100, r = taxa * parte / 10000;
  return { taxa, parte, base, sobre, iva, total: base + iva, r, lab: taxa ? `IVA ${taxa}%${parte < 100 ? ` sobre ${parte}%` : ""}` : "Sem IVA" };
}
/* up to 4 payments per job, each a % of the total (with VAT); what was received pays them in order */
function parcelas(o, f){
  const tot = f ? f.total : obraIva(o).total; let acc = 0; const rec = f ? f.recebido - sum(f.M.filter(m => m.tipo === "entrada" && String(m.ref || "").startsWith("extra:")), m => m.valor) : 0, L = []; // extra work is paid apart
  for (let i = 1; i <= 4; i++) { const p = num(o[`p${i}pct`]); if (!p) continue; const v = Math.round(tot * p) / 100, pago = Math.max(0, Math.min(v, rec - acc)); acc += v; L.push({ i, p, v, desc:o[`p${i}desc`] || "", data:o[`p${i}data`] || "", pago, falta: Math.round((v - pago) * 100) / 100 }); }
  return L;
}
const parcInputs = (o, full) => `<div class="parcin">${[1, 2, 3, 4].map(i => `<div class="row"><label>Parcela ${i} (%)<input type="number" name="p${i}pct" min="0" max="100" step="0.01" inputmode="decimal" value="${esc(o[`p${i}pct`] ?? "")}"></label>${full ? `<label>Quando / descrição<input name="p${i}desc" value="${esc(o[`p${i}desc`] || "")}" placeholder="${["Adjudicação", "Início da obra", "A meio da obra", "Fim da obra"][i - 1]}"></label><label>Data prevista<input type="date" name="p${i}data" value="${esc(o[`p${i}data`] || "")}"></label>` : ""}</div>`).join("")}</div>`;
const ivaSelects = o => `<label>IVA<select name="ivaTaxa">${IVA_TAXAS.map(([v, l]) => `<option value="${v}"${String(num(o.ivaTaxa)) === v ? " selected" : ""}>${l}</option>`).join("")}</select></label><label>IVA aplicado<select name="ivaParte">${IVA_PARTES.map(([v, l]) => `<option value="${v}"${String(num(o.ivaParte) || 100) === v ? " selected" : ""}>${l}</option>`).join("")}</select></label>`;
const ETAPAS0 = ["Visita e medições","Orçamento enviado","Adjudicação e sinal","Compra de material","Demolições e preparação","Canalização e eletricidade","Paredes, reboco e estuque","Pavimentos e revestimentos","Pintura","Limpeza e entrega","Pagamento final"];
const FREQ = { mensal:"Todos os meses", quinzenal:"Duas vezes por mês", anual:"Uma vez por ano" };

/* ---------- state ---------- */
let FIN = null;
const EQ = { config:{}, equipa:[], taxas:{}, plano:{}, registos:[], comb:[], pag:{} };
const calc = makeCalc(EQ, { rate: k => num(EQ.taxas[k]), combs: k => EQ.comb.filter(c => c.key === k) });
const { toN, fromN, today, ym, lastDay, pad } = calc;
let tab = "resumo", sel = today(), view = sel.slice(0, 7), obraSel = null, per = "mes", ready = false, animNext = true;
try { tab = localStorage.getItem("fin-tab") || "resumo"; } catch (_) {}
const fmtD = (s, o = {weekday:"long", day:"numeric", month:"long"}) => { const [y,m,d] = s.split("-").map(Number); return new Date(y,m-1,d).toLocaleDateString("pt-PT", o); };
const short = s => fmtD(s, {day:"numeric", month:"short"});
const mesNome = k => { const [y,m] = k.split("-").map(Number); return new Date(y,m-1,1).toLocaleDateString("pt-PT",{month:"long"}); };
const addMonths = (k, n) => { const [y,m] = k.split("-").map(Number), d = new Date(y, m-1+n, 1); return `${d.getFullYear()}-${pad(d.getMonth()+1)}`; };
const obraNome = id => FIN.obras.find(o => o.id === id)?.nome || "";
const carroNome = id => FIN.carros.find(c => c.id === id)?.nome || "";
const max = (a, b) => a > b ? a : b;

/* ---------- money rules ---------- */
/* pay days follow the team page: every 14 days from its start date (or from the finance start) */
const anchor = () => EQ.config.inicio || FIN.inicio;
function payDates(a, b){
  const A = anchor(); if (!A) return [];
  let n = toN(A) + 14; const out = [];
  if (fromN(n) < a) n += Math.ceil((toN(a) - n) / 14) * 14;
  for (; fromN(n) <= b; n += 14) out.push(fromN(n));
  return out;
}
/* salary of one pay day: linked workers get what they earned in the team page (days × rate + jobs + bonus)
   once the period is over or paid; before that, and for people not linked, the fortnight amount */
function salario(P){
  const p = calc.period(fromN(toN(P) - 14)), paid = !!EQ.pag[P]?.pago, ended = P <= today();
  const L = FIN.colabs.map(c => {
    const linked = !!c.equipa && EQ.equipa.some(w => w.id === c.equipa);
    const real = linked && (paid || ended) && p;
    return { c, linked, real: !!real, v: real ? calc.money(c.equipa, p).total : num(c.quinzena) };
  });
  return { P, paid, L, total: sum(L, x => x.v) };
}
function eachMonth(a, b, fn){ for (let k = ym(a); k <= ym(b); k = addMonths(k, 1)) fn(k); }
const clampDay = (k, d) => `${k}-${pad(Math.min(Math.max(1, num(d) || 1), num(lastDay(k).slice(8))))}`;
function occ(f, a, b){
  const out = [];
  if (f.freq === "anual") { if (!f.data) return out; const md = f.data.slice(5); for (let y = +a.slice(0, 4); y <= +b.slice(0, 4); y++) { const d = clampDay(`${y}-${md.slice(0, 2)}`, md.slice(3)); if (d >= a && d <= b) out.push(d); } }
  else eachMonth(a, b, k => { const ds = [clampDay(k, f.dia)]; if (f.freq === "quinzenal") ds.push(clampDay(k, num(f.dia || 1) + 15)); ds.forEach(d => { if (d >= a && d <= b) out.push(d); }); });
  return out;
}
const movRef = key => FIN.movs.find(m => m.ref === key);
/* everything that is due on a date: salaries, fixed costs, car insurance, IUC and inspection */
const SCH = new Map(); // key -> last computed due item, for "mark as paid"
const CR = () => FIN.creditos || [];
const crLab = c => c.tipo === "cartao" ? "Fatura" : "Parcela";
/* taxes and payments to the State, and VAT by period */
const NIF = "518526739";
const IMP_TIPOS = ["Segurança Social","IRS (retenções)","IRC","IVA","IUC","IMI","Contabilista","Seguros","Taxas e licenças","Outro"];
const REPETIR = { mensal:"Todos os meses", meses:"Em meses certos (escreva os meses)", unico:"Uma só vez" };
const IMP0 = [
  { nome:"Segurança Social (TSU)", tipo:"Segurança Social", repetir:"mensal", dia:20, notas:"Contribuições dos salários do mês anterior: 23,75% pela empresa + 11% descontados aos trabalhadores. Pague entre os dias 10 e 20." },
  { nome:"Retenções na fonte de IRS", tipo:"IRS (retenções)", repetir:"mensal", dia:20, notas:"IRS retido nos salários do mês anterior." },
  { nome:"Avença do contabilista", tipo:"Contabilista", repetir:"mensal", dia:8, notas:"" },
  { nome:"IRC: pagamentos por conta", tipo:"IRC", repetir:"meses", meses:"7, 9, 12", dia:15, notas:"Adiantamentos do IRC do ano. O contabilista diz o valor." },
  { nome:"IRC: declaração Modelo 22 e pagamento", tipo:"IRC", repetir:"meses", meses:"5", dia:31, notas:"IRC do ano anterior." },
  { nome:"IES (declaração anual)", tipo:"IRC", repetir:"meses", meses:"7", dia:15, notas:"Feita pelo contabilista. Normalmente não tem pagamento." },
  { nome:"Seguro de acidentes de trabalho", tipo:"Seguros", repetir:"meses", meses:"1", dia:1, notas:"Obrigatório para os trabalhadores." }
];
const IMP = () => FIN.impostos || [];
/* company documents with an expiry date: licence, insurance, tax and social security certificates */
const DOCS = () => FIN.docs || [];
const DOC0 = [
  { nome:"Alvará / certificado de empreiteiro (IMPIC)", aviso:60, notas:"Necessário para obras acima do limite de valor; renovar a tempo." },
  { nome:"Seguro de acidentes de trabalho", aviso:30, notas:"Obrigatório para os trabalhadores." },
  { nome:"Seguro de responsabilidade civil", aviso:30, notas:"" },
  { nome:"Certidão de não dívida às Finanças", aviso:15, notas:"Pedida pelos clientes e para obras públicas. Válida 3 meses." },
  { nome:"Certidão de não dívida à Segurança Social", aviso:15, notas:"Válida 4 meses." }
];
const docDias = d => d.validade ? toN(d.validade) - toN(today()) : null;
const docEst = d => { const n = docDias(d); return n === null ? ["mut", "sem data"] : n < 0 ? ["neg", `caducou há ${-n} ${-n === 1 ? "dia" : "dias"}`] : n <= num(d.aviso || 30) ? ["need", `caduca em ${n} ${n === 1 ? "dia" : "dias"}`] : ["paid", "válido"]; };
const isTax = s => s.kind === "imp" || s.kind === "iva" || s.cat === "Carro – IUC";
function impOcc(t, a, b){
  const out = [];
  if (t.repetir === "unico") { if (t.data && t.data >= a && t.data <= b) out.push(t.data); return out; }
  const ms = t.repetir === "meses" ? String(t.meses || "").split(/[^\d]+/).map(Number).filter(x => x >= 1 && x <= 12) : null;
  eachMonth(a, b, k => { if (ms && !ms.includes(+k.slice(5))) return; const d = clampDay(k, t.dia || 1); if (d >= a && d <= b) out.push(d); });
  return out;
}
const impMes = t => t.repetir === "unico" ? 0 : t.repetir === "meses" ? num(t.valor) * String(t.meses || "").split(/[^\d]+/).filter(x => +x >= 1 && +x <= 12).length / 12 : num(t.valor);
const REG = () => FIN.contab?.regime === "mensal" ? "mensal" : "trimestral";
const ivaPer = k => REG() === "mensal" ? k : `${k.slice(0, 4)}-T${Math.ceil(+k.slice(5) / 3)}`;
function perRange(id){
  if (id.includes("T")) { const y = id.slice(0, 4), q = +id.slice(6); return [`${y}-${pad(q * 3 - 2)}-01`, lastDay(`${y}-${pad(q * 3)}`), `${y}-${pad(q * 3)}`]; }
  return [`${id}-01`, lastDay(id), id];
}
const perNome = id => id.includes("T") ? `${id.slice(6)}.º trimestre de ${id.slice(0, 4)}` : `${cap(mesNome(id))} de ${id.slice(0, 4)}`;
function ivaPeriods(k1, k2){ const L = []; for (let k = k1; k <= k2; k = addMonths(k, 1)) { const p = ivaPer(k); if (!L.includes(p)) L.push(p); } return L; }
const movIva = m => {
  if (m.iva !== undefined && m.iva !== "" && m.iva !== null) return num(m.iva);
  if (m.fatura) return num(m.fatura.iva);
  if (m.tipo === "entrada" && m.obra) { const o = FIN.obras.find(x => x.id === m.obra); if (o) { const r = obraIva(o).r; return Math.round(num(m.valor) * r / (1 + r) * 100) / 100; } }
  return 0;
};
const blank = v => v === undefined || v === null || v === "";
function ivaCalc(id){
  const [a, b, lastK] = perRange(id), M = FIN.movs.filter(m => m.data >= a && m.data <= b && !/^(iva|imp):/.test(m.ref || ""));
  const outs = M.filter(m => m.tipo === "saida"), comNif = outs.filter(m => !m.fatura?.cliente || m.fatura.cliente === NIF);
  const autoLiq = sum(M.filter(m => m.tipo === "entrada"), movIva), autoDed = sum(comNif, movIva), semNif = sum(outs.filter(m => !comNif.includes(m)), movIva);
  const rec = (FIN.iva || []).find(x => x.id === id) || {};
  const liq = blank(rec.liq) ? autoLiq : num(rec.liq), ded = blank(rec.ded) ? autoDed : num(rec.ded), final = blank(rec.final) ? Math.round((liq - ded) * 100) / 100 : num(rec.final);
  const k2 = addMonths(lastK, 2);
  return { id, a, b, autoLiq, autoDed, semNif, liq, ded, final, decl:clampDay(k2, 20), due:clampDay(k2, 25), rec, paid:!!movRef("iva:" + id), aberto: b >= today() };
}
function sched(a, b){
  a = max(a, FIN.inicio); if (a > b) return [];
  const out = [];
  IMP().forEach(t => impOcc(t, a, b).forEach(d => { const key = `imp:${t.id}:${d}`, v = t.valores?.[d];
    out.push({ key, date:d, kind:"imp", cat:"Impostos e contabilidade", desc:t.nome || "Imposto", tipo:t.tipo, imp:t.id, valor: blank(v) ? num(t.valor) : num(v), semValor: blank(v) && !num(t.valor), proprio: !blank(v), paid:!!movRef(key) }); }));
  ivaPeriods(ym(FIN.inicio), ym(b)).forEach(id => { const v = ivaCalc(id); if (v.due < a || v.due > b || (v.final <= 0 && !v.paid)) return;
    out.push({ key:"iva:" + id, date:v.due, kind:"iva", cat:"Impostos e contabilidade", desc:`IVA · ${perNome(id)}`, valor:v.final, paid:v.paid }); });
  CR().forEach(c => eachMonth(a, b, k => { const e = c.meses?.[k]; if (!e || !num(e.valor)) return; const d = clampDay(k, c.dia || 1); if (d < a || d > b) return;
    const key = `cr:${c.id}:${k}`; out.push({ key, date:d, kind:"cr", cat: c.tipo === "cartao" ? "Cartão de crédito" : "Crédito – parcela", desc:`${crLab(c)} · ${c.nome || "crédito"}`, valor:num(e.valor), paid:!!movRef(key) }); }));
  payDates(a, b).filter(P => P > FIN.inicio).forEach(P => { const s = salario(P); if (s.total || FIN.colabs.length) out.push({ key:"sal:" + P, date:P, kind:"sal", cat:"Salários", desc:"Salários da quinzena", valor:s.total, paid:s.paid, sal:s }); });
  FIN.fixos.forEach(f => occ(f, a, b).forEach(d => { const key = `fx:${f.id}:${d}`; out.push({ key, date:d, kind:"fix", cat:f.cat || "Outros gastos", desc:f.nome || "Custo fixo", valor:num(f.valor), paid:!!movRef(key) }); }));
  FIN.carros.forEach(c => [["seguro","Carro – seguro","Seguro"],["iuc","Carro – IUC","IUC"],["inspecao","Carro – inspeção","Inspeção"]].forEach(([t, cat, lab]) => {
    const dt = c[t + "Data"]; if (!dt) return;
    occ({ freq:"anual", data:dt }, a, b).forEach(d => { const key = `car:${c.id}:${t}:${d}`; out.push({ key, date:d, kind:"car", cat, carro:c.id, desc:`${lab} · ${c.nome || "carro"}`, valor:num(c[t + "Valor"]), paid:!!movRef(key) }); });
  }));
  out.forEach(x => SCH.set(x.key, x));
  return out.sort((x, y) => x.date.localeCompare(y.date));
}
/* real money in a range: movements plus salaries marked as paid */
function cash(a, b){
  const M = FIN.movs.filter(m => m.data >= a && m.data <= b);
  const ins = M.filter(m => m.tipo === "entrada"), outs = M.filter(m => m.tipo === "saida");
  const sal = payDates(max(a, FIN.inicio), b).filter(P => P > FIN.inicio && EQ.pag[P]?.pago).map(salario);
  const byCat = {};
  outs.forEach(m => byCat[m.cat || "Outros gastos"] = (byCat[m.cat || "Outros gastos"] || 0) + num(m.valor));
  const salT = sum(sal, s => s.total); if (salT) byCat["Salários"] = (byCat["Salários"] || 0) + salT;
  return { entradas: sum(ins, m => m.valor), saidas: sum(outs, m => m.valor) + salT, byCat, ins, outs, sal };
}
/* billing: the agreed value of each job on the day it was closed, plus approved extra work on the day it was asked for */
const faturacao = (a, b) => sum(FIN.obras.filter(o => FATURA.includes(o.estado) && o.fecho && o.fecho >= a && o.fecho <= b), o => o.valor)
  + sum(FIN.obras.filter(o => FATURA.includes(o.estado)).flatMap(o => EXTRAS(o).filter(x => x.aprovado && x.data && x.data >= a && x.data <= b)), x => x.valor);
/* cash counts every movement entered, also those dated before the start date (the starting cash is what there was before the first one) */
const D0 = () => FIN.movs.reduce((a, m) => m.data && m.data < a ? m.data : a, FIN.inicio);
const caixa = upTo => num(FIN.saldoInicial) + (c => c.entradas - c.saidas)(cash(D0(), upTo));
/* cars: a monthly diesel budget and money set aside for maintenance (a fixed amount or a % of the month's billing) */
const CARRO = () => ({ gasoleoMes:0, manutModo:"fixo", manutValor:250, manutPct:3, ...(FIN.carro || {}) });
const manutMes = k => { const c = CARRO(); return c.manutModo === "pct" ? num(c.manutPct) / 100 * faturacao(`${k}-01`, lastDay(k)) : num(c.manutValor); };
function fundoManut(){
  let guardado = 0; for (let k = ym(FIN.inicio); k <= ym(today()); k = addMonths(k, 1)) guardado += manutMes(k);
  const gasto = sum(FIN.movs.filter(m => m.tipo === "saida" && m.cat === "Carro – manutenção" && m.data >= FIN.inicio), m => m.valor);
  return { guardado, gasto, saldo: guardado - gasto };
}
const gasoleoGasto = k => sum(FIN.movs.filter(m => m.tipo === "saida" && m.cat === "Combustível" && ym(m.data) === k), m => m.valor);
/* credits and cards for one month: what the owner typed in for that month */
function creditosMes(k){
  const L = CR().map(c => { const e = c.meses?.[k] || {}; return { c, valor:num(e.valor), custo:num(e.custo), falta: !c.meses?.[k] || e.valor === "" || e.valor == null, paid: !!movRef(`cr:${c.id}:${k}`) }; });
  const cred = L.filter(x => x.c.tipo !== "cartao"), card = L.filter(x => x.c.tipo === "cartao");
  return { L, cred, card, divida: sum(CR(), c => c.divida), parcelas: sum(cred, x => x.valor), faturas: sum(card, x => x.valor), custoCartao: sum(card, x => x.custo), juros: sum(L, x => x.custo),
    pago: sum(L.filter(x => x.paid), x => x.valor), porPagar: sum(L.filter(x => !x.paid), x => x.valor), faltam: L.filter(x => x.falta) };
}
function fixosMes(){
  const k = ym(today()), car = CARRO(), cm = creditosMes(k);
  const sal = sum(FIN.colabs, c => c.mensal);
  const outros = sum(FIN.fixos, f => f.freq === "anual" ? num(f.valor) / 12 : f.freq === "quinzenal" ? num(f.valor) * 2 : num(f.valor));
  const gasoleo = num(car.gasoleoMes), manut = manutMes(k), creditos = cm.parcelas, cartoes = cm.custoCartao, impostos = sum(IMP(), impMes);
  return { sal, outros, gasoleo, manut, creditos, cartoes, impostos, total: sal + outros + gasoleo + manut + creditos + cartoes + impostos };
}
/* warnings: overdue, due soon, missing monthly entries, diesel over budget */
function avisos(){
  const t = today(), k = ym(t), A = [];
  sched(FIN.inicio, fromN(toN(t) + 30)).filter(s => !s.paid).forEach(s => {
    const dd = toN(s.date) - toN(t);
    A.push({ nivel: dd < 0 ? "atr" : dd <= 7 ? "sem" : "mes", s, quando: dd < 0 ? `Atrasado ${-dd} ${-dd === 1 ? "dia" : "dias"}` : dd === 0 ? "Hoje" : dd === 1 ? "Amanhã" : `Daqui a ${dd} dias` });
  });
  creditosMes(k).faltam.forEach(x => A.push({ nivel:"sem", txt:`Falta inserir ${x.c.tipo === "cartao" ? "a fatura" : "a parcela"} de ${mesNome(k)} · ${x.c.nome}`, go:"creditos" }));
  const g = gasoleoGasto(k), gm = num(CARRO().gasoleoMes);
  if (gm && g > gm) A.push({ nivel:"sem", txt:`Gasóleo de ${mesNome(k)} já vai em ${eur(g)}: passou ${eur(g - gm)} do previsto (${eur(gm)})` });
  DOCS().forEach(d => { const n = docDias(d); if (n === null || n > num(d.aviso || 30)) return; A.push({ nivel: n < 0 ? "atr" : n <= 7 ? "sem" : "mes", txt: n < 0 ? `${d.nome}: caducou a ${short(d.validade)}` : `${d.nome}: caduca a ${short(d.validade)} (daqui a ${n} ${n === 1 ? "dia" : "dias"})`, go:"contabilista" }); });
  const f = fundoManut(); if (f.saldo < 0) A.push({ nivel:"sem", txt:`A manutenção dos carros já gastou mais ${eur(-f.saldo)} do que o guardado` });
  const ord = { atr:0, sem:1, mes:2 };
  return A.sort((a, b) => ord[a.nivel] - ord[b.nivel] || (a.s?.date || "").localeCompare(b.s?.date || ""));
}
function avisosHtml(A, all){
  if (!A.length) return `<p class="empty" style="margin:0">Sem avisos: está tudo em dia nos próximos 30 dias.</p>`;
  const G = [["atr", "Atrasado"], ["sem", "Esta semana e por fazer"], ["mes", "Nos próximos 30 dias"]];
  return G.map(([n, l]) => { const L = A.filter(x => x.nivel === n); if (!L.length) return "";
    return `<h4 class="avh ${n}">${l} · ${L.length}</h4><ul class="items av ${n}">${L.slice(0, all ? 99 : 8).map(x => x.s
      ? `<li><span>${esc(x.s.desc)}<small>${esc(x.quando)} · ${esc(fmtD(x.s.date, {weekday:"short", day:"numeric", month:"short"}))} · ${esc(x.s.cat)}</small></span>${x.s.semValor ? `<b class="need">valor por inserir</b><button class="link" data-tab="contabilista">Inserir</button>` : `<b>${eur(x.s.valor)}</b><button class="link" data-pay="${esc(x.s.key)}">Marcar como pago</button>`}</li>`
      : `<li><span>${esc(x.txt)}</span>${x.go ? `<button class="link" data-tab="${x.go}">Inserir</button>` : ""}</li>`).join("")}${L.length > (all ? 99 : 8) ? `<li class="mut">e mais ${L.length - 8}…</li>` : ""}</ul>`; }).join("");
}
function obraFin(o){
  const M = FIN.movs.filter(m => m.obra === o.id);
  const recebido = sum(M.filter(m => m.tipo === "entrada"), m => m.valor);
  const gastos = M.filter(m => m.tipo === "saida"), gastosT = sum(gastos, m => m.valor);
  const regs = EQ.registos.filter(r => r.obra === o.id);
  const dias = {}; regs.forEach(r => { dias[r.key] = (dias[r.key] || 0) + calc.pres(r); });
  const maoObra = sum(regs, r => calc.pres(r) * num(EQ.taxas[r.key]));
  const combs = EQ.comb.filter(c => c.obra === o.id && c.estado === "concluido"), combT = sum(combs, c => c.valor);
  const custos = gastosT + maoObra + combT, valor = num(o.valor), iv = obraIva(o);
  const et = o.etapas || [], feitas = et.filter(e => e.feito).length;
  const ivx = obraIvaX(o);
  return { M, recebido, iv, ivx, extras: extrasAp(o), total: iv.total, porReceber: ivx.total - recebido, gastos, gastosT, maoObra, dias, combs, combT, custos, margem: valor + extrasAp(o) - custos, prog: et.length ? Math.round(feitas / et.length * 100) : 0, feitas, et };
}
function range(p){
  const t = today(), y = t.slice(0, 4), m = ym(t);
  if (p === "ano") return [`${y}-01-01`, `${y}-12-31`, "este ano"];
  if (p === "mesant") { const k = addMonths(m, -1); return [`${k}-01`, lastDay(k), mesNome(k)]; }
  return [`${m}-01`, lastDay(m), mesNome(m)];
}

/* ---------- loading ---------- */
function setEq(j){
  const c = j.cfg;
  EQ.config = { inicio:c.inicio, bonus:c.bonus, pct:c.pct, sabado:c.sabado };
  EQ.equipa = c.equipa || []; EQ.taxas = c.taxas || {}; EQ.plano = c.plano || {}; EQ.pag = c.pag || {}; EQ.comb = c.comb || [];
  EQ.registos = (j.registos || []).map(r => ({ ...r, id: r.date + "_" + r.key }));
}
let loading = false;
async function load(){
  if (loading) return; loading = true;
  try {
    const [f, d] = await Promise.all([api("GET", "fin"), api("GET", "dados")]);
    FIN = f.fin; setEq(d); ready = true; status("");
    if (!EQ.config.inicio) EQ.config.inicio = FIN.inicio; // pay days need a start
    render(); idsEtapas();
  } catch (e) {
    if (e.status === 401 || e.status === 403) return lock(e.message);
    status(ready ? "Sem ligação: os dados podem não estar atualizados." : "Não foi possível ler os dados. Verifique a ligação à internet.");
  } finally { loading = false; }
}
/* each stage needs a fixed id so invoices and worker days can point to it */
let idsBusy = false;
async function idsEtapas(){
  if (idsBusy) return; idsBusy = true;
  try { for (const o of FIN.obras.filter(o => (o.etapas || []).some(e => !e.id))) await api("POST", "fin", { op:"upsert", key:"obras", item:{ ...o, etapas:o.etapas.map(e => e.id ? e : { ...e, id:eid() }) } }).then(j => { FIN = j.fin; }); }
  catch (_) {} finally { idsBusy = false; }
}
function status(t){ $("status").textContent = t || `A contar desde ${fmtD(FIN.inicio, {day:"numeric", month:"long", year:"numeric"})}.`; }
function lock(msg){
  document.querySelector("main").innerHTML = `<section class="card lock"><h2>Link necessário</h2><p>${esc(msg || "Abra esta página pelo seu link de responsável.")}</p><p class="miss">Abra primeiro a página da equipa com o seu link; depois esta página abre sozinha.</p></section>`;
  $("tabsbar").remove(); $("status").textContent = " ";
}
async function finOp(body, msg){ try { const j = await api("POST", "fin", body); FIN = j.fin; render(); if (msg) toast(msg); return true; } catch (e) { toast(e.message); return false; } }
const upsert = (key, item, msg) => finOp({ op:"upsert", key, item }, msg);
const remove = (key, id, msg) => finOp({ op:"remove", key, id }, msg);

/* ---------- rendering ---------- */
function render(){
  if (!FIN) return; const A = animNext; animNext = false;
  renderStats(); renderTabs(); ({ resumo:renderResumo, calendario:renderCal, obras:renderObras, movimentos:renderMovs, creditos:renderCreditos, contabilista:renderContab, fixos:renderFixos })[tab]();
  animate($("t-" + tab), A);
}
/* animations: numbers count up and bars grow when a tab opens (not on the background refresh) */
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function animate(root, on){
  if (!root) return; root.classList.toggle("anim", !!on && !calm()); if (!on || calm()) return;
  root.querySelectorAll("[data-cnt]").forEach(el => {
    const v = Number(el.dataset.cnt), f = el.dataset.f === "pct" ? x => Math.round(x) + "%" : x => eur(Math.round(x * 100) / 100), t0 = performance.now(), T = 900;
    const step = now => { const p = Math.min(1, (now - t0) / T), e = 1 - Math.pow(1 - p, 3); el.textContent = f(p < 1 ? v * e : v); if (p < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
}
const cnt = (v, f, cls = "") => `<b class="${cls}" data-cnt="${num(v)}"${f ? ` data-f="${f}"` : ""}>${f === "pct" ? Math.round(num(v)) + "%" : eur(v)}</b>`;
const COLS = ["var(--pay)","#F25C54","#E3A33B","#2E8B7A","#7C6BC4","#B93A32","#5B7DB1","#9A938A"];
function donut(rows, total){
  if (!total) return `<p class="empty" style="margin:0">Ainda sem gastos neste período.</p>`;
  const R = rows.slice(0, 7); if (rows.length > 7) R.push(["Outros", sum(rows.slice(7), x => x[1])]);
  let acc = 0;
  const segs = R.map(([, v], i) => { const p = v / total * 100, c = `<circle r="15.9155" cx="21" cy="21" pathLength="100" fill="none" stroke-width="7" style="stroke:${COLS[i % COLS.length]};stroke-dasharray:${p.toFixed(2)} 100;stroke-dashoffset:${(-acc).toFixed(2)};--d:${i * 90}ms"></circle>`; acc += p; return c; }).join("");
  return `<div class="donutw"><svg class="donut" viewBox="0 0 42 42" role="img" aria-label="Gastos por categoria"><circle r="15.9155" cx="21" cy="21" fill="none" stroke="var(--line)" stroke-width="7"></circle><g transform="rotate(-90 21 21)">${segs}</g><text x="21" y="20.5" text-anchor="middle" class="dt1">${esc(eur(total))}</text><text x="21" y="25.5" text-anchor="middle" class="dt2">gastos</text></svg>
    <table class="mini"><thead><tr><th>Categoria</th><th class="n">Valor</th><th class="n">%</th></tr></thead><tbody>${R.map(([k, v], i) => `<tr><td><i class="sw" style="background:${COLS[i % COLS.length]}"></i>${esc(k)}</td><td class="n">${eur(v)}</td><td class="n">${pct(v, total)}</td></tr>`).join("")}</tbody><tfoot><tr><td>Total</td><td class="n">${eur(total)}</td><td class="n">100%</td></tr></tfoot></table></div>`;
}
function renderTabs(){ document.querySelectorAll("[data-tab]").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === tab)); document.querySelectorAll(".tab").forEach(s => s.hidden = s.id !== "t-" + tab); }
function renderStats(){
  const t = today(), y = t.slice(0, 4), m = ym(t), c = cash(`${m}-01`, lastDay(m)), fy = faturacao(`${y}-01-01`, `${y}-12-31`), meta = num(FIN.metas?.anual);
  const s = [[eur(fy), `faturação de ${y}` + (meta ? ` · meta ${eur(meta)} (${pct(fy, meta)})` : "")], [eur(c.entradas), `recebido em ${mesNome(m)}`], [eur(c.saidas), `gasto em ${mesNome(m)}`], [eur(caixa(t)), "em caixa hoje"]];
  $("stats").innerHTML = s.map(x => `<div><span class="num">${esc(x[0])}</span><small>${esc(x[1])}</small></div>`).join("");
  const A = avisos(), at = A.filter(x => x.nivel === "atr").length, se = A.filter(x => x.nivel === "sem").length;
  status(at || se ? `Avisos: ${at ? `${at} em atraso` : ""}${at && se ? ", " : ""}${se ? `${se} para esta semana` : ""}. Veja o Resumo.` : "");
}

function renderResumo(){
  const [a, b, lab] = range(per), c = cash(a, b), fat = faturacao(a, b), fx = fixosMes(), t = today(), y = t.slice(0, 4), m = ym(t);
  const fm = faturacao(`${m}-01`, lastDay(m)), fy = faturacao(`${y}-01-01`, `${y}-12-31`), mm = num(FIN.metas?.mensal), ma = num(FIN.metas?.anual);
  const meta = (v, goal, l) => goal ? `<p style="margin:12px 0 4px;font-weight:700">${esc(l)}: ${eur(v)} de ${eur(goal)} <span class="mut">(${pct(v, goal)})</span></p><div class="bar meta"><i style="width:${Math.min(100, v / goal * 100)}%"></i></div><p class="mut" style="margin:4px 0 0;font-size:14px">${v >= goal ? "Meta atingida." : `Faltam ${eur(goal - v)}.`}</p>` : `<p class="mut">Sem meta ${l === "Este mês" ? "mensal" : "anual"}. Defina-a em Custos fixos.</p>`;
  const cats = Object.entries(c.byCat).sort((x, y) => y[1] - x[1]);
  // cash flow by month, from the start month to 3 months ahead
  const rows = []; let run = num(FIN.saldoInicial);
  const d0 = D0();
  for (let k = ym(d0), end = addMonths(m, 3); k <= end && rows.length < 18; k = addMonths(k, 1)) {
    const a1 = max(`${k}-01`, d0), b1 = lastDay(k);
    if (k <= m) { const cc = cash(a1, b1 > t ? t : b1); run += cc.entradas - cc.saidas; rows.push(`<tr><td>${esc(cap(mesNome(k)))} ${k.slice(0, 4)}${k === m ? " (até hoje)" : ""}</td><td class="n">${eur(cc.entradas)}</td><td class="n">${eur(cc.saidas)}</td><td class="n ${cc.entradas - cc.saidas < 0 ? "neg" : "pos"}">${eur(cc.entradas - cc.saidas)}</td><td class="n"><b>${eur(run)}</b></td></tr>`); }
    if (k >= m) { const prev = sum(sched(k === m ? fromN(toN(t) + 1) : a1, b1).filter(s => !s.paid), s => s.valor); rows.push(`<tr class="fut"><td>${esc(cap(mesNome(k)))} ${k.slice(0, 4)} · previsto</td><td class="n">—</td><td class="n">${eur(prev)}</td><td class="n">${eur(-prev)}</td><td class="n">${eur(run -= prev)}</td></tr>`); }
  }
  const prox = sched(t, fromN(toN(t) + 30)).filter(s => !s.paid);
  const cm = creditosMes(m), gg = gasoleoGasto(m), gm = num(CARRO().gasoleoMes), fm2 = fundoManut();
  const abertas = FIN.obras.filter(o => FATURA.includes(o.estado)).map(o => [o, obraFin(o)]).filter(([, f]) => f.porReceber > 0);
  const res = c.entradas - c.saidas, base = fat || c.entradas;
  // last 6 months, money in and out
  const M6 = []; for (let i = 5; i >= 0; i--) { const k = addMonths(m, -i), cc = cash(`${k}-01`, lastDay(k)); M6.push({ k, e:cc.entradas, s:cc.saidas, f:faturacao(`${k}-01`, lastDay(k)) }); }
  const top = Math.max(1, ...M6.map(x => Math.max(x.e, x.s)));
  const P3 = [["mes", "Este mês"], ["mesant", "Mês anterior"], ["ano", "Este ano"]].map(([p, l]) => { const [a1, b1] = range(p), cc = cash(a1, b1), f1 = faturacao(a1, b1); return { l, f:f1, e:cc.entradas, s:cc.saidas, r:cc.entradas - cc.saidas }; });
  const tx = sched(FIN.inicio, lastDay(m)).filter(s => isTax(s) && !s.paid);
  const hero = `<section class="card rhero"><div class="calh" style="margin-bottom:10px"><h2 style="margin:0">Resultado de ${esc(lab)}</h2><span class="mut">${esc(short(a))} a ${esc(short(b > t ? t : b))}</span></div>
    <div class="kpi big"><div class="k-f">${cnt(fat)}<small>faturação (obras fechadas)</small></div><div class="k-e">${cnt(c.entradas)}<small>recebido</small></div><div class="k-s">${cnt(c.saidas)}<small>gastos</small></div><div class="k-r">${cnt(res, "", res < 0 ? "neg" : "pos")}<small>recebido menos gastos</small></div><div class="k-m">${cnt(base ? (base - c.saidas) / base * 100 : 0, "pct")}<small>margem${fat ? " sobre a faturação" : " sobre o recebido"}</small></div><div class="k-c">${cnt(caixa(t))}<small>em caixa hoje</small></div></div>
    <p style="margin:10px 0 0">Os gastos são <b>${pct(c.saidas, fat)}</b> da faturação${fat ? "" : " (sem faturação neste período)"}.${fat ? ` Sobra <b>${eur(fat - c.saidas)}</b> (${pct(fat - c.saidas, fat)}).` : ""}${tx.length ? ` Impostos por pagar até ao fim do mês: <b>${eur(sum(tx, s => s.valor))}</b> <button class="link" data-tab="contabilista">Ver no Contabilista</button>` : ""}</p></section>`;
  const chart = `<section class="card"><h2>Entradas e saídas · últimos 6 meses</h2>
    <div class="cols" role="img" aria-label="Gráfico de entradas e saídas dos últimos 6 meses">${M6.map((x, i) => `<div class="colg"><div class="colb"><i class="c-in" style="--h:${(x.e / top * 100).toFixed(1)}%;--d:${i * 70}ms" title="Entradas ${esc(eur(x.e))}"></i><i class="c-out" style="--h:${(x.s / top * 100).toFixed(1)}%;--d:${i * 70 + 35}ms" title="Saídas ${esc(eur(x.s))}"></i></div><small>${esc(mesNome(x.k).slice(0, 3))}</small></div>`).join("")}</div>
    <div class="legend" style="margin:6px 0 10px"><span><b style="background:var(--ok)"></b>Entradas</span><span><b style="background:var(--red)"></b>Saídas</span></div>
    <div class="scroll"><table class="mini zebra"><thead><tr><th>Mês</th><th class="n">Faturação</th><th class="n">Entradas</th><th class="n">Saídas</th><th class="n">Resultado</th><th class="n">Margem</th></tr></thead><tbody>${M6.map(x => `<tr${x.k === m ? ' class="cur"' : ""}><td>${esc(cap(mesNome(x.k)))}${x.k === m ? " (até hoje)" : ""}</td><td class="n">${eur(x.f)}</td><td class="n">${eur(x.e)}</td><td class="n">${eur(x.s)}</td><td class="n ${x.e - x.s < 0 ? "neg" : "pos"}">${eur(x.e - x.s)}</td><td class="n">${x.e ? pct(x.e - x.s, x.e) : "—"}</td></tr>`).join("")}</tbody>
    <tfoot><tr><td>6 meses</td><td class="n">${eur(sum(M6, x => x.f))}</td><td class="n">${eur(sum(M6, x => x.e))}</td><td class="n">${eur(sum(M6, x => x.s))}</td><td class="n">${eur(sum(M6, x => x.e - x.s))}</td><td class="n">${pct(sum(M6, x => x.e - x.s), sum(M6, x => x.e))}</td></tr></tfoot></table></div></section>`;
  const comp = `<section class="card"><h2>Comparação</h2><div class="scroll"><table class="mini zebra"><thead><tr><th></th>${P3.map(x => `<th class="n">${esc(x.l)}</th>`).join("")}</tr></thead><tbody>
    <tr><td>Faturação</td>${P3.map(x => `<td class="n">${eur(x.f)}</td>`).join("")}</tr>
    <tr><td>Recebido</td>${P3.map(x => `<td class="n">${eur(x.e)}</td>`).join("")}</tr>
    <tr><td>Gastos</td>${P3.map(x => `<td class="n">${eur(x.s)}</td>`).join("")}</tr>
    <tr><td><b>Resultado</b></td>${P3.map(x => `<td class="n ${x.r < 0 ? "neg" : "pos"}">${eur(x.r)}</td>`).join("")}</tr>
    <tr><td>Margem</td>${P3.map(x => `<td class="n">${x.e ? pct(x.r, x.e) : "—"}</td>`).join("")}</tr>
    <tr><td>Gastos / faturação</td>${P3.map(x => `<td class="n">${pct(x.s, x.f)}</td>`).join("")}</tr></tbody></table></div>
    <p class="mut" style="font-size:14px;margin:8px 0 0">A margem é o resultado a dividir pelo recebido. As saídas contam os salários marcados como pagos.</p></section>`;
  $("t-resumo").innerHTML = `
  <div class="calh" style="margin-bottom:14px"><h2 style="margin:0">Resumo</h2><label style="margin:0;min-width:170px">Período dos números<select id="per"><option value="mes">Este mês</option><option value="mesant">Mês anterior</option><option value="ano">Este ano</option></select></label></div>
  ${hero}
  <div class="grid2">
    ${chart}${comp}
    <section class="card"><h2>Onde gastei mais · ${esc(lab)}</h2>${donut(cats, c.saidas)}</section>
    <section class="card avcard"><h2>Avisos: a vencer e a pagar</h2>${avisosHtml(avisos())}</section>
    <section class="card"><h2>Créditos e cartões · ${esc(mesNome(m))}</h2>
      <div class="kpi"><div><b>${eur(cm.divida)}</b><small>total em dívida</small></div><div><b>${eur(cm.parcelas)}</b><small>parcelas de créditos este mês</small></div><div><b>${eur(cm.faturas)}</b><small>faturas dos cartões este mês</small></div><div><b class="neg">${eur(cm.juros)}</b><small>juros e comissões este mês</small></div></div>
      <p style="margin:10px 0 0">Já pago: <b>${eur(cm.pago)}</b> · por pagar: <b>${eur(cm.porPagar)}</b>${cm.faltam.length ? ` · <span class="need">faltam inserir ${cm.faltam.length} ${cm.faltam.length === 1 ? "valor" : "valores"} deste mês</span>` : ""}.</p>
      <p class="mut" style="font-size:14px;margin:6px 0 0">O cartão de crédito está a custar-lhe <b>${eur(cm.custoCartao)}</b> este mês em juros e comissões.</p>
      <div class="acts"><button data-tab="creditos">Inserir valores do mês</button></div></section>
    <section class="card"><h2>Carros · ${esc(mesNome(m))}</h2>
      <table class="mini"><tbody><tr><td>Gasóleo gasto este mês</td><td class="n ${gm && gg > gm ? "neg" : ""}">${eur(gg)}${gm ? ` <small class="mut">de ${eur(gm)}</small>` : ""}</td></tr>
      <tr><td>Guardar para manutenção este mês ${CARRO().manutModo === "pct" ? `(${num(CARRO().manutPct)}% da faturação)` : "(valor fixo)"}</td><td class="n">${eur(manutMes(m))}</td></tr>
      <tr><td>Fundo de manutenção (guardado ${eur(fm2.guardado)} − gasto ${eur(fm2.gasto)})</td><td class="n ${fm2.saldo < 0 ? "neg" : "pos"}">${eur(fm2.saldo)}</td></tr></tbody></table>
      ${gm ? `<div class="bar meta" style="margin-top:10px"><i style="width:${Math.min(100, gg / gm * 100)}%;${gg > gm ? "background:var(--red)" : ""}"></i></div>` : `<p class="mut" style="font-size:14px;margin:8px 0 0">Indique o gasóleo previsto por mês em Custos fixos.</p>`}</section>
    <section class="card"><h2>Metas de faturação</h2>${meta(fm, mm, "Este mês")}${meta(fy, ma, "Este ano")}</section>
    <section class="card"><h2>Custos fixos por mês</h2>
      <table class="mini"><tbody><tr><td>Salários (${FIN.colabs.length} colaboradores)</td><td class="n">${eur(fx.sal)}</td></tr><tr><td>Outros custos fixos</td><td class="n">${eur(fx.outros)}</td></tr><tr><td>Gasóleo</td><td class="n">${eur(fx.gasoleo)}</td></tr><tr><td>Guardado para manutenção dos carros</td><td class="n">${eur(fx.manut)}</td></tr><tr><td>Parcelas de créditos (${esc(mesNome(m))})</td><td class="n">${eur(fx.creditos)}</td></tr><tr><td>Custo dos cartões de crédito (${esc(mesNome(m))})</td><td class="n">${eur(fx.cartoes)}</td></tr><tr><td>Impostos e contabilista (média por mês, sem IVA)</td><td class="n">${eur(fx.impostos)}</td></tr></tbody><tfoot><tr><td>Total por mês</td><td class="n">${eur(fx.total)}</td></tr></tfoot></table>
      <p style="margin:10px 0 0">Para pagar os custos fixos precisa de receber pelo menos <b>${eur(fx.total)}</b> por mês${mm ? `: são <b>${pct(fx.total, mm)}</b> da meta mensal` : ""}. Material e outros gastos variáveis vêm por cima. Seguro, IUC e inspeção ficam nos avisos e no calendário.</p>
    </section>
    <section class="card"><h2>Fluxo de caixa</h2><div class="scroll"><table class="mini"><thead><tr><th>Mês</th><th class="n">Entradas</th><th class="n">Saídas</th><th class="n">Resultado</th><th class="n">Em caixa</th></tr></thead><tbody>${rows.join("")}</tbody></table></div><p class="mut" style="font-size:14px;margin:8px 0 0">Começa com ${eur(num(FIN.saldoInicial))} em caixa antes do primeiro movimento (${esc(short(D0()))}). As linhas "previsto" contam só salários, custos fixos e carros ainda por pagar.</p></section>
    <section class="card"><h2>Por receber das obras</h2>${abertas.length ? `<ul class="items">${abertas.map(([o, f]) => `<li><span>${esc(o.nome)}<small>${esc(ESTADOS[o.estado])} · recebido ${eur(f.recebido)} de ${eur(f.total)}${f.iv.taxa ? " com IVA" : ""}${(n => n ? ` · próxima: ${n.i}.ª parcela ${eur(n.falta)}${n.data ? " a " + short(n.data) : ""}` : "")(parcelas(o, f).find(x => x.falta > 0.005))}</small></span><b>${eur(f.porReceber)}</b><button class="link" data-obra="${esc(o.id)}">Abrir</button></li>`).join("")}</ul><p style="margin:8px 0 0;font-weight:700">Total: ${eur(sum(abertas, x => x[1].porReceber))}</p>` : `<p class="empty" style="margin:0">Nada por receber.</p>`}</section>
  </div>`;
  $("per").value = per;
}

/* ---------- calendar ---------- */
function renderCal(){
  const [y, m] = view.split("-").map(Number), first = new Date(y, m-1, 1), n = new Date(y, m, 0).getDate(), lead = (first.getDay() + 6) % 7, t = today();
  const S = sched(`${view}-01`, lastDay(view)), pays = new Set(S.filter(s => s.kind === "sal").map(s => s.date));
  let h = ["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"].map(w => `<div class="wd">${w}</div>`).join("") + "<div></div>".repeat(lead);
  for (let i = 1; i <= n; i++) {
    const d = `${y}-${pad(m)}-${pad(i)}`, s = S.filter(x => x.date === d && x.kind !== "sal"), M = FIN.movs.filter(x => x.data === d);
    const ins = sum(M.filter(x => x.tipo === "entrada"), x => x.valor), outs = M.filter(x => x.tipo === "saida");
    const ev = [...s.filter(x => x.kind === "car").map(() => "ev-car"), ...s.filter(x => x.kind === "fix").map(() => "ev-fix"), ...s.filter(x => x.kind === "cr").map(() => "ev-cr"), ...s.filter(x => x.kind === "imp" || x.kind === "iva").map(() => "ev-imp"), ...(ins ? ["ev-in"] : []), ...(outs.length ? ["ev-out"] : [])];
    const lab = [fmtD(d), pays.has(d) ? "quinzena" : "", ...s.map(x => x.desc), ins ? `recebido ${eur(ins)}` : "", outs.length ? `${outs.length} gastos` : ""].filter(Boolean).join(", ");
    h += `<button class="day ${pays.has(d) ? "pay" : ""} ${d === t ? "today" : ""} ${d === sel ? "sel" : ""}" data-d="${d}" aria-label="${esc(lab)}"${d === sel ? ' aria-current="date"' : ""}>${i}<span class="ev">${ev.slice(0, 6).map(c => `<i class="${c}"></i>`).join("")}</span>${ins ? `<span class="amt in">+${esc(eur(ins))}</span>` : ""}${pays.has(d) ? '<span class="tag">Quinzena</span>' : ""}</button>`;
  }
  const S2 = sched(sel, sel), M = FIN.movs.filter(x => x.data === sel);
  $("t-calendario").innerHTML = `<div class="grid2">
    <section class="card"><div class="calh"><h2>${esc(cap(first.toLocaleDateString("pt-PT", {month:"long"})))} ${y}</h2><div><button data-cal="-1" aria-label="Mês anterior">‹</button><button data-cal="0">Hoje</button><button data-cal="1" aria-label="Mês seguinte">›</button></div></div>
      <div class="cal">${h}</div>
      <div class="legend"><span><b style="background:var(--pay)"></b>Quinzena (salários)</span><span><b class="ev-car" style="border-radius:50%"></b>Carro: seguro, IUC, inspeção</span><span><b class="ev-fix" style="border-radius:50%"></b>Custo fixo</span><span><b class="ev-cr" style="border-radius:50%"></b>Crédito ou cartão</span><span><b class="ev-imp" style="border-radius:50%"></b>Impostos (IVA, Seg. Social…)</span><span><b class="ev-in" style="border-radius:50%"></b>Dinheiro recebido</span><span><b class="ev-out" style="border-radius:50%"></b>Gasto registado</span></div>
      <p class="wsum">${esc(cap(mesNome(view)))}: por pagar ${eur(sum(S.filter(s => !s.paid), s => s.valor))} · recebido ${eur(sum(FIN.movs.filter(x => ym(x.data) === view && x.tipo === "entrada"), x => x.valor))} · gasto ${eur(cash(`${view}-01`, lastDay(view)).saidas)}</p>
    </section>
    <section class="card"><div class="dh"><h3>${esc(cap(fmtD(sel)))}</h3>${sel !== t ? `<button class="ghost" data-cal="0">Ir para hoje</button>` : ""}</div>
      <div class="sec"><h4>A pagar neste dia</h4>${S2.length ? `<ul class="items">${S2.map(schedLi).join("")}</ul>` : `<p class="miss" style="margin:0">Nada marcado.</p>`}</div>
      <div class="sec"><h4>Movimentos deste dia</h4>${M.length ? `<ul class="items">${M.map(movLi).join("")}</ul>` : `<p class="miss" style="margin:0">Nenhum movimento.</p>`}</div>
      <div class="sec"><h4>Registar entrada ou gasto</h4>${movForm({ data:sel })}</div>
    </section></div>`;
}
function schedLi(s){
  const det = s.kind === "sal" ? `<small>${s.sal.L.map(x => `${esc(x.c.nome)} ${eur(x.v)}${x.linked ? (x.real ? " (dias registados)" : " (previsto)") : ""}`).join(" · ")}</small>` : `<small>${esc(s.cat)}</small>`;
  return `<li><span>${esc(s.desc)}${det}</span>${s.semValor ? `<b class="need">valor por inserir</b>` : `<b>${eur(s.valor)}</b>`}${s.paid ? `<span class="paid">pago</span><button class="link" data-unpay="${esc(s.key)}">Desfazer</button>` : `<button class="link" data-pay="${esc(s.key)}">Marcar como pago</button>`}</li>`;
}
function movLi(m){
  const extra = [m.cat, m.loja, m.obra && obraNome(m.obra), etNome(m.obra, m.etapa), m.carro && carroNome(m.carro), m.desc].filter(Boolean).map(esc).join(" · ");
  return `<li><span>${m.tipo === "entrada" ? "Entrada" : "Gasto"}<small>${extra}</small></span><b class="${m.tipo === "entrada" ? "pos" : "neg"}">${m.tipo === "entrada" ? "+" : "−"}${eur(num(m.valor))}</b><button class="ghost" data-delmov="${esc(m.id)}" aria-label="Apagar movimento">×</button></li>`;
}
const etOpts = (obra, cur) => { const L = (FIN.obras.find(x => x.id === obra)?.etapas || []).filter(e => e.id); return L.length ? `<option value="">Sem etapa</option>` + L.map(e => `<option value="${esc(e.id)}"${e.id === cur ? " selected" : ""}>${esc(e.nome)}${e.feito ? " (feita)" : ""}</option>`).join("") : ""; };
const etNome = (obra, id) => id ? FIN.obras.find(x => x.id === obra)?.etapas?.find(e => e.id === id)?.nome || "" : "";
function catOpts(tipo, cur){ return (tipo === "entrada" ? CAT_IN : CAT_OUT).map(c => `<option${c === cur ? " selected" : ""}>${esc(c)}</option>`).join(""); }
function movForm(o = {}){
  const tipo = o.tipo || "saida";
  return `<div class="movform" data-movform><div class="row">
    <label>Tipo<select name="tipo"><option value="saida"${tipo === "saida" ? " selected" : ""}>Gasto</option><option value="entrada"${tipo === "entrada" ? " selected" : ""}>Entrada de dinheiro</option></select></label>
    <label>Categoria<select name="cat">${catOpts(tipo, o.cat)}</select></label>
    <label>Valor (€)<input type="number" name="valor" min="0" step="0.01" inputmode="decimal" value="${esc(o.valor ?? "")}"></label>
    <label>Dia<input type="date" name="data" value="${esc(o.data || today())}"></label>
    <label>IVA incluído (€)<input type="number" name="iva" min="0" step="0.01" inputmode="decimal" placeholder="opcional"></label></div>
    <div class="row"><label>Obra<select name="obra"><option value="">Sem obra</option>${FIN.obras.filter(x => x.estado !== "perdida").map(x => `<option value="${esc(x.id)}"${x.id === o.obra ? " selected" : ""}>${esc(x.nome)}</option>`).join("")}</select></label>
    <label class="l-etapa"${etOpts(o.obra) ? "" : " hidden"}>Etapa<select name="etapa">${etOpts(o.obra)}</select></label>
    ${FIN.carros.length ? `<label>Carro<select name="carro"><option value="">Nenhum</option>${FIN.carros.map(c => `<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join("")}</select></label>` : ""}
    <label style="grid-column:span 2">${o.fat ? "O que comprou" : "Descrição"}<input type="text" name="desc" placeholder="${o.fat ? "Ex.: cimento, 10 sacos de cola, tinta branca" : "Ex.: Gasóleo, Leroy Merlin, sinal do cliente"}"></label></div>
    <button class="pri" data-addmov>Guardar movimento</button></div>`;
}

/* ---------- jobs ---------- */
function renderObras(){
  const L = FIN.obras.slice().sort((a, b) => (a.estado === "perdida") - (b.estado === "perdida") || (b.criado || "").localeCompare(a.criado || ""));
  if (!obraSel || !FIN.obras.some(o => o.id === obraSel)) obraSel = L[0]?.id || null;
  const o = FIN.obras.find(x => x.id === obraSel);
  $("t-obras").innerHTML = `<div class="grid2">
    <section class="card"><h2>Obras</h2>
      ${L.length ? `<div class="olist">${L.map(x => { const f = obraFin(x); return `<button data-obra="${esc(x.id)}" aria-current="${x.id === obraSel}"><b>${esc(x.nome)}</b><small><span class="pill ${esc(x.estado)}">${esc(ESTADOS[x.estado] || "")}</span> ${eur(num(x.valor))} · ${esc(f.iv.lab)}${f.iv.taxa ? ` (total ${eur(f.iv.total)})` : ""}${x.cliente ? " · " + esc(x.cliente) : ""} · ${f.prog}% das etapas</small></button>`; }).join("")}</div>` : `<p class="empty">Ainda não há obras.</p>`}
      <h3 class="sub3" style="margin-top:22px">Nova obra</h3>
      <div data-item data-k="obras" data-id=""><div class="row"><label>Nome da obra<input name="nome" placeholder="Ex.: Remodelação T2 Algés"></label><label>Cliente<input name="cliente"></label></div>
      <div class="row"><label>Valor fechado, sem IVA (€)<input type="number" name="valor" min="0" step="10"></label><label>Estado<select name="estado">${Object.entries(ESTADOS).map(([k, v]) => `<option value="${k}"${k === "fechada" ? " selected" : ""}>${v}</option>`).join("")}</select></label><label>Data em que fechou<input type="date" name="fecho" value="${today()}"></label></div>
      <div class="row">${ivaSelects({})}</div>
      <button class="pri" data-save>Criar obra</button></div>
    </section>
    <section class="card" id="obra-det">${o ? obraHtml(o) : `<p class="empty">Crie a primeira obra para ver aqui tudo sobre ela.</p>`}</section></div>`;
}
/* stages: each can carry what was agreed (from the budget) and what was spent on it */
const UNS = ["m²", "ml", "m³", "un", "vg", "kg"];
function etapasHtml(o, f){
  const et = f.et, C = et.map(e => etCost(o, e)), V = et.filter(e => num(e.fechado) > 0), tF = sum(V, e => e.fechado), tMat = sum(C, c => c.mat), tMao = sum(C, c => c.mao), tMg = tF - tMat - tMao, v = num(o.valor);
  const D = et.map((e, i) => [e, C[i]]).filter(([e]) => e.feito);
  const unSel = (n, cur) => `<select name="${n}">${["", ...UNS].map(u => `<option value="${u}"${u === (cur || "") ? " selected" : ""}>${u || "—"}</option>`).join("")}</select>`;
  const qty = e => num(e.qtd) ? `${String(e.qtd).replace(".", ",")} ${esc(e.un || "")}` : "";
  const edit = (e, i) => `<details class="etedit"><summary>Editar etapa</summary><div data-etbox="${i}">
      <div class="row"><label>Nome<input name="nome" value="${esc(e.nome || "")}"></label><label>Capítulo<input name="grupo" value="${esc(e.grupo || "")}" placeholder="opcional"></label></div>
      <label>Descrição<textarea name="desc" rows="2">${esc(e.desc || "")}</textarea></label>
      <div class="row"><label>Quantidade<input type="number" name="qtd" min="0" step="0.1" inputmode="decimal" value="${esc(e.qtd ?? "")}"></label><label>Unidade${unSel("un", e.un)}</label><label>Valor fechado, sem IVA (€)<input type="number" name="fechado" min="0" step="1" inputmode="decimal" value="${esc(e.fechado ?? "")}"></label></div>
      <div class="acts" style="margin-top:6px"><button class="pri" data-etsave="${i}">Guardar etapa</button><button class="ghost" data-etrm="${i}">Retirar etapa</button></div></div></details>`;
  let lastG = null;
  const li = (e, i) => {
    const g = e.grupo && e.grupo !== lastG ? `<li class="etg">${esc(e.grupo)}</li>` : ""; lastG = e.grupo || lastG;
    const c = C[i], has = num(e.fechado) > 0 || c.mat || c.mao, m = c.margem;
    const auto = [c.fatMat ? `faturas ${eur(c.fatMat)}` : "", c.diasV ? `${String(c.dias).replace(".", ",")} ${c.dias === 1 ? "dia" : "dias"} da equipa ${eur(c.diasV)}` : "", c.fatMao ? `subempreitadas ${eur(c.fatMao)}` : ""].filter(Boolean);
    return g + `<li class="et2 ${e.feito ? "done" : ""}"><div class="eth"><input type="checkbox" data-etapa="${i}"${e.feito ? " checked" : ""} aria-label="${esc(e.nome)}"><div class="etn"><b>${esc(e.nome)}</b>${qty(e) ? `<small><span class="qt">${qty(e)}</span></small>` : ""}${e.desc ? `<small class="etd" title="Carregue para ler tudo">${esc(e.desc)}</small>` : ""}${e.data ? `<small class="mut">feita a ${esc(short(e.data))}</small>` : ""}</div>${has ? "" : `<button class="ghost" data-etrm="${i}" aria-label="Retirar etapa">×</button>`}</div>
      ${has || num(e.fechado) === 0 && (e.desc || num(e.qtd)) ? `<div class="etv" data-etbox="${i}"><div><small>Fechado</small><b>${eur(num(e.fechado))}</b></div><label><small>${c.fatMat ? `Material: faturas ${eur(c.fatMat)} + à mão` : "Gastei em material"}</small><input type="number" name="material" min="0" step="1" inputmode="decimal" value="${esc(e.material ?? "")}" placeholder="0"></label><label><small>${c.diasV || c.fatMao ? `Mão de obra: ${eur(c.diasV + c.fatMao)} + à mão` : "Mão de obra"}</small><input type="number" name="mao" min="0" step="1" inputmode="decimal" value="${esc(e.mao ?? "")}" placeholder="0"></label><div><small>Margem (líquido)</small><b class="${m < 0 ? "neg" : "pos"}">${eur(m)}</b><small>${!c.mat && !c.mao ? "escreva os gastos" : `gasto ${eur(c.mat + c.mao)} · ${pct(m, num(e.fechado))}`}</small></div><button data-etsave="${i}">Guardar</button></div>${auto.length ? `<p class="etauto">Já contado sozinho: ${auto.map(esc).join(" · ")}</p>` : ""}` : ""}
      ${edit(e, i)}</li>`;
  };
  return `<div class="sec"><h4>Etapas · ${f.feitas} de ${et.length} (${f.prog}%)</h4><div class="bar meta" style="margin-bottom:8px"><i style="width:${f.prog}%"></i></div>
    ${V.length ? `<div class="scroll"><table class="mini zebra etsum"><thead><tr><th></th><th class="n">Fechado (bruto)</th><th class="n">Material</th><th class="n">Mão de obra</th><th class="n">Margem (líquido)</th></tr></thead><tbody>
      <tr><td>Todas as etapas</td><td class="n"><b>${eur(tF)}</b></td><td class="n">${eur(tMat)}</td><td class="n">${eur(tMao)}</td><td class="n"><b class="${tMg < 0 ? "neg" : "pos"}">${eur(tMg)}</b> <small>${pct(tMg, tF)}</small></td></tr>
      <tr><td>Etapas feitas</td><td class="n">${eur(sum(D, x => x[0].fechado))}</td><td class="n">${eur(sum(D, x => x[1].mat))}</td><td class="n">${eur(sum(D, x => x[1].mao))}</td><td class="n">${eur(sum(D, x => x[1].margem))}</td></tr>
      </tbody></table></div>
      ${v && Math.abs(tF - v) > 1 ? `<p class="need" style="margin:6px 0 0">As etapas somam ${eur(tF)} e o valor fechado da obra é ${eur(v)}: diferença de ${eur(Math.abs(v - tF))}.</p>` : ""}
      <p class="mut" style="font-size:14px;margin:6px 0 8px">Fechado é o valor do orçamento, sem IVA (faturação bruta). As faturas e gastos ligados a uma etapa entram sozinhos no material; os dias que a equipa marca numa etapa entram sozinhos na mão de obra (dias × diária). O que faltar escreve à mão. A margem é o que fica para a empresa (faturação líquida).</p>` : ""}
    <ul class="etapas2">${et.map(li).join("")}</ul>
    <details class="etnew"><summary>Juntar etapa</summary><div data-etbox="new">
      <div class="row"><label>Nome<input id="et-new" name="nome" placeholder="Ex.: Trabalhos de pladur"></label><label>Capítulo<input name="grupo" placeholder="opcional"></label></div>
      <label>Descrição<textarea name="desc" rows="2" placeholder="Ex.: Pladur na sala, hall, casa de banho e cozinha"></textarea></label>
      <div class="row"><label>Quantidade<input type="number" name="qtd" min="0" step="0.1" inputmode="decimal"></label><label>Unidade${unSel("un", "m²")}</label><label>Valor fechado, sem IVA (€)<input type="number" name="fechado" min="0" step="1" inputmode="decimal"></label></div>
      <button class="pri" data-etadd>Juntar etapa</button></div></details></div>`;
}
/* extra work during the job: value, the client's OK, what it cost, and whether it was paid */
const exPaid = (o, x) => FIN.movs.find(m => m.ref === `extra:${o.id}:${x.id}`);
function extrasHtml(o, f){
  const L = EXTRAS(o), ap = L.filter(x => x.aprovado), r = f.iv.taxa ? f.ivx.r : 0, cI = v => Math.round(num(v) * (1 + r) * 100) / 100;
  const fields = (x, i) => `<div class="row"><label style="grid-column:span 2">O que foi pedido<input name="desc" value="${esc(x.desc || "")}" placeholder="Ex.: Mais 2 tomadas na cozinha"></label><label>Valor, sem IVA (€)<input type="number" name="valor" min="0" step="1" inputmode="decimal" value="${esc(x.valor ?? "")}"></label></div>
    <div class="row"><label>Dia do pedido<input type="date" name="data" value="${esc(x.data || today())}"></label><label class="chk"><input type="checkbox" name="aprovado"${x.aprovado ? " checked" : ""}> O cliente aprovou</label><label>Como aprovou<input name="como" value="${esc(x.como || "")}" placeholder="Ex.: WhatsApp a 5/01, assinado"></label></div>
    <div class="row"><label>Gastei em material (€)<input type="number" name="material" min="0" step="1" inputmode="decimal" value="${esc(x.material ?? "")}"></label><label>Mão de obra (€)<input type="number" name="mao" min="0" step="1" inputmode="decimal" value="${esc(x.mao ?? "")}"></label></div>`;
  const li = (x, i) => { const pg = exPaid(o, x), m = num(x.valor) - num(x.material) - num(x.mao);
    return `<li class="ex"><div class="exh"><div class="etn"><b>${esc(x.desc || "Trabalho a mais")}</b><small>pedido a ${esc(short(x.data || ""))} · ${x.aprovado ? `<span class="paid">aprovado${x.como ? ": " + esc(x.como) : ""}</span>` : `<span class="need">por aprovar pelo cliente</span>`}${pg ? ` · <span class="paid">pago a ${esc(short(pg.data))}</span>` : ""}</small></div>
      <div class="exv"><b>${eur(num(x.valor))}</b><small>${r ? `${eur(cI(x.valor))} com IVA` : "sem IVA"}</small>${num(x.material) || num(x.mao) ? `<small class="${m < 0 ? "neg" : "pos"}">margem ${eur(m)}</small>` : ""}</div></div>
      <div class="acts" style="margin-top:6px">${x.aprovado && !pg ? `<button data-expay="${esc(x.id)}">Registar pagamento</button>` : ""}${pg ? `<button class="link" data-exunpay="${esc(x.id)}">Desfazer pagamento</button>` : ""}</div>
      <details class="etedit"><summary>Alterar</summary><div data-exbox="${i}">${fields(x, i)}<div class="acts" style="margin-top:6px"><button class="pri" data-exsave="${i}">Guardar</button><button class="ghost" data-exrm="${i}">Apagar</button></div></div></details></li>`; };
  return `<div class="sec"><h4>Trabalhos a mais${L.length ? ` · ${L.length}` : ""}</h4>
    ${L.length ? `<p style="margin:0 0 8px">Aprovados: <b>${eur(sum(ap, x => x.valor))}</b>${r ? ` (${eur(cI(sum(ap, x => x.valor)))} com IVA)` : ""} · já pagos: <b>${eur(sum(ap.filter(x => exPaid(o, x)), x => cI(x.valor)))}</b>${L.length - ap.length ? ` · <span class="need">${L.length - ap.length} por aprovar</span>` : ""}</p>
      <ul class="etapas2">${L.map(li).join("")}</ul>` : `<p class="mut" style="margin:0 0 8px;font-size:14px">Extras que o cliente pede durante a obra. Registe o pedido, o valor e como o cliente aprovou (ex.: mensagem de WhatsApp), para nada ficar por cobrar.</p>`}
    <details class="etnew"><summary>Juntar trabalho a mais</summary><div data-exbox="new">${fields({}, "new")}<button class="pri" data-exadd>Juntar</button></div></details>
    ${ap.length ? `<p class="mut" style="font-size:14px;margin:6px 0 0">Os aprovados somam ao valor a receber da obra e ao IVA. Não mudam as parcelas: cobram-se à parte com "Registar pagamento".</p>` : ""}</div>`;
}
const parcEdit = (o, open) => `<details class="etedit" style="margin-left:0"${open ? " open" : ""}><summary>Alterar parcelas</summary><div data-etbox="parc">${parcInputs(o, true)}<button class="pri" data-parcsave>Guardar parcelas</button></div></details>`;
function parcHtml(o, f){
  const L = parcelas(o, f), tp = sum(L, x => x.p);
  if (!L.length) return `<div class="sec"><h4>Parcelas de pagamento</h4><p class="miss" style="margin:0">Ainda sem parcelas. Vêm do orçamento quando enviar o link; também pode escrevê-las aqui.</p>${parcEdit(o, true)}</div>`;
  const st = x => x.falta <= 0.005 ? `<span class="paid">paga</span>` : x.pago > 0 ? `<span class="need">falta ${eur(x.falta)}</span>` : (x.data && x.data < today() ? `<span class="need">atrasada</span>` : `<span class="mut">por receber</span>`);
  return `<div class="sec"><h4>Parcelas de pagamento</h4><div class="scroll"><table class="mini zebra"><thead><tr><th>Parcela</th><th class="n">%</th><th class="n">Valor${f.iv.taxa ? " (com IVA)" : ""}</th><th>Data prevista</th><th>Estado</th><th></th></tr></thead><tbody>${L.map(x => `<tr><td>${x.i}.ª${x.desc ? ` · ${esc(x.desc)}` : ""}</td><td class="n">${x.p}%</td><td class="n"><b>${eur(x.v)}</b></td><td>${x.data ? esc(short(x.data)) : "—"}</td><td>${st(x)}</td><td>${x.falta > 0.005 ? `<button class="link" data-parc="${x.i}">Registar pagamento</button>` : ""}</td></tr>`).join("")}</tbody>
    <tfoot><tr><td>Total</td><td class="n ${Math.round(tp) !== 100 ? "neg" : ""}">${Math.round(tp * 100) / 100}%</td><td class="n">${eur(sum(L, x => x.v))}</td><td colspan="3">recebido ${eur(f.recebido)}</td></tr></tfoot></table></div>
    ${Math.round(tp) !== 100 ? `<p class="need" style="margin:6px 0 0">As parcelas somam ${Math.round(tp * 100) / 100}%: devem somar 100%.</p>` : ""}
    <p class="mut" style="font-size:14px;margin:6px 0 0">O dinheiro recebido desta obra vai pagando as parcelas por ordem. "Registar pagamento" cria a entrada em Movimentos com o valor que falta dessa parcela.</p>${parcEdit(o)}</div>`;
}
function obraHtml(o){
  const f = obraFin(o), v = num(o.valor);
  const field = (n, l, t = "text", x = "") => `<label${x}>${l}<input type="${t}" name="${n}" value="${esc(o[n] ?? "")}"${t === "number" ? ' min="0" step="10"' : ""}></label>`;
  const byCat = {}; f.gastos.forEach(m => byCat[m.cat] = (byCat[m.cat] || 0) + num(m.valor));
  return `<div class="dh"><h3>${esc(o.nome)}</h3><span class="pill ${esc(o.estado)}">${esc(ESTADOS[o.estado] || "")}</span></div>
    <div class="kpi" style="margin-top:12px"><div><b>${eur(v)}</b><small>valor fechado${f.iv.taxa ? " (sem IVA)" : ""}</small></div>${f.iv.taxa ? `<div><b>${eur(f.iv.total)}</b><small>total com IVA</small></div>` : ""}<div><b>${eur(f.recebido)}</b><small>recebido</small></div><div><b>${eur(f.porReceber)}</b><small>por receber</small></div><div><b class="${f.margem < 0 ? "neg" : "pos"}">${eur(f.margem)}</b><small>margem (${pct(f.margem, v)})</small></div></div>
    <div class="sec"><h4>IVA do orçamento</h4><table class="mini"><tbody>
      <tr><td>Valor sem IVA</td><td class="n">${eur(f.iv.base)}</td></tr>
      ${f.iv.taxa ? `<tr><td>IVA a ${f.iv.taxa}% sobre ${f.iv.parte === 100 ? "o total" : `${f.iv.parte}% do orçamento (${eur(f.iv.sobre)})`}</td><td class="n">${eur(f.iv.iva)}</td></tr>` : `<tr><td>Obra sem IVA</td><td class="n">0 €</td></tr>`}
      </tbody><tfoot><tr><td>Total a receber do cliente</td><td class="n">${eur(f.iv.total)}</td></tr></tfoot></table>
      ${f.iv.taxa ? `<p class="mut" style="font-size:14px;margin:6px 0 0">Cada pagamento recebido desta obra leva a sua parte de IVA (${(f.iv.r / (1 + f.iv.r) * 100).toFixed(2).replace(".", ",")}% do valor recebido), que vai para o IVA a entregar no Contabilista. A faturação e a margem contam o valor sem IVA.${f.iv.taxa === 6 ? " A taxa de 6% é para obras de remodelação em habitação; confirme as condições com o contabilista." : ""}</p>` : ""}</div>
    ${parcHtml(o, f)}
    ${etapasHtml(o, f)}
    ${extrasHtml(o, f)}
    <div class="sec"><h4>Custos desta obra</h4><table class="mini"><tbody>
      ${Object.entries(byCat).map(([k, x]) => `<tr><td>${esc(k)}</td><td class="n">${eur(x)}</td></tr>`).join("")}
      <tr><td>Mão de obra registada (${Object.entries(f.dias).map(([k, d]) => `${esc(EQ.equipa.find(w => w.id === k)?.nome || k)} ${String(d).replace(".", ",")} d`).join(", ") || "sem dias"})</td><td class="n">${eur(f.maoObra)}</td></tr>
      ${f.combT ? `<tr><td>Trabalhos combinados concluídos</td><td class="n">${eur(f.combT)}</td></tr>` : ""}
      </tbody><tfoot><tr><td>Total de custos</td><td class="n">${eur(f.custos)}</td></tr></tfoot></table>
      <p class="mut" style="font-size:14px;margin:6px 0 0">A mão de obra vem dos dias em que cada trabalhador escolheu esta obra no seu registo, a multiplicar pela diária.</p></div>
    <div class="sec"><h4>Registar recebimento ou gasto desta obra</h4>${movForm({ obra:o.id, tipo:"entrada", cat:"Pagamento de cliente" })}</div>
    ${f.M.length ? `<div class="sec"><h4>Movimentos da obra</h4><ul class="items">${f.M.slice().sort((a, b) => b.data.localeCompare(a.data)).map(m => movLi({ ...m, desc: short(m.data) + (m.desc ? " · " + m.desc : "") })).join("")}</ul></div>` : ""}
    <div class="sec" data-item data-k="obras" data-id="${esc(o.id)}"><h4>Dados da obra</h4>
      <div class="row">${field("nome", "Nome")}${field("cliente", "Cliente")}${field("contacto", "Contacto do cliente", "tel")}</div>
      <div class="row">${field("morada", "Morada", "text", ' style="grid-column:span 2"')}${field("valor", "Valor fechado, sem IVA (€)", "number")}</div>
      <div class="row">${ivaSelects(o)}</div>
      <div class="row"><label>Estado<select name="estado">${Object.entries(ESTADOS).map(([k, x]) => `<option value="${k}"${k === o.estado ? " selected" : ""}>${x}</option>`).join("")}</select></label>${field("fecho", "Data em que fechou", "date")}${field("inicio", "Início", "date")}${field("fim", "Fim previsto", "date")}</div>
      <label>Notas e processos<textarea name="notas" placeholder="Ex.: falta escolher azulejo com o cliente; licença pedida a 3/1">${esc(o.notas || "")}</textarea></label>
      <div class="acts"><button class="pri" data-save>Guardar dados</button><button class="ghost" data-del>Apagar obra</button></div>
      <p class="mut" style="font-size:14px;margin:8px 0 0">Só as obras "Em curso" aparecem na página dos trabalhadores. A faturação conta as obras fechadas, em curso e concluídas, na data em que fecharam.</p></div>`;
}

/* invoices live on their own page (faturas.html); here only "Ver fatura" */
const fotoUrl = id => `/api/foto?k=${encodeURIComponent(K || "")}&p=${encodeURIComponent(id)}`;

/* ---------- movements (database) ---------- */
const MF = { mes: today().slice(0, 7), tipo: "", cat: "", obra: "", ord: "maior" };
const ORD = { maior: (a, b) => num(b.valor) - num(a.valor) || b.data.localeCompare(a.data), menor: (a, b) => num(a.valor) - num(b.valor) || b.data.localeCompare(a.data), recente: (a, b) => b.data.localeCompare(a.data) || num(b.valor) - num(a.valor), antigo: (a, b) => a.data.localeCompare(b.data) || num(b.valor) - num(a.valor) };
/* movements plus the salaries paid through the team page, as one list in the chosen order */
function movRows(){
  const M = FIN.movs.filter(m => (!MF.mes || ym(m.data) === MF.mes) && (!MF.tipo || m.tipo === MF.tipo) && (!MF.cat || m.cat === MF.cat) && (!MF.obra || m.obra === MF.obra));
  const salOk = (!MF.tipo || MF.tipo === "saida") && (!MF.cat || MF.cat === "Salários") && !MF.obra;
  const S = salOk ? cash(MF.mes ? `${MF.mes}-01` : FIN.inicio, MF.mes ? lastDay(MF.mes) : today()).sal.map(x => ({ sal:true, data:x.P, tipo:"saida", cat:"Salários", desc:x.L.map(y => `${y.c.nome} ${eur(y.v)}`).join(", "), valor:x.total })) : [];
  return M.concat(S).sort(ORD[MF.ord] || ORD.maior);
}
function renderMovs(){
  const R = movRows(), ins = sum(R.filter(m => m.tipo === "entrada"), m => m.valor), outs = sum(R.filter(m => m.tipo === "saida" && !m.sal), m => m.valor), sal = R.filter(m => m.sal).map(m => ({ total:m.valor }));
  $("t-movimentos").innerHTML = `<div class="grid2">
    <section class="card"><h2>Registar movimento</h2><p class="fatlink"><a class="link" href="/faturas">Faturas de compras: fotografar e procurar faturas</a></p>${movForm({})}<p class="mut" style="font-size:14px;margin:10px 0 0">Os salários não precisam de ser registados aqui: entram sozinhos quando marca a quinzena como paga.</p></section>
    <section class="card"><h2>Filtros</h2><div class="row">
      <label>Mês<input type="month" id="mf-mes" value="${esc(MF.mes)}"></label>
      <label>Tipo<select id="mf-tipo"><option value="">Todos</option><option value="entrada"${MF.tipo === "entrada" ? " selected" : ""}>Entradas</option><option value="saida"${MF.tipo === "saida" ? " selected" : ""}>Gastos</option></select></label>
      <label>Categoria<select id="mf-cat"><option value="">Todas</option>${[...CAT_IN, ...CAT_OUT].map(c => `<option${c === MF.cat ? " selected" : ""}>${esc(c)}</option>`).join("")}</select></label>
      <label>Ordenar<select id="mf-ord"><option value="maior"${MF.ord === "maior" ? " selected" : ""}>Maior valor primeiro</option><option value="menor"${MF.ord === "menor" ? " selected" : ""}>Menor valor primeiro</option><option value="recente"${MF.ord === "recente" ? " selected" : ""}>Mais recentes primeiro</option><option value="antigo"${MF.ord === "antigo" ? " selected" : ""}>Mais antigos primeiro</option></select></label>
      <label>Obra<select id="mf-obra"><option value="">Todas</option>${FIN.obras.map(o => `<option value="${esc(o.id)}"${o.id === MF.obra ? " selected" : ""}>${esc(o.nome)}</option>`).join("")}</select></label></div>
      <div class="kpi"><div><b class="pos">${eur(ins)}</b><small>entradas</small></div><div><b class="neg">${eur(outs + sum(sal, s => s.total))}</b><small>gastos${sal.length ? " (com salários pagos)" : ""}</small></div><div><b>${eur(ins - outs - sum(sal, s => s.total))}</b><small>diferença</small></div></div>
    </section></div>
    <section class="card" style="margin-top:22px"><div class="calh"><h2>Base de dados de movimentos</h2><button id="mov-copy">Copiar para Excel</button></div>
    <div class="scroll">${R.length ? `<table class="db"><thead><tr><th>Dia</th><th>Tipo</th><th>Categoria</th><th>Descrição</th><th>Obra</th><th>Carro</th><th class="n">Valor</th><th></th></tr></thead><tbody>
      ${R.map(m => `<tr><td>${esc(short(m.data))}</td><td>${m.tipo === "entrada" ? "Entrada" : "Gasto"}</td><td>${esc(m.cat)}</td><td>${m.loja ? `<b>${esc(m.loja)}</b>${m.desc ? " · " : ""}` : ""}${esc(m.desc)}${m.foto ? ` <button class="link" data-verfat="${esc(m.foto)}">Ver fatura</button>` : ""}</td><td>${esc(obraNome(m.obra))}</td><td>${esc(carroNome(m.carro))}</td><td class="n ${m.tipo === "entrada" ? "pos" : "neg"}">${m.tipo === "entrada" ? "+" : "−"}${eur(num(m.valor))}</td><td>${m.sal ? '<span class="mut">da equipa</span>' : `<button class="ghost" data-delmov="${esc(m.id)}" aria-label="Apagar">×</button>`}</td></tr>`).join("")}
    </tbody></table>` : `<p class="empty">Sem movimentos com estes filtros.</p>`}</div></section>`;
}
function movTSV(){
  const c = v => String(v ?? "").replace(/[\t\n\r]+/g, " "), n = v => String(num(v)).replace(".", ",");
  return [["Dia","Tipo","Categoria","Loja","NIF","N.º fatura","Descrição","Obra","Carro","IVA","Valor"].join("\t"), ...movRows().map(m => [m.data, m.tipo === "entrada" ? "Entrada" : "Gasto", m.cat, m.loja, m.fatura?.nif, m.fatura?.num, m.desc, obraNome(m.obra), carroNome(m.carro), m.fatura ? n(m.fatura.iva) : "", (m.tipo === "entrada" ? "" : "-") + n(m.valor)].map(c).join("\t"))].join("\n");
}

/* ---------- credits and credit cards: the owner types each month's amounts ---------- */
let crMes = today().slice(0, 7);
function renderCreditos(){
  const k = crMes, cm = creditosMes(k), mn = `${mesNome(k)} ${k.slice(0, 4)}`;
  sched(`${k}-01`, lastDay(k)); // fills the lookup for "mark as paid"
  const box = x => { const c = x.c, e = c.meses?.[k] || {}, card = c.tipo === "cartao", key = `cr:${c.id}:${k}`;
    return `<div class="box" data-cr="${esc(c.id)}"><div class="dh"><h4>${esc(c.nome)}</h4><span class="pill ${card ? "cartao" : "credito"}">${card ? "Cartão de crédito" : "Crédito"}</span></div>
      <div class="row"><label>Nome<input name="nome" value="${esc(c.nome)}"></label><label>Tipo<select name="tipo"><option value="credito"${card ? "" : " selected"}>Crédito / empréstimo</option><option value="cartao"${card ? " selected" : ""}>Cartão de crédito</option></select></label><label>Dia de pagamento<input type="number" name="dia" min="1" max="31" value="${esc(c.dia || "")}"></label><label>Total em dívida (€)<input type="number" name="divida" step="0.01" min="0" value="${esc(c.divida ?? "")}"></label></div>
      <div class="row crm"><label>${card ? "Fatura" : "Parcela"} de ${esc(mn)} (€)<input type="number" name="valor" step="0.01" min="0" value="${esc(e.valor ?? "")}" placeholder="Insira o valor"></label><label>Juros e comissões de ${esc(mesNome(k))} (€)<input type="number" name="custo" step="0.01" min="0" value="${esc(e.custo ?? "")}"></label>
      <div class="crst">${x.falta ? `<span class="need">Valor deste mês por inserir</span>` : x.paid ? `<span class="paid">Pago</span> <button class="link" data-unpay="${esc(key)}">Desfazer</button>` : `<button class="link" data-pay="${esc(key)}">Marcar como pago</button>`}</div></div>
      ${c.atualizado ? `<p class="mut" style="font-size:13px;margin:0 0 6px">Dívida atualizada a ${esc(short(c.atualizado))}.</p>` : ""}
      <div class="acts" style="margin-top:0"><button class="pri" data-savecr>Guardar</button><button class="ghost" data-delcr>Apagar</button></div></div>`; };
  const NEWF = [["nome","Nome (banco, carrinha, cartão…)"],["tipo","Tipo","select",[["credito","Crédito / empréstimo"],["cartao","Cartão de crédito"]]],["dia","Dia de pagamento","number"],["divida","Total em dívida (€)","number"]];
  $("t-creditos").innerHTML = `<div class="grid2">
    <section class="card"><div class="calh"><h2>Créditos e cartões</h2><label style="margin:0;min-width:180px">Mês<input type="month" id="cr-mes" value="${esc(k)}"></label></div>
      <div class="kpi"><div><b>${eur(cm.divida)}</b><small>total em dívida</small></div><div><b>${eur(cm.parcelas + cm.faturas)}</b><small>a pagar em ${esc(mesNome(k))}</small></div><div><b class="neg">${eur(cm.juros)}</b><small>juros e comissões</small></div><div><b>${eur(cm.custoCartao)}</b><small>custo dos cartões</small></div></div>
      <table class="mini" style="margin-top:10px"><thead><tr><th>Nome</th><th class="n">Em dívida</th><th class="n">${esc(cap(mesNome(k)))}</th><th class="n">Juros</th><th></th></tr></thead><tbody>${cm.L.map(x => `<tr><td>${esc(x.c.nome)}${x.c.tipo === "cartao" ? ' <small class="mut">cartão</small>' : ""}</td><td class="n">${eur(num(x.c.divida))}</td><td class="n">${x.falta ? '<span class="need">por inserir</span>' : eur(x.valor)}</td><td class="n">${eur(x.custo)}</td><td>${x.paid ? '<span class="paid">pago</span>' : ""}</td></tr>`).join("") || `<tr><td colspan="5" class="mut">Ainda sem créditos nem cartões.</td></tr>`}</tbody>
      <tfoot><tr><td>Total</td><td class="n">${eur(cm.divida)}</td><td class="n">${eur(cm.parcelas + cm.faturas)}</td><td class="n">${eur(cm.juros)}</td><td></td></tr></tfoot></table>
      <p class="mut" style="font-size:14px;margin:10px 0 0">Insira todos os meses o valor da parcela ou da fatura, porque muda. Atualize também o total em dívida quando quiser. "Marcar como pago" regista o pagamento em Movimentos. Se as compras feitas com o cartão já estão em Movimentos, registe aqui só os juros e comissões, para não contar a despesa duas vezes.</p></section>
    <section class="card"><h2>Os seus créditos e cartões</h2><div class="boxes">${cm.L.map(box).join("")}${itemBox("creditos", { tipo:"credito" }, NEWF, "Juntar crédito ou cartão")}</div></section></div>`;
}

/* ---------- accountant: VAT, Social Security, IRS, IRC, IUC and other payments to the State ---------- */
let ivaSel = null;
function renderContab(){
  const t = today(), k = ym(t), y = t.slice(0, 4), soon = fromN(toN(t) + 120);
  const L = sched(FIN.inicio, soon).filter(isTax), open = L.filter(s => !s.paid);
  const atr = open.filter(s => s.date < t), mes = open.filter(s => ym(s.date) === k && s.date >= t);
  const pagoAno = sum(FIN.movs.filter(m => m.tipo === "saida" && (m.cat === "Impostos e contabilidade" || m.cat === "Carro – IUC") && m.data.slice(0, 4) === y), m => m.valor);
  const pers = ivaPeriods(ym(FIN.inicio), k).reverse(), curP = ivaPer(k); if (!ivaSel || !pers.includes(ivaSel)) ivaSel = curP;
  const ic = ivaCalc(curP), sv = ivaCalc(ivaSel);
  // VAT of the jobs: what each job will owe the State, what came in already with payments and what is still to come
  const real = m => !/^(iva|imp):/.test(m.ref || "");
  const OB = FIN.obras.filter(o => o.estado !== "perdida" && obraIva(o).taxa).map(o => { const iv = obraIvaX(o), rec = sum(FIN.movs.filter(m => m.obra === o.id && m.tipo === "entrada" && real(m)), movIva); return { o, iv, rec, falta: Math.max(0, iv.iva - rec) }; });
  const obIva = sum(OB, x => x.iv.iva), obRec = sum(OB, x => x.rec), obFalta = sum(OB, x => x.falta);
  const dedAll = sum(FIN.movs.filter(m => m.tipo === "saida" && real(m) && (!m.fatura?.cliente || m.fatura.cliente === NIF)), movIva);
  const semIva = FIN.obras.filter(o => o.estado !== "perdida" && !obraIva(o).taxa).length;
  const obCard = `<section class="card"><h2>IVA das obras</h2>
    ${OB.length ? `<div class="scroll"><table class="mini zebra"><thead><tr><th>Obra</th><th>IVA</th><th class="n">Sem IVA</th><th class="n">IVA da obra</th><th class="n">Já recebido</th><th class="n">Por receber</th></tr></thead><tbody>${OB.map(x => `<tr><td>${esc(x.o.nome)}<small class="mut"> · ${esc(ESTADOS[x.o.estado] || "")}</small></td><td>${esc(x.iv.lab)}</td><td class="n">${eur(x.iv.base)}</td><td class="n"><b>${eur(x.iv.iva)}</b></td><td class="n">${eur(x.rec)}</td><td class="n">${eur(x.falta)}</td></tr>`).join("")}</tbody>
    <tfoot><tr><td colspan="3">Total</td><td class="n">${eur(obIva)}</td><td class="n">${eur(obRec)}</td><td class="n">${eur(obFalta)}</td></tr></tfoot></table></div>
    <table class="mini" style="margin-top:12px"><tbody><tr><td>IVA das obras a entregar ao Estado</td><td class="n">${eur(obIva)}</td></tr><tr><td>Menos IVA das compras com o NIF da empresa (até hoje)</td><td class="n">− ${eur(dedAll)}</td></tr></tbody>
    <tfoot><tr><td>${obIva - dedAll < 0 ? "Fica a recuperar (estimativa)" : "Fica para pagar ao Estado (estimativa)"}</td><td class="n ${obIva - dedAll > 0 ? "neg" : "pos"}">${eur(Math.abs(obIva - dedAll))}</td></tr></tfoot></table>
    <p class="mut" style="font-size:14px;margin:8px 0 0">O IVA de cada obra vem da escolha feita na obra (23% ou 6%, sobre o total, 50% ou 30%). "Já recebido" é a parte de IVA que veio nos pagamentos registados: essa já está no período em que recebeu, na tabela ao lado. "Por receber" entra nos próximos períodos, à medida que o cliente paga.${semIva ? ` ${semIva} ${semIva === 1 ? "obra está" : "obras estão"} sem IVA.` : ""}</p>`
    : `<p class="empty" style="margin:0">Nenhuma obra tem IVA escolhido. Em cada obra, escolha "Com IVA a 23%" ou "a 6%" e sobre quanto do orçamento: o IVA aparece aqui sozinho.</p>`}
    <div class="acts"><button data-tab="obras">Abrir as obras</button></div></section>`;
  const quando = s => { const dd = toN(s.date) - toN(t); return s.paid ? `<span class="paid">pago</span>` : dd < 0 ? `<span class="need">atrasado ${-dd} ${-dd === 1 ? "dia" : "dias"}</span>` : dd === 0 ? `<span class="need">hoje</span>` : `<span class="mut">daqui a ${dd} ${dd === 1 ? "dia" : "dias"}</span>`; };
  const valCell = s => s.kind === "imp" ? `<input class="cellin" type="number" min="0" step="0.01" inputmode="decimal" data-impv="${esc(s.key)}" value="${s.proprio || num(s.valor) ? esc(s.valor) : ""}" placeholder="valor" aria-label="Valor de ${esc(s.desc)} a ${esc(short(s.date))}">` : eur(s.valor);
  const rows = L.filter(s => !s.paid || s.date >= fromN(toN(t) - 45));
  const IF = [["nome","Nome"],["tipo","Tipo","select",IMP_TIPOS.map(x => [x, x])],["valor","Valor habitual (€)","number"],["repetir","Quando","select",Object.entries(REPETIR)],["dia","Dia do mês","number"],["meses","Meses (ex.: 7, 9, 12)"],["data","Data (se for uma só vez)","date"],["notas","Notas"]];
  const DF = [["nome","Documento"],["numero","N.º / apólice"],["validade","Válido até","date"],["aviso","Avisar quantos dias antes","number"],["notas","Notas"]];
  const cars = FIN.carros.filter(c => c.iucData);
  $("t-contabilista").innerHTML = `
  <section class="card rhero"><div class="calh" style="margin-bottom:10px"><h2 style="margin:0">Contabilista: impostos e pagamentos ao Estado</h2><span class="mut">Parâmetro Imaginário · NIF ${NIF}</span></div>
    <div class="kpi big"><div class="k-s">${cnt(sum(atr, s => s.valor), "", atr.length ? "neg" : "")}<small>em atraso${atr.length ? ` (${atr.length})` : ""}</small></div><div class="k-f">${cnt(sum(mes, s => s.valor))}<small>a pagar até ao fim de ${esc(mesNome(k))}</small></div><div class="k-e">${cnt(Math.abs(ic.final), "", ic.final < 0 ? "pos" : "")}<small>IVA do ${esc(perNome(curP).replace(/ de \d{4}$/, ""))}, até hoje: ${ic.final < 0 ? "a recuperar" : "a entregar"}</small></div><div class="k-r">${cnt(obIva)}<small>IVA de todas as obras${obFalta ? `, ${esc(eur(obFalta))} ainda por receber` : ""}</small></div><div class="k-c">${cnt(pagoAno)}<small>pago ao Estado e contabilista em ${y}</small></div></div></section>
  <div class="grid2">
    <section class="card wide"><h2>A pagar: próximos 4 meses</h2>
      <div class="scroll"><table class="mini zebra tx"><thead><tr><th>Dia</th><th>O quê</th><th class="n">Valor (€)</th><th>Estado</th><th></th></tr></thead><tbody>${rows.map(s => `<tr class="${!s.paid && s.date < t ? "late" : ""}"><td>${esc(fmtD(s.date, {day:"numeric", month:"short", year: s.date.slice(0, 4) === y ? undefined : "numeric"}))}</td><td>${esc(s.desc)}${s.tipo ? `<small class="mut"> · ${esc(s.tipo)}</small>` : ""}</td><td class="n">${s.paid ? eur(s.valor) : valCell(s)}</td><td>${quando(s)}</td><td>${s.paid ? `<button class="link" data-unpay="${esc(s.key)}">Desfazer</button>` : `<button class="link" data-pay="${esc(s.key)}"${s.semValor ? " disabled" : ""}>Marcar como pago</button>`}</td></tr>`).join("") || `<tr><td colspan="5" class="mut">Nada para pagar. Junte os impostos em baixo (ou carregue em "Juntar os habituais").</td></tr>`}</tbody>
      <tfoot><tr><td></td><td>Total por pagar</td><td class="n">${eur(sum(open, s => s.valor))}</td><td colspan="2"></td></tr></tfoot></table></div>
      <p class="mut" style="font-size:14px;margin:8px 0 0">Os valores que mudam todos os meses (Segurança Social, IRS…) escrevem-se aqui, na linha de cada mês. "Marcar como pago" regista o pagamento em Movimentos, na categoria Impostos e contabilidade. Tudo isto aparece também nos avisos e no calendário.</p></section>
    ${obCard}
    <section class="card"><div class="calh"><h2>IVA a entregar ao Estado</h2><label style="margin:0;min-width:170px">Regime<select id="iva-reg"><option value="trimestral"${REG() === "trimestral" ? " selected" : ""}>Trimestral</option><option value="mensal"${REG() === "mensal" ? " selected" : ""}>Mensal</option></select></label></div>
      <div class="scroll"><table class="mini zebra"><thead><tr><th>Período</th><th class="n">Liquidado</th><th class="n">Dedutível</th><th class="n">Resultado</th><th>Pagar até</th></tr></thead><tbody>${pers.map(id => { const v = ivaCalc(id); return `<tr${id === ivaSel ? ' class="cur"' : ""}><td>${esc(perNome(id))}${v.aberto ? ' <small class="mut">(a decorrer)</small>' : ""}</td><td class="n">${eur(v.liq)}</td><td class="n">${eur(v.ded)}</td><td class="n ${v.final < 0 ? "pos" : v.final > 0 ? "neg" : ""}">${v.final < 0 ? `recuperar ${eur(-v.final)}` : eur(v.final)}</td><td>${esc(short(v.due))} ${v.paid ? '<span class="paid">pago</span>' : ""}</td></tr>`; }).join("")}</tbody></table></div>
      <div class="box" data-iva="${esc(sv.id)}" style="margin-top:12px"><div class="dh"><h4>${esc(perNome(sv.id))}</h4><label style="margin:0;min-width:170px">Período<select id="iva-sel">${pers.map(id => `<option value="${esc(id)}"${id === ivaSel ? " selected" : ""}>${esc(perNome(id))}</option>`).join("")}</select></label></div>
        <table class="mini"><tbody><tr><td>IVA liquidado: cobrado aos clientes (pagamentos das obras com IVA e entradas com IVA)</td><td class="n">${eur(sv.autoLiq)}</td></tr><tr><td>IVA dedutível: pago nas compras com o NIF da empresa</td><td class="n">${eur(sv.autoDed)}</td></tr>${sv.semNif ? `<tr><td class="need">IVA de faturas sem o NIF da empresa (não se deduz)</td><td class="n">${eur(sv.semNif)}</td></tr>` : ""}<tr><td><b>${sv.final < 0 ? "A recuperar" : "A entregar"}</b>${blank(sv.rec.liq) && blank(sv.rec.ded) && blank(sv.rec.final) ? "" : ' <small class="mut">(com os valores do contabilista)</small>'}</td><td class="n"><b>${eur(Math.abs(sv.final))}</b></td></tr></tbody></table>
        <p class="mut" style="font-size:14px;margin:8px 0">Se o contabilista lhe der outros valores, escreva-os aqui: passam a contar em vez dos calculados.</p>
        <div class="row"><label>Liquidado (€)<input type="number" name="liq" step="0.01" value="${esc(sv.rec.liq ?? "")}" placeholder="${esc(String(sv.autoLiq))}"></label><label>Dedutível (€)<input type="number" name="ded" step="0.01" value="${esc(sv.rec.ded ?? "")}" placeholder="${esc(String(sv.autoDed))}"></label><label>Valor final da declaração (€)<input type="number" name="final" step="0.01" value="${esc(sv.rec.final ?? "")}" placeholder="negativo = a recuperar"></label></div>
        <div class="row"><label style="grid-column:1/-1">Notas<input name="notas" value="${esc(sv.rec.notas || "")}" placeholder="Ex.: declaração entregue, referência de pagamento"></label></div>
        <div class="acts" style="margin-top:0"><button class="pri" data-saveiva>Guardar</button>${sv.final > 0 ? (sv.paid ? `<span class="paid">pago</span><button class="link" data-unpay="iva:${esc(sv.id)}">Desfazer</button>` : `<button data-pay="iva:${esc(sv.id)}">Marcar como pago</button>`) : ""}</div></div>
      <p class="mut" style="font-size:14px;margin:10px 0 0">O liquidado vem das entradas em que escreveu o "IVA incluído". O dedutível vem das faturas de compras lidas pelo QR (só as que têm o NIF da empresa) e dos gastos em que escreveu o IVA. Prazo habitual: declaração até dia ${esc(short(sv.decl))} e pagamento até ${esc(short(sv.due))} (2.º mês depois do período). Confirme sempre os valores e os prazos com o contabilista.</p></section>
    <section class="card"><h2>IUC dos carros</h2>${cars.length ? `<table class="mini zebra"><thead><tr><th>Carro</th><th>Dia</th><th class="n">Valor</th></tr></thead><tbody>${cars.map(c => `<tr><td>${esc(c.nome)}${c.matricula ? ` <small class="mut">${esc(c.matricula)}</small>` : ""}</td><td>${esc(short(c.iucData))} (todos os anos)</td><td class="n">${eur(num(c.iucValor))}</td></tr>`).join("")}</tbody><tfoot><tr><td colspan="2">Total por ano</td><td class="n">${eur(sum(cars, c => c.iucValor))}</td></tr></tfoot></table>` : `<p class="empty" style="margin:0">Sem IUC registado.</p>`}
      <p class="mut" style="font-size:14px;margin:10px 0 0">O IUC paga-se no mês da matrícula. Escreva o dia e o valor de cada carro em Custos fixos e metas (Carros). Entra na lista "A pagar" acima.</p><div class="acts"><button data-tab="fixos">Abrir os carros</button></div></section>
    <section class="card wide"><div class="calh"><h2>Impostos e pagamentos da empresa</h2><button data-impdef>Juntar os habituais</button></div>
      <div class="scroll"><table class="mini zebra"><thead><tr><th>Nome</th><th>Quando</th><th class="n">Valor</th><th class="n">Por mês</th></tr></thead><tbody>${IMP().map(x => `<tr><td>${esc(x.nome)}<small class="mut"> · ${esc(x.tipo || "")}</small></td><td>${esc(x.repetir === "unico" ? (x.data ? short(x.data) : "—") : x.repetir === "meses" ? `dia ${x.dia || 1} · meses ${x.meses || "—"}` : `dia ${x.dia || 1} de cada mês`)}</td><td class="n">${num(x.valor) ? eur(x.valor) : '<span class="mut">varia</span>'}</td><td class="n">${eur(impMes(x))}</td></tr>`).join("") || `<tr><td colspan="4" class="mut">Ainda sem impostos registados.</td></tr>`}</tbody><tfoot><tr><td colspan="3">Média por mês (sem IVA)</td><td class="n">${eur(sum(IMP(), impMes))}</td></tr></tfoot></table></div>
      <div class="impg">${IMP().map(x => `<details class="impd"><summary>Alterar: ${esc(x.nome)}</summary>${itemBox("impostos", x, IF)}</details>`).join("")}<details class="impd"${IMP().length ? "" : " open"}><summary><b>+ Juntar imposto ou pagamento</b></summary>${itemBox("impostos", { repetir:"mensal", tipo:"Outro", dia:20 }, IF)}</details></div>
      <p class="mut" style="font-size:14px;margin:10px 0 0">"Juntar os habituais" junta Segurança Social, IRS retido, contabilista, IRC (pagamentos por conta e Modelo 22), IES e seguro de acidentes de trabalho, com os prazos habituais. Os valores ficam em branco: escreva os seus. Para pagamentos com valor certo (ex.: avença), escreva o valor habitual.</p></section>
    <section class="card wide"><div class="calh"><h2>Documentos da empresa e validades</h2><button data-docdef>Juntar os habituais</button></div>
      <div class="scroll"><table class="mini zebra"><thead><tr><th>Documento</th><th>N.º</th><th>Válido até</th><th>Estado</th></tr></thead><tbody>${DOCS().slice().sort((a, b) => (a.validade || "9").localeCompare(b.validade || "9")).map(d => { const [c, t] = docEst(d); return `<tr><td>${esc(d.nome)}${d.notas ? `<small class="mut"> · ${esc(d.notas)}</small>` : ""}</td><td>${esc(d.numero || "—")}</td><td>${d.validade ? esc(fmtD(d.validade, {day:"numeric", month:"short", year:"numeric"})) : "—"}</td><td><span class="${c}">${esc(t)}</span></td></tr>`; }).join("") || `<tr><td colspan="4" class="mut">Ainda sem documentos.</td></tr>`}</tbody></table></div>
      <div class="impg">${DOCS().map(x => `<details class="impd"><summary>Alterar: ${esc(x.nome)}</summary>${itemBox("docs", x, DF)}</details>`).join("")}<details class="impd"${DOCS().length ? "" : " open"}><summary><b>+ Juntar documento</b></summary>${itemBox("docs", { aviso:30 }, DF)}</details></div>
      <p class="mut" style="font-size:14px;margin:10px 0 0">Quando um documento estiver a menos dos dias de aviso de caducar, aparece nos avisos do Resumo. Escreva a data de validade de cada um.</p></section>
  </div>`;
}

/* ---------- fixed costs, people, cars, goals ---------- */
function itemBox(k, it, fields, title){
  const f = ([n, l, t = "text", opts]) => t === "select" ? `<label>${l}<select name="${n}">${opts.map(([v, x]) => `<option value="${esc(v)}"${String(it[n] ?? "") === String(v) ? " selected" : ""}>${esc(x)}</option>`).join("")}</select></label>`
    : `<label>${l}<input type="${t}" name="${n}" value="${esc(it[n] ?? "")}"${t === "number" ? ' step="0.01" min="0"' : ""}></label>`;
  return `<div class="box" data-item data-k="${k}" data-id="${esc(it.id || "")}">${title ? `<h4>${esc(title)}</h4>` : ""}<div class="row">${fields.map(f).join("")}</div>
    <div class="acts" style="margin-top:0"><button${it.id ? "" : ' class="pri"'} data-save>${it.id ? "Guardar" : "Juntar"}</button>${it.id ? `<button class="ghost" data-del>Apagar</button>` : ""}</div></div>`;
}
function renderFixos(){
  const eqOpts = [["", "Não ligado (valor fixo)"], ...EQ.equipa.map(w => [w.id, "Ligado a " + w.nome])];
  const CF = [["nome","Nome"],["funcao","Função"],["mensal","Salário por mês (€)","number"],["quinzena","Por quinzena (€)","number"],["equipa","Página da equipa","select",eqOpts]];
  const CARF = [["nome","Carro"],["matricula","Matrícula"],["seguradora","Seguradora"],["seguroData","Dia do seguro","date"],["seguroValor","Valor do seguro (€)","number"],["iucData","Dia do IUC","date"],["iucValor","Valor do IUC (€)","number"],["inspecaoData","Dia da inspeção","date"],["inspecaoValor","Valor da inspeção (€)","number"],["notas","Notas (revisões, pneus…)"]];
  const FF = [["nome","Nome"],["cat","Categoria","select",CAT_OUT.filter(c => c !== "Salários").map(c => [c, c])],["valor","Valor (€)","number"],["freq","Quando","select",Object.entries(FREQ)],["dia","Dia do mês","number"],["data","Data (se for anual)","date"]];
  const fx = fixosMes(), car = CARRO();
  $("t-fixos").innerHTML = `<div class="grid2">
    <section class="card"><h2>Geral e metas</h2><div data-geral>
      <div class="row"><label>Começar a contar a partir de<input type="date" name="inicio" value="${esc(FIN.inicio)}"></label><label>Dinheiro em caixa antes do primeiro movimento registado (€)<input type="number" name="saldoInicial" step="0.01" value="${esc(FIN.saldoInicial ?? 0)}"></label></div>
      <div class="row"><label>Meta de faturação por mês (€)<input type="number" name="mensal" min="0" step="100" value="${esc(FIN.metas?.mensal || "")}"></label><label>Meta de faturação por ano (€)<input type="number" name="anual" min="0" step="1000" value="${esc(FIN.metas?.anual || "")}"></label></div>
      <button class="pri" data-savegeral>Guardar</button></div>
      <p class="mut" style="font-size:14px;margin:12px 0 0">Custos fixos por mês: <b>${eur(fx.total)}</b> (salários ${eur(fx.sal)}, outros ${eur(fx.outros)}, gasóleo ${eur(fx.gasoleo)}, manutenção ${eur(fx.manut)}, créditos ${eur(fx.creditos)}, cartões ${eur(fx.cartoes)}).</p>
    </section>
    <section class="card"><h2>Carros: gasóleo e manutenção</h2><div data-carro>
      <div class="row"><label>Gasóleo previsto por mês (€)<input type="number" name="gasoleoMes" min="0" step="10" value="${esc(car.gasoleoMes || "")}"></label>
      <label>Como guardar para manutenção<select name="manutModo"><option value="fixo"${car.manutModo !== "pct" ? " selected" : ""}>Valor fixo por mês</option><option value="pct"${car.manutModo === "pct" ? " selected" : ""}>% da faturação do mês</option></select></label></div>
      <div class="row"><label>Valor fixo por mês (€)<input type="number" name="manutValor" min="0" step="10" value="${esc(car.manutValor)}"></label><label>% da faturação<input type="number" name="manutPct" min="0" max="100" step="0.5" value="${esc(car.manutPct)}"></label></div>
      <button class="pri" data-savecarro>Guardar</button></div>
      <p class="mut" style="font-size:14px;margin:12px 0 0">Este mês guarda <b>${eur(manutMes(ym(today())))}</b> para manutenção. Fundo acumulado: <b>${eur(fundoManut().saldo)}</b>. O gasóleo real regista-se em Movimentos (categoria Combustível) e é comparado com o previsto. Os gastos de manutenção registam-se como "Carro – manutenção" e saem do fundo.</p>
    </section>
    <section class="card"><h2>Colaboradores e salários</h2><div class="boxes">${FIN.colabs.map(c => itemBox("colabs", c, CF)).join("")}${itemBox("colabs", { quinzena:"", mensal:"" }, CF, "Juntar colaborador")}</div>
      <p class="mut" style="font-size:14px;margin:10px 0 0">"Ligado" quer dizer que o valor de cada quinzena vem dos dias registados na página da equipa (dias × diária + combinados + bónus). Antes de a quinzena acabar, conta o valor por quinzena como previsão.</p></section>
    <section class="card"><h2>Carros: datas de seguro, IUC e inspeção</h2><div class="boxes">${FIN.carros.map(c => itemBox("carros", c, CARF, c.nome)).join("")}${itemBox("carros", {}, CARF, "Juntar carro")}</div>
      <p class="mut" style="font-size:14px;margin:10px 0 0">Não contam como custo fixo mensal: repetem-se todos os anos no mesmo dia e aparecem nos avisos e no calendário.</p></section>
    <section class="card"><h2>Outros custos fixos</h2><div class="boxes">${FIN.fixos.map(f => itemBox("fixos", f, FF)).join("")}${itemBox("fixos", { freq:"mensal", cat:"Marketing" }, FF, "Juntar custo fixo")}</div>
      <p class="mut" style="font-size:14px;margin:10px 0 0">Ex.: vídeo maker, anúncios, contabilista, telemóveis, renda do armazém.</p></section></div>`;
}

/* ---------- events ---------- */
function etRead(box){ const v = {}; box.querySelectorAll("[name]").forEach(i => { if (i.closest("[data-etbox],[data-exbox]") !== box) return; v[i.name] = i.type === "number" ? (i.value === "" ? "" : Number(i.value)) : i.type === "checkbox" ? i.checked : i.value.trim(); }); return v; }
function collect(box){
  const o = {};
  box.querySelectorAll("[name]").forEach(i => { if (i.closest("[data-item],[data-movform],[data-geral],[data-carro]") !== box) return; o[i.name] = i.type === "number" ? (i.value === "" ? "" : Number(i.value)) : i.type === "checkbox" ? i.checked : i.value.trim(); });
  return o;
}
const arm = (b, label, fn) => { if (b.dataset.armed) fn(); else { b.dataset.armed = 1; const t = b.textContent; b.textContent = label; b.style.color = "var(--red)"; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = t; b.style.color = ""; } }, 3000); } };
document.addEventListener("click", async e => {
  if (e.target.closest(".etd")) { e.target.closest(".etd").classList.toggle("open"); return; }
  const b = e.target.closest("button"); if (!b || !FIN) return; const d = b.dataset;
  if (d.tab) { tab = d.tab; animNext = true; try { localStorage.setItem("fin-tab", tab); } catch (_) {} render(); window.scrollTo({ top: 0 }); }
  else if (d.d) { sel = d.d; renderCal(); if (matchMedia("(max-width:900px)").matches) document.querySelector("#t-calendario .card:nth-child(2)").scrollIntoView(); }
  else if (d.cal) { if (d.cal === "0") { sel = today(); view = sel.slice(0, 7); } else view = addMonths(view, +d.cal); renderCal(); }
  else if (d.goto) { sel = d.goto; view = sel.slice(0, 7); tab = "calendario"; render(); }
  else if (d.obra) { obraSel = d.obra; tab = "obras"; render(); if (matchMedia("(max-width:900px)").matches) $("obra-det").scrollIntoView(); }
  else if (d.addmov !== undefined) {
    const box = b.closest("[data-movform]"), m = collect(box);
    if (!(m.valor > 0)) { box.querySelector("[name=valor]").focus(); toast("Escreva o valor"); return; }
    if (!m.data) { toast("Escolha o dia"); return; }
    b.disabled = true;
    await upsert("movs", { id: uid("m"), ...m, criado: new Date().toISOString() }, m.tipo === "entrada" ? "Entrada guardada" : "Gasto guardado");
    b.disabled = false;
  }
  else if (d.verfat) { $("fat-big").src = fotoUrl(d.verfat); try { $("dlg-fat").showModal(); } catch (_) { open(fotoUrl(d.verfat)); } }
  else if (b.id === "fat-close") $("dlg-fat").close();
  else if (d.delmov) arm(b, "Apagar?", () => remove("movs", d.delmov, "Movimento apagado"));
  else if (d.pay || d.unpay) {
    const key = d.pay || d.unpay, [kind, ...rest] = key.split(":");
    if (kind === "sal") { const P = rest[0]; try { await api("POST", "dados", { op:"cfg", set:{ ["pag." + P]: d.pay ? { pago:true, quando:new Date().toISOString() } : null } }); EQ.pag[P] = d.pay ? { pago:true } : undefined; if (!d.pay) delete EQ.pag[P]; render(); toast(d.pay ? "Quinzena paga" : "Pagamento desfeito"); } catch (err) { toast(err.message); } }
    else if (d.pay) { const s = SCH.get(key); if (s) await upsert("movs", { id: uid("m"), tipo:"saida", cat:s.cat, desc:s.desc, valor:s.valor, data:s.date, carro:s.carro || "", obra:"", ref:key, criado:new Date().toISOString() }, "Marcado como pago"); }
    else { const m = movRef(key); if (m) await remove("movs", m.id, "Pagamento desfeito"); }
  }
  else if (d.save !== undefined) {
    const box = b.closest("[data-item]"), k = box.dataset.k, cur = (FIN[k] || []).find(x => x.id === box.dataset.id), v = collect(box);
    if (!v.nome) { box.querySelector("[name=nome]").focus(); toast("Escreva o nome"); return; }
    const item = { ...(cur || { id: uid(k[0]), criado: new Date().toISOString() }), ...v };
    if (k === "creditos" && !cur) { item.meses = {}; item.atualizado = today(); }
    if (k === "obras" && !cur) { item.etapas = ETAPAS0.map(n => ({ id:eid(), nome:n, feito:false })); obraSel = item.id; }
    b.disabled = true; await upsert(k, item, cur ? "Guardado" : "Juntado"); b.disabled = false;
  }
  else if (d.del !== undefined) { const box = b.closest("[data-item]"); arm(b, "Apagar de vez?", () => remove(box.dataset.k, box.dataset.id, "Apagado")); }
  else if (d.savecarro !== undefined) { const v = collect(b.closest("[data-carro]")); await finOp({ op:"set", set:{ carro:{ gasoleoMes:num(v.gasoleoMes), manutModo:v.manutModo === "pct" ? "pct" : "fixo", manutValor:num(v.manutValor), manutPct:num(v.manutPct) } } }, "Guardado"); }
  else if (d.savecr !== undefined) {
    const box = b.closest("[data-cr]"), cur = CR().find(x => x.id === box.dataset.cr), v = {}; if (!cur) return;
    box.querySelectorAll("[name]").forEach(i => v[i.name] = i.type === "number" ? (i.value === "" ? "" : Number(i.value)) : i.value.trim());
    if (!v.nome) { toast("Escreva o nome"); return; }
    const meses = { ...(cur.meses || {}) }; if (v.valor === "" && v.custo === "") delete meses[crMes]; else meses[crMes] = { valor:v.valor, custo:v.custo };
    const item = { ...cur, nome:v.nome, tipo:v.tipo, dia:v.dia, divida:v.divida, meses, atualizado: v.divida !== cur.divida ? today() : cur.atualizado };
    b.disabled = true; await upsert("creditos", item, "Guardado"); b.disabled = false; }
  else if (d.docdef !== undefined) {
    const have = new Set(DOCS().map(x => x.nome)), L = DOC0.filter(x => !have.has(x.nome)); if (!L.length) { toast("Os habituais já estão todos"); return; }
    b.disabled = true; for (const x of L) if (!await finOp({ op:"upsert", key:"docs", item:{ id: uid("d"), numero:"", validade:"", ...x, criado:new Date().toISOString() } })) break; b.disabled = false; toast(`${L.length} juntados: escreva as datas de validade`); }
  else if (d.impdef !== undefined) {
    const have = new Set(IMP().map(x => x.nome)), L = IMP0.filter(x => !have.has(x.nome)); if (!L.length) { toast("Os habituais já estão todos"); return; }
    b.disabled = true; for (const x of L) if (!await finOp({ op:"upsert", key:"impostos", item:{ id: uid("i"), valor:"", ...x, criado:new Date().toISOString() } })) break; b.disabled = false; toast(`${L.length} juntados: escreva os valores`); }
  else if (d.saveiva !== undefined) {
    const box = b.closest("[data-iva]"), v = {}; box.querySelectorAll("[name]").forEach(i => v[i.name] = i.type === "number" ? (i.value === "" ? "" : Number(i.value)) : i.value.trim());
    const cur = (FIN.iva || []).find(x => x.id === box.dataset.iva) || { id: box.dataset.iva };
    b.disabled = true; await upsert("iva", { ...cur, ...v, atualizado:new Date().toISOString() }, "IVA guardado"); b.disabled = false; }
  else if (d.delcr !== undefined) { const id = b.closest("[data-cr]").dataset.cr; arm(b, "Apagar de vez?", () => remove("creditos", id, "Apagado")); }
  else if (d.savegeral !== undefined) { const v = collect(b.closest("[data-geral]")); await finOp({ op:"set", set:{ inicio:v.inicio || FIN.inicio, saldoInicial:num(v.saldoInicial), metas:{ mensal:num(v.mensal), anual:num(v.anual) } } }, "Guardado"); }
  else if (d.parc) {
    const o = FIN.obras.find(x => x.id === obraSel), x = o && parcelas(o, obraFin(o)).find(y => y.i === +d.parc); if (!x) return;
    arm(b, `Registar ${eur(x.falta)}?`, () => upsert("movs", { id: uid("m"), tipo:"entrada", cat: x.i === 1 ? "Sinal / adjudicação" : "Pagamento de cliente", valor:x.falta, data:today(), obra:o.id, desc:`${x.i}.ª parcela (${x.p}%)${x.desc ? " · " + x.desc : ""}`, criado:new Date().toISOString() }, "Pagamento registado"));
  }
  else if (d.etadd !== undefined) { const v = etRead(b.closest("[data-etbox]")); if (!v.nome) { $("et-new").focus(); toast("Escreva o nome da etapa"); return; } const o = FIN.obras.find(x => x.id === obraSel); b.disabled = true; await upsert("obras", { ...o, etapas:[...(o.etapas || []), { id:eid(), ...v, feito:false }] }, "Etapa juntada"); b.disabled = false; }
  else if (d.exadd !== undefined || d.exsave !== undefined) {
    const o = FIN.obras.find(x => x.id === obraSel), v = etRead(b.closest("[data-exbox]"));
    if (!v.desc) { toast("Escreva o que foi pedido"); return; } if (!(num(v.valor) > 0)) { toast("Escreva o valor"); return; }
    const L = EXTRAS(o).slice(); if (d.exadd !== undefined) L.push({ id:eid(), ...v, criado:new Date().toISOString() }); else L[+d.exsave] = { ...L[+d.exsave], ...v };
    b.disabled = true; await upsert("obras", { ...o, extras:L }, d.exadd !== undefined ? "Trabalho a mais juntado" : "Guardado"); b.disabled = false; }
  else if (d.exrm !== undefined) { const o = FIN.obras.find(x => x.id === obraSel); arm(b, "Apagar de vez?", () => upsert("obras", { ...o, extras:EXTRAS(o).filter((_, i) => i !== +d.exrm) }, "Apagado")); }
  else if (d.expay) {
    const o = FIN.obras.find(x => x.id === obraSel), x = EXTRAS(o).find(y => y.id === d.expay); if (!x) return; const iv = obraIvaX(o), v = Math.round(num(x.valor) * (1 + (iv.taxa ? iv.r : 0)) * 100) / 100;
    arm(b, `Registar ${eur(v)}?`, () => upsert("movs", { id: uid("m"), tipo:"entrada", cat:"Pagamento de cliente", valor:v, data:today(), obra:o.id, ref:`extra:${o.id}:${x.id}`, desc:`Trabalho a mais · ${x.desc}`, criado:new Date().toISOString() }, "Pagamento registado")); }
  else if (d.exunpay) { const o = FIN.obras.find(x => x.id === obraSel), m = FIN.movs.find(y => y.ref === `extra:${o.id}:${d.exunpay}`); if (m) arm(b, "Desfazer?", () => remove("movs", m.id, "Pagamento desfeito")); }
  else if (d.parcsave !== undefined) {
    const o = FIN.obras.find(x => x.id === obraSel), v = etRead(b.closest("[data-etbox]")), t = [1, 2, 3, 4].reduce((a, i) => a + num(v[`p${i}pct`]), 0);
    if (t && Math.round(t) !== 100) toast(`Atenção: as parcelas somam ${t}%`);
    b.disabled = true; await upsert("obras", { ...o, ...v }, "Parcelas guardadas"); b.disabled = false; }
  else if (d.etsave !== undefined) {
    const o = FIN.obras.find(x => x.id === obraSel), i = +d.etsave, v = etRead(b.closest("[data-etbox]"));
    if ("nome" in v && !v.nome) { toast("Escreva o nome da etapa"); return; }
    b.disabled = true; await upsert("obras", { ...o, etapas:(o.etapas || []).map((x, j) => j === i ? { ...x, ...v } : x) }, "Etapa guardada"); b.disabled = false; }
  else if (d.etrm) { const o = FIN.obras.find(x => x.id === obraSel); arm(b, "Retirar?", () => upsert("obras", { ...o, etapas:(o.etapas || []).filter((_, i) => i !== +d.etrm) }, "Etapa retirada")); }
  else if (b.id === "mov-copy") { try { await navigator.clipboard.writeText(movTSV()); toast("Tabela copiada: cole no Excel"); } catch (_) { toast("Não foi possível copiar"); } }
});
document.addEventListener("change", async e => {
  const t = e.target; if (!FIN) return;
  if (t.id === "per") { per = t.value; animNext = true; render(); }
  else if (t.id === "iva-reg") await finOp({ op:"set", set:{ contab:{ regime:t.value } } }, "Regime do IVA guardado");
  else if (t.id === "iva-sel") { ivaSel = t.value; renderContab(); }
  else if (t.dataset.impv) { const [, id, dt] = t.dataset.impv.split(":"), it = IMP().find(x => x.id === id); if (!it) return; const valores = { ...(it.valores || {}) }; if (t.value === "") delete valores[dt]; else valores[dt] = Number(t.value); await upsert("impostos", { ...it, valores }, "Valor guardado"); }
  else if (t.name === "obra" && t.closest("[data-movform]")) { const f = t.closest("[data-movform]"), h = etOpts(t.value); f.querySelector("[name=etapa]").innerHTML = h; f.querySelector(".l-etapa").hidden = !h; }
  else if (t.name === "tipo" && t.closest("[data-movform]")) { const c = t.closest("[data-movform]").querySelector("[name=cat]"); c.innerHTML = catOpts(t.value); }
  else if (t.dataset.etapa) { const o = FIN.obras.find(x => x.id === obraSel), i = +t.dataset.etapa; await upsert("obras", { ...o, etapas:(o.etapas || []).map((x, j) => j === i ? { ...x, feito:t.checked, data:t.checked ? today() : "" } : x) }); }
  else if (t.id === "cr-mes" && t.value) { crMes = t.value; renderCreditos(); }
  else if (t.id && t.id.startsWith("mf-")) { MF[t.id.slice(3)] = t.value; renderMovs(); }
});
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "et-new") document.querySelector("[data-etadd]")?.click(); });
addEventListener("hashchange", () => { if (/k=/.test(location.hash)) location.reload(); });

/* ---------- start ---------- */
if (!K) lock(); else {
  load();
  setInterval(() => { if (document.visibilityState === "visible" && !document.activeElement?.closest?.("input,textarea,select")) load(); }, 90000);
}
})();
