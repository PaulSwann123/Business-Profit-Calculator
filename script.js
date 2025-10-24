// ------- Utilities -------
const uid = () =>
  (crypto && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : "id-" + Math.random().toString(36).slice(2));

const clamp = (n, min = 0, max = 99) => Math.max(min, Math.min(max, n));
const num = (v, fb = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fb;
};

function fmt(n, currency, locale, symbolFallback) {
  try {
    return new Intl.NumberFormat(locale || undefined, {
      style: "currency",
      currency: currency || "GBP",
      maximumFractionDigits: 2,
    }).format(Number.isFinite(n) ? n : 0);
  } catch {
    return (symbolFallback || "£") + (Number.isFinite(n) ? n : 0).toFixed(2);
  }
}

// ------- State -------
const LS_SETTINGS = "profitcalc_settings_v1";
const LS_DATA = "profitcalc_categories_v1";

const defaultSettings = {
  currency: "GBP",
  currencySymbol: "£",
  vatRate: 20,
  vatIncluded: true,
  incomeTaxRate: 0,
  otherFixedCosts: 0,
  otherVariablePct: 0,
  locale: "en-GB",
};

const demoCategory = () => ({
  id: uid(),
  name: "General",
  items: [{ id: uid(), name: "Product 1", kind: "product", price: 100, cost: 60, qty: 10 }],
});

let settings = JSON.parse(localStorage.getItem(LS_SETTINGS) || "null") || { ...defaultSettings };
let categories = JSON.parse(localStorage.getItem(LS_DATA) || "null") || [demoCategory()];

// ------- Persistence -------
function save() {
  localStorage.setItem(LS_SETTINGS, JSON.stringify(settings));
  localStorage.setItem(LS_DATA, JSON.stringify(categories));
}

// ------- Calculations -------
function computeTotals(cats, st) {
  const vatRate = st.vatRate / 100;
  let grossRevenue = 0,
    netRevenue = 0,
    vatCollected = 0,
    cogs = 0;

  cats.forEach((cat) => {
    cat.items.forEach((it) => {
      const r = it.price * it.qty;
      const k = it.cost * it.qty;
      grossRevenue += r;
      cogs += k;
      if (st.vatIncluded) {
        const nr = vatRate > 0 ? r / (1 + vatRate) : r;
        netRevenue += nr;
        vatCollected += r - nr;
      } else {
        netRevenue += r;
        vatCollected += r * vatRate;
      }
    });
  });

  const variableCosts = (st.otherVariablePct / 100) * netRevenue;
  const operatingProfit = netRevenue - cogs - st.otherFixedCosts - variableCosts;
  const incomeTax = operatingProfit > 0 ? (st.incomeTaxRate / 100) * operatingProfit : 0;
  const netProfit = operatingProfit - incomeTax;

  return { grossRevenue, netRevenue, vatCollected, cogs, variableCosts, operatingProfit, incomeTax, netProfit };
}

function categoryTotals(cat, st) {
  const vatRate = st.vatRate / 100;
  let grossRevenue = 0,
    netRevenue = 0,
    vatCollected = 0,
    cogs = 0;

  cat.items.forEach((it) => {
    const r = it.price * it.qty;
    const k = it.cost * it.qty;
    grossRevenue += r;
    cogs += k;
    if (st.vatIncluded) {
      const nr = vatRate > 0 ? r / (1 + vatRate) : r;
      netRevenue += nr;
      vatCollected += r - nr;
    } else {
      netRevenue += r;
      vatCollected += r * vatRate;
    }
  });
  return { grossRevenue, netRevenue, vatCollected, cogs, margin: netRevenue - cogs };
}

function renumberItems(cat) {
  const isService = cat.items[0]?.kind === "service";
  const base = isService ? "Service" : "Product";
  cat.items = cat.items.map((it, i) => ({ ...it, name: `${base} ${i + 1}` }));
  return cat;
}

// ------- DOM Elements -------
const els = {
  categories: document.getElementById("categories"),
  totals: document.getElementById("totals"),
  addCategoryBtn: document.getElementById("addCategoryBtn"),
  exportBtn: document.getElementById("exportBtn"),
  importFile: document.getElementById("importFile"),
  resetBtn: document.getElementById("resetBtn"),
  fields: {
    currency: document.getElementById("currency"),
    currencySymbol: document.getElementById("currencySymbol"),
    locale: document.getElementById("locale"),
    vatRate: document.getElementById("vatRate"),
    vatIncluded: document.getElementById("vatIncluded"),
    incomeTaxRate: document.getElementById("incomeTaxRate"),
    otherFixedCosts: document.getElementById("otherFixedCosts"),
    otherVariablePct: document.getElementById("otherVariablePct"),
  },
};

