// POST: store one photo (JPEG, already shrunk in the browser). GET: show a photo to someone allowed to see it.
import crypto from "node:crypto";
import { who, putFile, getFile, send, ID, DATE } from "./_lib.js";


export default async function handler(req, res) {
  try { return await run(req, res); }
  catch (e) { console.error(e); return send(res, 500, { erro: "O servidor teve um problema com a foto. Tente outra vez." }); }
}

async function run(req, res) {
  const q = req.query || {};
  const me = who(q);
  if (!me) return send(res, 401, { erro: "Link inválido." });

  if (req.method === "GET") {
    const p = String(q.p || "");
    if (!/^fotos\/[a-z0-9-]+\/[\w.-]+\.jpg$/.test(p) || (!me.admin && !p.startsWith(`fotos/${me.key}/`))) return send(res, 403, { erro: "Sem permissão." });
    const f = await getFile(p);
    if (!f) return send(res, 404, { erro: "Foto não encontrada." });
    res.statusCode = 200; res.setHeader("Content-Type", f.type); res.setHeader("Cache-Control", "private, max-age=31536000, immutable");
    return res.end(f.buf);
  }
  if (req.method !== "POST") return send(res, 405, { erro: "Método não permitido" });

  const key = me.admin ? q.key : me.key;
  if (!ID.test(key || "")) return send(res, 400, { erro: "Trabalhador desconhecido." });
  const date = DATE.test(q.date || "") ? q.date : new Date().toISOString().slice(0, 10);
  const chunks = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > 4_200_000) return send(res, 413, { erro: "Foto demasiado grande." }); chunks.push(c); }
  const buf = Buffer.concat(chunks);
  if (buf.length < 100 || buf[0] !== 0xff || buf[1] !== 0xd8) return send(res, 400, { erro: "A foto tem de ser uma imagem." });
  const id = `fotos/${key}/${date}-${crypto.randomBytes(6).toString("hex")}.jpg`;
  await putFile(id, buf, "image/jpeg");
  return send(res, 200, { ok: true, id });
}
