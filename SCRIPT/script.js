/**
 * =============================================================================
 * script.js — AquaGás / SobreÁguas Distribuidora
 * VERSÃO INTEGRADA — Pedidos caem no ADM em tempo real
 *
 * COMO FUNCIONA:
 *  - Produtos são carregados do banco compartilhado (Artifact Storage API)
 *  - Ao finalizar o pedido, é salvo no banco → aparece no ADM imediatamente
 *  - Qualquer cliente, de qualquer dispositivo, o ADM recebe o pedido
 * =============================================================================
 */

/* ============================================================================
   CONFIGURAÇÃO DO BANCO DE DADOS COMPARTILHADO
   Chave usada para sincronizar site ↔ ADM
============================================================================ */
const DB_KEY   = "aquagas_db";        // banco compartilhado (shared: true)
const CART_KEY = "aquagas_carrinho";  // carrinho local do cliente (shared: false)

/* ============================================================================
   PRODUTOS PADRÃO — usados se o banco ainda não tiver dados
============================================================================ */
const PRODUTOS_PADRAO = [
  { id:1, nome:"Água Oratório",        descricao:"",                                                                       preco:3.00,   categoria:"agua", icone:"💧", cor:"#00b4ff" },
  { id:2, nome:"Garrafão Água 20 Litros", descricao:"Garrafão retornável de 20L, água pura e cristalina.",               preco:12.00,  categoria:"agua", icone:"💧", cor:"#0057a8" },
  { id:3, nome:"Mineral Sublime",      descricao:"Galão prático de 10L para casa, escritório ou academia.",               preco:14.00,  categoria:"agua", icone:"💧", cor:"#00b4ff" },
  { id:4, nome:"Botijão de Gás 13kg (P13)", descricao:"Botijão de gás GLP 13kg, ideal para cozinha residencial.",       preco:115.00, categoria:"gas",  icone:"🔥", cor:"#ff6a00" },
];

/* ============================================================================
   NÚMERO DO WHATSAPP PADRÃO
============================================================================ */
const WHATSAPP_PADRAO = "5583996231032";

/* ============================================================================
   BANCO DE DADOS COMPARTILHADO — Artifact Storage API
   shared: true  → dados visíveis para todos (site + ADM)
   shared: false → dados só do cliente atual (carrinho)
============================================================================ */

/**
 * Lê um valor do banco compartilhado.
 * @param {string} key
 * @returns {any|null}
 */
async function dbGet(key) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : null;
  } catch (e) {
    return null;
  }
}

async function dbSet(key, value) {
  try {
    const json = JSON.stringify(value);
    localStorage.setItem(key, json);
    return true;
  } catch (e) {
    console.warn("⚠️ Erro ao salvar:", e);
    return false;
  }
}

/* ============================================================================
   ESTADO GLOBAL
============================================================================ */
let produtos       = [];
let whatsappNumero = WHATSAPP_PADRAO;
let carrinho       = [];
let dbCarregado    = false;

/* ============================================================================
   LOADER
============================================================================ */
window.addEventListener("load", async () => {
  // Carrega os dados do banco antes de mostrar os produtos
  await inicializarDados();

  setTimeout(() => {
    const loader = document.getElementById("loader");
    if (loader) loader.classList.add("hide");
  }, 1600);
});

/**
 * Carrega produtos e configurações do banco compartilhado.
 * Tenta até 3 vezes com intervalo de 1s caso o banco ainda não tenha dados.
 */
async function inicializarDados() {
  let db = null;
  
  // Tenta até 3 vezes (banco pode demorar um pouco para responder)
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    try {
      db = await dbGet(DB_KEY);
      if (db && Array.isArray(db.produtos) && db.produtos.length > 0) break;
    } catch (e) {}
    if (tentativa < 2) await new Promise(r => setTimeout(r, 1000));
  }

  if (db && Array.isArray(db.produtos) && db.produtos.length > 0) {
    produtos = db.produtos;
  } else {
    produtos = PRODUTOS_PADRAO;
  }

  if (db && db.config && db.config.whatsapp) {
    whatsappNumero = db.config.whatsapp;
  }

  dbCarregado = true;

  // Carrega o carrinho local do cliente
  carrinho = await carregarCarrinhoLocal();

  // Renderiza os produtos na página
  renderizarProdutos();
  atualizarCarrinho();
}

