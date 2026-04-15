const SUPABASE_URL = "https://uorlbeapdkgrnxvttbus.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVvcmxiZWFwZGtncm54dnR0YnVzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDk5MDYzNjUsImV4cCI6MjA2NTQ4MjM2NX0.NftY81NHUzY6HO4ZwkX1EiTPz2sHLqBnXe5Q3RjSe8o";

const TABLES = {
  menuItems: "coco_cafe_menu_items",
  orders: "coco_cafe_orders",
  orderItems: "coco_cafe_order_items"
};

const DEFAULT_MENU_ITEMS = [
  { id: 1, name: "Americano", category: "Coffee", price: 18000 },
  { id: 2, name: "Cafe Latte", category: "Coffee", price: 24000 },
  { id: 3, name: "Aren Latte", category: "Coffee", price: 26000 },
  { id: 4, name: "Teh Tarik", category: "Tea", price: 18000 },
  { id: 5, name: "Thai Tea", category: "Tea", price: 20000 },
  { id: 6, name: "Green Tea", category: "Tea", price: 19000 },
  { id: 7, name: "Air Mineral", category: "Others", price: 8000 }
];

const CART_STORAGE_KEY = "coco-coffee-corner-cart";
const ORDER_META_STORAGE_KEY = "coco-coffee-corner-order-meta";
const MENU_TAP_DELAY_MS = 220;

const menuGrid = document.getElementById("menuGrid");
const salesList = document.getElementById("salesList");
const grandTotal = document.getElementById("grandTotal");
const itemCount = document.getElementById("itemCount");
const menuCount = document.getElementById("menuCount");
const cartStatus = document.getElementById("cartStatus");
const openBillList = document.getElementById("openBillList");
const openBillMeta = document.getElementById("openBillMeta");
const refreshOpenBillsBtn = document.getElementById("refreshOpenBillsBtn");
const saveBtn = document.getElementById("saveBtn");
const clearBtn = document.getElementById("clearBtn");
const messageBox = document.getElementById("messageBox");
const todayLabel = document.getElementById("todayLabel");
const timeLabel = document.getElementById("timeLabel");
const openBillToggle = document.getElementById("openBillToggle");
const customerNameInput = document.getElementById("customerNameInput");
const billStatusLabel = document.getElementById("billStatusLabel");

const isSupabaseConfigured =
  Boolean(SUPABASE_URL) &&
  Boolean(SUPABASE_ANON_KEY) &&
  !SUPABASE_ANON_KEY.includes("YOUR_SUPABASE_ANON_KEY");

const supabaseClient = isSupabaseConfigured
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

let menuItems = DEFAULT_MENU_ITEMS.map(item => ({ ...item }));
let cart = loadStoredCart();
let orderMeta = loadOrderMeta();
let openBills = [];
let openBillsLoading = false;
let openBillsError = "";
let messageTimer = null;
let menuTapLockedUntil = 0;
let menuTapDelayTimer = null;
let currentEditBillId = null;

function formatRupiah(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0
  }).format(Number(value) || 0);
}

