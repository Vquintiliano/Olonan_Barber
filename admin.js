// Painel da dona: ver agendamentos e cancelar (o horário volta a ficar livre no site).
const $ = (id) => document.getElementById(id);
const NOMES_DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const CHAVE = "olonan_admin_senha";

// Horário de funcionamento: mantenha igual ao `expediente` do app.js
const EXPEDIENTE = {
  2: { abre: "08:00", fecha: "19:00" },
  3: { abre: "08:00", fecha: "19:00" },
  4: { abre: "08:00", fecha: "19:00" },
  5: { abre: "08:00", fecha: "19:00" },
  6: { abre: "08:00", fecha: "15:00" }
};
const ALTURA = 56; // altura (px) de cada meia hora na agenda

const estado = { lista: [], filtro: "todos", senha: "", dia: "", aba: "dia", aberto: null };

// ---------- utilidades ----------
const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const somarDias = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const dataLocal = (s) => { const [a, m, d] = s.split("-").map(Number); return new Date(a, m - 1, d); };
const paraMin = (h) => { const [a, b] = h.split(":").map(Number); return a * 60 + b; };
const desdeData = () => iso(somarDias(new Date(), -7)); // busca desde 7 dias atrás, para poder ver dias recentes
const paraHHMM = (m) => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
const formatarData = (s) => NOMES_DIAS[dataLocal(s).getDay()] + ", " + dataLocal(s).toLocaleDateString("pt-BR");
// nomes vêm do que o cliente digitou: sempre escapar antes de colocar na tela
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const lerSenha = () => { try { return sessionStorage.getItem(CHAVE) || ""; } catch { return ""; } };
const gravarSenha = (v) => { try { v ? sessionStorage.setItem(CHAVE, v) : sessionStorage.removeItem(CHAVE); } catch {} };

estado.dia = iso(new Date());

function foneWhats(tel) {
  const n = String(tel).replace(/\D/g, "");
  return n.length <= 11 ? "55" + n : n;
}

async function api(metodo, caminho) {
  try {
    const r = await fetch(caminho, { method: metodo, headers: { Authorization: "Bearer " + estado.senha } });
    let corpo = null;
    try { corpo = await r.json(); } catch {}
    return { status: r.status, corpo };
  } catch {
    return { status: 0, corpo: null };
  }
}

