// FAES - Painel da conta: perfil, dados e lista de equipamentos

import { auth, db } from "./firebase.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const EMAIL_ADMIN = "wander.paula.britto@gmail.com";
const IDADE_MINIMA = 10;
const IDADE_MAXIMA = 99;

const ROTULOS_TIPO = {
  operador: "Operador de equipe",
  "dono-campo": "Dono de campo",
  organizador: "Organizador de eventos"
};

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

/* ---------- Utilidades ---------- */

function primeiroNome(nome) {
  return String(nome || "").trim().split(/\s+/)[0] || "Operador";
}

function inicialDe(nome) {
  return (String(nome || "").trim().charAt(0) || "?").toUpperCase();
}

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

/* ---------- Dados do perfil ---------- */

async function carregarDados(usuario) {
  let perfil = {};
  let conta = {};

  try {
    const snapPerfil = await getDoc(doc(db, "perfis", usuario.uid));
    if (snapPerfil.exists()) perfil = snapPerfil.data();
  } catch (erro) {
    console.error(erro);
  }

  try {
    const snapConta = await getDoc(doc(db, "usuarios", usuario.uid));
    if (snapConta.exists()) conta = snapConta.data();
  } catch (erro) {
    console.error(erro);
  }

  const nome = perfil.nome || conta.nome || usuario.displayName || usuario.email || "Operador";

  $("topo-nome").textContent = primeiroNome(nome);
  $("topo-avatar").textContent = inicialDe(nome);
  $("perfil-avatar").textContent = inicialDe(nome);
  $("perfil-nome").textContent = nome;
  $("perfil-email").textContent = usuario.email || "—";

  $("perfil-tipo").textContent = conta.tipo
    ? (ROTULOS_TIPO[conta.tipo] || conta.tipo)
    : "Conta FAES";

  const equipe = perfil.equipe || conta.equipe || "";
  const tagEquipe = $("perfil-equipe");
  if (equipe) {
    tagEquipe.textContent = equipe;
    tagEquipe.hidden = false;
  } else {
    tagEquipe.hidden = true;
  }

  $("campo-nome").value = nome;
  $("campo-equipe").value = equipe;
  $("campo-cidade").value = perfil.cidade || "";
  $("campo-idade").value = perfil.idade || "";

  $("link-admin").hidden = usuario.email !== EMAIL_ADMIN;
}

/* ---------- Edição dos dados ---------- */

$("botao-editar-dados").addEventListener("click", () => {
  const bloco = $("bloco-dados");
  const abrir = bloco.classList.contains("oculto");
  bloco.classList.toggle("oculto", !abrir);
  $("botao-editar-dados").textContent = abrir ? "Fechar" : "Editar meus dados";

  if (abrir) {
    bloco.scrollIntoView({ behavior: "smooth", block: "start" });
  }
});

$("form-dados").addEventListener("submit", async evento => {
  evento.preventDefault();
  limparMensagem("mensagem-dados");

  const usuario = auth.currentUser;
  if (!usuario) {
    mostrarMensagem("mensagem-dados", "Entre na sua conta para salvar.", "erro");
    return;
  }

  const nome = $("campo-nome").value.trim();
  const equipe = $("campo-equipe").value.trim();
  const cidade = $("campo-cidade").value.trim();
  const idadeTexto = $("campo-idade").value.trim();

  if (!nome) {
    mostrarMensagem("mensagem-dados", "Digite seu nome.", "erro");
    return;
  }

  let idade = null;
  if (idadeTexto) {
    idade = Number(idadeTexto);
    if (!Number.isInteger(idade) || idade < IDADE_MINIMA || idade > IDADE_MAXIMA) {
      mostrarMensagem("mensagem-dados", `A idade precisa estar entre ${IDADE_MINIMA} e ${IDADE_MAXIMA} anos.`, "erro");
      return;
    }
  }

  const botao = $("form-dados").querySelector("button[type='submit']");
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
        atualizadoEm: serverTimestamp()
      },
      { merge: true }
    );

    $("perfil-nome").textContent = nome;
    $("topo-nome").textContent = primeiroNome(nome);
    $("perfil-avatar").textContent = inicialDe(nome);
    $("topo-avatar").textContent = inicialDe(nome);

    mostrarMensagem("mensagem-dados", "Dados salvos com sucesso!", "sucesso");
  } catch (erro) {
    console.error(erro);
    mostrarMensagem(
      "mensagem-dados",
      erro.code === "permission-denied"
        ? "Sem permissão para salvar. Confira se você está logado."
        : "Não foi possível salvar. Tente novamente.",
      "erro"
    );
  } finally {
    botao.disabled = false;
  }
});

