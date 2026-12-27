/* Faturas de compras · Parâmetro Imaginário
   Photograph or scan a purchase invoice: the QR code every Portuguese invoice has (ATCUD)
   gives amount, date, VAT, number and the supplier's NIF. Saved as a movement in the same
   database as the Finance page, with the photo, so it counts there too. */
(() => {
const $ = i => document.getElementById(i);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const num = v => Number(v) || 0;
// money with dots for thousands and a comma for cents: 5.549,91 €
const eur = n => new Intl.NumberFormat("de-DE",{style:"currency",currency:"EUR",useGrouping:"always",minimumFractionDigits:Number.isInteger(Math.round((n||0)*100)/100)?0:2,maximumFractionDigits:2}).format(n||0);
const sum = (L, f = x => x) => L.reduce((a, x) => a + num(f(x)), 0);
const pad = n => String(n).padStart(2, "0");
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; };
const fmtD = (s, o = { day:"numeric", month:"short", year:"numeric" }) => { const [y,m,d] = s.split("-").map(Number); return new Date(y,m-1,d).toLocaleDateString("pt-PT", o); };
const mesNome = k => { const [y,m] = k.split("-").map(Number); return new Date(y,m-1,1).toLocaleDateString("pt-PT",{month:"long", year:"numeric"}); };
const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const norm = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function toast(t){ const e = $("toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("on"), 2200); }

/* same owner key as the Team and Finance pages */
let K = null;
{
  const m = location.hash.match(/k=([\w-]+)/);
  try {
    // the key stays in the address (#k=…) so that "Add to Home Screen" on iPhone keeps it
    if (m) { K = m[1]; localStorage.setItem("equipa-k-admin", K); }
    else if ((K = localStorage.getItem("equipa-k-admin"))) history.replaceState(null, "", location.pathname + location.search + "#k=" + K);
  } catch (_) { if (m) K = m[1]; }
}
async function api(method, path, body){
  const r = await fetch(`/api/${path}?k=${encodeURIComponent(K || "")}`, { method, headers: body ? {"Content-Type":"application/json"} : {}, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.erro || "Não foi possível falar com o servidor."); e.status = r.status; throw e; }
  return j;
}
const fotoUrl = id => `/api/foto?k=${encodeURIComponent(K || "")}&p=${encodeURIComponent(id)}`;

const NIF_EMPRESA = "518526739";
const DOCS = { FT:"Fatura", FS:"Fatura simplificada", FR:"Fatura-recibo", NC:"Nota de crédito", ND:"Nota de débito", GT:"Guia de transporte", VD:"Venda a dinheiro" };
const CATS = ["Material","Ferramentas e equipamento","Combustível","Carro – manutenção","Subempreitadas","Marketing","Vídeo maker","Impostos e contabilidade","Outros gastos"];

let FIN = null, FAT = null, ready = false;
const F = { q:"", mes:"", obra:"", cat:"", loja:"", ord:"recente" };
const obraNome = id => FIN.obras.find(o => o.id === id)?.nome || "";
const carroNome = id => FIN.carros.find(c => c.id === id)?.nome || "";
const fornecedor = nif => (FIN.fornecedores || []).find(x => x.id === nif);
const fatDup = q => FIN.movs.find(m => m.fatura && ((q.atcud && q.atcud !== "0" && m.fatura.atcud === q.atcud && m.fatura.nif === q.nif) || (m.fatura.nif === q.nif && m.fatura.num === q.num)));
const isInvoice = m => m.fatura || m.foto;
const lojaOf = m => m.loja || (m.fatura ? fornecedor(m.fatura.nif)?.nome || `NIF ${m.fatura.nif}` : "Sem loja");

/* ---------- reading the QR code ---------- */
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


/* ---------- reading the printed product lines (OCR on the phone, Tesseract) ---------- */
let OCRW = null;
const OCR = location.origin + "/ocr";
function loadOCR(){
  return OCRW || (OCRW = (async () => {
    if (!window.Tesseract) await new Promise((ok, no) => { const s = document.createElement("script"); s.src = OCR + "/tesseract.min.js"; s.onload = ok; s.onerror = () => no(new Error("Não foi possível carregar o leitor de texto. Verifique a internet.")); document.head.appendChild(s); });
    const w = await Tesseract.createWorker("por", 1, { workerPath: OCR + "/worker.min.js", corePath: OCR, langPath: OCR, gzip: true, workerBlobURL: false, logger: ocrLog });
    await w.setParameters({ tessedit_pageseg_mode: "6", preserve_interword_spaces: "1" });
    return w;
  })().catch(e => { OCRW = null; throw e; }));
}
function ocrLog(m){
  const el = $("ocr-msg"); if (!el) return;
  const t = { "loading tesseract core":"A preparar o leitor de texto", "loading language traineddata":"A preparar o português", "initializing api":"A preparar", "recognizing text":"A ler o texto" }[m.status];
  if (t) el.textContent = `${t}… ${Math.round((m.progress || 0) * 100)}%` + (m.status === "recognizing text" ? "" : " (só demora da primeira vez)");
}
/* Clean copy for reading: enlarged so small print is readable (up to 2x, at most 3600 px),
   grey, and each pixel compared with the average around it, so grey table rows, shadows and
   text showing through from the back of the paper turn white and only the print stays black. */
function ocrCanvas(img, limpar){
  const W0 = img.naturalWidth || img.width, H0 = img.naturalHeight || img.height;
  const s = Math.min(2, 3600 / Math.max(W0, H0)), W = Math.round(W0 * s), H = Math.round(H0 * s);
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d", { willReadFrequently:true }); g.imageSmoothingQuality = "high"; g.drawImage(img, 0, 0, W, H);
  if (!limpar) return c;
  const d = g.getImageData(0, 0, W, H), p = d.data, n = W * H, v = new Uint8Array(n);
  for (let k = 0, q = 0; q < n; k += 4, q++) v[q] = (p[k] * 299 + p[k+1] * 587 + p[k+2] * 114) / 1000;
  const r = Math.max(8, Math.round(Math.max(W, H) / 180)), hs = new Uint16Array(n); // horizontal sums over 2r+1 pixels
  for (let y = 0; y < H; y++) {
    const o = y * W; let a = 0;
    for (let x = -r; x <= r; x++) a += v[o + Math.min(W - 1, Math.max(0, x))];
    for (let x = 0; x < W; x++) { hs[o + x] = a; a += v[o + Math.min(W - 1, x + r + 1)] - v[o + Math.max(0, x - r)]; }
  }
  const area = (2 * r + 1) * (2 * r + 1);
  for (let x = 0; x < W; x++) {
    let a = 0;
    for (let y = -r; y <= r; y++) a += hs[Math.min(H - 1, Math.max(0, y)) * W + x];
    for (let y = 0; y < H; y++) {
      const q = y * W + x, out = v[q] < a / area * .75 ? 0 : 255;
      p[q * 4] = p[q * 4 + 1] = p[q * 4 + 2] = out; p[q * 4 + 3] = 255;
      a += hs[Math.min(H - 1, y + r + 1) * W + x] - hs[Math.max(0, y - r) * W + x];
    }
  }
  g.putImageData(d, 0, 0); return c;
}
const SKIP = /\b(sub-?total|total|iva|nif|n\.?\s?i\.?\s?f|contribuinte|contrib|multibanco|mbway|mb way|troco|pagamento|pago|numer[aá]rio|dinheiro|visa|mastercard|maestro|cart[aã]o|atcud|fatura|factura|recibo|data|hora|operador|obrigad[oa]|incid[eê]ncia|base tribut|a pagar|poupan[cç]a|saldo|processado|programa|certificad[oa]|original|duplicado|telefone|telem[oó]vel|tlf|tel|fax|morada|www|cliente|consumidor|documento|isento|regime|capital social|conserv|matr[ií]cula|c[oó]d\.? postal|vendedor|vencimento|p[aá]gina|iban|exmo?s?)\b|@|https?:|\b\d{4}-\d{3}\b/i;
const ADDR = /\b(rua|r\.|avenida|av\.|travessa|estrada|lote|lda|unipessoal|s\.a\.)(\s|$)/i;
const HEAD = /descri[cç]|designa[cç]|^(artigos?|produtos?|servi[cç]os?( prestados)?|trabalhos?( realizados)?)\b/i; // the table header or a "Descrição:" title
const FOOT = /\b(sub-?total|total|incid[eê]ncia|resumo|valor a pagar|base tribut|quadro resumo)/i;
const END = /(pagamentos? efetuados|total detalhado|m[eé]todo de pagamento|emitida por|resumo d[oe] iva|quadro resumo|meios? de pagamento)/i; // the end of the description, with or without an amount
/* a text line that is real words, not noise from a stain, a logo or print showing through */
const wordy = l => {
  const w = l.match(/\p{L}{3,}/gu) || [], ch = l.replace(/[\s\d]/g, "").length, short = (l.match(/(^|\s)\p{L}{1,2}(?=\s|$)/gu) || []).length;
  return w.length >= 2 && w.some(x => x.length >= 4) && w.join("").length >= ch * .6 && short <= w.length;
};
/* "2 UN x 6,20", "3 x 3,10", "2UNx 6,20": quantity times unit price (a size like 5X50 is not one) */
const QTD = /(\d+(?:[.,]\d+)?)\s*(?:un\.?|und\.?|uni\.?|unid\.?|pc\.?|kg|m2?|lt?)?\s*[x×*]\s*\d{1,6}[.,]\d{2,3}(?!\d)/i;
const MONEY = /-?\d{1,6}[.,]\d{2}(?![\d%])/g;
const tidy = t => {
  t = t.replace(/\s+/g, " ").replace(/(\s+(?:[^\p{L}\d\s]+|[a-fh-kn-su-z]))+$/u, "").trim(); // stray marks at the end: "a !"
  const up = (t.match(/\p{Lu}/gu) || []).length, lo = (t.match(/\p{Ll}/gu) || []).length;
  return up > lo ? t.toLowerCase().replace(/^\p{L}/u, x => x.toUpperCase()) : t; // ALL CAPS -> Sentence case
};
const cleanName = l => l.replace(QTD, " ").replace(MONEY, " ").replace(/\b\d{6,}\b/g, " ")
      .replace(/\d{1,2}(?:[.,]\d+)?\s*%/g, " ").replace(/\(\s*\p{L}\s*\)|€|\beur\b/giu, " ").replace(/\s\p{L}\s*$/u, "").replace(/^[\s\d.,:;*#-]{1,6}(?=\p{L})/u, "").replace(/[\s.,:;*#'’-]+$/, "").replace(/^['’\s]+/, "");
const NUM = /^\d+(?:[.,]\d+)?$/, UNIT = /^(un|und|uni|unid|uns|sv|srv|kg|kgs|m|m2|m3|ml|l|lt|cx|pc|pç|vg|h|hr|hrs|ton|t|saco|sacos)\.?$/i;
/* Reads the description part of the invoice: product lines with a price, and also plain text
   lines (a service: "Pintura da sala, incluindo preparação") that have no price of their own. */
function parseItens(text){
  const out = [];
  const colQtd = /\b([q0o]td|qt\.|quant|qde)\b/i.test(text); // a "Qtd" column: the number just before the price is the quantity
  let L = String(text || "").split(/\n/).map(r => r.replace(/[|«»_~`"]/g, " ").replace(/\s+/g, " ").trim()).filter(l => l.length >= 3);
  const h = L.findIndex(l => HEAD.test(l) && !l.match(MONEY) && l.length < 160);
  if (h >= 0) { const rest = L[h].match(/^[^:]{3,30}:\s*(.{3,})$/); L = (rest && !/^([q0o]td|pre[cç]o|valor|total|iva)\b/i.test(rest[1]) ? [rest[1]] : []).concat(L.slice(h + 1)); }
  const e = L.findIndex(l => END.test(l) || (FOOT.test(l) && l.match(MONEY))); if (e >= 0) L = L.slice(0, e); // totals have an amount; a header "Total" column has none
  let pend = null; // a text line waiting: the name of the next price line, or a line of its own
  const flush = () => {
    if (!pend) return;
    const t = tidy(cleanName(pend)); pend = null;
    if (!/\p{L}{3}/u.test(t)) return;
    const last = out[out.length - 1];
    if (last && !/[.;:!?]$/.test(last.nome) && /^\p{Ll}/u.test(t)) last.nome = (last.nome + " " + t).slice(0, 300); // a sentence that wraps onto the next line
    else out.push({ nome: t.slice(0, 300), qtd: 1, valor: null, on: true });
  };
  for (const l of L) {
    const mon = l.match(MONEY);
    if (!mon) {
      if (SKIP.test(l) || ADDR.test(l) || !wordy(l)) { flush(); continue; }
      flush(); pend = l; continue;
    }
    if (SKIP.test(l)) { flush(); continue; }
    const valor = Number(mon[mon.length - 1].replace(",", "."));
    const q = l.match(QTD);
    let nome = cleanName(l);
    if (!/\p{L}{3}/u.test(nome)) { if (!pend) continue; nome = cleanName(pend); pend = null; } else flush();
    if (!(valor > 0)) continue;
    let qtd = q ? Number(q[1].replace(",", ".")) || 1 : 1;
    nome = nome.replace(/^(?=\S*\d)(?=(?:\S*[A-Z]){2})[A-Za-z0-9./-]{4,}\s+(?=\p{L})/u, ""); // article code: CM0025
    const t = nome.split(" "); let u = -1;
    for (let k = t.length - 1; k > 0; k--) { if (!NUM.test(t[k])) { if (UNIT.test(t[k]) && NUM.test(t[k - 1])) u = k; break; } }
    if (u > 1) { if (!q) qtd = Number(t[u - 1].replace(",", ".")) || 1; nome = t.slice(0, u - 1).join(" "); } // "... 20 UN 4,95"
    else {
      const lost = nome.match(/\s(\d{1,4}(?:[.,]\d{1,3})?)\s(\d{3,5})$/); // "2 1400": a unit price that lost its decimal point
      if (lost && Number(lost[2]) >= 100) nome = nome.slice(0, lost.index) + " " + lost[1];
      const c = !q && colQtd && nome.match(/\s(\d{1,4}(?:[.,]\d{1,3})?)$/);
      if (c) { qtd = Number(c[1].replace(",", ".")) || 1; nome = nome.slice(0, c.index); }
    }
    nome = nome.replace(/(\s+\S{1,2})?\s+(un|und|uni|unid|sv|srv|pc|cx|vg)\.?$/i, "");
    out.push({ nome: tidy(nome).slice(0, 300), qtd, valor, on: true });
  }
  flush();
  if (!out.length) // nothing recognised as a description: take every readable line instead of nothing
    for (const l of String(text || "").split(/\n/).map(r => r.replace(/[|«»_~`"]/g, " ").replace(/\s+/g, " ").trim()))
      if (l.length >= 4 && wordy(l) && !SKIP.test(l) && !ADDR.test(l)) out.push({ nome: tidy(cleanName(l)).slice(0, 300), qtd: 1, valor: null, on: true });
  return out.filter(x => /\p{L}{3}/u.test(x.nome)).slice(0, 60);
}
const itemTxt = x => x.nome + (x.qtd && x.qtd !== 1 ? ` (${String(x.qtd).replace(".", ",")})` : "");
function descFromOCR(f){
  if (f.descManual) return; // the owner already wrote it by hand
  const L = (f.ocr?.itens || []).filter(x => x.on && x.nome.trim()).map(itemTxt);
  f.desc = [f.descBase, L.join("; ")].filter(Boolean).join(" · ").slice(0, 3000);
  const el = $("n-desc"); if (el) el.value = f.desc;
}
async function readDesc(src){ // src: a File, or "mesma" for the invoice photo already taken
  const f = FAT; if (!f) return;
  if (!f.ocr) f.descBase = f.desc || "";
  f.descManual = false;
  f.ocr = { estado:"lendo" }; renderNova();
  try {
    let img;
    if (src === "mesma") img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("Não consegui abrir a fotografia.")); i.src = f.url; });
    else {
      const o = await openImg(src); img = o.i; f.descUrl && URL.revokeObjectURL(f.descUrl); f.descUrl = o.u;
      const blob = await new Promise((ok, no) => canvasOf(img, 1600).toBlob(b => b ? ok(b) : no(new Error("img")), "image/jpeg", .82));
      f.fotoDesc = ""; f.upDesc = fetch(`/api/foto?k=${encodeURIComponent(K)}&key=faturas&date=${f.dia || today()}`, { method:"POST", headers:{ "Content-Type":"image/jpeg" }, body:blob })
        .then(r => r.json().then(j => { if (!r.ok) throw new Error(j.erro); f.fotoDesc = j.id; })).catch(() => {});
    }
    /* read twice, cleaned and as is, and keep the reading that found more of the description */
    const w = await loadOCR(), best = [];
    for (const limpar of [true, false]) {
      const { data } = await w.recognize(ocrCanvas(img, limpar)), itens = parseItens(data.text);
      best.push({ texto: data.text.trim(), itens, nota: sum(itens, x => x.valor != null ? 2 : 1) + (data.confidence || 0) / 100 });
      const m = $("ocr-msg"); if (m && limpar) m.textContent = "A confirmar a leitura…";
    }
    best.sort((a, b) => b.nota - a.nota);
    const { texto, itens } = best[0];
    f.ocr = { estado:"ok", texto, itens };
    if (itens.length) descFromOCR(f);
  } catch (e) { f.ocr = { estado:"erro", erro: e.message || "Falhou a leitura do texto." }; }
  if (FAT === f) renderNova();
}
function ocrHtml(f){
  const o = f.ocr, pick = `<input type="file" id="ocr-file" accept="image/*" hidden>`;
  if (!o) return `<div class="ocrbox">${pick}<p class="ocrh">Descrição da fatura</p><p class="mut" style="margin:0 0 10px;font-size:14px">Agora tire uma fotografia à descrição (os produtos ou o trabalho que foi feito): eu leio o texto e escrevo-o na Descrição.</p>
    <div class="fatbar" style="margin:0"><button class="pri" id="ocr-btn" type="button">Fotografar a descrição</button>${f.url ? `<button id="ocr-same" type="button">Ler da mesma fotografia</button>` : ""}</div></div>`;
  if (o.estado === "lendo") return `<div class="ocrbox"><p class="fatmsg" id="ocr-msg" style="margin:0">A abrir a fotografia…</p></div>`;
  const again = `<div class="fatbar" style="margin:10px 0 0">${pick}<button id="ocr-btn" type="button">Tirar outra fotografia</button>${o.itens?.length ? `<button class="ghost" id="ocr-off" type="button">Não usar esta leitura</button>` : ""}</div>`;
  if (o.estado === "erro") return `<div class="ocrbox"><p class="need" style="margin:0">${esc(o.erro)}</p>${again}</div>`;
  const tot = sum(o.itens.filter(x => x.on && x.valor != null), x => x.valor), ref = num(f.total || f.valor);
  return `<div class="ocrbox">${f.descUrl ? `<img class="ocrthumb" src="${esc(f.descUrl)}" alt="">` : ""}<p class="ocrh">Descrição lida · ${o.itens.length} ${o.itens.length === 1 ? "linha" : "linhas"}</p>
    ${o.itens.length ? `<p class="mut" style="margin:0 0 8px;font-size:14px">Já está escrito na Descrição. Corrija o texto se a leitura falhou, ou tire o visto ao que não interessa.</p>
    <div class="ocrlist">${o.itens.map((x, i) => `<div class="ocrit"><input type="checkbox" data-oi="${i}"${x.on ? " checked" : ""} aria-label="Usar"><input data-on="${i}" value="${esc(x.nome)}" aria-label="Linha da descrição"><span class="mut">${x.qtd !== 1 ? esc(String(x.qtd).replace(".", ",")) + " ×" : ""}</span><b>${x.valor != null ? eur(x.valor) : ""}</b></div>`).join("")}</div>
    ${o.itens.some(x => x.valor != null) ? `<p style="margin:8px 0 0;font-size:14px">Soma dos produtos: <b id="ocr-sum">${eur(tot)}</b>${ref ? ` · total da fatura ${eur(ref)}${Math.abs(tot - ref) > .05 ? ` <span class="mut">(pode faltar ou sobrar alguma linha)</span>` : " ✓"}` : ""}</p>` : ""}`
    : `<p class="need" style="margin:0 0 8px">Não consegui separar a descrição. Corrija o texto lido abaixo e carregue no botão para o usar.</p>`}
    <details${o.itens.length ? "" : " open"}><summary>Ver o texto lido</summary><textarea id="ocr-txt" rows="7">${esc(o.texto)}</textarea><button id="ocr-use" type="button" style="margin-top:8px">Usar este texto na Descrição</button></details>${again}</div>`;
}

async function readInvoice(file){
  if (FAT?.url) URL.revokeObjectURL(FAT.url);
  FAT = { estado:"lendo" }; renderNova();
  try {
    const { i, u } = await openImg(file), raw = await findQR(i).catch(() => null), q = parseATCUD(raw);
    const blob = await new Promise((ok, no) => canvasOf(i, 1600).toBlob(b => b ? ok(b) : no(new Error("img")), "image/jpeg", .82));
    useInvoice(q, raw, blob, u);
  } catch (e) { FAT = { estado:"erro", erro:e.message }; renderNova(); }
}
function useInvoice(q, raw, blob, url){
  if (FAT?.url && FAT.url !== url) URL.revokeObjectURL(FAT.url);
  if (FAT?.descUrl) URL.revokeObjectURL(FAT.descUrl);
  FAT = { url, estado: q ? "ok" : raw ? "outroqr" : "semqr", ...(q || {}) };
  const fo = q && fornecedor(q.nif);
  Object.assign(FAT, { loja: fo?.nome || "", cat: fo?.cat || "Material", valor: q ? q.total : "", dia: q ? q.data : today(), obra:"", etapa:"", carro:"", desc:"" });
  const cur = FAT;
  cur.up = fetch(`/api/foto?k=${encodeURIComponent(K)}&key=faturas&date=${cur.dia}`, { method:"POST", headers:{ "Content-Type":"image/jpeg" }, body:blob })
    .then(r => r.json().then(j => { if (!r.ok) throw new Error(j.erro || "Foto não guardada"); cur.foto = j.id; return j.id; }))
    .catch(e => { cur.fotoErro = e.message; return ""; });
  renderNova();
  (q ? (fo ? $("n-desc") : $("n-loja")) : $("n-valor"))?.focus();
}

/* ---------- page ---------- */
async function load(){
  try { FIN = (await api("GET", "fin")).fin; ready = true; $("status").textContent = "As faturas guardadas aqui contam também nas Finanças."; render(); }
  catch (e) {
    if (e.status === 401 || e.status === 403) { document.querySelector("main").innerHTML = `<section class="card lock"><h2>Link necessário</h2><p>Abra esta página pelo seu link de responsável.</p><p class="miss">Abra primeiro a página da equipa ou das finanças com o seu link; depois esta página abre sozinha.</p></section>`; $("status").textContent = " "; return; }
    $("status").textContent = ready ? "Sem ligação: os dados podem não estar atualizados." : "Não foi possível ler os dados. Verifique a ligação à internet.";
  }
}
const all = () => FIN.movs.filter(isInvoice);
function render(){ if (!FIN) return; renderStats(); renderNova(); renderProcura(); renderLista(); }
function renderStats(){
  const L = all(), k = today().slice(0, 7), M = L.filter(m => m.data.slice(0, 7) === k && m.tipo === "saida");
  const s = [[eur(sum(M, m => m.valor)), `em faturas de ${mesNome(k).split(" ")[0]}`], [eur(sum(M, m => m.fatura?.iva)), "de IVA este mês"], [String(L.length), L.length === 1 ? "fatura guardada" : "faturas guardadas"], [String(new Set(L.map(lojaOf)).size), "lojas e fornecedores"]];
  $("stats").innerHTML = s.map(x => `<div><span class="num">${esc(x[0])}</span><small>${esc(x[1])}</small></div>`).join("");
}
const etL = obra => (FIN.obras.find(o => o.id === obra)?.etapas || []).filter(e => e.id).map(e => [e.id, e.nome + (e.feito ? " (feita)" : "")]);
const etSel = (id, obra, cur) => { const L = etL(obra); return `<label id="${id}-l"${L.length ? "" : " hidden"}>Etapa da obra<select id="${id}">${opts(L, cur, "Sem etapa")}</select></label>`; };
const opts = (L, cur, first) => (first ? `<option value="">${esc(first)}</option>` : "") + L.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(cur) ? " selected" : ""}>${esc(t)}</option>`).join("");
function renderNova(){
  const f = FAT, el = $("nova");
  const head = `<h2>Nova fatura</h2><div class="fatbar"><button class="pri" id="cam-btn" type="button">Apontar a câmara ao QR</button><button id="fat-btn" type="button">Fotografar ou escolher foto</button><input type="file" id="fat-file" accept="image/*" hidden></div>
    <p class="mut" style="margin:-4px 0 12px;font-size:14px">O código QR fica no fundo da fatura, junto ao ATCUD. Com a câmara, aproxime até ler.</p>`;
  if (!f) { el.innerHTML = head; return; }
  if (f.estado === "lendo") { el.innerHTML = head + `<p class="fatmsg">A procurar o código QR na fotografia… (pode demorar uns segundos)</p>`; return; }
  if (f.estado === "erro") { el.innerHTML = head + `<p class="fatmsg need">${esc(f.erro)}</p>`; return; }
  const ok = f.estado === "ok", dup = ok && fatDup(f), semNif = ok && f.cliente !== NIF_EMPRESA;
  const info = ok ? `<p class="fattot">${eur(f.total)} <small class="mut">${esc(DOCS[f.doc] || "Documento")} · ${esc(fmtD(f.data))}</small></p><p class="mut" style="margin:0 0 6px;font-size:14px">N.º ${esc(f.num || "—")} · NIF ${esc(f.nif)} · IVA ${eur(f.iva)}</p>`
    : `<p class="need" style="margin:0 0 6px">${f.estado === "outroqr" ? "Li um código QR, mas não é o de uma fatura portuguesa." : "Não encontrei o código QR nesta fotografia."}</p><p style="margin:0 0 6px;font-size:15px">Tente "Apontar a câmara ao QR", ou preencha à mão: a fotografia fica guardada.</p>`;
  el.innerHTML = head + `<div class="fatbox${ok ? "" : " warn"}">${f.url ? `<img class="fatthumb" src="${esc(f.url)}" alt="Fotografia da fatura">` : ""}<div class="fatinfo">${info}
    ${dup ? `<p class="need" style="margin:0 0 6px">Esta fatura já foi guardada a ${esc(fmtD(dup.data))} (${eur(num(dup.valor))}).</p>` : ""}
    ${semNif ? `<p class="paynote" style="margin:0 0 6px">${f.cliente && f.cliente !== "999999990" ? `Tem o NIF ${esc(f.cliente)}, que não é o da empresa (${NIF_EMPRESA}).` : `Não tem o NIF da empresa (${NIF_EMPRESA}): o IVA não pode ser deduzido.`}</p>` : ""}</div></div>
    ${ocrHtml(f)}
    <div id="n-form"><div class="row"><label style="grid-column:span 2">Loja ou fornecedor<input id="n-loja" value="${esc(f.loja)}" placeholder="${ok && !f.loja ? "Primeira fatura deste NIF: escreva o nome" : "Ex.: Leroy Merlin"}"></label><label>Valor (€)<input type="number" id="n-valor" min="0" step="0.01" value="${esc(f.valor)}"></label></div>
    <label>Descrição (o que comprou ou o que foi feito)<textarea id="n-desc" rows="4" placeholder="Ex.: cimento, 10 sacos de cola, tinta branca">${esc(f.desc)}</textarea></label>
    <div class="row"><label>Categoria<select id="n-cat">${opts(CATS.map(c => [c, c]), f.cat)}</select></label><label>Obra<select id="n-obra">${opts(FIN.obras.filter(o => o.estado !== "perdida").map(o => [o.id, o.nome]), f.obra, "Sem obra")}</select></label><label>Dia<input type="date" id="n-dia" value="${esc(f.dia)}"></label></div>
    ${etSel("n-etapa", f.obra, f.etapa)}
    ${FIN.carros.length ? `<label>Carro<select id="n-carro">${opts(FIN.carros.map(c => [c.id, c.nome]), f.carro, "Nenhum")}</select></label>` : ""}
    <div class="acts"><button class="pri" id="n-save">Guardar fatura</button><button class="ghost" id="n-cancel">Cancelar</button></div></div>`;
}
function rows(){
  const q = norm(F.q).split(/\s+/).filter(Boolean);
  const L = all().filter(m => (!F.mes || m.data.slice(0, 7) === F.mes) && (!F.obra || m.obra === F.obra) && (!F.cat || m.cat === F.cat) && (!F.loja || lojaOf(m) === F.loja)
    && q.every(w => norm([lojaOf(m), m.desc, (m.itens || []).map(x => x.nome).join(" "), m.cat, obraNome(m.obra), carroNome(m.carro), m.fatura?.nif, m.fatura?.num, m.valor, m.data].join(" ")).includes(w)));
  const ORD = { recente:(a, b) => b.data.localeCompare(a.data) || (b.criado || "").localeCompare(a.criado || ""), antigo:(a, b) => a.data.localeCompare(b.data), maior:(a, b) => num(b.valor) - num(a.valor), menor:(a, b) => num(a.valor) - num(b.valor), loja:(a, b) => lojaOf(a).localeCompare(lojaOf(b)) || b.data.localeCompare(a.data) };
  return L.sort(ORD[F.ord] || ORD.recente);
}
function renderProcura(){
  if (document.activeElement?.id === "p-q") return;
  const L = all(), meses = [...new Set(L.map(m => m.data.slice(0, 7)))].sort().reverse(), lojas = [...new Set(L.map(lojaOf))].sort((a, b) => a.localeCompare(b));
  $("procura").innerHTML = `<h2>Procurar</h2>
    <label>Pesquisar<input type="search" id="p-q" value="${esc(F.q)}" placeholder="Loja, o que comprou, NIF, n.º da fatura, valor…"></label>
    <div class="row"><label>Mês<select id="p-mes">${opts(meses.map(k => [k, mesNome(k)]), F.mes, "Todos os meses")}</select></label><label>Loja<select id="p-loja">${opts(lojas.map(x => [x, x]), F.loja, "Todas as lojas")}</select></label><label>Obra<select id="p-obra">${opts(FIN.obras.map(o => [o.id, o.nome]), F.obra, "Todas as obras")}</select></label></div>
    <div class="row"><label>Categoria<select id="p-cat">${opts(CATS.map(c => [c, c]), F.cat, "Todas")}</select></label><label>Ordenar<select id="p-ord">${opts([["recente","Mais recentes primeiro"],["antigo","Mais antigas primeiro"],["maior","Maior valor primeiro"],["menor","Menor valor primeiro"],["loja","Por loja"]], F.ord)}</select></label><div style="align-self:end;padding-bottom:14px"><button class="ghost" id="p-limpar">Limpar filtros</button></div></div>`;
}
function renderLista(){
  const R = rows(), tot = sum(R.filter(m => m.tipo === "saida"), m => m.valor) - sum(R.filter(m => m.tipo === "entrada"), m => m.valor), iva = sum(R, m => m.fatura?.iva);
  $("lista").innerHTML = `<div class="calh"><h2>Faturas · ${R.length}</h2><button id="p-copy">Copiar para Excel</button></div>
    <p style="margin:0 0 14px">Total: <b>${eur(tot)}</b> · IVA: <b>${eur(iva)}</b>${R.length !== all().length ? ` <span class="mut">(com os filtros escolhidos)</span>` : ""}</p>
    ${R.length ? `<div class="fgrid">${R.map(m => `<button class="fcard" data-ver="${esc(m.id)}">${m.foto ? `<img src="${esc(fotoUrl(m.foto))}" alt="" loading="lazy">` : `<span class="nofoto">Sem foto</span>`}
      <span class="fc"><b>${esc(lojaOf(m))}</b><span class="fv ${m.tipo === "entrada" ? "pos" : ""}">${m.tipo === "entrada" ? "+" : ""}${eur(num(m.valor))}</span>
      <small>${esc(fmtD(m.data))}${m.fatura?.num ? " · " + esc(m.fatura.num) : ""}</small>${m.desc ? `<small class="fd">${esc(m.desc)}</small>` : ""}<small>${esc([m.cat, obraNome(m.obra), etL(m.obra).find(x => x[0] === m.etapa)?.[1]].filter(Boolean).join(" · "))}</small></span></button>`).join("")}</div>`
      : `<p class="empty">${all().length ? "Nenhuma fatura com estes filtros." : "Ainda não há faturas. Use \"Apontar a câmara ao QR\" para guardar a primeira."}</p>`}`;
  const by = {}; R.filter(m => m.tipo === "saida").forEach(m => { const k = lojaOf(m); (by[k] = by[k] || { n:0, v:0 }); by[k].n++; by[k].v += num(m.valor); });
  const T = Object.entries(by).sort((a, b) => b[1].v - a[1].v);
  $("forn").innerHTML = `<h2>Onde compro mais</h2>${T.length ? `<table class="mini"><thead><tr><th>Loja ou fornecedor</th><th class="n">Faturas</th><th class="n">Total</th><th class="n">%</th></tr></thead><tbody>${T.map(([k, x]) => `<tr><td><button class="link" data-loja="${esc(k)}">${esc(k)}</button></td><td class="n">${x.n}</td><td class="n">${eur(x.v)}</td><td class="n">${tot ? Math.round(x.v / tot * 100) : 0}%</td></tr>`).join("")}</tbody></table>` : `<p class="empty" style="margin:0">Sem compras com estes filtros.</p>`}`;
}
function verHtml(m){
  return `${m.foto ? `<a href="${esc(fotoUrl(m.foto))}" target="_blank" rel="noopener"><img class="verimg" src="${esc(fotoUrl(m.foto))}" alt="Fotografia da fatura"></a>` : ""}
    <div class="verinfo"><p class="fattot">${eur(num(m.valor))} <small class="mut">${esc(fmtD(m.data))}</small></p>
    ${m.fatura ? `<p class="mut" style="margin:0 0 10px;font-size:14px">${esc(DOCS[m.fatura.doc] || "Documento")} n.º ${esc(m.fatura.num || "—")} · NIF ${esc(m.fatura.nif)} · IVA ${eur(m.fatura.iva)}</p>` : ""}
    ${m.itens?.length ? `<table class="mini" style="margin:0 0 12px"><thead><tr><th>Descrição</th><th class="n">Qtd</th><th class="n">Valor</th></tr></thead><tbody>${m.itens.map(x => `<tr><td>${esc(x.nome)}</td><td class="n">${esc(String(x.qtd).replace(".", ","))}</td><td class="n">${x.valor != null ? eur(num(x.valor)) : ""}</td></tr>`).join("")}</tbody></table>` : ""}
    ${m.fotoDesc ? `<p style="margin:0 0 12px"><a class="link" href="${esc(fotoUrl(m.fotoDesc))}" target="_blank" rel="noopener">Ver a fotografia dos produtos</a></p>` : ""}
    <div class="row"><label style="grid-column:span 2">Loja ou fornecedor<input id="v-loja" value="${esc(m.loja || "")}"></label><label>Valor (€)<input type="number" id="v-valor" step="0.01" value="${esc(m.valor)}"></label></div>
    <label>Descrição<textarea id="v-desc" rows="4">${esc(m.desc || "")}</textarea></label>
    <div class="row"><label>Categoria<select id="v-cat">${opts([...new Set([...CATS, m.cat].filter(Boolean))].map(c => [c, c]), m.cat)}</select></label><label>Obra<select id="v-obra">${opts(FIN.obras.map(o => [o.id, o.nome]), m.obra, "Sem obra")}</select></label><label>Dia<input type="date" id="v-dia" value="${esc(m.data)}"></label></div>
    ${etSel("v-etapa", m.obra, m.etapa)}
    <div class="acts"><button class="pri" data-vsave="${esc(m.id)}">Guardar alterações</button><button class="ghost" data-vdel="${esc(m.id)}">Apagar fatura</button><button id="v-close" style="margin-left:auto">Fechar</button></div></div>`;
}
function tsv(){
  const c = v => String(v ?? "").replace(/[\t\n\r]+/g, " "), n = v => String(num(v)).replace(".", ",");
  return [["Dia","Loja","NIF","N.º fatura","Descrição","Categoria","Obra","IVA","Valor"].join("\t"), ...rows().map(m => [m.data, lojaOf(m), m.fatura?.nif, m.fatura?.num, m.desc, m.cat, obraNome(m.obra), m.fatura ? n(m.fatura.iva) : "", (m.tipo === "entrada" ? "-" : "") + n(m.valor)].map(c).join("\t"))].join("\n");
}
async function finOp(body){ const j = await api("POST", "fin", body); FIN = j.fin; return j; }
const arm = (b, label, fn) => { if (b.dataset.armed) fn(); else { b.dataset.armed = 1; const t = b.textContent; b.textContent = label; b.style.color = "var(--red)"; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = t; b.style.color = ""; } }, 3000); } };

document.addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b || !FIN) return; const d = b.dataset;
  if (b.id === "cam-btn") openCam();
  else if (b.id === "cam-close") closeCam();
  else if (b.id === "fat-btn") $("fat-file").click();
  else if (b.id === "ocr-btn") $("ocr-file").click();
  else if (b.id === "ocr-same") readDesc("mesma");
  else if (b.id === "ocr-off") { FAT.ocr.itens.forEach(x => x.on = false); descFromOCR(FAT); renderNova(); }
  else if (b.id === "ocr-use") { FAT.ocr.itens = []; FAT.descManual = false; FAT.desc = [FAT.descBase, $("ocr-txt").value.replace(/\s*\n\s*/g, "; ").trim()].filter(Boolean).join(" · ").slice(0, 3000); $("n-desc").value = FAT.desc; toast("Texto posto na Descrição"); }
  else if (b.id === "n-cancel") { if (FAT?.url) URL.revokeObjectURL(FAT.url); FAT = null; renderNova(); }
  else if (b.id === "n-save") {
    const f = FAT, v = { loja:$("n-loja").value.trim(), valor:Number($("n-valor").value), desc:$("n-desc").value.trim(), cat:$("n-cat").value, obra:$("n-obra").value, etapa:$("n-obra").value ? $("n-etapa")?.value || "" : "", dia:$("n-dia").value, carro:$("n-carro")?.value || "" };
    if (!(v.valor > 0)) { $("n-valor").focus(); toast("Escreva o valor"); return; }
    if (!v.dia) { $("n-dia").focus(); toast("Escolha o dia"); return; }
    b.disabled = true; b.textContent = "A guardar…";
    try {
      if (f.up) await f.up;
      if (f.upDesc) await f.upDesc;
      const ok = f.estado === "ok", nc = ok && f.doc === "NC";
      const m = { id: uid("m"), tipo: nc ? "entrada" : "saida", cat: nc ? "Outras entradas" : v.cat, valor:v.valor, data:v.dia, obra:v.obra, etapa:v.etapa, carro:v.carro, desc:v.desc, loja:v.loja, criado:new Date().toISOString() };
      if (f.foto) m.foto = f.foto;
      if (f.fotoDesc) m.fotoDesc = f.fotoDesc;
      const its = (f.ocr?.itens || []).filter(x => x.on && x.nome.trim()).map(x => ({ nome:x.nome.trim(), qtd:x.qtd, valor:x.valor }));
      if (its.length) m.itens = its;
      if (ok) m.fatura = { nif:f.nif, num:f.num, atcud:f.atcud, doc:f.doc, iva:f.iva, cliente:f.cliente };
      if (ok && v.loja) { const fo = fornecedor(f.nif); if (!fo || fo.nome !== v.loja || fo.cat !== v.cat) await finOp({ op:"upsert", key:"fornecedores", item:{ id:f.nif, nome:v.loja, cat:v.cat } }); }
      await finOp({ op:"upsert", key:"movs", item:m });
      if (f.url) URL.revokeObjectURL(f.url); FAT = null; render(); toast(f.foto ? "Fatura guardada" : "Fatura guardada (sem foto: " + (f.fotoErro || "falhou o envio") + ")");
    } catch (err) { toast(err.message); b.disabled = false; b.textContent = "Guardar fatura"; }
  }
  else if (d.ver) { const m = FIN.movs.find(x => x.id === d.ver); if (!m) return; $("ver").innerHTML = verHtml(m); try { $("dlg-ver").showModal(); } catch (_) {} }
  else if (b.id === "v-close") $("dlg-ver").close();
  else if (d.vsave) {
    const m = FIN.movs.find(x => x.id === d.vsave); if (!m) return;
    const v = { ...m, loja:$("v-loja").value.trim(), valor:Number($("v-valor").value) || m.valor, desc:$("v-desc").value.trim(), cat:$("v-cat").value, obra:$("v-obra").value, etapa:$("v-obra").value ? $("v-etapa")?.value || "" : "", data:$("v-dia").value || m.data };
    b.disabled = true;
    try { await finOp({ op:"upsert", key:"movs", item:v }); if (v.fatura?.nif && v.loja) { const fo = fornecedor(v.fatura.nif); if (!fo || fo.nome !== v.loja) await finOp({ op:"upsert", key:"fornecedores", item:{ id:v.fatura.nif, nome:v.loja, cat:v.cat } }); } $("dlg-ver").close(); render(); toast("Guardado"); }
    catch (err) { toast(err.message); b.disabled = false; }
  }
  else if (d.vdel) arm(b, "Apagar de vez?", async () => { try { await finOp({ op:"remove", key:"movs", id:d.vdel }); $("dlg-ver").close(); render(); toast("Fatura apagada"); } catch (err) { toast(err.message); } });
  else if (d.loja) { F.loja = d.loja; renderProcura(); renderLista(); $("lista").scrollIntoView(); }
  else if (b.id === "p-limpar") { Object.assign(F, { q:"", mes:"", obra:"", cat:"", loja:"" }); renderProcura(); renderLista(); }
  else if (b.id === "p-copy") { try { await navigator.clipboard.writeText(tsv()); toast("Tabela copiada: cole no Excel"); } catch (_) { toast("Não foi possível copiar"); } }
});
document.addEventListener("input", e => { const t = e.target; if (t.id === "p-q") { F.q = t.value; renderLista(); } });
document.addEventListener("change", e => {
  const t = e.target;
  if (t.id === "fat-file" && t.files?.[0]) { const fl = t.files[0]; t.value = ""; readInvoice(fl); }
  else if (t.id === "ocr-file" && t.files?.[0]) { const fl = t.files[0]; t.value = ""; readDesc(fl); }
  else if (t.dataset?.oi && FAT?.ocr) { FAT.ocr.itens[t.dataset.oi].on = t.checked; descFromOCR(FAT); const s = $("ocr-sum"); if (s) s.textContent = eur(sum(FAT.ocr.itens.filter(x => x.on && x.valor != null), x => x.valor)); }
  else if (t.id === "n-obra" || t.id === "v-obra") { const p = t.id[0], L = etL(t.value), s = $(p + "-etapa"); s.innerHTML = opts(L, "", "Sem etapa"); $(p + "-etapa-l").hidden = !L.length; if (FAT && p === "n") { FAT.obra = t.value; FAT.etapa = ""; } }
  else if (t.id?.startsWith("p-") && t.id !== "p-q") { F[t.id.slice(2)] = t.value; renderLista(); }
  else if (FAT && t.id?.startsWith("n-")) FAT[t.id.slice(2)] = t.type === "number" ? t.value : t.value; // keep what was typed if the page redraws
});
document.addEventListener("input", e => {
  const t = e.target; if (!FAT) return;
  if (t.id?.startsWith("n-")) { FAT[t.id.slice(2)] = t.value; if (t.id === "n-desc" && FAT.ocr?.estado === "ok") FAT.descManual = true; } // typed by hand: keep as is
  else if (t.dataset?.on && FAT.ocr) { FAT.ocr.itens[t.dataset.on].nome = t.value; descFromOCR(FAT); }
});
$("dlg-cam").addEventListener("close", () => { if (CAM) closeCam(); }); // Esc or back button also turns the camera off
addEventListener("hashchange", () => { if (/k=/.test(location.hash)) location.reload(); });

if (!K) { $("status").textContent = " "; document.querySelector("main").innerHTML = `<section class="card lock"><h2>Link necessário</h2><p>Abra esta página pelo seu link de responsável.</p></section>`; }
else { load(); setInterval(() => { if (document.visibilityState === "visible" && !FAT && !$("dlg-ver").open && !document.activeElement?.closest?.("input,textarea,select")) load(); }, 90000); }
})();
