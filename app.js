const defaultDishes = [
  {id:1,name:"Hamburguesa de la casa",category:"Platos fuertes",price:125,emoji:"🍔",image:"images/hamburguesa.jpg",color:"#f5e6d2",description:"Carne a la plancha, queso, vegetales y salsa especial."},
  {id:2,name:"Pasta cremosa",category:"Platos fuertes",price:138,emoji:"🍝",image:"images/pasta.jpg",color:"#f3e5d2",description:"Pasta con salsa cremosa, hierbas y queso rallado."},
  {id:3,name:"Ensalada de temporada",category:"Ensaladas",price:92,emoji:"🥗",image:"images/ensalada.jpg",color:"#e7eddd",description:"Hojas frescas, tomate, pepino y aderezo de la casa."},
  {id:4,name:"Tostadas de aguacate",category:"Platos fuertes",price:105,emoji:"🥑",image:"images/tostadas-aguacate.jpg",color:"#e6eedc",description:"Pan tostado, aguacate, semillas y un toque de limón."},
  {id:5,name:"Limonada natural",category:"Bebidas",price:42,emoji:"🍋",image:"images/limonada.jpg",color:"#f4efcc",description:"Limón recién exprimido, hielo y un toque de hierbabuena."},
  {id:6,name:"Frappé de café",category:"Bebidas",price:58,emoji:"🧋",image:"images/frappe-cafe.jpg",color:"#eadfd6",description:"Café frío mezclado con leche y espuma suave."},
  {id:7,name:"Pastel de chocolate",category:"Postres",price:68,emoji:"🍰",image:"images/pastel-chocolate.jpg",color:"#f0dfd8",description:"Bizcocho de chocolate con cubierta suave."},
  {id:8,name:"Pay de limón",category:"Postres",price:62,emoji:"🥧",image:"images/pay-limon.jpg",color:"#f3edcf",description:"Relleno cítrico y base crujiente de galleta."},
  {id:9,name:"Bowl de pollo",category:"Platos fuertes",price:145,emoji:"🍲",image:"images/bowl-pollo.jpg",color:"#e9e4d4",description:"Pollo sazonado, arroz y vegetales frescos."}
];

const $ = (selector) => document.querySelector(selector);
const money = value => new Intl.NumberFormat("es-MX",{style:"currency",currency:"MXN",minimumFractionDigits:0,maximumFractionDigits:0}).format(Math.round(Number(value)||0));
const escapeMenuText = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

let cart = readStorage("su-cart", []);
let orders = readStorage("su-orders", []);
let registeredUsers = readStorage("su-users", []);
let currentSession = readStorage("su-session", null);
let pendingDishId = null;
let activeCategory = "Todos";
let dishSearchTerm = "";
const isAdminPreview = new URLSearchParams(window.location.search).get("adminPreview") === "1" &&
  currentSession?.role === "admin" && normalizeEmail(currentSession?.email) === "admin@gmail.com";
const ADMIN_ACCOUNT = { email: "admin@gmail.com", password: "AdminSU2026!" };


function navigateToMenu() {
  const menuSection = $("#menu");
  if (!menuSection || menuSection.hidden || menuSection.closest("[hidden]")) {
    window.location.href = "catalogo.html";
    return;
  }
  menuSection.scrollIntoView({behavior:"smooth"});
}

function readStorage(key, fallback) {
  try { const value = localStorage.getItem(key); return value ? JSON.parse(value) : fallback; }
  catch { return fallback; }
}
function saveStorage(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch { showNotice("No fue posible guardar los datos. Revisa el almacenamiento del navegador.", "error"); return false; }
}

// Seguimiento de cambios y avisos por cuenta. Se sincroniza entre pestañas del mismo navegador.
function statusSeenKey(email = currentSession?.email) {
  return `su-order-status-seen:${normalizeEmail(email || "")}`;
}
function notificationsKey(email = currentSession?.email) {
  return `su-notifications:${normalizeEmail(email || "")}`;
}
function readStatusSeen() {
  return readStorage(statusSeenKey(), {});
}
function writeStatusSeen(value) {
  try { localStorage.setItem(statusSeenKey(), JSON.stringify(value)); } catch {}
}
function getCustomerNotifications() {
  return readStorage(notificationsKey(), []);
}
function saveCustomerNotifications(items) {
  try { localStorage.setItem(notificationsKey(), JSON.stringify(items.slice(0, 30))); } catch {}
}
function statusDescription(status, order) {
  if (status === "En preparación") return "El restaurante comenzó a preparar tu pedido.";
  if (status === "Listo para recoger") return "Tu pedido está listo. Ya puedes pasar a recogerlo.";
  if (status === "Entregado") return "Tu pedido se marcó como entregado. ¡Gracias por tu compra!";
  if (status === "Cancelado") return "El pedido fue cancelado.";
  return `El estado de tu pedido cambió a ${status}.`;
}
function syncOrderStatusNotifications({notify = false} = {}) {
  if (currentSession?.role !== "customer") return [];
  const email = normalizeEmail(currentSession.email);
  const seen = readStatusSeen();
  const notifications = getCustomerNotifications();
  const created = [];
  orders.filter(order => normalizeEmail(order.userEmail) === email).forEach(order => {
    const status = order.status || "Pendiente";
    const previous = seen[String(order.id)];
    if (previous === undefined) {
      seen[String(order.id)] = status;
      return;
    }
    if (previous !== status) {
      const item = {
        id: `${order.id}-${Date.now()}-${status}`,
        orderId: String(order.id),
        status,
        message: statusDescription(status, order),
        date: order.statusUpdatedAt || new Date().toISOString(),
        read: false
      };
      notifications.unshift(item);
      created.push(item);
      seen[String(order.id)] = status;
    }
  });
  writeStatusSeen(seen);
  if (created.length) {
    saveCustomerNotifications(notifications);
    if (notify) {
      const latest = created[0];
      showNotice(`Pedido #${latest.orderId}: ${latest.message}`, "success");
      if (typeof notifyApp === "function") {
        notifyApp(`Pedido #${latest.orderId} · ${latest.status}`, latest.message, `su-order-${latest.orderId}`);
      }
    }
  }
  return created;
}
function setOrderStatusAsSeen(order) {
  if (currentSession?.role !== "customer" || !order) return;
  const seen = readStatusSeen();
  seen[String(order.id)] = order.status || "Pendiente";
  writeStatusSeen(seen);
}
function renderOrderNotifications() {
  const section = $("#orderNotifications");
  const list = $("#orderNotificationsList");
  if (!section || !list || currentSession?.role !== "customer") {
    if (section) section.hidden = true;
    return;
  }
  const items = getCustomerNotifications().filter(item =>
    orders.some(order => String(order.id) === String(item.orderId) && normalizeEmail(order.userEmail) === normalizeEmail(currentSession.email))
  ).slice(0, 5);
  section.hidden = items.length === 0;
  list.innerHTML = items.map(item => `
    <article class="order-notification-item ${item.read ? "" : "is-unread"}">
      <span class="order-notification-icon" aria-hidden="true">✓</span>
      <div><strong>Pedido #${escapeHtml(item.orderId)} · ${escapeHtml(item.status)}</strong>
      <p>${escapeHtml(item.message)}</p>
      <small>${escapeHtml(new Date(item.date).toLocaleString("es-MX", {dateStyle:"medium",timeStyle:"short"}))}</small></div>
      ${item.read ? "" : '<span class="notification-new">Nuevo</span>'}
    </article>`).join("");
}
function markCustomerNotificationsRead() {
  if (currentSession?.role !== "customer") return;
  const items = getCustomerNotifications().map(item => ({...item, read:true}));
  saveCustomerNotifications(items);
  updateOrdersBadge();
}

// El menú administrado se comparte entre el panel y el sitio mediante almacenamiento local.
let dishes = readStorage("su-menu", defaultDishes).map(dish => ({...dish, price: Math.max(1, Math.round(Number(dish.price)||1))}));


