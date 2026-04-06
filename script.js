// ======================== CONFIG ========================
const API_BASE =
  "https://script.google.com/macros/s/AKfycbxfvRkyjqoB9fM6F2eBquauu_NMb5ixGTSkEtJAzktl9AI06oTphGssbZEarPLFEKEo/exec"; // REPLACE WITH YOUR DEPLOYED URL

let allExpenses = [];
let salaryData = {};
let currentChart = null;
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

// ======================== HELPERS ========================

/**
 * Google Sheets sometimes auto-converts "Apr-26" into a date string like "4/26/2026".
 * This normalises any such value back to the MMM-YY format the app uses.
 */
function normalizeMonth(val) {
  if (!val) return "";
  const s = String(val).trim();
  // Already correct format e.g. "Apr-26"
  if (/^[A-Za-z]{3}-\d{2}$/.test(s)) return s;
  // Date-like: M/D/YYYY  or  MM/DD/YYYY
  const m = s.match(/^(\d{1,2})\/\d{1,2}\/(\d{4})$/);
  if (m) return `${MONTHS[parseInt(m[1]) - 1]}-${m[2].slice(-2)}`;
  return s;
}
function getCurrentMonthKey() {
  const monthSelect = document.getElementById("monthSelect");
  const yearSelect = document.getElementById("yearSelect");
  if (!monthSelect || !yearSelect) return "Apr-26";
  const monthIdx = parseInt(monthSelect.value);
  const year = yearSelect.value;
  return `${MONTHS[monthIdx]}-${year.slice(-2)}`;
}

function showToast(msg, isError = false) {
  const toast = document.getElementById("toastMsg");
  if (!toast) return;
  toast.textContent = msg;
  toast.style.background = isError ? "#f87171" : "#34d399";
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2500);
}

function lockDatePicker() {
  const monthSelect = document.getElementById("monthSelect");
  const yearSelect = document.getElementById("yearSelect");
  const dateInput = document.getElementById("expenseDate");
  if (!monthSelect || !yearSelect || !dateInput) return;
  const monthIdx = parseInt(monthSelect.value);
  const year = parseInt(yearSelect.value);
  const startDate = new Date(year, monthIdx, 1);
  const endDate = new Date(year, monthIdx + 1, 0);
  const toISO = (d) => {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  };
  dateInput.min = toISO(startDate);
  dateInput.max = toISO(endDate);
  // Always reset to the 1st of the selected month so the calendar opens on that month
  dateInput.value = toISO(startDate);
}

