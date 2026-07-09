const state = {
  data: null,
  filters: {},
  activeTab: "summary",
  marketSignature: null,
  newsSignature: null,
  newsItems: [],
  topics: [],
};

const money = new Intl.NumberFormat("en-SG", {
  style: "currency",
  currency: "SGD",
  maximumFractionDigits: 0,
});

const number = new Intl.NumberFormat("en-SG");
const pct = new Intl.NumberFormat("en-SG", { style: "percent", maximumFractionDigits: 0 });

document.addEventListener("DOMContentLoaded", init);

async function init() {
  const response = await fetch("assets/dashboard-data.json", { cache: "no-store" });
  state.data = await response.json();
  initialiseFilters();
  bindTabs();
  bindControls();
  await initialiseMarketWatcher();
  renderAll();
  initialiseNews();
  setInterval(checkMarketWorkbook, 30000);
  setInterval(checkNews, 30000);
}

function bindTabs() {
  document.querySelectorAll(".tab").forEach((button) => {
    button.addEventListener("click", () => {
      state.activeTab = button.dataset.tab;
      document.querySelectorAll(".tab").forEach((tab) => tab.classList.toggle("is-active", tab === button));
      document.querySelectorAll(".panel").forEach((panel) => panel.classList.remove("active-panel"));
      document.getElementById(`${state.activeTab}Panel`).classList.add("active-panel");
      document.getElementById("pageTitle").textContent = button.textContent;
    });
  });
}

function bindControls() {
  document.getElementById("distributionSelect").addEventListener("change", renderDistribution);
  document.getElementById("analysisGroup").addEventListener("change", renderRangeChart);
  document.getElementById("employeeSearch").addEventListener("input", renderEmployeeTable);
  document.getElementById("refreshForMarket").addEventListener("click", () => location.reload());
  document.getElementById("refreshNews").addEventListener("click", async () => {
    document.getElementById("newsNotice").classList.add("hidden");
    await checkNews(true);
  });
  document.getElementById("runNewsCheck").addEventListener("click", () => checkNews(true));
  document.getElementById("openTopics").addEventListener("click", () => window.open("assets/news-topics.json", "_blank"));
}

function initialiseFilters() {
  const bar = document.getElementById("filterBar");
  const filterConfig = [
    ["Office (City)", "Office"],
    ["Department", "Department"],
    ["Job Level", "Job Level"],
    ["Country", "Country"],
    ["Gender", "Gender"],
  ];
  bar.innerHTML = "";
  filterConfig.forEach(([key, label]) => {
    state.filters[key] = "All";
    const wrap = document.createElement("div");
    wrap.className = "filter";
    wrap.innerHTML = `<label for="filter-${slug(key)}">${label}</label>`;
    const select = document.createElement("select");
    select.id = `filter-${slug(key)}`;
    select.innerHTML = `<option>All</option>${state.data.filters[key].map((item) => `<option>${escapeHtml(item)}</option>`).join("")}`;
    select.addEventListener("change", () => {
      state.filters[key] = select.value;
      renderAll();
    });
    wrap.appendChild(select);
    bar.appendChild(wrap);
  });
}

function renderAll() {
  renderSummaryKpis();
  renderOfficeChart();
  renderDistribution();
  renderEmployeeTable();
  renderBandDonut();
  renderCompaByLevel();
  renderMarketStructure();
  renderRangeChart();
  renderPriorityRows();
}

function filteredEmployees() {
  return state.data.employees.filter((employee) =>
    Object.entries(state.filters).every(([key, value]) => value === "All" || String(employee[key]) === value),
  );
}