// Regla única de correo: solo Gmail y Hotmail, con una parte local válida.
function isAllowedEmail(value) {
  const email = String(value || "").trim().toLowerCase();
  const match = email.match(/^([a-z0-9.!#$%&'*+/=?^_`{|}~-]+)@(gmail\.com|hotmail\.com)$/);
  if (!match) return false;
  const local = match[1];
  return local.length <= 64 && email.length <= 254 &&
    !local.startsWith(".") && !local.endsWith(".") && !local.includes("..");
}
function normalizeEmail(value) { return String(value || "").trim().toLowerCase(); }
function setAccountFeedback(message, isError = false) {
  const target = $("#accountFeedback");
  target.textContent = message;
  target.classList.toggle("error", isError);
  target.classList.toggle("success", !isError && Boolean(message));
}
function openAccountModal(tab = "login") {
  $("#accountOverlay").hidden = false;
  document.body.classList.add("modal-open");
  if (currentSession) showAccountSession();
  else switchAccountTab(tab);
  window.setTimeout(() => (currentSession ? $("#logoutButton") : $("#loginEmail"))?.focus(), 40);
}
function closeAccountModal() {
  $("#accountOverlay").hidden = true;
  document.body.classList.remove("modal-open");
  setAccountFeedback("");
}
function switchAccountTab(tab) {
  const isRegister = tab === "register";
  $("#accountOverlay .account-modal").scrollTop = 0;
  $("#loginForm").hidden = isRegister;
  $("#registerForm").hidden = !isRegister;
  $("#accountTabs").hidden = false;
  $("#accountSession").hidden = true;
  $("#accountTitle").textContent = isRegister ? "Crear una cuenta" : "Iniciar sesión";
  $("#accountIntro").textContent = isRegister
    ? "Regístrate para realizar y consultar tus pedidos."
    : "Accede a tu cuenta para realizar y consultar tus pedidos.";
  document.querySelectorAll("[data-account-tab]").forEach(button =>
    button.classList.toggle("active", button.dataset.accountTab === tab));
  setAccountFeedback("");
}
function showAccountSession(created = false) {
  $("#loginForm").hidden = true;
  $("#registerForm").hidden = true;
  $("#accountTabs").hidden = true;
  $("#accountSession").hidden = false;
  const isAdmin = currentSession?.role === "admin" &&
    normalizeEmail(currentSession?.email) === ADMIN_ACCOUNT.email;
  const displayName = isAdmin ? "Administrador de ELY’S" :
    (registeredUsers.find(user => user.email === currentSession?.email)?.name || "Cliente");
  $("#accountTitle").textContent = created ? "¡Cuenta creada!" : "Mi cuenta";
  $("#accountIntro").textContent = created
    ? "Tu cuenta se guardó correctamente en este dispositivo."
    : (isAdmin ? "Has iniciado sesión con el perfil administrador." : "Tu sesión está iniciada en este dispositivo.");
  $("#accountWelcome").textContent = `Hola, ${displayName}`;
  $("#accountEmail").textContent = currentSession?.email || "";
  $("#accountAvatar").textContent = displayName.split(/\s+/).slice(0,2).map(part => part[0]).join("").toUpperCase();
  const adminShortcut = $("#adminShortcut");
  adminShortcut.hidden = !isAdmin;
  adminShortcut.setAttribute("aria-hidden", String(!isAdmin));
  setAccountFeedback("Sesión iniciada correctamente.");
}
async function hashPassword(password, salt) {
  if (!crypto?.subtle) throw new Error("La protección de contraseñas requiere localhost o HTTPS.");
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    {name:"PBKDF2", salt:encoder.encode(salt), iterations:120000, hash:"SHA-256"}, key, 256);
  return [...new Uint8Array(bits)].map(byte => byte.toString(16).padStart(2,"0")).join("");
}
function refreshAccountNavigation() {
  const button = $("#accountOpen");
  if (!button) return;
  if (currentSession) {
    const user = registeredUsers.find(item => item.email === currentSession.email);
    button.textContent = currentSession.role === "admin" ? "Administrador" : `Hola, ${(user?.name || "Cliente").split(" ")[0]}`;
  } else button.textContent = "Iniciar sesión";
}
function updateOrderAccess() {
  const isCustomer = currentSession?.role === "customer";
  const ordersButton = $("#ordersOpen");
  const cartButton = $("#cartOpen");
  if (ordersButton) ordersButton.hidden = !isCustomer;
  if (cartButton) cartButton.hidden = !isCustomer;
  if (isCustomer) {
    fillCheckoutProfile();
    syncOrderStatusNotifications();
  }
  updateOrdersBadge();
}
function fillCheckoutProfile() {
  if (currentSession?.role !== "customer") return;
  const user = registeredUsers.find(item => item.email === currentSession.email);
  if (!user) return;
  const name = $("#customerName");
  const email = $("#customerEmail");
  const phone = $("#customerPhone");
  if (name) name.value = user.name || "";
  if (email) email.value = user.email || currentSession.email;
  if (phone) phone.value = (user.phone || "").replace(/^\+52\s*/, "").replace(/\D/g, "");
}
function cartDraftKey(email = currentSession?.email) {
  return `su-cart-draft:${normalizeEmail(email || "")}`;
}
function saveCartDraft() {
  if (currentSession?.role !== "customer") return;
  const form = $("#orderForm");
  if (!form) return;
  const draft = {
    customerPhone: $("#customerPhone").value,
    orderType: $("#orderType").value,
    orderNotes: $("#orderNotes").value,
    updatedAt: new Date().toISOString()
  };
  try { localStorage.setItem(cartDraftKey(), JSON.stringify(draft)); } catch {}
}
function restoreCartDraft() {
  if (currentSession?.role !== "customer") return;
  const draft = readStorage(cartDraftKey(), null);
  if (!draft) {
    fillCheckoutProfile();
    return;
  }
  fillCheckoutProfile();
  ["customerPhone","orderType","orderNotes"].forEach(id => {
    const field = $(`#${id}`);
    if (field && draft[id] !== undefined) field.value = draft[id];
  });
}
function clearCartDraft() {
  if (currentSession?.role !== "customer") return;
  try { localStorage.removeItem(cartDraftKey()); } catch {}
}
function openCartModal({preserveForm = false} = {}) {
  if (!requireCustomerSession()) return;
  restoreCartDraft();
  renderCart();
  $("#cartOverlay").hidden = false;
  document.body.classList.add("orders-modal-open");
  $("#cartClose").focus();
}
function closeCartModal() {
  saveCartDraft();
  $("#cartOverlay").hidden = true;
  if ($("#ordersOverlay").hidden && $("#accountOverlay").hidden) document.body.classList.remove("orders-modal-open");
}
function addDishToCart(id, {open = true} = {}) {
  const dish = dishes.find(item => item.id === Number(id));
  if (!dish) return;
  const existing = cart.find(item => item.id === dish.id);
  if (existing) existing.qty += 1;
  else cart.push({id:dish.id, qty:1});
  renderCart();
  if (open) openCartModal();
  showNotice(`${dish.name} se agregó a tu pedido.`, "success");
}

function requireCustomerSession() {
  if (currentSession?.role === "customer") return true;
  if (currentSession?.role === "admin") {
    showNotice("La cuenta de administrador no puede realizar pedidos de cliente.", "info");
    return false;
  }
  openAccountModal("login");
  setAccountFeedback("Inicia sesión o crea una cuenta para realizar pedidos.", true);
  return false;
}
let noticeTimer;
function showNotice(message, kind = "success") {
  const notice = $("#notice");
  if (!notice) return;
  notice.textContent = message;
  notice.className = `notice toast toast-${kind} show`;
  notice.setAttribute("role", kind === "error" ? "alert" : "status");
  window.clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => {
    notice.classList.remove("show");
  }, 3600);
}
function renderCategoryFilters() {
  const container = document.querySelector(".filters");
  if (!container) return;
  const categories = [...new Set(dishes.map(dish => String(dish.category || "").trim()).filter(Boolean))];
  const options = ["Todos", ...categories];
  if (!options.includes(activeCategory)) activeCategory = "Todos";
  container.innerHTML = options.map(category =>
    `<button class="filter${category === activeCategory ? " active" : ""}" data-category="${escapeMenuText(category)}" type="button">${escapeMenuText(category)}</button>`
  ).join("");
}
function renderMenu() {
  renderCategoryFilters();
  const normalizedTerm = dishSearchTerm.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const visible = dishes.filter(d => {
    const matchesCategory = activeCategory === "Todos" || d.category === activeCategory;
    const searchable = `${d.name} ${d.category} ${d.description || ""}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    return matchesCategory && (!normalizedTerm || searchable.includes(normalizedTerm));
  });
  const resultCount = $("#searchResultCount");
  if (resultCount) resultCount.textContent = dishSearchTerm
    ? `${visible.length} ${visible.length === 1 ? "resultado encontrado" : "resultados encontrados"}`
    : `${dishes.length} platillos disponibles`;
  const clearSearch = $("#clearDishSearch");
  if (clearSearch) clearSearch.hidden = !dishSearchTerm;
  $("#menuGrid").innerHTML = visible.length ? visible.map(d => `
    <article class="dish-card">
      <div class="dish-art" style="background:${escapeMenuText(d.color || "#f3eadc")}">
        <img class="dish-photo" src="${escapeMenuText(d.image || "images/hamburguesa.jpg")}" alt="${escapeMenuText(d.name)}" loading="lazy" onerror="this.style.display='none';this.nextElementSibling.style.display='grid'">
        <span class="dish-emoji photo-fallback" aria-hidden="true" style="display:none">${escapeMenuText(d.emoji || "🍽️")}</span>
      </div>
      <div class="dish-body">
        <div class="dish-meta"><h3>${escapeMenuText(d.name)}</h3><span class="price">${money(Number(d.price)||0)}</span></div>
        <p>${escapeMenuText(d.description)}</p>
        ${isAdminPreview ? "" : `<button class="add-button" data-add="${Number(d.id)}">+ Agregar al pedido</button>`}
      </div>
    </article>`).join("") : `<div class="menu-empty-state">
      <span class="menu-empty-icon" aria-hidden="true">⌕</span>
      <strong>No encontramos platillos</strong>
      <p>Prueba con otro nombre o selecciona una categoría diferente.</p>
      <button type="button" id="resetMenuSearch">Limpiar búsqueda</button>
    </div>`;
}
function renderCart() {
  cart = cart.filter(item => dishes.some(dish => dish.id === item.id) && Number(item.qty) > 0);
  const count = cart.reduce((sum,item) => sum + Number(item.qty || 0), 0);
  const currentItemsCount = $("#currentItemsCount");
  if (currentItemsCount) currentItemsCount.textContent = `${count} ${count === 1 ? "artículo" : "artículos"}`;
  const modalCount = $("#cartModalCount");
  if (modalCount) modalCount.textContent = count;
  const navCartCount = $("#cartNavCount");
  if (navCartCount) navCartCount.textContent = count;
  const cartItems = $("#cartItems");
  if (cartItems) {
    if (!cart.length) {
      cartItems.innerHTML = '<div class="cart-empty"><span>＋</span><strong>Tu pedido está vacío</strong><p>Explora el menú y agrega tus platillos favoritos.</p></div>';
    } else {
      cartItems.innerHTML = cart.map(item => {
        const dish = dishes.find(d => d.id === item.id);
        return `<article class="cart-item">
          <img src="${escapeHtml(dish.image || '')}" alt="${escapeHtml(dish.name)}" loading="lazy">
          <div class="cart-item-info"><h4>${escapeHtml(dish.name)}</h4><small>${money(dish.price)} por unidad</small>
            <div class="cart-controls">
              <button type="button" class="qty-button" data-qty="${dish.id}" data-change="-1" aria-label="Disminuir ${escapeHtml(dish.name)}">−</button>
              <span>${item.qty}</span>
              <button type="button" class="qty-button" data-qty="${dish.id}" data-change="1" aria-label="Aumentar ${escapeHtml(dish.name)}">+</button>
              <button type="button" class="remove-button" data-remove="${dish.id}">Quitar</button>
            </div>
          </div><strong class="cart-item-subtotal">${money(dish.price * item.qty)}</strong>
        </article>`;
      }).join("");
    }
  }
  const total = cart.reduce((sum,item) => {
    const dish = dishes.find(d => d.id === item.id);
    return sum + (dish ? dish.price * item.qty : 0);
  }, 0);
  const totalNode = $("#cartTotal");
  if (totalNode) totalNode.textContent = money(total);
  const confirmButton = $("#confirmOrderButton");
  if (confirmButton) confirmButton.disabled = !cart.length;
  saveStorage("su-cart", cart);
  updateOrdersBadge();
}

function updateOrdersBadge() {
  const ordersBadge = $("#ordersNavCount");
  const alertBadge = $("#ordersAlertCount");
  const visibleOrders = orders.filter(order =>
    currentSession?.role === "customer" && normalizeEmail(order.userEmail) === normalizeEmail(currentSession.email)
  );
  if (ordersBadge) {
    ordersBadge.textContent = visibleOrders.length;
    ordersBadge.setAttribute("aria-label", `${visibleOrders.length} pedidos registrados`);
    ordersBadge.title = `${visibleOrders.length} pedidos registrados`;
  }
  const unread = currentSession?.role === "customer"
    ? getCustomerNotifications().filter(item => !item.read).length : 0;
  if (alertBadge) {
    alertBadge.textContent = unread > 9 ? "9+" : unread;
    alertBadge.hidden = unread === 0;
    alertBadge.title = `${unread} actualizaciones sin leer`;
  }
}
function getOrderProgress(order) {
  const status = order.status || "Pendiente";
  const steps = ["Pendiente", "En preparación", "Listo para recoger", "Entregado"];
  return {steps, index: steps.indexOf(status), cancelled: status === "Cancelado"};
}
function renderOrders() {
  const visibleOrders = currentSession?.role === "admin" ? orders :
    orders.filter(order => currentSession?.role === "customer" && normalizeEmail(order.userEmail) === normalizeEmail(currentSession.email));
  const ordersCount = $("#ordersCount");
  if (ordersCount) ordersCount.textContent = visibleOrders.length;
  renderOrderNotifications();
  updateOrdersBadge();
  if (!visibleOrders.length) {
    $("#ordersList").innerHTML = `<div class="orders-empty">
      <span aria-hidden="true">▤</span>
      <strong>Aún no tienes pedidos</strong>
      <p>Cuando confirmes tu primera compra, podrás consultar aquí su seguimiento.</p>
      <button type="button" class="orders-browse" id="browseMenuFromOrders">Explorar menú</button>
    </div>`;
    return;
  }
  $("#ordersList").innerHTML = visibleOrders.map(order => {
    const progress = getOrderProgress(order);
    const status = order.status || "Pendiente";
    const totalItems = (order.items || []).reduce((n,item)=>n+Number(item.qty||0),0);
    const isFinal = progress.cancelled || status === "Entregado";
    const timeline = progress.cancelled
      ? `<div class="customer-order-cancelled"><span aria-hidden="true">×</span> Pedido cancelado</div>`
      : `<ol class="customer-order-progress" aria-label="Seguimiento del pedido">
          ${progress.steps.map((step, index) => `<li class="${index < progress.index || (status === "Entregado" && index === progress.index) ? "is-complete" : ""} ${index === progress.index && status !== "Entregado" ? "is-current" : ""}">
            <span class="progress-marker">${index < progress.index || (status === "Entregado" && index === progress.index) ? "✓" : index + 1}</span>
            <span>${escapeHtml(step)}</span>
          </li>`).join("")}
        </ol>`;
    const itemsMarkup = (order.items || []).map(item => {
      const dish = dishes.find(d => d.id === item.id);
      return `<span>${Number(item.qty)||0} × ${escapeHtml(dish?.name || "Platillo")}</span>`;
    }).join("");
    const notesMarkup = order.notes ? `<p class="saved-order-notes">Nota: ${escapeHtml(order.notes)}</p>` : "";
    if (isFinal) {
      return `<article class="saved-order saved-order-final ${progress.cancelled ? "is-cancelled" : "is-delivered"}">
        <div class="final-order-summary">
          <span class="final-order-symbol" aria-hidden="true">${progress.cancelled ? "×" : "✓"}</span>
          <div class="final-order-primary">
            <div class="saved-order-top">
              <strong>Pedido #${escapeHtml(order.id)}</strong>
              <span class="order-state-pill">${progress.cancelled ? "Cancelado" : "Entregado"}</span>
            </div>
            <p>${escapeHtml(order.date)} · ${totalItems} artículo(s) · ${escapeHtml(order.type)}</p>
          </div>
          <strong class="final-order-total">${money(order.total)}</strong>
          <button class="final-order-details" type="button" data-toggle-order-detail="${escapeHtml(order.id)}" aria-expanded="false">Ver detalle <span aria-hidden="true">⌄</span></button>
        </div>
        <div class="final-order-detail" id="orderDetail-${escapeHtml(order.id)}" hidden>
          <div class="saved-order-items">${itemsMarkup}</div>
          ${notesMarkup}
          <div class="final-order-result">${timeline}</div>
        </div>
      </article>`;
    }
    const canCancel = status === "Pendiente";
    return `<article class="saved-order saved-order-active">
      <div class="saved-order-main">
        <div class="saved-order-top">
          <strong>Pedido #${escapeHtml(order.id)}</strong>
          <span class="order-state-pill">${escapeHtml(status)}</span>
        </div>
        <p>${escapeHtml(order.date)} · ${escapeHtml(order.type)} · ${totalItems} artículo(s)</p>
        <div class="saved-order-items">${itemsMarkup}</div>
        ${notesMarkup}
        <strong class="saved-order-total">${money(order.total)}</strong>
        <div class="customer-order-tracking">
          <span class="tracking-label">SEGUIMIENTO DEL PEDIDO</span>
          ${timeline}
          ${canCancel ? `<p class="cancel-policy">Puedes cancelar este pedido mientras permanezca pendiente.</p>` :
            `<p class="cancel-policy">El restaurante ya comenzó a atender tu pedido. La cancelación ya no está disponible.</p>`}
        </div>
      </div>
      ${canCancel ? `<button class="cancel-order-button" type="button" data-cancel-order="${escapeHtml(order.id)}">Cancelar pedido</button>` : ""}
    </article>`;
  }).join("");
}
let ordersReturnToCart = false;
function openOrdersModal({returnToCart = false} = {}) {
  if (currentSession?.role !== "customer") {
    if (currentSession?.role === "admin") {
      showNotice("La cuenta administrativa consulta los pedidos desde su panel.", "info");
      return;
    }
    openAccountModal("login");
    setAccountFeedback("Inicia sesión como cliente para consultar tus pedidos.", true);
    return;
  }
  ordersReturnToCart = returnToCart;
  const returnRow = $("#ordersReturnRow");
  if (returnRow) returnRow.hidden = !ordersReturnToCart;
  syncOrderStatusNotifications();
  markCustomerNotificationsRead();
  renderOrders();
  $("#ordersOverlay").hidden = false;
  document.body.classList.add("orders-modal-open");
  $("#ordersClose").focus();
}
function closeOrdersModal() {
  $("#ordersOverlay").hidden = true;
  ordersReturnToCart = false;
  if ($("#ordersReturnRow")) $("#ordersReturnRow").hidden = true;
  if ($("#cartOverlay").hidden && $("#accountOverlay").hidden) document.body.classList.remove("orders-modal-open");
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}
// Acceso de clientes y administrador.
$("#accountOpen").addEventListener("click", () => openAccountModal("login"));
$("#ordersOpen").addEventListener("click", openOrdersModal);
$("#cartOpen").addEventListener("click", () => openCartModal());
$("#orderForm").addEventListener("input", saveCartDraft);
$("#orderForm").addEventListener("change", saveCartDraft);
$("#cartClose").addEventListener("click", closeCartModal);
$("#cartOverlay").addEventListener("click", event => { if (event.target === $("#cartOverlay")) closeCartModal(); });
$("#continueShopping").addEventListener("click", () => { closeCartModal(); navigateToMenu(); });
$("#openOrderHistory").addEventListener("click", () => {
  closeCartModal();
  openOrdersModal({returnToCart:true});
});
$("#ordersBackToCart").addEventListener("click", () => {
  if (!ordersReturnToCart) return;
  closeOrdersModal();
  openCartModal({preserveForm:true});
});
$("#ordersClose").addEventListener("click", closeOrdersModal);
$("#ordersOverlay").addEventListener("click", event => {
  if (event.target === $("#ordersOverlay")) closeOrdersModal();
});
$("#ordersList").addEventListener("click", event => {
  const detailButton = event.target.closest("[data-toggle-order-detail]");
  if (detailButton) {
    const detail = $(`#orderDetail-${detailButton.dataset.toggleOrderDetail}`);
    const expanded = detailButton.getAttribute("aria-expanded") === "true";
    if (detail) detail.hidden = expanded;
    detailButton.setAttribute("aria-expanded", String(!expanded));
    detailButton.innerHTML = expanded ? 'Ver detalle <span aria-hidden="true">⌄</span>' : 'Ocultar detalle <span aria-hidden="true">⌃</span>';
    return;
  }
  if (event.target.closest("#browseMenuFromOrders")) {
    closeOrdersModal();
    navigateToMenu();
    return;
  }
  const button = event.target.closest("[data-cancel-order]");
  if (!button) return;
  const targetOrder = orders.find(order => String(order.id) === button.dataset.cancelOrder);
  if (!targetOrder || currentSession?.role !== "customer" ||
      targetOrder.userEmail !== currentSession.email || (targetOrder.status || "Pendiente") !== "Pendiente") return;
  if (!window.confirm("¿Deseas cancelar este pedido? Esta acción no se puede deshacer.")) return;
  const previousStatus = targetOrder.status;
  targetOrder.status = "Cancelado";
  targetOrder.cancelledAt = new Date().toISOString();
  if (!saveStorage("su-orders", orders)) {
    targetOrder.status = previousStatus;
    delete targetOrder.cancelledAt;
    showNotice("No fue posible cancelar el pedido. Inténtalo nuevamente.", "error");
    return;
  }
  setOrderStatusAsSeen(targetOrder);
  renderOrders();
  showNotice("Tu pedido fue cancelado correctamente.", "success");
});
$("#accountClose").addEventListener("click", closeAccountModal);
$("#accountOverlay").addEventListener("click", event => {
  if (event.target === $("#accountOverlay")) closeAccountModal();
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
    if (!$("#cartOverlay").hidden) closeCartModal();
    else if (!$("#ordersOverlay").hidden) closeOrdersModal();
    else if (!$("#accountOverlay").hidden) closeAccountModal();
  }
});
$("#accountTabs").addEventListener("click", event => {
  const button = event.target.closest("[data-account-tab]");
  if (button) switchAccountTab(button.dataset.accountTab);
});
// Mostrar u ocultar contraseñas sin alterar el valor escrito.
document.querySelectorAll("[data-toggle-password]").forEach(button => {
  button.addEventListener("click", () => {
    const input = document.getElementById(button.dataset.togglePassword);
    if (!input) return;
    const reveal = input.type === "password";
    input.type = reveal ? "text" : "password";
    button.classList.toggle("is-visible", reveal);
    button.setAttribute("aria-label", reveal ? "Ocultar contraseña" : "Mostrar contraseña");
    button.setAttribute("title", reveal ? "Ocultar contraseña" : "Mostrar contraseña");
    button.setAttribute("aria-pressed", String(reveal));
    input.focus();
  });
});
document.querySelectorAll("#loginEmail, #registerEmail").forEach(input => {
  input.addEventListener("input", () => {
    input.classList.remove("input-invalid");
    input.removeAttribute("aria-invalid");
    if ($("#accountFeedback").classList.contains("error")) setAccountFeedback("");
  });
});
$("#registerPhone").addEventListener("input", event => {
  event.target.value = event.target.value.replace(/\D/g, "").slice(0,10);
});
$("#registerForm").addEventListener("submit", async event => {
  event.preventDefault();
  const formElement = event.currentTarget;
  const form = new FormData(formElement);
  const name = String(form.get("name")).trim().replace(/\s+/g," ");
  const email = normalizeEmail(form.get("email"));
  const phone = String(form.get("phone")).replace(/\D/g,"");
  const password = String(form.get("password"));
  const confirm = String(form.get("confirm"));
  if (name.length < 3) return setAccountFeedback("Ingresa tu nombre completo para continuar.", true);
  if (!isAllowedEmail(email)) {
    $("#registerEmail").classList.add("input-invalid");
    $("#registerEmail").setAttribute("aria-invalid", "true");
    return setAccountFeedback("Correo electrónico inválido. Ingresa una dirección válida de Gmail o Hotmail, por ejemplo: nombre@gmail.com.", true);
  }
  if (phone.length !== 10) return setAccountFeedback("El número telefónico debe contener exactamente 10 dígitos.", true);
  if (password.length < 8) return setAccountFeedback("La contraseña debe contener al menos 8 caracteres.", true);
  if (password !== confirm) return setAccountFeedback("Las contraseñas no coinciden. Verifica ambos campos.", true);
  if (email === ADMIN_ACCOUNT.email) return setAccountFeedback("Este correo está reservado para la cuenta de administración. Ingresa otro correo electrónico.", true);
  if (registeredUsers.some(user => user.email === email)) return setAccountFeedback("Ya existe una cuenta registrada con este correo electrónico. Inicia sesión o utiliza otra dirección.", true);
  try {
    const salt = crypto.randomUUID();
    const passwordHash = await hashPassword(password, salt);
    const newUser = {id: crypto.randomUUID(), name, email, phone: `+52 ${phone}`, salt, passwordHash, createdAt: new Date().toISOString()};
    const updatedUsers = [...registeredUsers, newUser];
    if (!saveStorage("su-users", updatedUsers)) return setAccountFeedback("No se pudo guardar la cuenta. Revisa el almacenamiento del navegador.", true);
    registeredUsers = updatedUsers;
    const newSession = {email, role:"customer"};
    if (!saveStorage("su-session", newSession)) {
      registeredUsers = registeredUsers.filter(user => user.email !== email);
      saveStorage("su-users", registeredUsers);
      return setAccountFeedback("La cuenta se creó, pero no se pudo iniciar la sesión. Inténtalo nuevamente.", true);
    }
    currentSession = newSession;
    refreshAccountNavigation();
    updateOrderAccess();
    renderOrders();
    fillCheckoutProfile();
    formElement.reset();
    showAccountSession(true);
    if (pendingDishId !== null) {
      const id = pendingDishId; pendingDishId = null;
      closeAccountModal();
      addDishToCart(id, {open:true});
    }
  } catch (error) {
    console.error("Error en el registro:", error);
    setAccountFeedback("No fue posible completar el registro. Comprueba que uses localhost o HTTPS e inténtalo de nuevo.", true);
  }
});
$("#loginForm").addEventListener("submit", async event => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const email = normalizeEmail(form.get("email"));
  const password = String(form.get("password"));
  if (!isAllowedEmail(email)) {
    $("#loginEmail").classList.add("input-invalid");
    $("#loginEmail").setAttribute("aria-invalid", "true");
    return setAccountFeedback("Correo electrónico inválido. Ingresa una dirección válida de Gmail o Hotmail.", true);
  }
  if (!password) return setAccountFeedback("Ingresa tu contraseña para continuar.", true);
  if (email === ADMIN_ACCOUNT.email) {
    if (password !== ADMIN_ACCOUNT.password) return setAccountFeedback("La contraseña ingresada es incorrecta. Verifica tus credenciales e inténtalo nuevamente.", true);
    const adminSession = {email, role:"admin"};
    if (!saveStorage("su-session", adminSession)) return setAccountFeedback("No se pudo guardar la sesión administrativa.", true);
    currentSession = adminSession;
    window.location.href = "./admin.html";
    return;
  }
  const user = registeredUsers.find(item => item.email === email);
  if (!user) return setAccountFeedback("No encontramos una cuenta asociada a este correo electrónico. Verifica la dirección o crea una cuenta.", true);
  try {
    const candidate = await hashPassword(password, user.salt);
    if (candidate !== user.passwordHash) return setAccountFeedback("La contraseña ingresada es incorrecta. Verifica tus credenciales e inténtalo nuevamente.", true);
    const customerSession = {email, role:"customer"};
    if (!saveStorage("su-session", customerSession)) return setAccountFeedback("No se pudo guardar la sesión. Revisa el almacenamiento del navegador.", true);
    currentSession = customerSession;
    refreshAccountNavigation();
    updateOrderAccess();
    renderOrders();
    fillCheckoutProfile();
    showAccountSession();
    if (pendingDishId !== null) {
      const id = pendingDishId; pendingDishId = null;
      closeAccountModal();
      addDishToCart(id, {open:true});
    }
  } catch (error) {
    console.error("Error al iniciar sesión:", error);
    setAccountFeedback("No fue posible validar las credenciales. Inténtalo nuevamente.", true);
  }
});
$("#logoutButton").addEventListener("click", () => {
  localStorage.removeItem("su-session");
  currentSession = null;
  cart = [];
  saveStorage("su-cart", cart);
  renderCart();
  refreshAccountNavigation();
  updateOrderAccess();
  renderOrders();
  closeAccountModal();
  showNotice("Has cerrado sesión correctamente.", "success");
});
$("#menuGrid").addEventListener("click", event => {
  const button = event.target.closest("[data-add]");
  if (!button) return;
  const id = Number(button.dataset.add);
  if (!requireCustomerSession()) { pendingDishId = id; return; }
  addDishToCart(id, {open:true});
});
$(".filters").addEventListener("click", event => {
  const button = event.target.closest("[data-category]");
  if (!button) return;
  activeCategory = button.dataset.category;
  document.querySelectorAll(".filter").forEach(b=>b.classList.toggle("active", b===button));
  renderMenu();
});
$("#dishSearch").addEventListener("input", event => {
  dishSearchTerm = event.target.value.trim();
  renderMenu();
});
$("#clearDishSearch").addEventListener("click", () => {
  dishSearchTerm = "";
  $("#dishSearch").value = "";
  renderMenu();
  $("#dishSearch").focus();
});
$("#menuGrid").addEventListener("click", event => {
  if (event.target.closest("#resetMenuSearch")) {
    dishSearchTerm = "";
    activeCategory = "Todos";
    $("#dishSearch").value = "";
    renderMenu();
  }
});
$("#cartItems").addEventListener("click", event => {
  const qtyButton = event.target.closest("[data-qty]");
  const removeButton = event.target.closest("[data-remove]");
  if (qtyButton) {
    const item = cart.find(i => i.id === Number(qtyButton.dataset.qty));
    if (item) item.qty += Number(qtyButton.dataset.change);
    cart = cart.filter(i => i.qty > 0);
    renderCart();
  }
  if (removeButton) {
    cart = cart.filter(i => i.id !== Number(removeButton.dataset.remove));
    renderCart();
    showNotice("Producto retirado del pedido.", "info");
  }
});
$("#orderForm").addEventListener("submit", event => {
  event.preventDefault();
  if (!requireCustomerSession()) return;
  if (!cart.length) { showNotice("Agrega al menos un producto para continuar.", "error"); return; }
  const form = new FormData(event.currentTarget);
  const type = String(form.get("orderType") || "");
  if (!type) { $("#orderType").focus(); showNotice("Selecciona cómo deseas recibir tu pedido.", "error"); return; }
  const user = registeredUsers.find(item => item.email === currentSession.email);
  const phone = String(form.get("customerPhone") || "").replace(/\D/g, "");
  if (phone.length !== 10) { $("#customerPhone").focus(); showNotice("Verifica que el teléfono tenga exactamente 10 dígitos.", "error"); return; }
  const total = cart.reduce((sum,item) => sum + (dishes.find(d => d.id === item.id)?.price || 0) * item.qty, 0);
  const order = {
    id: Date.now().toString().slice(-6),
    name: user?.name || String(form.get("customerName") || "").trim(),
    userEmail: currentSession.email,
    phone: `+52 ${phone}`,
    type,
    notes: String(form.get("orderNotes") || "").trim(),
    items: cart.map(item => ({...item})),
    total,
    status: "Pendiente",
    date: new Date().toLocaleString("es-MX", {dateStyle:"medium",timeStyle:"short"})
  };
  orders.unshift(order);
  if (saveStorage("su-orders", orders)) {
    setOrderStatusAsSeen(order);
    clearCartDraft();
    cart = [];
    renderCart();
    renderOrders();
    event.currentTarget.reset();
    fillCheckoutProfile();
    closeCartModal();
    showNotice("Pedido confirmado y guardado correctamente.", "success");
    if (typeof notifyApp === "function") notifyApp("Pedido confirmado", `Tu pedido #${order.id} fue registrado correctamente.`, `su-order-${order.id}`);
    if (typeof vibrate === "function") vibrate([40, 30, 40]);
    openOrdersModal();
  } else {
    orders.shift();
  }
});

