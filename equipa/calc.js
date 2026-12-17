/* Shared pay rules for the team page and the finance page.
   makeCalc(C, {rate, combs}) reads C.config, C.equipa, C.plano, C.registos;
   rate(k) is a worker's daily rate, combs(k) their agreed jobs. */
window.makeCalc = (C, o) => {
  const pad = n => String(n).padStart(2, "0");
  const toN = s => { const [y,m,d] = s.split("-").map(Number); return Math.round(Date.UTC(y,m-1,d)/864e5); };
  const fromN = n => { const d = new Date(n*864e5); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}`; };
  const localDay = x => { const d = x ? new Date(x) : new Date(); return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`; };
  const today = () => localDay();
  const ym = s => s.slice(0, 7);
  const lastDay = k => { const [y,m] = k.split("-").map(Number); return `${k}-${pad(new Date(y,m,0).getDate())}`; };
  const reg = (d, k) => C.registos.find(r => r.date === d && r.key === k);
  const pres = r => Number(r?.presenca) || 0;
  const BONUS = () => { const b = Number(C.config.bonus); return Number.isFinite(b) && C.config.bonus !== "" && C.config.bonus != null ? b : 50; };
  const PCT = () => { const v = Number(C.config.pct); return v > 0 && v <= 100 ? v : 90; };
  function period(D){
    const A = C.config.inicio; if (!A) return null;
    const a = toN(A), k = Math.floor((toN(D) - a) / 14), s = a + 14*k;
    return { S:fromN(s), E:fromN(s+13), P:fromN(s+14), s, e:s+13 };
  }
  const acc = (key, from, to) => C.registos.filter(r => r.key === key && toN(r.date) >= from && toN(r.date) <= to).reduce((a, r) => a + pres(r), 0);
  const onTime = r => { const t = r?.criado || r?.alterado; return !!t && toN(localDay(t)) <= toN(r.date) + 1; };
  const isWork = d => { const [y,m,dd] = d.split("-").map(Number); return (C.config.sabado ? [1,2,3,4,5,6] : [1,2,3,4,5]).includes(new Date(y,m-1,dd).getDay()) && !C.plano[d]?.semObra; };
  const startOf = k => { const w = C.equipa.find(x => x.id === k); if (w?.inicio) return w.inicio; const f = C.registos.filter(r => r.key === k).map(r => r.date).sort()[0]; return f ? (C.config.inicio && C.config.inicio > f ? C.config.inicio : f) : "9999-12-31"; };
  function dayState(k, d){
    const r = reg(d, k), n = toN(d), t = toN(today()), st = startOf(k);
    if (r) return onTime(r) ? "ok" : "late";
    if (!isWork(d) || (st && n < toN(st)) || n > t) return "";
    return n + 1 >= t ? "pend" : "miss";
  }
  function bonusOf(k, m){
    const t = toN(today()), first = toN(m+"-01"), last = toN(lastDay(m)), st = startOf(k), s0 = Math.max(first, st ? toN(st) : first);
    const days = [];
    for (let n = s0; n <= last; n++) { const d = fromN(n), r = reg(d, k); if (isWork(d) || (r && pres(r) > 0)) days.push({d, n, r}); }
    const ok = [], bad = [], pend = []; let future = 0;
    days.forEach(x => { if (x.r && onTime(x.r)) ok.push(x); else if (x.n > t) future++; else if (x.n + 1 >= t) pend.push(x); else bad.push(x); });
    const den = days.length, soFar = den - future, over = t > last, need = PCT();
    const pct = soFar ? ok.length / soFar * 100 : 0, best = den ? (ok.length + pend.length + future) / den * 100 : 0;
    const state = !den ? "vazio" : over ? (ok.length / den * 100 >= need ? "ganho" : "perdido") : (best < need ? "perdido" : "curso");
    return { days, den, soFar, ok, bad, pend, future, pct, over, need, state, value: state === "ganho" ? BONUS() : 0 };
  }
  function money(k, p, upTo){
    const to = Math.min(upTo ?? p.e, p.e), d = acc(k, p.s, to), r = o.rate(k);
    const cb = o.combs(k).filter(c => c.estado === "concluido" && c.concluido && toN(c.concluido) >= p.s && toN(c.concluido) <= to);
    const cbv = cb.reduce((a, c) => a + (Number(c.valor) || 0), 0);
    let bm = null; for (let n = p.s; n <= p.e; n++) { const s = fromN(n); if (s === lastDay(ym(s))) { bm = ym(s); break; } }
    const b = bm && toN(lastDay(bm)) <= to ? bonusOf(k, bm) : null;
    const bv = b ? b.value : 0;
    return { d, r, dv: d*r, cb, cbv, bm, b, bv, total: d*r + cbv + bv };
  }
  return { pad, toN, fromN, localDay, today, ym, lastDay, reg, pres, BONUS, PCT, period, acc, onTime, isWork, startOf, dayState, bonusOf, money };
};