function formatDateTime(value) {
  if (!value) {
    return "-";
  }

  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function normalizeName(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildOrderCode() {
  const now = new Date();
  const datePart = now.toISOString().slice(0, 10).replace(/-/g, "");
  const timePart = [
    String(now.getHours()).padStart(2, "0"),
    String(now.getMinutes()).padStart(2, "0"),
    String(now.getSeconds()).padStart(2, "0")
  ].join("");
  const randomPart = Math.random().toString(36).slice(2, 6).toUpperCase();

  return `COCO-${datePart}-${timePart}-${randomPart}`;
}

function loadStoredCart() {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .filter(item => item && item.product_name && Number(item.qty) > 0)
      .map(item => ({
        product_id: item.product_id ?? null,
        product_name: item.product_name,
        category: item.category || "Others",
        qty: Number(item.qty) || 1,
        price: Number(item.price) || 0,
        subtotal: (Number(item.qty) || 1) * (Number(item.price) || 0)
      }));
  } catch (error) {
    return [];
  }
}

function persistCart() {
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
}

function loadOrderMeta() {
  try {
    const raw = localStorage.getItem(ORDER_META_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};

    return {
      isOpenBill: Boolean(parsed.isOpenBill),
      customerName: String(parsed.customerName || "")
    };
  } catch (error) {
    return {
      isOpenBill: false,
      customerName: ""
    };
  }
}

function persistOrderMeta() {
  localStorage.setItem(ORDER_META_STORAGE_KEY, JSON.stringify(orderMeta));
}

function showMessage(text, type = "info", autoHide = true) {
  clearTimeout(messageTimer);
  messageBox.className = "message " + type;
  messageBox.textContent = text;

  if (autoHide) {
    messageTimer = window.setTimeout(() => {
      clearMessage();
    }, 3200);
  }
}

function clearMessage() {
  messageBox.className = "message";
  messageBox.textContent = "";
}

function renderBillMeta() {
  openBillToggle.checked = orderMeta.isOpenBill;
  customerNameInput.disabled = !orderMeta.isOpenBill;
  customerNameInput.value = orderMeta.customerName;
  billStatusLabel.textContent = orderMeta.isOpenBill ? "Open bill aktif" : "Transaksi langsung";
}

function renderOpenBills() {
  refreshOpenBillsBtn.disabled = openBillsLoading || !isSupabaseConfigured;

  if (!isSupabaseConfigured) {
    openBillMeta.textContent = "Isi anon key untuk lihat daftar open bill.";
    openBillList.innerHTML = '<div class="open-bill-empty">Supabase belum aktif.</div>';
    return;
  }

  if (openBillsLoading) {
    openBillMeta.textContent = "Memuat daftar open bill...";
    openBillList.innerHTML = '<div class="open-bill-empty">Memuat open bill...</div>';
    return;
  }

  if (openBillsError) {
    openBillMeta.textContent = "Gagal mengambil open bill.";
    openBillList.innerHTML = `<div class="open-bill-empty">${openBillsError}</div>`;
    return;
  }

  if (openBills.length === 0) {
    openBillMeta.textContent = "Belum ada open bill aktif.";
    openBillList.innerHTML = '<div class="open-bill-empty">Belum ada open bill tersimpan.</div>';
    return;
  }

  openBillMeta.textContent = `${openBills.length} open bill aktif.`;
  openBillList.innerHTML = openBills.map(item => `
    <div class="open-bill-item">
      <div class="open-bill-item-top">
        <button type="button" class="open-bill-customer open-bill-customer-btn" data-bill-id="${item.id}">${escapeHtml(item.customerName)}</button>
        <span class="open-bill-status">Open Bill</span>
      </div>
      <div class="open-bill-item-bottom">
        <div class="open-bill-detail">${escapeHtml(item.orderCode)} • ${item.totalItems} item • ${escapeHtml(item.createdLabel)}</div>
        <div class="open-bill-total">${formatRupiah(item.totalAmount)}</div>
      </div>
    </div>
  `).join("");
}

    function renderMenu() {
      menuGrid.innerHTML = menuItems.map(item => `
        <button
          type="button"
          class="menu-card"
          data-menu-id="${item.id}"
          aria-label="Tambah ${escapeHtml(item.name)}"
        >
          <span class="menu-name">${escapeHtml(item.name)}</span>
          <div class="menu-footer">
            <span class="menu-price">${formatRupiah(item.price)}</span>
          </div>
        </button>
      `).join("");
    }

    function updateSummary() {
      const totalItem = cart.reduce((sum, item) => sum + item.qty, 0);
      const totalBayar = cart.reduce((sum, item) => sum + item.subtotal, 0);

      itemCount.textContent = totalItem.toString();
      menuCount.textContent = cart.length.toString();
      grandTotal.textContent = formatRupiah(totalBayar);

      if (cart.length === 0) {
        cartStatus.textContent = currentEditBillId ? `Tambah pesanan untuk ${orderMeta.customerName.trim() || "open bill"}. Pilih menu.` : "Belum ada pesanan.";
      } else if (currentEditBillId) {
        cartStatus.textContent = `Tambah pesanan: ${orderMeta.customerName.trim()} (${totalItem} item baru).`;
      } else if (orderMeta.isOpenBill && orderMeta.customerName.trim()) {
        cartStatus.textContent = `Open bill: ${orderMeta.customerName.trim()}`;
      } else if (orderMeta.isOpenBill) {
        cartStatus.textContent = "Open bill tanpa nama pelanggan.";
      } else {
        cartStatus.textContent = `${cart.length} menu aktif, ${totalItem} item di order.`;
      }

      saveBtn.disabled = cart.length === 0 || !isSupabaseConfigured;
      saveBtn.textContent = currentEditBillId ? "Tambah ke Bill" : orderMeta.isOpenBill ? "Simpan" : "Bayar";
    }

    function renderCart() {
      if (cart.length === 0) {
        salesList.innerHTML = `
          <div class="empty-state">
            Belum ada item di daftar penjualan. Pilih menu untuk mulai transaksi.
          </div>
        `;
        persistCart();
        updateSummary();
        return;
      }

      salesList.innerHTML = cart.map((item, index) => `
        <div class="cart-item">
          <div class="item-main">
            <div class="item-name">${escapeHtml(item.product_name)}</div>
            <div class="item-meta">${escapeHtml(item.category)} • ${formatRupiah(item.price)} per item</div>
          </div>

          <div class="qty-control" aria-label="Atur jumlah ${escapeHtml(item.product_name)}">
            <button type="button" class="qty-btn" data-action="decrease" data-index="${index}">-</button>
            <span class="qty-value">${item.qty}</span>
            <button type="button" class="qty-btn" data-action="increase" data-index="${index}">+</button>
          </div>

          <div class="item-subtotal">${formatRupiah(item.subtotal)}</div>

          <button type="button" class="icon-btn" data-action="remove" data-index="${index}" aria-label="Hapus ${escapeHtml(item.product_name)}">
            Hapus
          </button>
        </div>
      `).join("");

      persistCart();
      updateSummary();
    }

    function addMenuItem(menuId) {
      const menu = menuItems.find(item => Number(item.id) === Number(menuId));

      if (!menu) {
        showMessage("Menu tidak ditemukan.", "error");
        return;
      }

      const existingIndex = cart.findIndex(item => normalizeName(item.product_name) === normalizeName(menu.name));

      if (existingIndex !== -1) {
        cart[existingIndex].qty += 1;
        cart[existingIndex].subtotal = cart[existingIndex].qty * cart[existingIndex].price;
      } else {
        cart.push({
          product_id: menu.product_id ?? menu.id ?? null,
          product_name: menu.name,
          category: menu.category,
          qty: 1,
          price: Number(menu.price) || 0,
          subtotal: Number(menu.price) || 0
        });
      }

      renderCart();
      showMessage(`${menu.name} ditambahkan ke order.`, "success");
    }

    function handleMenuTap(menuId, targetCard) {
      const now = Date.now();

      if (now < menuTapLockedUntil) {
        return;
      }

      menuTapLockedUntil = now + MENU_TAP_DELAY_MS;
      addMenuItem(menuId);

      if (targetCard) {
        targetCard.classList.add("is-tap-delay");
        clearTimeout(menuTapDelayTimer);
        menuTapDelayTimer = window.setTimeout(() => {
          targetCard.classList.remove("is-tap-delay");
        }, MENU_TAP_DELAY_MS);
      }
    }

    function changeItemQty(index, delta) {
      const current = cart[index];

      if (!current) {
        return;
      }

      current.qty += delta;

      if (current.qty <= 0) {
        cart.splice(index, 1);
      } else {
        current.subtotal = current.qty * current.price;
      }

      renderCart();
    }

    function removeItem(index) {
      const removedItem = cart[index];

      if (!removedItem) {
        return;
      }

      cart.splice(index, 1);
      renderCart();
      showMessage(`${removedItem.product_name} dihapus dari order.`, "info");
    }

function clearCart() {
  if (cart.length === 0 && !currentEditBillId) {
    showMessage("Belum ada transaksi untuk dikosongkan.", "info");
    return;
  }

  cart = [];
  currentEditBillId = null;
  orderMeta = {
    isOpenBill: false,
    customerName: ""
  };
  persistOrderMeta();
  renderBillMeta();
  renderCart();
  showMessage("Transaksi berhasil di-clear.", "info");
}

async function saveSales() {
  clearMessage();

  if (!isSupabaseConfigured || !supabaseClient) {
    showMessage("Isi SUPABASE_ANON_KEY terlebih dulu agar transaksi bisa disimpan.", "error", false);
    return;
  }

  if (cart.length === 0) {
    showMessage("Daftar penjualan masih kosong.", "error");
    return;
  }

  if (orderMeta.isOpenBill && !orderMeta.customerName.trim()) {
    showMessage("Isi nama pelanggan untuk open bill.", "error", false);
    customerNameInput.focus();
    return;
  }

  const totalItems = cart.reduce((sum, item) => sum + item.qty, 0);
  const totalAmount = cart.reduce((sum, item) => sum + item.subtotal, 0);

  saveBtn.disabled = true;
  saveBtn.textContent = "Menyimpan...";
  saveBtn.classList.add("loading");

  try {
    let successMessage = "";

    if (currentEditBillId) {
      const existingBill = openBills.find(b => b.id === currentEditBillId);

      const itemRows = cart.map(item => ({
        order_id: currentEditBillId,
        product_id: item.product_id ?? null,
        product_name: item.product_name,
        category: item.category,
        price: item.price,
        qty: item.qty,
        subtotal: item.subtotal
      }));

      const { error: itemError } = await supabaseClient
        .from(TABLES.orderItems)
        .insert(itemRows);

      if (itemError) throw itemError;

      const newTotalItems = (existingBill?.totalItems || 0) + totalItems;
      const newTotalAmount = (existingBill?.totalAmount || 0) + totalAmount;

      const { error: updateError } = await supabaseClient
        .from(TABLES.orders)
        .update({ total_items: newTotalItems, total_amount: newTotalAmount })
        .eq("id", currentEditBillId);

      if (updateError) throw updateError;

      successMessage = `Pesanan tambahan untuk ${orderMeta.customerName.trim() || "pelanggan"} berhasil disimpan.`;
      currentEditBillId = null;
    } else {
      const orderPayload = {
        order_code: buildOrderCode(),
        customer_name: orderMeta.isOpenBill ? orderMeta.customerName.trim() : null,
        order_type: orderMeta.isOpenBill ? "open_bill" : "direct_sale",
        order_status: orderMeta.isOpenBill ? "open" : "paid",
        total_items: totalItems,
        total_amount: totalAmount
      };

      const { data: savedOrder, error: orderError } = await supabaseClient
        .from(TABLES.orders)
        .insert(orderPayload)
        .select("id, order_code, customer_name, order_status")
        .single();

      if (orderError) throw orderError;

      const itemRows = cart.map(item => ({
        order_id: savedOrder.id,
        product_id: item.product_id ?? null,
        product_name: item.product_name,
        category: item.category,
        price: item.price,
        qty: item.qty,
        subtotal: item.subtotal
      }));

      const { error: itemError } = await supabaseClient
        .from(TABLES.orderItems)
        .insert(itemRows);

      if (itemError) throw itemError;

      successMessage = orderMeta.isOpenBill
        ? `Open bill ${savedOrder.order_code} untuk ${orderMeta.customerName.trim()} berhasil disimpan.`
        : `Transaksi ${savedOrder.order_code} berhasil disimpan.`;
    }

    cart = [];
    orderMeta = {
      isOpenBill: false,
      customerName: ""
    };
    persistOrderMeta();
    renderBillMeta();
    renderCart();
    await loadOpenBills();
    showMessage(successMessage, "success", false);
  } catch (error) {
    const errorMessage = String(error.message || "");
    let hint = "";

    if (/coco_cafe_menu_items|product_id/i.test(errorMessage)) {
      hint = ` Pastikan tabel ${TABLES.menuItems} sudah dibuat dan berisi menu cafe.`;
    } else if (/coco_cafe_orders|coco_cafe_order_items|order_id|order_code/i.test(errorMessage)) {
      hint = ` Jalankan schema Supabase untuk ${TABLES.orders} dan ${TABLES.orderItems}.`;
    }

    showMessage("Gagal simpan ke Supabase: " + errorMessage + hint, "error", false);
  } finally {
    saveBtn.classList.remove("loading");
    updateSummary();
  }
}

async function loadOpenBills() {
  if (!supabaseClient) {
    openBills = [];
    openBillsError = "";
    renderOpenBills();
    return;
  }

  openBillsLoading = true;
  openBillsError = "";
  renderOpenBills();

  try {
    const { data, error } = await supabaseClient
      .from(TABLES.orders)
      .select("id, order_code, customer_name, total_items, total_amount, order_status, created_at")
      .eq("order_status", "open")
      .order("created_at", { ascending: false });

    if (error) {
      throw error;
    }

    openBills = (data || []).map(row => ({
      id: row.id,
      orderCode: row.order_code,
      customerName: String(row.customer_name || "").trim() || "Tanpa nama",
      totalItems: Number(row.total_items) || 0,
      totalAmount: Number(row.total_amount) || 0,
      createdLabel: formatDateTime(row.created_at)
    }));
  } catch (error) {
    openBills = [];
    openBillsError = /coco_cafe_orders|order_status|order_code/i.test(String(error.message || ""))
      ? `Buat tabel ${TABLES.orders} dulu di Supabase.`
      : "Tidak bisa memuat daftar open bill.";
  } finally {
    openBillsLoading = false;
    renderOpenBills();
  }
}

async function loadMenuFromSupabase() {
  if (!supabaseClient) {
    renderMenu();
    return;
  }

  try {
    const { data, error } = await supabaseClient
      .from(TABLES.menuItems)
      .select("id, name, category, price, is_active, display_order")
      .eq("is_active", true)
      .order("display_order", { ascending: true });

    if (error) {
      throw error;
    }

    if (!data || data.length === 0) {
      menuItems = DEFAULT_MENU_ITEMS.map(item => ({ ...item }));
      renderMenu();
      showMessage(`Tabel ${TABLES.menuItems} masih kosong. Menu default tetap dipakai.`, "info", false);
      return;
    }

    menuItems = data
      .map(item => ({
        id: item.id,
        product_id: item.id,
        name: String(item.name || "").trim(),
        category: String(item.category || "Others").trim() || "Others",
        price: Number(item.price) || 0
      }))
      .filter(item => item.name);

    renderMenu();

    if (menuItems.length > 0) {
      showMessage("Menu Sudah Diupdate", "success");
    }
  } catch (error) {
    menuItems = DEFAULT_MENU_ITEMS.map(item => ({ ...item }));
    renderMenu();
    showMessage(`Gagal memuat tabel ${TABLES.menuItems}. ` + error.message, "error", false);
  }
}

function updateDateTimeLabels() {
  const now = new Date();

  todayLabel.textContent = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Makassar"
  }).format(now);

  timeLabel.textContent = new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Makassar"
  }).format(now) + " WITA";
}

    openBillToggle.addEventListener("change", event => {
      orderMeta.isOpenBill = event.target.checked;

      if (!orderMeta.isOpenBill) {
        orderMeta.customerName = "";
      }

      persistOrderMeta();
      renderBillMeta();
      updateSummary();
    });

    customerNameInput.addEventListener("input", event => {
      orderMeta.customerName = event.target.value;
      persistOrderMeta();
      updateSummary();
    });

    menuGrid.addEventListener("click", event => {
      const target = event.target.closest("[data-menu-id]");

      if (!target) {
        return;
      }

      handleMenuTap(Number(target.dataset.menuId), target);
    });

    salesList.addEventListener("click", event => {
      const target = event.target.closest("[data-action]");

      if (!target) {
        return;
      }

      const index = Number(target.dataset.index);

      if (target.dataset.action === "increase") {
        changeItemQty(index, 1);
      }

      if (target.dataset.action === "decrease") {
        changeItemQty(index, -1);
      }

      if (target.dataset.action === "remove") {
        removeItem(index);
      }
    });

    window.addEventListener("keydown", event => {
      const activeTag = document.activeElement ? document.activeElement.tagName : "";

      if (activeTag === "INPUT" || activeTag === "TEXTAREA" || activeTag === "SELECT") {
        return;
      }

      const shortcutIndex = Number(event.key);

      if (!shortcutIndex || shortcutIndex < 1 || shortcutIndex > menuItems.length) {
        return;
      }

      const selectedMenu = menuItems[shortcutIndex - 1];

      if (selectedMenu) {
        handleMenuTap(selectedMenu.id, menuGrid.querySelector(`[data-menu-id="${selectedMenu.id}"]`));
      }
    });

