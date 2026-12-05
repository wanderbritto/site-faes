// FAES - Painel administrativo: eventos e filiações

import { auth, db } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  collection,
  doc,
  getDocs,
  query,
  updateDoc,
  serverTimestamp,
  where
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

/* Mesmo e-mail das regras do Firestore (isAdmin) */
const EMAIL_ADMIN = "wander.paula.britto@gmail.com";

const NOMES_MODALIDADE = {
  milsim: "MilSim",
  speedsoft: "Speedsoft",
  cqb: "CQB",
  "4fun": "4Fun"
};

const ROTULOS_TIPO_FILIACAO = {
  equipe: "Equipe",
  atleta: "Atleta individual"
};

const STATUS_TEXTO = {
  pendente: "Pendente",
  aprovado: "Aprovado",
  recusado: "Recusado"
};

const $ = id => document.getElementById(id);

let secaoAtiva = "eventos";
let statusAtivo = "pendente";
let eventos = [];
let filiacoes = [];
let usuarioAdmin = null;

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

function formatarData(iso) {
  if (!iso) return "Data a definir";
  const partes = String(iso).split("-");
  if (partes.length !== 3) return iso;
  const [ano, mes, dia] = partes;
  return `${dia}/${mes}/${ano}`;
}

function formatarEnvio(timestamp) {
  if (!timestamp || typeof timestamp.toDate !== "function") return "";
  return timestamp.toDate().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function normalizarModalidades(valor) {
  if (Array.isArray(valor)) return valor.map(m => String(m).trim().toLowerCase()).filter(Boolean);
  if (typeof valor === "string") return valor.split(",").map(m => m.trim().toLowerCase()).filter(Boolean);
  return [];
}

function modalidadesTexto(valor) {
  const lista = normalizarModalidades(valor);
  if (!lista.length) return "Nenhuma";
  return lista.map(m => NOMES_MODALIDADE[m] || m).join(", ");
}

function criarAviso(texto) {
  const aviso = document.createElement("div");
  aviso.className = "vazio-card";
  aviso.textContent = texto;
  return aviso;
}

function criarLinha(rotulo, valor) {
  const linha = document.createElement("p");
  linha.className = "adm-linha";

  const strong = document.createElement("strong");
  strong.textContent = rotulo + ": ";
  linha.appendChild(strong);
  linha.appendChild(document.createTextNode(valor || "—"));

  return linha;
}

function criarBotao(texto, classe, aoClicar) {
  const botao = document.createElement("button");
  botao.type = "button";
  botao.className = classe;
  botao.textContent = texto;
  botao.addEventListener("click", aoClicar);
  return botao;
}

/* ---------------- Cards: evento ---------------- */

function criarCardEvento(evento) {
  const card = document.createElement("article");
  card.className = "adm-card";

  const topo = document.createElement("div");
  topo.className = "adm-topo";

  const titulo = document.createElement("h3");
  titulo.className = "adm-titulo";
  titulo.textContent = evento.nome || "Evento sem nome";
  topo.appendChild(titulo);

  const selo = document.createElement("span");
  selo.className = "adm-selo adm-selo--" + (evento.status || "pendente");
  selo.textContent = STATUS_TEXTO[evento.status] || evento.status || "—";
  topo.appendChild(selo);

  card.appendChild(topo);

  card.appendChild(criarLinha("Data", `${formatarData(evento.data)}${evento.horario ? " às " + evento.horario : ""}`));
  card.appendChild(criarLinha("Local", [evento.local, evento.cidade].filter(Boolean).join(" · ")));
  card.appendChild(criarLinha("Modalidades", modalidadesTexto(evento.modalidades)));
  card.appendChild(criarLinha("Contato", evento.contato));

  if (evento.descricao) {
    const descricao = document.createElement("p");
    descricao.className = "adm-descricao";
    descricao.textContent = evento.descricao;
    card.appendChild(descricao);
  }

  if (evento.criadoEm) {
    card.appendChild(criarLinha("Enviado", formatarEnvio(evento.criadoEm)));
  }

  card.appendChild(criarAcoes("eventos", evento.id, evento.status));

  return card;
}

/* ---------------- Cards: filiação ---------------- */

function criarCardFiliacao(pedido) {
  const card = document.createElement("article");
  card.className = "adm-card";

  const topo = document.createElement("div");
  topo.className = "adm-topo";

  const titulo = document.createElement("h3");
  titulo.className = "adm-titulo";
  titulo.textContent = pedido.tipo === "equipe"
    ? (pedido.nomeEquipe || "Equipe sem nome")
    : (pedido.nome || "Atleta sem nome");
  topo.appendChild(titulo);

  const selo = document.createElement("span");
  selo.className = "adm-selo adm-selo--" + (pedido.status || "pendente");
  selo.textContent = STATUS_TEXTO[pedido.status] || pedido.status || "—";
  topo.appendChild(selo);

  card.appendChild(topo);

  card.appendChild(criarLinha("Tipo", ROTULOS_TIPO_FILIACAO[pedido.tipo] || pedido.tipo));
  card.appendChild(criarLinha("Responsável", pedido.nome));
  card.appendChild(criarLinha("Cidade", pedido.cidade));
  card.appendChild(criarLinha("WhatsApp", pedido.telefone));
  card.appendChild(criarLinha("E-mail", pedido.email));

  if (pedido.tipo === "equipe") {
    card.appendChild(criarLinha("Membros", pedido.membros ? String(pedido.membros) : ""));
    card.appendChild(criarLinha("Cidade da equipe", pedido.cidadeEquipe));
  } else {
    if (pedido.equipeAtual) card.appendChild(criarLinha("Equipe atual", pedido.equipeAtual));
    if (pedido.experiencia) card.appendChild(criarLinha("Prática", pedido.experiencia));
  }

  card.appendChild(criarLinha("Modalidades", modalidadesTexto(pedido.modalidades)));

  if (pedido.observacoes) {
    const obs = document.createElement("p");
    obs.className = "adm-descricao";
    obs.textContent = pedido.observacoes;
    card.appendChild(obs);
  }

  if (pedido.criadoEm) {
    card.appendChild(criarLinha("Enviado", formatarEnvio(pedido.criadoEm)));
  }

  card.appendChild(criarAcoes("filiacoes", pedido.id, pedido.status));

  return card;
}

/* ---------------- Ações ---------------- */

function criarAcoes(colecao, id, status) {
  const acoes = document.createElement("div");
  acoes.className = "adm-acoes";

  if (status !== "aprovado") {
    acoes.appendChild(criarBotao("Aprovar", "btn btn-ouro", () => mudarStatus(colecao, id, "aprovado")));
  }

  if (status !== "recusado") {
    acoes.appendChild(criarBotao("Recusar", "btn btn-vidro", () => mudarStatus(colecao, id, "recusado")));
  }

  if (status !== "pendente") {
    acoes.appendChild(criarBotao("Voltar a pendente", "btn btn-vidro", () => mudarStatus(colecao, id, "pendente")));
  }

  return acoes;
}

async function mudarStatus(colecao, id, novoStatus) {
  limparMensagem();

  try {
    await updateDoc(doc(db, colecao, id), {
      status: novoStatus,
      revisadoEm: serverTimestamp(),
      revisadoPor: usuarioAdmin ? usuarioAdmin.uid : null
    });

    const rotulo = colecao === "eventos" ? "Evento" : "Pedido de filiação";
    mostrarMensagem(`${rotulo} atualizado para "${STATUS_TEXTO[novoStatus]}".`, "sucesso");

    await carregarTudo();
  } catch (erro) {
    console.error(erro);
    mostrarMensagem(
      erro.code === "permission-denied"
        ? "Sem permissão para alterar. Confira se você entrou com a conta de administrador."
        : "Não foi possível atualizar. Tente novamente.",
      "erro"
    );
  }
}

/* ---------------- Carregamento ---------------- */

async function buscarColecao(nome) {
  const resultado = await getDocs(collection(db, nome));
  return resultado.docs.map(d => ({ id: d.id, ...d.data() }));
}

async function carregarTudo() {
  const lista = $("lista-admin");
  lista.innerHTML = '<div class="esqueleto"></div><div class="esqueleto"></div>';

  try {
    const [todosEventos, todasFiliacoes] = await Promise.all([
      buscarColecao("eventos"),
      buscarColecao("filiacoes")
    ]);

    eventos = todosEventos.sort((a, b) => (a.data || "9999").localeCompare(b.data || "9999"));
    filiacoes = todasFiliacoes.sort((a, b) => {
      const ta = a.criadoEm && a.criadoEm.toMillis ? a.criadoEm.toMillis() : 0;
      const tb = b.criadoEm && b.criadoEm.toMillis ? b.criadoEm.toMillis() : 0;
      return tb - ta;
    });

    atualizarContadores();
    renderizarLista();
  } catch (erro) {
    console.error(erro);
    lista.innerHTML = "";
    lista.appendChild(criarAviso("Não foi possível carregar os dados. Verifique a conexão."));
  }
}

function contarPorStatus(itens) {
  return {
    pendente: itens.filter(i => i.status === "pendente").length,
    aprovado: itens.filter(i => i.status === "aprovado").length,
    recusado: itens.filter(i => i.status === "recusado").length
  };
}

function atualizarContadores() {
  const contagem = contarPorStatus(secaoAtiva === "eventos" ? eventos : filiacoes);

  $("stat-pendentes").textContent = contagem.pendente;
  $("stat-aprovados").textContent = contagem.aprovado;
  $("stat-recusados").textContent = contagem.recusado;

  $("qtd-pendente").textContent = contagem.pendente;
  $("qtd-aprovado").textContent = contagem.aprovado;
  $("qtd-recusado").textContent = contagem.recusado;
}

function renderizarLista() {
  const lista = $("lista-admin");
  lista.innerHTML = "";

  const fonte = secaoAtiva === "eventos" ? eventos : filiacoes;
  const filtrados = fonte.filter(item => item.status === statusAtivo);

  if (!filtrados.length) {
    const nome = secaoAtiva === "eventos" ? "eventos" : "pedidos de filiação";
    const rotulo = STATUS_TEXTO[statusAtivo].toLowerCase();
    lista.appendChild(criarAviso(`Nenhum ${nome.slice(0, -1)} ${rotulo} no momento.`));
    return;
  }

  filtrados.forEach(item => {
    lista.appendChild(
      secaoAtiva === "eventos" ? criarCardEvento(item) : criarCardFiliacao(item)
    );
  });
}

/* ---------------- Eventos de interface ---------------- */

document.querySelectorAll(".seg-btn").forEach(botao => {
  botao.addEventListener("click", () => {
    secaoAtiva = botao.dataset.secao;

    document.querySelectorAll(".seg-btn").forEach(b => {
      const ativo = b === botao;
      b.classList.toggle("ativo", ativo);
      b.setAttribute("aria-selected", ativo ? "true" : "false");
    });

    limparMensagem();
    atualizarContadores();
    renderizarLista();
  });
});

document.querySelectorAll(".aba-status").forEach(botao => {
  botao.addEventListener("click", () => {
    statusAtivo = botao.dataset.status;

    document.querySelectorAll(".aba-status").forEach(b => {
      const ativo = b === botao;
      b.classList.toggle("ativa", ativo);
      b.setAttribute("aria-selected", ativo ? "true" : "false");
    });

    limparMensagem();
    renderizarLista();
  });
});

/* ---------------- Controle de acesso ---------------- */

onAuthStateChanged(auth, async usuario => {
  usuarioAdmin = usuario;

  const ehAdmin = !!usuario && usuario.email === EMAIL_ADMIN;

  $("aviso-acesso").classList.toggle("oculto", ehAdmin);
  $("area-admin").classList.toggle("oculto", !ehAdmin);

  if (!ehAdmin) return;

  await carregarTudo();
});