// ======================== RENDER UI ========================
function renderUI() {
  if (!Array.isArray(allExpenses)) allExpenses = [];

  const monthKey = getCurrentMonthKey();
  const monthExpenses = allExpenses
    .filter((e) => e && typeof e === "object" && e.month === monthKey)
    .sort((a, b) => new Date(b.date) - new Date(a.date)); // newest first

  let totalExpenses = 0;
  let sweetieSaving = 0;
  let sweetieBorrow = 0;

  monthExpenses.forEach((exp) => {
    const amt = Number(exp.amount) || 0;
    const cat = exp.category;
    if (cat === "Received") {
      // excluded from expenses
    } else if (cat === "Sweetie Saving") {
      sweetieSaving += amt;
      totalExpenses += amt;
    } else if (cat === "Sweetie Borrow") {
      sweetieBorrow += amt;
      // not counted in totalExpenses (money received from sweetie)
    } else {
      totalExpenses += amt;
    }
  });

  const sweetieBalance = sweetieSaving - sweetieBorrow;
  const salary =
    salaryData && salaryData[monthKey] ? Number(salaryData[monthKey]) : 0;
  const remaining = salary - totalExpenses;

  // Stats row
  const set = (id, html) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = html;
  };
  set("statTotalExpenses", `₹${totalExpenses.toFixed(2)}`);
  set("statSalary", salary ? `₹${salary.toFixed(2)}` : "—");
  set("statSweetie", `₹${sweetieBalance.toFixed(2)}`);

  // Remaining — show "—" if no salary, otherwise colour-coded
  const statRem = document.getElementById("statRemaining");
  if (statRem) {
    if (!salary) {
      statRem.innerHTML = "—";
      statRem.className = "stat-value c-purple";
    } else {
      statRem.innerHTML = `₹${remaining.toFixed(2)}`;
      statRem.className =
        remaining >= 0 ? "stat-value c-green" : "stat-value c-red";
    }
  }

  // Salary card
  const salaryDisplay = document.getElementById("salaryDisplay");
  const salaryInputGroup = document.getElementById("salaryEditGroup");
  const editBtn = document.getElementById("editSalaryBtn");
  if (salaryDisplay)
    salaryDisplay.innerText = salary ? `₹${salary.toFixed(2)}` : "Not set";
  if (salaryInputGroup)
    salaryInputGroup.style.display = salary ? "none" : "flex";
  if (editBtn) editBtn.style.display = salary ? "inline-flex" : "none";

  // Transaction table
  const tbody = document.getElementById("tableBody");
  const emptyMsg = document.getElementById("emptyMessage");
  const rowCountSp = document.getElementById("rowCount");
  if (!tbody) return;

  tbody.innerHTML = "";
  if (monthExpenses.length === 0) {
    if (emptyMsg) emptyMsg.style.display = "block";
    if (rowCountSp) rowCountSp.innerText = "0 entries";
  } else {
    if (emptyMsg) emptyMsg.style.display = "none";
    if (rowCountSp)
      rowCountSp.innerText = `${monthExpenses.length} entr${monthExpenses.length === 1 ? "y" : "ies"}`;

    monthExpenses.forEach((exp) => {
      const row = tbody.insertRow();
      row.insertCell(0).innerText = exp.date || "";
      row.insertCell(1).innerHTML =
        `<span style="background:#1c1c28;padding:2px 8px;border-radius:20px;font-size:0.7rem;">${exp.category || ""}</span>`;
      row.insertCell(2).innerText = exp.description || "—";
      row.insertCell(3).innerHTML = `₹${(Number(exp.amount) || 0).toFixed(2)}`;
      const delCell = row.insertCell(4);
      const delBtn = document.createElement("button");
      delBtn.innerText = "✕";
      delBtn.className = "delete-btn";
      delBtn.onclick = () => deleteEntry(exp.id);
      delCell.appendChild(delBtn);
    });
  }
}

// ======================== LOCAL STORAGE ========================
function saveToLocal() {
  try {
    localStorage.setItem("expenses", JSON.stringify(allExpenses));
    localStorage.setItem("salary", JSON.stringify(salaryData));
  } catch (e) {
    console.error("LocalStorage write failed", e);
  }
}

function loadFromLocal() {
  try {
    const exp = localStorage.getItem("expenses");
    const sal = localStorage.getItem("salary");
    if (exp) allExpenses = JSON.parse(exp);
    if (sal) salaryData = JSON.parse(sal);
    if (!Array.isArray(allExpenses)) allExpenses = [];
    if (typeof salaryData !== "object" || salaryData === null) salaryData = {};
  } catch (e) {
    console.error("LocalStorage read failed", e);
    allExpenses = [];
    salaryData = {};
  }
}