$("#menuToggle").addEventListener("click", () => {
  const nav = $("#mainNav");
  const open = nav.classList.toggle("open");
  $("#menuToggle").setAttribute("aria-expanded", String(open));
});
$("#mainNav").addEventListener("click", event => {
  if (event.target.closest("a, button")) { $("#mainNav").classList.remove("open"); $("#menuToggle").setAttribute("aria-expanded","false"); }
});
function updateConnectionStatus() {
  $("#connectionBanner").hidden = navigator.onLine;
}

// Detecta cambios realizados desde el panel administrativo en otra pestaña del mismo navegador.
window.addEventListener("storage", event => {
  if (event.key === "su-orders") {
    orders = readStorage("su-orders", []);
    const changes = syncOrderStatusNotifications({notify:true});
    updateOrdersBadge();
    if (!$("#ordersOverlay").hidden) renderOrders();
  }
});
window.addEventListener("focus", () => {
  const previousUnread = currentSession?.role === "customer"
    ? getCustomerNotifications().filter(item => !item.read).length : 0;
  orders = readStorage("su-orders", orders);
  const changes = syncOrderStatusNotifications({notify: previousUnread === 0});
  updateOrdersBadge();
  if (!$("#ordersOverlay").hidden) renderOrders();
});

window.addEventListener("online", updateConnectionStatus);
window.addEventListener("offline", updateConnectionStatus);
$("#year").textContent = new Date().getFullYear();
// Aplica la política también a cuentas y sesiones que ya estuvieran guardadas localmente.
const cleanedUsers = registeredUsers.filter(user =>
  isAllowedEmail(user.email) && normalizeEmail(user.email) !== ADMIN_ACCOUNT.email);