function renderSummaryKpis() {
  const rows = filteredEmployees();
  const salary = sum(rows, "Annual Salary (SGD)");
  const compa = average(rows, "Compa Ratio");
  const kpis = [
    ["Headcount", number.format(rows.length)],
    ["Annual Payroll", money.format(salary)],
    ["Average Salary", money.format(average(rows, "Annual Salary (SGD)") || 0)],
    ["Median Salary", money.format(median(rows.map((row) => row["Annual Salary (SGD)"])) || 0)],
    ["Avg Compa-Ratio", `${(compa || 0).toFixed(2)}x`],
    ["Outside Band", number.format(rows.filter((row) => row["Band Status"] !== "Within band").length)],
  ];
  document.getElementById("summaryKpis").innerHTML = kpis
    .map(([label, value]) => `<div class="kpi"><span>${label}</span><strong>${value}</strong></div>`)
    .join("");
  document.getElementById("visibleCount").textContent = `${number.format(rows.length)} employees visible`;
}

function renderOfficeChart() {
  const rows = aggregate(filteredEmployees(), "Office (City)", "Annual Salary (SGD)");
  renderBars("officeChart", rows, {
    valueFormatter: (item) => money.format(item.total),
    widthValue: (item) => item.total,
    labelValue: (item) => item.key,
  });
}

function renderDistribution() {
  const key = document.getElementById("distributionSelect").value;
  const rows = aggregate(filteredEmployees(), key, "Employee ID", true).sort((a, b) => b.count - a.count).slice(0, 12);
  renderBars("distributionChart", rows, {
    valueFormatter: (item) => number.format(item.count),
    widthValue: (item) => item.count,
    labelValue: (item) => item.key,
  });
}

function renderEmployeeTable() {
  const query = document.getElementById("employeeSearch").value.trim().toLowerCase();
  const rows = filteredEmployees()
    .filter((row) => {
      if (!query) return true;
      return [row["Full Name"], row["Job Title"], row.Department, row.Country, row["Office (City)"]]
        .join(" ")
        .toLowerCase()
        .includes(query);
    })
    .slice(0, 160);
  document.getElementById("employeeRows").innerHTML = rows
    .map(
      (row) => `<tr>
        <td><strong>${escapeHtml(row["Full Name"])}</strong><br><span>${escapeHtml(row["Employee ID"])}</span></td>
        <td>${escapeHtml(row["Office (City)"])}</td>
        <td>${escapeHtml(row.Department)}</td>
        <td>${escapeHtml(row["Job Level"])}</td>
        <td>${money.format(row["Annual Salary (SGD)"])}</td>
        <td>${row["Compa Ratio"].toFixed(2)}x</td>
        <td>${statusBadge(row["Band Status"])}</td>
      </tr>`,
    )
    .join("");
}

function renderBandDonut() {
  const rows = filteredEmployees();
  const below = rows.filter((row) => row["Band Status"] === "Below band").length;
  const within = rows.filter((row) => row["Band Status"] === "Within band").length;
  const above = rows.filter((row) => row["Band Status"] === "Above band").length;
  const total = rows.length || 1;
  const values = [
    { label: "Below", value: below, color: "#d7665b" },
    { label: "Within", value: within, color: "#4d9a62" },
    { label: "Above", value: above, color: "#d69737" },
  ];
  let offset = 25;
  const rings = values
    .map((item) => {
      const length = (item.value / total) * 75;
      const dash = `${length} ${100 - length}`;
      const circle = `<circle r="15.9155" cx="20" cy="20" fill="transparent" stroke="${item.color}" stroke-width="4" stroke-dasharray="${dash}" stroke-dashoffset="${offset}"></circle>`;
      offset -= length;
      return circle;
    })
    .join("");
  document.getElementById("bandDonut").innerHTML = `
    <svg viewBox="0 0 40 48" aria-label="Band coverage">
      ${rings}
      <text x="20" y="19" text-anchor="middle" font-size="4" font-weight="800">${pct.format(within / total)}</text>
      <text x="20" y="24" text-anchor="middle" font-size="2.6" fill="#667085">within band</text>
      <text x="3" y="44" font-size="2.2" fill="#667085">Below ${below} | Within ${within} | Above ${above}</text>
    </svg>`;
}

