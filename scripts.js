const STORAGE_KEY = "reppetto_products_v1_full";
const CART_KEY = "reppetto_cart_v1_full";
const ADMIN_SESSION_KEY = "reppetto_admin_logged_v1";
const STORE_CONFIG_KEY = "reppetto_store_config_v1";

const ADMIN_USERNAME = "Lucas";
const ADMIN_PASSWORD = "124578";

const $ = (id) => document.getElementById(id);
const brl = (n) => (Number(n) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const uid = () => Math.random().toString(16).slice(2) + Date.now().toString(16);

function debounce(func, delay) {
    let timeoutId;
    return function (...args) {
        clearTimeout(timeoutId);
        timeoutId = setTimeout(() => func.apply(this, args), delay);
    };
}

function safeParse(j, f) { try { return JSON.parse(j) ?? f; } catch { return f; } }
function esc(s) {
    return String(s ?? "")
        .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;").replaceAll("'", "&#039;");
}
function clampInt(v, min, max) { v = parseInt(v, 10); if (Number.isNaN(v)) v = min; return Math.max(min, Math.min(max, v)); }
function normalizeSizes(str) { return (str || "").split(",").map(s => s.trim()).filter(Boolean); }
function fileToBase64(file) {
    return new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result));
        r.onerror = rej;
        r.readAsDataURL(file);
    });
}

// ===== admin session =====
function isAdminLogged() { return localStorage.getItem(ADMIN_SESSION_KEY) === "1"; }
function setAdminLogged(v) { localStorage.setItem(ADMIN_SESSION_KEY, v ? "1" : "0"); }

// ===== store config (WhatsApp) =====
function loadStoreConfig() {
    const fb = { storeWhats: "", waDefaultMsg: "" };
    const cfg = safeParse(localStorage.getItem(STORE_CONFIG_KEY), fb);
    return { ...fb, ...(cfg || {}) };
}
function saveStoreConfig(cfg) { localStorage.setItem(STORE_CONFIG_KEY, JSON.stringify(cfg)); }
function buildWaLink(num, msg) {
    num = String(num || "").replace(/\D/g, "");
    if (!num) return "#";
    msg = String(msg || "").trim();
    return `https://wa.me/55${num}${msg ? `?text=${encodeURIComponent(msg)}` : ""}`;
}
function refreshWhatsUI() {
    const cfg = loadStoreConfig();
    const a = $("waFloat");
    if (!a) return;
    if (!cfg.storeWhats) { a.href = "#"; a.style.display = "none"; return; }
    a.href = buildWaLink(cfg.storeWhats, cfg.waDefaultMsg);
    a.style.display = "flex";
}

// ===== demo =====
const demoProducts = [
    { id: uid(), name: "Moletom Essential", category: "Moletons", price: 149.9, stock: 8, desc: "Moletom encorpado e confortável.", sizes: ["P", "M", "G", "GG"], image: "https://images.unsplash.com/photo-1520975682031-ae8e9f4f9db5?auto=format&fit=crop&w=1200&q=80" },
    { id: uid(), name: "Camiseta Oversized Neon", category: "Camisetas", price: 69.9, stock: 12, desc: "Caimento amplo e estilo street.", sizes: ["P", "M", "G", "GG"], image: "https://images.unsplash.com/photo-1520975958225-9e7a6e9a3a9b?auto=format&fit=crop&w=1200&q=80" },
    { id: uid(), name: "Calça Cargo Urban", category: "Calças", price: 119.9, stock: 10, desc: "Bolsos utilitários e visual urbano.", sizes: ["36", "38", "40", "42", "44"], image: "https://images.unsplash.com/photo-1520975807664-70f5b31d0f07?auto=format&fit=crop&w=1200&q=80" }
];

let products = [];
let cart = [];
let activeProductId = null;
let activeSize = null;

// ===== storage =====
function loadProducts() {
    const s = safeParse(localStorage.getItem(STORAGE_KEY), null);
    products = (Array.isArray(s) && s.length) ? s : demoProducts;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(products));
}
function loadCart() {
    cart = safeParse(localStorage.getItem(CART_KEY), []);
    if (!Array.isArray(cart)) cart = [];
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
}
function saveProducts() { localStorage.setItem(STORAGE_KEY, JSON.stringify(products)); }
function saveCart() { localStorage.setItem(CART_KEY, JSON.stringify(cart)); }
function uniqueCategories() { return [...new Set(products.map(p => p.category).filter(Boolean))].sort((a, b) => a.localeCompare(b)); }