if (cleanedUsers.length !== registeredUsers.length) {
  registeredUsers = cleanedUsers;
  saveStorage("su-users", registeredUsers);
}
const validAdminSession = currentSession?.role === "admin" && currentSession.email === ADMIN_ACCOUNT.email;
const validCustomerSession = currentSession?.role === "customer" &&
  isAllowedEmail(currentSession.email) &&
  registeredUsers.some(user => user.email === currentSession.email);
if (currentSession && !validAdminSession && !validCustomerSession) {
  currentSession = null;
  localStorage.removeItem("su-session");
}
refreshAccountNavigation();
if (currentSession?.role === "customer") {
  const activeUser = registeredUsers.find(user => user.email === currentSession.email);
  if (activeUser) {
    fillCheckoutProfile();
  }
}
updateOrderAccess();

if (isAdminPreview) {
  document.body.classList.add("admin-menu-preview");
  const menuSubtitle = document.querySelector(".menu-section .section-heading > p");
  if (menuSubtitle) menuSubtitle.textContent = "Consulta los platillos disponibles en el restaurante.";
  const ordersLink = $("#ordersOpen");
  if (ordersLink) ordersLink.remove();
  const accountButton = $("#accountOpen");
  if (accountButton) {
    const panelLink = document.createElement("a");
    panelLink.href = "./admin.html";
    panelLink.className = "account-nav-button admin-return-link";
    panelLink.textContent = "Volver al panel";
    accountButton.replaceWith(panelLink);
  }
  document.querySelector(".order-section")?.remove();
  document.querySelector(".hero-note")?.remove();
}

