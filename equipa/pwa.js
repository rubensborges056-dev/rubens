/* Install as an app (phone and computer), and let an installed app be opened with a pasted link. */
(() => {
const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
let ask = null;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); ask = e; });
addEventListener("appinstalled", () => { ask = null; const b = document.querySelector(".inst"); if (b) b.remove(); });

function help(){
  let d = document.getElementById("dlg-inst");
  if (!d) {
    d = document.createElement("dialog"); d.id = "dlg-inst";
    d.innerHTML = `<h3 style="margin-top:0">Instalar como aplicação</h3>
      <p><b>iPhone ou iPad (Safari):</b> toque em <b>Partilhar</b> (quadrado com seta para cima) e depois em <b>Adicionar ao ecrã principal</b>.</p>
      <p><b>Android (Chrome):</b> toque nos <b>3 pontos</b> em cima à direita e depois em <b>Instalar aplicação</b> ou <b>Adicionar ao ecrã principal</b>.</p>
      <p><b>Computador (Chrome ou Edge):</b> clique no ícone de instalar no fim da barra de endereço, ou nos 3 pontos e em <b>Instalar</b> / <b>Guardar e partilhar · Instalar página como aplicação</b>.</p>
      <p class="mut" style="font-size:14px">Abra primeiro esta página pelo seu link. A aplicação fica com um ícone próprio e abre sem a barra do navegador.</p>
      <div class="acts" style="justify-content:flex-end"><button class="pri" data-close>Percebi</button></div>`;
    d.addEventListener("click", e => { if (e.target.closest("[data-close]") || e.target === d) d.close(); });
    document.body.appendChild(d);
  }
  try { d.showModal(); } catch (_) { d.setAttribute("open", ""); }
}
function button(){
  const f = document.querySelector("footer.pi .in"); if (!f || standalone || f.querySelector(".inst")) return;
  const b = document.createElement("button"); b.className = "inst"; b.type = "button";
  b.textContent = ios ? "Pôr no ecrã do iPhone" : "Instalar como aplicação";
  b.addEventListener("click", async () => {
    if (ask) { ask.prompt(); const r = await ask.userChoice.catch(() => null); if (r?.outcome === "accepted") b.remove(); ask = null; }
    else help();
  });
  f.appendChild(b);
}
/* an installed app on iPhone does not share the browser's memory: let the person paste their link once */
function paste(){
  document.querySelectorAll(".lock:not([data-paste])").forEach(s => {
    s.dataset.paste = 1;
    const f = document.createElement("form"); f.className = "paste";
    f.innerHTML = `<label>Cole aqui o seu link<input name="l" type="url" inputmode="url" autocomplete="off" placeholder="https://equipa-obra.vercel.app/…#k=…"></label><button class="pri">Entrar</button>`;
    f.addEventListener("submit", e => {
      e.preventDefault(); const v = f.l.value.trim();
      let u; try { u = new URL(v, location.href); } catch (_) { u = null; }
      if (!u || u.origin !== location.origin || !/k=[\w-]+/.test(u.hash)) { f.l.setCustomValidity("Este não parece ser o link certo: tem de acabar em #k=…"); f.l.reportValidity(); f.l.setCustomValidity(""); return; }
      location.href = u.href; if (u.pathname === location.pathname && u.search === location.search) location.reload();
    });
    s.appendChild(f);
  });
}
const start = () => { button(); paste(); new MutationObserver(paste).observe(document.body, { childList:true, subtree:true }); };
document.readyState === "loading" ? addEventListener("DOMContentLoaded", start) : start();
})();