// ===== UI helpers =====
function ensureClosed() {
    $("overlay").hidden = true;
    $("productModal").hidden = true;
    $("adminLoginModal").hidden = true;
    $("adminModal").hidden = true;
    $("cartDrawer").classList.remove("open");
    $("cartDrawer").setAttribute("aria-hidden", "true");
}
function openOverlay() { $("overlay").hidden = false; }
function closeOverlayIfNone() {
    const any =
        $("cartDrawer").classList.contains("open") ||
        !$("productModal").hidden ||
        !$("adminModal").hidden ||
        !$("adminLoginModal").hidden;
    if (!any) $("overlay").hidden = true;
}
function openModal(id) { $(id).hidden = false; openOverlay(); }
function closeModal(id) { $(id).hidden = true; closeOverlayIfNone(); }

function openCart() {
    $("cartDrawer").classList.add("open");
    $("cartDrawer").setAttribute("aria-hidden", "false");
    $("cartDrawer").removeAttribute("inert");  // Libera interação
    openOverlay();
    renderCart();
}

function closeCart() {
    $("btnCart").focus();  // Move foco de volta

    $("cartDrawer").classList.remove("open");
    $("cartDrawer").setAttribute("aria-hidden", "true");
    $("cartDrawer").setAttribute("inert", "");  // Bloqueia interação
    closeOverlayIfNone();
}

function goToCatalog() { $("catalogo")?.scrollIntoView?.({ behavior: "smooth", block: "start" }); }

// ===== catalog =====
function getFilteredProducts() {
    const q = ($("searchInput").value || "").trim().toLowerCase();
    const cat = $("categorySelect").value || "";
    const sort = $("sortSelect")?.value || "relevance";

    let list = products.filter(p => (!cat || p.category === cat) && (!q || (p.name || "").toLowerCase().includes(q)));

    if (sort === "price_asc") list.sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
    if (sort === "price_desc") list.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
    if (sort === "name_asc") list.sort((a, b) => (a.name || "").localeCompare(b.name || "", "pt-BR"));
    if (sort === "name_desc") list.sort((a, b) => (b.name || "").localeCompare(a.name || "", "pt-BR"));

    return list;
}

function renderCategories() {
    const cats = uniqueCategories();
    $("categorySelect").innerHTML =
        `<option value="">Todas as categorias</option>` +
        cats.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
}

function renderProducts() {
    const list = getFilteredProducts();
    $("resultsInfo").textContent = `${list.length} produto(s)`;

    $("productsGrid").innerHTML = list.map(p => `
    <article class="card" data-id="${p.id}">
      <div class="card-img"><img src="${esc(p.image || "")}" alt="${esc(p.name)}"></div>
      <div class="card-body">
        <h3 class="card-title">${esc(p.name)}</h3>
        <div class="row-between">
          <div class="price">${brl(p.price)}</div>
          <span class="pill">${esc(p.category || "")}</span>
        </div>
        <div class="card-foot">
          <div class="muted tiny">
            ${Number(p.stock || 0) > 0 ? `Estoque: ${Number(p.stock || 0)}` : `<span style="color:#FB7185;font-weight:900">Esgotado</span>`}
          </div>
          <button class="add-mini" data-add="${p.id}" ${Number(p.stock || 0) <= 0 ? "disabled" : ""}>+ Carrinho</button>
        </div>
      </div>
    </article>
  `).join("");


}

// ===== product modal =====
function openProductModal(productId) {
    const p = products.find(x => x.id === productId);
    if (!p) return;

    activeProductId = p.id;
    activeSize = null;

    $("modalImage").src = p.image || "";
    $("modalName").textContent = p.name || "";
    $("modalCategory").textContent = p.category || "Sem categoria";
    $("modalStock").textContent = `Estoque: ${Number(p.stock || 0)}`;
    $("modalPrice").textContent = brl(p.price);
    $("modalDesc").textContent = p.desc || "";
    $("qtyInput").value = "1";

    const sizes = p.sizes || [];
    $("sizesRow").innerHTML = sizes.length
        ? sizes.map(s => `<button type="button" class="size-btn" data-size="${esc(s)}">${esc(s)}</button>`).join("")
        : `<span class="muted">Sem variação de tamanho</span>`;

    $("sizesRow").querySelectorAll("[data-size]").forEach(b => {
        b.addEventListener("click", () => {
            $("sizesRow").querySelectorAll(".size-btn").forEach(x => x.classList.remove("active"));
            b.classList.add("active");
            activeSize = b.getAttribute("data-size");
        });
    });

    const stock = Number(p.stock) || 0;
    const btn = $("btnAddToCart");
    btn.disabled = stock <= 0;
    btn.textContent = stock <= 0 ? "Esgotado" : "Adicionar ao carrinho";

    openModal("productModal");
}