function renderCompaByLevel() {
  const order = ["Associate", "Executive", "Senior Executive", "Manager", "Senior Manager", "Director", "Head / VP", "C-Suite"];
  const rows = group(filteredEmployees(), "Job Level")
    .map(([key, items]) => ({ key, value: average(items, "Compa Ratio") }))
    .sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  renderBars("compaByLevel", rows, {
    valueFormatter: (item) => `${item.value.toFixed(2)}x`,
    widthValue: (item) => item.value,
    labelValue: (item) => item.key,
    max: 1.25,
  });
}

function renderMarketStructure() {
  const bands = state.data.marketBands;
  const byLevel = group(bands, "Job Level")
    .map(([key, items]) => ({
      key,
      min: average(items, "Minimum (SGD)"),
      mid: average(items, "Midpoint (SGD)"),
      max: average(items, "Maximum (SGD)"),
    }))
    .filter((item) => ["Executive", "Manager", "Senior Manager", "Director"].includes(item.key));
  document.getElementById("marketStructure").innerHTML = byLevel
    .map((item) => {
      const total = item.max || 1;
      return `<div class="stack-item">
        <div><strong>${escapeHtml(item.key)}</strong> <span>${money.format(item.min)} / ${money.format(item.mid)} / ${money.format(item.max)}</span></div>
        <div class="stack-track" style="--min:${(item.min / total) * 100}%; --mid:${((item.mid - item.min) / total) * 100}%; --max:${((item.max - item.mid) / total) * 100}%;">
          <span></span><span></span><span></span>
        </div>
      </div>`;
    })
    .join("");
}

function renderRangeChart() {
  const key = document.getElementById("analysisGroup").value;
  const rows = group(filteredEmployees(), key)
    .map(([name, items]) => ({
      name,
      min: average(items, "Minimum (SGD)"),
      mid: average(items, "Midpoint (SGD)"),
      max: average(items, "Maximum (SGD)"),
      avg: average(items, "Annual Salary (SGD)"),
      compa: average(items, "Compa Ratio"),
    }))
    .sort((a, b) => b.avg - a.avg)
    .slice(0, 14);
  const globalMax = Math.max(...rows.map((row) => row.max), 1);
  document.getElementById("rangeChart").innerHTML = rows
    .map((row) => {
      const minLeft = (row.min / globalMax) * 100;
      const maxLeft = (row.max / globalMax) * 100;
      const midLeft = (row.mid / globalMax) * 100;
      const avgLeft = Math.min((row.avg / globalMax) * 100, 99);
      return `<div class="range-row">
        <div><strong>${escapeHtml(row.name)}</strong><br><span>${row.compa.toFixed(2)}x compa</span></div>
        <div class="range-track">
          <span class="range-band" style="--band-left:${minLeft}%; --band-width:${Math.max(maxLeft - minLeft, 2)}%;"></span>
          <span class="range-mid" style="--mid-left:${midLeft}%;"></span>
          <span class="range-avg" style="--avg-left:${avgLeft}%;"></span>
        </div>
        <div class="range-value">${money.format(row.avg)}</div>
      </div>`;
    })
    .join("");
}

function renderPriorityRows() {
  const rows = filteredEmployees()
    .map((row) => ({
      ...row,
      signal:
        row["Band Status"] !== "Within band"
          ? row["Band Status"]
          : row["Compa Ratio"] < 0.9
            ? "Low compa"
            : row["Compa Ratio"] > 1.15
              ? "High compa"
              : "Review",
    }))
    .filter((row) => row.signal !== "Review")
    .sort((a, b) => Math.abs(b["Compa Ratio"] - 1) - Math.abs(a["Compa Ratio"] - 1))
    .slice(0, 80);
  document.getElementById("priorityRows").innerHTML = rows
    .map(
      (row) => `<tr>
        <td><strong>${escapeHtml(row["Full Name"])}</strong><br><span>${escapeHtml(row["Employee ID"])}</span></td>
        <td>${escapeHtml(row["Job Title"])}<br><span>${escapeHtml(row.Country)}</span></td>
        <td>${money.format(row["Annual Salary (SGD)"])}</td>
        <td>${money.format(row["Minimum (SGD)"])} / ${money.format(row["Midpoint (SGD)"])} / ${money.format(row["Maximum (SGD)"])}</td>
        <td>${row["Compa Ratio"].toFixed(2)}x</td>
        <td>${statusBadge(row.signal)}</td>
      </tr>`,
    )
    .join("");
}

