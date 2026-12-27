/* Equipa em obra · Parâmetro Imaginário
   One script for every page. A worker page sets <body data-worker="almir">;
   the owner page sets <body data-admin>. All data lives on the server (/api). */
(() => {
const $ = i => document.getElementById(i);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pad = n => String(n).padStart(2, "0");
const toN = s => { const [y,m,d] = s.split("-").map(Number); return Math.round(Date.UTC(y,m-1,d)/864e5); };
const fromN = n => { const d = new Date(n*864e5); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}`; };
const localDay = x => { const d = x ? new Date(x) : new Date(); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; };
const today = () => localDay();
const fmtD = (s, o={weekday:"long",day:"numeric",month:"long"}) => { const [y,m,d] = s.split("-").map(Number); return new Date(y,m-1,d).toLocaleDateString("pt-PT", o); };
const short = s => fmtD(s, {day:"numeric",month:"short"});
// money with dots for thousands and a comma for cents: 5.549,91 €
const eur = n => new Intl.NumberFormat("de-DE",{style:"currency",currency:"EUR",useGrouping:"always",minimumFractionDigits:Number.isInteger(n||0)?0:2,maximumFractionDigits:2}).format(n||0);
const dias = n => (Number.isInteger(n) ? n : n.toFixed(1).replace(".", ",")) + (n === 1 ? " dia" : " dias");
const ym = s => s.slice(0, 7);
const mesNome = k => { const [y,m] = k.split("-").map(Number); return new Date(y,m-1,1).toLocaleDateString("pt-PT",{month:"long"}); };
const cap = s => s[0].toUpperCase() + s.slice(1);
const lastDay = k => { const [y,m] = k.split("-").map(Number); return `${k}-${pad(new Date(y,m,0).getDate())}`; };
const slug = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"") || "trabalhador";
function toast(t){ const e = $("toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("on"), 2200); }

/* ---------- who is this page for ---------- */
const owner = document.body.hasAttribute("data-admin");
const W = owner ? null : (() => { // a worker page: the name is in the page or in ?w= (remembered for the installed app)
  if (document.body.dataset.worker) return document.body.dataset.worker;
  let w = new URLSearchParams(location.search).get("w") || "";
  try { if (w) localStorage.setItem("equipa-w", w); else if ((w = localStorage.getItem("equipa-w") || "")) history.replaceState(null, "", location.pathname + "?w=" + encodeURIComponent(w)); } catch (_) {}
  return w;
})();
const FIXED = ["almir", "enus", "ibrahima"]; // workers with their own page file
const PAGE = owner ? "admin" : "w-" + W;
let K = null;
{
  const m = location.hash.match(/k=([\w-]+)/);
  try {
    // the key stays in the address (#k=…) so that "Add to Home Screen" on iPhone keeps it
    if (m) { K = m[1]; localStorage.setItem("equipa-k-" + PAGE, K); }
    else if ((K = localStorage.getItem("equipa-k-" + PAGE))) history.replaceState(null, "", location.pathname + location.search + "#k=" + K);
  } catch (_) { if (m) K = m[1]; }
}
const auth = () => "k=" + encodeURIComponent(K || "") + (W ? "&w=" + encodeURIComponent(W) : "");
const fotoUrl = id => `/api/foto?${auth()}&p=${encodeURIComponent(id)}`;
async function api(method, path, body, extra = "") {
  const isBlob = body instanceof Blob;
  const r = await fetch(`/api/${path}?${auth()}${extra}`, {
    method, headers: isBlob ? {"Content-Type":"image/jpeg"} : body ? {"Content-Type":"application/json"} : {},
    body: isBlob ? body : body ? JSON.stringify(body) : undefined
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.erro || "Não foi possível falar com o servidor."); e.status = r.status; throw e; }
  return j;
}

/* ---------- state ---------- */
const C = { config:{}, equipa:[], taxas:{}, plano:{}, registos:[], pag:{}, comb:[], chaves:{}, mine:null, obras:[] };
const me = W;
let sel = today(), view = sel.slice(0, 7), F = null, ready = false;
const nome = k => C.equipa.find(w => w.id === k)?.nome || "Sem nome";
/* ---------- money (rules shared with the finance page, see calc.js) ---------- */
const rate = k => owner ? Number(C.taxas[k]) || 0 : (k === me && C.mine ? Number(C.mine.diaria) || 0 : 0);
const combs = k => owner ? C.comb.filter(c => c.key === k) : (k === me && C.mine ? C.mine.combinados || [] : []);
const { reg, pres, BONUS, PCT, period, acc, onTime, isWork, startOf, dayState, bonusOf, money } = makeCalc(C, { rate, combs });
/* these fields are required to save a worked day (photos are optional); the bonus counts days answered by the end of the next day */
const REQ = [["onde","Onde trabalhei"],["feito","O que trabalhei"],["estado","Como ficou"],["falta","O que falta fazer"]];
const missing = r => REQ.filter(([k]) => k === "fotos" ? !(r.fotos||[]).length : !String(r[k]||"").trim()).map(x => x[1]);
const bonusTxt = b => ({ ganho:`<span class="paid">ganho</span>`, perdido:`<span class="need">perdido</span>`, curso:`${Math.round(b.pct)}% · a caminho`, vazio:"sem dias ainda" })[b.state];

/* ---------- loading ---------- */
function setData(j){
  if (j.admin) {
    const c = j.cfg;
    C.config = { obra:c.obra, inicio:c.inicio, bonus:c.bonus, pct:c.pct, sabado:c.sabado };
    C.equipa = c.equipa || []; C.taxas = c.taxas || {}; C.plano = c.plano || {}; C.pag = c.pag || {}; C.comb = c.comb || []; C.chaves = j.chaves || {};
  } else {
    C.config = j.config; C.plano = j.config.plano || {}; C.pag = j.config.pag || {};
    C.equipa = [j.eu]; C.mine = { key:j.eu.id, diaria:j.eu.diaria, combinados:j.eu.combinados };
  }
  C.registos = (j.registos || []).map(r => ({ ...r, id: r.date + "_" + r.key }));
  C.obras = j.obras || [];
}
let loading = false;
async function load(){
  if (loading) return; loading = true;
  try {
    setData(await api("GET", "dados"));
    ready = true; status("");
    renderAll(); if (F && !F.dirty) loadForm();
  } catch (e) {
    if (e.status === 401 || e.status === 403) return lock(e.message);
    status(ready ? "Sem ligação: os dados podem não estar atualizados." : "Não foi possível ler os dados. Verifique a ligação à internet.");
  } finally { loading = false; }
}
function status(t){ const el = $("status"); if (el) el.textContent = t || (owner ? "Tudo o que a equipa regista aparece aqui." : "O que guardar aparece logo ao responsável."); }
function lock(msg){
  document.querySelector("main").innerHTML = `<section class="card lock"><h2>Link necessário</h2><p>${esc(msg || "Abra esta página pelo link que recebeu.")}</p><p class="miss">${owner ? "Use o link de responsável, que tem a chave no fim." : "Peça o seu link ao responsável da obra."}</p></section>`;
  const b = $("base-wrap"); if (b) b.remove();
  status(" ");
}
async function cfgSet(set){
  const j = await api("POST", "dados", { op:"cfg", set });
  setData({ admin:true, cfg:j.cfg, registos:C.registos, chaves:C.chaves });
  renderAll();
  if (set.equipa) load(); // new keys for new people
}

/* ---------- rendering ---------- */
function renderAll(){ renderHead(); renderCal(); renderDetail(); renderNeeds(); renderTeam(); renderComb(); renderWho(); renderSum(); renderPlano(); renderBase(); bonusHint(); }

function renderHead(){
  const known = me && C.equipa.some(w => w.id === me);
  $("obra").textContent = owner ? (C.config.obra || "Equipa em obra") : known ? "Registo de " + nome(me) : "Registo diário";
  const who = $("who"); if (who && !owner) who.textContent = owner ? "Responsável da obra" : (C.config.obra || "");
  const st = $("stats"); if (!st || !owner) return;
  const t = today(), p = period(t), s = [];
  s.push([C.registos.filter(r => r.date === t && pres(r) > 0).length, "presentes hoje"], [C.registos.filter(r => r.precisa && !r.resolvido).length, "pedidos por resolver"]);
  if (p) { s.push([eur(C.equipa.reduce((a, w) => a + money(w.id, p).total, 0)), "a pagar a " + short(p.P)]); s.push([pastDue(), "em atraso de períodos anteriores"]); }
  st.innerHTML = s.map(x => `<div><span class="num">${esc(x[0])}</span><small>${esc(x[1])}</small></div>`).join("");
}
function pastDue(){
  const p = period(today()); if (!p) return eur(0); let tot = 0; const a = toN(C.config.inicio);
  for (let s = a; s < p.s; s += 14) { const q = { S:fromN(s), E:fromN(s+13), P:fromN(s+14), s, e:s+13 }; if (C.pag[q.P]?.pago) continue; tot += C.equipa.reduce((x, w) => x + money(w.id, q).total, 0); }
  return eur(tot);
}

function renderCal(){
  const [y, m] = view.split("-").map(Number), first = new Date(y, m-1, 1), n = new Date(y, m, 0).getDate(), lead = (first.getDay() + 6) % 7, t = today();
  $("mes").textContent = cap(first.toLocaleDateString("pt-PT", {month:"long"})) + " " + y;
  const A = C.config.inicio, payDay = d => A && toN(d) > toN(A) && (toN(d) - toN(A)) % 14 === 0;
  let h = ["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"].map(w => `<div class="wd">${w}</div>`).join("") + "<div></div>".repeat(lead);
  for (let i = 1; i <= n; i++) {
    const d = `${y}-${pad(m)}-${pad(i)}`, rs = C.registos.filter(r => r.date === d), pr = rs.filter(r => pres(r) > 0);
    const cls = ["day", payDay(d) ? "pay" : "", d === t ? "today" : "", d === sel ? "sel" : ""].join(" ");
    let al, lab = fmtD(d), inner = "";
    if (!owner) {
      const r = reg(d, me), st = dayState(me, d); al = r && r.precisa && !r.resolvido;
      if (st) inner += `<span class="mine ${st}"></span>`;
      if (r && pres(r) > 0) inner += `<span class="amt">${esc(eur(pres(r) * rate(me)))}</span>`;
      if (r) lab += pres(r) > 0 ? `, trabalhei, ${eur(pres(r) * rate(me))}` : ", não vim";
      lab += ({ ok:", respondido", late:", respondido fora de prazo", pend:", por responder", miss:", sem resposta" })[st] || "";
    } else {
      al = rs.some(r => r.precisa && !r.resolvido);
      inner += `<span class="dots">${pr.slice(0, 8).map(() => "<i></i>").join("")}</span>`;
      if (pr.length) lab += `, ${pr.length} presentes`;
    }
    if (payDay(d)) { inner += '<span class="tag">Pagar</span>'; lab += ", dia de pagamento"; }
    if (al) lab += ", pedido por resolver";
    h += `<button class="${cls}" data-d="${d}" aria-label="${esc(lab)}"${d === sel ? ' aria-current="date"' : ""}>${i}${al ? '<span class="alert"></span>' : ""}${inner}</button>`;
  }
  $("cal").innerHTML = h;
}

function repHtml(w, r){
  if (!r) return `<div class="rep"><div class="top"><b>${esc(w.nome)}</b><span class="miss">Sem registo</span></div></div>`;
  const pv = pres(r), pt = pv === 1 ? "Dia inteiro" : pv === .5 ? "Meio dia" : "Não veio";
  const bon = onTime(r) ? `<span class="pill c">No prazo</span>` : `<span class="pill p">Fora de prazo</span>`;
  return `<div class="rep"><div class="top"><b>${esc(w.nome)}</b><span><span class="pill">${pt}</span> ${r.estado ? `<span class="pill">${esc(r.estado)}</span>` : ""} ${bon}</span></div>
    <dl>${r.onde ? `<dt>Onde</dt><dd>${esc(r.onde)}${etapaNome(r) ? ` · ${esc(etapaNome(r))}` : ""}</dd>` : ""}${r.feito ? `<dt>Trabalhou</dt><dd>${esc(r.feito)}</dd>` : ""}${r.falta ? `<dt>Falta</dt><dd>${esc(r.falta)}</dd>` : ""}${r.precisa ? `<dt>Precisa de</dt><dd class="need${r.resolvido ? " done" : ""}">${esc(r.precisa)}</dd>` : ""}</dl>
    ${(r.fotos||[]).length ? `<div class="pics">${r.fotos.map((f, i) => `<figure><img src="${esc(fotoUrl(f.id))}" alt="Foto ${i+1} de ${esc(w.nome)}" loading="lazy" tabindex="0" data-big="${esc(f.id)}"></figure>`).join("")}</div>` : ""}
    ${owner && (r.precisa || r.obra) ? `<div class="acts">${r.precisa ? `<button data-res="${esc(r.id)}">${r.resolvido ? "Reabrir pedido" : "Pedido resolvido"}</button>` : ""}${r.obra && pv > 0 ? `<a class="btnl" href="/diario?obra=${encodeURIComponent(r.obra)}&reg=${encodeURIComponent(r.id)}">Mostrar ao cliente no diário</a>` : ""}</div>` : ""}</div>`;
}
function renderDetail(){
  const el = $("detail"); if (!el || !owner) return;
  const D = sel, p = period(D);
  if (document.activeElement?.closest?.("#d-plan")) return;
  let h = `<div class="dh"><h3>${esc(fmtD(D))}</h3>${D !== today() ? `<button class="ghost" id="d-hoje">Ir para hoje</button>` : ""}</div>`;
  if (p && D === p.S && toN(D) > toN(C.config.inicio)) h += `<div class="paynote">Dia de pagamento: trabalho de ${esc(short(fromN(p.s-14)))} a ${esc(short(fromN(p.s-1)))}</div>`;
  const pl = C.plano[D]?.texto || "", so = !!C.plano[D]?.semObra, por = C.plano[D]?.por || {};
  const obOpts = cur => { const L = C.obras.filter(o => o.estado === "curso" || o.estado === "fechada" || o.id === cur); return `<option value="">Sem obra marcada</option>` + L.map(o => `<option value="${esc(o.id)}"${o.id === cur ? " selected" : ""}>${esc(o.nome)}</option>`).join(""); };
  h += `<div class="sec" id="d-plan"><h4>Plano do dia: o que cada um vai fazer</h4><p class="miss" style="margin:0 0 8px;font-size:14px">Cada trabalhador vê o seu plano na própria página, para hoje e para o dia seguinte.</p>${so ? `<p class="paynote" style="margin:0 0 8px">Dia sem obra: não conta para o bónus.</p>` : ""}
    ${C.equipa.map(w => `<div class="plw"><b>${esc(w.nome)}</b><div class="row"><label>Obra<select data-plo="${esc(w.id)}">${obOpts(por[w.id]?.obra || "")}</select></label><label style="grid-column:span 2">O que vai fazer<textarea data-plt="${esc(w.id)}" rows="2" placeholder="Ex.: Acabar o reboco da sala e começar a cozinha">${esc(por[w.id]?.texto || "")}</textarea></label></div></div>`).join("")}
    <label>Nota para toda a equipa<textarea id="d-plano" rows="2" placeholder="Ex.: Levar a betoneira; entrar pela garagem">${esc(pl)}</textarea></label>
    <div class="acts" style="margin-top:6px"><button class="pri" id="d-plano-save">Guardar plano</button><button id="d-plano-copy">Copiar do dia anterior</button><button id="d-semobra">${so ? "Afinal há obra neste dia" : "Marcar dia sem obra"}</button></div></div>`;
  h += `<div class="sec"><h4>Registos da equipa</h4>${C.equipa.length ? C.equipa.map(w => repHtml(w, reg(D, w.id))).join("") : `<div class="miss">Junte a equipa em Obra e equipa.</div>`}</div>`;
  if (p) {
    const paid = C.pag[p.P]?.pago;
    h += `<div class="sec"><h4>Período de ${esc(short(p.S))} a ${esc(short(p.E))} · pagamento a ${esc(short(p.P))}${paid ? ` · <span class="paid">pago</span>` : ""}</h4>`;
    if (C.equipa.length) {
      let T = 0;
      h += `<div style="overflow-x:auto"><table><thead><tr><th>Trabalhador</th><th class="n">Dias</th><th class="n">Diárias</th><th class="n">Combinados</th><th class="n">Bónus</th><th class="n">Total</th></tr></thead><tbody>`;
      h += C.equipa.map(w => { const m = money(w.id, p); T += m.total; const bt = m.b ? (m.b.state === "ganho" ? eur(m.bv) : m.b.state === "perdido" ? "perdido" : "—") : "";
        return `<tr><td>${esc(w.nome)}</td><td class="n">${dias(m.d)}</td><td class="n">${eur(m.dv)}</td><td class="n">${eur(m.cbv)}</td><td class="n">${bt}</td><td class="n"><b>${eur(m.total)}</b></td></tr>`; }).join("");
      h += `</tbody><tfoot><tr><td colspan="5">Total do período</td><td class="n">${eur(T)}</td></tr></tfoot></table></div>`;
      const mb = money(C.equipa[0].id, p).bm;
      if (mb) h += `<p class="miss" style="margin:6px 0 0;font-size:14px">O bónus de ${esc(mesNome(mb))} entra neste pagamento.</p>`;
      h += `<div class="acts"><button data-pay="${p.P}">${paid ? "Desmarcar pagamento" : "Marcar período como pago"}</button></div>`;
    }
    h += `</div>`;
    const m = ym(D);
    h += `<div class="sec"><h4>Bónus de ${esc(mesNome(m))}: ${eur(BONUS())} com ${PCT()}% dos dias respondidos</h4>${C.equipa.length ? `<ul class="needs">${C.equipa.map(w => { const b = bonusOf(w.id, m); return `<li><span>${esc(w.nome)}<small>${b.ok.length} de ${b.soFar} dias respondidos até hoje${b.bad.length ? " · sem resposta: " + b.bad.map(x => short(x.d)).join(", ") : ""}</small></span><span>${bonusTxt(b)}</span></li>`; }).join("")}</ul>` : ""}</div>`;
  } else h += `<div class="sec miss">Indique o início do 1.º período de pagamento em Obra e equipa.</div>`;
  el.innerHTML = h;
}

function renderPlano(){
  const el = $("c-plano"); if (!el) return;
  if (owner || !me) { el.hidden = true; return; }
  const t = today(); let nx = null;
  for (let n = toN(t) + 1; n <= toN(t) + 7; n++) { const d = fromN(n), p = C.plano[d]; if (p?.por?.[me] || p?.texto || (isWork(d) && !p?.semObra)) { nx = d; break; } }
  const days = [[t, "Hoje"], ...(nx ? [[nx, toN(nx) === toN(t) + 1 ? "Amanhã" : "Próximo dia de trabalho"]] : [])];
  if (sel !== t && sel !== nx && C.plano[sel]) days.push([sel, "Dia escolhido"]);
  const one = ([d, lab]) => { const p = C.plano[d] || {}, a = p.por?.[me];
    const body = p.semObra && !a ? `<p class="miss" style="margin:0">Dia sem obra.</p>`
      : a || p.texto ? `${a?.obraNome ? `<p class="plobra">${esc(a.obraNome)}</p>` : ""}${a?.texto ? `<p class="pltxt">${esc(a.texto)}</p>` : ""}${p.texto ? `<p class="plnota"><b>Nota para a equipa:</b> ${esc(p.texto)}</p>` : ""}`
      : `<p class="miss" style="margin:0">Ainda sem plano. Pergunte ao responsável.</p>`;
    return `<div class="plday"><h4>${esc(lab)} · ${esc(fmtD(d))}</h4>${body}</div>`; };
  el.hidden = false;
  el.innerHTML = `<h2>O meu trabalho</h2>${days.map(one).join("")}`;
}

function renderSum(){
  const el = $("w-sum"); if (!el) return;
  if (owner || !me || !C.equipa.some(w => w.id === me)) { el.hidden = true; return; }
  el.hidden = false;
  const m = view, b = bonusOf(me, m), d = acc(me, toN(m+"-01"), toN(lastDay(m)));
  const v = d * rate(me) + combs(me).filter(c => c.estado === "concluido" && c.concluido && ym(c.concluido) === m).reduce((a, c) => a + (Number(c.valor) || 0), 0) + b.value;
  const p = period(today());
  const per = p && m === ym(today()) ? ` · a receber a ${esc(short(p.P))}: <b>${eur(money(me, p, toN(today())).total)}</b>` : "";
  el.innerHTML = `<b>${esc(cap(mesNome(m)))}:</b> ${dias(d)} · <b>${eur(v)}</b>${per} · ${b.soFar ? `respondeu a ${Math.round(b.pct)}% dos dias` : "sem dias ainda"} · bónus de ${eur(BONUS())} com ${b.need}%: ${b.state === "ganho" ? '<span class="paid">ganho</span>' : b.state === "perdido" ? '<span class="need">perdido</span>' : "a caminho"}`;
}

function baseRows(){
  const k = $("b-who").value, m = $("b-mes").value;
  return C.registos.filter(r => (!k || r.key === k) && (!m || ym(r.date) === m)).sort((a, b) => b.date.localeCompare(a.date) || nome(a.key).localeCompare(nome(b.key)));
}
const presTxt = r => { const v = pres(r); return v === 1 ? "Dia inteiro" : v === .5 ? "Meio dia" : "Não veio"; };
function renderBase(){
  if (!owner || !$("b-who")) return;
  const bw = $("b-who"), cw = bw.value; bw.innerHTML = `<option value="">Todos</option>` + C.equipa.map(w => `<option value="${esc(w.id)}">${esc(w.nome)}</option>`).join(""); if (C.equipa.some(w => w.id === cw)) bw.value = cw;
  if (!$("b-mes").value) $("b-mes").value = ym(today());
  const m = $("b-mes").value || ym(today()), first = toN(m+"-01"), last = toN(lastDay(m));
  const list = C.equipa.filter(w => !bw.value || w.id === bw.value);
  $("b-sum").innerHTML = `<table><thead><tr><th>Trabalhador</th><th class="n">Dias trabalhados</th><th class="n">Respondidos</th><th class="n">Bónus</th><th class="n">Diárias</th><th class="n">Combinados</th><th class="n">Total do mês</th></tr></thead><tbody>${list.map(w => {
    const b = bonusOf(w.id, m), d = acc(w.id, first, last), dv = d * (Number(C.taxas[w.id]) || 0), cv = C.comb.filter(c => c.key === w.id && c.estado === "concluido" && c.concluido && ym(c.concluido) === m).reduce((a, c) => a + (Number(c.valor) || 0), 0);
    return `<tr><td>${esc(w.nome)}</td><td class="n">${dias(d)}</td><td class="n">${b.ok.length}/${b.soFar} (${Math.round(b.pct)}%)</td><td class="n">${bonusTxt(b)}</td><td class="n">${eur(dv)}</td><td class="n">${eur(cv)}</td><td class="n"><b>${eur(dv + cv + b.value)}</b></td></tr>`; }).join("")}</tbody></table>`;
  const R = baseRows();
  $("b-n").textContent = R.length + (R.length === 1 ? " registo" : " registos");
  $("b-rows").innerHTML = R.length ? `<table class="db"><thead><tr><th>Dia</th><th>Trabalhador</th><th>Presença</th><th>Onde</th><th>O que trabalhou</th><th>Como ficou</th><th>O que falta</th><th>Precisa de</th><th class="n">Fotos</th><th>Prazo</th></tr></thead><tbody>${R.map(r => `<tr><td><button class="link" data-d="${esc(r.date)}">${esc(short(r.date))}</button></td><td>${esc(nome(r.key))}</td><td>${presTxt(r)}</td><td>${esc(r.onde)}${etapaNome(r) ? `<small> · ${esc(etapaNome(r))}</small>` : ""}</td><td>${esc(r.feito)}</td><td>${esc(r.estado)}</td><td>${esc(r.falta)}</td><td class="${r.precisa && !r.resolvido ? "need" : ""}">${esc(r.precisa)}</td><td class="n">${(r.fotos||[]).length}</td><td>${onTime(r) ? "No prazo" : `<span class="need">Fora</span>`}</td></tr>`).join("")}</tbody></table>` : `<p class="empty">Sem registos para estes filtros.</p>`;
}
function baseTSV(){
  const c = v => String(v ?? "").replace(/[\t\n\r]+/g, " ");
  return [["Dia","Trabalhador","Presença","Onde","O que trabalhou","Como ficou","O que falta","Precisa de","Fotos","Prazo"].join("\t"), ...baseRows().map(r => [r.date, nome(r.key), presTxt(r), r.onde, r.feito, r.estado, r.falta, r.precisa, (r.fotos||[]).length, onTime(r) ? "No prazo" : "Fora de prazo"].map(c).join("\t"))].join("\n");
}
function renderNeeds(){
  if (!owner || !$("needs")) return;
  const L = C.registos.filter(r => r.precisa && !r.resolvido).sort((a, b) => b.date.localeCompare(a.date));
  $("needs").innerHTML = L.length ? `<ul class="needs">${L.map(r => `<li><span>${esc(r.precisa)}<small>${esc(nome(r.key))} · ${esc(short(r.date))}</small></span><button data-res="${esc(r.id)}">Resolvido</button></li>`).join("")}</ul>` : `<p class="empty" style="margin:0">Nenhum pedido em aberto.</p>`;
}
const linkOf = id => location.origin + (FIXED.includes(id) ? "/" + id : "/registo?w=" + encodeURIComponent(id)) + "#k=" + (C.chaves[id] || "");
function renderTeam(){
  if (!owner || !$("team")) return;
  if (!document.activeElement?.closest?.("#team")) {
    $("team").innerHTML = C.equipa.length ? C.equipa.map(w => `<li><span>${esc(w.nome)}<small>${esc(w.funcao || "")}</small></span><input type="number" min="0" step="5" data-tx="${esc(w.id)}" value="${esc(C.taxas[w.id] ?? "")}" aria-label="Diária de ${esc(w.nome)}"><button class="ghost" data-rmw="${esc(w.id)}" aria-label="Retirar ${esc(w.nome)}">×</button><span class="lk"><button class="link" data-link="${esc(w.id)}">Copiar link de ${esc(w.nome)}</button><a class="link" href="${esc(linkOf(w.id))}" target="_blank" rel="noopener">Abrir página</a></span></li>`).join("") : `<li style="display:block" class="empty">Ainda ninguém na equipa.</li>`;
  }
  const keep = (id, v, prop = "value") => { if (document.activeElement?.id !== id) $(id)[prop] = v; };
  keep("s-obra", C.config.obra || ""); keep("s-ini", C.config.inicio || ""); keep("s-bonus", BONUS()); keep("s-pct", PCT()); keep("s-sab", !!C.config.sabado, "checked");
}
function renderComb(){
  if (!owner || !$("comb")) return;
  const s = $("c-who"), cur = s.value; s.innerHTML = C.equipa.map(w => `<option value="${esc(w.id)}">${esc(w.nome)}</option>`).join(""); if (cur && C.equipa.some(w => w.id === cur)) s.value = cur;
  const so = $("c-obra"), co = so.value; so.innerHTML = `<option value="">Sem obra</option>` + C.obras.filter(o => o.estado !== "perdida").map(o => `<option value="${esc(o.id)}">${esc(o.nome)}</option>`).join(""); if (co && C.obras.some(o => o.id === co)) so.value = co;
  const obraNome = id => C.obras.find(o => o.id === id)?.nome;
  const L = C.comb.slice().sort((a, b) => (a.estado === "concluido") - (b.estado === "concluido") || (b.criado || "").localeCompare(a.criado || ""));
  $("comb").innerHTML = L.length ? `<ul class="needs">${L.map(c => `<li><span>${esc(c.titulo)} · <b>${eur(Number(c.valor) || 0)}</b><small>${esc(nome(c.key))}${c.obra && obraNome(c.obra) ? " · " + esc(obraNome(c.obra)) : ""} · ${c.estado === "concluido" ? "concluído a " + esc(short(c.concluido)) : "por concluir"}</small></span><span style="display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end"><button data-cdone="${esc(c.id)}">${c.estado === "concluido" ? "Reabrir" : "Concluído"}</button><button class="ghost" data-crm="${esc(c.id)}" aria-label="Apagar trabalho combinado">×</button></span></li>`).join("")}</ul>` : `<p class="empty" style="margin:0 0 10px">Ainda não há trabalhos combinados.</p>`;
}
function renderWho(){
  const s = $("r-who"); if (!s) return;
  const cur = s.value || F?.key; s.innerHTML = C.equipa.map(w => `<option value="${esc(w.id)}">${esc(w.nome)}</option>`).join(""); if (cur && C.equipa.some(w => w.id === cur)) s.value = cur;
}

/* ---------- registo form ---------- */
/* jobs come from the finance page; a worker picks the one they worked on, or "another place" */
const etapaNome = r => r.etapa ? C.obras.find(o => o.id === r.obra)?.etapas?.find(e => e.id === r.etapa)?.nome || "" : "";
const openObras = () => C.obras.filter(o => !o.estado || o.estado === "curso");
function paintObra(){
  const L = openObras(), sel = $("r-obra"), show = L.length > 0 || !!F.obra;
  $("l-obra").hidden = !show;
  if (!show) { $("l-onde").hidden = false; return; }
  const opts = L.slice(); if (F.obra && !L.some(o => o.id === F.obra)) opts.push({ id:F.obra, nome:F.onde || "Obra" });
  const other = !F.obra && !!F.onde;
  sel.innerHTML = `<option value="">Escolha a obra…</option>` + opts.map(o => `<option value="${esc(o.id)}">${esc(o.nome)}</option>`).join("") + `<option value="_outro">Outro sítio</option>`;
  sel.value = F.obra || (other ? "_outro" : "");
  $("l-onde").hidden = !other && sel.value !== "_outro";
  paintEtapa();
}
/* the stage of that job (the owner sets the stages on the finance page); the day then counts as labour for that stage */
function paintEtapa(){
  const L = (C.obras.find(o => o.id === F.obra)?.etapas || []), sel = $("r-etapa");
  $("l-etapa").hidden = !L.length; if (!L.length) { F.etapa = ""; return; }
  const opts = L.filter(e => !e.feito || e.id === F.etapa);
  sel.innerHTML = `<option value="">Escolha a etapa…</option>` + opts.map(e => `<option value="${esc(e.id)}">${esc(e.nome)}</option>`).join("");
  sel.value = opts.some(e => e.id === F.etapa) ? F.etapa : ""; F.etapa = sel.value;
}
function pickObra(v){
  if (v === "_outro") { F.obra = ""; F.onde = ""; $("r-onde").value = ""; $("l-onde").hidden = false; $("r-onde").focus(); return; }
  const o = C.obras.find(x => x.id === v);
  F.obra = o ? o.id : ""; F.onde = o ? o.nome : ""; $("r-onde").value = F.onde; $("l-onde").hidden = true;
  F.etapa = ""; paintEtapa();
}
const fkey = () => owner ? $("r-who").value : me;
function loadForm(){
  const k = fkey(), d = $("r-date").value || sel, r = k && reg(d, k);
  const last = r || C.registos.filter(x => x.key === k && x.onde && x.date <= d).sort((a, b) => b.date.localeCompare(a.date))[0];
  let obra = last?.obra || "", onde = last?.onde || "";
  if (!r && obra && !openObras().some(o => o.id === obra)) { obra = ""; onde = ""; } // that job has ended
  const pa = C.plano[d]?.por?.[k];
  if (!r && pa?.obra) { obra = pa.obra; onde = pa.obraNome || onde; } // the job the owner planned for this day
  const etapa = r ? r.etapa || "" : (last?.obra === obra ? last?.etapa || "" : "");
  F = { key:k, date:d, presenca: r ? String(r.presenca) : "1", obra, onde, etapa, feito:r?.feito || "", estado:r?.estado || "", falta:r?.falta || "", precisa:r?.precisa || "", fotos:(r?.fotos || []).map(f => ({id:f.id})), exists: !!r };
  paintForm();
}
function paintForm(){
  $("r-date").value = F.date;
  document.querySelectorAll("[name=pres]").forEach(x => x.checked = x.value === String(F.presenca));
  document.querySelectorAll("[name=est]").forEach(x => x.checked = x.value === F.estado);
  paintObra(); $("r-onde").value = F.onde || ""; $("r-feito").value = F.feito; $("r-falta").value = F.falta; $("r-prec").value = F.precisa;
  $("f-title").textContent = F.exists ? "Editar registo de " + short(F.date) : F.date === today() ? "Registo de hoje" : "Registo de " + short(F.date);
  $("save").textContent = F.exists ? "Guardar alterações" : "Guardar registo";
  drawPics(); bonusHint();
}
function bonusHint(){
  if (!F) return;
  const el = $("r-bonus");
  if (Number(F.presenca) <= 0) { el.innerHTML = `<b>Não veio neste dia</b><small style="color:var(--mut)">Basta guardar para contar como respondido.</small>`; return; }
  const miss = new Set(missing({ onde:F.onde, feito:F.feito, estado:F.estado, falta:F.falta, fotos:F.fotos.filter(f => f.id) }));
  const late = toN(today()) > toN(F.date) + 1 && !F.exists;
  el.innerHTML = `<b>Obrigatório para guardar</b><ul>${REQ.map(([, l]) => `<li class="${miss.has(l) ? "" : "ok"}">${esc(l)}</li>`).join("")}</ul>${late ? `<small>Este dia já passou do prazo: conta como fora de prazo para o bónus.</small>` : ""}`;
}
function drawPics(){ $("r-pics").innerHTML = F.fotos.map((f, i) => f.id ? `<figure><img src="${esc(fotoUrl(f.id))}" alt="Foto ${i+1}" tabindex="0" data-big="${esc(f.id)}"><button type="button" data-rmf="${i}" aria-label="Retirar foto">×</button></figure>` : `<figure class="up">A enviar…</figure>`).join(""); }
$("form").addEventListener("input", e => {
  const t = e.target; if (!F) return; F.dirty = true;
  if (t.name === "pres") F.presenca = t.value; else if (t.name === "est") F.estado = t.value;
  else if (t.id === "r-onde") F.onde = t.value; else if (t.id === "r-obra") pickObra(t.value); else if (t.id === "r-etapa") F.etapa = t.value; else if (t.id === "r-feito") F.feito = t.value; else if (t.id === "r-falta") F.falta = t.value; else if (t.id === "r-prec") F.precisa = t.value;
  bonusHint();
});
$("form").addEventListener("change", e => {
  const t = e.target;
  if (t.name === "pres") F.presenca = t.value; if (t.name === "est") F.estado = t.value;
  if (t.id === "r-date" || t.id === "r-who") { if (t.id === "r-date" && t.value) { sel = t.value; view = sel.slice(0, 7); renderCal(); renderDetail(); renderSum(); } loadForm(); }
  bonusHint();
});
$("r-pics").addEventListener("click", e => { const i = e.target.dataset.rmf; if (i != null) { F.fotos.splice(+i, 1); F.dirty = true; drawPics(); bonusHint(); } else if (e.target.dataset.big) openBig(e.target.dataset.big); });
function shrink(file){ return new Promise((res, rej) => { const img = new Image(), u = URL.createObjectURL(file);
  img.onload = () => { const s = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = Math.round(img.width*s); c.height = Math.round(img.height*s); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(b => b ? res(b) : rej(new Error("img")), "image/jpeg", .82); };
  img.onerror = () => { URL.revokeObjectURL(u); rej(new Error("img")); }; img.src = u; }); }
$("r-fotos").addEventListener("change", async e => {
  const files = [...e.target.files]; e.target.value = ""; $("msg").textContent = "";
  const k = fkey(); if (!k) { $("msg").textContent = "Escolha o trabalhador."; return; }
  for (const f of files) { const slot = {}; F.fotos.push(slot); F.dirty = true; drawPics();
    try { const r = await api("POST", "foto", await shrink(f), "&date=" + F.date + (owner ? "&key=" + encodeURIComponent(k) : "")); slot.id = r.id; }
    catch (err) { F.fotos.splice(F.fotos.indexOf(slot), 1); $("msg").textContent = err.message === "img" ? "Este ficheiro não é uma foto." : "Não foi possível enviar uma foto. " + (err.message || ""); }
    drawPics(); bonusHint(); }
});
$("form").addEventListener("submit", async e => {
  e.preventDefault(); $("msg").textContent = "";
  const k = fkey(); if (!k) { $("msg").textContent = "Escolha o trabalhador."; return; }
  if (!F.date) { $("msg").textContent = "Escolha o dia."; return; }
  if (F.fotos.some(f => !f.id)) { $("msg").textContent = "Espere que as fotos acabem de enviar."; return; }
  if (Number(F.presenca) > 0) { const miss = missing({ onde:F.onde, feito:F.feito, estado:F.estado, falta:F.falta, fotos:F.fotos }); if (miss.length) { $("msg").textContent = "Falta preencher: " + miss.join(", ") + "."; return; } }
  $("save").disabled = true;
  try {
    const j = await api("POST", "dados", { op:"registo", key:k, date:F.date, presenca:Number(F.presenca) || 0, obra:F.obra || "", etapa:F.obra ? F.etapa || "" : "", onde:F.onde, estado:F.estado, feito:F.feito, falta:F.falta, precisa:F.precisa, fotos:F.fotos.filter(f => f.id) });
    const r = { ...j.registo, id: j.registo.date + "_" + j.registo.key };
    C.registos = C.registos.filter(x => x.id !== r.id).concat(r);
    toast(onTime(r) ? "Registo guardado no prazo" : "Registo guardado");
    F.exists = true; F.dirty = false; renderAll(); paintForm();
  } catch (err) { $("msg").textContent = err.message || "Não foi possível guardar. Tente outra vez."; }
  $("save").disabled = false;
});

/* ---------- clicks ---------- */
const fail = err => toast(err?.message || "Não foi possível guardar");
const arm = (b, label, fn) => { if (b.dataset.armed) { fn(); } else { b.dataset.armed = 1; const t = b.textContent; b.textContent = label; b.style.color = "var(--red)"; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = t; b.style.color = ""; } }, 3000); } };
document.addEventListener("click", async e => {
  const b = e.target.closest("button,img"); if (!b) return; const d = b.dataset;
  if (d.d) { sel = d.d; view = sel.slice(0, 7); renderCal(); renderDetail(); renderSum(); renderPlano(); $("r-date").value = sel; loadForm();
    if (!owner) { if (matchMedia("(max-width:900px)").matches) $("c-form").scrollIntoView({behavior:"auto"}); }
    else if (b.closest("#base-wrap") || matchMedia("(max-width:900px)").matches) $("detail").scrollIntoView({behavior:"auto"}); }
  else if (d.big) openBig(d.big);
  else if (b.id === "d-hoje" || b.id === "hoje") { sel = today(); view = sel.slice(0, 7); renderCal(); renderDetail(); renderSum(); renderPlano(); $("r-date").value = sel; loadForm(); }
  else if (b.id === "prev" || b.id === "next") { const [y, m] = view.split("-").map(Number), t = new Date(y, m - 1 + (b.id === "next" ? 1 : -1), 1); view = `${t.getFullYear()}-${pad(t.getMonth() + 1)}`; renderCal(); renderSum(); }
  else if (!owner) return;
  else if (d.res) { const r = C.registos.find(x => x.id === d.res); if (r) { try { await api("POST", "dados", { op:"resolver", key:r.key, date:r.date }); r.resolvido = !r.resolvido; renderAll(); toast(r.resolvido ? "Pedido resolvido" : "Pedido reaberto"); } catch (err) { fail(err); } } }
  else if (d.pay) { try { await cfgSet({ ["pag." + d.pay]: C.pag[d.pay]?.pago ? null : { pago:true, quando:new Date().toISOString() } }); toast("Pagamento atualizado"); } catch (err) { fail(err); } }
  else if (b.id === "d-plano-save") {
    const so = !!C.plano[sel]?.semObra, t = $("d-plano").value.trim(), por = {};
    C.equipa.forEach(w => { const o = document.querySelector(`[data-plo="${w.id}"]`)?.value || "", x = document.querySelector(`[data-plt="${w.id}"]`)?.value.trim() || ""; if (o || x) por[w.id] = { obra:o, obraNome: C.obras.find(z => z.id === o)?.nome || "", texto:x }; });
    const empty = !t && !so && !Object.keys(por).length;
    try { await cfgSet({ ["plano." + sel]: empty ? null : { texto:t, semObra:so, por } }); toast("Plano guardado: a equipa já o vê"); } catch (err) { fail(err); } }
  else if (b.id === "d-plano-copy") {
    let n = toN(sel) - 1, src = null; for (let i = 0; i < 14 && !src; i++, n--) { const p = C.plano[fromN(n)]; if (p && (p.texto || Object.keys(p.por || {}).length)) src = p; }
    if (!src) { toast("Não há plano nos dias anteriores"); return; }
    C.equipa.forEach(w => { const a = src.por?.[w.id], o = document.querySelector(`[data-plo="${w.id}"]`), x = document.querySelector(`[data-plt="${w.id}"]`); if (o && a?.obra && [...o.options].some(op => op.value === a.obra)) o.value = a.obra; if (x && a?.texto) x.value = a.texto; });
    if (src.texto) $("d-plano").value = src.texto; toast("Copiado. Ajuste e carregue em Guardar plano"); }
  else if (b.id === "d-semobra") { const cur = C.plano[sel] || {}, so = !cur.semObra, t = cur.texto || "", por = cur.por || {}; try { await cfgSet({ ["plano." + sel]: !so && !t && !Object.keys(por).length ? null : { texto:t, semObra:so, por } }); toast(so ? "Dia marcado sem obra" : "Dia de obra"); } catch (err) { fail(err); } }
  else if (b.id === "s-save") { const bv = $("s-bonus").value, pv = $("s-pct").value; try { await cfgSet({ obra:$("s-obra").value.trim(), inicio:$("s-ini").value, bonus: bv === "" ? 50 : Number(bv), pct: pv === "" ? 90 : Number(pv), sabado:$("s-sab").checked }); toast("Obra guardada"); } catch (err) { fail(err); } }
  else if (b.id === "n-add") { const n = $("n-nome").value.trim(); if (!n) { $("n-nome").focus(); return; }
    let id = slug(n); if (C.equipa.some(w => w.id === id)) id += "-" + Date.now().toString(36).slice(-3);
    const v = $("n-dia").value, set = { equipa: C.equipa.concat({ id, nome:n, funcao:$("n-func").value.trim(), criado:new Date().toISOString() }) };
    if (v !== "") set.taxas = { ...C.taxas, [id]: Number(v) };
    try { await cfgSet(set); ["n-nome","n-func","n-dia"].forEach(i => $(i).value = ""); toast("Juntou " + n); } catch (err) { fail(err); } }
  else if (d.rmw) arm(b, "Retirar?", () => cfgSet({ equipa: C.equipa.filter(w => w.id !== d.rmw) }).catch(fail));
  else if (b.id === "c-add") { const k = $("c-who").value, t = $("c-tit").value.trim(), v = $("c-val").value;
    if (!k) { toast("Junte primeiro a equipa"); return; } if (!t) { $("c-tit").focus(); return; } if (v === "") { $("c-val").focus(); return; }
    try { await cfgSet({ comb: C.comb.concat({ id:"c" + Date.now().toString(36), key:k, obra:$("c-obra").value, titulo:t, valor:Number(v), estado:"combinado", concluido:"", criado:new Date().toISOString() }) }); $("c-tit").value = ""; $("c-val").value = ""; toast("Trabalho combinado guardado"); } catch (err) { fail(err); } }
  else if (d.cdone) { const done = C.comb.find(x => x.id === d.cdone)?.estado === "concluido";
    try { await cfgSet({ comb: C.comb.map(c => c.id === d.cdone ? { ...c, estado: done ? "combinado" : "concluido", concluido: done ? "" : today() } : c) }); toast(done ? "Reaberto" : "Marcado como concluído hoje"); } catch (err) { fail(err); } }
  else if (d.crm) arm(b, "Apagar?", () => cfgSet({ comb: C.comb.filter(c => c.id !== d.crm) }).catch(fail));
  else if (d.link) { try { await navigator.clipboard.writeText(linkOf(d.link)); toast("Link de " + nome(d.link) + " copiado"); } catch (_) { prompt("Copie o link:", linkOf(d.link)); } }
  else if (b.id === "b-copy") { try { await navigator.clipboard.writeText(baseTSV()); toast("Tabela copiada: cole no Excel"); } catch (_) { toast("Não foi possível copiar"); } }
  else if (b.id === "close-foto") $("dlg-foto").close();
});
document.addEventListener("keydown", e => { if (e.key === "Enter" && e.target.dataset?.big) openBig(e.target.dataset.big); });
if (owner) {
  $("team").addEventListener("change", async e => { const k = e.target.dataset.tx; if (!k) return; const v = e.target.value, t = { ...C.taxas }; if (v === "") delete t[k]; else t[k] = Number(v); try { await cfgSet({ taxas:t }); toast("Diária guardada"); } catch (err) { fail(err); } });
  ["b-who","b-mes"].forEach(i => $(i).addEventListener("change", renderBase));
}
function openBig(id){ $("big").src = fotoUrl(id); try { $("dlg-foto").showModal(); } catch (_) {} }

/* ---------- start ---------- */
addEventListener("hashchange", () => { if (/k=/.test(location.hash)) location.reload(); });
$("r-date").value = sel;
F = { key:null, date:sel, presenca:"1", obra:"", etapa:"", onde:"", feito:"", estado:"", falta:"", precisa:"", fotos:[], exists:false };
paintForm(); renderCal();
if (!K || (!owner && !W)) lock(); else {
  load();
  setInterval(() => { if (document.visibilityState === "visible") load(); }, 60000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") load(); });
}
})();
