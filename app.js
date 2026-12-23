// =====================================================
// CONFIGURAÇÃO: dados da Olonan Barbearia
// =====================================================
const CONFIG = {
  nome: "Olonan Barbearia",
  whatsapp: "5534984099223",          // DDI + DDD + número, só dígitos
  telefoneExibicao: "(34) 98409-9223",
  instagram: { usuario: "joycsantanna_", url: "https://www.instagram.com/joycsantanna_/" },
  endereco: "Rua Goiás 1395, Vila Santa Maria - Galeria Dom Center - Sala 03",                       // preencha (ex.: "Rua X, 123 - Bairro, Cidade") para mostrar a seção "Onde estamos"
  intervaloMin: 30,                   // de quanto em quanto tempo aparecem horários
  // expediente por dia da semana: 0 = domingo, 1 = segunda ... 6 = sábado. Dia sem linha = fechado.
  expediente: {
    1: { abre: "09:00", fecha: "19:00" },
    2: { abre: "09:00", fecha: "19:00" },
    3: { abre: "09:00", fecha: "19:00" },
    4: { abre: "09:00", fecha: "19:30" },
    5: { abre: "09:00", fecha: "19:30" },
    6: { abre: "08:00", fecha: "15:30" }
  },
  textoHorario: ["Segunda a quarta, das 09:00 às 19:00", "Quinta e sexta, das 09:00 às 19:30", "Sábado, das 08:00 às 15:30"],
  diasAFrente: 30,                    // até quantos dias à frente aceita agendar
  // min = tempo reservado na agenda. aPartir = preço inicial (varia conforme o serviço)
  servicos: [
    { id: "cabelo",                nome: "Cabelo",                              preco: 50,  min: 30 },
    { id: "barba",                 nome: "Barba",                               preco: 45,  min: 30 },
    { id: "cabelo-barba",          nome: "Cabelo + barba",                      preco: 85,  min: 50 },
    { id: "cabelo-barba-sobr",     nome: "Cabelo + barba + sobrancelha",        preco: 90,  min: 60 },
    { id: "selagem",               nome: "Selagem",                             preco: 100, min: 60,  aPartir: true },
    { id: "sobrancelha",           nome: "Sobrancelha",                         preco: 20,  min: 10 },
    { id: "acabamento",            nome: "Acabamento do cabelo",                preco: 20,  min: 30 },
    { id: "depilacao-nasal",       nome: "Depilação nasal",                     preco: 25,  min: 20 },
    { id: "depilacao-auricular",   nome: "Depilação auricular",                 preco: 20,  min: 20 },
    { id: "cabelo-selagem",        nome: "Corte de cabelo + selagem",           preco: 140, min: 90, aPartir: true },
    { id: "cabelo-barba-selagem",  nome: "Corte de cabelo + barba + selagem",   preco: 185, min: 110, aPartir: true },
    { id: "pigmentacao-cabelo",    nome: "Pigmentação de cabelo",               preco: 30,  min: 30 },
    { id: "pigmentacao-barba",     nome: "Pigmentação de barba",                preco: 35,  min: 30 },
    { id: "platinado-luzes",       nome: "Platinado / luzes",                   preco: 200, min: 60,  aPartir: true },
    { id: "botox-capilar",         nome: "Botox capilar",                       preco: 70,  min: 30,  aPartir: true },
    { id: "barba-acabamento",      nome: "Barba + acabamento do cabelo",        preco: 60,  min: 30 },
    { id: "hidratacao-capilar",    nome: "Hidratação capilar",                  preco: 30,  min: 25 }
  ]
};
// Importante: se mudar serviços, duração ou horários aqui, mude também em worker.js

const NOMES_DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const $ = (id) => document.getElementById(id);

const estado = { horaEscolhida: null, ocupados: [] };