renderMenu();
renderCart();
renderOrders();
updateConnectionStatus();

// Permite volver desde Nosotros directamente al apartado solicitado.
const pageAction = new URLSearchParams(window.location.search);
if (pageAction.has("openCart") || pageAction.has("openOrders") || pageAction.has("openAccount")) {
  window.setTimeout(() => {
    if (pageAction.has("openCart")) openCartModal();
    else if (pageAction.has("openOrders")) openOrdersModal();
    else openAccountModal("login");
    window.history.replaceState({}, "", window.location.pathname + window.location.hash);
  }, 80);
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", async () => {
    try {
      const registration = await navigator.serviceWorker.register("./service-worker.js", { updateViaCache: "none" });
      await registration.update().catch(() => {});
      // Espera a que la instalación/activación se complete y vuelve a comprobar el estado.
      navigator.serviceWorker.ready.then(() => {
        if (typeof updatePwaStatus === "function") updatePwaStatus();
      }).catch(() => {});
      if (typeof updatePwaStatus === "function") updatePwaStatus();
    } catch (error) {
      console.error("No se pudo registrar el Service Worker:", error);
      const label = document.querySelector("#pwaStatusText");
      if (label) label.textContent = "No se pudo registrar el Service Worker. Comprueba que service-worker.js esté en la carpeta raíz y abre la web con localhost.";
    }
  });
}

// Carrusel de fotografías: botones, indicadores y avance automático.
let currentSlide = 0;
let carouselTimer;
function showSlide(index) {
  const slides = [...document.querySelectorAll(".carousel-slide")];
  const dots = [...document.querySelectorAll(".carousel-dot")];
  if (!slides.length) return;
  currentSlide = (index + slides.length) % slides.length;
  slides.forEach((slide,i) => slide.classList.toggle("active", i === currentSlide));
  dots.forEach((dot,i) => {
    dot.classList.toggle("active", i === currentSlide);
    dot.setAttribute("aria-pressed", String(i === currentSlide));
  });
}
function startCarousel() {
  window.clearInterval(carouselTimer);
  carouselTimer = window.setInterval(() => showSlide(currentSlide + 1), 5000);
}
$("#carouselPrev")?.addEventListener("click", () => { showSlide(currentSlide - 1); startCarousel(); });
$("#carouselNext")?.addEventListener("click", () => { showSlide(currentSlide + 1); startCarousel(); });
$("#carouselDots")?.addEventListener("click", event => {
  const dot = event.target.closest("[data-slide]");
  if (!dot) return;
  showSlide(Number(dot.dataset.slide));
  startCarousel();
});
startCarousel();
const carousel = document.querySelector(".hero-carousel");
carousel?.addEventListener("mouseenter", () => window.clearInterval(carouselTimer));
carousel?.addEventListener("mouseleave", startCarousel);
carousel?.addEventListener("focusin", () => window.clearInterval(carouselTimer));
carousel?.addEventListener("focusout", startCarousel);
let touchStartX = 0;
carousel?.addEventListener("touchstart", event => { touchStartX = event.changedTouches[0].screenX; }, {passive:true});
carousel?.addEventListener("touchend", event => {
  const delta = event.changedTouches[0].screenX - touchStartX;
  if (Math.abs(delta) > 45) {
    showSlide(currentSlide + (delta < 0 ? 1 : -1));
    startCarousel();
  }
}, {passive:true});

// Comprueba conectividad real, recursos cacheados y estado del Service Worker.
let statusCheckRunning = false;
let lastKnownCacheProgress = {saved: 0, total: 18, failed: []};
let statusRefreshTimer = null;

async function checkInternetConnection() {
  if (!navigator.onLine) return false;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 3500);
  try {
    await fetch("https://www.gstatic.com/generate_204", {
      method: "GET", mode: "no-cors", cache: "no-store", signal: controller.signal
    });
    return true;
  } catch (error) {
    return false;
  } finally {
    window.clearTimeout(timeout);
  }
}

async function updatePwaStatus() {
  const panel = $("#pwaStatus");
  const label = $("#pwaStatusText");
  if (!panel || !label || statusCheckRunning) return;
  statusCheckRunning = true;

  const required = [
    "index.html", "style.css", "app.js", "admin.html", "admin.js", "manifest.json",
    "images/hamburguesa.jpg", "images/pasta.jpg", "images/ensalada.jpg",
    "images/tostadas-aguacate.jpg", "images/limonada.jpg", "images/frappe-cafe.jpg",
    "images/pastel-chocolate.jpg", "images/pay-limon.jpg", "images/bowl-pollo.jpg",
    "icons/icon-192.png", "icons/icon-512.png"
  ];

  try {
    const internetOk = navigator.onLine ? await checkInternetConnection() : false;
    let totalCachedResources = 0;
    let cachedRequired = 0;
    let cacheFound = false;
    let cacheReady = false;
    let failedRequired = [];

    try {
      const names = await caches.keys();
      // Find the current cache by prefix so the UI does not silently break on a version bump.
      const cacheName = names.find(name => name.startsWith("sabores-urbanos-")) || null;
      if (cacheName) {
        cacheFound = true;
        const cache = await caches.open(cacheName);
        const requests = await cache.keys();
        totalCachedResources = requests.length;
        for (const path of required) {
          const response = await cache.match(new URL(path, document.baseURI).href);
          if (response) cachedRequired++;
          else failedRequired.push(path);
        }
        cacheReady = failedRequired.length === 0;
      }
    } catch (error) {
      console.warn("No se pudo leer Cache Storage:", error);
    }

    const swController = "serviceWorker" in navigator && Boolean(navigator.serviceWorker.controller);
    const registration = "serviceWorker" in navigator
      ? await navigator.serviceWorker.getRegistration().catch(() => null)
      : null;
    const swActive = Boolean(registration?.active);
    const offline = !internetOk;

    panel.classList.toggle("online", !offline);
    panel.classList.toggle("offline", offline);
    panel.classList.toggle("cache-ready", cacheReady && swController && swActive);

    let message;
    if (offline && cacheReady && swController && swActive) {
      message = `Sin internet · modo sin conexión activo. ${totalCachedResources} recursos guardados; ${cachedRequired}/${required.length} esenciales verificados.`;
    } else if (offline && cacheReady) {
      message = `Sin internet · caché preparada (${totalCachedResources} recursos; ${cachedRequired}/${required.length} esenciales), pero el Service Worker aún no controla esta página.`;
    } else if (offline) {
      message = `Sin internet · caché incompleta: ${cachedRequired}/${required.length} archivos esenciales guardados. Vuelve a conectarte para completar la preparación.`;
    } else if (cacheReady && swController && swActive) {
      message = `Internet confirmado · caché lista: ${totalCachedResources} recursos guardados; ${cachedRequired}/${required.length} archivos esenciales verificados.`;
    } else if (cacheFound) {
      const progress = lastKnownCacheProgress;
      const current = Math.max(cachedRequired, Number(progress.saved) || 0);
      const total = Number(progress.total) || required.length;
      if (failedRequired.length) {
        message = `Preparando caché: ${current}/${total} recursos. Faltan ${failedRequired.length} archivos esenciales; revisa sus rutas y vuelve a cargar.`;
      } else {
        message = `Caché verificada (${cachedRequired}/${required.length}); Service Worker registrado, esperando activación/control. Si no cambia tras recargar, elimina el registro anterior en DevTools.`;
      }
    } else if (swActive) {
      const current = Number(lastKnownCacheProgress.saved) || 0;
      const total = Number(lastKnownCacheProgress.total) || 18;
      message = `Service Worker activo · preparando caché: ${current}/${total} recursos guardados…`;
    } else {
      message = "Internet disponible · registrando el Service Worker para preparar la caché…";
    }

    if (label.textContent !== message) label.textContent = message;
  } catch (error) {
    panel.classList.remove("online", "cache-ready");
    panel.classList.add("offline");
    label.textContent = "No se pudo comprobar el estado de la PWA. Revisa la consola del navegador.";
    console.error("Error comprobando el estado PWA:", error);
  } finally {
    statusCheckRunning = false;
    window.clearTimeout(statusRefreshTimer);
    statusRefreshTimer = window.setTimeout(updatePwaStatus, 2500);
  }
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.addEventListener("message", event => {
    if (event.data?.type === "CACHE_PROGRESS") {
      lastKnownCacheProgress = {
        saved: Number(event.data.saved) || 0,
        total: Number(event.data.total) || 18,
        failed: event.data.failed ? [...(lastKnownCacheProgress.failed || []), event.data.failed] : (lastKnownCacheProgress.failed || [])
      };
      updatePwaStatus();
    }
    if (event.data?.type === "CACHE_FINISHED") {
      lastKnownCacheProgress = {
        saved: Number(event.data.saved) || 0,
        total: Number(event.data.total) || 18,
        failed: lastKnownCacheProgress.failed || []
      };
      updatePwaStatus();
    }
  });
  navigator.serviceWorker.addEventListener("controllerchange", updatePwaStatus);
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    window.setTimeout(updatePwaStatus, 150);
  });
  navigator.serviceWorker.ready.then(updatePwaStatus).catch(updatePwaStatus);
}
window.addEventListener("online", updatePwaStatus);
window.addEventListener("offline", updatePwaStatus);
document.addEventListener("visibilitychange", () => { if (!document.hidden) updatePwaStatus(); });
window.addEventListener("load", () => window.setTimeout(updatePwaStatus, 500));