/* ---------- Equipamentos ---------- */

function criarCardEquipamento(equipamento) {
  const item = document.createElement("a");
  item.className = "equip-card";
  item.href = "equipamento.html?id=" + encodeURIComponent(equipamento.id);

  const topo = document.createElement("div");
  topo.className = "equip-topo";

  const nome = document.createElement("h3");
  nome.className = "equip-nome";
  nome.textContent = [equipamento.marca, equipamento.modelo].filter(Boolean).join(" ") || "Equipamento";
  topo.appendChild(nome);

  if (equipamento.classe) {
    const classe = document.createElement("span");
    classe.className = "etiqueta-classe";
    classe.textContent = CLASSES[equipamento.classe] || equipamento.classe;
    topo.appendChild(classe);
  }

  item.appendChild(topo);

  if (equipamento.serie) {
    const serie = document.createElement("p");
    serie.className = "equip-linha";
    serie.textContent = "Série: " + equipamento.serie;
    item.appendChild(serie);
  }

  const nota = document.createElement("p");
  nota.className = "equip-status";
  if (equipamento.nota && equipamento.nota.nome) {
    nota.textContent = "Nota fiscal salva";
    nota.classList.add("equip-status--ok");
  } else {
    nota.textContent = "Sem nota fiscal";
    nota.classList.add("equip-status--pendente");
  }
  item.appendChild(nota);

  const seta = document.createElement("span");
  seta.className = "equip-seta";
  seta.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>';
  item.appendChild(seta);

  return item;
}

async function carregarEquipamentos(usuario) {
  const lista = $("lista-equipamentos");

  try {
    const snap = await getDocs(collection(db, "usuarios", usuario.uid, "equipamentos"));

    const equipamentos = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => {
        const ta = a.criadoEm && a.criadoEm.toMillis ? a.criadoEm.toMillis() : 0;
        const tb = b.criadoEm && b.criadoEm.toMillis ? b.criadoEm.toMillis() : 0;
        return tb - ta;
      });

    lista.innerHTML = "";

    $("contador-equipamentos").textContent = equipamentos.length === 0
      ? "Nenhum equipamento cadastrado"
      : equipamentos.length === 1
        ? "1 equipamento cadastrado"
        : `${equipamentos.length} equipamentos cadastrados`;

    if (equipamentos.length === 0) {
      const vazio = document.createElement("div");
      vazio.className = "vazio-card";
      vazio.innerHTML = "<p>Cadastre seu primeiro equipamento para guardar a nota fiscal e consultar quando precisar.</p>";
      lista.appendChild(vazio);
      return;
    }

    equipamentos.forEach(eq => lista.appendChild(criarCardEquipamento(eq)));
  } catch (erro) {
    console.error(erro);
    lista.innerHTML = "";
    const vazio = document.createElement("div");
    vazio.className = "vazio-card";
    vazio.textContent = "Não foi possível carregar seus equipamentos.";
    lista.appendChild(vazio);
    $("contador-equipamentos").textContent = "";
  }
}

/* ---------- Sair ---------- */

$("botao-sair").addEventListener("click", async () => {
  await signOut(auth);
  window.location.href = "app.html";
});

/* ---------- Início ---------- */

onAuthStateChanged(auth, async usuario => {
  if (!usuario) {
    $("area-visitante").classList.remove("oculto");
    $("area-logado").classList.add("oculto");
    $("topo-nome").textContent = "Visitante";
    $("topo-avatar").textContent = "?";
    return;
  }

  $("area-visitante").classList.add("oculto");
  $("area-logado").classList.remove("oculto");

  await carregarDados(usuario);
  await carregarEquipamentos(usuario);
});