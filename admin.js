const $ = selector => document.querySelector(selector);
const read = (key, fallback) => {
  try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
  catch { return fallback; }
};
const session = read("su-session", null);
if (!session || session.role !== "admin" || String(session.email || "").trim().toLowerCase() !== "admin@gmail.com") {
  window.location.replace("./index.html");
}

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
let orders = read("su-orders", []);
let users = read("su-users", []);
let dishes = read("su-menu", defaultDishes).map(dish => ({...dish, price: Math.max(1, Math.round(Number(dish.price)||1))}));
let editingDishImage = "";
const money = value => new Intl.NumberFormat("es-MX",{style:"currency",currency:"MXN",minimumFractionDigits:0,maximumFractionDigits:0}).format(Math.round(Number(value)||0));
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const statusClass = status => ({"Pendiente":"pending","En preparación":"preparing","Listo para recoger":"ready","Entregado":"delivered","Cancelado":"cancelled"})[status] || "pending";
const categoryImage = category => ({"Platos fuertes":"images/hamburguesa.jpg","Ensaladas":"images/ensalada.jpg","Bebidas":"images/limonada.jpg","Postres":"images/pastel-chocolate.jpg"})[category] || "images/hamburguesa.jpg";
const categoryEmoji = category => ({"Platos fuertes":"🍽️","Ensaladas":"🥗","Bebidas":"🥤","Postres":"🍰"})[category] || "🍽️";

function save(key,value) {
  try { localStorage.setItem(key,JSON.stringify(value)); return true; }
  catch { return false; }
}
function setView(name) {
  document.querySelectorAll("[data-panel]").forEach(panel => panel.classList.toggle("active",panel.dataset.panel===name));
  document.querySelectorAll(".admin-side-link[data-view]").forEach(button => button.classList.toggle("active",button.dataset.view===name));
  const labels = {dashboard:"Resumen",orders:"Pedidos",menu:"Menú del restaurante",clients:"Clientes",settings:"Configuración"};
  $("#currentSectionName").textContent = labels[name] || "Resumen";
  document.title = `${labels[name] || "Administración"} | Sabores Urbanos`;
  closeSidebar();
  if (name==="orders" || name==="dashboard") renderOrders();
  if (name==="menu") renderMenu();
  if (name==="clients") renderUsers();
}
document.querySelectorAll("[data-view]").forEach(button => button.addEventListener("click",()=>setView(button.dataset.view)));

function openSidebar() {
  $("#adminSidebar").classList.add("open");
  $("#adminMobileBackdrop").classList.add("visible");
  $("#adminMenuToggle").setAttribute("aria-expanded","true");
}
function closeSidebar() {
  $("#adminSidebar").classList.remove("open");
  $("#adminMobileBackdrop").classList.remove("visible");
  $("#adminMenuToggle").setAttribute("aria-expanded","false");
}
const adminIsMobile = () => window.matchMedia("(max-width: 760px)").matches;
const savedSidebarState = localStorage.getItem("su-admin-sidebar-collapsed") === "1";
if (savedSidebarState && !adminIsMobile()) document.body.classList.add("admin-sidebar-collapsed");
function syncSidebarToggle() {
  const collapsed = document.body.classList.contains("admin-sidebar-collapsed");
  $("#adminMenuToggle").setAttribute("aria-expanded", String(!collapsed));
  $("#adminMenuToggle").setAttribute("aria-label", collapsed ? "Expandir barra lateral" : "Contraer barra lateral");
  $("#adminMenuToggle").title = collapsed ? "Expandir menú" : "Contraer menú";
}
$("#adminMenuToggle").addEventListener("click",()=>{
  if (adminIsMobile()) {
    $("#adminSidebar").classList.contains("open") ? closeSidebar() : openSidebar();
  } else {
    document.body.classList.toggle("admin-sidebar-collapsed");
    localStorage.setItem("su-admin-sidebar-collapsed", document.body.classList.contains("admin-sidebar-collapsed") ? "1" : "0");
    syncSidebarToggle();
  }
});
$("#adminMobileBackdrop").addEventListener("click",closeSidebar);
window.addEventListener("resize",()=>{
  if (!adminIsMobile()) closeSidebar();
  syncSidebarToggle();
});
syncSidebarToggle();
document.querySelectorAll(".admin-side-link").forEach(link=>link.addEventListener("click",()=>{if(adminIsMobile())closeSidebar();}));