async function loadBillToCart(billId) {
  const bill = openBills.find(b => b.id === billId);
  if (!bill) return;

  currentEditBillId = billId;
  cart = [];
  orderMeta = {
    isOpenBill: true,
    customerName: bill.customerName === "Tanpa nama" ? "" : bill.customerName
  };
  persistOrderMeta();
  closeBillDetailModal();
  renderBillMeta();
  renderCart();
  showMessage(`Tambah pesanan untuk ${bill.customerName}. Pilih menu lalu klik "Tambah ke Bill".`, "info", false);
  document.getElementById("menuGrid")?.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function payBill(billId) {
  const bill = openBills.find(b => b.id === billId);
  if (!bill) return;

  const btn = document.getElementById("billPayBtn");
  btn.disabled = true;
  btn.textContent = "Memproses...";

  try {
    const { error } = await supabaseClient
      .from(TABLES.orders)
      .update({ order_status: "paid" })
      .eq("id", billId);

    if (error) throw error;

    closeBillDetailModal();
    await loadOpenBills();
    showMessage(`Bill ${bill.customerName} berhasil dibayar.`, "success", false);
  } catch (err) {
    showMessage("Gagal memproses pembayaran: " + err.message, "error", false);
    btn.disabled = false;
    btn.textContent = "Bayar";
  }
}

async function deleteBill(billId) {
  const bill = openBills.find(b => b.id === billId);
  if (!bill) return;

  if (!confirm(`Hapus bill "${bill.customerName}"? Tindakan ini tidak bisa dibatalkan.`)) return;

  const btn = document.getElementById("billDeleteBtn");
  btn.disabled = true;
  btn.textContent = "Menghapus...";

  try {
    const { error: itemError } = await supabaseClient
      .from(TABLES.orderItems)
      .delete()
      .eq("order_id", billId);

    if (itemError) throw itemError;

    const { error: orderError } = await supabaseClient
      .from(TABLES.orders)
      .delete()
      .eq("id", billId);

    if (orderError) throw orderError;

    closeBillDetailModal();
    await loadOpenBills();
    showMessage(`Bill ${bill.customerName} berhasil dihapus.`, "info", false);
  } catch (err) {
    showMessage("Gagal menghapus bill: " + err.message, "error", false);
    btn.disabled = false;
    btn.textContent = "Hapus";
  }
}

let activeBillId = null;

async function openBillDetailModal(billId) {
  const bill = openBills.find(b => b.id === billId);
  if (!bill) return;

  activeBillId = billId;

  const overlay = document.getElementById("billDetailOverlay");
  const billDetailName = document.getElementById("billDetailName");
  const billDetailCode = document.getElementById("billDetailCode");
  const billDetailBody = document.getElementById("billDetailBody");
  const billDetailTotal = document.getElementById("billDetailTotal");

  billDetailName.textContent = bill.customerName;
  billDetailCode.textContent = bill.orderCode + " • " + bill.createdLabel;
  billDetailTotal.textContent = formatRupiah(bill.totalAmount);
  billDetailBody.innerHTML = '<div class="modal-loading">Memuat detail...</div>';
  overlay.hidden = false;
  document.body.style.overflow = "hidden";

  try {
    const { data, error } = await supabaseClient
      .from(TABLES.orderItems)
      .select("product_name, category, qty, price, subtotal")
      .eq("order_id", billId)
      .order("id", { ascending: true });

    if (error) throw error;

    if (!data || data.length === 0) {
      billDetailBody.innerHTML = '<div class="modal-empty">Tidak ada item ditemukan.</div>';
      return;
    }

    billDetailBody.innerHTML = data.map(item => `
      <div class="modal-item">
        <div class="modal-item-main">
          <div class="modal-item-name">${escapeHtml(item.product_name)}</div>
          <div class="modal-item-meta">${escapeHtml(item.category)} • ${formatRupiah(item.price)} / item</div>
        </div>
        <div class="modal-item-qty">×${item.qty}</div>
        <div class="modal-item-subtotal">${formatRupiah(item.subtotal)}</div>
      </div>
    `).join("");
  } catch (err) {
    billDetailBody.innerHTML = `<div class="modal-empty">Gagal memuat detail: ${escapeHtml(err.message)}</div>`;
  }
}

function closeBillDetailModal() {
  activeBillId = null;
  document.getElementById("billDetailOverlay").hidden = true;
  document.body.style.overflow = "";
}

openBillList.addEventListener("click", event => {
  const target = event.target.closest("[data-bill-id]");
  if (!target) return;
  openBillDetailModal(target.dataset.billId);
});

document.getElementById("billDetailClose").addEventListener("click", closeBillDetailModal);
document.getElementById("billAddOrderBtn").addEventListener("click", () => loadBillToCart(activeBillId));
document.getElementById("billPayBtn").addEventListener("click", () => payBill(activeBillId));
document.getElementById("billDeleteBtn").addEventListener("click", () => deleteBill(activeBillId));

document.getElementById("billDetailOverlay").addEventListener("click", event => {
  if (event.target === event.currentTarget) closeBillDetailModal();
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") closeBillDetailModal();
});

let paymentMethod = "cash";
let paymentTotalAmount = 0;

function openPaymentModal() {
  if (cart.length === 0) {
    showMessage("Daftar penjualan masih kosong.", "error");
    return;
  }

  paymentTotalAmount = cart.reduce((sum, item) => sum + item.subtotal, 0);
  paymentMethod = "cash";

  document.getElementById("payTotalValue").textContent = formatRupiah(paymentTotalAmount);
  document.getElementById("paymentOrderInfo").textContent = `${cart.length} menu, ${cart.reduce((s, i) => s + i.qty, 0)} item`;

  document.querySelectorAll(".pay-method-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.method === "cash");
  });

  document.getElementById("cashSection").hidden = false;
  document.getElementById("qrisSection").hidden = true;
  document.getElementById("cashInput").value = "";
  updateCashChange();
  renderQuickCashButtons();

  document.getElementById("paymentOverlay").hidden = false;
  document.body.style.overflow = "hidden";
  document.getElementById("cashInput").focus();
}