function addToCart(productId, size, qty) {
    const p = products.find(x => x.id === productId);
    if (!p) return;

    const stock = Number(p.stock) || 0;
    if (stock <= 0) { alert("Produto esgotado."); return; }

    const needsSize = (p.sizes || []).length > 1;
    if (needsSize && !size) { alert("Selecione um tamanho."); return; }

    qty = clampInt(qty, 1, 99);

    const currentInCart = cart.filter(it => it.productId === productId).reduce((s, it) => s + (Number(it.qty) || 0), 0);
    const available = stock - currentInCart;
    if (available <= 0) { alert("Você já adicionou todo o estoque disponível deste produto no carrinho."); return; }
    qty = Math.min(qty, available);

    const key = `${productId}__${size || ""}`;
    const existing = cart.find(it => it.key === key);

    if (existing) existing.qty = clampInt(existing.qty + qty, 1, 99);
    else cart.push({ id: uid(), key, productId, size: size || "", qty });

    saveCart();
    renderCart();
}

// ===== cart =====
function calcTotal() {
    return cart.reduce((sum, it) => {
        const p = products.find(x => x.id === it.productId);
        return sum + (p ? (Number(p.price) || 0) * (Number(it.qty) || 0) : 0);
    }, 0);
}

function renderCart() {
    const count = cart.reduce((a, it) => a + (it.qty || 0), 0);
    $("cartCount").textContent = String(count);

    if (!cart.length) {
        $("cartItems").innerHTML = `<div class="muted">Seu carrinho está vazio.</div>`;
        $("cartTotal").textContent = brl(0);
        $("cartSubtitle").textContent = "Adicione produtos para finalizar.";
        return;
    }

    $("cartSubtitle").textContent = `${cart.length} item(ns)`;

    $("cartItems").innerHTML = cart.map(it => {
        const p = products.find(x => x.id === it.productId);
        if (!p) return "";
        const line = (Number(p.price) || 0) * (Number(it.qty) || 0);

        return `
      <div style="border:1px solid var(--line); border-radius:16px; overflow:hidden; display:grid; grid-template-columns:78px 1fr; gap:10px; background:rgba(255,255,255,.05)">
        <img src="${esc(p.image || "")}" style="width:78px;height:78px;object-fit:cover" alt="">
        <div style="padding:10px 10px 10px 0">
          <div style="font-weight:900">${esc(p.name)}</div>
          <div class="muted tiny">Tamanho: <b>${esc(it.size || "-")}</b> • Subtotal: <b>${brl(line)}</b></div>
          <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <button class="btn ghost" style="padding:7px 10px" data-dec="${it.id}">-</button>
            <span class="muted">Qtd: <b>${it.qty}</b></span>
            <button class="btn ghost" style="padding:7px 10px" data-inc="${it.id}">+</button>
            <button class="btn ghost" style="padding:7px 10px;border-color:rgba(251,113,133,.35)" data-rem="${it.id}">Remover</button>
          </div>
        </div>
      </div>
    `;
    }).join("");

    $("cartItems").querySelectorAll("[data-inc]").forEach(b => b.addEventListener("click", () => updateCartQty(b.getAttribute("data-inc"), +1)));
    $("cartItems").querySelectorAll("[data-dec]").forEach(b => b.addEventListener("click", () => updateCartQty(b.getAttribute("data-dec"), -1)));
    $("cartItems").querySelectorAll("[data-rem]").forEach(b => b.addEventListener("click", () => removeCartItem(b.getAttribute("data-rem"))));

    $("cartTotal").textContent = brl(calcTotal());
}

function updateCartQty(cartItemId, delta) {
    const it = cart.find(x => x.id === cartItemId);
    if (!it) return;

    const p = products.find(x => x.id === it.productId);
    const stock = Number(p?.stock) || 0;

    const totalThisProduct = cart.filter(x => x.productId === it.productId).reduce((s, x) => s + (Number(x.qty) || 0), 0);
    if (delta > 0 && totalThisProduct >= stock) {
        alert("Sem estoque disponível para aumentar a quantidade.");
        return;
    }

    it.qty = clampInt((it.qty || 1) + delta, 1, 99);
    saveCart();
    renderCart();
}

