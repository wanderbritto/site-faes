// FAES - Cadastro e consulta de um equipamento

import { auth, db } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection,
  doc,
  getDoc,
  addDoc,
  setDoc,
  deleteDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const CLASSES = {
  sniper: "Sniper",
  assalto: "Assalto",
  dmr: "DMR",
  gbbr: "GBBR",
  gbb: "GBB",
  suporte: "Suporte",
  speed: "Speed"
};

const $ = id => document.getElementById(id);
const idEquipamento = new URLSearchParams(window.location.search).get("id");

let usuarioAtual = null;
let equipamentoAtual = null;

/* ---------- Utilidades ---------- */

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

function formatarData(timestamp) {
  if (!timestamp || typeof timestamp.toDate !== "function") return "Data não informada";
  return timestamp.toDate().toLocaleDateString("pt-BR");
}

/* ---------- Modo da página ---------- */

function modoNovo() {
  $("titulo-pagina").textContent = "Novo equipamento";
  $("subtitulo-pagina").textContent = "Cadastre seu equipamento e guarde a nota fiscal.";
  $("botao-excluir").classList.add("oculto");
  $("topo-classe").hidden = true;
}

function modoEdicao() {
  $("titulo-pagina").textContent = "Meu equipamento";
  $("subtitulo-pagina").textContent = "Informações e nota fiscal do equipamento.";
  $("botao-salvar").textContent = "Salvar alterações";
  $("botao-excluir").classList.remove("oculto");
}

/* ---------- Carregar equipamento ---------- */

async function carregarEquipamento(usuario) {
  const snap = await getDoc(doc(db, "usuarios", usuario.uid, "equipamentos", idEquipamento));

  if (!snap.exists()) {
    mostrarMensagem("Equipamento não encontrado. Volte para a lista.", "erro");
    modoNovo();
    return;
  }

  equipamentoAtual = { id: snap.id, ...snap.data() };

  $("campo-marca").value = equipamentoAtual.marca || "";
  $("campo-modelo").value = equipamentoAtual.modelo || "";
  $("campo-classe").value = equipamentoAtual.classe || "";
  $("campo-serie").value = equipamentoAtual.serie || "";
  $("campo-observacoes").value = equipamentoAtual.observacoes || "";

  if (equipamentoAtual.classe) {
    $("topo-classe").textContent = CLASSES[equipamentoAtual.classe] || equipamentoAtual.classe;
    $("topo-classe").hidden = false;
  }

  modoEdicao();
  renderizarNota(equipamentoAtual);
}

/* ---------- Nota fiscal ---------- */

function renderizarNota(equipamento) {
  const bloco = $("nota-salva");
  const nota = equipamento && equipamento.nota;

  if (nota && nota.nome) {
    $("nota-nome").textContent = nota.nome;
    $("nota-data").textContent = "Enviada em " + formatarData(nota.enviadaEm);
    bloco.classList.remove("oculto");
  } else {
    bloco.classList.add("oculto");
  }
}

/* ---------- Salvar ---------- */

async function salvar() {
  limparMensagem();

  const usuario = auth.currentUser;
  if (!usuario) {
    mostrarMensagem("Entre na sua conta para salvar.", "erro");
    return;
  }

  const marca = $("campo-marca").value.trim();
  const modelo = $("campo-modelo").value.trim();
  const classe = $("campo-classe").value;
  const serie = $("campo-serie").value.trim();
  const observacoes = $("campo-observacoes").value.trim();

  if (!marca || !modelo || !classe) {
    mostrarMensagem("Preencha marca, modelo e classe do equipamento.", "erro");
    return;
  }

  const dados = {
    marca,
    modelo,
    classe,
    serie,
    observacoes,
    atualizadoEm: serverTimestamp()
  };

  const botao = $("botao-salvar");
  botao.disabled = true;
  mostrarMensagem("Salvando…", "sucesso");

  try {
    if (idEquipamento && equipamentoAtual) {
      await setDoc(
        doc(db, "usuarios", usuario.uid, "equipamentos", idEquipamento),
        dados,
        { merge: true }
      );
    } else {
      const novo = await addDoc(collection(db, "usuarios", usuario.uid, "equipamentos"), {
        ...dados,
        criadoEm: serverTimestamp()
      });
      // Troca a URL para o equipamento recém-criado
      window.history.replaceState({}, "", "equipamento.html?id=" + novo.id);
    }

    mostrarMensagem("Equipamento salvo com sucesso!", "sucesso");

    setTimeout(() => {
      window.location.href = "conta.html";
    }, 900);
  } catch (erro) {
    console.error(erro);
    mostrarMensagem(
      erro.code === "permission-denied"
        ? "Sem permissão para salvar. Confira se você está logado."
        : "Não foi possível salvar. Tente novamente.",
      "erro"
    );
    botao.disabled = false;
  }
}

$("botao-salvar").addEventListener("click", salvar);

/* ---------- Excluir ---------- */

$("botao-excluir").addEventListener("click", async () => {
  limparMensagem();

  const usuario = auth.currentUser;
  if (!usuario || !idEquipamento) return;

  if (!confirm("Excluir este equipamento? Esta ação não pode ser desfeita.")) return;

  const botao = $("botao-excluir");
  botao.disabled = true;

  try {
    await deleteDoc(doc(db, "usuarios", usuario.uid, "equipamentos", idEquipamento));
    mostrarMensagem("Equipamento excluído.", "sucesso");
    setTimeout(() => {
      window.location.href = "conta.html";
    }, 800);
  } catch (erro) {
    console.error(erro);
    mostrarMensagem("Não foi possível excluir o equipamento.", "erro");
    botao.disabled = false;
  }
});

/* ---------- Login ---------- */

onAuthStateChanged(auth, async usuario => {
  if (!usuario) {
    usuarioAtual = null;
    $("aviso-login").classList.remove("oculto");
    $("area-form").classList.add("oculto");
    return;
  }

  usuarioAtual = usuario;
  $("aviso-login").classList.add("oculto");
  $("area-form").classList.remove("oculto");

  if (idEquipamento) {
    try {
      await carregarEquipamento(usuario);
    } catch (erro) {
      console.error(erro);
      mostrarMensagem("Não foi possível carregar o equipamento.", "erro");
    }
  } else {
    modoNovo();
    renderizarNota(null);
  }
});