function closePaymentModal() {
  document.getElementById("paymentOverlay").hidden = true;
  document.body.style.overflow = "";
}

function renderQuickCashButtons() {
  const container = document.getElementById("quickCashBtns");
  const rounded = Math.ceil(paymentTotalAmount / 10000) * 10000;
  const suggestions = [...new Set([rounded, 50000, 100000, 150000, 200000])].filter(v => v >= paymentTotalAmount).sort((a, b) => a - b).slice(0, 4);

  container.innerHTML = suggestions.map(v =>
    `<button type="button" class="pay-quick-btn" data-cash="${v}">${formatRupiah(v)}</button>`
  ).join("");
}

function updateCashChange() {
  const cashInput = document.getElementById("cashInput");
  const changeRow = document.querySelector(".pay-change-row");
  const changeValue = document.getElementById("cashChange");
  const processBtn = document.getElementById("processPayBtn");
  const received = Number(cashInput.value) || 0;
  const change = received - paymentTotalAmount;

  if (received === 0) {
    changeValue.textContent = "Rp 0";
    changeRow.classList.remove("insufficient");
    processBtn.disabled = true;
  } else if (change < 0) {
    changeValue.textContent = `Kurang ${formatRupiah(Math.abs(change))}`;
    changeRow.classList.add("insufficient");
    processBtn.disabled = true;
  } else {
    changeValue.textContent = formatRupiah(change);
    changeRow.classList.remove("insufficient");
    processBtn.disabled = false;
  }
}