window.addEventListener("storage", event => {
  if (event.key === "su-menu") {
    dishes = readStorage("su-menu", defaultDishes);
    renderMenu();
    renderCart();
  }
});

// Sincroniza el seguimiento entre pestañas abiertas en el mismo navegador.
window.addEventListener("storage", event => {
  if (event.key === "su-orders") {
    orders = readStorage("su-orders", []);
    renderOrders();
  }
});


// v27: resalta la sección activa sin alterar el contenido ni la lógica del menú.
(() => {
  const menuSection = document.getElementById("menu");
  const menuLink = document.getElementById("menuNavLink");
  if (!menuSection || !menuLink) return;
  const setActive = active => {
    menuLink.classList.toggle("is-active", active);
    if (active) menuLink.setAttribute("aria-current", "page");
    else menuLink.removeAttribute("aria-current");
  };
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => {
      const entry = entries[0];
      if (entry) setActive(entry.isIntersecting);
    }, { rootMargin: "-18% 0px -62% 0px", threshold: 0 });
    observer.observe(menuSection);
  } else {
    const update = () => {
      const rect = menuSection.getBoundingClientRect();
      setActive(rect.top < window.innerHeight * .75 && rect.bottom > window.innerHeight * .25);
    };
    window.addEventListener("scroll", update, {passive:true});
    update();
  }
})();

/* ============================================================
   PWA COMPLETA
   1) Datos locales, remotos y offline
   2) Notificaciones del sistema
   3) API de geolocalización (navegador + servidor)
   4) Elementos físicos del dispositivo (cámara, vibración, batería)
   5) Exposición de la aplicación (instalar y compartir)
   ============================================================ */

/* ------------------------------------------------------------
   1) DATOS LOCALES, REMOTOS Y OFFLINE
   Orden de prioridad: menú editado en el dispositivo (local) →
   api/menu.php (remoto) → última copia remota guardada (offline).
   ------------------------------------------------------------ */
const MENU_REMOTE_URL = "api/menu.php";
let menuDataSource = "local";

function setDataSourceBadge(source, detail = "") {
  menuDataSource = source;
  const badge = $("#dataSourceBadge");
  if (!badge) return;
  const labels = {
    remote: "Datos: remotos (servidor)",
    local: "Datos: locales (dispositivo)",
    offline: "Datos: sin conexión (caché)"
  };
  badge.textContent = labels[source] || `Datos: ${source}`;
  badge.dataset.state = source;
  if (detail) badge.title = detail;
}

function applyRemoteDishes(remoteDishes) {
  dishes = remoteDishes.map(dish => ({...dish, price: Math.max(1, Math.round(Number(dish.price) || 1))}));
  if ($("#menuGrid")) renderMenu();
  if ($("#cartItems")) renderCart();
}

async function loadMenuFromSources() {
  const hasLocalEdits = Boolean(localStorage.getItem("su-menu"));
  try {
    const response = await fetch(MENU_REMOTE_URL, {cache: "no-store"});
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    const remoteDishes = Array.isArray(payload.dishes) ? payload.dishes : [];
    if (!remoteDishes.length) throw new Error("El menú remoto está vacío.");
    saveStorage("su-menu-remote", remoteDishes);
    if (!hasLocalEdits) {
      applyRemoteDishes(remoteDishes);
      if (navigator.onLine) {
        setDataSourceBadge("remote", `Servido por ${MENU_REMOTE_URL} · ${remoteDishes.length} platillos · ${new Date(payload.generatedAt).toLocaleString("es-MX")}`);
      } else {
        setDataSourceBadge("offline", `Sin conexión: copia remota servida desde la caché del navegador (${remoteDishes.length} platillos).`);
      }
    } else if (navigator.onLine) {
      setDataSourceBadge("local", "Menú con cambios guardados en este dispositivo (también existe una copia remota).");
    } else {
      setDataSourceBadge("offline", "Sin conexión: se muestran los datos guardados en este dispositivo.");
    }
  } catch (error) {
    console.warn("No se pudo cargar el menú remoto:", error);
    const cachedRemote = readStorage("su-menu-remote", null);
    if (Array.isArray(cachedRemote) && cachedRemote.length) {
      if (!hasLocalEdits) applyRemoteDishes(cachedRemote);
      setDataSourceBadge("offline", `Sin respuesta del servidor; se usa la última copia remota (${cachedRemote.length} platillos).`);
    } else {
      setDataSourceBadge("offline", `Sin conexión al servidor; se usa el menú local (${dishes.length} platillos).`);
    }
  }
}

/* ------------------------------------------------------------
   2) NOTIFICACIONES DEL SISTEMA (Notification API + Service Worker)
   ------------------------------------------------------------ */
function notificationsSupported() { return "Notification" in window; }

function refreshNotifyButton() {
  const button = $("#notifyEnableBtn");
  if (!button) return;
  button.classList.remove("is-active", "is-blocked");
  button.disabled = false;
  if (!notificationsSupported()) {
    button.textContent = "🔕 Notificaciones no disponibles";
    button.disabled = true;
    button.classList.add("is-blocked");
  } else if (Notification.permission === "granted") {
    button.textContent = "🔔 Notificaciones activas";
    button.classList.add("is-active");
    button.disabled = true;
  } else if (Notification.permission === "denied") {
    button.textContent = "🔕 Notificaciones bloqueadas";
    button.classList.add("is-blocked");
  } else {
    button.textContent = "🔔 Activar notificaciones";
  }
}

async function notifyApp(title, body, tag = "sabores-urbanos") {
  if (!notificationsSupported() || Notification.permission !== "granted") return false;
  const payload = {
    body: String(body || ""),
    tag,
    icon: "icons/icon-192.png",
    badge: "icons/icon-192.png",
    data: {url: "./index.html"}
  };
  try {
    const registration = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : null;
    if (registration && registration.showNotification) {
      await registration.showNotification(title, payload);
      return true;
    }
  } catch (error) {
    console.warn("showNotification falló, se intenta con Notification():", error);
  }
  try {
    new Notification(title, payload);
    return true;
  } catch (error) {
    console.warn("No se pudo mostrar la notificación:", error);
    return false;
  }
}

async function requestNotificationPermission() {
  if (!notificationsSupported()) {
    showNotice("Este navegador no permite notificaciones.", "error");
    refreshNotifyButton();
    return;
  }
  try {
    const permission = Notification.permission === "default"
      ? await Notification.requestPermission()
      : Notification.permission;
    refreshNotifyButton();
    if (permission === "granted") {
      await notifyApp("Notificaciones activadas", "Te avisaremos de los cambios en tus pedidos y cuando estés cerca del restaurante.");
      showNotice("Notificaciones activadas correctamente.", "success");
      vibrate(25);
    } else if (permission === "denied") {
      showNotice("Las notificaciones están bloqueadas. Actívalas desde la configuración del navegador.", "error");
    }
  } catch (error) {
    console.error("Error solicitando permiso de notificaciones:", error);
    showNotice("No se pudo solicitar el permiso de notificaciones.", "error");
  }
}

/* ------------------------------------------------------------
   3) API DE GEOLOCALIZACIÓN
   Ubicación de referencia tomada del enlace de Google Maps:
   https://maps.app.goo.gl/h2V2xrax6ott2YeYA
   ------------------------------------------------------------ */
const RESTAURANT_GEO = {
  name: "Sabores Urbanos",
  address: "Calle San Pablo Guelatao entre Avenida 21 de Marzo y Tabasco, Benemérito de las Américas, Chiapas",
  lat: 16.5170575,
  lng: -90.6518677,
  mapsUrl: "https://maps.app.goo.gl/h2V2xrax6ott2YeYA?g_st=aw"
};
let lastKnownPosition = readStorage("su-last-geo", null);
let geoWatchId = null;
let geofenceLastNotified = Number(readStorage("su-geofence-notified", 0)) || 0;

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = value => value * Math.PI / 180;
  const earthKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * earthKm * Math.asin(Math.sqrt(a));
}

function formatDistance(km) {
  return km < 1 ? `${Math.max(10, Math.round((km * 1000) / 10) * 10)} m` : `${km.toFixed(1)} km`;
}

function driveMinutesFor(km) { return Math.max(1, Math.round(km * 2.2)); }

function setGeoStatus(text, state = "") {
  const node = $("#geoStatus");
  if (!node) return;
  node.textContent = text;
  node.dataset.state = state;
}

function renderDistance(km) {
  const distanceNode = $("#geoDistance");
  if (distanceNode) {
    distanceNode.hidden = false;
    distanceNode.innerHTML = `Estás a <strong>${escapeHtml(formatDistance(km))}</strong> del restaurante · ~${driveMinutesFor(km)} min en auto.`;
  }
  const directions = $("#geoDirectionsBtn");
  if (directions) directions.disabled = false;
}

function getCurrentCoords() {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject({code: 0, message: "Este dispositivo no expone la API de geolocalización."});
      return;
    }
    navigator.geolocation.getCurrentPosition(
      position => resolve(position.coords),
      reject,
      {enableHighAccuracy: true, timeout: 12000, maximumAge: 30000}
    );
  });
}

function geoErrorMessage(error) {
  if (!error || error.code === undefined) return "No fue posible determinar tu ubicación.";
  if (error.code === 1) return "Permiso de ubicación denegado. Actívalo en el navegador para continuar.";
  if (error.code === 2) return "Tu ubicación no está disponible. Revisa que tengas señal o GPS activado.";
  if (error.code === 3) return "Se agotó el tiempo esperando tu ubicación. Inténtalo de nuevo.";
  return "No fue posible determinar tu ubicación.";
}

// Geocodificación inversa ejecutada en el servidor (api/geo.php).
async function reverseGeocodeServer(lat, lng) {
  try {
    const response = await fetch(`api/geo.php?action=reverse&lat=${lat}&lng=${lng}`, {cache: "no-store"});
    if (!response.ok) return null;
    const payload = await response.json();
    return payload.ok && payload.display ? payload.display : null;
  } catch {
    return null;
  }
}

// Distancia recalculada en el servidor para contrastar el cálculo del cliente.
async function askServerDistance(lat, lng) {
  const node = $("#geoServerCheck");
  try {
    const response = await fetch(`api/geo.php?lat=${lat}&lng=${lng}`, {cache: "no-store"});
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    if (!payload.ok) throw new Error("Respuesta inválida del servidor.");
    if (node) {
      node.hidden = false;
      node.textContent = `Verificación del servidor: ${formatDistance(payload.distanceKm)} · ~${payload.driveMinutes} min en auto (api/geo.php).`;
    }
    return payload;
  } catch (error) {
    console.warn("api/geo.php no respondió:", error);
    if (node) {
      node.hidden = false;
      node.textContent = "El servidor no respondió; el cálculo mostrado lo hizo el navegador.";
    }
    return null;
  }
}