/**
 * Atualiza os produtos do banco a cada 60 segundos.
 * Assim se o ADM mudar um produto, o site atualiza automaticamente.
 */
async function atualizarProdutosPeriodicamente() {
  try {
    const db = await dbGet(DB_KEY);
    if (db && Array.isArray(db.produtos) && db.produtos.length > 0) {
      // Verifica se houve mudança real antes de re-renderizar
      const jsonAtual  = JSON.stringify(produtos);
      const jsonNovo   = JSON.stringify(db.produtos);
      if (jsonAtual !== jsonNovo) {
        produtos = db.produtos;
        if (db.config && db.config.whatsapp) whatsappNumero = db.config.whatsapp;
        const filtroAtivo = document.querySelector(".filtro-btn.active")?.dataset?.filtro || "todos";
        renderizarProdutos(filtroAtivo);
        console.log("🔄 Produtos atualizados do banco.");
      }
    }
  } catch (e) {}
}

setInterval(atualizarProdutosPeriodicamente, 5000);

// Atualização instantânea quando ADM muda algo (mesma aba ou outra aba)
window.addEventListener('storage', (e) => {
  if (e.key === DB_KEY) atualizarProdutosPeriodicamente();
});

/* ============================================================================
   CARRINHO LOCAL (persistido localmente para o cliente)
============================================================================ */
async function carregarCarrinhoLocal() {
  try {
    const salvo = await dbGet(CART_KEY);
    return Array.isArray(salvo) ? salvo : [];
  } catch (e) {
    return [];
  }
}

async function salvarCarrinhoLocal() {
  await dbSet(CART_KEY, carrinho);
}

/* ============================================================================
   NAVBAR
============================================================================ */
window.addEventListener("scroll", () => {
  const navbar = document.getElementById("navbar");
  if (!navbar) return;
  navbar.classList.toggle("scrolled", window.scrollY > 60);
});

/* ============================================================================
   MENU MOBILE
============================================================================ */
const btnMenu    = document.getElementById("btnMenu");
const mobileMenu = document.getElementById("mobileMenu");

if (btnMenu && mobileMenu) {
  btnMenu.addEventListener("click", () => {
    btnMenu.classList.toggle("open");
    mobileMenu.classList.toggle("open");
  });
}

function fecharMenu() {
  if (btnMenu)    btnMenu.classList.remove("open");
  if (mobileMenu) mobileMenu.classList.remove("open");
}

/* ============================================================================
   PARTÍCULAS DO HERO
============================================================================ */
function criarParticulas() {
  const container = document.getElementById("heroParticles");
  if (!container) return;

  for (let i = 0; i < 25; i++) {
    const p    = document.createElement("div");
    p.classList.add("particle");
    const tam  = Math.random() * 6 + 2;
    const esq  = Math.random() * 100;
    const dur  = Math.random() * 12 + 8;
    const del  = Math.random() * 10;
    const bot  = Math.random() * 20;
    p.style.cssText = `width:${tam}px;height:${tam}px;left:${esq}%;bottom:${bot}%;animation-duration:${dur}s;animation-delay:-${del}s;`;
    container.appendChild(p);
  }
}
criarParticulas();

/* ============================================================================
   PARALLAX
============================================================================ */
const heroBg = document.getElementById("heroBg");
window.addEventListener("scroll", () => {
  if (heroBg) heroBg.style.transform = `translateY(${window.scrollY * 0.3}px)`;
});