function selectPaymentMethod(method) {
  paymentMethod = method;
  document.querySelectorAll(".pay-method-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.method === method);
  });

  document.getElementById("cashSection").hidden = method !== "cash";
  document.getElementById("qrisSection").hidden = method !== "qris";

  const processBtn = document.getElementById("processPayBtn");
  if (method === "qris") {
    processBtn.disabled = false;
  } else {
    updateCashChange();
  }
}

async function processPayment() {
  const processBtn = document.getElementById("processPayBtn");
  processBtn.disabled = true;
  processBtn.textContent = "Memproses...";

  const totalItems = cart.reduce((sum, item) => sum + item.qty, 0);
  const totalAmount = paymentTotalAmount;
  const cashReceived = paymentMethod === "cash" ? (Number(document.getElementById("cashInput").value) || 0) : null;
  const cashChange = paymentMethod === "cash" ? cashReceived - totalAmount : null;

  try {
    const orderPayload = {
      order_code: buildOrderCode(),
      customer_name: null,
      order_type: "direct_sale",
      order_status: "paid",
      total_items: totalItems,
      total_amount: totalAmount,
      payment_method: paymentMethod,
      cash_received: cashReceived,
      cash_change: cashChange
    };

    const { data: savedOrder, error: orderError } = await supabaseClient
      .from(TABLES.orders)
      .insert(orderPayload)
      .select("id, order_code")
      .single();

    if (orderError) throw orderError;

    const itemRows = cart.map(item => ({
      order_id: savedOrder.id,
      product_id: item.product_id ?? null,
      product_name: item.product_name,
      category: item.category,
      price: item.price,
      qty: item.qty,
      subtotal: item.subtotal
    }));

    const { error: itemError } = await supabaseClient
      .from(TABLES.orderItems)
      .insert(itemRows);

    if (itemError) throw itemError;

    showReceipt(savedOrder.order_code, cart.slice(), totalAmount, paymentMethod, cashReceived, cashChange);

    cart = [];
    orderMeta = { isOpenBill: false, customerName: "" };
    persistOrderMeta();
    renderBillMeta();
    renderCart();
    closePaymentModal();
    await loadOpenBills();
  } catch (error) {
    showMessage("Gagal memproses pembayaran: " + error.message, "error", false);
    processBtn.disabled = false;
  } finally {
    processBtn.textContent = "Proses Bayar";
  }
}

