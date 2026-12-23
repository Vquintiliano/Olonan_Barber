// Painel do barbeiro: ver a agenda, marcar horário para um cliente e cancelar (o horário volta a ficar livre no site).
const $ = (id) => document.getElementById(id);
const NOMES_DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const CHAVE = "olonan_admin_token";
const ALTURA = 56;     // altura (px) de cada meia hora na agenda
const INTERVALO = 30;  // de quanto em quanto tempo aparecem horários (igual ao app.js)

// serviços e horário de funcionamento vêm do servidor (estado.config), para ficarem sempre iguais ao do site
const estado = { lista: [], filtro: "todos", token: "", dia: "", aba: "dia", aberto: null, config: null, novaHora: null, mes: { ano: 0, mes: 0 } };
const expediente = () => (estado.config ? estado.config.expediente : {});

// ---------- utilidades ----------
const somarDias = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const dataLocal = (s) => { const [a, m, d] = s.split("-").map(Number); return new Date(a, m - 1, d); };
const paraMin = (h) => { const [a, b] = h.split(":").map(Number); return a * 60 + b; };
const desdeData = () => iso(somarDias(new Date(), -7)); // busca desde 7 dias atrás, para poder ver dias recentes
const paraHHMM = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
const formatarData = (s) => NOMES_DIAS[dataLocal(s).getDay()] + ", " + dataLocal(s).toLocaleDateString("pt-BR");
const textoDuracao = (min) => { const h = Math.floor(min / 60), m = min % 60; return !h ? min + " min" : h + "h" + (m ? String(m).padStart(2, "0") : ""); };
// nomes vêm do que o cliente digitou: sempre escapar antes de colocar na tela
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const lerToken = () => { try { return sessionStorage.getItem(CHAVE) || ""; } catch { return ""; } };
const gravarToken = (v) => { try { v ? sessionStorage.setItem(CHAVE, v) : sessionStorage.removeItem(CHAVE); } catch {} };
// "usuário:senha" em base64 (aceita acentos)
const codificar = (usuario, senha) => btoa(String.fromCharCode(...new TextEncoder().encode(usuario.trim() + ":" + senha)));

estado.dia = iso(new Date());
{ const h = new Date(); estado.mes = { ano: h.getFullYear(), mes: h.getMonth() }; }

function foneWhats(tel) {
  const n = String(tel).replace(/\D/g, "");
  return n.length <= 11 ? "55" + n : n;
}
function fmtFone(tel) {
  const n = String(tel).replace(/\D/g, "").replace(/^55(?=\d{10,11}$)/, "");
  if (n.length === 11) return `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`;
  if (n.length === 10) return `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`;
  return String(tel);
}
function mascararTelefone(v) {
  const n = v.replace(/\D/g, "").slice(0, 11);
  if (n.length <= 2) return n;
  if (n.length <= 6) return "(" + n.slice(0, 2) + ") " + n.slice(2);
  if (n.length <= 10) return "(" + n.slice(0, 2) + ") " + n.slice(2, 6) + "-" + n.slice(6);
  return "(" + n.slice(0, 2) + ") " + n.slice(2, 7) + "-" + n.slice(7);
}

async function api(metodo, caminho, corpo) {
  try {
    const headers = { Authorization: "Basic " + estado.token };
    if (corpo) headers["Content-Type"] = "application/json";
    const r = await fetch(caminho, { method: metodo, headers, body: corpo ? JSON.stringify(corpo) : undefined });
    let json = null;
    try { json = await r.json(); } catch {}
    return { status: r.status, corpo: json };
  } catch {
    return { status: 0, corpo: null };
  }
}

function mensagemErro(res) {
  if (res.status === 0) return "Sem conexão com o servidor. Verifique a internet e tente de novo.";
  if (res.status === 401) return "Usuário ou senha incorretos.";
  if (res.status === 404 && !(res.corpo && res.corpo.erro)) return "O painel só funciona no site publicado na Cloudflare, não abrindo o arquivo no computador.";
  return (res.corpo && res.corpo.erro) || "Algo deu errado. Tente de novo.";
}

