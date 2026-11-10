// Cloudflare Worker da Olonan Barbearia.
// - /api/agendamentos  (GET ?data=AAAA-MM-DD | POST): guarda e consulta agendamentos no banco D1.
// - qualquer outro endereço: entrega os arquivos do site (index.html, style.css, app.js, logo.png).

// Mantenha igual ao CONFIG de app.js
const SERVICOS = {
  "cabelo": { nome: "Cabelo", min: 30 },
  "barba": { nome: "Barba", min: 30 },
  "cabelo-barba": { nome: "Cabelo + barba", min: 60 },
  "cabelo-barba-sobr": { nome: "Cabelo + barba + sobrancelha", min: 60 },
  "selagem": { nome: "Selagem", min: 90 },
  "sobrancelha": { nome: "Sobrancelha", min: 30 },
  "acabamento": { nome: "Acabamento do cabelo", min: 30 },
  "depilacao-nasal": { nome: "Depilação nasal", min: 30 },
  "depilacao-auricular": { nome: "Depilação auricular", min: 30 },
  "cabelo-selagem": { nome: "Corte de cabelo + selagem", min: 120 },
  "cabelo-barba-selagem": { nome: "Corte de cabelo + barba + selagem", min: 150 },
  "pigmentacao-cabelo": { nome: "Pigmentação de cabelo", min: 30 },
  "pigmentacao-barba": { nome: "Pigmentação de barba", min: 30 }
};

// Expediente por dia da semana (0 = domingo ... 6 = sábado). Dia sem linha = fechado.
const EXPEDIENTE = {
  2: { abre: "08:00", fecha: "19:00" },
  3: { abre: "08:00", fecha: "19:00" },
  4: { abre: "08:00", fecha: "19:00" },
  5: { abre: "08:00", fecha: "19:00" },
  6: { abre: "08:00", fecha: "15:00" }
};

const json = (dados, status = 200) =>
  new Response(JSON.stringify(dados), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }
  });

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
  const servico = SERVICOS[corpo.servico];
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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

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