async function showMyLocation(coords, {serverCheck = true} = {}) {
  const lat = Number(coords.latitude);
  const lng = Number(coords.longitude);
  lastKnownPosition = {lat, lng, at: Date.now()};
  saveStorage("su-last-geo", lastKnownPosition);

  const km = haversineKm(lat, lng, RESTAURANT_GEO.lat, RESTAURANT_GEO.lng);
  renderDistance(km);
  setGeoStatus("Ubicación encontrada. Calculando tu dirección…", "ok");

  const place = await reverseGeocodeServer(lat, lng);
  if (place) setGeoStatus(`Estás en: ${place}`, "ok");
  else setGeoStatus(`Coordenadas ${lat.toFixed(5)}, ${lng.toFixed(5)} · la geocodificación inversa no está disponible.`, "ok");

  if (serverCheck) askServerDistance(lat, lng);
  updateGeofenceNote(km);
  vibrate(20);
  return km;
}

async function handleLocateClick() {
  setGeoStatus("Obteniendo tu ubicación con la API de geolocalización…", "busy");
  try {
    const coords = await getCurrentCoords();
    await showMyLocation(coords);
  } catch (error) {
    setGeoStatus(geoErrorMessage(error), "error");
  }
}

function updateGeofenceNote(km) {
  const note = $("#geofenceNote");
  if (!note) return;
  if (geoWatchId === null) {
    note.hidden = true;
    return;
  }
  note.hidden = false;
  note.textContent = km <= 0.3
    ? `Estás a ${formatDistance(km)} del restaurante: ya estás muy cerca.`
    : `Vigilando tu distancia al restaurante (ahora a ${formatDistance(km)}).`;
}

function handleGeofenceToggle(event) {
  const enabled = event.target.checked;
  const note = $("#geofenceNote");
  if (!("geolocation" in navigator)) {
    event.target.checked = false;
    if (note) {
      note.hidden = false;
      note.textContent = "Este dispositivo no permite geolocalización.";
    }
    return;
  }
  if (enabled) {
    setGeoStatus("Seguimiento activo: te avisaremos cuando estés cerca del restaurante.", "busy");
    geoWatchId = navigator.geolocation.watchPosition(async position => {
      const lat = position.coords.latitude;
      const lng = position.coords.longitude;
      const km = haversineKm(lat, lng, RESTAURANT_GEO.lat, RESTAURANT_GEO.lng);
      lastKnownPosition = {lat, lng, at: Date.now()};
      saveStorage("su-last-geo", lastKnownPosition);
      renderDistance(km);
      updateGeofenceNote(km);
      if (km <= 0.3 && Date.now() - geofenceLastNotified > 6 * 60 * 60 * 1000) {
        geofenceLastNotified = Date.now();
        saveStorage("su-geofence-notified", geofenceLastNotified);
        await notifyApp("¡Estás cerca de ELY’S!", `Solo estás a ${formatDistance(km)} del restaurante. ¡Pasa a visitarnos!`, "su-geofence");
        vibrate([70, 40, 70]);
        showNotice("¡Estás muy cerca del restaurante!", "success");
      }
    }, error => {
      setGeoStatus(geoErrorMessage(error), "error");
    }, {enableHighAccuracy: true, maximumAge: 10000, timeout: 15000});
  } else {
    if (geoWatchId !== null) {
      navigator.geolocation.clearWatch(geoWatchId);
      geoWatchId = null;
    }
    if (note) note.hidden = true;
    setGeoStatus("Seguimiento detenido. Pulsa “Mi ubicación” cuando quieras calcular tu distancia.", "");
  }
}

function openDirections() {
  const origin = lastKnownPosition ? `&origin=${lastKnownPosition.lat},${lastKnownPosition.lng}` : "";
  const url = `https://www.google.com/maps/dir/?api=1&destination=${RESTAURANT_GEO.lat},${RESTAURANT_GEO.lng}&travelmode=driving${origin}`;
  window.open(url, "_blank", "noopener");
}

async function shareRestaurantLocation() {
  const shareData = {
    title: "ELY’S",
    text: `ELY’S — ${RESTAURANT_GEO.address}`,
    url: RESTAURANT_GEO.mapsUrl
  };
  try {
    if (navigator.share) {
      await navigator.share(shareData);
      return;
    }
  } catch (error) {
    if (error && error.name === "AbortError") return;
  }
  try {
    await navigator.clipboard.writeText(`${shareData.text} — ${shareData.url}`);
    showNotice("Ubicación copiada al portapapeles.", "success");
  } catch {
    showNotice("No fue posible compartir la ubicación.", "error");
  }
}

/* ------------------------------------------------------------
   4) ELEMENTOS FÍSICOS DEL DISPOSITIVO: cámara, vibración, batería
   ------------------------------------------------------------ */
function vibrate(pattern) {
  try {
    if (navigator.vibrate) navigator.vibrate(pattern);
  } catch {}
}

function downscaleImage(file, maxSize = 720) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("No se pudo leer el archivo."));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error("La imagen no es válida."));
      image.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.8));
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function showPhotoPreview(dataUrl) {
  const figure = $("#photoPreview");
  const image = $("#photoPreviewImg");
  if (!figure || !image) return;
  image.src = dataUrl;
  figure.hidden = false;
}

function restoreSavedPhoto() {
  const saved = readStorage("su-table-photo", null);
  if (saved) showPhotoPreview(saved);
}

function setupDeviceTools() {
  // Vibración háptica al agregar productos al pedido.
  document.addEventListener("click", event => {
    if (event.target.closest("[data-add]")) vibrate(25);
  });

  $("#photoBtn")?.addEventListener("click", () => $("#photoInput")?.click());
  $("#photoInput")?.addEventListener("change", async event => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    try {
      const dataUrl = await downscaleImage(file);
      saveStorage("su-table-photo", dataUrl);
      showPhotoPreview(dataUrl);
      vibrate(20);
      showNotice("Foto capturada con la cámara y guardada en este dispositivo.", "success");
    } catch (error) {
      console.error("Error al capturar la foto:", error);
      showNotice("No fue posible capturar la foto.", "error");
    }
    event.target.value = "";
  });

  $("#photoClearBtn")?.addEventListener("click", () => {
    try { localStorage.removeItem("su-table-photo"); } catch {}
    const figure = $("#photoPreview");
    if (figure) figure.hidden = true;
    showNotice("Foto eliminada de este dispositivo.", "info");
  });

  if (navigator.getBattery) {
    navigator.getBattery().then(battery => {
      const node = $("#batteryStatus");
      if (!node) return;
      const render = () => {
        node.hidden = false;
        node.textContent = `🔋 ${Math.round(battery.level * 100)}%${battery.charging ? " ⚡" : ""}`;
        node.title = "Batería del dispositivo";
      };
      render();
      battery.addEventListener("levelchange", render);
      battery.addEventListener("chargingchange", render);
    }).catch(() => {});
  }

  setupDeviceSensors();
}

/* ------------------------------------------------------------
   4.1) SENSORES Y HARDWARE DEL DISPOSITIVO
   Acelerómetro, giroscopio/brújula, luz ambiental, red, pantalla,
   hardware, Wake Lock, vibración y pantalla completa.
   ------------------------------------------------------------ */
let sensorsStarted = false;
let wakeLockSentinel = null;
let wakeLockWanted = false;

function sensorNode(id) { return document.getElementById(id); }

function setSensorValue(id, text) {
  const node = sensorNode(id);
  if (node) node.textContent = text;
}

async function requestSensorPermission(EventType) {
  if (EventType && typeof EventType.requestPermission === "function") {
    try { return (await EventType.requestPermission()) === "granted"; }
    catch { return false; }
  }
  return true;
}

function startMotionSensor() {
  const node = sensorNode("motionValue");
  if (!node) return;
  let lastShake = 0;
  let received = false;
  window.addEventListener("devicemotion", event => {
    const acceleration = event.accelerationIncludingGravity || event.acceleration;
    if (!acceleration || acceleration.x == null) return;
    received = true;
    const x = acceleration.x || 0;
    const y = acceleration.y || 0;
    const z = acceleration.z || 0;
    const magnitude = Math.sqrt(x * x + y * y + z * z);
    node.textContent = `${magnitude.toFixed(1)} m/s²`;
    const now = Date.now();
    if (magnitude > 24 && now - lastShake > 900) {
      lastShake = now;
      vibrate([60, 40, 60]);
      const card = node.closest(".sensor-card");
      if (card) {
        card.classList.add("is-shaking");
        window.setTimeout(() => card.classList.remove("is-shaking"), 700);
      }
    }
  });
  window.setTimeout(() => {
    if (!received) node.textContent = "Sin datos en este equipo";
  }, 1800);
}

function startOrientationSensor() {
  const node = sensorNode("orientationValue");
  const dot = sensorNode("tiltDot");
  const stage = sensorNode("tiltStage");
  if (!node) return;
  let received = false;
  window.addEventListener("deviceorientation", event => {
    if (event.alpha == null && event.beta == null && event.gamma == null) return;
    received = true;
    const parts = [];
    if (event.alpha != null) parts.push(`brújula ${Math.round(event.alpha)}°`);
    if (event.beta != null && event.gamma != null) {
      parts.push(`inclinación ${Math.round(event.beta)}° / ${Math.round(event.gamma)}°`);
    }
    node.textContent = parts.join(" · ") || "Sin datos";
    if (dot && stage) {
      stage.hidden = false;
      const max = 45;
      const gamma = Math.max(-max, Math.min(max, event.gamma || 0)) / max;
      const beta = Math.max(-max, Math.min(max, (event.beta || 0) - 45)) / max;
      dot.style.transform = `translate(${(gamma * 42).toFixed(1)}px, ${(beta * 34).toFixed(1)}px)`;
    }
  });
  window.setTimeout(() => {
    if (!received) node.textContent = "Sin datos en este equipo";
  }, 1800);
}

async function startLightSensor() {
  const node = sensorNode("lightValue");
  if (!node) return;
  if (!("AmbientLightSensor" in window)) {
    node.textContent = "No disponible";
    return;
  }
  try {
    if (navigator.permissions?.query) {
      try {
        const status = await navigator.permissions.query({name: "ambient-light-sensor"});
        if (status.state === "denied") { node.textContent = "Permiso denegado"; return; }
      } catch {}
    }
    const sensor = new window.AmbientLightSensor({frequency: 2});
    sensor.addEventListener("reading", () => {
      node.textContent = `${Math.round(sensor.illuminance)} lux`;
    });
    sensor.addEventListener("error", () => { node.textContent = "No disponible"; });
    sensor.start();
  } catch {
    node.textContent = "No disponible";
  }
}