// ------- Bind settings form -------
function bindSettings() {
  const f = els.fields;
  f.currency.value = settings.currency;
  f.currencySymbol.value = settings.currencySymbol;
  f.locale.value = settings.locale;
  f.vatRate.value = settings.vatRate;
  f.vatIncluded.checked = !!settings.vatIncluded;
  f.incomeTaxRate.value = settings.incomeTaxRate;
  f.otherFixedCosts.value = settings.otherFixedCosts;
  f.otherVariablePct.value = settings.otherVariablePct;

  f.currency.addEventListener("input", (e) => {
    settings.currency = String(e.target.value || "").toUpperCase().slice(0, 3);
    save();
    render();
  });
  f.currencySymbol.addEventListener("input", (e) => {
    settings.currencySymbol = String(e.target.value || "").slice(0, 2);
    save();
    render();
  });
  f.locale.addEventListener("input", (e) => {
    settings.locale = String(e.target.value || "");
    save();
    render();
  });
  f.vatRate.addEventListener("input", (e) => {
    settings.vatRate = clamp(num(e.target.value, 0), 0, 100);
    save();
    render();
  });
  f.vatIncluded.addEventListener("change", (e) => {
    settings.vatIncluded = !!e.target.checked;
    save();
    render();
  });
  f.incomeTaxRate.addEventListener("input", (e) => {
    settings.incomeTaxRate = clamp(num(e.target.value, 0), 0, 100);
    save();
    render();
  });
  f.otherFixedCosts.addEventListener("input", (e) => {
    settings.otherFixedCosts = Math.max(0, num(e.target.value, 0));
    save();
    render();
  });
  f.otherVariablePct.addEventListener("input", (e) => {
    settings.otherVariablePct = clamp(num(e.target.value, 0), 0, 100);
    save();
    render();
  });
}

// ------- Renderers -------
function renderTotals() {
  const t = computeTotals(categories, settings);
  const money = (n) => fmt(n, settings.currency, settings.locale, settings.currencySymbol);
  els.totals.innerHTML = `
    <div class="rowline"><span>Gross revenue</span><span>${money(t.grossRevenue)}</span></div>
    <div class="rowline"><span>Net revenue (ex VAT)</span><span>${money(t.netRevenue)}</span></div>
    <div class="rowline"><span>VAT collected</span><span>${money(t.vatCollected)}</span></div>
    <div class="rowline"><span>COGS</span><span>${money(t.cogs)}</span></div>
    <div class="rowline"><span>Other variable costs</span><span>${money(t.variableCosts)}</span></div>
    <div class="rowline"><span>Fixed costs</span><span>${money(settings.otherFixedCosts)}</span></div>
    <div class="rowline em"><span>Operating profit</span><span>${money(t.operatingProfit)}</span></div>
    <div class="rowline"><span>Income tax</span><span>${money(t.incomeTax)}</span></div>
    <div class="rowline em"><span>Net profit</span><span>${money(t.netProfit)}</span></div>`;
}

function renderCategories() {
  const money = (n) => fmt(n, settings.currency, settings.locale, settings.currencySymbol);
  els.categories.innerHTML = "";
  categories.forEach((cat, cIdx) => {
    const wrap = document.createElement("div");
    wrap.className = "card";
    const catTotals = categoryTotals(cat, settings);
    wrap.innerHTML = `
      <div class="row wrap" style="justify-content:space-between;gap:10px 8px;margin-bottom:8px">
        <div class="row wrap" style="gap:8px">
          <span class="chip">${cIdx + 1}</span>
          <input class="input" style="min-width:200px" value="${cat.name}" data-act="cat-name" data-id="${cat.id}" />
          <label class="chip"><input type="radio" name="kind-${cat.id}" ${cat.items[0]?.kind !== "service" ? "checked" : ""} data-act="cat-kind" data-id="${cat.id}" value="product"/> Product</label>
          <label class="chip"><input type="radio" name="kind-${cat.id}" ${cat.items[0]?.kind === "service" ? "checked" : ""} data-act="cat-kind" data-id="${cat.id}" value="service"/> Service</label>
        </div>
        <div class="row">
          <button class="btn" data-act="add-item" data-id="${cat.id}">+ Item</button>
          <button class="btn danger" data-act="del-cat" data-id="${cat.id}">× Delete Category</button>
        </div>
      </div>

      <div class="tbl-h">
        <div>Name</div>
        <div class="right">Price / unit</div>
        <div class="right">Cost / unit</div>
        <div class="right">Qty</div>
        <div class="right">Margin</div>
        <div></div>
      </div>

      <ul style="list-style:none;margin:0;padding:0">
        ${cat.items.length === 0 ? `<li class="muted" style="padding:10px">No items yet. Click "+ Item" to add up to 99.</li>` : ""}
        ${cat.items
          .map((it) => {
            const revenue = it.price * it.qty;
            const k = it.cost * it.qty;
            const m = revenue - k;
            const mp = revenue > 0 ? (m / revenue) * 100 : 0;
            return `
            <li class="item">
              <input class="input" value="${it.name}" data-act="it-name" data-cid="${cat.id}" data-iid="${it.id}" />
              <input type="number" class="input right" value="${it.price}" data-act="it-price" data-cid="${cat.id}" data-iid="${it.id}" />
              <input type="number" class="input right" value="${it.cost}" data-act="it-cost" data-cid="${cat.id}" data-iid="${it.id}" />
              <input type="number" class="input right" value="${it.qty}" data-act="it-qty" data-cid="${cat.id}" data-iid="${it.id}" />
              <div class="right" style="font-size:14px">
                <div>${money(m)}</div>
                <div class="${m >= 0 ? "green" : "red"}">${mp.toFixed(1)}%</div>
              </div>
              <div class="right">
                <button class="btn danger" title="Delete item" data-act="del-item" data-cid="${cat.id}" data-iid="${it.id}">×</button>
              </div>
            </li>`;
          })
          .join("")}
      </ul>

      <div class="row" style="justify-content:flex-end;margin-top:8px">
        <div class="chip">Category totals: <strong style="margin-left:6px">${money(catTotals.margin)}</strong></div>
      </div>
    `;
    els.categories.appendChild(wrap);
  });
}