// ---------- aviso rápido ----------
let timerToast;
function avisar(html, ms = 7000) {
  const t = $("toast");
  t.innerHTML = html;
  t.classList.add("mostrar");
  clearTimeout(timerToast);
  timerToast = setTimeout(() => t.classList.remove("mostrar"), ms);
}

// ---------- lista ----------
const ehFechado = (a) => a.servico === "__FECHADO__";

function filtrar() {
  const hoje = iso(new Date());
  const lim = new Date(); lim.setDate(lim.getDate() + 6);
  return estado.lista.filter((a) => !ehFechado(a) && a.data >= hoje).filter((a) =>
    estado.filtro === "hoje" ? a.data === hoje :
    estado.filtro === "semana" ? a.data <= iso(lim) : true);
}

function rotuloDia(dataIso) {
  const h = new Date(); h.setHours(0, 0, 0, 0);
  const diff = Math.round((dataLocal(dataIso) - h) / 86400000);
  const extra = diff === 0 ? "hoje" : diff === 1 ? "amanhã" : "";
  return `${esc(formatarData(dataIso))}${extra ? `<small>${extra}</small>` : ""}`;
}

function desenhar() { desenharDia(); desenharCalendario(); desenharLista(); }

function desenharLista() {
  const itens = filtrar();
  $("contagem").textContent = itens.length + (itens.length === 1 ? " agendamento" : " agendamentos");
  if (!itens.length) {
    $("lista").innerHTML = '<p class="vazio">Nenhum agendamento neste período.</p>';
    return;
  }
  itens.sort((x, y) => (x.data + x.hora).localeCompare(y.data + y.hora));
  const grupos = {};
  itens.forEach((a) => (grupos[a.data] = grupos[a.data] || []).push(a));
  $("lista").innerHTML = Object.keys(grupos).sort().map((d) =>
    `<div class="dia"><h3>${rotuloDia(d)}</h3>` +
    grupos[d].map((a) => {
      const fim = paraHHMM(paraMin(a.hora) + a.duracao);
      return `<article class="cartao" data-id="${a.id}">` +
        `<div class="hora-grande">${esc(a.hora)}<small>até ${fim}</small></div>` +
        `<div><div class="quem">${esc(a.nome)}</div><div class="oque">${esc(a.servico)} · ${esc(fmtFone(a.telefone))}</div></div>` +
        `<div class="acoes">` +
        `<a class="btn btn-pequeno btn-contorno" target="_blank" rel="noopener" href="https://wa.me/${foneWhats(a.telefone)}">Chamar no WhatsApp</a>` +
        `<button type="button" class="btn btn-pequeno btn-perigo" data-cancelar="${a.id}">Cancelar horário</button>` +
        `</div></article>`;
    }).join("") + `</div>`
  ).join("");
}

// troca, na lista em memória, tudo o que está entre `de` e `ate` pelos dados novos
function mesclarPeriodo(de, ate, novos) {
  estado.lista = estado.lista.filter((a) => a.data < de || a.data > ate).concat(novos);
}

async function carregarPeriodo(de, ate) {
  const res = await api("GET", `/api/admin/agendamentos?de=${de}&ate=${ate}`);
  if (res.status === 401) { sair("Sessão expirada. Entre novamente."); return false; }
  if (res.status !== 200 || !Array.isArray(res.corpo)) return false;
  mesclarPeriodo(de, ate, res.corpo);
  return true;
}

async function carregarDados() {
  const [c, l] = await Promise.all([
    api("GET", "/api/admin/config"),
    api("GET", "/api/admin/agendamentos?de=" + desdeData())
  ]);
  if (c.status !== 200 || !c.corpo || !c.corpo.expediente) return { ok: false, res: c };
  if (l.status !== 200 || !Array.isArray(l.corpo)) return { ok: false, res: l };
  estado.config = c.corpo;
  mesclarPeriodo(desdeData(), "9999-12-31", l.corpo);
  return { ok: true };
}

async function carregar() {
  $("erro-painel").hidden = true;
  const r = await carregarDados();
  if (!r.ok) {
    if (r.res.status === 401) { sair("Sessão expirada. Entre novamente."); return false; }
    $("erro-painel").textContent = mensagemErro(r.res);
    $("erro-painel").hidden = false;
    return false;
  }
  desenhar();
  return true;
}

