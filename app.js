// =====================================================
// CONFIGURAÇÃO: dados da Olonan Barbearia
// =====================================================
const CONFIG = {
  nome: "Olonan Barbearia",
  whatsapp: "5534984099223",          // DDI + DDD + número, só dígitos
  telefoneExibicao: "(34) 98409-9223",
  intervaloMin: 30,                   // de quanto em quanto tempo aparecem horários
  // expediente por dia da semana: 0 = domingo, 1 = segunda ... 6 = sábado. Dia sem linha = fechado.
  expediente: {
    2: { abre: "08:00", fecha: "19:00" },
    3: { abre: "08:00", fecha: "19:00" },
    4: { abre: "08:00", fecha: "19:00" },
    5: { abre: "08:00", fecha: "19:00" },
    6: { abre: "08:00", fecha: "15:00" }
  },
  textoHorario: ["Terça a sexta, das 08:00 às 19:00", "Sábado, das 08:00 às 15:00"],
  diasAFrente: 30,                    // até quantos dias à frente aceita agendar
  // min = tempo reservado na agenda. aPartir = preço inicial (varia conforme o serviço)
  servicos: [
    { id: "cabelo",                nome: "Cabelo",                              preco: 50,  min: 30 },
    { id: "barba",                 nome: "Barba",                               preco: 45,  min: 30 },
    { id: "cabelo-barba",          nome: "Cabelo + barba",                      preco: 85,  min: 60 },
    { id: "cabelo-barba-sobr",     nome: "Cabelo + barba + sobrancelha",        preco: 90,  min: 60 },
    { id: "selagem",               nome: "Selagem",                             preco: 100, min: 90,  aPartir: true },
    { id: "sobrancelha",           nome: "Sobrancelha",                         preco: 20,  min: 30 },
    { id: "acabamento",            nome: "Acabamento do cabelo",                preco: 20,  min: 30 },
    { id: "depilacao-nasal",       nome: "Depilação nasal",                     preco: 25,  min: 30 },
    { id: "depilacao-auricular",   nome: "Depilação auricular",                 preco: 20,  min: 30 },
    { id: "cabelo-selagem",        nome: "Corte de cabelo + selagem",           preco: 140, min: 120, aPartir: true },
    { id: "cabelo-barba-selagem",  nome: "Corte de cabelo + barba + selagem",   preco: 185, min: 150, aPartir: true },
    { id: "pigmentacao-cabelo",    nome: "Pigmentação de cabelo",               preco: 30,  min: 30 },
    { id: "pigmentacao-barba",     nome: "Pigmentação de barba",                preco: 35,  min: 30 }
  ]
};
// Importante: se mudar serviços, duração ou horários aqui, mude também em functions/api/agendamentos.js

const NOMES_DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const $ = (id) => document.getElementById(id);

const estado = { horaEscolhida: null, ocupados: [] };

// ---------- utilidades ----------
const paraMin = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
const paraHHMM = (min) => String(Math.floor(min / 60)).padStart(2, "0") + ":" + String(min % 60).padStart(2, "0");
const dinheiro = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const servicoAtual = () => CONFIG.servicos.find((s) => s.id === $("servico").value);
const dataLocal = (isoStr) => { const [a, m, d] = isoStr.split("-").map(Number); return new Date(a, m - 1, d); };
const formatarData = (isoStr) => {
  const d = dataLocal(isoStr);
  return NOMES_DIAS[d.getDay()] + ", " + d.toLocaleDateString("pt-BR");
};
const textoPreco = (s) => (s.aPartir ? "a partir de " : "") + dinheiro(s.preco);
const textoDuracao = (min) => {
  const h = Math.floor(min / 60), m = min % 60;
  if (!h) return min + " min";
  return h + "h" + (m ? String(m).padStart(2, "0") : "");
};

// ---------- armazenamento: servidor (D1) com fallback local para demonstração ----------
const LS_KEY = "olonan_agendamentos";
const lerLocal = () => { try { return JSON.parse(localStorage.getItem(LS_KEY)) || []; } catch { return []; } };
const gravarLocal = (lista) => { try { localStorage.setItem(LS_KEY, JSON.stringify(lista)); } catch {} };

const ehJson = (r) => (r.headers.get("content-type") || "").includes("json");
const ERRO_SERVIDOR = "Não conseguimos reservar agora. Tente de novo em instantes ou chame a barbearia no WhatsApp.";

// Devolve a lista de horários ocupados, ou null se o servidor existe mas falhou.
// Modo demonstração (arquivo aberto no computador ou hospedagem sem servidor): usa só este navegador.
async function buscarOcupados(data) {
  if (location.protocol !== "file:") {
    try {
      const r = await fetch("/api/agendamentos?data=" + data);
      if (r.ok && ehJson(r)) return await r.json();
      if (r.status >= 500) return null;
    } catch { return null; }
  }
  return lerLocal().filter((a) => a.data === data).map((a) => ({ hora: a.hora, duracao: a.duracao }));
}