function removeCartItem(cartItemId) {
    cart = cart.filter(x => x.id !== cartItemId);
    saveCart();
    renderCart();
}

// ===== estoque (faltava no seu código) =====
function getProductById(id) {
    return products.find(p => p.id === id);
}

function getCartIssuesForStock() {
    const needByProduct = new Map();

    for (const it of cart) {
        const prev = needByProduct.get(it.productId) || 0;
        needByProduct.set(it.productId, prev + (Number(it.qty) || 0));
    }

    const issues = [];
    for (const [productId, needQty] of needByProduct.entries()) {
        const p = getProductById(productId);
        const stock = Number(p?.stock) || 0;

        if (!p) {
            issues.push({ productId, name: "(produto removido)", needQty, stock: 0 });
            continue;
        }
        if (needQty > stock) {
            issues.push({ productId, name: p.name, needQty, stock });
        }
    }
    return issues;
}

function applyStockDecreaseFromCart() {
    const issues = getCartIssuesForStock();
    if (issues.length) return { ok: false, issues };

    const need = new Map();
    for (const it of cart) {
        need.set(it.productId, (need.get(it.productId) || 0) + (Number(it.qty) || 0));
    }

    for (const [productId, qty] of need.entries()) {
        const p = getProductById(productId);
        if (p) p.stock = Math.max(0, (Number(p.stock) || 0) - qty);
    }

    saveProducts();
    return { ok: true };
}

// ===== checkout WhatsApp =====
function checkoutWhatsApp() {
    const cfg = loadStoreConfig();
    const number = String(cfg.storeWhats || "").replace(/\D/g, "");

    if (!number) {
        alert("Configure o WhatsApp da loja no Admin.");
        return;
    }
    if (!cart.length) {
        alert("Carrinho vazio.");
        return;
    }

    const result = applyStockDecreaseFromCart();
    if (!result.ok) {
        const msg = result.issues.map(i => `- ${i.name}: precisa ${i.needQty}, estoque ${i.stock}`).join("\n");
        alert("Não é possível finalizar. Estoque insuficiente:\n\n" + msg);
        return;
    }

    const name = ($("customerName").value || "").trim();
    const lines = cart.map(it => {
        const p = products.find(x => x.id === it.productId);
        if (!p) return null;
        return `• ${p.name} (Tam: ${it.size || "-"}) x${it.qty} — ${brl((Number(p.price) || 0) * it.qty)}`;
    }).filter(Boolean);

    const msg =
        `Olá! ${name ? `Meu nome é ${name}. ` : ""}Quero finalizar um pedido:

${lines.join("\n")}

Total: ${brl(calcTotal())}
`;

    const url = `https://wa.me/55${number}?text=${encodeURIComponent(msg)}`;
    window.location.href = url;

    cart = [];
    saveCart();
    renderCart();
    renderProducts();
    closeCart();
    ensureClosed();
}

// ===== admin =====
function renderAdminList() {
    const q = ($("adminSearch").value || "").trim().toLowerCase();
    const list = products.filter(p => !q || (p.name || "").toLowerCase().includes(q));
    $("adminItems").innerHTML = list.map(p => `
    <div class="admin-item" data-edit="${p.id}">
      <img class="admin-thumb" src="${esc(p.image || "")}" alt="">
      <div>
        <div class="admin-item-name">${esc(p.name)}</div>
        <div class="admin-item-meta">${esc(p.category || "")} • ${brl(p.price)} • Estoque: ${Number(p.stock || 0)}</div>
      </div>
    </div>
  `).join("");

    $("adminItems").querySelectorAll("[data-edit]").forEach(r => r.addEventListener("click", () => loadProductIntoForm(r.getAttribute("data-edit"))));
}

function clearForm() {
    $("formId").value = "";
    $("formName").value = "";
    $("formCategory").value = "";
    $("formPrice").value = "";
    $("formStock").value = "";
    $("formDesc").value = "";
    $("formSizes").value = "P,M,G,GG";
    $("formImageUrl").value = "";
    $("formImageFile").value = "";
    $("formImagePreview").src = "";
}

