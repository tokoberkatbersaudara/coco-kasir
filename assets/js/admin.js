/* ============================================================
   CoCo Coffee Corner — Admin & Laporan
   ============================================================ */

const SUPABASE_URL = "https://uorlbeapdkgrnxvttbus.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVvcmxiZWFwZGtncm54dnR0YnVzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NDk5MDYzNjUsImV4cCI6MjA2NTQ4MjM2NX0.NftY81NHUzY6HO4ZwkX1EiTPz2sHLqBnXe5Q3RjSe8o";

const TABLES = {
  menuItems: "coco_cafe_menu_items",
  orders: "coco_cafe_orders",
  orderItems: "coco_cafe_order_items"
};

const isSupabaseConfigured =
  Boolean(SUPABASE_URL) &&
  Boolean(SUPABASE_ANON_KEY) &&
  !SUPABASE_ANON_KEY.includes("YOUR_SUPABASE_ANON_KEY");

const supabaseClient = isSupabaseConfigured
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

/* ============================================================
   State
   ============================================================ */

let currentPeriod = "today"; // today | week | month | all
let dateFrom = null;
let dateTo = null;
// Cache of expanded order details: orderId -> items array
let detailCache = {};

/* ============================================================
   Helpers
   ============================================================ */

function formatRupiah(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0
  }).format(Number(value) || 0);
}

function formatDateTime(value) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function formatDateOnly(value) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(new Date(value));
}

function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isoDate(d) {
  // Returns YYYY-MM-DDTHH:mm:ss+00:00 style ISO string for start/end of day in local TZ
  return d.toISOString();
}

function startOfDay(d) {
  const r = new Date(d);
  r.setHours(0, 0, 0, 0);
  return r;
}

function endOfDay(d) {
  const r = new Date(d);
  r.setHours(23, 59, 59, 999);
  return r;
}

function startOfWeek(d) {
  // Monday-based
  const r = new Date(d);
  const day = r.getDay(); // 0=Sun
  const diff = (day === 0 ? -6 : 1 - day);
  r.setDate(r.getDate() + diff);
  r.setHours(0, 0, 0, 0);
  return r;
}

function startOfMonth(d) {
  const r = new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0);
  return r;
}

/* ============================================================
   Period selector logic
   ============================================================ */

function setPeriod(period) {
  currentPeriod = period;
  detailCache = {};

  const now = new Date();

  if (period === "today") {
    dateFrom = isoDate(startOfDay(now));
    dateTo = isoDate(endOfDay(now));
  } else if (period === "week") {
    dateFrom = isoDate(startOfWeek(now));
    dateTo = isoDate(endOfDay(now));
  } else if (period === "month") {
    dateFrom = isoDate(startOfMonth(now));
    dateTo = isoDate(endOfDay(now));
  } else {
    // all
    dateFrom = null;
    dateTo = null;
  }

  // Update pill active state
  document.querySelectorAll(".period-pill").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.period === period);
  });

  loadAll();
}

/* ============================================================
   Load all sections in parallel
   ============================================================ */

function loadAll() {
  loadDashboard(dateFrom, dateTo);
  loadTransactions(dateFrom, dateTo);
  loadTopMenu(dateFrom, dateTo);
}

/* ============================================================
   Section 1: Dashboard
   ============================================================ */

function renderDashboardLoading() {
  ["statRevenue", "statOrders", "statAvg", "statItems"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = '<span class="skeleton">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>';
  });
}

function renderDashboardError(msg) {
  ["statRevenue", "statOrders", "statAvg", "statItems"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = "-";
  });
  const errEl = document.getElementById("dashboardError");
  if (errEl) {
    errEl.textContent = msg;
    errEl.style.display = "block";
  }
}

async function loadDashboard(from, to) {
  renderDashboardLoading();
  const errEl = document.getElementById("dashboardError");
  if (errEl) errEl.style.display = "none";

  if (!supabaseClient) {
    document.getElementById("statRevenue").textContent = "Rp 0";
    document.getElementById("statOrders").textContent = "0";
    document.getElementById("statAvg").textContent = "Rp 0";
    document.getElementById("statItems").textContent = "0";
    return;
  }

  try {
    let query = supabaseClient
      .from(TABLES.orders)
      .select("total_amount, total_items")
      .eq("order_status", "paid");

    if (from) query = query.gte("created_at", from);
    if (to) query = query.lte("created_at", to);

    const { data, error } = await query;
    if (error) throw error;

    const rows = data || [];
    const totalRevenue = rows.reduce((sum, r) => sum + Number(r.total_amount || 0), 0);
    const totalOrders = rows.length;
    const avgPerOrder = totalOrders > 0 ? totalRevenue / totalOrders : 0;
    const totalItems = rows.reduce((sum, r) => sum + Number(r.total_items || 0), 0);

    document.getElementById("statRevenue").textContent = formatRupiah(totalRevenue);
    document.getElementById("statOrders").textContent = totalOrders.toLocaleString("id-ID");
    document.getElementById("statAvg").textContent = formatRupiah(avgPerOrder);
    document.getElementById("statItems").textContent = totalItems.toLocaleString("id-ID");
  } catch (err) {
    renderDashboardError("Gagal memuat dashboard: " + err.message);
  }
}

