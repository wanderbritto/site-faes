// FAES - App mobile: navegação por abas, eventos, equipes e conta

import { auth, db } from "./firebase.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const EMAIL_ADMIN = "wander.paula.britto@gmail.com";

const NOMES_MODALIDADE = {
  milsim: "MilSim",
  speedsoft: "Speedsoft",
  cqb: "CQB",
  "4fun": "4Fun"
};

const ROTULOS_TIPO = {
  operador: "Operador de equipe",
  "dono-campo": "Dono de campo",
  organizador: "Organizador de eventos"
};

const $ = id => document.getElementById(id);

let eventos = [];
let equipes = [];
let modalidadeAtiva = "";
let usuarioAtual = null;

/* ---------------- Utilidades ---------------- */

function formatarData(iso) {
  if (!iso) return "A definir";
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}`;
}

function normalizarModalidades(valor) {
  if (Array.isArray(valor)) return valor.map(m => String(m).trim().toLowerCase()).filter(Boolean);
  if (typeof valor === "string") return valor.split(",").map(m => m.trim().toLowerCase()).filter(Boolean);
  return [];
}

function normalizarTexto(texto) {
  return String(texto || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function primeiroNome(nome) {
  return String(nome || "").trim().split(/\s+/)[0] || "Operador";
}

function saudacaoDoDia() {
  const hora = new Date().getHours();
  if (hora < 12) return "Bom dia";
  if (hora < 18) return "Boa tarde";
  return "Boa noite";
}

function esqueletos(quantidade) {
  return Array.from({ length: quantidade }, () => '<div class="esqueleto"></div>').join("");
}

/* ---------------- Navegação ---------------- */

function mostrarView(nome) {
  document.querySelectorAll(".view").forEach(secao => {
    secao.hidden = secao.dataset.view !== nome;
  });

  document.querySelectorAll(".tab").forEach(botao => {
    const ativo = botao.dataset.ir === nome;
    botao.classList.toggle("ativo", ativo);
    if (ativo) {
      botao.setAttribute("aria-current", "page");
    } else {
      botao.removeAttribute("aria-current");
    }
  });

  window.scrollTo({ top: 0, behavior: "instant" });
}

document.addEventListener("click", evento => {
  const alvo = evento.target.closest("[data-ir]");
  if (!alvo) return;
  mostrarView(alvo.dataset.ir);
});

$("botao-avatar").addEventListener("click", () => mostrarView("conta"));

/* ---------------- Eventos ---------------- */

function criarCardEvento(evento, destaque = false) {
  const card = document.createElement("article");
  card.className = destaque ? "destaque-evento" : "evento";

  const topo = document.createElement("div");
  topo.className = "evento-topo";

  const data = document.createElement("span");
  data.className = "evento-data";
  data.textContent = formatarData(evento.data);
  topo.appendChild(data);

  if (evento.horario) {
    const hora = document.createElement("span");
    hora.className = "evento-hora";
    hora.textContent = evento.horario;
    topo.appendChild(hora);
  }

  card.appendChild(topo);

  const nome = document.createElement("h3");
  nome.className = "evento-nome";
  nome.textContent = evento.nome || "Evento sem nome";
  card.appendChild(nome);

  const local = document.createElement("p");
  local.className = "evento-local";
  local.textContent = [evento.cidade, evento.local].filter(Boolean).join(" · ") || "Local a definir";
  card.appendChild(local);

  const modalidades = normalizarModalidades(evento.modalidades);
  if (modalidades.length) {
    const tags = document.createElement("div");
    tags.className = "evento-tags";
    modalidades.forEach(m => {
      const tag = document.createElement("span");
      tag.textContent = NOMES_MODALIDADE[m] || m;
      tags.appendChild(tag);
    });
    card.appendChild(tags);
  }

  return card;
}

function renderizarProximo() {
  const bloco = $("bloco-proximo");
  const area = $("card-proximo");

  if (!eventos.length) {
    bloco.hidden = true;
    return;
  }

  bloco.hidden = false;
  area.innerHTML = "";
  area.appendChild(criarCardEvento(eventos[0], true));
}

function renderizarEventos() {
  const lista = $("lista-eventos");
  lista.innerHTML = "";

  const filtrados = modalidadeAtiva
    ? eventos.filter(e => normalizarModalidades(e.modalidades).includes(modalidadeAtiva))
    : eventos;

  if (!filtrados.length) {
    const aviso = document.createElement("p");
    aviso.className = "vazio";
    aviso.textContent = eventos.length
      ? "Nenhum evento nesta modalidade."
      : "Nenhum evento aprovado no momento.";
    lista.appendChild(aviso);
    return;
  }

  filtrados.forEach(evento => lista.appendChild(criarCardEvento(evento)));
}

async function carregarEventos() {
  const lista = $("lista-eventos");
  lista.innerHTML = esqueletos(3);

  try {
    const consulta = query(collection(db, "eventos"), where("status", "==", "aprovado"));
    const resultado = await getDocs(consulta);

    eventos = resultado.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.data || "9999").localeCompare(b.data || "9999"));

    renderizarProximo();
    renderizarEventos();
  } catch (erro) {
    console.error(erro);
    lista.innerHTML = "";
    const aviso = document.createElement("p");
    aviso.className = "vazio";
    aviso.textContent = "Não foi possível carregar os eventos. Verifique a conexão.";
    lista.appendChild(aviso);
  }
}

$("chips-modalidade").addEventListener("click", evento => {
  const chip = evento.target.closest(".chip");
  if (!chip) return;

  modalidadeAtiva = chip.dataset.modalidade;

  document.querySelectorAll(".chip").forEach(c => c.classList.toggle("ativo", c === chip));
  renderizarEventos();
});

/* ---------------- Equipes ---------------- */

function renderizarEquipes(filtro = "") {
  const lista = $("lista-equipes");
  lista.innerHTML = "";

  const busca = normalizarTexto(filtro);
  const filtradas = equipes.filter(e =>
    !busca ||
    normalizarTexto(e.nome).includes(busca) ||
    normalizarTexto(e.cidade).includes(busca)
  );

  if (!filtradas.length) {
    const aviso = document.createElement("p");
    aviso.className = "vazio";
    aviso.textContent = equipes.length
      ? "Nenhuma equipe encontrada para esta busca."
      : "Nenhuma equipe cadastrada no momento.";
    lista.appendChild(aviso);
    return;
  }

  filtradas.forEach(equipe => {
    const card = document.createElement("article");
    card.className = "evento";

    const nome = document.createElement("h3");
    nome.className = "evento-nome";
    nome.textContent = equipe.nome;
    card.appendChild(nome);

    const cidade = document.createElement("p");
    cidade.className = "evento-local";
    cidade.textContent = equipe.cidade + " – ES";
    card.appendChild(cidade);

    if (equipe.contato && equipe.contato !== "PREENCHER") {
      const contato = document.createElement("p");
      contato.className = "evento-local";
      contato.textContent = "Contato: " + equipe.contato;
      card.appendChild(contato);
    }

    lista.appendChild(card);
  });
}

async function carregarEquipes() {
  const lista = $("lista-equipes");
  lista.innerHTML = esqueletos(2);

  try {
    const resposta = await fetch("Dados/equipes.json");
    if (!resposta.ok) throw new Error("Lista indisponível");
    equipes = await resposta.json();
    renderizarEquipes();
  } catch (erro) {
    console.error(erro);
    lista.innerHTML = "";
    const aviso = document.createElement("p");
    aviso.className = "vazio";
    aviso.textContent = "Não foi possível carregar as equipes.";
    lista.appendChild(aviso);
  }
}

$("busca-equipe").addEventListener("input", evento => {
  renderizarEquipes(evento.target.value);
});

/* ---------------- Conta ---------------- */

async function montarConta(usuario) {
  $("conta-visitante").hidden = !!usuario;
  $("conta-logado").hidden = !usuario;

  if (!usuario) {
    $("conta-titulo").textContent = "Minha conta";
    return;
  }

  let dados = null;
  try {
    const snap = await getDoc(doc(db, "usuarios", usuario.uid));
    dados = snap.exists() ? snap.data() : null;
  } catch (erro) {
    console.error(erro);
  }

  const nome = (dados && dados.nome) || usuario.displayName || usuario.email || "Operador";

  $("conta-titulo").textContent = "Olá, " + primeiroNome(nome);
  $("perfil-avatar").textContent = primeiroNome(nome).charAt(0).toUpperCase();
  $("perfil-nome").textContent = nome;
  $("perfil-email").textContent = usuario.email || "—";
  $("perfil-tipo").textContent = dados
    ? (ROTULOS_TIPO[dados.tipo] || dados.tipo || "Conta FAES")
    : "Perfil não encontrado";

  let extra = "";
  if (dados && dados.tipo === "operador" && dados.equipe) {
    extra = "Equipe: " + dados.equipe + (dados.equipeNova ? " (aguardando confirmação)" : "");
  } else if (dados && dados.organizacao) {
    extra = (dados.tipo === "dono-campo" ? "Campo: " : "Organização: ") + dados.organizacao;
  }
  $("perfil-extra").textContent = extra;

  $("link-admin").hidden = usuario.email !== EMAIL_ADMIN;
}

$("botao-sair").addEventListener("click", async () => {
  await signOut(auth);
  mostrarView("inicio");
});

/* ---------------- Início ---------------- */

onAuthStateChanged(auth, async usuario => {
  usuarioAtual = usuario;

  $("saudacao").textContent = saudacaoDoDia();

  if (!usuario) {
    $("operador-nome").textContent = "Visitante";
    $("botao-avatar").textContent = "?";
  } else {
    const snap = await getDoc(doc(db, "perfis", usuario.uid)).catch(() => null);
    const nomePerfil = snap && snap.exists() ? snap.data().nome : null;
    const nome = nomePerfil || usuario.displayName || "Operador";

    $("operador-nome").textContent = primeiroNome(nome);
    $("botao-avatar").textContent = primeiroNome(nome).charAt(0).toUpperCase();
  }

  await montarConta(usuario);
});

/* ---------------- Início da execução ---------------- */

mostrarView("inicio");
carregarEventos();
carregarEquipes();