// Cloudflare Worker da Olonan Barbearia.
// - /api/agendamentos  (GET ?data=AAAA-MM-DD | POST): guarda e consulta agendamentos no banco D1.
// - /api/admin/* (config, agendamentos GET | POST | DELETE ?id=): painel do barbeiro, exige usuário e senha.
// - qualquer outro endereço: entrega os arquivos do site (index.html, style.css, app.js, logo.png).

// Mantenha igual ao CONFIG de app.js
const SERVICOS = {
  "cabelo": { nome: "Cabelo", min: 30 },
  "barba": { nome: "Barba", min: 30 },
  "cabelo-barba": { nome: "Cabelo + barba", min: 50 },
  "cabelo-barba-sobr": { nome: "Cabelo + barba + sobrancelha", min: 60 },
  "selagem": { nome: "Selagem", min: 60 },
  "sobrancelha": { nome: "Sobrancelha", min: 10 },
  "acabamento": { nome: "Acabamento do cabelo", min: 30 },
  "depilacao-nasal": { nome: "Depilação nasal", min: 20 },
  "depilacao-auricular": { nome: "Depilação auricular", min: 20 },
  "cabelo-selagem": { nome: "Corte de cabelo + selagem", min: 90 },
  "cabelo-barba-selagem": { nome: "Corte de cabelo + barba + selagem", min: 110 },
  "pigmentacao-cabelo": { nome: "Pigmentação de cabelo", min: 30 },
  "pigmentacao-barba": { nome: "Pigmentação de barba", min: 30 },
  "platinado-luzes": { nome: "Platinado / luzes", min: 60 },
  "botox-capilar": { nome: "Botox capilar", min: 30 },
  "barba-acabamento": { nome: "Barba + acabamento do cabelo", min: 30 },
  "hidratacao-capilar": { nome: "Hidratação capilar", min: 25 }
};

// Expediente por dia da semana (0 = domingo ... 6 = sábado). Dia sem linha = fechado.
const EXPEDIENTE = {
  1: { abre: "09:00", fecha: "19:00" },
  2: { abre: "09:00", fecha: "19:00" },
  3: { abre: "09:00", fecha: "19:00" },
  4: { abre: "09:00", fecha: "19:30" },
  5: { abre: "09:00", fecha: "19:30" },
  6: { abre: "08:00", fecha: "15:30" }
};

const json = (dados, status = 200) =>
  new Response(JSON.stringify(dados), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
  });

const paraHHMM = (min) => String(Math.floor(min / 60)).padStart(2, "0") + ":" + String(min % 60).padStart(2, "0");
const paraMin = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };

async function listar(request, env) {
  const data = new URL(request.url).searchParams.get("data");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data || "")) return json({ erro: "Data inválida." }, 400);

  const { results } = await env.DB
    .prepare("SELECT hora, duracao FROM agendamentos WHERE data = ?")
    .bind(data)
    .all();
  return json(results);
}

async function criar(request, env) {
  let corpo;
  try { corpo = await request.json(); } catch { return json({ erro: "Requisição inválida." }, 400); }

  const nome = String(corpo.nome || "").trim().slice(0, 80);
  const telefone = String(corpo.telefone || "").replace(/\D/g, "").slice(0, 13);
  // aceita "servicos": [ids] (até 3) ou "servico": id
  const ids = [...new Set(Array.isArray(corpo.servicos) ? corpo.servicos : [corpo.servico])].slice(0, 3);
  const lista = ids.map((i) => SERVICOS[i]);
  const servico = lista.length && lista.every(Boolean)
    ? { nome: lista.map((x) => x.nome).join(" + "), min: lista.reduce((t, x) => t + x.min, 0) }
    : null;
  const { data, hora } = corpo;

  if (nome.length < 2) return json({ erro: "Nome inválido." }, 400);
  if (telefone.length < 10) return json({ erro: "Telefone inválido." }, 400);
  if (!servico) return json({ erro: "Serviço inválido." }, 400);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data || "") || !/^\d{2}:\d{2}$/.test(hora || "")) {
    return json({ erro: "Data ou hora inválida." }, 400);
  }

  const [a, m, d] = data.split("-").map(Number);
  const exp = EXPEDIENTE[new Date(a, m - 1, d).getDay()];
  if (!exp) return json({ erro: "A barbearia não atende nesse dia." }, 400);

  const ini = paraMin(hora);
  const fim = ini + servico.min;
  if (ini < paraMin(exp.abre) || fim > paraMin(exp.fecha)) {
    return json({ erro: "Horário fora do expediente." }, 400);
  }

  // confere conflito com agendamentos já existentes no dia
  const { results } = await env.DB
    .prepare("SELECT hora, duracao FROM agendamentos WHERE data = ?")
    .bind(data)
    .all();
  const conflito = results.some((o) => {
    const oi = paraMin(o.hora);
    return ini < oi + o.duracao && fim > oi;
  });
  if (conflito) return json({ erro: "Horário indisponível." }, 409);

  await env.DB
    .prepare("INSERT INTO agendamentos (nome, telefone, servico, data, hora, duracao) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(nome, telefone, servico.nome, data, hora, servico.min)
    .run();

  return json({ ok: true }, 201);
}