async function salvarAgendamento(dados) {
  if (location.protocol !== "file:") {
    try {
      const r = await fetch("/api/agendamentos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(dados)
      });
      if (r.status === 409) return { ok: false, erro: "Esse horário acabou de ser ocupado. Escolha outro." };
      if (r.status === 400 && ehJson(r)) { const j = await r.json(); return { ok: false, erro: j.erro || "Dados inválidos." }; }
      if (r.ok && ehJson(r)) return { ok: true };
      if (r.status >= 500) return { ok: false, erro: ERRO_SERVIDOR };
    } catch { return { ok: false, erro: ERRO_SERVIDOR }; }
  }
  // modo demonstração (sem servidor): guarda só neste navegador
  const lista = lerLocal();
  lista.push({ ...dados, duracao: servicoAtual().min });
  gravarLocal(lista);
  return { ok: true, local: true };
}

// ---------- tela ----------
function montarPagina() {
  $("rodape-horario").innerHTML = CONFIG.textoHorario.join("<br>");
  $("rodape-telefone").textContent = "WhatsApp " + CONFIG.telefoneExibicao;
  $("rodape-telefone").href = "https://wa.me/" + CONFIG.whatsapp;

  $("lista-servicos").innerHTML = CONFIG.servicos.map((s, i) =>
    `<li class="revelar" style="--d:${(i % 5) * 60}ms" data-id="${s.id}" tabindex="0" role="button" aria-label="Agendar ${s.nome}">` +
    `<span class="nome">${s.nome}<span class="tempo">${textoDuracao(s.min)}</span></span>` +
    `<span class="preco">${s.aPartir ? '<span class="a-partir">a partir de</span>' : ""}${dinheiro(s.preco)}</span></li>`
  ).join("");

  $("servico").innerHTML = CONFIG.servicos.map((s) =>
    `<option value="${s.id}">${s.nome} · ${textoPreco(s)} · ${textoDuracao(s.min)}</option>`
  ).join("");

  const hoje = new Date();
  const limite = new Date(); limite.setDate(hoje.getDate() + CONFIG.diasAFrente);
  $("data").min = iso(hoje);
  $("data").max = iso(limite);
}

async function atualizarHorarios() {
  const data = $("data").value;
  const caixa = $("horarios");
  estado.horaEscolhida = null;
  $("aviso-dia").hidden = true;

  if (!data) { caixa.innerHTML = '<p class="aviso">Escolha o dia para ver os horários.</p>'; return; }

  const dia = dataLocal(data).getDay();
  const exp = CONFIG.expediente[dia];
  if (!exp) {
    caixa.innerHTML = "";
    $("aviso-dia").textContent = "Fechado em " + NOMES_DIAS[dia] + ". Atendemos " + CONFIG.textoHorario.join(" e ").toLowerCase() + ".";
    $("aviso-dia").hidden = false;
    return;
  }

  caixa.innerHTML = '<p class="aviso">Carregando horários...</p>';
  const ocupados = await buscarOcupados(data);
  if (ocupados === null) {
    caixa.innerHTML = '<p class="aviso">Não conseguimos carregar os horários agora. Tente de novo em instantes.</p>';
    return;
  }
  estado.ocupados = ocupados;

  const dur = servicoAtual().min;
  const agora = new Date();
  const ehHoje = data === iso(agora);
  const minutosAgora = agora.getHours() * 60 + agora.getMinutes();

  const botoes = [];
  for (let t = paraMin(exp.abre); t + dur <= paraMin(exp.fecha); t += CONFIG.intervaloMin) {
    const passou = ehHoje && t <= minutosAgora + 15;
    const choca = estado.ocupados.some((o) => {
      const ini = paraMin(o.hora), fim = ini + o.duracao;
      return t < fim && t + dur > ini;
    });
    const livre = !passou && !choca;
    botoes.push(`<button type="button" class="hora" style="--i:${botoes.length}" data-hora="${paraHHMM(t)}" ${livre ? "" : "disabled"}>${paraHHMM(t)}</button>`);
  }
  caixa.innerHTML = botoes.length ? botoes.join("") : '<p class="aviso">Sem horários para esse serviço neste dia.</p>';
  if (!caixa.querySelector(".hora:not(:disabled)") && botoes.length) {
    $("aviso-dia").textContent = "Todos os horários deste dia estão ocupados. Tente outro dia.";
    $("aviso-dia").hidden = false;
  }
}

function mostrarErro(msg) {
  $("erro").textContent = msg;
  $("erro").hidden = !msg;
}

function mascararTelefone(v) {
  const n = v.replace(/\D/g, "").slice(0, 11);
  if (n.length <= 2) return n;
  if (n.length <= 6) return "(" + n.slice(0, 2) + ") " + n.slice(2);
  if (n.length <= 10) return "(" + n.slice(0, 2) + ") " + n.slice(2, 6) + "-" + n.slice(6);
  return "(" + n.slice(0, 2) + ") " + n.slice(2, 7) + "-" + n.slice(7);
}