async function cancelar(id) {
  const a = estado.lista.find((x) => x.id === id);
  if (!a) return;
  if (ehFechado(a)) {
    if (!confirm(`Reabrir ${formatarData(a.data)} das ${a.hora} às ${paraHHMM(paraMin(a.hora) + a.duracao)}?\n\nOs horários voltam a ficar livres no site.`)) return;
    const r = await api("DELETE", "/api/admin/agendamentos?id=" + id);
    if (r.status !== 200 && r.status !== 404) { avisar("<strong>Não foi possível reabrir.</strong>" + esc(mensagemErro(r))); return; }
    fecharDetalhe();
    estado.lista = estado.lista.filter((x) => x.id !== id); desenhar();
    avisar("<strong>Horários reabertos.</strong>", 5000);
    return;
  }
  const ok = confirm(`Cancelar o horário de ${a.nome}?\n\n${a.servico}\n${formatarData(a.data)} às ${a.hora}\n\nO horário volta a ficar livre no site.`);
  if (!ok) return;
  const res = await api("DELETE", "/api/admin/agendamentos?id=" + id);
  if (res.status !== 200 && res.status !== 404) { avisar("<strong>Não foi possível cancelar.</strong>" + esc(mensagemErro(res))); return; }

  fecharDetalhe();
  const cartao = document.querySelector(`.cartao[data-id="${id}"]`);
  if (cartao) cartao.classList.add("saindo");
  setTimeout(() => { estado.lista = estado.lista.filter((x) => x.id !== id); desenhar(); }, 300);

  const msg = `Olá, ${a.nome}! Precisei cancelar seu horário na Olonan Barbearia (${a.servico}, ${formatarData(a.data)} às ${a.hora}). Se quiser, é só marcar outro horário pelo site. Obrigada!`;
  avisar(`<strong>Horário liberado.</strong><a target="_blank" rel="noopener" href="https://wa.me/${foneWhats(a.telefone)}?text=${encodeURIComponent(msg)}">Avisar o cliente no WhatsApp</a>`, 12000);
}