// ---------- painel do barbeiro (login com usuário e senha) ----------
// Os dados de acesso ficam guardados na Cloudflare (não no código nem no GitHub):
//   ADMIN_SENHA   (obrigatório)  a senha
//   ADMIN_USUARIO (opcional)     o usuário; se não existir, o usuário é "olonan"
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function lerCredencial(request) {
  const cab = request.headers.get("Authorization") || "";
  if (!cab.startsWith("Basic ")) return { usuario: "", senha: "" };
  try {
    const bin = atob(cab.slice(6).trim());
    const texto = decoder.decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    const i = texto.indexOf(":");
    return i < 0 ? { usuario: "", senha: "" } : { usuario: texto.slice(0, i), senha: texto.slice(i + 1) };
  } catch {
    return { usuario: "", senha: "" };
  }
}

// compara dois textos pelos "resumos", sem parar no primeiro caractere diferente
async function iguais(a, b) {
  const [x, y] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(a)),
    crypto.subtle.digest("SHA-256", encoder.encode(b))
  ]).then((r) => r.map((d) => new Uint8Array(d)));
  let dif = 0;
  for (let i = 0; i < x.length; i++) dif |= x[i] ^ y[i];
  return dif === 0;
}

async function autorizar(request, env) {
  if (!env.ADMIN_SENHA) return json({ erro: "O painel ainda não foi ativado: falta definir a senha (ADMIN_SENHA) na Cloudflare." }, 503);
  const { usuario, senha } = lerCredencial(request);
  const usuarioCerto = (env.ADMIN_USUARIO || "olonan").trim().toLowerCase();
  const okUsuario = await iguais(usuario.trim().toLowerCase(), usuarioCerto);
  const okSenha = await iguais(senha, env.ADMIN_SENHA);
  if (!(okUsuario && okSenha)) {
    await new Promise((r) => setTimeout(r, 600)); // atrapalha tentativas em série
    return json({ erro: "Usuário ou senha incorretos." }, 401);
  }
  return null;
}

async function listarAdmin(request, env) {
  const params = new URL(request.url).searchParams;
  const de = params.get("de"), ate = params.get("ate");
  const dataOk = (t) => /^\d{4}-\d{2}-\d{2}$/.test(t || "");
  if (!dataOk(de) || (ate && !dataOk(ate))) return json({ erro: "Data inválida." }, 400);
  const consulta = ate
    ? env.DB.prepare("SELECT id, nome, telefone, servico, data, hora, duracao FROM agendamentos WHERE data >= ? AND data <= ? ORDER BY data, hora LIMIT 1000").bind(de, ate)
    : env.DB.prepare("SELECT id, nome, telefone, servico, data, hora, duracao FROM agendamentos WHERE data >= ? ORDER BY data, hora LIMIT 1000").bind(de);
  const { results } = await consulta.all();
  return json(results);
}