function updateNetworkSensor() {
  const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  const online = navigator.onLine;
  const parts = [online ? "En línea" : "Sin conexión"];
  if (connection) {
    if (connection.effectiveType) parts.push(connection.effectiveType.toUpperCase());
    if (connection.downlink) parts.push(`${connection.downlink} Mb/s`);
    if (connection.rtt) parts.push(`${connection.rtt} ms`);
    if (connection.saveData) parts.push("ahorro de datos");
  }
  setSensorValue("networkValue", parts.join(" · "));
}

function updateScreenSensor() {
  const orientation = screen.orientation?.type || (window.matchMedia("(orientation: portrait)").matches ? "portrait" : "landscape");
  const label = orientation.replace("-primary", "").replace("-secondary", "");
  const density = window.devicePixelRatio ? `${window.devicePixelRatio.toFixed(2)}x` : "";
  setSensorValue("screenValue", `${screen.width}×${screen.height} · ${label}${density ? ` · ${density}` : ""}`);
}

function updateHardwareSensor() {
  const parts = [];
  if (navigator.hardwareConcurrency) parts.push(`${navigator.hardwareConcurrency} núcleos`);
  if (navigator.deviceMemory) parts.push(`${navigator.deviceMemory} GB RAM`);
  if (navigator.maxTouchPoints) parts.push(`${navigator.maxTouchPoints} puntos táctiles`);
  const platform = navigator.userAgentData?.platform || navigator.platform;
  if (platform) parts.push(platform);
  setSensorValue("hardwareValue", parts.join(" · ") || "No disponible");
}

async function enableDeviceSensors() {
  const button = sensorNode("sensorEnableBtn");
  if (sensorsStarted) return;
  sensorsStarted = true;
  if (button) {
    button.disabled = true;
    button.textContent = "Activando…";
  }
  const motionGranted = await requestSensorPermission(window.DeviceMotionEvent);
  const orientationGranted = await requestSensorPermission(window.DeviceOrientationEvent);
  if (motionGranted) startMotionSensor();
  else setSensorValue("motionValue", "Permiso denegado");
  if (orientationGranted) startOrientationSensor();
  else setSensorValue("orientationValue", "Permiso denegado");
  startLightSensor();
  updateNetworkSensor();
  updateScreenSensor();
  updateHardwareSensor();
  if (button) {
    button.disabled = false;
    button.textContent = "Sensores activados";
    button.classList.add("is-active");
  }
  vibrate(20);
  showNotice("Sensores del dispositivo activados.", "success");
}

async function toggleWakeLock() {
  const button = sensorNode("wakeLockBtn");
  const status = sensorNode("wakeLockStatus");
  if (!("wakeLock" in navigator)) {
    if (status) { status.hidden = false; status.textContent = "No disponible"; }
    showNotice("Este navegador no permite mantener la pantalla encendida.", "info");
    return;
  }
  try {
    if (wakeLockSentinel) {
      wakeLockWanted = false;
      await wakeLockSentinel.release();
      wakeLockSentinel = null;
      button?.classList.remove("is-active");
      if (button) button.textContent = "🔆 Mantener pantalla encendida";
      if (status) status.hidden = true;
      return;
    }
    wakeLockSentinel = await navigator.wakeLock.request("screen");
    wakeLockWanted = true;
    button?.classList.add("is-active");
    if (button) button.textContent = "🔆 Pantalla encendida";
    if (status) { status.hidden = false; status.textContent = "Pantalla activa"; }
    wakeLockSentinel.addEventListener("release", () => {
      wakeLockSentinel = null;
      button?.classList.remove("is-active");
      if (button) button.textContent = "🔆 Mantener pantalla encendida";
      if (status) status.hidden = true;
    });
    showNotice("La pantalla permanecerá encendida mientras la app esté visible.", "success");
  } catch {
    if (status) { status.hidden = false; status.textContent = "No se pudo activar"; }
    showNotice("No fue posible mantener la pantalla encendida.", "error");
  }
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    showNotice("Este navegador no permitió el modo de pantalla completa.", "error");
  }
}

function setupDeviceSensors() {
  sensorNode("sensorEnableBtn")?.addEventListener("click", enableDeviceSensors);
  sensorNode("wakeLockBtn")?.addEventListener("click", toggleWakeLock);
  sensorNode("shakeDemoBtn")?.addEventListener("click", () => {
    vibrate([80, 50, 80]);
    showNotice("Vibración enviada al dispositivo.", "success");
  });
  sensorNode("fullscreenBtn")?.addEventListener("click", toggleFullscreen);
  document.addEventListener("fullscreenchange", () => {
    const button = sensorNode("fullscreenBtn");
    if (button) button.textContent = document.fullscreenElement ? "⛶ Salir de pantalla completa" : "⛶ Pantalla completa";
  });
  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState === "visible" && wakeLockWanted && !wakeLockSentinel && "wakeLock" in navigator) {
      try { wakeLockSentinel = await navigator.wakeLock.request("screen"); } catch {}
    }
  });
  updateNetworkSensor();
  updateScreenSensor();
  updateHardwareSensor();
  window.addEventListener("online", updateNetworkSensor);
  window.addEventListener("offline", updateNetworkSensor);
  (navigator.connection || navigator.mozConnection || navigator.webkitConnection)?.addEventListener?.("change", updateNetworkSensor);
  window.addEventListener("orientationchange", updateScreenSensor);
  screen.orientation?.addEventListener?.("change", updateScreenSensor);
  window.addEventListener("resize", updateScreenSensor);
}

/* ------------------------------------------------------------
   5) EXPOSICIÓN DE LA APLICACIÓN: instalación y compartición
   ------------------------------------------------------------ */
let deferredInstallPrompt = null;

function setupExposure() {
  window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();
    deferredInstallPrompt = event;
    const button = $("#installAppBtn");
    if (button) button.hidden = false;
  });

  $("#installAppBtn")?.addEventListener("click", async () => {
    if (!deferredInstallPrompt) {
      showNotice("Para instalarla usa el menú del navegador → “Instalar aplicación”.", "info");
      return;
    }
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    if (choice.outcome === "accepted") {
      const button = $("#installAppBtn");
      if (button) button.hidden = true;
      showNotice("Aplicación instalada en tu dispositivo.", "success");
      notifyApp("¡Aplicación instalada!", "Ya puedes abrir ELY’S desde tu pantalla de inicio.");
    }
  });

  window.addEventListener("appinstalled", () => {
    const button = $("#installAppBtn");
    if (button) button.hidden = true;
    showNotice("ELY’S quedó instalada en tu dispositivo.", "success");
  });

  $("#shareAppBtn")?.addEventListener("click", async () => {
    const shareData = {title: "ELY’S", text: "Descubre ELY’S y conoce nuestros productos:", url: window.location.href};
    try {
      if (navigator.share) {
        await navigator.share(shareData);
        return;
      }
    } catch (error) {
      if (error && error.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(window.location.href);
      showNotice("Enlace de la aplicación copiado.", "success");
    } catch {
      showNotice("No fue posible compartir la aplicación.", "error");
    }
  });
}

/* ------------------------------------------------------------
   6) ARRANQUE de los módulos
   ------------------------------------------------------------ */
$("#geoLocateBtn")?.addEventListener("click", handleLocateClick);
$("#geoDirectionsBtn")?.addEventListener("click", openDirections);
$("#geoShareBtn")?.addEventListener("click", shareRestaurantLocation);
$("#geofenceToggle")?.addEventListener("change", handleGeofenceToggle);
$("#notifyEnableBtn")?.addEventListener("click", requestNotificationPermission);

setupDeviceTools();
setupExposure();
refreshNotifyButton();
restoreSavedPhoto();
loadMenuFromSources();

window.addEventListener("online", loadMenuFromSources);
window.addEventListener("offline", () => {
  setDataSourceBadge("offline", "Sin conexión: se muestran los datos guardados en el dispositivo.");
});

// Muestra la última ubicación guardada sin volver a solicitar permiso.
if (lastKnownPosition && typeof lastKnownPosition.lat === "number") {
  const km = haversineKm(lastKnownPosition.lat, lastKnownPosition.lng, RESTAURANT_GEO.lat, RESTAURANT_GEO.lng);
  renderDistance(km);
  setGeoStatus("Mostramos tu última ubicación guardada en este dispositivo.", "");
}

/* ============================================================
   PUBLICIDAD DINÁMICA · Hamburguesas Ely's (Versión 30)
   - Cuenta regresiva de la oferta del día
   - Botones "Pedir ahora" con desplazamiento suave
   - Cupón copiable al portapapeles
   - Animación de aparición al hacer scroll (IntersectionObserver)
   ============================================================ */
function setupPromotions() {
  // 1) Cuenta regresiva hasta el final del día (se reinicia sola).
  const digits = $("#countdownDigits");
  if (digits) {
    const tick = () => {
      const now = new Date();
      const end = new Date(now);
      end.setHours(23, 59, 59, 999);
      const diff = Math.max(0, end - now);
      const hh = String(Math.floor(diff / 3600000)).padStart(2, "0");
      const mm = String(Math.floor(diff / 60000) % 60).padStart(2, "0");
      const ss = String(Math.floor(diff / 1000) % 60).padStart(2, "0");
      digits.textContent = `${hh}:${mm}:${ss}`;
    };
    tick();
    window.setInterval(tick, 1000);
  }

  // 2) "Pedir ahora" -> baja suave al menú.
  document.addEventListener("click", event => {
    const button = event.target.closest("[data-scroll]");
    if (!button) return;
    const target = document.querySelector(button.dataset.scroll);
    if (target) {
      if (target.hidden || target.closest("[hidden]")) { window.location.href = "catalogo.html"; return; }
      target.scrollIntoView({behavior: "smooth", block: "start"});
      vibrate(20);
    }
  });

  // 3) Copiar el cupón de la publicidad.
  $("#couponCopyBtn")?.addEventListener("click", async () => {
    const code = ($("#couponCode")?.textContent || "ELYS20").trim();
    try {
      await navigator.clipboard.writeText(code);
      showNotice(`Cupón ${code} copiado. Pégalo al confirmar tu pedido.`, "success");
    } catch {
      showNotice(`Tu cupón de descuento es ${code}.`, "info");
    }
    vibrate(25);
  });

  // 4) Aparición progresiva de las tarjetas al hacer scroll.
  const revealItems = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        }
      });
    }, {threshold: 0.18});
    revealItems.forEach(item => observer.observe(item));
  } else {
    revealItems.forEach(item => item.classList.add("is-visible"));
  }
}

setupPromotions();