// ---------- agenda por dia ----------
function desenharDia() {
  const d = estado.dia;
  const hojeIso = iso(new Date());
  const exps = expediente();
  $("dia-data").value = d;
  $("dia-titulo").innerHTML = rotuloDia(d);

  // tira com os próximos 14 dias e quantos agendamentos cada um tem
  const contagem = {};
  estado.lista.filter((a) => !ehFechado(a)).forEach((a) => { contagem[a.data] = (contagem[a.data] || 0) + 1; });
  let chips = "";
  for (let i = 0; i < 14; i++) {
    const dt = somarDias(new Date(), i), di = iso(dt), n = contagem[di] || 0;
    chips += `<button type="button" class="chip${di === d ? " ativo" : ""}${exps[dt.getDay()] ? "" : " fechado"}" data-dia="${di}">` +
      `<small>${NOMES_DIAS[dt.getDay()].slice(0, 3)}</small><b>${dt.getDate()}</b><span class="conta${n ? "" : " zero"}">${n}</span></button>`;
  }
  $("tira").innerHTML = chips;
  const ativo = $("tira").querySelector(".chip.ativo");
  if (ativo) $("tira").scrollLeft = Math.max(0, ativo.offsetLeft - 120);

  const itens = estado.lista.filter((a) => a.data === d).sort((a, b) => a.hora.localeCompare(b.hora));
  const nClientes = itens.filter((a) => !ehFechado(a)).length;
  const exp = exps[dataLocal(d).getDay()];
  const caixa = $("tempo-caixa");
  $("dia-resumo").textContent = !exp && !itens.length ? "" :
    (nClientes ? nClientes + (nClientes === 1 ? " agendamento" : " agendamentos") + " neste dia. Toque em um horário para ver os detalhes."
                : itens.length ? "Nenhum cliente neste dia (há horários fechados)."
                : "Nenhum agendamento neste dia. Todos os horários estão livres.");
  if (!exp && !itens.length) { caixa.innerHTML = '<p class="vazio">A barbearia não atende neste dia.</p>'; return; }

  // faixa de horas: o expediente, ampliada se houver algo fora dele
  let ini = paraMin(exp ? exp.abre : "08:00"), fim = paraMin(exp ? exp.fecha : "19:00");
  itens.forEach((a) => { ini = Math.min(ini, paraMin(a.hora)); fim = Math.max(fim, paraMin(a.hora) + a.duracao); });
  ini = Math.floor(ini / 30) * 30; fim = Math.ceil(fim / 30) * 30;
  const linhas = (fim - ini) / 30;

  let html = `<div class="tempo" style="height:${linhas * ALTURA}px">`;
  for (let i = 0; i < linhas; i++) {
    const m = ini + i * 30;
    html += `<span class="rot${m % 60 ? " meia" : ""}" style="top:${i * ALTURA}px">${paraHHMM(m)}</span>`;
  }
  itens.forEach((a) => {
    const topo = (paraMin(a.hora) - ini) / 30 * ALTURA + 2, alto = a.duracao / 30 * ALTURA - 4;
    const trava = ehFechado(a);
    html += `<button type="button" class="bloco${a.duracao < 30 ? " curto" : ""}${trava ? " trava" : ""}" data-id="${a.id}" style="top:${topo}px;height:${alto}px">` +
      (trava ? `<b>${/^curso/i.test(a.nome) ? "🎓" : "🔒"} ${/^curso/i.test(a.nome) ? "" : "Fechado · "}${esc(a.hora)}</b><span>${esc(a.nome)}</span>`
             : `<b>${esc(a.hora)} · ${esc(a.nome)}</b><span>${esc(a.servico)} · ${esc(fmtFone(a.telefone))}</span>`) +
      (a.duracao >= 60 ? `<span>até ${paraHHMM(paraMin(a.hora) + a.duracao)}</span>` : "") + `</button>`;
  });
  if (d === hojeIso) {
    const agora = new Date(), m = agora.getHours() * 60 + agora.getMinutes();
    if (m >= ini && m <= fim) html += `<div class="agora" style="top:${(m - ini) / 30 * ALTURA}px" title="Agora"></div>`;
  }
  caixa.innerHTML = html + "</div>";
}

async function irParaDia(di) {
  estado.dia = di;
  fecharDetalhe();
  desenharDia();
  // dias antigos não vêm na carga inicial: busca só esse dia
  if (di < desdeData() && await carregarPeriodo(di, di) && estado.dia === di) desenharDia();
}

function abrirDetalhe(id) {
  const a = estado.lista.find((x) => x.id === id);
  if (!a) return;
  fecharNovo(); fecharFechar();
  estado.aberto = id;
  $("d-quando").textContent = formatarData(a.data) + " · " + a.hora + " às " + paraHHMM(paraMin(a.hora) + a.duracao);
  const trava = ehFechado(a);
  $("d-nome").textContent = trava ? (/^curso/i.test(a.nome) ? "Curso" : "Agenda fechada") : a.nome;
  $("d-info").textContent = trava ? a.nome : a.servico + " · " + fmtFone(a.telefone);
  $("d-whats").hidden = trava;
  $("d-cancelar").textContent = trava ? "Reabrir horários" : "Cancelar horário";
  if (!trava) $("d-whats").href = "https://wa.me/" + foneWhats(a.telefone);
  $("detalhe").hidden = false;
}
function fecharDetalhe() { estado.aberto = null; $("detalhe").hidden = true; }

