/* Finanças · Parâmetro Imaginário
   Income, expenses, cash flow, fixed costs, cars, jobs and revenue goals.
   Linked to the team page: salaries come from the days each worker records,
   and marking a pay day as paid here or there is the same thing. */
(() => {
const $ = i => document.getElementById(i);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const num = v => Number(v) || 0;
const eur = n => new Intl.NumberFormat("pt-PT",{style:"currency",currency:"EUR",minimumFractionDigits:Number.isInteger(Math.round((n||0)*100)/100)?0:2,maximumFractionDigits:2}).format(n||0);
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
    if (m) { K = m[1]; localStorage.setItem("equipa-k-admin", K); history.replaceState(null, "", location.pathname + location.search); }
    else K = localStorage.getItem("equipa-k-admin");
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
const ETAPAS0 = ["Visita e medições","Orçamento enviado","Adjudicação e sinal","Compra de material","Demolições e preparação","Canalização e eletricidade","Paredes, reboco e estuque","Pavimentos e revestimentos","Pintura","Limpeza e entrega","Pagamento final"];
const FREQ = { mensal:"Todos os meses", quinzenal:"Duas vezes por mês", anual:"Uma vez por ano" };

/* ---------- state ---------- */
let FIN = null;
const EQ = { config:{}, equipa:[], taxas:{}, plano:{}, registos:[], comb:[], pag:{} };
const calc = makeCalc(EQ, { rate: k => num(EQ.taxas[k]), combs: k => EQ.comb.filter(c => c.key === k) });
const { toN, fromN, today, ym, lastDay, pad } = calc;
let tab = "resumo", sel = today(), view = sel.slice(0, 7), obraSel = null, per = "mes", ready = false;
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
function sched(a, b){
  a = max(a, FIN.inicio); if (a > b) return [];
  const out = [];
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
const faturacao = (a, b) => sum(FIN.obras.filter(o => FATURA.includes(o.estado) && o.fecho && o.fecho >= a && o.fecho <= b), o => o.valor);
const caixa = upTo => num(FIN.saldoInicial) + (c => c.entradas - c.saidas)(cash(FIN.inicio, upTo));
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
  const gasoleo = num(car.gasoleoMes), manut = manutMes(k), creditos = cm.parcelas, cartoes = cm.custoCartao;
  return { sal, outros, gasoleo, manut, creditos, cartoes, total: sal + outros + gasoleo + manut + creditos + cartoes };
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
  const f = fundoManut(); if (f.saldo < 0) A.push({ nivel:"sem", txt:`A manutenção dos carros já gastou mais ${eur(-f.saldo)} do que o guardado` });
  const ord = { atr:0, sem:1, mes:2 };
  return A.sort((a, b) => ord[a.nivel] - ord[b.nivel] || (a.s?.date || "").localeCompare(b.s?.date || ""));
}
function avisosHtml(A, all){
  if (!A.length) return `<p class="empty" style="margin:0">Sem avisos: está tudo em dia nos próximos 30 dias.</p>`;
  const G = [["atr", "Atrasado"], ["sem", "Esta semana e por fazer"], ["mes", "Nos próximos 30 dias"]];
  return G.map(([n, l]) => { const L = A.filter(x => x.nivel === n); if (!L.length) return "";
    return `<h4 class="avh ${n}">${l} · ${L.length}</h4><ul class="items av ${n}">${L.slice(0, all ? 99 : 8).map(x => x.s
      ? `<li><span>${esc(x.s.desc)}<small>${esc(x.quando)} · ${esc(fmtD(x.s.date, {weekday:"short", day:"numeric", month:"short"}))} · ${esc(x.s.cat)}</small></span><b>${eur(x.s.valor)}</b><button class="link" data-pay="${esc(x.s.key)}">Marcar como pago</button></li>`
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
  const custos = gastosT + maoObra + combT, valor = num(o.valor);
  const et = o.etapas || [], feitas = et.filter(e => e.feito).length;
  return { M, recebido, porReceber: valor - recebido, gastos, gastosT, maoObra, dias, combs, combT, custos, margem: valor - custos, prog: et.length ? Math.round(feitas / et.length * 100) : 0, feitas, et };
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
    render();
  } catch (e) {
    if (e.status === 401 || e.status === 403) return lock(e.message);
    status(ready ? "Sem ligação: os dados podem não estar atualizados." : "Não foi possível ler os dados. Verifique a ligação à internet.");
  } finally { loading = false; }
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
function render(){ if (!FIN) return; renderStats(); renderTabs(); ({ resumo:renderResumo, calendario:renderCal, obras:renderObras, movimentos:renderMovs, creditos:renderCreditos, fixos:renderFixos })[tab](); }
function renderTabs(){ document.querySelectorAll("[data-tab]").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === tab)); document.querySelectorAll(".tab").forEach(s => s.hidden = s.id !== "t-" + tab); }
function renderStats(){
  const t = today(), y = t.slice(0, 4), m = ym(t), c = cash(`${m}-01`, lastDay(m)), fy = faturacao(`${y}-01-01`, `${y}-12-31`), meta = num(FIN.metas?.anual);
  const s = [[eur(fy), `faturação de ${y}` + (meta ? ` · meta ${eur(meta)} (${pct(fy, meta)})` : "")], [eur(c.entradas), `recebido em ${mesNome(m)}`], [eur(c.saidas), `gasto em ${mesNome(m)}`], [eur(caixa(t)), "em caixa hoje"]];
  $("stats").innerHTML = s.map(x => `<div><span class="num">${esc(x[0])}</span><small>${esc(x[1])}</small></div>`).join("");
  const A = avisos(), at = A.filter(x => x.nivel === "atr").length, se = A.filter(x => x.nivel === "sem").length;
  status(at || se ? `Avisos: ${at ? `${at} em atraso` : ""}${at && se ? ", " : ""}${se ? `${se} para esta semana` : ""}. Veja o Resumo.` : "");
}
const hbars = (rows, total, fat) => rows.length ? rows.map(([k, v]) => `<div class="hbar"><span>${esc(k)}</span><div class="bar"><i style="width:${total ? Math.max(2, v / rows[0][1] * 100) : 0}%"></i></div><span>${eur(v)} <small class="mut">${pct(v, total)}${fat ? " · " + pct(v, fat) + " da fat." : ""}</small></span></div>`).join("") : `<p class="empty" style="margin:0">Ainda sem gastos neste período.</p>`;

function renderResumo(){
  const [a, b, lab] = range(per), c = cash(a, b), fat = faturacao(a, b), fx = fixosMes(), t = today(), y = t.slice(0, 4), m = ym(t);
  const fm = faturacao(`${m}-01`, lastDay(m)), fy = faturacao(`${y}-01-01`, `${y}-12-31`), mm = num(FIN.metas?.mensal), ma = num(FIN.metas?.anual);
  const meta = (v, goal, l) => goal ? `<p style="margin:12px 0 4px;font-weight:700">${esc(l)}: ${eur(v)} de ${eur(goal)} <span class="mut">(${pct(v, goal)})</span></p><div class="bar meta"><i style="width:${Math.min(100, v / goal * 100)}%"></i></div><p class="mut" style="margin:4px 0 0;font-size:14px">${v >= goal ? "Meta atingida." : `Faltam ${eur(goal - v)}.`}</p>` : `<p class="mut">Sem meta ${l === "Este mês" ? "mensal" : "anual"}. Defina-a em Custos fixos.</p>`;
  const cats = Object.entries(c.byCat).sort((x, y) => y[1] - x[1]);
  // cash flow by month, from the start month to 3 months ahead
  const rows = []; let run = num(FIN.saldoInicial);
  for (let k = ym(FIN.inicio), end = addMonths(m, 3); k <= end && rows.length < 18; k = addMonths(k, 1)) {
    const a1 = max(`${k}-01`, FIN.inicio), b1 = lastDay(k);
    if (k <= m) { const cc = cash(a1, b1 > t ? t : b1); run += cc.entradas - cc.saidas; rows.push(`<tr><td>${esc(cap(mesNome(k)))} ${k.slice(0, 4)}${k === m ? " (até hoje)" : ""}</td><td class="n">${eur(cc.entradas)}</td><td class="n">${eur(cc.saidas)}</td><td class="n ${cc.entradas - cc.saidas < 0 ? "neg" : "pos"}">${eur(cc.entradas - cc.saidas)}</td><td class="n"><b>${eur(run)}</b></td></tr>`); }
    if (k >= m) { const prev = sum(sched(k === m ? fromN(toN(t) + 1) : a1, b1).filter(s => !s.paid), s => s.valor); rows.push(`<tr class="fut"><td>${esc(cap(mesNome(k)))} ${k.slice(0, 4)} · previsto</td><td class="n">—</td><td class="n">${eur(prev)}</td><td class="n">${eur(-prev)}</td><td class="n">${eur(run -= prev)}</td></tr>`); }
  }
  const prox = sched(t, fromN(toN(t) + 30)).filter(s => !s.paid);
  const cm = creditosMes(m), gg = gasoleoGasto(m), gm = num(CARRO().gasoleoMes), fm2 = fundoManut();
  const abertas = FIN.obras.filter(o => FATURA.includes(o.estado)).map(o => [o, obraFin(o)]).filter(([, f]) => f.porReceber > 0);
  $("t-resumo").innerHTML = `
  <div class="calh" style="margin-bottom:14px"><h2 style="margin:0">Resumo</h2><label style="margin:0;min-width:170px">Período<select id="per"><option value="mes">Este mês</option><option value="mesant">Mês anterior</option><option value="ano">Este ano</option></select></label></div>
  <div class="grid2">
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
    <section class="card"><h2>Resultado de ${esc(lab)}</h2>
      <div class="kpi"><div><b>${eur(fat)}</b><small>faturação (obras fechadas)</small></div><div><b>${eur(c.entradas)}</b><small>recebido</small></div><div><b>${eur(c.saidas)}</b><small>gastos</small></div><div><b class="${c.entradas - c.saidas < 0 ? "neg" : "pos"}">${eur(c.entradas - c.saidas)}</b><small>recebido menos gastos</small></div></div>
      <p style="margin:10px 0 0">Os gastos são <b>${pct(c.saidas, fat)}</b> da faturação${fat ? "" : " (sem faturação neste período)"}.${fat ? ` Sobra <b>${eur(fat - c.saidas)}</b> (${pct(fat - c.saidas, fat)}).` : ""}</p>
    </section>
    <section class="card"><h2>Metas de faturação</h2>${meta(fm, mm, "Este mês")}${meta(fy, ma, "Este ano")}</section>
    <section class="card"><h2>Onde gastei mais · ${esc(lab)}</h2>${hbars(cats, c.saidas, fat)}</section>
    <section class="card"><h2>Custos fixos por mês</h2>
      <table class="mini"><tbody><tr><td>Salários (${FIN.colabs.length} colaboradores)</td><td class="n">${eur(fx.sal)}</td></tr><tr><td>Outros custos fixos</td><td class="n">${eur(fx.outros)}</td></tr><tr><td>Gasóleo</td><td class="n">${eur(fx.gasoleo)}</td></tr><tr><td>Guardado para manutenção dos carros</td><td class="n">${eur(fx.manut)}</td></tr><tr><td>Parcelas de créditos (${esc(mesNome(m))})</td><td class="n">${eur(fx.creditos)}</td></tr><tr><td>Custo dos cartões de crédito (${esc(mesNome(m))})</td><td class="n">${eur(fx.cartoes)}</td></tr></tbody><tfoot><tr><td>Total por mês</td><td class="n">${eur(fx.total)}</td></tr></tfoot></table>
      <p style="margin:10px 0 0">Para pagar os custos fixos precisa de receber pelo menos <b>${eur(fx.total)}</b> por mês${mm ? `: são <b>${pct(fx.total, mm)}</b> da meta mensal` : ""}. Material e outros gastos variáveis vêm por cima. Seguro, IUC e inspeção ficam nos avisos e no calendário.</p>
    </section>
    <section class="card"><h2>Fluxo de caixa</h2><div class="scroll"><table class="mini"><thead><tr><th>Mês</th><th class="n">Entradas</th><th class="n">Saídas</th><th class="n">Resultado</th><th class="n">Em caixa</th></tr></thead><tbody>${rows.join("")}</tbody></table></div><p class="mut" style="font-size:14px;margin:8px 0 0">Começa com ${eur(num(FIN.saldoInicial))} em caixa a ${esc(short(FIN.inicio))}. As linhas "previsto" contam só salários, custos fixos e carros ainda por pagar.</p></section>
    <section class="card"><h2>Por receber das obras</h2>${abertas.length ? `<ul class="items">${abertas.map(([o, f]) => `<li><span>${esc(o.nome)}<small>${esc(ESTADOS[o.estado])} · recebido ${eur(f.recebido)} de ${eur(o.valor)}</small></span><b>${eur(f.porReceber)}</b><button class="link" data-obra="${esc(o.id)}">Abrir</button></li>`).join("")}</ul><p style="margin:8px 0 0;font-weight:700">Total: ${eur(sum(abertas, x => x[1].porReceber))}</p>` : `<p class="empty" style="margin:0">Nada por receber.</p>`}</section>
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
    const ev = [...s.filter(x => x.kind === "car").map(() => "ev-car"), ...s.filter(x => x.kind === "fix").map(() => "ev-fix"), ...s.filter(x => x.kind === "cr").map(() => "ev-cr"), ...(ins ? ["ev-in"] : []), ...(outs.length ? ["ev-out"] : [])];
    const lab = [fmtD(d), pays.has(d) ? "quinzena" : "", ...s.map(x => x.desc), ins ? `recebido ${eur(ins)}` : "", outs.length ? `${outs.length} gastos` : ""].filter(Boolean).join(", ");
    h += `<button class="day ${pays.has(d) ? "pay" : ""} ${d === t ? "today" : ""} ${d === sel ? "sel" : ""}" data-d="${d}" aria-label="${esc(lab)}"${d === sel ? ' aria-current="date"' : ""}>${i}<span class="ev">${ev.slice(0, 6).map(c => `<i class="${c}"></i>`).join("")}</span>${ins ? `<span class="amt in">+${esc(eur(ins))}</span>` : ""}${pays.has(d) ? '<span class="tag">Quinzena</span>' : ""}</button>`;
  }
  const S2 = sched(sel, sel), M = FIN.movs.filter(x => x.data === sel);
  $("t-calendario").innerHTML = `<div class="grid2">
    <section class="card"><div class="calh"><h2>${esc(cap(first.toLocaleDateString("pt-PT", {month:"long"})))} ${y}</h2><div><button data-cal="-1" aria-label="Mês anterior">‹</button><button data-cal="0">Hoje</button><button data-cal="1" aria-label="Mês seguinte">›</button></div></div>
      <div class="cal">${h}</div>
      <div class="legend"><span><b style="background:#1F4FD1"></b>Quinzena (salários)</span><span><b class="ev-car" style="border-radius:50%"></b>Carro: seguro, IUC, inspeção</span><span><b class="ev-fix" style="border-radius:50%"></b>Custo fixo</span><span><b class="ev-cr" style="border-radius:50%"></b>Crédito ou cartão</span><span><b class="ev-in" style="border-radius:50%"></b>Dinheiro recebido</span><span><b class="ev-out" style="border-radius:50%"></b>Gasto registado</span></div>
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
  return `<li><span>${esc(s.desc)}${det}</span><b>${eur(s.valor)}</b>${s.paid ? `<span class="paid">pago</span><button class="link" data-unpay="${esc(s.key)}">Desfazer</button>` : `<button class="link" data-pay="${esc(s.key)}">Marcar como pago</button>`}</li>`;
}
function movLi(m){
  const extra = [m.cat, m.loja, m.obra && obraNome(m.obra), m.carro && carroNome(m.carro), m.desc].filter(Boolean).map(esc).join(" · ");
  return `<li><span>${m.tipo === "entrada" ? "Entrada" : "Gasto"}<small>${extra}</small></span><b class="${m.tipo === "entrada" ? "pos" : "neg"}">${m.tipo === "entrada" ? "+" : "−"}${eur(num(m.valor))}</b><button class="ghost" data-delmov="${esc(m.id)}" aria-label="Apagar movimento">×</button></li>`;
}
function catOpts(tipo, cur){ return (tipo === "entrada" ? CAT_IN : CAT_OUT).map(c => `<option${c === cur ? " selected" : ""}>${esc(c)}</option>`).join(""); }
function movForm(o = {}){
  const tipo = o.tipo || "saida";
  return `<div class="movform" data-movform><div class="row">
    <label>Tipo<select name="tipo"><option value="saida"${tipo === "saida" ? " selected" : ""}>Gasto</option><option value="entrada"${tipo === "entrada" ? " selected" : ""}>Entrada de dinheiro</option></select></label>
    <label>Categoria<select name="cat">${catOpts(tipo, o.cat)}</select></label>
    <label>Valor (€)<input type="number" name="valor" min="0" step="0.01" inputmode="decimal" value="${esc(o.valor ?? "")}"></label>
    <label>Dia<input type="date" name="data" value="${esc(o.data || today())}"></label></div>
    <div class="row"><label>Obra<select name="obra"><option value="">Sem obra</option>${FIN.obras.filter(x => x.estado !== "perdida").map(x => `<option value="${esc(x.id)}"${x.id === o.obra ? " selected" : ""}>${esc(x.nome)}</option>`).join("")}</select></label>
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
      ${L.length ? `<div class="olist">${L.map(x => { const f = obraFin(x); return `<button data-obra="${esc(x.id)}" aria-current="${x.id === obraSel}"><b>${esc(x.nome)}</b><small><span class="pill ${esc(x.estado)}">${esc(ESTADOS[x.estado] || "")}</span> ${eur(num(x.valor))}${x.cliente ? " · " + esc(x.cliente) : ""} · ${f.prog}% das etapas</small></button>`; }).join("")}</div>` : `<p class="empty">Ainda não há obras.</p>`}
      <h3 class="sub3" style="margin-top:22px">Nova obra</h3>
      <div data-item data-k="obras" data-id=""><div class="row"><label>Nome da obra<input name="nome" placeholder="Ex.: Remodelação T2 Algés"></label><label>Cliente<input name="cliente"></label></div>
      <div class="row"><label>Valor fechado (€)<input type="number" name="valor" min="0" step="10"></label><label>Estado<select name="estado">${Object.entries(ESTADOS).map(([k, v]) => `<option value="${k}"${k === "fechada" ? " selected" : ""}>${v}</option>`).join("")}</select></label><label>Data em que fechou<input type="date" name="fecho" value="${today()}"></label></div>
      <button class="pri" data-save>Criar obra</button></div>
    </section>
    <section class="card" id="obra-det">${o ? obraHtml(o) : `<p class="empty">Crie a primeira obra para ver aqui tudo sobre ela.</p>`}</section></div>`;
}
function obraHtml(o){
  const f = obraFin(o), v = num(o.valor);
  const field = (n, l, t = "text", x = "") => `<label${x}>${l}<input type="${t}" name="${n}" value="${esc(o[n] ?? "")}"${t === "number" ? ' min="0" step="10"' : ""}></label>`;
  const byCat = {}; f.gastos.forEach(m => byCat[m.cat] = (byCat[m.cat] || 0) + num(m.valor));
  return `<div class="dh"><h3>${esc(o.nome)}</h3><span class="pill ${esc(o.estado)}">${esc(ESTADOS[o.estado] || "")}</span></div>
    <div class="kpi" style="margin-top:12px"><div><b>${eur(v)}</b><small>valor fechado</small></div><div><b>${eur(f.recebido)}</b><small>recebido</small></div><div><b>${eur(f.porReceber)}</b><small>por receber</small></div><div><b class="${f.margem < 0 ? "neg" : "pos"}">${eur(f.margem)}</b><small>margem (${pct(f.margem, v)})</small></div></div>
    <div class="sec"><h4>Etapas · ${f.feitas} de ${f.et.length} (${f.prog}%)</h4><div class="bar meta" style="margin-bottom:8px"><i style="width:${f.prog}%"></i></div>
      <ul class="etapas">${f.et.map((e, i) => `<li class="${e.feito ? "done" : ""}"><input type="checkbox" data-etapa="${i}"${e.feito ? " checked" : ""} aria-label="${esc(e.nome)}"><span>${esc(e.nome)}${e.data ? ` <small class="mut">· ${esc(short(e.data))}</small>` : ""}</span><button class="ghost" data-etrm="${i}" aria-label="Retirar etapa">×</button></li>`).join("")}</ul>
      <div class="row"><label style="grid-column:span 2;margin:0">Nova etapa<input id="et-new" placeholder="Ex.: Montagem da cozinha"></label><button data-etadd style="align-self:end">Juntar etapa</button></div></div>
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
      <div class="row">${field("morada", "Morada", "text", ' style="grid-column:span 2"')}${field("valor", "Valor fechado (€)", "number")}</div>
      <div class="row"><label>Estado<select name="estado">${Object.entries(ESTADOS).map(([k, x]) => `<option value="${k}"${k === o.estado ? " selected" : ""}>${x}</option>`).join("")}</select></label>${field("fecho", "Data em que fechou", "date")}${field("inicio", "Início", "date")}${field("fim", "Fim previsto", "date")}</div>
      <label>Notas e processos<textarea name="notas" placeholder="Ex.: falta escolher azulejo com o cliente; licença pedida a 3/1">${esc(o.notas || "")}</textarea></label>
      <div class="acts"><button class="pri" data-save>Guardar dados</button><button class="ghost" data-del>Apagar obra</button></div>
      <p class="mut" style="font-size:14px;margin:8px 0 0">Só as obras "Em curso" aparecem na página dos trabalhadores. A faturação conta as obras fechadas, em curso e concluídas, na data em que fecharam.</p></div>`;
}

/* ---------- invoices: read the QR code that every Portuguese invoice has (ATCUD) ---------- */
const NIF_EMPRESA = "518526739";
const DOCS = { FT:"Fatura", FS:"Fatura simplificada", FR:"Fatura-recibo", NC:"Nota de crédito", ND:"Nota de débito", GT:"Guia de transporte", VD:"Venda a dinheiro" };
let FAT = null; // the invoice just read, waiting to be saved as a movement
const fotoUrl = id => `/api/foto?k=${encodeURIComponent(K || "")}&p=${encodeURIComponent(id)}`;
const loadQR = () => window.jsQR ? Promise.resolve() : new Promise((ok, no) => { const sc = document.createElement("script"); sc.src = "jsqr.js"; sc.onload = ok; sc.onerror = () => no(new Error("Não foi possível carregar o leitor de QR.")); document.head.append(sc); });
const openImg = file => new Promise((ok, no) => { const u = URL.createObjectURL(file), i = new Image(); i.onload = () => ok({ i, u }); i.onerror = () => no(new Error("Não consegui abrir a fotografia.")); i.src = u; });
const canvasOf = (img, max) => { const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas"); c.width = Math.round(img.naturalWidth * s); c.height = Math.round(img.naturalHeight * s); c.getContext("2d", { willReadFrequently:true }).drawImage(img, 0, 0, c.width, c.height); return c; };
const tick = () => new Promise(r => setTimeout(r)); // let the page breathe between scans
const scanBox = (src, x, y, w, h, max) => { // jsQR on one region, scaled to `max` px (small pieces enlarged up to 2x)
  const s = Math.min(2, max / Math.max(w, h)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s));
  const g = c.getContext("2d", { willReadFrequently:true }); g.drawImage(src, x, y, w, h, 0, 0, c.width, c.height);
  const d = g.getImageData(0, 0, c.width, c.height), r = jsQR(d.data, d.width, d.height, { inversionAttempts:"attemptBoth" }); return r?.data || null;
};
const isFat = t => /(^|\*)A:\d{9}\*/.test(t || "") || /^A:\d{9}/.test(t || "");
async function findQR(img){
  if ("BarcodeDetector" in window) { try { const r = await new BarcodeDetector({ formats:["qr_code"] }).detect(img); const hit = r.find(x => isFat(x.rawValue)) || r[0]; if (hit?.rawValue) return hit.rawValue; } catch (_) {} }
  await loadQR();
  const W = img.naturalWidth, H = img.naturalHeight; let any = null;
  const tryIt = async (x, y, w, h, max) => { await tick(); const t = scanBox(img, x, y, w, h, max); if (t) { if (isFat(t)) return t; any = any || t; } return null; };
  for (const max of [1200, 2000]) { const t = await tryIt(0, 0, W, H, Math.min(max, Math.max(W, H))); if (t) return t; }
  // the code is often a small part of the photo: look at overlapping pieces at full detail
  for (const [n, mx] of [[2, 1400], [3, 1400], [5, 2200]]) {
    const tw = Math.round(W / n * 1.5), th = Math.round(H / n * 1.5);
    for (let iy = 0; iy < n; iy++) for (let ix = 0; ix < n; ix++) {
      const x = Math.max(0, Math.min(W - tw, Math.round(ix * W / n - (tw - W / n) / 2))), y = Math.max(0, Math.min(H - th, Math.round(iy * H / n - (th - H / n) / 2)));
      const t = await tryIt(x, y, Math.min(tw, W), Math.min(th, H), mx); if (t) return t;
    }
  }
  return any;
}
/* live camera: point at the code, it reads continuously */
let CAM = null;
async function openCam(){
  const dlg = $("dlg-cam"), v = $("cam-video"), msg = $("cam-msg");
  msg.textContent = "A abrir a câmara…";
  try { dlg.showModal(); } catch (_) {}
  try {
    await loadQR();
    const stream = await navigator.mediaDevices.getUserMedia({ video:{ facingMode:{ ideal:"environment" }, width:{ ideal:1920 }, height:{ ideal:1080 } }, audio:false });
    CAM = { stream, on:true }; v.srcObject = stream; await v.play();
    msg.textContent = "Aponte ao código QR da fatura e aproxime até ficar nítido.";
    const bd = "BarcodeDetector" in window ? new BarcodeDetector({ formats:["qr_code"] }) : null;
    let n = 0;
    const loop = async () => {
      if (!CAM?.on) return;
      if (v.videoWidth) {
        let t = null; n++;
        if (bd) { try { const r = await bd.detect(v); t = (r.find(x => isFat(x.rawValue)) || r[0])?.rawValue || null; } catch (_) {} }
        if (!t) { const W = v.videoWidth, H = v.videoHeight, side = Math.min(W, H) * (n % 2 ? 0.75 : 1); t = scanBox(v, (W - side) / 2, (H - side) / 2, side, side, 900); }
        if (t) {
          const q = parseATCUD(t);
          if (!q) msg.textContent = "Este código QR não é de uma fatura portuguesa. Procure o QR junto ao ATCUD.";
          else {
            const c = document.createElement("canvas"); c.width = v.videoWidth; c.height = v.videoHeight; c.getContext("2d").drawImage(v, 0, 0);
            closeCam(); const blob = await new Promise(r => c.toBlob(r, "image/jpeg", .85)); useInvoice(q, t, blob, URL.createObjectURL(blob)); return;
          }
        }
      }
      setTimeout(loop, 120);
    };
    loop();
  } catch (e) {
    msg.textContent = e?.name === "NotAllowedError" ? "Sem autorização para usar a câmara. Permita o acesso à câmara nas definições do navegador, ou use \"Fotografar fatura\"." : "Não foi possível abrir a câmara neste aparelho. Use \"Fotografar fatura\".";
  }
}
function closeCam(){ if (CAM) { CAM.on = false; CAM.stream?.getTracks().forEach(t => t.stop()); CAM = null; } $("cam-video").srcObject = null; try { $("dlg-cam").close(); } catch (_) {} }
function parseATCUD(t){
  const f = {}; String(t || "").split("*").forEach(x => { const i = x.indexOf(":"); if (i > 0) f[x.slice(0, i).trim()] = x.slice(i + 1).trim(); });
  if (!/^\d{9}$/.test(f.A || "") || !/^\d{8}$/.test(f.F || "") || !f.O) return null;
  return { nif:f.A, cliente:f.B || "", doc:f.D || "", data:`${f.F.slice(0, 4)}-${f.F.slice(4, 6)}-${f.F.slice(6, 8)}`, num:f.G || "", atcud:f.H || "", iva:num(f.N), total:num(f.O) };
}
const fornecedor = nif => (FIN.fornecedores || []).find(x => x.id === nif);
const fatDup = q => FIN.movs.find(m => m.fatura && ((q.atcud && q.atcud !== "0" && m.fatura.atcud === q.atcud && m.fatura.nif === q.nif) || (m.fatura.nif === q.nif && m.fatura.num === q.num)));
async function readInvoice(file){
  if (FAT?.url) URL.revokeObjectURL(FAT.url);
  FAT = { estado:"lendo" }; renderMovs();
  try {
    const { i, u } = await openImg(file), raw = await findQR(i).catch(() => null), q = parseATCUD(raw);
    const blob = await new Promise((ok, no) => canvasOf(i, 1600).toBlob(b => b ? ok(b) : no(new Error("img")), "image/jpeg", .82));
    useInvoice(q, raw, blob, u);
  } catch (e) { FAT = { estado:"erro", erro:e.message }; renderMovs(); }
}
function useInvoice(q, raw, blob, url){
  if (FAT?.url && FAT.url !== url) URL.revokeObjectURL(FAT.url);
  const date = q?.data || today();
  FAT = { url, estado: q ? "ok" : raw ? "outroqr" : "semqr", ...(q || {}) };
  if (q) { const fo = fornecedor(q.nif); FAT.loja = fo?.nome || ""; FAT.cat = fo?.cat || "Material"; FAT.tipo = q.doc === "NC" ? "entrada" : "saida"; if (q.doc === "NC") FAT.cat = "Outras entradas"; }
  const cur = FAT;
  cur.up = fetch(`/api/foto?k=${encodeURIComponent(K)}&key=faturas&date=${date}`, { method:"POST", headers:{ "Content-Type":"image/jpeg" }, body:blob })
    .then(r => r.json().then(j => { if (!r.ok) throw new Error(j.erro || "Foto não guardada"); cur.foto = j.id; return j.id; }))
    .catch(e => { cur.fotoErro = e.message; return ""; });
  renderMovs();
  const box = document.querySelector("#t-movimentos [data-movform]");
  (q ? box?.querySelector("[name=desc]") : box?.querySelector("[name=valor]"))?.focus();
}
function fatHtml(){
  const f = FAT;
  const head = `<div class="fatbar"><button class="pri" id="cam-btn" type="button">Apontar a câmara ao QR</button><button id="fat-btn" type="button">Fotografar fatura</button><input type="file" id="fat-file" accept="image/*" hidden></div><p class="mut" style="margin:-4px 0 12px;font-size:14px">Mais fiável: "Apontar a câmara ao QR" e aproximar até ler. Para faturas já fotografadas, use "Fotografar fatura" e escolha a foto da galeria.</p>`;
  if (!f) return head;
  if (f.estado === "lendo") return head + `<p class="fatmsg">A procurar o código QR na fotografia… (pode demorar uns segundos)</p>`;
  if (f.estado === "erro") return head + `<p class="fatmsg need">${esc(f.erro)}</p>`;
  const thumb = f.url ? `<img class="fatthumb" src="${esc(f.url)}" alt="Fotografia da fatura">` : "";
  if (f.estado !== "ok") return head + `<div class="fatbox warn">${thumb}<div><p class="need" style="margin:0 0 6px">${f.estado === "outroqr" ? "Li um código QR, mas não é o de uma fatura portuguesa." : "Não encontrei o código QR nesta fotografia."}</p><p style="margin:0 0 6px">Experimente "Apontar a câmara ao QR", ou tire outra foto só do código QR, de perto e com boa luz. Também pode preencher o gasto à mão em baixo: a fotografia fica guardada com ele.</p><button class="ghost" id="fat-clear" type="button">Retirar fotografia</button></div></div>`;
  const dup = fatDup(f), semNif = f.cliente !== NIF_EMPRESA;
  return head + `<div class="fatbox">${thumb}<div class="fatinfo">
    <p class="fattot">${eur(f.total)} <small class="mut">${esc(DOCS[f.doc] || "Documento")} · ${esc(fmtD(f.data, { day:"numeric", month:"short", year:"numeric" }))}</small></p>
    <p class="mut" style="margin:0 0 8px;font-size:14px">N.º ${esc(f.num || "—")} · NIF do fornecedor ${esc(f.nif)} · IVA ${eur(f.iva)}</p>
    <label style="margin:0 0 6px">Loja ou fornecedor<input id="fat-loja" value="${esc(f.loja || "")}" placeholder="Primeira fatura deste NIF: escreva o nome (ex.: Leroy Merlin)"></label>
    ${dup ? `<p class="need" style="margin:0 0 6px">Esta fatura já foi registada a ${esc(short(dup.data))} (${eur(num(dup.valor))}).</p>` : ""}
    ${semNif ? `<p class="paynote" style="margin:0 0 6px">${f.cliente && f.cliente !== "999999990" ? `Esta fatura tem o NIF ${esc(f.cliente)}, que não é o da empresa (${NIF_EMPRESA}).` : `Esta fatura não tem o NIF da empresa (${NIF_EMPRESA}): o IVA não pode ser deduzido.`}</p>` : ""}
    <p class="mut" style="margin:0;font-size:14px">Valor, dia e categoria já estão preenchidos em baixo. Escreva o que comprou e escolha a obra, se for o caso, e carregue em Guardar movimento.</p>
    <button class="ghost" id="fat-clear" type="button">Cancelar</button></div></div>`;
}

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
    <section class="card"><h2>Registar movimento</h2><div id="fat">${fatHtml()}</div>${movForm(FAT?.estado === "ok" ? { tipo:FAT.tipo, cat:FAT.cat, data:FAT.data, valor:FAT.total, fat:true } : {})}<p class="mut" style="font-size:14px;margin:10px 0 0">Os salários não precisam de ser registados aqui: entram sozinhos quando marca a quinzena como paga.</p></section>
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
    return `<div class="box" data-cr="${esc(c.id)}"><div class="dh"><h4>${esc(c.nome)}</h4><span class="pill ${card ? "curso" : "fechada"}">${card ? "Cartão de crédito" : "Crédito"}</span></div>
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
      <div class="row"><label>Começar a contar a partir de<input type="date" name="inicio" value="${esc(FIN.inicio)}"></label><label>Dinheiro em caixa nesse dia (€)<input type="number" name="saldoInicial" step="0.01" value="${esc(FIN.saldoInicial ?? 0)}"></label></div>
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
function collect(box){
  const o = {};
  box.querySelectorAll("[name]").forEach(i => { if (i.closest("[data-item],[data-movform],[data-geral],[data-carro]") !== box) return; o[i.name] = i.type === "number" ? (i.value === "" ? "" : Number(i.value)) : i.type === "checkbox" ? i.checked : i.value.trim(); });
  return o;
}
const arm = (b, label, fn) => { if (b.dataset.armed) fn(); else { b.dataset.armed = 1; const t = b.textContent; b.textContent = label; b.style.color = "var(--red)"; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = t; b.style.color = ""; } }, 3000); } };
document.addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b || !FIN) return; const d = b.dataset;
  if (d.tab) { tab = d.tab; try { localStorage.setItem("fin-tab", tab); } catch (_) {} render(); window.scrollTo({ top: 0 }); }
  else if (d.d) { sel = d.d; renderCal(); if (matchMedia("(max-width:900px)").matches) document.querySelector("#t-calendario .card:nth-child(2)").scrollIntoView(); }
  else if (d.cal) { if (d.cal === "0") { sel = today(); view = sel.slice(0, 7); } else view = addMonths(view, +d.cal); renderCal(); }
  else if (d.goto) { sel = d.goto; view = sel.slice(0, 7); tab = "calendario"; render(); }
  else if (d.obra) { obraSel = d.obra; tab = "obras"; render(); if (matchMedia("(max-width:900px)").matches) $("obra-det").scrollIntoView(); }
  else if (d.addmov !== undefined) {
    const box = b.closest("[data-movform]"), m = collect(box);
    if (!(m.valor > 0)) { box.querySelector("[name=valor]").focus(); toast("Escreva o valor"); return; }
    if (!m.data) { toast("Escolha o dia"); return; }
    const f = FAT && box.closest("#t-movimentos") ? FAT : null;
    b.disabled = true;
    if (f) {
      if (f.up) { b.textContent = "A guardar a foto…"; await f.up; }
      if (f.foto) m.foto = f.foto;
      if (f.estado === "ok") {
        m.loja = ($("fat-loja")?.value || f.loja || "").trim();
        m.fatura = { nif:f.nif, num:f.num, atcud:f.atcud, doc:f.doc, iva:f.iva, cliente:f.cliente };
        const fo = fornecedor(f.nif);
        if (m.loja && (!fo || fo.nome !== m.loja || fo.cat !== m.cat)) await finOp({ op:"upsert", key:"fornecedores", item:{ id:f.nif, nome:m.loja, cat:m.cat } });
      }
    }
    const ok = await upsert("movs", { id: uid("m"), ...m, criado: new Date().toISOString() }, m.tipo === "entrada" ? "Entrada guardada" : "Gasto guardado");
    if (ok && f) { if (f.url) URL.revokeObjectURL(f.url); FAT = null; renderMovs(); }
    b.disabled = false;
  }
  else if (b.id === "fat-btn") $("fat-file").click();
  else if (b.id === "cam-btn") openCam();
  else if (b.id === "cam-close") closeCam();
  else if (b.id === "fat-clear") { if (FAT?.url) URL.revokeObjectURL(FAT.url); FAT = null; renderMovs(); }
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
    if (k === "obras" && !cur) { item.etapas = ETAPAS0.map(n => ({ nome:n, feito:false })); obraSel = item.id; }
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
  else if (d.delcr !== undefined) { const id = b.closest("[data-cr]").dataset.cr; arm(b, "Apagar de vez?", () => remove("creditos", id, "Apagado")); }
  else if (d.savegeral !== undefined) { const v = collect(b.closest("[data-geral]")); await finOp({ op:"set", set:{ inicio:v.inicio || FIN.inicio, saldoInicial:num(v.saldoInicial), metas:{ mensal:num(v.mensal), anual:num(v.anual) } } }, "Guardado"); }
  else if (d.etadd !== undefined) { const n = $("et-new").value.trim(); if (!n) { $("et-new").focus(); return; } const o = FIN.obras.find(x => x.id === obraSel); await upsert("obras", { ...o, etapas:[...(o.etapas || []), { nome:n, feito:false }] }, "Etapa juntada"); }
  else if (d.etrm) { const o = FIN.obras.find(x => x.id === obraSel); arm(b, "Retirar?", () => upsert("obras", { ...o, etapas:(o.etapas || []).filter((_, i) => i !== +d.etrm) }, "Etapa retirada")); }
  else if (b.id === "mov-copy") { try { await navigator.clipboard.writeText(movTSV()); toast("Tabela copiada: cole no Excel"); } catch (_) { toast("Não foi possível copiar"); } }
});
document.addEventListener("change", async e => {
  const t = e.target; if (!FIN) return;
  if (t.id === "per") { per = t.value; renderResumo(); }
  else if (t.name === "tipo" && t.closest("[data-movform]")) { const c = t.closest("[data-movform]").querySelector("[name=cat]"); c.innerHTML = catOpts(t.value); }
  else if (t.dataset.etapa) { const o = FIN.obras.find(x => x.id === obraSel), i = +t.dataset.etapa; await upsert("obras", { ...o, etapas:(o.etapas || []).map((x, j) => j === i ? { ...x, feito:t.checked, data:t.checked ? today() : "" } : x) }); }
  else if (t.id === "fat-file" && t.files?.[0]) { const fl = t.files[0]; t.value = ""; readInvoice(fl); }
  else if (t.id === "fat-loja" && FAT) FAT.loja = t.value;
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
document.getElementById("dlg-cam")?.addEventListener("close", () => { if (CAM) closeCam(); }); // Esc or back button also turns the camera off
})();
