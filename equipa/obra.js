/* Diário da obra · página do cliente
   Opened from the link in the job's WhatsApp group (#o=job&c=key). Shows only this job:
   progress, stages, next steps and the posts with photos. No money, no other jobs. */
(() => {
const $ = i => document.getElementById(i);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmtD = (s, o = { weekday:"long", day:"numeric", month:"long" }) => { if (!s) return ""; const [y,m,d] = s.split("-").map(Number); return new Date(y,m-1,d).toLocaleDateString("pt-PT", o); };
const h = new URLSearchParams(location.hash.slice(1)), O = h.get("o") || "", C = h.get("c") || "";
const q = `o=${encodeURIComponent(O)}&c=${encodeURIComponent(C)}`;
const foto = p => `/api/diario?${q}&p=${encodeURIComponent(p)}`;
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

function fail(msg){ $("c-sub").textContent = ""; $("c-main").innerHTML = `<section class="card lock"><h2>Diário indisponível</h2><p>${esc(msg)}</p><p class="miss">Fale connosco: 964 286 286 · 927 147 574</p></section>`; }
async function load(){
  if (!O || !C) return fail("Abra o diário pelo link que recebeu no grupo de WhatsApp da obra.");
  let j; try { const r = await fetch(`/api/diario?${q}`); j = await r.json().catch(() => ({})); if (!r.ok) return fail(j.erro || "Não foi possível abrir o diário."); } catch (_) { return fail("Sem ligação à internet. Tente outra vez daqui a pouco."); }
  const o = j.obra, et = o.etapas || [], feitas = et.filter(e => e.feito).length, prog = et.length ? Math.round(feitas / et.length * 100) : 0;
  document.title = `${o.nome} · Diário da obra`;
  $("c-nome").textContent = o.nome;
  $("c-sub").textContent = [o.cliente ? `Obra de ${o.cliente}` : "", o.inicio ? `início ${fmtD(o.inicio, { day:"numeric", month:"long" })}` : "", o.fim ? `fim previsto ${fmtD(o.fim, { day:"numeric", month:"long" })}` : ""].filter(Boolean).join(" · ");
  const prox = et.find(e => !e.feito);
  $("c-prog").innerHTML = et.length ? `<div class="cp-top"><b>${prog}%</b><span>${o.estado === "concluida" ? "Obra concluída" : `${feitas} de ${et.length} etapas concluídas`}</span></div><div class="cp-bar"><i style="width:${prog}%"></i></div>${prox && o.estado !== "concluida" ? `<p>A seguir: <b>${esc(prox.nome)}</b></p>` : ""}` : "";
  let grp = null;
  const etHtml = et.map(e => { const g = e.grupo && e.grupo !== grp ? `<li class="cg">${esc(e.grupo)}</li>` : ""; if (e.grupo) grp = e.grupo; return g + `<li class="${e.feito ? "ok" : ""}"><span class="ck" aria-hidden="true">${e.feito ? "✓" : ""}</span><span><b>${esc(e.nome)}</b>${e.feito && e.data ? `<small>concluída a ${esc(fmtD(e.data, { day:"numeric", month:"short" }))}</small>` : ""}</span></li>`; }).join("");
  const E = j.entradas || [];
  $("c-main").innerHTML = `${j.proximos ? `<section class="card cnext"><h2>Próximos passos</h2><p>${esc(j.proximos).replace(/\n/g, "<br>")}</p></section>` : ""}
    <div class="cgrid"><section class="card"><h2>O que já foi feito</h2>${E.length ? `<ol class="ctl">${E.map(e => `<li><div class="ct-d">${esc(cap(fmtD(e.data)))}</div>
      <div class="ct-b">${e.etapa || e.equipa.length ? `<p class="ct-m">${[e.etapa ? esc(e.etapa) : "", e.equipa.length ? `Em obra: ${esc(e.equipa.join(", "))}` : ""].filter(Boolean).join(" · ")}</p>` : ""}${e.texto ? `<p>${esc(e.texto).replace(/\n/g, "<br>")}</p>` : ""}
      ${e.fotos.length ? `<div class="cpics">${e.fotos.map((p, i) => `<button class="cpic" data-big="${esc(p)}" aria-label="Ver foto ${i + 1} em grande"><img src="${esc(foto(p))}" alt="Foto da obra, ${esc(fmtD(e.data, { day:"numeric", month:"long" }))}" loading="lazy"></button>`).join("")}</div>` : ""}</div></li>`).join("")}</ol>` : `<p class="empty" style="margin:0">As primeiras fotos e notas da obra aparecem aqui em breve.</p>`}</section>
    <section class="card"><h2>Etapas da obra</h2>${et.length ? `<ul class="cet">${etHtml}</ul>` : `<p class="empty" style="margin:0">As etapas aparecem aqui quando a obra começar.</p>`}</section></div>`;
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-big]"); if (b) { $("foto-big").src = foto(b.dataset.big); try { $("dlg-foto").showModal(); } catch (_) { open(foto(b.dataset.big)); } return; }
  if (e.target.id === "foto-close") $("dlg-foto").close();
});
addEventListener("hashchange", () => location.reload());
load();
})();