// ---------- calendário do mês ----------
function desenharCalendario() {
  const { ano, mes } = estado.mes;
  const primeiro = new Date(ano, mes, 1), ultimo = new Date(ano, mes + 1, 0).getDate();
  const ini = iso(primeiro), fim = iso(new Date(ano, mes, ultimo)), hojeIso = iso(new Date());
  const exps = expediente();
  const contagem = {}; let total = 0;
  const trancados = new Set();
  estado.lista.filter((a) => a.data >= ini && a.data <= fim).forEach((a) => {
    if (ehFechado(a)) { trancados.add(a.data); return; }
    contagem[a.data] = (contagem[a.data] || 0) + 1; total++;
  });
  const maximo = Math.max(6, ...Object.values(contagem));

  $("cal-titulo").textContent = primeiro.toLocaleDateString("pt-BR", { month: "long" }) + " " + primeiro.getFullYear();
  let html = "";
  for (let i = 0; i < primeiro.getDay(); i++) html += '<div class="cal-dia cal-vazio"></div>';
  for (let d = 1; d <= ultimo; d++) {
    const dt = new Date(ano, mes, d), di = iso(dt), n = contagem[di] || 0;
    html += `<button type="button" class="cal-dia${exps[dt.getDay()] ? "" : " fechado"}${di === hojeIso ? " hoje" : ""}${trancados.has(di) ? " trancado" : ""}" data-dia="${di}" ` +
      `style="--n:${(n / maximo).toFixed(2)}" aria-label="${esc(formatarData(di))}: ${n} agendamento${n === 1 ? "" : "s"}">` +
      `<b>${d}</b>${n ? `<span class="conta">${n}</span>` : ""}${trancados.has(di) ? '<span class="cadeado">🔒</span>' : ""}</button>`;
  }
  $("cal-grade").innerHTML = html;
  $("cal-resumo").textContent = (total ? total + (total === 1 ? " agendamento" : " agendamentos") + " neste mês. " : "Nenhum agendamento neste mês. ") +
    "Toque em um dia para ver a agenda dele.";
}

async function carregarMes() {
  const { ano, mes } = estado.mes;
  const de = iso(new Date(ano, mes, 1)), ate = iso(new Date(ano, mes + 1, 0));
  if (await carregarPeriodo(de, ate) && estado.mes.ano === ano && estado.mes.mes === mes) desenharCalendario();
}

function mudarMes(delta) {
  const d = new Date(estado.mes.ano, estado.mes.mes + delta, 1);
  estado.mes = { ano: d.getFullYear(), mes: d.getMonth() };
  desenharCalendario();
  carregarMes();
}

function mostrarAba(nome) {
  estado.aba = nome;
  document.querySelectorAll(".aba").forEach((x) => x.classList.toggle("ativo", x.dataset.aba === nome));
  $("vista-dia").hidden = nome !== "dia";
  $("vista-calendario").hidden = nome !== "calendario";
  $("vista-lista").hidden = nome !== "lista";
  fecharDetalhe();
  if (nome === "calendario") {
    const h = new Date(estado.dia + "T12:00:00");
    estado.mes = { ano: h.getFullYear(), mes: h.getMonth() }; // abre no mês do dia que estava na agenda
    desenharCalendario();
    carregarMes();
  }
}

// ---------- marcar para um cliente ----------
function servicoNovo() {
  const ids = [...new Set(["n-servico", "n-servico2", "n-servico3"].map((i) => $(i).value).filter(Boolean))];
  const l = ids.map((id) => estado.config.servicos.find((x) => x.id === id)).filter(Boolean);
  return { ids, nome: l.map((x) => x.nome).join(" + "), min: l.reduce((t, x) => t + x.min, 0) };
}
function mudouServicoNovo() {
  if (!$("n-servico2").value) $("n-servico3").value = "";
  $("n-servico3").hidden = !$("n-servico2").value;
  const s = servicoNovo();
  $("n-total").hidden = s.ids.length < 2;
  $("n-total").textContent = "Total: " + textoDuracao(s.min);
  atualizarHorariosNovo();
}

function abrirNovo() {
  if (!estado.config) { avisar("<strong>Os dados ainda não carregaram.</strong>Toque em Atualizar e tente de novo."); return; }
  fecharDetalhe(); fecharFechar();
  const sel = $("n-servico");
  if (!sel.options.length) {
    const ops = estado.config.servicos.map((x) => `<option value="${esc(x.id)}">${esc(x.nome)} · ${textoDuracao(x.min)}</option>`).join("");
    sel.innerHTML = ops;
    $("n-servico2").innerHTML = '<option value="">+ 2º serviço (opcional)</option>' + ops;
    $("n-servico3").innerHTML = '<option value="">+ 3º serviço (opcional)</option>' + ops;
  }
  $("n-servico").selectedIndex = 0; $("n-servico2").value = ""; $("n-servico3").value = ""; $("n-servico3").hidden = true; $("n-total").hidden = true;
  const hoje = iso(new Date());
  $("n-nome").value = ""; $("n-fone").value = "";
  $("n-data").value = estado.dia >= hoje ? estado.dia : hoje;
  $("n-erro").hidden = true;
  $("n-cabecalho").hidden = false; $("n-form").hidden = false; $("n-ok").hidden = true;
  $("novo").hidden = false;
  atualizarHorariosNovo();
}
function fecharNovo() { $("novo").hidden = true; }