/* ============================================================
   Section 2: Transactions
   ============================================================ */

async function loadTransactions(from, to) {
  const paidList = document.getElementById("paidTxList");
  const openList = document.getElementById("openTxList");
  const paidCount = document.getElementById("paidTxCount");
  const openCount = document.getElementById("openTxCount");

  const loadingHtml = `<div class="loading-state"><div class="spinner"></div> Memuat transaksi...</div>`;

  if (paidList) paidList.innerHTML = loadingHtml;
  if (openList) openList.innerHTML = loadingHtml;

  if (!supabaseClient) {
    const noConn = `<div class="empty-state">Supabase belum terhubung.</div>`;
    if (paidList) paidList.innerHTML = noConn;
    if (openList) openList.innerHTML = noConn;
    return;
  }

  try {
    let query = supabaseClient
      .from(TABLES.orders)
      .select("id, order_code, customer_name, order_status, total_items, total_amount, created_at")
      .order("created_at", { ascending: false });

    if (from) query = query.gte("created_at", from);
    if (to) query = query.lte("created_at", to);

    const { data, error } = await query;
    if (error) throw error;

    const rows = data || [];
    const paid = rows.filter(r => r.order_status === "paid");
    const open = rows.filter(r => r.order_status === "open");

    if (paidCount) paidCount.textContent = paid.length > 0 ? `${paid.length} transaksi` : "";
    if (openCount) openCount.textContent = open.length > 0 ? `${open.length} bill` : "";

    if (paidList) {
      paidList.innerHTML = paid.length === 0
        ? `<div class="empty-state">Belum ada transaksi lunas pada periode ini.</div>`
        : paid.map(r => renderTxRow(r)).join("");
    }

    if (openList) {
      openList.innerHTML = open.length === 0
        ? `<div class="empty-state">Tidak ada open bill pada periode ini.</div>`
        : open.map(r => renderTxRow(r)).join("");
    }
  } catch (err) {
    const errHtml = `<div class="error-state">Gagal memuat transaksi: ${escapeHtml(err.message)}</div>`;
    if (paidList) paidList.innerHTML = errHtml;
    if (openList) openList.innerHTML = errHtml;
  }
}

function renderTxRow(row) {
  const customer = row.customer_name ? escapeHtml(row.customer_name) : "Langsung";
  const statusBadge = row.order_status === "paid"
    ? `<span class="tx-status-badge paid">Lunas</span>`
    : `<span class="tx-status-badge open">Open Bill</span>`;

  return `
    <div class="tx-row" data-order-id="${escapeHtml(row.id)}" role="button" tabindex="0" aria-expanded="false">
      <div class="tx-row-main">
        <div class="tx-expand-icon" aria-hidden="true">▾</div>
        <div class="tx-info">
          <div class="tx-order-code">${escapeHtml(row.order_code)} ${statusBadge}</div>
          <div class="tx-customer">${customer} • ${row.total_items} item</div>
        </div>
        <div class="tx-time">${escapeHtml(formatDateTime(row.created_at))}</div>
        <div class="tx-total">${escapeHtml(formatRupiah(row.total_amount))}</div>
      </div>
      <div class="tx-detail" aria-live="polite">
        <div class="tx-detail-loading">Memuat detail...</div>
      </div>
    </div>
  `;
}

async function loadTransactionDetail(orderId, detailContainer) {
  // Check cache first
  if (detailCache[orderId]) {
    renderDetailItems(detailContainer, detailCache[orderId]);
    return;
  }

  detailContainer.innerHTML = `<div class="tx-detail-loading"><div class="spinner" style="width:14px;height:14px;"></div> Memuat...</div>`;

  try {
    const { data, error } = await supabaseClient
      .from(TABLES.orderItems)
      .select("product_name, category, qty, price, subtotal")
      .eq("order_id", orderId)
      .order("id", { ascending: true });

    if (error) throw error;

    detailCache[orderId] = data || [];
    renderDetailItems(detailContainer, detailCache[orderId]);
  } catch (err) {
    detailContainer.innerHTML = `<div class="tx-detail-error">Gagal memuat detail: ${escapeHtml(err.message)}</div>`;
  }
}