// Fechar a agenda: guarda como um "agendamento" especial (servico "__FECHADO__"),
// assim o site já trata como horário ocupado, sem mudar o banco.
async function fecharAgenda(request, env) {
  let c;
  try { c = await request.json(); } catch { return json({ erro: "Requisição inválida." }, 400); }
  const dataOk = (t) => /^\d{4}-\d{2}-\d{2}$/.test(t || "");
  const horaOk = (t) => /^\d{2}:\d{2}$/.test(t || "");
  if (!dataOk(c.data) || (c.ate && !dataOk(c.ate)) || (c.inicio && !horaOk(c.inicio)) || (c.fim && !horaOk(c.fim))) {
    return json({ erro: "Data ou hora inválida." }, 400);
  }
  const ate = c.ate || c.data;
  if (ate < c.data) return json({ erro: "A data final vem antes da inicial." }, 400);
  const motivo = String(c.motivo || "").trim().slice(0, 60) || "Agenda fechada";

  const [a, m, d] = c.data.split("-").map(Number);
  const dias = [];
  for (let i = 0; i < 90; i++) {
    const dt = new Date(a, m - 1, d + i);
    const di = dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0") + "-" + String(dt.getDate()).padStart(2, "0");
    if (di > ate) break;
    if (EXPEDIENTE[dt.getDay()]) dias.push({ di, exp: EXPEDIENTE[dt.getDay()] });
  }
  if (!dias.length) return json({ erro: "Nenhum dia de atendimento nesse período." }, 400);

  // monta os bloqueios e confere se já existe cliente marcado no meio
  const novos = [], conflitos = [];
  for (const { di, exp } of dias) {
    const ini = c.inicio ? Math.max(paraMin(c.inicio), paraMin(exp.abre)) : paraMin(exp.abre);
    const fim = c.fim ? Math.min(paraMin(c.fim), paraMin(exp.fecha)) : paraMin(exp.fecha);
    if (fim <= ini) continue;
    const { results } = await env.DB.prepare("SELECT hora, duracao, servico FROM agendamentos WHERE data = ?").bind(di).all();
    const clientes = results.filter((o) => o.servico !== "__FECHADO__" && ini < paraMin(o.hora) + o.duracao && fim > paraMin(o.hora));
    if (clientes.length) { conflitos.push(di); continue; }
    // pedaços ainda livres (já fechados antes não duplicam)
    const fechados = results.filter((o) => o.servico === "__FECHADO__").map((o) => [paraMin(o.hora), paraMin(o.hora) + o.duracao]).sort((x, y) => x[0] - y[0]);
    let cur = ini;
    for (const [fi, ff] of fechados) {
      if (ff <= cur || fi >= fim) continue;
      if (fi > cur) novos.push({ di, ini: cur, fim: fi });
      cur = Math.max(cur, ff);
    }
    if (cur < fim) novos.push({ di, ini: cur, fim });
  }
  if (conflitos.length) {
    return json({ erro: "Já há cliente marcado em: " + conflitos.map((x) => x.split("-").reverse().slice(0, 2).join("/")).join(", ") + ". Cancele esses horários antes de fechar." }, 409);
  }
  for (const n of novos) {
    await env.DB
      .prepare("INSERT INTO agendamentos (nome, telefone, servico, data, hora, duracao) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(motivo, "0000000000", "__FECHADO__", n.di, paraHHMM(n.ini), n.fim - n.ini)
      .run();
  }
  return json({ ok: true, criados: novos.length }, 201);
}

async function cancelarAdmin(request, env) {
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return json({ erro: "Agendamento inválido." }, 400);
  const r = await env.DB.prepare("DELETE FROM agendamentos WHERE id = ?").bind(id).run();
  if (r.meta && r.meta.changes === 0) return json({ erro: "Esse agendamento não existe mais (talvez já tenha sido cancelado)." }, 404);
  return json({ ok: true });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/admin/")) {
      const negado = await autorizar(request, env);
      if (negado) return negado;

      // serviços e horário de funcionamento (para o painel não repetir esses dados)
      if (url.pathname === "/api/admin/config" && request.method === "GET") {
        return json({
          servicos: Object.entries(SERVICOS).map(([id, sv]) => ({ id, nome: sv.nome, min: sv.min })),
          expediente: EXPEDIENTE
        });
      }

      if (url.pathname === "/api/admin/agendamentos") {
        if (!env.DB) return json({ erro: "Banco de dados não configurado." }, 500);
        try {
          if (request.method === "GET") return await listarAdmin(request, env);
          if (request.method === "POST") return await criar(request, env); // barbeiro marca para o cliente (mesmas regras do site)
          if (request.method === "DELETE") return await cancelarAdmin(request, env);
          return json({ erro: "Método não permitido." }, 405);
        } catch (e) {
          return json({ erro: "Erro no servidor." }, 500);
        }
      }
      if (url.pathname === "/api/admin/fechar" && request.method === "POST") {
        if (!env.DB) return json({ erro: "Banco de dados não configurado." }, 500);
        try { return await fecharAgenda(request, env); } catch (e) { return json({ erro: "Erro no servidor." }, 500); }
      }
      return json({ erro: "Não encontrado." }, 404);
    }

    if (url.pathname === "/api/agendamentos") {
      if (!env.DB) return json({ erro: "Banco de dados não configurado." }, 500);
      try {
        if (request.method === "GET") return await listar(request, env);
        if (request.method === "POST") return await criar(request, env);
        return json({ erro: "Método não permitido." }, 405);
      } catch (e) {
        return json({ erro: "Erro no servidor." }, 500);
      }
    }

    // site (arquivos de public/)
    return env.ASSETS.fetch(request);
  }
};
