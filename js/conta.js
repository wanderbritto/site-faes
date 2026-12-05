// FAES - Minha conta (dados do operador e equipamento)
// A área de nota fiscal está pronta, mas o envio será ativado depois.

import { auth, db } from "./firebase.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const IDADE_MINIMA = 10;
const IDADE_MAXIMA = 99;
const LIMITE_EQUIPAMENTOS = 1000;

const $ = (id) => document.getElementById(id);

/* ---------- Mensagens ---------- */

function mostrarMensagem(idCaixa, texto, tipo) {
  const caixa = $(idCaixa);
  caixa.textContent = texto;
  caixa.className = "mensagem-app " + tipo;
}

function limparMensagem(idCaixa) {
  const caixa = $(idCaixa);
  caixa.textContent = "";
  caixa.className = "mensagem-app oculto";
}

/* ---------- Carregar dados ---------- */

async function carregarPerfil(usuario) {
  const perfilSnap = await getDoc(doc(db, "perfis", usuario.uid));
  const perfil = perfilSnap.exists() ? perfilSnap.data() : {};

  let conta = {};
  try {
    const contaSnap = await getDoc(doc(db, "usuarios", usuario.uid));
    if (contaSnap.exists()) conta = contaSnap.data();
  } catch (erro) {
    console.error(erro);
  }

  const equipamento = perfil.equipamento || {};

  $("campo-nome").value = perfil.nome || conta.nome || usuario.displayName || "";
  $("campo-equipe").value = perfil.equipe || conta.equipe || "";
  $("campo-cidade").value = perfil.cidade || "";
  $("campo-idade").value = perfil.idade || "";
  $("campo-equipamentos").value = perfil.equipamentos || "";
  $("equip-marca").value = equipamento.marca || "";
  $("equip-modelo").value = equipamento.modelo || "";
  $("equip-classe").value = equipamento.classe || "";

  const inicial = ($("campo-nome").value || usuario.email || "?").trim().charAt(0).toUpperCase();
  $("topo-avatar").textContent = inicial;
}

/* ---------- Salvar perfil ---------- */

$("form-conta").addEventListener("submit", async (evento) => {
  evento.preventDefault();
  limparMensagem("mensagem-conta");

  const usuario = auth.currentUser;
  if (!usuario) {
    mostrarMensagem("mensagem-conta", "Entre na sua conta para salvar.", "erro");
    return;
  }

  const nome = $("campo-nome").value.trim();
  const equipe = $("campo-equipe").value.trim();
  const cidade = $("campo-cidade").value.trim();
  const idadeTexto = $("campo-idade").value.trim();
  const equipamentos = $("campo-equipamentos").value.trim();

  const equipamento = {
    marca: $("equip-marca").value.trim(),
    modelo: $("equip-modelo").value.trim(),
    classe: $("equip-classe").value
  };

  if (!nome) {
    mostrarMensagem("mensagem-conta", "Digite seu nome.", "erro");
    return;
  }

  let idade = null;
  if (idadeTexto) {
    idade = Number(idadeTexto);
    if (!Number.isInteger(idade) || idade < IDADE_MINIMA || idade > IDADE_MAXIMA) {
      mostrarMensagem(
        "mensagem-conta",
        `A idade precisa estar entre ${IDADE_MINIMA} e ${IDADE_MAXIMA} anos.`,
        "erro"
      );
      return;
    }
  }

  if (equipamentos.length > LIMITE_EQUIPAMENTOS) {
    mostrarMensagem(
      "mensagem-conta",
      `A descrição de equipamentos pode ter no máximo ${LIMITE_EQUIPAMENTOS} caracteres.`,
      "erro"
    );
    return;
  }

  const botao = $("form-conta").querySelector("button[type='submit']");
  botao.disabled = true;

  try {
    await setDoc(
      doc(db, "perfis", usuario.uid),
      {
        uid: usuario.uid,
        nome,
        equipe,
        cidade,
        idade,
        equipamentos,
        equipamento,
        atualizadoEm: serverTimestamp()
      },
      { merge: true }
    );

    mostrarMensagem("mensagem-conta", "Perfil salvo com sucesso!", "sucesso");
  } catch (erro) {
    console.error(erro);
    mostrarMensagem(
      "mensagem-conta",
      erro.code === "permission-denied"
        ? "Sem permissão para salvar. Confira se você está logado."
        : "Não foi possível salvar. Tente novamente.",
      "erro"
    );
  } finally {
    botao.disabled = false;
  }
});

/* ---------- Envio de nota fiscal (desativado por enquanto) ---------- */

$("form-nota").addEventListener("submit", (evento) => {
  evento.preventDefault();
  // Sem ação: o envio será ativado quando o armazenamento privado estiver disponível.
});

/* ---------- Sair ---------- */

$("botao-sair-conta").addEventListener("click", () => signOut(auth));

/* ---------- Controle de login ---------- */

onAuthStateChanged(auth, async (usuario) => {
  if (!usuario) {
    $("area-visitante").classList.remove("oculto");
    $("area-logado").classList.add("oculto");
    $("topo-avatar").textContent = "?";
    return;
  }

  $("area-visitante").classList.add("oculto");
  $("area-logado").classList.remove("oculto");

  try {
    await carregarPerfil(usuario);
  } catch (erro) {
    console.error(erro);
    mostrarMensagem("mensagem-conta", "Não foi possível carregar seus dados.", "erro");
  }
});