// ======================== FETCH WITH TIMEOUT ========================
async function fetchWithTimeout(url, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    return res;
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

// ======================== SHEET OPERATIONS (background) ========================

/**
 * Fetch ALL data from sheet via ?action=getAll.
 * Returns { expenses, salary } or null on failure.
 * Safe: only replaces local data if sheet returns non-empty data.
 * @param {boolean} force  – if true, also replace local when sheet is empty (used for manual refresh)
 */
async function fetchFromSheet(force = false) {
  try {
    const res = await fetchWithTimeout(`${API_BASE}?action=getAll`);
    const data = await res.json();

    // Expecting { expenses: [[header,...], [row,...]], salary: [[header,...], [row,...]] }
    const rawExp = Array.isArray(data.expenses) ? data.expenses : [];
    const rawSal = Array.isArray(data.salary) ? data.salary : [];

    const newExpenses =
      rawExp.length > 1
        ? rawExp.slice(1).map((row) => ({
            id: String(row[0]),
            date: row[1] || "",
            month: normalizeMonth(row[2]),
            category: row[3] || "",
            description: row[4] || "",
            amount: Number(row[5]) || 0,
          }))
        : [];

    const newSalary = {};
    if (rawSal.length > 1) {
      rawSal.slice(1).forEach((row) => {
        if (row[0]) newSalary[normalizeMonth(row[0])] = Number(row[1]) || 0;
      });
    }

    const sheetHasData =
      newExpenses.length > 0 || Object.keys(newSalary).length > 0;

    if (sheetHasData) {
      allExpenses = newExpenses;
      salaryData = newSalary;
      saveToLocal();
      renderUI();
      return true;
    } else {
      // Sheet empty — keep local data silently
      return false;
    }
  } catch (err) {
    console.error("fetchFromSheet failed:", err);
    return null; // signals error to caller
  }
}

/** Append a row to the Expenses sheet. Throws on failure. */
async function addEntryToSheet(entry) {
  const url =
    `${API_BASE}?action=add` +
    `&id=${encodeURIComponent(entry.id)}` +
    `&date=${encodeURIComponent(entry.date)}` +
    `&month=${encodeURIComponent(entry.month)}` +
    `&category=${encodeURIComponent(entry.category)}` +
    `&description=${encodeURIComponent(entry.description)}` +
    `&amount=${encodeURIComponent(entry.amount)}`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`Add failed: ${res.status}`);
}

/** Delete a row from the Expenses sheet by ID. Throws on failure. */
async function deleteEntryFromSheet(id) {
  const url = `${API_BASE}?action=delete&id=${encodeURIComponent(id)}`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`Delete failed: ${res.status}`);
}

/** Upsert a salary value in the Salary sheet. Throws on failure. */
async function saveSalaryToSheet(month, salary) {
  const url =
    `${API_BASE}?action=setSalary` +
    `&month=${encodeURIComponent(month)}` +
    `&salary=${encodeURIComponent(salary)}`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) throw new Error(`Salary save failed: ${res.status}`);
}

// ======================== LOCAL-FIRST ACTIONS ========================

/** Add: update localStorage + UI instantly, sync to sheet in background. */
async function addEntry(entry) {
  // 1 — instant local update
  allExpenses.push(entry);
  saveToLocal();
  renderUI();
  showToast("Entry added ✓");

  // 2 — background sheet sync (non-blocking, no re-fetch to avoid race condition)
  addEntryToSheet(entry).catch((err) => {
    console.error("Sheet add failed:", err);
    showToast(
      "Saved locally — sheet sync failed, will retry on next refresh",
      true,
    );
  });
}

/** Delete: update localStorage + UI instantly, sync to sheet in background. */
async function deleteEntry(id) {
  // 1 — instant local update
  allExpenses = allExpenses.filter((e) => e && e.id !== id);
  saveToLocal();
  renderUI();
  showToast("Deleted ✓");

  // 2 — background sheet sync (no re-fetch to avoid race condition)
  deleteEntryFromSheet(id).catch((err) => {
    console.error("Sheet delete failed:", err);
    showToast("Deleted locally — sheet sync failed", true);
  });
}

/** Salary: update localStorage + UI instantly, sync to sheet in background. */
async function updateSalary(month, amount) {
  // 1 — instant local update
  salaryData[month] = amount;
  saveToLocal();
  renderUI();
  showToast("Salary saved ✓");

  // 2 — background sheet sync (no re-fetch to avoid race condition)
  saveSalaryToSheet(month, amount).catch((err) => {
    console.error("Salary sheet save failed:", err);
    showToast("Salary saved locally — sheet sync failed", true);
  });
}

