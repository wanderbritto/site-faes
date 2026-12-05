// FAES - Filiação de equipes e atletas (formulário em 3 etapas)

import { auth, db } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection,
  addDoc,
  doc,
  getDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const NOMES_MODALIDADE = {
  milsim: "MilSim",
  speedsoft: "Speedsoft",
  cqb: "CQB",
  "4fun": "4Fun"
};

const $ = id => document.getElementById(id);

let etapaAtual = 1;
let usuarioAtual = null;
let tipoEscolhido = "equipe";
let modalidades = [];

/* ---------------- Utilidades ---------------- */

function mostrarMensagem(texto, tipo) {
  const caixa = $("mensagem");
  caixa.textContent = texto;
  caixa.className = "mensagem-app " + tipo;
}

function limparMensagem() {
  const caixa = $("mensagem");
  caixa.textContent = "";
  caixa.className = "mensagem-app oculto";
}

function somenteDigitos(texto) {
  return String(texto || "").replace(/\D/g, "");
}

function emailValido(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

/* ---------------- Etapas ---------------- */

function mostrarEtapa(numero) {
  etapaAtual = numero;

  document.querySelectorAll(".etapa").forEach(secao => {
    secao.classList.toggle("oculto", Number(secao.dataset.etapa) !== numero);
  });

  document.querySelectorAll(".step").forEach(passo => {
    const n = Number(passo.dataset.step);
    passo.classList.toggle("ativo", n === numero);
    passo.classList.toggle("concluido", n < numero);
  });

  $("botao-voltar-etapa").hidden = numero === 1;
  $("botao-avancar").hidden = numero === 3;
  $("botao-enviar").hidden = numero !== 3;

  if (numero === 3) montarResumo();

  window.scrollTo({ top: 0, behavior: "smooth" });
}

/* ---------------- Tipo de filiação ---------------- */

function selecionarTipo(tipo) {
  tipoEscolhido = tipo;

  document.querySelectorAll(".tipo-card").forEach(card => {
    card.classList.toggle("selecionado", card.dataset.tipo === tipo);
  });

  const ehEquipe = tipo === "equipe";
  $("bloco-equipe").classList.toggle("oculto", !ehEquipe);
  $("bloco-atleta").classList.toggle("oculto", ehEquipe);
  $("dados-titulo").textContent = ehEquipe ? "Dados do responsável" : "Seus dados";
  $("step2-txt").textContent = ehEquipe ? "Equipe" : "Atleta";
}

$("tipo-grade").addEventListener("click", evento => {
  const card = evento.target.closest(".tipo-card");
  if (!card) return;
  selecionarTipo(card.dataset.tipo);
});

/* ---------------- Modalidades ---------------- */

$("chips-modalidades").addEventListener("click", evento => {
  const chip = evento.target.closest(".chip");
  if (!chip) return;

  const valor = chip.dataset.modalidade;
  const ativo = chip.classList.toggle("ativo");

  if (ativo) {
    if (!modalidades.includes(valor)) modalidades.push(valor);
  } else {
    modalidades = modalidades.filter(m => m !== valor);
  }
});

/* ---------------- Validação ---------------- */

function validarEtapa1() {
  const nome = $("campo-nome").value.trim();
  const cidade = $("campo-cidade").value.trim();
  const telefone = somenteDigitos($("campo-telefone").value);
  const email = $("campo-email").value.trim();

  if (nome.length < 3) {
    mostrarMensagem("Digite seu nome completo.", "erro");
    $("campo-nome").focus();
    return false;
  }

  if (!cidade) {
    mostrarMensagem("Informe a cidade.", "erro");
    $("campo-cidade").focus();
    return false;
  }

  if (telefone.length < 10 || telefone.length > 11) {
    mostrarMensagem("Informe um WhatsApp válido com DDD.", "erro");
    $("campo-telefone").focus();
    return false;
  }

  if (!emailValido(email)) {
    mostrarMensagem("Informe um e-mail válido.", "erro");
    $("campo-email").focus();
    return false;
  }

  return true;
}

function validarEtapa2() {
  if (tipoEscolhido === "equipe") {
    const nomeEquipe = $("campo-equipe-nome").value.trim();
    const membros = Number($("campo-equipe-membros").value);
    const cidadeEquipe = $("campo-equipe-cidade").value.trim();

    if (nomeEquipe.length < 3) {
      mostrarMensagem("Digite o nome da equipe.", "erro");
      $("campo-equipe-nome").focus();
      return false;
    }

    if (!Number.isInteger(membros) || membros < 2 || membros > 99) {
      mostrarMensagem("Informe a quantidade de membros (entre 2 e 99).", "erro");
      $("campo-equipe-membros").focus();
      return false;
    }

    if (!cidadeEquipe) {
      mostrarMensagem("Informe a cidade da equipe.", "erro");
      $("campo-equipe-cidade").focus();
      return false;
    }
  }

  if (!modalidades.length) {
    mostrarMensagem("Marque pelo menos uma modalidade.", "erro");
    return false;
  }

  return true;
}

/* ---------------- Resumo ---------------- */

function criarLinhaResumo(rotulo, valor) {
  const linha = document.createElement("p");
  linha.className = "resumo-linha";

  const strong = document.createElement("strong");
  strong.textContent = rotulo + ": ";
  linha.appendChild(strong);
  linha.appendChild(document.createTextNode(valor || "—"));

  return linha;
}

function montarResumo() {
  const resumo = $("resumo");
  resumo.innerHTML = "";

  resumo.appendChild(criarLinhaResumo("Tipo", tipoEscolhido === "equipe" ? "Equipe" : "Atleta individual"));
  resumo.appendChild(criarLinhaResumo("Nome", $("campo-nome").value.trim()));
  resumo.appendChild(criarLinhaResumo("Cidade", $("campo-cidade").value.trim()));
  resumo.appendChild(criarLinhaResumo("WhatsApp", $("campo-telefone").value.trim()));
  resumo.appendChild(criarLinhaResumo("E-mail", $("campo-email").value.trim()));

  if (tipoEscolhido === "equipe") {
    resumo.appendChild(criarLinhaResumo("Equipe", $("campo-equipe-nome").value.trim()));
    resumo.appendChild(criarLinhaResumo("Membros", $("campo-equipe-membros").value.trim()));
    resumo.appendChild(criarLinhaResumo("Cidade da equipe", $("campo-equipe-cidade").value.trim()));
  } else {
    const equipeAtual = $("campo-equipe-atual").value.trim();
    if (equipeAtual) resumo.appendChild(criarLinhaResumo("Equipe atual", equipeAtual));

    const experiencia = $("campo-experiencia").value.trim();
    if (experiencia) resumo.appendChild(criarLinhaResumo("Prática", experiencia));
  }

  const modalidadesTexto = modalidades.map(m => NOMES_MODALIDADE[m] || m).join(", ") || "Nenhuma";
  resumo.appendChild(criarLinhaResumo("Modalidades", modalidadesTexto));

  const observacoes = $("campo-observacoes").value.trim();
  if (observacoes) resumo.appendChild(criarLinhaResumo("Observações", observacoes));
}

/* ---------------- Navegação ---------------- */

$("botao-avancar").addEventListener("click", () => {
  limparMensagem();

  if (etapaAtual === 1) {
    if (!validarEtapa1()) return;
    mostrarEtapa(2);
    return;
  }

  if (etapaAtual === 2) {
    if (!validarEtapa2()) return;
    mostrarEtapa(3);
  }
});

$("botao-voltar-etapa").addEventListener("click", () => {
  limparMensagem();
  if (etapaAtual > 1) mostrarEtapa(etapaAtual - 1);
});

/* ---------------- Envio ---------------- */

function montarPedido() {
  const pedido = {
    tipo: tipoEscolhido,
    nome: $("campo-nome").value.trim(),
    cidade: $("campo-cidade").value.trim(),
    telefone: $("campo-telefone").value.trim(),
    email: $("campo-email").value.trim(),
    modalidades,
    observacoes: $("campo-observacoes").value.trim(),
    status: "pendente",
    criadoPor: usuarioAtual.uid,
    emailConta: usuarioAtual.email || "",
    criadoEm: serverTimestamp()
  };

  if (tipoEscolhido === "equipe") {
    pedido.nomeEquipe = $("campo-equipe-nome").value.trim();
    pedido.membros = Number($("campo-equipe-membros").value);
    pedido.cidadeEquipe = $("campo-equipe-cidade").value.trim();
  } else {
    pedido.equipeAtual = $("campo-equipe-atual").value.trim();
    pedido.experiencia = $("campo-experiencia").value.trim();
  }

  return pedido;
}

$("botao-enviar").addEventListener("click", async () => {
  limparMensagem();

  if (!usuarioAtual) {
    mostrarMensagem("Entre na sua conta para enviar o pedido de filiação.", "erro");
    return;
  }

  if (!$("campo-aceite").checked) {
    mostrarMensagem("Marque a confirmação antes de enviar.", "erro");
    return;
  }

  const botao = $("botao-enviar");
  botao.disabled = true;

  try {
    await addDoc(collection(db, "filiacoes"), montarPedido());

    $("form-filiacao").classList.add("oculto");
    $("stepper").classList.add("oculto");
    document.querySelector(".fil-hero").classList.add("oculto");
    $("tela-sucesso").classList.remove("oculto");
    $("topo-status").hidden = false;

    window.scrollTo({ top: 0, behavior: "smooth" });
  } catch (erro) {
    console.error(erro);
    mostrarMensagem(
      erro.code === "permission-denied"
        ? "Sem permissão para enviar. Confira se você está logado."
        : "Não foi possível enviar o pedido. Tente novamente.",
      "erro"
    );
    botao.disabled = false;
  }
});

/* ---------------- Login ---------------- */

onAuthStateChanged(auth, async usuario => {
  usuarioAtual = usuario;

  if (!usuario) {
    $("aviso-login").classList.remove("oculto");
    return;
  }

  $("aviso-login").classList.add("oculto");

  // Preenche com os dados que já existem na conta
  try {
    const snap = await getDoc(doc(db, "usuarios", usuario.uid));
    const dados = snap.exists() ? snap.data() : {};

    if (dados.nome) $("campo-nome").value = dados.nome;
    if (dados.telefone) $("campo-telefone").value = dados.telefone;
    if (dados.email || usuario.email) $("campo-email").value = dados.email || usuario.email;
    if (dados.organizacao && !$("campo-cidade").value) {
      // sem cidade na conta: mantém vazio para o usuário preencher
    }
  } catch (erro) {
    console.error(erro);
  }
});

/* ---------------- Início ---------------- */

selecionarTipo("equipe");
mostrarEtapa(1);