function showReceipt(orderCode, items, totalAmount, method, cashReceived, cashChange) {
  const now = new Date();
  const dateStr = new Intl.DateTimeFormat("id-ID", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
    hour: "2-digit", minute: "2-digit", timeZone: "Asia/Makassar"
  }).format(now) + " WITA";

  const itemsHtml = items.map(item =>
    `<div class="receipt-item">
      <div>
        <span class="receipt-item-name">${escapeHtml(item.product_name)}</span>
        <span class="receipt-item-qty"> x${item.qty}</span>
      </div>
      <span class="receipt-item-sub">${formatRupiah(item.subtotal)}</span>
    </div>`
  ).join("");

  let paymentHtml = `<span class="receipt-method-badge ${method}">${method === "cash" ? "Cash" : "QRIS"}</span>`;

  let rowsHtml = `
    <div class="receipt-row total">
      <span class="receipt-row-label">Total</span>
      <span class="receipt-row-value">${formatRupiah(totalAmount)}</span>
    </div>`;

  if (method === "cash" && cashReceived !== null) {
    rowsHtml += `
    <div class="receipt-row">
      <span class="receipt-row-label">Tunai</span>
      <span class="receipt-row-value">${formatRupiah(cashReceived)}</span>
    </div>
    <div class="receipt-row">
      <span class="receipt-row-label">Kembalian</span>
      <span class="receipt-row-value">${formatRupiah(cashChange)}</span>
    </div>`;
  }

  document.getElementById("receiptContent").innerHTML = `
    <div class="receipt-brand">CoCo Coffee Corner</div>
    <h3 class="receipt-title">Pembayaran Berhasil</h3>
    <div class="receipt-code">${escapeHtml(orderCode)}</div>
    <div class="receipt-time">${escapeHtml(dateStr)}</div>
    <hr class="receipt-divider" />
    <div class="receipt-items">${itemsHtml}</div>
    <hr class="receipt-divider" />
    ${rowsHtml}
    ${paymentHtml}
    <div class="receipt-footer">Terima kasih telah berkunjung!</div>
  `;

  document.getElementById("receiptOverlay").hidden = false;
  document.body.style.overflow = "hidden";
}