async function initialiseMarketWatcher() {
  state.marketSignature = await marketSignature();
  const status = document.getElementById("marketStatus");
  status.textContent = `Market workbook active: ${state.data.sourceFiles.marketHash}`;
}

async function checkMarketWorkbook() {
  const next = await marketSignature();
  if (!next || !state.marketSignature) return;
  if (next !== state.marketSignature) {
    document.getElementById("marketNotice").classList.remove("hidden");
    document.getElementById("marketStatus").textContent = "Market workbook update detected";
  } else {
    document.getElementById("marketStatus").textContent = `Market checked ${new Date().toLocaleTimeString()}`;
  }
}

async function marketSignature() {
  try {
    const response = await fetch(`assets/market-data.xlsx?check=${Date.now()}`, { method: "HEAD", cache: "no-store" });
    return response.headers.get("etag") || response.headers.get("last-modified") || response.headers.get("content-length");
  } catch {
    return null;
  }
}

async function initialiseNews() {
  try {
    const response = await fetch("assets/news-topics.json", { cache: "no-store" });
    const config = await response.json();
    state.topics = config.topics || [];
    document.getElementById("topicChips").innerHTML = state.topics.map((topic) => `<span class="chip">${escapeHtml(topic)}</span>`).join("");
    checkNews(true);
  } catch {
    document.getElementById("newsSummary").textContent = "News topics could not be loaded.";
  }
}

async function checkNews(forceRender = false) {
  const meta = document.getElementById("newsMeta");
  meta.textContent = `Checking ${state.topics.length} topics at ${new Date().toLocaleTimeString()}`;
  const items = await fetchNewsItems();
  if (!items.length) {
    if (!state.newsItems.length) {
      renderNews([]);
    }
    return;
  }
  const signature = items.map((item) => item.link).join("|");
  if (state.newsSignature && signature !== state.newsSignature && !forceRender) {
    document.getElementById("newsNotice").classList.remove("hidden");
    return;
  }
  state.newsSignature = signature;
  state.newsItems = items;
  renderNews(items);
}

async function fetchNewsItems() {
  const topicFetches = state.topics.map(async (topic) => {
    try {
      const url = `https://news.google.com/rss/search?q=${encodeURIComponent(topic)}&hl=en-SG&gl=SG&ceid=SG:en`;
      const proxied = `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`;
      const response = await fetchWithTimeout(proxied, 8000);
      const xml = await response.text();
      const doc = new DOMParser().parseFromString(xml, "application/xml");
      return [...doc.querySelectorAll("item")].map((node) => ({
          topic,
          title: clean(node.querySelector("title")?.textContent || ""),
          link: node.querySelector("link")?.textContent || "#",
          source: clean(node.querySelector("source")?.textContent || "Google News"),
          date: new Date(node.querySelector("pubDate")?.textContent || Date.now()),
          snippet: clean(node.querySelector("description")?.textContent || ""),
        }));
    } catch {
      return [];
    }
  });
  const all = (await Promise.all(topicFetches)).flat();
  const seen = new Set();
  return all
    .filter((item) => {
      if (!item.title || seen.has(item.link)) return false;
      seen.add(item.link);
      return true;
    })
    .sort((a, b) => b.date - a.date)
    .slice(0, 12);
}