async function atualizarHorariosNovo() {
  const data = $("n-data").value, caixa = $("n-horarios");
  estado.novaHora = null;
  if (!data) { caixa.innerHTML = '<p class="aviso">Escolha o dia.</p>'; return; }
  const exp = expediente()[dataLocal(data).getDay()];
  if (!exp) { caixa.innerHTML = '<p class="aviso">A barbearia não atende neste dia.</p>'; return; }
  caixa.innerHTML = '<p class="aviso">Carregando horários...</p>';
  let ocupados = null;
  try { const r = await fetch("/api/agendamentos?data=" + data); if (r.ok) ocupados = await r.json(); } catch {}
  if (!Array.isArray(ocupados)) { caixa.innerHTML = '<p class="aviso-erro">Não foi possível carregar os horários. Tente de novo.</p>'; return; }
  if ($("n-data").value !== data) return; // a data mudou enquanto carregava
  const dur = servicoNovo().min, botoes = [];
  for (let t = paraMin(exp.abre); t + dur <= paraMin(exp.fecha); t += INTERVALO) {
    const livre = !ocupados.some((o) => t < paraMin(o.hora) + o.duracao && t + dur > paraMin(o.hora));
    botoes.push(`<button type="button" class="hora" style="--i:${botoes.length}" data-hora="${paraHHMM(t)}" ${livre ? "" : "disabled"}>${paraHHMM(t)}</button>`);
  }
  caixa.innerHTML = botoes.join("") || '<p class="aviso">Sem horários para esse serviço neste dia.</p>';
}

function mensagemConfirmacao(a) {
  return `Olá, ${a.nome}! Seu horário na Olonan Barbearia está confirmado: ${a.servico}, ${formatarData(a.data)} às ${a.hora}. ` +
    `Se precisar remarcar ou cancelar, é só responder esta mensagem. Até lá!`;
}

async function marcarNovo(e) {
  e.preventDefault();
  const erro = (t) => { $("n-erro").textContent = t; $("n-erro").hidden = !t; };
  erro("");
  const nome = $("n-nome").value.trim(), telefone = $("n-fone").value.replace(/\D/g, "");
  const serv = servicoNovo(), data = $("n-data").value, hora = estado.novaHora;
  if (nome.length < 2) return erro("Digite o nome do cliente.");
  if (telefone.length < 10) return erro("Digite o WhatsApp do cliente, com DDD.");
  if (!data) return erro("Escolha o dia.");
  if (!hora) return erro("Escolha um horário.");

  // abre a aba do WhatsApp já no toque (os navegadores bloqueiam abrir depois de esperar o servidor)
  const avisarCliente = $("n-avisar").checked;
  let aba = null;
  if (avisarCliente) { try { aba = window.open("", "_blank"); } catch {} }

  $("n-enviar").disabled = true; $("n-enviar").textContent = "Marcando...";
  const res = await api("POST", "/api/admin/agendamentos", { nome, telefone, servico: serv.ids[0], servicos: serv.ids, data, hora });
  $("n-enviar").disabled = false; $("n-enviar").textContent = "Marcar horário";

  if (res.status === 401) { if (aba) aba.close(); fecharNovo(); sair("Sessão expirada. Entre novamente."); return; }
  if (res.status !== 201) {
    if (aba) { try { aba.close(); } catch {} }
    erro(res.status === 409 ? "Esse horário acabou de ser ocupado. Escolha outro." : mensagemErro(res));
    atualizarHorariosNovo();
    return;
  }

  const a = { nome, telefone, servico: serv.nome, data, hora };
  const link = "https://wa.me/" + foneWhats(telefone) + "?text=" + encodeURIComponent(mensagemConfirmacao(a));
  let abriu = false;
  if (aba) { try { aba.opener = null; aba.location.href = link; abriu = true; } catch { try { aba.close(); } catch {} } }

  $("n-whats").href = link;
  $("n-resumo").textContent = `${nome} · ${serv.nome} · ${formatarData(data)} às ${hora}`;
  $("n-aviso-wa").textContent = abriu
    ? "O WhatsApp abriu com a mensagem pronta para o cliente. É só tocar em enviar."
    : (avisarCliente ? "Toque no botão abaixo para enviar a mensagem ao cliente no WhatsApp." : "Nenhuma mensagem foi enviada. Se quiser avisar o cliente, use o botão abaixo.");
  $("n-cabecalho").hidden = true; $("n-form").hidden = true; $("n-ok").hidden = false;

  estado.dia = data;
  await carregar();
}

