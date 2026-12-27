/* Diário de obra · Parâmetro Imaginário (página do responsável)
   For each job: turn the client's diary on, copy its link for the WhatsApp group,
   publish the team's day records (with the photos chosen) and own posts.
   The client sees only that job: progress, stages, next steps and the posts. No money. */
(() => {
const $ = i => document.getElementById(i);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const pad = n => String(n).padStart(2, "0");
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; };
const fmtD = (s, o = { weekday:"short", day:"numeric", month:"short" }) => { if (!s) return ""; const [y,m,d] = s.split("-").map(Number); return new Date(y,m-1,d).toLocaleDateString("pt-PT", o); };
function toast(t){ const e = $("toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("on"), 2400); }

let K = null;
{
  const m = location.hash.match(/k=([\w-]+)/);
  try {
    if (m) { K = m[1]; localStorage.setItem("equipa-k-admin", K); }
    else if ((K = localStorage.getItem("equipa-k-admin"))) history.replaceState(null, "", location.pathname + location.search + "#k=" + K);
  } catch (_) { if (m) K = m[1]; }
}
async function api(method, path, body, extra = ""){
  const r = await fetch(`/api/${path}?k=${encodeURIComponent(K || "")}${extra}`, { method, headers: body && !(body instanceof Blob) ? {"Content-Type":"application/json"} : {}, body: body instanceof Blob ? body : body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.erro || "Não foi possível falar com o servidor."); e.status = r.status; throw e; }
  return j;
}
const fotoUrl = id => `/api/foto?k=${encodeURIComponent(K || "")}&p=${encodeURIComponent(id)}`;
const ESTADOS = { proposta:"Proposta", fechada:"Fechada, por começar", curso:"Em curso", concluida:"Concluída", perdida:"Perdida" };

let OBRAS = [], DI = {}, REG = [], EQ = [], sel = new URLSearchParams(location.search).get("obra"), focusReg = new URLSearchParams(location.search).get("reg");
let NOVA = { data: today(), texto: "", etapa: "", fotos: [] };
const linkOf = o => `${location.origin}/obra#o=${encodeURIComponent(o)}&c=${encodeURIComponent(DI[o]?.chave || "")}`;
const nomeW = k => EQ.find(w => w.id === k)?.nome || k;
const first = s => String(s || "").trim().split(/\s+/)[0];

async function load(){
  try {
    const [f, d, g] = await Promise.all([api("GET", "fin"), api("GET", "dados"), api("GET", "diario")]);
    OBRAS = (f.fin.obras || []).filter(o => o.estado !== "perdida").sort((a, b) => ["curso","fechada","proposta","concluida"].indexOf(a.estado) - ["curso","fechada","proposta","concluida"].indexOf(b.estado));
    REG = d.registos || []; EQ = d.cfg?.equipa || []; DI = g.diarios || {};
    if (!sel || !OBRAS.some(o => o.id === sel)) sel = OBRAS[0]?.id || null;
    $("status").textContent = "Cada cliente recebe um link só para a obra dele: vê o andamento, as etapas e as fotos que escolher. Nunca vê valores nem outras obras.";
    render();
  } catch (e) {
    if (e.status === 401 || e.status === 403) { document.querySelector("main").innerHTML = `<section class="card lock"><h2>Link necessário</h2><p>${esc(e.message)}</p></section>`; $("status").textContent = " "; return; }
    $("status").textContent = "Não foi possível ler os dados. Verifique a ligação à internet.";
  }
}
async function op(body, msg){ try { const j = await api("POST", "diario", { obra: sel, ...body }); DI[sel] = j.diario; render(); if (msg) toast(msg); return true; } catch (e) { toast(e.message); return false; } }

function stats(){
  const on = OBRAS.filter(o => DI[o.id]?.ativo).length, n = Object.values(DI).reduce((a, d) => a + (d.entradas || []).length, 0);
  const porPub = OBRAS.reduce((a, o) => a + pend(o).length, 0);
  $("stats").innerHTML = [[on, "diários ligados"], [n, "publicações"], [porPub, "registos da equipa por ver"]].map(x => `<div><span class="num">${x[0]}</span><small>${x[1]}</small></div>`).join("");
}
const origemReg = r => `reg:${r.key}:${r.date}`;
/* the team's records for this job that were not yet published or set aside */
const pend = o => { const d = DI[o.id] || {}, used = new Set([...(d.entradas || []).map(e => e.origem), ...(d.ignorados || [])]); return REG.filter(r => r.obra === o.id && r.presenca > 0 && !used.has(origemReg(r))).sort((a, b) => b.date.localeCompare(a.date)); };
const etNome = (o, id) => (o.etapas || []).find(e => e.id === id)?.nome || "";

function render(){
  stats();
  $("dlist").innerHTML = `<h2>Obras</h2>${OBRAS.length ? `<div class="olist">${OBRAS.map(o => { const d = DI[o.id] || {}, p = pend(o).length; return `<button data-obra="${esc(o.id)}" aria-current="${o.id === sel}"><b>${esc(o.nome)}</b><small><span class="pill ${esc(o.estado)}">${esc(ESTADOS[o.estado] || "")}</span> ${d.ativo ? `<span class="paid">diário ligado</span>` : `<span class="mut">diário desligado</span>`} · ${(d.entradas || []).length} publicações${p ? ` · <span class="need">${p} por ver</span>` : ""}${o.cliente ? " · " + esc(o.cliente) : ""}</small></button>`; }).join("")}</div>` : `<p class="empty">Ainda não há obras. Crie-as em Finanças.</p>`}`;
  const o = OBRAS.find(x => x.id === sel); if (!o) { $("ddet").innerHTML = ""; return; }
  const d = DI[o.id] || { entradas: [] }, et = o.etapas || [], feitas = et.filter(e => e.feito).length, prog = et.length ? Math.round(feitas / et.length * 100) : 0, P = pend(o);
  const link = linkOf(o.id), wa = `https://wa.me/?text=${encodeURIComponent(`Olá${o.cliente ? " " + first(o.cliente) : ""}! Aqui pode acompanhar a sua obra (${o.nome}), com fotos e o andamento de cada etapa: ${link}`)}`;
  const etSel = (cur, id) => `<select ${id ? `id="${id}"` : 'name="etapa"'}><option value="">Sem etapa</option>${et.map(e => `<option${e.nome === cur ? " selected" : ""}>${esc(e.nome)}</option>`).join("")}</select>`;
  $("ddet").innerHTML = `<div class="dh"><h3>${esc(o.nome)}</h3><span class="pill ${esc(o.estado)}">${esc(ESTADOS[o.estado] || "")}</span></div>
    <div class="sec"><h4>Link do cliente</h4>
      <label class="chk"><input type="checkbox" id="d-ativo"${d.ativo ? " checked" : ""}> Diário ligado: o cliente pode abrir o link</label>
      ${d.ativo ? `<div class="linkrow"><input readonly value="${esc(link)}" id="d-link" aria-label="Link do diário"><button id="d-copy">Copiar link</button><a class="btnl" href="${esc(wa)}" target="_blank" rel="noopener">Enviar por WhatsApp</a><a class="btnl" href="${esc(link)}" target="_blank" rel="noopener">Ver como o cliente</a></div>
        <p class="mut" style="font-size:14px;margin:6px 0 0">Ponha este link no grupo de WhatsApp da obra e fixe a mensagem. O diário atualiza-se sozinho sempre que publicar.</p>` : `<p class="mut" style="font-size:14px;margin:6px 0 0">Ligue o diário para criar o link desta obra. Só o cliente com este link o vê.</p>`}</div>
    <div class="sec"><h4>Andamento que o cliente vê · ${feitas} de ${et.length} etapas (${prog}%)</h4><div class="bar meta"><i style="width:${prog}%"></i></div>
      <p class="mut" style="font-size:14px;margin:6px 0 0">As etapas e o que está feito vêm da obra em Finanças (sem valores). ${o.inicio ? `Início ${esc(fmtD(o.inicio, {day:"numeric", month:"short"}))}` : ""}${o.fim ? ` · fim previsto ${esc(fmtD(o.fim, {day:"numeric", month:"short"}))}` : ""}</p>
      <label style="margin-top:10px">Próximos passos (o cliente lê no topo do diário)<textarea id="d-prox" rows="3" placeholder="Ex.: Esta semana: laje do anexo. Precisamos que escolha o pavimento até sexta.">${esc(d.proximos || "")}</textarea></label>
      <button id="d-prox-save">Guardar próximos passos</button></div>
    <div class="sec"><h4>Registos da equipa por ver${P.length ? ` · ${P.length}` : ""}</h4>
      ${P.length ? `<p class="mut" style="font-size:14px;margin:0 0 8px">Escolha as fotos boas, ajuste o texto e publique. O cliente vê o dia, o trabalho feito e quem trabalhou.</p>${P.map(r => regBox(o, r)).join("")}` : `<p class="empty" style="margin:0">Nada por ver. Os registos diários da equipa nesta obra aparecem aqui.</p>`}</div>
    <div class="sec" id="d-nova"><h4>Nova publicação</h4>
      <div class="row"><label>Dia<input type="date" id="n-data" value="${esc(NOVA.data)}"></label><label>Etapa${etSel(NOVA.etapa, "n-etapa")}</label></div>
      <label>Texto<textarea id="n-texto" rows="3" placeholder="Ex.: Laje betonada hoje. Fica a secar 7 dias antes de continuarmos.">${esc(NOVA.texto)}</textarea></label>
      <div class="dpics">${NOVA.fotos.map((f, i) => `<figure>${f.id ? `<img src="${esc(fotoUrl(f.id))}" alt="Foto ${i + 1}">` : `<span class="up">A enviar…</span>`}<button class="ghost" data-nrm="${i}" aria-label="Retirar foto">×</button></figure>`).join("")}</div>
      <div class="acts"><label class="btnl filebtn">Juntar fotos<input type="file" id="n-fotos" accept="image/*" multiple hidden></label><button class="pri" id="n-pub">Publicar no diário</button></div></div>
    <div class="sec"><h4>Publicado · ${(d.entradas || []).length}</h4>
      ${(d.entradas || []).length ? `<ul class="dtl">${d.entradas.slice().sort((a, b) => b.data.localeCompare(a.data)).map(e => `<li><div class="dth"><b>${esc(fmtD(e.data))}</b>${e.etapa ? `<span class="mut"> · ${esc(e.etapa)}</span>` : ""}${e.equipa?.length ? `<span class="mut"> · ${esc(e.equipa.join(", "))}</span>` : ""}<button class="ghost" data-del="${esc(e.id)}">Retirar</button></div>${e.texto ? `<p>${esc(e.texto)}</p>` : ""}${e.fotos?.length ? `<div class="dpics">${e.fotos.map(p => `<figure><img src="${esc(fotoUrl(p))}" alt="" loading="lazy" data-big="${esc(p)}"></figure>`).join("")}</div>` : ""}</li>`).join("")}</ul>` : `<p class="empty" style="margin:0">Ainda sem publicações.</p>`}
      ${(d.ignorados || []).length ? `<p class="mut" style="font-size:14px;margin:8px 0 0">${d.ignorados.length} registos postos de lado. <button class="link" id="d-unign">Voltar a mostrar</button></p>` : ""}</div>`;
  if (focusReg) { const el = document.querySelector(`[data-reg="${CSS.escape(focusReg)}"]`); if (el) { el.scrollIntoView({ block:"center" }); el.classList.add("hl"); } focusReg = null; }
}
function regBox(o, r){
  const id = origemReg(r);
  return `<div class="regbox" data-reg="${esc(r.date + "_" + r.key)}" data-origem="${esc(id)}"><div class="dth"><b>${esc(fmtD(r.date))}</b><span class="mut"> · ${esc(nomeW(r.key))}${r.etapa && etNome(o, r.etapa) ? " · " + esc(etNome(o, r.etapa)) : ""}${r.estado ? " · " + esc(r.estado) : ""}</span></div>
    <label>Texto para o cliente<textarea name="texto" rows="2">${esc(r.feito || "")}</textarea></label>
    ${(r.fotos || []).length ? `<div class="dpics pick">${r.fotos.map(f => `<label><input type="checkbox" name="foto" value="${esc(f.id)}" checked><img src="${esc(fotoUrl(f.id))}" alt="" loading="lazy"></label>`).join("")}</div><p class="mut" style="font-size:13px;margin:4px 0 0">Tire o visto das fotos que não quer mostrar.</p>` : `<p class="mut" style="font-size:14px;margin:0">Sem fotos neste registo.</p>`}
    <label class="chk"><input type="checkbox" name="nome" checked> Mostrar quem trabalhou (${esc(first(nomeW(r.key)))})</label>
    <div class="acts" style="margin-top:4px"><button class="pri" data-pub>Mostrar ao cliente</button><button class="ghost" data-ign>Não mostrar</button></div></div>`;
}

function shrink(file){ return new Promise((res, rej) => { const img = new Image(), u = URL.createObjectURL(file);
  img.onload = () => { const s = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = Math.round(img.width*s); c.height = Math.round(img.height*s); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); c.toBlob(b => b ? res(b) : rej(new Error("img")), "image/jpeg", .82); };
  img.onerror = () => { URL.revokeObjectURL(u); rej(new Error("img")); }; img.src = u; }); }
const keepNova = () => { if ($("n-data")) NOVA = { ...NOVA, data: $("n-data").value, texto: $("n-texto").value, etapa: $("n-etapa").value }; };

document.addEventListener("click", async e => {
  const b = e.target.closest("button"); const img = e.target.closest("img[data-big]");
  if (img) { $("foto-big").src = fotoUrl(img.dataset.big); try { $("dlg-foto").showModal(); } catch (_) {} return; }
  if (!b) return; const d = b.dataset;
  if (d.obra) { keepNova(); sel = d.obra; NOVA = { data: today(), texto: "", etapa: "", fotos: [] }; render(); if (matchMedia("(max-width:900px)").matches) $("ddet").scrollIntoView(); }
  else if (b.id === "foto-close") $("dlg-foto").close();
  else if (b.id === "d-copy") { try { await navigator.clipboard.writeText($("d-link").value); toast("Link copiado: cole no grupo de WhatsApp"); } catch (_) { $("d-link").select(); toast("Selecione e copie o link"); } }
  else if (b.id === "d-prox-save") { keepNova(); await op({ op:"set", proximos: $("d-prox").value }, "Próximos passos guardados"); }
  else if (d.pub !== undefined) {
    keepNova(); const box = b.closest(".regbox"), r = REG.find(x => origemReg(x) === box.dataset.origem), o = OBRAS.find(x => x.id === sel); if (!r) return;
    const fotos = [...box.querySelectorAll("[name=foto]:checked")].map(i => i.value), texto = box.querySelector("[name=texto]").value.trim();
    if (!texto && !fotos.length) { toast("Escreva o texto ou escolha fotos"); return; }
    b.disabled = true; await op({ op:"add", entrada:{ data:r.date, texto, fotos, etapa: etNome(o, r.etapa), equipa: box.querySelector("[name=nome]").checked ? [nomeW(r.key)] : [], origem: box.dataset.origem } }, "Publicado no diário do cliente");
  }
  else if (d.ign !== undefined) { keepNova(); await op({ op:"ignorar", origem: b.closest(".regbox").dataset.origem }, "Posto de lado"); }
  else if (b.id === "d-unign") { keepNova(); const L = DI[sel].ignorados || []; for (const x of L) await api("POST", "diario", { obra: sel, op:"ignorar", origem:x, desfazer:true }); await load(); }
  else if (d.del) { if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = "Retirar de vez?"; b.style.color = "var(--red)"; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = "Retirar"; b.style.color = ""; } }, 3000); return; } keepNova(); await op({ op:"del", id: d.del }, "Retirado do diário"); }
  else if (d.nrm !== undefined) { keepNova(); NOVA.fotos.splice(+d.nrm, 1); render(); }
  else if (b.id === "n-pub") {
    keepNova(); if (NOVA.fotos.some(f => !f.id)) { toast("Espere que as fotos acabem de enviar"); return; }
    if (!NOVA.texto.trim() && !NOVA.fotos.length) { toast("Escreva o texto ou junte fotos"); return; }
    b.disabled = true; const ok = await op({ op:"add", entrada:{ data: NOVA.data || today(), texto: NOVA.texto, etapa: NOVA.etapa, fotos: NOVA.fotos.map(f => f.id), equipa: [], origem: "dono" } }, "Publicado no diário do cliente");
    if (ok) { NOVA = { data: today(), texto: "", etapa: "", fotos: [] }; render(); } else b.disabled = false;
  }
});
document.addEventListener("change", async e => {
  const t = e.target;
  if (t.id === "d-ativo") { keepNova(); await op({ op:"set", ativo: t.checked }, t.checked ? "Diário ligado: já pode enviar o link" : "Diário desligado: o link deixa de abrir"); }
  else if (t.id === "n-fotos" && t.files?.length) {
    keepNova(); const files = [...t.files]; t.value = "";
    for (const f of files) {
      const slot = { id: "" }; NOVA.fotos.push(slot); render();
      try { const blob = await shrink(f); const j = await api("POST", "foto", blob, `&key=diario&date=${encodeURIComponent(NOVA.data || today())}`); slot.id = j.id; }
      catch (err) { NOVA.fotos.splice(NOVA.fotos.indexOf(slot), 1); toast(err.message === "img" ? "Este ficheiro não é uma foto." : "Não foi possível enviar uma foto."); }
      render();
    }
  }
});
addEventListener("hashchange", () => { if (/k=/.test(location.hash)) location.reload(); });
if (!K) { document.querySelector("main").innerHTML = `<section class="card lock"><h2>Link necessário</h2><p>Abra esta página pelo seu link de responsável.</p></section>`; $("status").textContent = " "; }
else load();
})();