function fetchWithTimeout(url, timeoutMs) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { cache: "no-store", signal: controller.signal }).finally(() => clearTimeout(timeout));
}

function renderNews(items) {
  document.getElementById("newsCount").textContent = `${items.length} reports`;
  document.getElementById("newsMeta").textContent = `Last updated ${new Date().toLocaleTimeString()}`;
  if (!items.length) {
    document.getElementById("newsSummary").textContent =
      "No live reports loaded yet. This can happen when the browser blocks the news feed proxy or when the page is opened offline.";
    document.getElementById("newsList").innerHTML = "";
    return;
  }
  const topTopics = aggregate(items, "topic", "link", true)
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
    .map((item) => item.key);
  const sources = [...new Set(items.map((item) => item.source))].slice(0, 4);
  document.getElementById("newsSummary").innerHTML = `
    <p>The latest monitored reports cluster around <strong>${escapeHtml(topTopics.join(", "))}</strong>.</p>
    <p>Recent sources include ${escapeHtml(sources.join(", "))}. Review the items below for compensation, maritime workforce, AI-in-HR, and logistics market signals that may affect Parumleo Orient's pay positioning.</p>`;
  document.getElementById("newsList").innerHTML = items
    .map(
      (item) => `<article class="news-item">
        <a href="${escapeAttr(item.link)}" target="_blank" rel="noreferrer">${escapeHtml(item.title)}</a>
        <p>${escapeHtml(item.source)} | ${item.date.toLocaleString()} | Topic: ${escapeHtml(item.topic)}</p>
      </article>`,
    )
    .join("");
}

function renderBars(id, rows, options) {
  const max = options.max || Math.max(...rows.map(options.widthValue), 1);
  document.getElementById(id).innerHTML = rows
    .map((item) => {
      const width = Math.max((options.widthValue(item) / max) * 100, 1);
      return `<div class="bar-row">
        <div class="bar-label" title="${escapeAttr(options.labelValue(item))}">${escapeHtml(options.labelValue(item))}</div>
        <div class="bar-track"><div class="bar-fill" style="width:${width}%"></div></div>
        <div class="bar-value">${options.valueFormatter(item)}</div>
      </div>`;
    })
    .join("");
}

function aggregate(rows, key, valueKey, countOnly = false) {
  const map = new Map();
  rows.forEach((row) => {
    const groupKey = row[key] || "Unspecified";
    if (!map.has(groupKey)) map.set(groupKey, { key: groupKey, count: 0, total: 0 });
    const item = map.get(groupKey);
    item.count += 1;
    item.total += countOnly ? 1 : Number(row[valueKey] || 0);
  });
  return [...map.values()].sort((a, b) => b.total - a.total);
}

function group(rows, key) {
  const map = new Map();
  rows.forEach((row) => {
    const groupKey = row[key] || "Unspecified";
    if (!map.has(groupKey)) map.set(groupKey, []);
    map.get(groupKey).push(row);
  });
  return [...map.entries()];
}

function statusBadge(status) {
  const style = status === "Within band" ? "good" : status.includes("Below") || status.includes("Low") ? "hot" : "warn";
  return `<span class="badge ${style}">${escapeHtml(status)}</span>`;
}

function sum(rows, key) {
  return rows.reduce((total, row) => total + Number(row[key] || 0), 0);
}

function average(rows, key) {
  if (!rows.length) return 0;
  return sum(rows, key) / rows.length;
}

function median(values) {
  const nums = values.filter((value) => Number.isFinite(value)).sort((a, b) => a - b);
  if (!nums.length) return 0;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
}

function slug(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

function clean(value) {
  const div = document.createElement("div");
  div.innerHTML = value;
  return div.textContent.replace(/\s+/g, " ").trim();
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function escapeAttr(value) {
  return escapeHtml(value).replaceAll("`", "&#096;");
}