function renderDetailItems(container, items) {
  if (!items || items.length === 0) {
    container.innerHTML = `<div class="tx-detail-empty">Tidak ada item ditemukan.</div>`;
    return;
  }

  container.innerHTML = items.map(item => `
    <div class="tx-detail-item">
      <div>
        <div class="tx-detail-name">${escapeHtml(item.product_name)}</div>
        <div class="tx-detail-meta">${escapeHtml(item.category)} • ${escapeHtml(formatRupiah(item.price))} / item</div>
      </div>
      <div class="tx-detail-qty">×${escapeHtml(String(item.qty))}</div>
      <div class="tx-detail-subtotal">${escapeHtml(formatRupiah(item.subtotal))}</div>
    </div>
  `).join("");
}

/* ============================================================
   Section 3: Top Menu
   ============================================================ */

async function loadTopMenu(from, to) {
  const listEl = document.getElementById("topMenuList");
  if (!listEl) return;

  listEl.innerHTML = `<div class="loading-state"><div class="spinner"></div> Memuat data menu...</div>`;

  if (!supabaseClient) {
    listEl.innerHTML = `<div class="empty-state">Supabase belum terhubung.</div>`;
    return;
  }

  try {
    // Step 1: get all paid order IDs in the period
    let ordersQuery = supabaseClient
      .from(TABLES.orders)
      .select("id")
      .eq("order_status", "paid");

    if (from) ordersQuery = ordersQuery.gte("created_at", from);
    if (to) ordersQuery = ordersQuery.lte("created_at", to);

    const { data: ordersData, error: ordersError } = await ordersQuery;
    if (ordersError) throw ordersError;

    const paidOrderIds = (ordersData || []).map(r => r.id);

    if (paidOrderIds.length === 0) {
      listEl.innerHTML = `<div class="empty-state">Belum ada penjualan pada periode ini.</div>`;
      return;
    }

    // Step 2: fetch all order_items for those orders
    const { data: itemsData, error: itemsError } = await supabaseClient
      .from(TABLES.orderItems)
      .select("product_name, category, qty, subtotal")
      .in("order_id", paidOrderIds);

    if (itemsError) throw itemsError;

    // Step 3: aggregate in JS
    const agg = {}; // key: product_name
    for (const item of (itemsData || [])) {
      const key = String(item.product_name || "").trim();
      if (!key) continue;
      if (!agg[key]) {
        agg[key] = {
          name: key,
          category: String(item.category || "Others"),
          qtySold: 0,
          revenue: 0
        };
      }
      agg[key].qtySold += Number(item.qty || 0);
      agg[key].revenue += Number(item.subtotal || 0);
    }

    const ranked = Object.values(agg)
      .sort((a, b) => b.qtySold - a.qtySold || b.revenue - a.revenue)
      .slice(0, 20);

    if (ranked.length === 0) {
      listEl.innerHTML = `<div class="empty-state">Belum ada data menu terjual.</div>`;
      return;
    }

    listEl.innerHTML = ranked.map((item, idx) => {
      const rank = idx + 1;
      const catLower = item.category.toLowerCase();
      const catClass = catLower === "coffee" ? "coffee" : catLower === "tea" ? "tea" : "others";
      const rankClass = rank <= 3 ? `rank-${rank}` : "";

      return `
        <div class="top-menu-item">
          <div class="rank-badge ${rankClass}">${rank}</div>
          <div class="top-menu-info">
            <div class="top-menu-name">${escapeHtml(item.name)}</div>
            <span class="category-badge ${catClass}">${escapeHtml(item.category)}</span>
          </div>
          <div class="top-menu-qty">
            <span class="qty-sold-label">Terjual</span>
            <span class="qty-sold-value">${item.qtySold.toLocaleString("id-ID")}</span>
          </div>
          <div class="top-menu-revenue">
            <span class="revenue-label">Revenue</span>
            <span class="revenue-value">${escapeHtml(formatRupiah(item.revenue))}</span>
          </div>
        </div>
      `;
    }).join("");

  } catch (err) {
    listEl.innerHTML = `<div class="error-state">Gagal memuat menu terlaris: ${escapeHtml(err.message)}</div>`;
  }
}

/* ============================================================
   Export CSV
   ============================================================ */