function render() {
  renderTotals();
  renderCategories();
}

// ------- Events: category area (delegated) -------
els.categories.addEventListener("input", (e) => {
  const t = e.target;
  const act = t.dataset.act;
  if (!act) return;

  if (act === "cat-name") {
    const id = t.dataset.id;
    const cat = categories.find((c) => c.id === id);
    if (cat) {
      cat.name = t.value;
      save();
    }
  }

  if (act === "it-name" || act === "it-price" || act === "it-cost" || act === "it-qty") {
    const cid = t.dataset.cid;
    const iid = t.dataset.iid;
    const cat = categories.find((c) => c.id === cid);
    if (!cat) return;
    const it = cat.items.find((x) => x.id === iid);
    if (!it) return;

    if (act === "it-name") it.name = t.value;
    if (act === "it-price") it.price = Math.max(0, num(t.value, 0));
    if (act === "it-cost") it.cost = Math.max(0, num(t.value, 0));
    if (act === "it-qty") it.qty = clamp(num(t.value, 1), 0, 1000000);

    save();
    renderTotals(); // quick refresh of totals; rows update on change/blur
  }
});

els.categories.addEventListener("change", (e) => {
  const t = e.target;
  const act = t.dataset.act;
  if (!act) return;

  if (act === "cat-kind") {
    const id = t.dataset.id;
    const cat = categories.find((c) => c.id === id);
    if (cat) {
      const kind = t.value === "service" ? "service" : "product";
      cat.items = cat.items.map((it) => ({ ...it, kind }));
      renumberItems(cat);
      save();
      render();
    }
  }
});

els.categories.addEventListener("click", (e) => {
  const btn = e.target.closest("button");
  if (!btn) return;
  const act = btn.dataset.act;
  if (!act) return;

  if (act === "add-item") {
    const id = btn.dataset.id;
    const cat = categories.find((c) => c.id === id);
    if (!cat) return;
    if (cat.items.length >= 99) return alert("Max 99 items per category");

    const idx = cat.items.length + 1;
    const base = cat.items[0]?.kind === "service" ? "Service" : "Product";
    cat.items.push({
      id: uid(),
      name: `${base} ${idx}`,
      kind: cat.items[0]?.kind || "product",
      price: 0,
      cost: 0,
      qty: 1,
    });
    renumberItems(cat);
    save();
    render();
  }

  if (act === "del-cat") {
    const id = btn.dataset.id;
    categories = categories.filter((c) => c.id !== id);
    save();
    render();
  }

  if (act === "del-item") {
    const cid = btn.dataset.cid;
    const iid = btn.dataset.iid;
    const cat = categories.find((c) => c.id === cid);
    if (!cat) return;
    cat.items = cat.items.filter((x) => x.id !== iid);
    renumberItems(cat);
    save();
    render();
  }
});

// ------- Header buttons -------
els.addCategoryBtn.addEventListener("click", () => {
  categories.push({ id: uid(), name: `Category ${categories.length + 1}`, items: [] });
  save();
  render();
});

els.exportBtn.addEventListener("click", () => {
  const blob = new Blob([JSON.stringify({ settings, categories }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `profit-calculator-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
});

els.importFile.addEventListener("change", (e) => {
  const f = e.target.files?.[0];
  if (!f) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result || "{}"));
      if (data.settings) settings = { ...defaultSettings, ...data.settings };
      if (data.categories) categories = data.categories;
      save();
      bindSettings();
      render();
    } catch (err) {
      alert("Invalid JSON file");
    }
  };
  reader.readAsText(f);
  e.target.value = "";
});

document.getElementById("resetBtn").addEventListener("click", () => {
  if (!confirm("Clear all data?")) return;
  settings = { ...defaultSettings };
  categories = [demoCategory()];
  save();
  bindSettings();
  render();
});

// ------- Init -------
bindSettings();
render();