async function enviar(e) {
  e.preventDefault();
  mostrarErro("");
  const nome = $("nome").value.trim();
  const telefone = $("telefone").value.trim();
  const data = $("data").value;
  const serv = servicoAtual();

  if (!data) return mostrarErro("Escolha o dia.");
  if (!estado.horaEscolhida) return mostrarErro("Escolha um horário.");
  if (nome.length < 2) return mostrarErro("Digite seu nome.");
  if (telefone.replace(/\D/g, "").length < 10) return mostrarErro("Digite um WhatsApp válido, com DDD.");

  $("enviar").disabled = true;
  $("enviar").textContent = "Reservando...";
  const res = await salvarAgendamento({ nome, telefone, servico: serv.id, data, hora: estado.horaEscolhida });
  $("enviar").disabled = false;
  $("enviar").textContent = "Confirmar agendamento";

  if (!res.ok) { mostrarErro(res.erro); atualizarHorarios(); return; }

  const resumo = `${serv.nome} — ${formatarData(data)} às ${estado.horaEscolhida}`;
  $("resumo").textContent = resumo + " (" + textoPreco(serv) + ")";
  const msg = `Olá! Sou ${nome} e agendei na Olonan: ${resumo}.`;
  const linkWhats = "https://wa.me/" + CONFIG.whatsapp + "?text=" + encodeURIComponent(msg);
  $("link-whatsapp").href = linkWhats;
  $("form").hidden = true;
  $("sucesso").hidden = false;
  $("sucesso").scrollIntoView({ behavior: "smooth", block: "center" });

  // abre o WhatsApp sozinho, já com a mensagem pronta (o botão fica como reserva)
  clearTimeout(estado.timerWhats);
  estado.timerWhats = setTimeout(() => { window.location.href = linkWhats; }, 1200);
}

function novoAgendamento() {
  clearTimeout(estado.timerWhats);
  $("form").reset();
  atualizarResumoVivo();
  $("form").hidden = false;
  $("sucesso").hidden = true;
  estado.horaEscolhida = null;
  $("horarios").innerHTML = '<p class="aviso">Escolha o dia para ver os horários.</p>';
}

// ---------- eventos ----------
$("horarios").addEventListener("click", (e) => {
  const b = e.target.closest(".hora");
  if (!b || b.disabled) return;
  document.querySelectorAll(".hora.ativo").forEach((x) => x.classList.remove("ativo"));
  b.classList.add("ativo");
  estado.horaEscolhida = b.dataset.hora;
  mostrarErro("");
  atualizarResumoVivo();
});
$("servico").addEventListener("change", () => atualizarHorarios().then(atualizarResumoVivo));
$("data").addEventListener("change", () => atualizarHorarios().then(atualizarResumoVivo));
$("telefone").addEventListener("input", (e) => { e.target.value = mascararTelefone(e.target.value); });
$("form").addEventListener("submit", enviar);
$("novo").addEventListener("click", novoAgendamento);

// ---------- dinâmica da página ----------
// linha com o resumo do que o cliente já escolheu
function atualizarResumoVivo() {
  const s = servicoAtual(), data = $("data").value;
  const partes = [s.nome];
  if (data) partes.push(formatarData(data));
  if (estado.horaEscolhida) partes.push("às " + estado.horaEscolhida);
  partes.push(textoPreco(s));
  $("resumo-vivo").textContent = partes.join(" · ");
}

// tocar num serviço da lista já escolhe ele no formulário e desce até lá
function escolherServico(id) {
  const sel = $("servico");
  sel.value = id;
  sel.dispatchEvent(new Event("change"));
  $("agendar").scrollIntoView({ behavior: "smooth", block: "start" });
  sel.classList.remove("destaque"); void sel.offsetWidth; sel.classList.add("destaque");
}
$("lista-servicos").addEventListener("click", (e) => {
  const li = e.target.closest("li[data-id]");
  if (li) escolherServico(li.dataset.id);
});
$("lista-servicos").addEventListener("keydown", (e) => {
  const li = e.target.closest("li[data-id]");
  if (li && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); escolherServico(li.dataset.id); }
});

// topo: barra cheia no início, pílula pequena no canto quando rola
const topo = $("topo");
const aoRolar = () => topo.classList.toggle("compacto", window.scrollY > 60);
window.addEventListener("scroll", aoRolar, { passive: true });

// elementos aparecem com animação quando entram na tela
function iniciarRevelar() {
  const alvos = document.querySelectorAll(".revelar");
  if (!("IntersectionObserver" in window)) { alvos.forEach((a) => a.classList.add("visivel")); return; }
  const obs = new IntersectionObserver((itens) => {
    itens.forEach((i) => { if (i.isIntersecting) { i.target.classList.add("visivel"); obs.unobserve(i.target); } });
  }, { threshold: 0.12 });
  alvos.forEach((a) => obs.observe(a));
}

montarPagina();
atualizarResumoVivo();
iniciarRevelar();
aoRolar();