// ---------- utilidades ----------
const paraMin = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
const paraHHMM = (min) => String(Math.floor(min / 60)).padStart(2, "0") + ":" + String(min % 60).padStart(2, "0");
const dinheiro = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
// junta o 1º, 2º e 3º serviço (sem repetir) num só: soma tempo e preço
const servicosEscolhidos = () => {
  const ids = [...new Set(["servico", "servico2", "servico3"].map((i) => $(i).value).filter(Boolean))];
  return ids.map((id) => CONFIG.servicos.find((s) => s.id === id)).filter(Boolean);
};
const servicoAtual = () => {
  const l = servicosEscolhidos();
  if (l.length === 1) return l[0];
  return {
    id: l.map((s) => s.id).join(","), ids: l.map((s) => s.id),
    nome: l.map((s) => s.nome).join(" + "),
    min: l.reduce((t, s) => t + s.min, 0),
    preco: l.reduce((t, s) => t + s.preco, 0),
    aPartir: l.some((s) => s.aPartir),
  };
};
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

  const ig = CONFIG.instagram;
  $("ig-link").href = ig.url;
  $("ig-usuario").textContent = "@" + ig.usuario;
  $("rodape-ig").href = ig.url;
  $("rodape-ig").textContent = "Instagram @" + ig.usuario;

  $("lista-servicos").innerHTML = CONFIG.servicos.map((s, i) =>
    `<li class="revelar" style="--d:${(i % 5) * 60}ms" data-id="${s.id}" tabindex="0" role="button" aria-label="Agendar ${s.nome}">` +
    `<span class="nome">${s.nome}<span class="tempo">${textoDuracao(s.min)}</span></span>` +
    `<span class="preco">${s.aPartir ? '<span class="a-partir">a partir de</span>' : ""}${dinheiro(s.preco)}</span></li>`
  ).join("");

  $("servico").innerHTML = CONFIG.servicos.map((s) =>
    `<option value="${s.id}">${s.nome} · ${textoPreco(s)} · ${textoDuracao(s.min)}</option>`
  ).join("");
  const opcoesExtra = (rot) => `<option value="">${rot}</option>` + CONFIG.servicos.map((s) =>
    `<option value="${s.id}">${s.nome} · ${textoPreco(s)} · ${textoDuracao(s.min)}</option>`).join("");
  $("servico2").innerHTML = opcoesExtra("+ Adicionar 2º serviço (opcional)");
  $("servico3").innerHTML = opcoesExtra("+ Adicionar 3º serviço (opcional)");

  const hoje = new Date();
  const limite = new Date(); limite.setDate(hoje.getDate() + CONFIG.diasAFrente);
  $("data").min = iso(hoje);
  $("data").max = iso(limite);
}

// Gera os horários de um dia para um serviço de `dur` minutos; livre = ainda não passou e não choca com agendamentos.
function gerarSlots(data, dur, ocupados) {
  const exp = CONFIG.expediente[dataLocal(data).getDay()];
  if (!exp) return [];
  const agora = new Date();
  const ehHoje = data === iso(agora);
  const minutosAgora = agora.getHours() * 60 + agora.getMinutes();
  const slots = [];
  for (let t = paraMin(exp.abre); t + dur <= paraMin(exp.fecha); t += CONFIG.intervaloMin) {
    const passou = ehHoje && t <= minutosAgora + 15;
    const choca = ocupados.some((o) => {
      const ini = paraMin(o.hora), fim = ini + o.duracao;
      return t < fim && t + dur > ini;
    });
    slots.push({ hora: paraHHMM(t), livre: !passou && !choca });
  }
  return slots;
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
    $("aviso-dia").textContent = "Fechado em " + NOMES_DIAS[dia] + ". Atendemos " + CONFIG.textoHorario.join("; ").toLowerCase() + ".";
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

  const botoes = gerarSlots(data, servicoAtual().min, estado.ocupados).map((sl, i) =>
    `<button type="button" class="hora" style="--i:${i}" data-hora="${sl.hora}" ${sl.livre ? "" : "disabled"}>${sl.hora}</button>`
  );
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
  const res = await salvarAgendamento({ nome, telefone, servico: serv.ids ? serv.ids[0] : serv.id, servicos: serv.ids || [serv.id], data, hora: estado.horaEscolhida });
  $("enviar").disabled = false;
  $("enviar").textContent = "Confirmar agendamento";

  if (!res.ok) { mostrarErro(res.erro); atualizarHorarios(); return; }

  gravarMeu({ nome, servico: serv.nome, data, hora: estado.horaEscolhida, duracao: serv.min });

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
function mudouServico() {
  // 3º serviço só aparece depois do 2º; avisa quando a soma não cabe no dia
  if (!$("servico2").value) { $("servico3").value = ""; }
  $("servico3").hidden = !$("servico2").value;
  const s = servicoAtual();
  const av = $("aviso-combo");
  av.hidden = servicosEscolhidos().length < 2;
  av.textContent = "Total: " + textoPreco(s) + " · " + textoDuracao(s.min);
  atualizarHorarios().then(atualizarResumoVivo);
}
["servico", "servico2", "servico3"].forEach((i) => $(i).addEventListener("change", mudouServico));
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
const aoRolar = () => {
  topo.classList.toggle("compacto", window.scrollY > 60);
  $("flutuante").classList.toggle("mostrar", window.scrollY > 500);
};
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

// ---------- aberto agora ----------
// hora e dia na cidade da barbearia, mesmo que o cliente esteja em outro fuso
function agoraNaBarbearia() {
  const f = new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false });
  const p = Object.fromEntries(f.formatToParts(new Date()).map((x) => [x.type, x.value]));
  const dias = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  return { dia: dias[p.weekday], min: (Number(p.hour) % 24) * 60 + Number(p.minute) };
}