function loadProductIntoForm(id) {
    const p = products.find(x => x.id === id);
    if (!p) return;
    $("formId").value = p.id;
    $("formName").value = p.name || "";
    $("formCategory").value = p.category || "";
    $("formPrice").value = String(p.price ?? "");
    $("formStock").value = String(p.stock ?? "");
    $("formDesc").value = p.desc || "";
    $("formSizes").value = (p.sizes || []).join(",");
    $("formImagePreview").src = p.image || "";
    $("formImageUrl").value = "";
    $("formImageFile").value = "";
}

async function getFormImage() {
    const file = $("formImageFile").files?.[0];
    const url = ($("formImageUrl").value || "").trim();
    if (file) return await fileToBase64(file);
    if (url) return url;
    return $("formImagePreview").src || "";
}

function upsertProduct(p) {
    const idx = products.findIndex(x => x.id === p.id);
    if (idx >= 0) products[idx] = p;
    else products.unshift(p);
    saveProducts();
}

function deleteProduct(id) {
    products = products.filter(p => p.id !== id);
    cart = cart.filter(it => it.productId !== id);
    saveProducts();
    saveCart();
}

// ===== events =====
function bindEvents() {
    $("btnCart").addEventListener("click", openCart);
    // Delegação de eventos para grid (vem uma única vez)
    $("productsGrid").addEventListener("click", (e) => {
        const btnAdd = e.target.closest("[data-add]");
        if (btnAdd) {
            e.stopPropagation();
            const id = btnAdd.getAttribute("data-add");
            const p = products.find(x => x.id === id);
            if (!p) return;
            if ((p.sizes || []).length <= 1) addToCart(p.id, (p.sizes || [])[0] || "", 1);
            else openProductModal(p.id);
            return;
        }

        const card = e.target.closest(".card");
        if (card) openProductModal(card.getAttribute("data-id"));
    });
    $("btnCloseCart").addEventListener("click", closeCart);
    $("btnClearCart").addEventListener("click", () => {
        if (!confirm("Tem certeza que quer limpar o carrinho?")) return;
        cart = [];
        saveCart();
        renderCart();
    });
    $("btnCheckoutWhats").addEventListener("click", checkoutWhatsApp);

    $("sortSelect")?.addEventListener("change", () => { renderProducts(); goToCatalog(); });

    $("overlay").addEventListener("click", () => {
        closeCart(); closeModal("productModal"); closeModal("adminModal"); closeModal("adminLoginModal");
    });

    $("btnCloseProduct").addEventListener("click", () => closeModal("productModal"));
    $("qtyMinus").addEventListener("click", () => {
        const current = clampInt($("qtyInput").value, 1, 99);
        $("qtyInput").value = String(Math.max(1, current - 1));
    });

    $("qtyPlus").addEventListener("click", () => {
        const current = clampInt($("qtyInput").value, 1, 99);
        $("qtyInput").value = String(Math.min(99, current + 1));
    });

    $("btnAddToCart").addEventListener("click", () => {
        const p = products.find(x => x.id === activeProductId);
        if (!p) return;
        const qty = clampInt($("qtyInput").value, 1, 99);
        const needsSize = (p.sizes || []).length > 1;
        const size = needsSize ? activeSize : ((p.sizes || [])[0] || "");
        addToCart(p.id, size, qty);
        closeModal("productModal");
        openCart();
    });

    $("searchInput").addEventListener("input", debounce(renderProducts, 300));
    $("categorySelect").addEventListener("change", () => { renderProducts(); goToCatalog(); });

    document.querySelectorAll(".catbtn[data-cat]").forEach(btn => {
        btn.addEventListener("click", () => {
            $("categorySelect").value = btn.getAttribute("data-cat") || "";
            $("searchInput").value = "";
            renderProducts();
            goToCatalog();
        });
    });

    $("btnAdmin").addEventListener("click", () => {
        if (!isAdminLogged()) {
            openModal("adminLoginModal");
            $("adminUser").value = "";
            $("adminPass").value = "";
            setTimeout(() => $("adminUser").focus(), 60);
            return;
        }
        openModal("adminModal");
        renderAdminList();
        const cfg = loadStoreConfig();
        $("adminStoreWhats").value = cfg.storeWhats || "";
        $("adminWaDefaultMsg").value = cfg.waDefaultMsg || "";
    });

    $("btnCloseAdminLogin").addEventListener("click", () => closeModal("adminLoginModal"));

    $("adminLoginForm").addEventListener("submit", (e) => {
        e.preventDefault();
        const u = ($("adminUser").value || "").trim();
        const p = ($("adminPass").value || "").trim();
        if (u === ADMIN_USERNAME && p === ADMIN_PASSWORD) {
            setAdminLogged(true);
            closeModal("adminLoginModal");
            openModal("adminModal");
            renderAdminList();
            const cfg = loadStoreConfig();
            $("adminStoreWhats").value = cfg.storeWhats || "";
            $("adminWaDefaultMsg").value = cfg.waDefaultMsg || "";
        } else alert("Usuário ou senha inválidos.");
    });

    const doLogout = () => { setAdminLogged(false); closeModal("adminModal"); closeModal("adminLoginModal"); alert("Você saiu do admin."); };
    $("btnAdminLogout").addEventListener("click", doLogout);
    $("btnAdminLogout2").addEventListener("click", doLogout);

    $("btnCloseAdmin").addEventListener("click", () => closeModal("adminModal"));

    $("btnSaveStoreConfig")?.addEventListener("click", () => {
        if (!isAdminLogged()) return alert("Faça login como admin.");
        const storeWhats = ($("adminStoreWhats").value || "").replace(/\D/g, "");
        const waDefaultMsg = ($("adminWaDefaultMsg").value || "").trim();
        if (!storeWhats) return alert("Informe o WhatsApp da loja.");
        saveStoreConfig({ storeWhats, waDefaultMsg });
        refreshWhatsUI();
        alert("Configurações salvas!");
    });

    $("btnNewProduct").addEventListener("click", clearForm);
    $("btnCancelEdit").addEventListener("click", clearForm);
    $("adminSearch").addEventListener("input", renderAdminList);

    $("formImageFile").addEventListener("change", async () => {
        try {
            const f = $("formImageFile").files?.[0];
            if (!f) return;
            if (f.size > 5 * 1024 * 1024) {
                alert("Imagem muito grande (máximo 5MB)");
                $("formImageFile").value = "";
                return;
            }
            $("formImagePreview").src = await fileToBase64(f);
        } catch (err) {
            alert("Erro ao processar imagem: " + err.message);
        }
    });

    $("formImageUrl").addEventListener("input", () => {
        const url = ($("formImageUrl").value || "").trim();
        if (url) {
            try {
                new URL(url);
                $("formImagePreview").src = url;
            } catch {
                alert("URL de imagem inválida");
                $("formImageUrl").value = "";
            }
        }
    });

    $("btnDeleteProduct").addEventListener("click", () => {
        if (!isAdminLogged()) return alert("Faça login como admin.");
        const id = $("formId").value;
        if (!id) return alert("Selecione um produto para excluir.");
        if (!confirm("Excluir este produto?")) return;
        deleteProduct(id);
        clearForm();
        renderCategories(); renderProducts(); renderCart(); renderAdminList();
    });

    $("productForm").addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!isAdminLogged()) return alert("Faça login como admin.");
        const id = $("formId").value || uid();
        const name = ($("formName").value || "").trim();
        const category = ($("formCategory").value || "").trim();
        const price = Number(String($("formPrice").value).replace(",", "."));
        const stock = clampInt($("formStock").value, 0, 999999);
        const desc = ($("formDesc").value || "").trim();
        const sizes = normalizeSizes($("formSizes").value);
        const image = await getFormImage();

        if (!name || !category || !Number.isFinite(price)) return alert("Preencha nome/categoria/preço corretamente.");
        if (price <= 0) return alert("Preço deve ser maior que zero.");
        if (price > 999999) return alert("Preço muito alto.");
        if (stock < 0) return alert("Estoque não pode ser negativo.");
        if (!image) return alert("Escolha uma imagem.");

        upsertProduct({ id, name, category, price, stock, desc, sizes, image });

        renderCategories(); renderProducts(); renderAdminList();
        closeModal("adminModal");
        $("categorySelect").value = "";
        $("searchInput").value = "";
        renderProducts();
        goToCatalog();
    });

    window.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            closeCart(); closeModal("productModal"); closeModal("adminModal"); closeModal("adminLoginModal");
        }
    });
}

// ===== init =====
function init() {
    loadProducts();
    loadCart();
    ensureClosed();
    renderCategories();
    renderProducts();
    renderCart();
    bindEvents();
    refreshWhatsUI();
}
init();