function mensagemErro(res) {
  if (res.status === 0) return "Sem conexão com o servidor. Verifique a internet e tente de novo.";
  if (res.status === 401) return "Senha incorreta.";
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

// ---------- agenda ----------
function filtrar() {
  const hoje = iso(new Date());
  const lim = new Date(); lim.setDate(lim.getDate() + 6);
  return estado.lista.filter((a) => a.data >= hoje).filter((a) =>
    estado.filtro === "hoje" ? a.data === hoje :
    estado.filtro === "semana" ? a.data <= iso(lim) : true);
}

function rotuloDia(dataIso) {
  const h = new Date(); h.setHours(0, 0, 0, 0);
  const diff = Math.round((dataLocal(dataIso) - h) / 86400000);
  const extra = diff === 0 ? "hoje" : diff === 1 ? "amanhã" : "";
  return `${esc(formatarData(dataIso))}${extra ? `<small>${extra}</small>` : ""}`;
}

function desenhar() { desenharDia(); desenharLista(); }

function desenharLista() {
  const itens = filtrar();
  $("contagem").textContent = itens.length + (itens.length === 1 ? " agendamento" : " agendamentos");
  if (!itens.length) {
    $("lista").innerHTML = '<p class="vazio">Nenhum agendamento neste período.</p>';
    return;
  }
  const grupos = {};
  itens.forEach((a) => (grupos[a.data] = grupos[a.data] || []).push(a));
  $("lista").innerHTML = Object.keys(grupos).sort().map((d) =>
    `<div class="dia"><h3>${rotuloDia(d)}</h3>` +
    grupos[d].map((a) => {
      const fim = paraHHMM(paraMin(a.hora) + a.duracao);
      return `<article class="cartao" data-id="${a.id}">` +
        `<div class="hora-grande">${esc(a.hora)}<small>até ${fim}</small></div>` +
        `<div><div class="quem">${esc(a.nome)}</div><div class="oque">${esc(a.servico)} · ${esc(a.telefone)}</div></div>` +
        `<div class="acoes">` +
        `<a class="btn btn-pequeno btn-contorno" target="_blank" rel="noopener" href="https://wa.me/${foneWhats(a.telefone)}">Chamar no WhatsApp</a>` +
        `<button type="button" class="btn btn-pequeno btn-perigo" data-cancelar="${a.id}">Cancelar horário</button>` +
        `</div></article>`;
    }).join("") + `</div>`
  ).join("");
}

async function carregar() {
  $("erro-painel").hidden = true;
  const res = await api("GET", "/api/admin/agendamentos?de=" + desdeData());
  if (res.status === 401) { sair("Senha incorreta ou expirada. Entre novamente."); return false; }
  if (res.status !== 200 || !Array.isArray(res.corpo)) {
    $("erro-painel").textContent = mensagemErro(res);
    $("erro-painel").hidden = false;
    return false;
  }
  estado.lista = res.corpo;
  desenhar();
  return true;
}

async function cancelar(id) {
  const a = estado.lista.find((x) => x.id === id);
  if (!a) return;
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
  $("dia-data").value = d;
  $("dia-titulo").innerHTML = rotuloDia(d);

  // tira com os próximos 14 dias e quantos agendamentos cada um tem
  const contagem = {};
  estado.lista.forEach((a) => { contagem[a.data] = (contagem[a.data] || 0) + 1; });
  let chips = "";
  for (let i = 0; i < 14; i++) {
    const dt = somarDias(new Date(), i), di = iso(dt), n = contagem[di] || 0;
    chips += `<button type="button" class="chip${di === d ? " ativo" : ""}${EXPEDIENTE[dt.getDay()] ? "" : " fechado"}" data-dia="${di}">` +
      `<small>${NOMES_DIAS[dt.getDay()].slice(0, 3)}</small><b>${dt.getDate()}</b><span class="conta${n ? "" : " zero"}">${n}</span></button>`;
  }
  $("tira").innerHTML = chips;
  const ativo = $("tira").querySelector(".chip.ativo");
  if (ativo) $("tira").scrollLeft = Math.max(0, ativo.offsetLeft - 120);

  const itens = estado.lista.filter((a) => a.data === d).sort((a, b) => a.hora.localeCompare(b.hora));
  const exp = EXPEDIENTE[dataLocal(d).getDay()];
  const caixa = $("tempo-caixa");
  $("dia-resumo").textContent = !exp && !itens.length ? "" :
    (itens.length ? itens.length + (itens.length === 1 ? " agendamento" : " agendamentos") + " neste dia. Toque em um horário para ver os detalhes."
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
    html += `<button type="button" class="bloco" data-id="${a.id}" style="top:${topo}px;height:${alto}px">` +
      `<b>${esc(a.hora)} · ${esc(a.nome)}</b><span>${esc(a.servico)} · até ${paraHHMM(paraMin(a.hora) + a.duracao)}</span></button>`;
  });
  if (d === hojeIso) {
    const agora = new Date(), m = agora.getHours() * 60 + agora.getMinutes();
    if (m >= ini && m <= fim) html += `<div class="agora" style="top:${(m - ini) / 30 * ALTURA}px" title="Agora"></div>`;
  }
  caixa.innerHTML = html + "</div>";
}

function irParaDia(di) {
  estado.dia = di;
  fecharDetalhe();
  desenharDia();
}