// ---------- entrar e sair ----------
function mostrarPainel() {
  $("login").hidden = true;
  $("painel").hidden = false;
}
function sair(mensagem) {
  gravarToken("");
  estado.token = ""; estado.lista = []; estado.config = null;
  fecharDetalhe(); fecharNovo(); fecharFechar();
  $("n-servico").innerHTML = ""; $("n-servico2").innerHTML = ""; $("n-servico3").innerHTML = "";
  $("painel").hidden = true;
  $("login").hidden = false;
  $("senha").value = "";
  $("erro-login").textContent = mensagem || "";
  $("erro-login").hidden = !mensagem;
}

$("login").addEventListener("submit", async (e) => {
  e.preventDefault();
  const usuario = $("usuario").value, senha = $("senha").value;
  const aviso = (t) => { $("erro-login").textContent = t; $("erro-login").hidden = !t; };
  aviso("");
  if (!usuario.trim() || !senha) return aviso("Digite o usuário e a senha.");
  $("entrar").disabled = true; $("entrar").textContent = "Entrando...";
  estado.token = codificar(usuario, senha);
  const r = await carregarDados();
  $("entrar").disabled = false; $("entrar").textContent = "Entrar";
  if (!r.ok) { estado.token = ""; return aviso(mensagemErro(r.res)); }
  gravarToken(estado.token);
  mostrarPainel();
  desenhar();
});

$("sair").addEventListener("click", () => sair(""));
$("atualizar").addEventListener("click", carregar);
document.querySelector(".adm-barra").addEventListener("click", (e) => {
  const f = e.target.closest(".filtro[data-f]");
  if (!f) return;
  document.querySelectorAll(".filtro[data-f]").forEach((x) => x.classList.toggle("ativo", x === f));
  estado.filtro = f.dataset.f;
  desenharLista();
});
$("lista").addEventListener("click", (e) => {
  const b = e.target.closest("[data-cancelar]");
  if (b) cancelar(Number(b.dataset.cancelar));
});

// abas, navegação entre dias, detalhe
document.querySelector(".abas").addEventListener("click", (e) => {
  const b = e.target.closest(".aba[data-aba]");
  if (b) mostrarAba(b.dataset.aba);
});
$("dia-ant").addEventListener("click", () => irParaDia(iso(somarDias(dataLocal(estado.dia), -1))));
$("dia-prox").addEventListener("click", () => irParaDia(iso(somarDias(dataLocal(estado.dia), 1))));
$("dia-data").addEventListener("change", (e) => { if (e.target.value) irParaDia(e.target.value); });
$("tira").addEventListener("click", (e) => { const c = e.target.closest(".chip[data-dia]"); if (c) irParaDia(c.dataset.dia); });
$("tempo-caixa").addEventListener("click", (e) => { const b = e.target.closest(".bloco[data-id]"); if (b) abrirDetalhe(Number(b.dataset.id)); });
$("detalhe-fechar").addEventListener("click", fecharDetalhe);
$("d-cancelar").addEventListener("click", () => { if (estado.aberto) cancelar(estado.aberto); });