// ======================== MANUAL REFRESH (user-initiated) ========================
async function manualRefresh() {
  const ok = confirm(
    "Refresh from Google Sheet?\n\n" +
      "This will replace your local data with the sheet data.\n" +
      "If the sheet is empty, your current data will be kept.",
  );
  if (!ok) return;

  showToast("Fetching from sheet…");
  try {
    const res = await fetchWithTimeout(`${API_BASE}?action=getAll`);
    const data = await res.json();

    const rawExp = Array.isArray(data.expenses) ? data.expenses : [];
    const rawSal = Array.isArray(data.salary) ? data.salary : [];

    const newExpenses =
      rawExp.length > 1
        ? rawExp.slice(1).map((row) => ({
            id: String(row[0]),
            date: row[1] || "",
            month: normalizeMonth(row[2]),
            category: row[3] || "",
            description: row[4] || "",
            amount: Number(row[5]) || 0,
          }))
        : [];

    const newSalary = {};
    if (rawSal.length > 1) {
      rawSal.slice(1).forEach((row) => {
        if (row[0]) newSalary[normalizeMonth(row[0])] = Number(row[1]) || 0;
      });
    }

    const sheetHasData =
      newExpenses.length > 0 || Object.keys(newSalary).length > 0;

    if (!sheetHasData) {
      showToast("⚠️ Sheet is empty — local data kept", true);
      return;
    }

    allExpenses = newExpenses;
    salaryData = newSalary;
    saveToLocal();
    renderUI();
    showToast(`Refreshed ✓ — ${newExpenses.length} transactions loaded`);
  } catch (err) {
    console.error("Manual refresh failed:", err);
    showToast("Refresh failed — keeping current data", true);
  }
}

// ======================== MONTH / YEAR INIT ========================
function initYearMonth() {
  const monthSel = document.getElementById("monthSelect");
  const yearSel = document.getElementById("yearSelect");
  if (!monthSel || !yearSel) return;

  monthSel.innerHTML = "";
  MONTHS.forEach((m, i) => {
    const opt = document.createElement("option");
    opt.value = i;
    opt.text = m;
    monthSel.appendChild(opt);
  });

  yearSel.innerHTML = "";
  for (let y = 2024; y <= 2035; y++) {
    const opt = document.createElement("option");
    opt.value = y;
    opt.text = y;
    yearSel.appendChild(opt);
  }

  const now = new Date();
  monthSel.value = now.getMonth();
  yearSel.value = now.getFullYear();
}

function onMonthYearChange() {
  lockDatePicker();
  renderUI();
}

// ======================== EVENT LISTENERS ========================
document.addEventListener("DOMContentLoaded", () => {
  // Add Entry
  const addBtn = document.getElementById("addBtn");
  if (addBtn) {
    addBtn.onclick = async () => {
      const dateInput = document.getElementById("expenseDate");
      const categorySelect = document.getElementById("expenseCategory");
      const descInput = document.getElementById("expenseDesc");
      const amountInput = document.getElementById("expenseAmount");

      const date = dateInput ? dateInput.value.trim() : "";
      const category = categorySelect ? categorySelect.value : "";
      const desc = descInput ? descInput.value.trim() : "";
      const amountRaw = amountInput ? amountInput.value.trim() : "";

      if (!date) return showToast("Date is required", true);
      if (!amountRaw) return showToast("Amount is required", true);
      const amount = parseFloat(amountRaw);
      if (isNaN(amount) || amount <= 0)
        return showToast("Enter a valid positive amount", true);

      const monthKey = getCurrentMonthKey();
      const entry = {
        id: Date.now().toString(),
        date,
        month: monthKey,
        category,
        description: desc,
        amount,
      };

      await addEntry(entry);
      if (descInput) descInput.value = "";
      if (amountInput) amountInput.value = "";
      lockDatePicker();
    };
  }

  // Save Salary
  const saveSalaryBtn = document.getElementById("saveSalaryBtn");
  if (saveSalaryBtn) {
    saveSalaryBtn.onclick = async () => {
      const salaryInput = document.getElementById("salaryInput");
      const val = salaryInput ? salaryInput.value.trim() : "";
      if (!val) return showToast("Enter a salary amount", true);
      const amount = parseFloat(val);
      if (isNaN(amount) || amount <= 0)
        return showToast("Enter a valid salary", true);
      const month = getCurrentMonthKey();
      await updateSalary(month, amount);
      if (salaryInput) salaryInput.value = "";
    };
  }

  // Edit Salary
  const editSalaryBtn = document.getElementById("editSalaryBtn");
  if (editSalaryBtn) {
    editSalaryBtn.onclick = () => {
      const salaryInputGroup = document.getElementById("salaryEditGroup");
      if (salaryInputGroup) salaryInputGroup.style.display = "flex";
      editSalaryBtn.style.display = "none";
    };
  }

  // Refresh
  const refreshBtn = document.getElementById("refreshBtn");
  if (refreshBtn) refreshBtn.onclick = () => manualRefresh();

  // Summary
  const summaryBtn = document.getElementById("summaryBtn");
  if (summaryBtn) summaryBtn.onclick = () => showSummaryModal();

  // Close modal
  const closeModalBtn = document.getElementById("closeModalBtn");
  if (closeModalBtn) {
    closeModalBtn.onclick = () => {
      const modal = document.getElementById("summaryModal");
      if (modal) modal.style.display = "none";
    };
  }

  // Click outside modal
  window.addEventListener("click", (e) => {
    const modal = document.getElementById("summaryModal");
    if (e.target === modal && modal) modal.style.display = "none";
  });

  // Month/year change
  const monthSelect = document.getElementById("monthSelect");
  if (monthSelect) monthSelect.addEventListener("change", onMonthYearChange);
  const yearSelect = document.getElementById("yearSelect");
  if (yearSelect) yearSelect.addEventListener("change", onMonthYearChange);
});