function abrirDetalhe(id) {
  const a = estado.lista.find((x) => x.id === id);
  if (!a) return;
  estado.aberto = id;
  $("d-quando").textContent = formatarData(a.data) + " · " + a.hora + " às " + paraHHMM(paraMin(a.hora) + a.duracao);
  $("d-nome").textContent = a.nome;
  $("d-info").textContent = a.servico + " · " + a.telefone;
  $("d-whats").href = "https://wa.me/" + foneWhats(a.telefone);
  $("detalhe").hidden = false;
}
function fecharDetalhe() { estado.aberto = null; $("detalhe").hidden = true; }

// ---------- entrar e sair ----------
function mostrarPainel() {
  $("login").hidden = true;
  $("painel").hidden = false;
}
function sair(mensagem) {
  gravarSenha("");
  estado.senha = "";
  estado.lista = [];
  $("painel").hidden = true;
  $("login").hidden = false;
  $("senha").value = "";
  $("erro-login").textContent = mensagem || "";
  $("erro-login").hidden = !mensagem;
}

$("login").addEventListener("submit", async (e) => {
  e.preventDefault();
  const senha = $("senha").value;
  $("erro-login").hidden = true;
  if (!senha) { $("erro-login").textContent = "Digite a senha."; $("erro-login").hidden = false; return; }
  $("entrar").disabled = true; $("entrar").textContent = "Entrando...";
  estado.senha = senha;
  const res = await api("GET", "/api/admin/agendamentos?de=" + desdeData());
  $("entrar").disabled = false; $("entrar").textContent = "Entrar";
  if (res.status !== 200 || !Array.isArray(res.corpo)) {
    estado.senha = "";
    $("erro-login").textContent = mensagemErro(res);
    $("erro-login").hidden = false;
    return;
  }
  gravarSenha(senha);
  estado.lista = res.corpo;
  mostrarPainel();
  desenhar();
});

$("sair").addEventListener("click", () => sair(""));

// abas, navegação entre dias, detalhe
document.querySelector(".abas").addEventListener("click", (e) => {
  const b = e.target.closest(".aba[data-aba]");
  if (!b) return;
  estado.aba = b.dataset.aba;
  document.querySelectorAll(".aba").forEach((x) => x.classList.toggle("ativo", x === b));
  $("vista-dia").hidden = estado.aba !== "dia";
  $("vista-lista").hidden = estado.aba !== "lista";
  fecharDetalhe();
});
$("dia-ant").addEventListener("click", () => irParaDia(iso(somarDias(dataLocal(estado.dia), -1))));
$("dia-prox").addEventListener("click", () => irParaDia(iso(somarDias(dataLocal(estado.dia), 1))));
$("dia-data").addEventListener("change", (e) => { if (e.target.value) irParaDia(e.target.value); });
$("tira").addEventListener("click", (e) => { const c = e.target.closest(".chip[data-dia]"); if (c) irParaDia(c.dataset.dia); });
$("tempo-caixa").addEventListener("click", (e) => { const b = e.target.closest(".bloco[data-id]"); if (b) abrirDetalhe(Number(b.dataset.id)); });
$("detalhe-fechar").addEventListener("click", fecharDetalhe);
$("d-cancelar").addEventListener("click", () => { if (estado.aberto) cancelar(estado.aberto); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") fecharDetalhe(); });
$("atualizar").addEventListener("click", carregar);
document.querySelector(".adm-barra").addEventListener("click", (e) => {
  const f = e.target.closest(".filtro[data-f]");
  if (!f) return;
  document.querySelectorAll(".filtro[data-f]").forEach((x) => x.classList.toggle("ativo", x === f));
  estado.filtro = f.dataset.f;
  desenhar();
});
$("lista").addEventListener("click", (e) => {
  const b = e.target.closest("[data-cancelar]");
  if (b) cancelar(Number(b.dataset.cancelar));
});

// se já entrou nesta aba, não pede a senha de novo
(async () => {
  const guardada = lerSenha();
  if (!guardada) return;
  estado.senha = guardada;
  mostrarPainel();
  const ok = await carregar();
  if (!ok && estado.senha) { /* erro já mostrado no painel */ }
})();