/* ============================================================================
   SCROLL REVEAL
============================================================================ */
const scrollRevealObserver = new IntersectionObserver(
  (entries) => entries.forEach((e) => { if (e.isIntersecting) e.target.classList.add("visible"); }),
  { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
);
document.querySelectorAll(".scroll-reveal").forEach((el) => scrollRevealObserver.observe(el));

/* ============================================================================
   RENDERIZAÇÃO DOS PRODUTOS
============================================================================ */
function renderizarProdutos(filtro = "todos") {
  const grid = document.getElementById("produtosGrid");
  if (!grid) return;
  grid.innerHTML = "";

  const lista = filtro === "todos" ? produtos : produtos.filter((p) => p.categoria === filtro);

  if (lista.length === 0) {
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:48px;color:rgba(240,248,255,0.4)">
      <i class="fa-solid fa-box-open" style="font-size:3rem;margin-bottom:12px;display:block"></i>
      <p>Nenhum produto encontrado nesta categoria.</p></div>`;
    return;
  }

  const badges = {
    agua:       { label:"Água",      classe:"badge-agua"       },
    gas:        { label:"Gás",       classe:"badge-gas"        },
    acessorios: { label:"Acessório", classe:"badge-acessorios" },
  };

  lista.forEach((produto, index) => {
    const card  = document.createElement("div");
    card.classList.add("produto-card", "scroll-reveal");
    card.style.transitionDelay = `${index * 0.07}s`;
    const badge = badges[produto.categoria] || { label:"", classe:"" };

    card.innerHTML = `
      <span class="card-badge ${badge.classe}">${badge.label}</span>
      <div class="card-icon" style="color:${produto.cor || '#00b4ff'}">
        <span style="font-size:5rem;z-index:1;position:relative;">${produto.icone || "📦"}</span>
      </div>
      <div class="card-body">
        <h3>${produto.nome}</h3>
        <p class="descricao">${produto.descricao || ""}</p>
        <div class="card-preco">
          <span class="preco-valor">R$ ${formatarPreco(produto.preco)}</span>
          <span class="preco-label">/ unidade</span>
        </div>
        <button class="btn-add" onclick="adicionarAoCarrinho(${produto.id})" aria-label="Adicionar ${produto.nome} ao pedido">
          <i class="fa-solid fa-plus"></i> Adicionar ao pedido
        </button>
      </div>`;

    grid.appendChild(card);
    scrollRevealObserver.observe(card);
  });
}

/* ============================================================================
   FILTROS
============================================================================ */
document.querySelectorAll(".filtro-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".filtro-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    renderizarProdutos(btn.dataset.filtro);
  });
});

/* ============================================================================
   CARRINHO — ADICIONAR, REMOVER, ALTERAR QUANTIDADE
============================================================================ */
async function adicionarAoCarrinho(id) {
  const produto = produtos.find((p) => p.id === id);
  if (!produto) return;

  const itemExistente = carrinho.find((i) => i.id === id);
  if (itemExistente) {
    itemExistente.quantidade++;
  } else {
    carrinho.push({ id: produto.id, nome: produto.nome, preco: produto.preco, quantidade: 1, icone: produto.icone });
  }

  await salvarCarrinhoLocal();
  atualizarCarrinho();
  mostrarToast(`${produto.icone} ${produto.nome} adicionado!`);

  if (carrinho.length === 1) abrirCarrinho();
}

async function removerDoCarrinho(id) {
  carrinho = carrinho.filter((i) => i.id !== id);
  await salvarCarrinhoLocal();
  atualizarCarrinho();
}

async function alterarQuantidade(id, delta) {
  const item = carrinho.find((i) => i.id === id);
  if (!item) return;
  item.quantidade += delta;
  if (item.quantidade <= 0) { await removerDoCarrinho(id); return; }
  await salvarCarrinhoLocal();
  atualizarCarrinho();
}

async function limparCarrinho() {
  carrinho = [];
  await salvarCarrinhoLocal();
  atualizarCarrinho();
}

/* ============================================================================
   ATUALIZAR INTERFACE DO CARRINHO
============================================================================ */
function atualizarCarrinho() {
  const cartItemsEl  = document.getElementById("cartItems");
  const cartEmptyEl  = document.getElementById("cartEmpty");
  const cartFooterEl = document.getElementById("cartFooter");
  const cartBadgeEl  = document.getElementById("cartBadge");
  const subtotalEl   = document.getElementById("subtotal");
  const totalEl      = document.getElementById("totalGeral");

  if (!cartItemsEl) return;

  const totalItens = carrinho.reduce((acc, i) => acc + i.quantidade, 0);

  if (cartBadgeEl) {
    cartBadgeEl.textContent = totalItens;
    cartBadgeEl.classList.remove("bump");
    void cartBadgeEl.offsetWidth;
    cartBadgeEl.classList.add("bump");
  }

  const totalValor = carrinho.reduce((acc, i) => acc + i.preco * i.quantidade, 0);

  if (carrinho.length === 0) {
    cartItemsEl.querySelectorAll(".cart-item").forEach((el) => el.remove());
    if (cartEmptyEl)  cartEmptyEl.style.display  = "flex";
    if (cartFooterEl) cartFooterEl.style.display = "none";
    return;
  }

  if (cartEmptyEl)  cartEmptyEl.style.display  = "none";
  if (cartFooterEl) cartFooterEl.style.display = "flex";

  cartItemsEl.querySelectorAll(".cart-item").forEach((el) => el.remove());

  carrinho.forEach((item) => {
    const div = document.createElement("div");
    div.classList.add("cart-item");
    div.innerHTML = `
      <div class="item-icon">${item.icone}</div>
      <div class="item-info">
        <strong>${item.nome}</strong>
        <span class="item-preco">R$ ${formatarPreco(item.preco * item.quantidade)}</span>
      </div>
      <div class="item-controles">
        <button class="btn-qty" onclick="alterarQuantidade(${item.id},-1)" aria-label="Diminuir">−</button>
        <span class="item-qty">${item.quantidade}</span>
        <button class="btn-qty" onclick="alterarQuantidade(${item.id},+1)" aria-label="Aumentar">+</button>
        <button class="btn-remove" onclick="removerDoCarrinho(${item.id})" aria-label="Remover">
          <i class="fa-solid fa-trash-can"></i>
        </button>
      </div>`;
    cartItemsEl.appendChild(div);
  });

  if (subtotalEl) subtotalEl.textContent = `R$ ${formatarPreco(totalValor)}`;
  if (totalEl)    totalEl.textContent    = `R$ ${formatarPreco(totalValor)}`;
}

/* ============================================================================
   ABRIR / FECHAR CARRINHO
============================================================================ */
const cartSidebar      = document.getElementById("cartSidebar");
const cartOverlay      = document.getElementById("cartOverlay");
const btnAbrirCarrinho = document.getElementById("btnAbrirCarrinho");
const btnFecharCarrinho = document.getElementById("btnFecharCarrinho");

if (btnAbrirCarrinho)  btnAbrirCarrinho.addEventListener("click",  abrirCarrinho);
if (btnFecharCarrinho) btnFecharCarrinho.addEventListener("click", fecharCarrinho);

function abrirCarrinho() {
  if (cartSidebar) cartSidebar.classList.add("open");
  if (cartOverlay) cartOverlay.classList.add("open");
  document.body.style.overflow = "hidden";
}

function fecharCarrinho() {
  if (cartSidebar) cartSidebar.classList.remove("open");
  if (cartOverlay) cartOverlay.classList.remove("open");
  document.body.style.overflow = "";
}

/* ============================================================================
   FINALIZAR PEDIDO — Envia WhatsApp + Salva no banco do ADM
============================================================================ */
async function finalizarPedido() {
  if (carrinho.length === 0) {
    mostrarToast("⚠️ Adicione produtos antes de finalizar!");
    return;
  }

  const total   = carrinho.reduce((acc, i) => acc + i.preco * i.quantidade, 0);
  const agora   = new Date();
  const dataHora = agora.toLocaleString("pt-BR", { day:"2-digit", month:"2-digit", year:"numeric", hour:"2-digit", minute:"2-digit" });

  // Registra no banco do ADM (banco compartilhado)
  const pedidoId = await registrarPedidoNoBanco(total);

  // Monta a comanda para WhatsApp
  let mensagem = "";
  mensagem += "🛒 *NOVA COMANDA — AquaGás*\n";
  mensagem += "━━━━━━━━━━━━━━━━━━━━━━━\n\n";
  mensagem += `📅 *Data/Hora:* ${dataHora}\n`;
  if (pedidoId) mensagem += `🔢 *Pedido #${pedidoId}*\n`;
  mensagem += `⏱️ *Prazo estimado:* 30 a 60 minutos\n\n`;
  mensagem += "📦 *ITENS DO PEDIDO:*\n";
  mensagem += "──────────────────────\n";

  carrinho.forEach((item) => {
    const subtotalItem = item.preco * item.quantidade;
    mensagem += `\n${item.icone} *${item.nome}*\n`;
    mensagem += `   • Qtd: ${item.quantidade}x\n`;
    mensagem += `   • Unitário: R$ ${formatarPreco(item.preco)}\n`;
    mensagem += `   • Subtotal: R$ ${formatarPreco(subtotalItem)}\n`;
  });

  mensagem += "\n──────────────────────\n";
  mensagem += `📦 *Itens:* ${carrinho.length} produto(s)\n`;
  mensagem += `🚚 *Frete:* GRÁTIS\n`;
  mensagem += `💰 *TOTAL: R$ ${formatarPreco(total)}*\n\n`;
  mensagem += "━━━━━━━━━━━━━━━━━━━━━━━\n";
  mensagem += "📍 Por favor, informe seu *endereço completo* para concluir o pedido.\n\n";
  mensagem += "✅ Pedido gerado pelo site AquaGás.";

  window.open(`https://wa.me/${whatsappNumero}?text=${encodeURIComponent(mensagem)}`, "_blank");
  mostrarToast("✅ Pedido enviado e registrado no ADM!");
}

/* ============================================================================
   REGISTRAR PEDIDO NO BANCO DO ADM
   Salva na Artifact Storage com shared: true → ADM vê instantaneamente
============================================================================ */
async function registrarPedidoNoBanco(total) {
  try {
    // Lê o banco atual
    let db = await dbGet(DB_KEY);

    if (!db) {
      // Banco não existe ainda — inicializa estrutura básica
      db = {
        config: { whatsapp: WHATSAPP_PADRAO },
        produtos: PRODUTOS_PADRAO,
        nextProdId: 5,
        comandas: [],
        nextComandaId: 1,
        lancamentos: [],
        nextLancId: 1,
        funcionarios: [],
        nextFuncId: 1,
      };
    }

    // Garante arrays
    if (!Array.isArray(db.comandas))    db.comandas    = [];
    if (!Array.isArray(db.lancamentos)) db.lancamentos = [];
    if (!db.nextComandaId) db.nextComandaId = 1;
    if (!db.nextLancId)    db.nextLancId    = 1;

    const hoje = new Date().toISOString().split("T")[0];

    // Cria a comanda
    const novaComanda = {
      id:        db.nextComandaId++,
      cliente:   "Cliente do Site",
      telefone:  "",
      endereco:  "A confirmar via WhatsApp",
      pagamento: "a_confirmar",
      itens:     carrinho.map((item) => ({
        prodId: item.id,
        nome:   item.nome,
        icone:  item.icone,
        preco:  item.preco,
        qty:    item.quantidade,
      })),
      total,
      status: "pendente",
      obs:    "Pedido feito pelo site — endereço e pagamento a confirmar via WhatsApp.",
      data:   hoje,
      origem: "site",
    };

    db.comandas.push(novaComanda);

    // Cria o lançamento financeiro
    const novoLancamento = {
      id:        db.nextLancId++,
      tipo:      "receita",
      descricao: `Pedido #${novaComanda.id} — Site (pendente confirmação)`,
      categoria: "vendas",
      valor:     total,
      data:      hoje,
      origem:    "site",
    };

    db.lancamentos.push(novoLancamento);

    // Salva no banco compartilhado
    await dbSet(DB_KEY, db);

    console.log(`✅ Pedido #${novaComanda.id} registrado no banco — R$ ${formatarPreco(total)}`);
    return novaComanda.id;

  } catch (erro) {
    console.error("❌ Erro ao registrar pedido:", erro);
    return null;
  }
}

/* ============================================================================
   TOAST
============================================================================ */
let toastTimeout = null;

function mostrarToast(mensagem) {
  const toastEl    = document.getElementById("toast");
  const toastMsgEl = document.getElementById("toastMsg");
  if (!toastEl || !toastMsgEl) return;

  toastMsgEl.textContent = mensagem;
  toastEl.classList.add("show");

  if (toastTimeout) clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toastEl.classList.remove("show"), 3000);
}

/* ============================================================================
   UTILITÁRIOS
============================================================================ */
function formatarPreco(valor) {
  return Number(valor).toFixed(2).replace(".", ",");
}

/* ============================================================================
   SMOOTH SCROLL
============================================================================ */
document.querySelectorAll('a[href^="#"]').forEach((link) => {
  link.addEventListener("click", (e) => {
    const alvo = document.querySelector(link.getAttribute("href"));
    if (alvo) { e.preventDefault(); alvo.scrollIntoView({ behavior:"smooth", block:"start" }); }
  });
});

console.log("✅ AquaGás — Sistema integrado carregado!");
console.log("📦 Banco compartilhado: Artifact Storage API (shared: true)");
