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

/* ---------------- Configuração ---------------- */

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

/* ---------------- Estado ---------------- */

let eventos = [];
let equipes = [];
let modalidadeAtiva = "";
let usuarioAtual = null;

/* ---------------- Utilidades ---------------- */

// "2026-12-05" vira "05/12"
function formatarData(iso) {
  if (!iso) return "A definir";
  const partes = String(iso).split("-");
  if (partes.length !== 3) return iso;
  const [ano, mes, dia] = partes;
  return `${dia}/${mes}`;
}

function formatarDataCompleta(iso) {
  if (!iso) return "Data a definir";
  const partes = String(iso).split("-");
  if (partes.length !== 3) return iso;
  const [ano, mes, dia] = partes;
  return `${dia}/${mes}/${ano}`;
}

// Aceita lista ou texto separado por vírgula
function normalizarModalidades(valor) {
  if (Array.isArray(valor)) {
    return valor.map(m => String(m).trim().toLowerCase()).filter(Boolean);
  }
  if (typeof valor === "string") {
    return valor.split(",").map(m => m.trim().toLowerCase()).filter(Boolean);
  }
  return [];
}

// Remove acentos e caixa para a busca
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

function inicialDe(nome) {
  return (String(nome || "").trim().charAt(0) || "?").toUpperCase();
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

function criarAviso(texto) {
  const aviso = document.createElement("p");
  aviso.className = "vazio";
  aviso.textContent = texto;
  return aviso;
}

/* ---------------- Navegação por abas ---------------- */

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

  // Guarda a aba atual na URL, para o botão voltar funcionar
  if (window.history && window.history.replaceState) {
    const url = new URL(window.location.href);
    url.searchParams.set("aba", nome);
    window.history.replaceState({}, "", url);
  }

  window.scrollTo({ top: 0, behavior: "auto" });
}

// Qualquer elemento com data-ir troca de aba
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
  data.textContent = destaque ? formatarDataCompleta(evento.data) : formatarData(evento.data);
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
    area.innerHTML = "";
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
    lista.appendChild(criarAviso(
      eventos.length
        ? "Nenhum evento nesta modalidade."
        : "Nenhum evento aprovado no momento."
    ));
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
    lista.appendChild(criarAviso("Não foi possível carregar os eventos. Verifique a conexão."));
  }
}

$("chips-modalidade").addEventListener("click", evento => {
  const chip = evento.target.closest(".chip");
  if (!chip) return;

  modalidadeAtiva = chip.dataset.modalidade || "";

  document.querySelectorAll(".chip").forEach(c => {
    c.classList.toggle("ativo", c === chip);
  });

  renderizarEventos();
});

/* ---------------- Equipes ---------------- */

function renderizarEquipes(filtro = "") {
  const lista = $("lista-equipes");
  lista.innerHTML = "";

  const busca = normalizarTexto(filtro);

  const filtradas = equipes.filter(equipe =>
    !busca ||
    normalizarTexto(equipe.nome).includes(busca) ||
    normalizarTexto(equipe.cidade).includes(busca)
  );

  if (!filtradas.length) {
    lista.appendChild(criarAviso(
      equipes.length
        ? "Nenhuma equipe encontrada para esta busca."
        : "Nenhuma equipe cadastrada no momento."
    ));
    return;
  }

  filtradas.forEach(equipe => {
    const card = document.createElement("article");
    card.className = "evento";

    const nome = document.createElement("h3");
    nome.className = "evento-nome";
    nome.textContent = equipe.nome || "Equipe";
    card.appendChild(nome);

    if (equipe.cidade) {
      const cidade = document.createElement("p");
      cidade.className = "evento-local";
      cidade.textContent = equipe.cidade + " – ES";
      card.appendChild(cidade);
    }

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
    // A pasta no repositório se chama "Dados" (D maiúsculo)
    const resposta = await fetch("Dados/equipes.json");
    if (!resposta.ok) throw new Error("Lista indisponível");

    equipes = await resposta.json();
    renderizarEquipes();
  } catch (erro) {
    console.error(erro);
    lista.innerHTML = "";
    lista.appendChild(criarAviso("Não foi possível carregar as equipes."));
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

  // Conta (nome, tipo, equipe) fica em "usuarios"
  let dados = null;
  try {
    const snap = await getDoc(doc(db, "usuarios", usuario.uid));
    dados = snap.exists() ? snap.data() : null;
  } catch (erro) {
    console.error(erro);
  }

  // Nome público vem do perfil, se existir
  let nomePerfil = null;
  try {
    const snapPerfil = await getDoc(doc(db, "perfis", usuario.uid));
    if (snapPerfil.exists()) nomePerfil = snapPerfil.data().nome || null;
  } catch (erro) {
    console.error(erro);
  }

  const nome = nomePerfil || (dados && dados.nome) || usuario.displayName || usuario.email || "Operador";

  $("conta-titulo").textContent = "Olá, " + primeiroNome(nome);
  $("perfil-avatar").textContent = inicialDe(nome);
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

/* ---------------- Início da execução ---------------- */

onAuthStateChanged(auth, async usuario => {
  usuarioAtual = usuario;

  $("saudacao").textContent = saudacaoDoDia();

  if (!usuario) {
    $("operador-nome").textContent = "Visitante";
    $("botao-avatar").textContent = "?";
  } else {
    let nome = usuario.displayName || "Operador";

    try {
      const snap = await getDoc(doc(db, "perfis", usuario.uid));
      if (snap.exists() && snap.data().nome) nome = snap.data().nome;
    } catch (erro) {
      console.error(erro);
    }

    $("operador-nome").textContent = primeiroNome(nome);
    $("botao-avatar").textContent = inicialDe(nome);
  }

  await montarConta(usuario);
});

// Aba inicial: lê ?aba= da URL (padrão: inicio)
const abaInicial = new URLSearchParams(window.location.search).get("aba");
const abasValidas = ["inicio", "eventos", "equipes", "conta"];
mostrarView(abasValidas.includes(abaInicial) ? abaInicial : "inicio");

carregarEventos();
carregarEquipes();