// calendário
$("cal-ant").addEventListener("click", () => mudarMes(-1));
$("cal-prox").addEventListener("click", () => mudarMes(1));
$("cal-hoje").addEventListener("click", () => { const h = new Date(); estado.mes = { ano: h.getFullYear(), mes: h.getMonth() }; desenharCalendario(); carregarMes(); });
$("cal-grade").addEventListener("click", (e) => {
  const c = e.target.closest(".cal-dia[data-dia]");
  if (!c) return;
  estado.dia = c.dataset.dia;
  mostrarAba("dia");
  irParaDia(c.dataset.dia);
});

// marcar para um cliente
$("abrir-novo").addEventListener("click", abrirNovo);

// ---------- fechar a agenda ----------
function abrirFechar() {
  fecharDetalhe(); fecharNovo();
  $("f-data").value = estado.dia >= iso(new Date()) ? estado.dia : iso(new Date());
  $("f-ate").value = ""; $("f-motivo").value = ""; $("f-inteiro").checked = true;
  $("f-horas").style.display = "none"; $("f-erro").hidden = true;
  $("fechar").hidden = false;
}
function fecharFechar() { $("fechar").hidden = true; }
$("abrir-fechar").addEventListener("click", abrirFechar);
$("f-form").addEventListener("click", (e) => {
  const b = e.target.closest("[data-motivo]");
  if (!b) return;
  $("f-motivo").value = b.dataset.motivo;
  if (b.dataset.motivo === "Curso") { $("f-motivo").focus(); $("f-motivo").setSelectionRange(5, 5); }
});
$("fechar-x").addEventListener("click", fecharFechar);
$("f-inteiro").addEventListener("change", () => { $("f-horas").style.display = $("f-inteiro").checked ? "none" : "flex"; });
$("f-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const erro = (t) => { $("f-erro").textContent = t; $("f-erro").hidden = !t; };
  erro("");
  const corpo = { data: $("f-data").value, motivo: $("f-motivo").value };
  if (!corpo.data) return erro("Escolha o dia.");
  if ($("f-ate").value) corpo.ate = $("f-ate").value;
  if (!$("f-inteiro").checked) {
    corpo.inicio = $("f-inicio").value; corpo.fim = $("f-fim").value;
    if (!corpo.inicio || !corpo.fim || corpo.fim <= corpo.inicio) return erro("Confira os horários: o fim precisa ser depois do início.");
  }
  $("f-enviar").disabled = true; $("f-enviar").textContent = "Fechando...";
  const res = await api("POST", "/api/admin/fechar", corpo);
  $("f-enviar").disabled = false; $("f-enviar").textContent = "Fechar agenda";
  if (res.status === 401) { fecharFechar(); sair("Sessão expirada. Entre novamente."); return; }
  if (res.status !== 201) return erro(mensagemErro(res));
  fecharFechar();
  await carregarDados();
  desenhar();
  avisar("<strong>Agenda reservada.</strong>O site não mostra mais esses horários. Toque no bloco 🔒 para reabrir.", 7000);
});
$("novo-fechar").addEventListener("click", fecharNovo);
$("n-fechar2").addEventListener("click", fecharNovo);
$("n-outro").addEventListener("click", abrirNovo);
["n-servico", "n-servico2", "n-servico3"].forEach((i) => $(i).addEventListener("change", mudouServicoNovo));
$("aba-marcar").addEventListener("click", abrirNovo);
$("n-data").addEventListener("change", atualizarHorariosNovo);
$("n-fone").addEventListener("input", (e) => { e.target.value = mascararTelefone(e.target.value); });
$("n-horarios").addEventListener("click", (e) => {
  const b = e.target.closest(".hora");
  if (!b || b.disabled) return;
  document.querySelectorAll("#n-horarios .hora.ativo").forEach((x) => x.classList.remove("ativo"));
  b.classList.add("ativo");
  estado.novaHora = b.dataset.hora;
  $("n-erro").hidden = true;
});
$("n-form").addEventListener("submit", marcarNovo);
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { fecharDetalhe(); fecharNovo(); } });

// se já entrou nesta aba, não pede a senha de novo
(async () => {
  const guardado = lerToken();
  if (!guardado) return;
  estado.token = guardado;
  mostrarPainel();
  await carregar();
})();