// ======================== PAGE LOAD ========================
window.onload = async () => {
  initYearMonth();
  lockDatePicker();

  // 1 — Show cached data immediately
  loadFromLocal();
  renderUI();

  // 2 — Background fetch from sheet (non-blocking, safe)
  const result = await fetchFromSheet();
  if (result === null) {
    // fetch failed — silently keep local data
    console.warn("Background sheet fetch failed; using local cache.");
  }
};

// ======================== SUMMARY MODAL ========================
function showSummaryModal() {
  const monthKey = getCurrentMonthKey();
  const monthExpenses = allExpenses.filter((e) => e && e.month === monthKey);
  const categoryMap = new Map();

  monthExpenses.forEach((exp) => {
    if (exp.category === "Received") return;
    const cat = exp.category;
    const current = categoryMap.get(cat) || 0;
    categoryMap.set(cat, current + (Number(exp.amount) || 0));
  });

  const labels = [];
  const values = [];
  categoryMap.forEach((val, key) => {
    if (val > 0) {
      labels.push(key);
      values.push(val);
    }
  });

  const ctx = document.getElementById("summaryChart");
  if (!ctx) return;

  if (currentChart) {
    currentChart.destroy();
    currentChart = null;
  }

  if (labels.length === 0) {
    showToast("No expenses this month to chart", true);
    return;
  }

  currentChart = new Chart(ctx.getContext("2d"), {
    type: "pie",
    data: {
      labels,
      datasets: [
        {
          data: values,
          backgroundColor: [
            "#a78bfa",
            "#34d399",
            "#f472b6",
            "#fbbf24",
            "#fb923c",
            "#60a5fa",
            "#c084fc",
            "#f87171",
            "#2dd4bf",
            "#818cf8",
            "#4ade80",
            "#e879f9",
            "#38bdf8",
            "#fb7185",
          ],
          borderWidth: 2,
          borderColor: "#13131c",
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      plugins: {
        legend: {
          position: "bottom",
          labels: {
            color: "#eeeeff",
            font: { family: "DM Sans" },
            padding: 12,
          },
        },
        tooltip: {
          callbacks: {
            label: (ctx) => ` ₹${Number(ctx.raw).toFixed(2)}`,
          },
        },
      },
    },
  });

  const modal = document.getElementById("summaryModal");
  if (modal) modal.style.display = "flex";
}