function atualizarStatus() {
  const { dia, min } = agoraNaBarbearia();
  const el = $("status-aberto"), txt = $("status-texto");
  const hoje = CONFIG.expediente[dia];
  if (hoje && min >= paraMin(hoje.abre) && min < paraMin(hoje.fecha)) {
    el.className = "status aberto";
    txt.textContent = "Aberto agora · fecha às " + hoje.fecha;
    return;
  }
  for (let i = 0; i <= 7; i++) {
    const d = (dia + i) % 7, e = CONFIG.expediente[d];
    if (!e || (i === 0 && min >= paraMin(e.abre))) continue;
    el.className = "status fechado";
    txt.textContent = "Fechado agora · abre " + (i === 0 ? "hoje" : i === 1 ? "amanhã" : NOMES_DIAS[d]) + " às " + e.abre;
    return;
  }
}

// ---------- próximo horário livre ----------
function rotuloDia(dataIso) {
  const d = dataLocal(dataIso), h = new Date(); h.setHours(0, 0, 0, 0);
  const diff = Math.round((d - h) / 86400000);
  if (diff === 0) return "hoje";
  if (diff === 1) return "amanhã";
  return NOMES_DIAS[d.getDay()] + ", " + d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

async function acharProximoHorario() {
  const dur = CONFIG.servicos[0].min;
  const hoje = new Date();
  for (let i = 0; i <= 14; i++) {
    const d = new Date(hoje); d.setDate(hoje.getDate() + i);
    if (!CONFIG.expediente[d.getDay()]) continue;
    const dataIso = iso(d);
    const ocupados = await buscarOcupados(dataIso);
    if (ocupados === null) return null;
    const livre = gerarSlots(dataIso, dur, ocupados).find((sl) => sl.livre);
    if (livre) return { data: dataIso, hora: livre.hora };
  }
  return null;
}

async function irParaHorario(dataIso, hora) {
  $("servico").value = CONFIG.servicos[0].id; $("servico2").value = ""; $("servico3").value = ""; $("servico3").hidden = true;
  $("data").value = dataIso;
  await atualizarHorarios();
  const b = document.querySelector('.hora[data-hora="' + hora + '"]');
  if (b && !b.disabled) b.click();
  $("agendar").scrollIntoView({ behavior: "smooth", block: "start" });
  setTimeout(() => $("nome").focus({ preventScroll: true }), 700);
}

async function mostrarProximo() {
  const r = await acharProximoHorario();
  if (!r) return;
  const bt = $("proximo");
  bt.textContent = "Próximo horário livre: " + rotuloDia(r.data) + " às " + r.hora + " →";
  bt.onclick = () => irParaHorario(r.data, r.hora);
  bt.hidden = false;
}

// ---------- meu agendamento (guardado só neste aparelho) ----------
const LS_MEU = "olonan_meu_agendamento";
const lerMeu = () => { try { return JSON.parse(localStorage.getItem(LS_MEU)); } catch { return null; } };
const gravarMeu = (a) => { try { localStorage.setItem(LS_MEU, JSON.stringify(a)); } catch {} };
const limparMeu = () => { try { localStorage.removeItem(LS_MEU); } catch {} };

async function mostrarMeuAgendamento() {
  const a = lerMeu(), caixa = $("meu-agendamento");
  if (!a) { caixa.hidden = true; return; }
  const [y, m, d] = a.data.split("-").map(Number), [hh, mm] = a.hora.split(":").map(Number);
  if (new Date(y, m - 1, d, hh, mm + a.duracao) < new Date()) { limparMeu(); caixa.hidden = true; return; }
  // se a barbearia cancelou esse horário, o aviso some
  const ocupados = await buscarOcupados(a.data);
  if (ocupados !== null && !ocupados.some((o) => o.hora === a.hora)) { limparMeu(); caixa.hidden = true; return; }
  $("meu-texto").textContent = a.servico + " — " + formatarData(a.data) + " às " + a.hora;
  const msg = "Olá! Sou " + a.nome + " e preciso remarcar ou cancelar meu horário: " + a.servico + ", " + formatarData(a.data) + " às " + a.hora + ".";
  $("meu-remarcar").href = "https://wa.me/" + CONFIG.whatsapp + "?text=" + encodeURIComponent(msg);
  caixa.hidden = false;
}

// baixa um arquivo .ics que abre no calendário do celular ou do computador
function baixarCalendario() {
  const a = lerMeu();
  if (!a) return;
  const pad = (n) => String(n).padStart(2, "0");
  const [y, m, d] = a.data.split("-").map(Number), [hh, mm] = a.hora.split(":").map(Number);
  const ini = new Date(y, m - 1, d, hh, mm), fim = new Date(ini.getTime() + a.duracao * 60000);
  const f = (t) => t.getFullYear() + pad(t.getMonth() + 1) + pad(t.getDate()) + "T" + pad(t.getHours()) + pad(t.getMinutes()) + "00";
  const linhas = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Olonan Barbearia//PT-BR", "BEGIN:VEVENT",
    "UID:" + Date.now() + "@olonan",
    "DTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z",
    "DTSTART:" + f(ini), "DTEND:" + f(fim),
    "SUMMARY:" + a.servico + " - Olonan Barbearia",
    "DESCRIPTION:Horario marcado na Olonan Barbearia. Para remarcar ou cancelar: WhatsApp " + CONFIG.telefoneExibicao,
    ...(CONFIG.endereco ? ["LOCATION:" + CONFIG.endereco.replace(/,/g, "\\,")] : []),
    "BEGIN:VALARM", "TRIGGER:-PT1H", "ACTION:DISPLAY", "DESCRIPTION:Seu horario na Olonan Barbearia", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR"
  ];
  const blob = new Blob([linhas.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "horario-olonan.ics";
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}
$("meu-calendario").addEventListener("click", baixarCalendario);
$("meu-fechar").addEventListener("click", () => { limparMeu(); $("meu-agendamento").hidden = true; });

// ---------- dúvidas, local e botão de WhatsApp ----------
function montarExtras() {
  const itens = [
    ["Quais são os dias e horários de atendimento?", "Atendemos " + CONFIG.textoHorario.join("; ").toLowerCase() + ". Nos outros dias a barbearia fica fechada."],
    ["Como faço para agendar?", "Escolha o serviço, o dia e o horário aqui no site, informe seu nome e WhatsApp e confirme. Em seguida o WhatsApp da barbearia abre com a mensagem pronta: é só enviar."],
    ["Como remarco ou cancelo meu horário?", "Chame a barbearia no WhatsApp " + CONFIG.telefoneExibicao + " informando seu nome e o horário marcado."],
    ["Os valores “a partir de” são fixos?", "Não, são valores iniciais. Confirme o valor final com a barbearia pelo WhatsApp."],
    ["O que é o tempo mostrado em cada serviço?", "É o tempo que reservamos na agenda para aquele serviço. Por isso os serviços mais longos mostram menos horários livres."]
  ];
  $("faq-lista").innerHTML = itens.map(([p, r], i) =>
    `<details class="faq-item revelar" style="--d:${i * 60}ms"><summary>${p}</summary><p>${r}</p></details>`
  ).join("");

  if (CONFIG.endereco) {
    $("local").hidden = false;
    $("local-endereco").textContent = CONFIG.endereco;
    $("local-mapa").href = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(CONFIG.endereco);
  }

  $("flutuante").href = "https://wa.me/" + CONFIG.whatsapp + "?text=" + encodeURIComponent("Olá! Vim pelo site da Olonan e tenho uma dúvida.");
}

montarPagina();
montarExtras();
atualizarResumoVivo();
atualizarStatus();
setInterval(atualizarStatus, 60000);
mostrarMeuAgendamento();
mostrarProximo();
iniciarRevelar();
aoRolar();