async function exportCSV() {
  const btn = document.getElementById("exportBtn");
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<span class="export-btn-icon">⏳</span> Mengekspor...`;
  }

  try {
    // Fetch orders for current period
    let ordersQuery = supabaseClient
      .from(TABLES.orders)
      .select("id, order_code, customer_name, order_status, order_type, total_items, total_amount, created_at")
      .order("created_at", { ascending: false });

    if (dateFrom) ordersQuery = ordersQuery.gte("created_at", dateFrom);
    if (dateTo) ordersQuery = ordersQuery.lte("created_at", dateTo);

    const { data: orders, error: ordersErr } = await ordersQuery;
    if (ordersErr) throw ordersErr;

    const allOrders = orders || [];

    // Fetch all items for those orders
    let allItems = [];
    if (allOrders.length > 0) {
      const orderIds = allOrders.map(o => o.id);
      const { data: items, error: itemsErr } = await supabaseClient
        .from(TABLES.orderItems)
        .select("order_id, product_name, category, qty, price, subtotal")
        .in("order_id", orderIds)
        .order("id", { ascending: true });

      if (itemsErr) throw itemsErr;
      allItems = items || [];
    }

    // Build a lookup: orderId -> items[]
    const itemsByOrder = {};
    for (const item of allItems) {
      if (!itemsByOrder[item.order_id]) itemsByOrder[item.order_id] = [];
      itemsByOrder[item.order_id].push(item);
    }

    // Build CSV rows
    const csvRows = [];
    // Header
    csvRows.push([
      "Kode Order",
      "Nama Pelanggan",
      "Tipe",
      "Status",
      "Nama Menu",
      "Kategori",
      "Harga",
      "Qty",
      "Subtotal",
      "Total Order",
      "Waktu"
    ].map(csvEscape).join(","));

    for (const order of allOrders) {
      const items = itemsByOrder[order.id] || [];
      const customer = order.customer_name || "Langsung";
      const time = order.created_at
        ? new Intl.DateTimeFormat("id-ID", {
            day: "2-digit", month: "2-digit", year: "numeric",
            hour: "2-digit", minute: "2-digit", hour12: false
          }).format(new Date(order.created_at))
        : "";

      if (items.length === 0) {
        csvRows.push([
          order.order_code,
          customer,
          order.order_type,
          order.order_status,
          "",
          "",
          "",
          "",
          "",
          order.total_amount,
          time
        ].map(csvEscape).join(","));
      } else {
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          csvRows.push([
            order.order_code,
            customer,
            order.order_type,
            order.order_status,
            item.product_name,
            item.category,
            item.price,
            item.qty,
            item.subtotal,
            i === 0 ? order.total_amount : "",
            i === 0 ? time : ""
          ].map(csvEscape).join(","));
        }
      }
    }

    const csvContent = "\uFEFF" + csvRows.join("\r\n"); // BOM for Excel UTF-8
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const today = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = `laporan-coco-${today}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

  } catch (err) {
    alert("Gagal ekspor CSV: " + err.message);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `<span class="export-btn-icon">⬇</span> Export CSV`;
    }
  }
}

function csvEscape(val) {
  const str = String(val == null ? "" : val);
  // Wrap in quotes if contains comma, quote, or newline
  if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

/* ============================================================
   Event delegation: transaction row click to expand
   ============================================================ */

function setupTxListeners() {
  // Delegate clicks on both paid and open tx containers
  ["paidTxList", "openTxList"].forEach(containerId => {
    const container = document.getElementById(containerId);
    if (!container) return;

    container.addEventListener("click", async (event) => {
      const row = event.target.closest(".tx-row");
      if (!row) return;

      const orderId = row.dataset.orderId;
      if (!orderId) return;

      const isExpanded = row.classList.contains("expanded");
      row.classList.toggle("expanded", !isExpanded);
      row.setAttribute("aria-expanded", String(!isExpanded));

      if (!isExpanded) {
        const detailEl = row.querySelector(".tx-detail");
        if (detailEl && supabaseClient) {
          await loadTransactionDetail(orderId, detailEl);
        } else if (detailEl) {
          detailEl.innerHTML = `<div class="tx-detail-empty">Supabase belum terhubung.</div>`;
        }
      }
    });

    container.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        const row = event.target.closest(".tx-row");
        if (row) {
          event.preventDefault();
          row.click();
        }
      }
    });
  });
}

/* ============================================================
   Period pill listeners
   ============================================================ */

function setupPeriodPills() {
  document.querySelectorAll(".period-pill").forEach(btn => {
    btn.addEventListener("click", () => {
      setPeriod(btn.dataset.period);
    });
  });
}

/* ============================================================
   Export button
   ============================================================ */

function setupExportBtn() {
  const btn = document.getElementById("exportBtn");
  if (!btn) return;
  if (!supabaseClient) {
    btn.disabled = true;
    btn.title = "Supabase belum terhubung";
    return;
  }
  btn.addEventListener("click", exportCSV);
}

/* ============================================================
   Init
   ============================================================ */

document.addEventListener("DOMContentLoaded", () => {
  setupPeriodPills();
  setupTxListeners();
  setupExportBtn();
  setPeriod("today"); // default period triggers loadAll()
});