function refreshData() {
  orders = read("su-orders",[]);
  users = read("su-users",[]);
  dishes = read("su-menu",defaultDishes).map(dish => ({...dish, price: Math.max(1, Math.round(Number(dish.price)||1))}));
  const pending = orders.filter(order=>!order.status||order.status==="Pendiente").length;
  $("#statOrders").textContent = orders.length;
  $("#statUsers").textContent = users.length;
  $("#statPending").textContent = pending;
  $("#sideOrderCount").textContent = pending;
  $("#ordersTotalLabel").textContent = orders.length;
  $("#ordersPendingLabel").textContent = pending;
  $("#clientsCountTag").textContent = `${users.length} CLIENTES`;
  $("#menuCount").textContent = dishes.length;
  $("#adminToday").textContent = new Date().toLocaleDateString("es-MX",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
}
function renderOrders() {
  refreshData();
  if (!orders.length) {
    $("#adminOrders").innerHTML = '<div class="admin-empty"><span class="admin-empty-icon">▤</span><strong>Aún no hay pedidos</strong><span>Cuando un cliente realice un pedido, aparecerá aquí para que puedas gestionarlo.</span></div>';
    return;
  }
  const dishNames = Object.fromEntries(dishes.map(d=>[d.id,d.name]));
  $("#adminOrders").innerHTML = [...orders].reverse().map(order=>{
    const status=order.status||"Pendiente";
    const items=(order.items||[]).map(item=>`<li><span class="admin-item-qty">${Number(item.qty)||0}×</span>${escapeHtml(dishNames[item.id]||`Platillo ${item.id}`)}</li>`).join("");
    const options=["Pendiente","En preparación","Listo para recoger","Entregado","Cancelado"];
    return `<article class="admin-order-card">
      <div class="admin-order-card-head"><div class="admin-order-reference"><span class="admin-order-kicker">ORDEN</span><strong>#${escapeHtml(order.id)}</strong><span class="admin-order-date">${escapeHtml(order.date||"Fecha no disponible")}</span></div><div class="admin-order-total"><span>Total del pedido</span><strong>${money(order.total)}</strong></div></div>
      <div class="admin-order-content">
        <div class="admin-order-customer"><span class="admin-detail-label">INFORMACIÓN DEL CLIENTE</span><strong>${escapeHtml(order.name||"Cliente")}</strong><p>✉ ${escapeHtml(order.userEmail||"Correo no disponible")}</p><p>☎ ${escapeHtml(order.phone||"Teléfono no disponible")}</p></div>
        <div class="admin-order-delivery"><span class="admin-detail-label">ENTREGA</span><strong>${escapeHtml(order.type||"No especificada")}</strong><p>${escapeHtml(order.notes||"Sin indicaciones adicionales")}</p></div>
        <div class="admin-order-products"><span class="admin-detail-label">DETALLE DEL PEDIDO</span><ul>${items||"<li>Sin productos registrados</li>"}</ul></div>
      </div>
      <div class="admin-order-card-foot"><div class="admin-status-current"><span class="admin-detail-label">ESTADO ACTUAL</span><span class="admin-status-badge ${statusClass(status)}">${escapeHtml(status)}</span></div><div class="admin-order-actions"><label for="status-${escapeHtml(order.id)}">Actualizar estado</label><select id="status-${escapeHtml(order.id)}" data-status="${escapeHtml(order.id)}">${options.map(option=>`<option ${option===status?"selected":""}>${option}</option>`).join("")}</select></div></div>
    </article>`;
  }).join("");
}
$("#adminOrders").addEventListener("change",event=>{
  const select=event.target.closest("[data-status]"); if(!select)return;
  const order=orders.find(item=>String(item.id)===select.dataset.status); if(!order)return;
  const previous=order.status; const previousUpdatedAt=order.statusUpdatedAt;
  order.status=select.value; order.statusUpdatedAt=new Date().toISOString();
  if(!save("su-orders",orders)){order.status=previous;order.statusUpdatedAt=previousUpdatedAt;alert("No se pudo guardar el estado. Revisa el almacenamiento del navegador.");return;}
  renderOrders();
});
$("#refreshAdmin").addEventListener("click",renderOrders);

function renderUsers() {
  refreshData();
  const sorted=[...users].sort((a,b)=>String(b.createdAt||"").localeCompare(String(a.createdAt||"")));
  $("#adminUsers").innerHTML=sorted.length?sorted.map(user=>{
    const initials=String(user.name||"CL").trim().split(/\s+/).slice(0,2).map(x=>x[0]||"").join("").toUpperCase();
    return `<tr><td><div class="admin-client-cell"><span class="admin-client-avatar">${escapeHtml(initials)}</span><strong>${escapeHtml(user.name||"Cliente")}</strong></div></td><td>${escapeHtml(user.email)}</td><td>${escapeHtml(user.phone||"—")}</td><td>${user.createdAt?new Date(user.createdAt).toLocaleDateString("es-MX",{day:"2-digit",month:"short",year:"numeric"}):"—"}</td></tr>`;
  }).join(""):'<tr><td colspan="4" class="admin-users-empty">Aún no hay clientes registrados.</td></tr>';
}

function renderMenu() {
  refreshData();
  $("#adminMenuGrid").innerHTML=dishes.length?dishes.map(dish=>`
    <article class="admin-menu-card">
      <div class="admin-menu-photo"><img src="${escapeHtml(dish.image||categoryImage(dish.category))}" alt="${escapeHtml(dish.name)}" onerror="this.style.display='none';this.nextElementSibling.hidden=false"><span hidden>${escapeHtml(dish.emoji||categoryEmoji(dish.category))}</span></div>
      <div class="admin-menu-card-body"><div class="admin-menu-card-meta"><span>${escapeHtml(dish.category)}</span><strong>${money(dish.price)}</strong></div><h3>${escapeHtml(dish.name)}</h3><p>${escapeHtml(dish.description)}</p><div class="admin-menu-card-actions"><button type="button" data-edit-dish="${dish.id}">Editar</button><button type="button" class="danger" data-delete-dish="${dish.id}">Eliminar</button></div></div>
    </article>`).join(""):'<div class="admin-empty"><strong>No hay platillos en el menú</strong><span>Agrega el primer platillo para mostrarlo en el sitio.</span></div>';
}
$("#adminMenuGrid").addEventListener("click",event=>{
  const edit=event.target.closest("[data-edit-dish]");
  const del=event.target.closest("[data-delete-dish]");
  if(edit) openDishDialog(Number(edit.dataset.editDish));
  if(del) deleteDish(Number(del.dataset.deleteDish));
});
function openDishDialog(id=null) {
  const dish=id?dishes.find(item=>item.id===id):null;
  $("#dishForm").reset();
  $("#dishId").value=dish?dish.id:"";
  $("#dishName").value=dish?.name||"";
  $("#dishCategory").value=dish?.category||"Platos fuertes";
  $("#dishPrice").value=dish ? Math.round(Number(dish.price)||0) : "";
  $("#dishDescription").value=dish?.description||"";
  $("#dishDialogTitle").textContent=dish?"Editar platillo":"Agregar platillo";
  $("#dishFeedback").textContent="";
  editingDishImage=dish?.image||"";
  $("#dishDialogBackdrop").hidden=false;
  document.body.classList.add("admin-dialog-open");
  $("#dishName").focus();
}
function closeDishDialog() {
  $("#dishDialogBackdrop").hidden=true;
  document.body.classList.remove("admin-dialog-open");
}
$("#addDishButton").addEventListener("click",()=>openDishDialog());
$("#closeDishDialog").addEventListener("click",closeDishDialog);
$("#cancelDish").addEventListener("click",closeDishDialog);
$("#dishDialogBackdrop").addEventListener("click",event=>{if(event.target===$("#dishDialogBackdrop"))closeDishDialog();});
function readImage(file) {
  return new Promise((resolve,reject)=>{
    if(!file){resolve("");return;}
    if(!["image/jpeg","image/png","image/webp"].includes(file.type)){reject(new Error("Selecciona una imagen JPG, PNG o WEBP."));return;}
    if(file.size>700*1024){reject(new Error("La imagen supera 700 KB. Elige una fotografía más ligera."));return;}
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result));
    reader.onerror=()=>reject(new Error("No se pudo leer la imagen seleccionada."));
    reader.readAsDataURL(file);
  });
}
$("#dishForm").addEventListener("submit",async event=>{
  event.preventDefault();
  const submit=event.currentTarget.querySelector('[type="submit"]');
  submit.disabled=true; $("#dishFeedback").textContent="Guardando información…";
  try {
    const id=$("#dishId").value?Number($("#dishId").value):Date.now();
    const file=$("#dishImage").files[0];
    const uploaded=await readImage(file);
    const category=$("#dishCategory").value;
    const previous=dishes.find(item=>item.id===id);
    const dish={id,name:$("#dishName").value.trim(),category,price:Number($("#dishPrice").value),description:$("#dishDescription").value.trim(),image:uploaded||editingDishImage||categoryImage(category),emoji:previous?.emoji||categoryEmoji(category),color:previous?.color||"#f2eadc"};
    if(!dish.name||!dish.description||!String(dish.category||"").trim()||!Number.isInteger(dish.price)||dish.price<=0)throw new Error("Revisa el nombre, la categoría, la descripción y el precio en pesos enteros.");
    const next=previous?dishes.map(item=>item.id===id?dish:item):[...dishes,dish];
    if(!save("su-menu",next))throw new Error("No se pudo guardar. La imagen puede ser demasiado pesada o el almacenamiento estar lleno.");
    dishes=next; renderMenu(); closeDishDialog();
  } catch(error) { $("#dishFeedback").textContent=error.message||"No se pudo guardar el platillo."; }
  finally { submit.disabled=false; }
});
function deleteDish(id) {
  const dish=dishes.find(item=>item.id===id); if(!dish)return;
  if(!confirm(`¿Deseas eliminar "${dish.name}" del menú? Esta acción no se puede deshacer.`))return;
  const next=dishes.filter(item=>item.id!==id);
  if(!save("su-menu",next)){alert("No se pudo actualizar el menú.");return;}
  dishes=next; renderMenu();
}
$("#adminLogout").addEventListener("click",()=>{
  localStorage.removeItem("su-session");
  window.location.replace("./index.html");
});
window.addEventListener("storage",event=>{
  if(["su-orders","su-users","su-menu"].includes(event.key)){
    refreshData();
    const active=document.querySelector(".admin-view.active")?.dataset.panel;
    if(active==="orders"||active==="dashboard")renderOrders();
    if(active==="clients")renderUsers();
    if(active==="menu")renderMenu();
  }
});
refreshData();
renderOrders();
renderUsers();
renderMenu();

window.addEventListener("storage", event => {
  if (["su-orders", "su-users", "su-dishes"].includes(event.key)) {
    renderOrders();
    renderUsers();
    renderMenu();
  }
});