function closeReceipt() {
  document.getElementById("receiptOverlay").hidden = true;
  document.body.style.overflow = "";
}

document.getElementById("payMethodGroup").addEventListener("click", event => {
  const btn = event.target.closest("[data-method]");
  if (!btn) return;
  selectPaymentMethod(btn.dataset.method);
});

document.getElementById("cashInput").addEventListener("input", updateCashChange);

document.getElementById("quickCashBtns").addEventListener("click", event => {
  const btn = event.target.closest("[data-cash]");
  if (!btn) return;
  document.getElementById("cashInput").value = btn.dataset.cash;
  updateCashChange();
});

document.getElementById("processPayBtn").addEventListener("click", processPayment);
document.getElementById("paymentClose").addEventListener("click", closePaymentModal);
document.getElementById("paymentOverlay").addEventListener("click", event => {
  if (event.target === event.currentTarget) closePaymentModal();
});
document.getElementById("receiptDoneBtn").addEventListener("click", closeReceipt);
document.getElementById("receiptOverlay").addEventListener("click", event => {
  if (event.target === event.currentTarget) closeReceipt();
});

saveBtn.addEventListener("click", () => {
  if (!orderMeta.isOpenBill && !currentEditBillId) {
    openPaymentModal();
  } else {
    saveSales();
  }
});
clearBtn.addEventListener("click", clearCart);
refreshOpenBillsBtn.addEventListener("click", loadOpenBills);

updateDateTimeLabels();
window.setInterval(updateDateTimeLabels, 1000);
renderBillMeta();
renderOpenBills();
renderMenu();
renderCart();
loadMenuFromSupabase();
loadOpenBills();
