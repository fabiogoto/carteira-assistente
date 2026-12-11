import * as XLSX from "xlsx";
import "./style.css";

const STORAGE_KEY = "carteira-assistente-v1";
const HISTORY_KEY = `${STORAGE_KEY}-history`;
const DISTRIBUTIONS_KEY = `${STORAGE_KEY}-distributions`;
const app = document.querySelector("#app");
const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 6 });
let holdings = loadHoldings();
let distributions = loadDistributions();
let selectedFilter = "Todos";
let quoteStatus = "";
let editingId = null;

function loadHoldings() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveHoldings() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(holdings));
}

function loadDistributions() {
  try {
    const saved = JSON.parse(localStorage.getItem(DISTRIBUTIONS_KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function saveDistributions() {
  localStorage.setItem(DISTRIBUTIONS_KEY, JSON.stringify(distributions));
}

function esc(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

function money(value) {
  return Number.isFinite(Number(value)) ? currency.format(Number(value)) : "—";
}

function assetSymbolKey(value = "") {
  const normalized = String(value).trim().toUpperCase();
  return normalized.match(/^([A-Z0-9][A-Z0-9.^-]{1,15})\s*[-–—]/)?.[1] || normalized;
}

function normalizedType(value = "") {
  const type = String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (type.includes("fii")) return "FII";
  if (type.includes("crip") || type.includes("crypto")) return "Cripto";
  if (type.includes("tesouro") || type.includes("renda fixa")) return "Tesouro";
  if (type.includes("eua") || type.includes("usa")) return "Exterior";
  if (type.includes("bdr")) return "BDR";
  return "Ação";
}

function getMetrics() {
  const currentValue = holdings.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.price) || 0), 0);
  const knownCostHoldings = holdings.filter((item) => Number(item.cost) > 0);
  const pricedCost = knownCostHoldings.reduce((sum, item) => sum + (Number(item.quantity) || 0) * Number(item.cost), 0);
  const pricedCurrentValue = knownCostHoldings.reduce((sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.price) || 0), 0);
  const incomeTotal = distributions.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const hasCost = knownCostHoldings.length > 0;
  const marketGain = pricedCurrentValue - pricedCost;
  const gain = marketGain + incomeTotal;
  const gainPercent = pricedCost > 0 ? (gain / pricedCost) * 100 : null;
  return { currentValue, pricedCost, gain, gainPercent, hasCost, hasResult: hasCost || incomeTotal > 0, incomeTotal, marketGain };
}

function loadHistory() {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); } catch { return []; }
}

function historyLine() {
  const history = loadHistory().slice(-18);
  if (history.length < 2) return "";
  const values = history.map((item) => Number(item.value)).filter(Number.isFinite);
  if (values.length < 2) return "";
  const low = Math.min(...values);
  const span = Math.max(...values) - low || 1;
  return values.map((value, index) => `${index ? "L" : "M"}${(index / (values.length - 1)) * 320},${44 - ((value - low) / span) * 38}`).join(" ");
}

function incomePanel() {
  const panel = `<section class="panel income-panel" id="proventos"><div class="panel-heading"><div><h2>Proventos pagos</h2><p>Dividendos, JCP, rendimentos e juros creditados</p></div><span class="insight-symbol">${icon("trend")}</span></div>`;
  if (!distributions.length) return `${panel}<div class="income-empty"><p>Importe também o Excel de Movimentação da B3 para acompanhar os pagamentos.</p><button class="button button-secondary" data-import>${icon("upload")} Importar arquivos</button></div></section>`;

  const now = new Date();
  const currentYear = now.getFullYear();
  const totalReceived = distributions.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const yearReceived = distributions.filter((item) => item.date?.startsWith(`${currentYear}-`)).reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const monthTotals = new Map();
  for (const item of distributions) {
    const month = String(item.date || "").slice(0, 7);
    if (month) monthTotals.set(month, (monthTotals.get(month) || 0) + (Number(item.amount) || 0));
  }
  const months = Array.from({ length: 12 }, (_, index) => {
    const date = new Date(currentYear, now.getMonth() - 11 + index, 1);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    return { key, label: date.toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""), amount: monthTotals.get(key) || 0 };
  });
  const maxMonth = Math.max(...months.map((month) => month.amount), 1);
  const monthlyBars = months.map((month) => `<div class="income-bar" role="img" aria-label="${esc(month.label)}: ${money(month.amount)}"><div class="income-bar-track"><span style="height:${month.amount ? Math.max(4, (month.amount / maxMonth) * 100) : 0}%"></span></div><small>${esc(month.label)}</small></div>`).join("");
  const recentPayments = [...distributions].sort((a, b) => b.date.localeCompare(a.date) || b.amount - a.amount).slice(0, 8);
  const recentRows = recentPayments.map((item) => `<tr><td>${new Date(`${item.date}T12:00:00`).toLocaleDateString("pt-BR")}</td><td><strong>${esc(item.symbol)}</strong></td><td>${esc(item.kind)}</td><td class="income-amount">${money(item.amount)}</td></tr>`).join("");
  return `${panel}<div class="income-stats"><div><small>Total recebido</small><strong>${money(totalReceived)}</strong></div><div><small>Recebido em ${currentYear}</small><strong>${money(yearReceived)}</strong></div><div><small>Pagamentos importados</small><strong>${number.format(distributions.length)}</strong></div></div><div class="income-detail-grid"><section class="income-chart"><div class="income-subheading"><strong>Últimos 12 meses</strong><small>Por data de crédito</small></div><div class="income-bars">${monthlyBars}</div></section><section class="income-recent"><div class="income-subheading"><strong>Pagamentos recentes</strong><small>Até 8 lançamentos</small></div><div class="income-table-wrap"><table><thead><tr><th>Data</th><th>Ativo</th><th>Tipo</th><th>Valor</th></tr></thead><tbody>${recentRows}</tbody></table></div></section></div></section>`;
}

function icon(name) {
  const paths = {
    overview: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    wallet: '<path d="M20 8V5a2 2 0 0 0-2-2H5a3 3 0 0 0 0 6h15v10H5a3 3 0 0 1-3-3V6"/><path d="M20 12h-4a2 2 0 1 0 0 4h4"/><path d="M16 14h.01"/>',
    chart: '<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-5 5"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.6a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.6-1.4-2.4L7.3 15a8 8 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.6a8 8 0 0 1 1.7-1L11 7.3h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.6 1.4 2.4-1.4 1.1a8 8 0 0 1-.1 2Z"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5M12 3v12"/>',
    refresh: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.6 9a7 7 0 0 1 11.7-2L20 12M4 12l2.7 5a7 7 0 0 0 11.7-2"/>',
    arrow: '<path d="M7 17 17 7M7 7h10v10"/>',
    down: '<path d="m7 10 5 5 5-5"/>',
    more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    trend: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/>',
  };
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || ""}</svg>`;
}

function portfolioList() {
  const types = [...new Set(holdings.map((item) => normalizedType(item.type)))];
  const filters = ["Todos", ...types];
  const items = selectedFilter === "Todos" ? holdings : holdings.filter((item) => normalizedType(item.type) === selectedFilter);
  const incomeBySymbol = new Map();
  for (const payment of distributions) {
    const key = assetSymbolKey(payment.symbol || payment.name);
    incomeBySymbol.set(key, (incomeBySymbol.get(key) || 0) + (Number(payment.amount) || 0));
  }
  return `<div class="table-wrap"><table><thead><tr><th>Ativo</th><th>Classe</th><th>Quantidade</th><th>Preço médio</th><th>Preço atual</th><th>Valor de mercado</th><th>Resultado total</th><th></th></tr></thead><tbody>${items.map((item) => {
    const value = (Number(item.quantity) || 0) * (Number(item.price) || 0);
    const hasCost = Number(item.cost) > 0;
    const invested = (Number(item.quantity) || 0) * (Number(item.cost) || 0);
    const income = incomeBySymbol.get(assetSymbolKey(item.symbol || item.name)) || 0;
    const marketGain = hasCost ? value - invested : null;
    const gain = (marketGain ?? 0) + income;
    const hasResult = marketGain !== null || income > 0;
    const initials = esc((item.symbol || item.name || "A").slice(0, 2));
    const gainPercent = hasCost && invested && hasResult ? (gain / invested) * 100 : null;
    const purchaseDates = (item.purchaseDates?.length ? item.purchaseDates : item.date ? [item.date] : []).map((date) => new Date(`${date}T12:00:00`).toLocaleDateString("pt-BR"));
    const dateLabel = purchaseDates.length > 1 ? `${purchaseDates.length} compras · ${purchaseDates[0]} – ${purchaseDates.at(-1)}` : purchaseDates.length ? `Compra em ${purchaseDates[0]}` : item.name || "";
    const dateTitle = purchaseDates.length > 1 ? `Datas de compra: ${purchaseDates.join(", ")}` : dateLabel;
    const marketText = marketGain === null ? "Mercado sem custo" : `Mercado ${marketGain >= 0 ? "+" : "−"}${money(Math.abs(marketGain))}`;
    const incomeText = `Proventos +${money(income)}`;
    return `<tr><td><div class="asset-cell"><span class="asset-icon ${esc(normalizedType(item.type).toLowerCase())}">${initials}</span><span><strong>${esc(item.symbol || item.name)}</strong><small title="${esc(dateTitle)}">${esc(dateLabel)}</small></span></div></td><td><span class="type-pill">${esc(normalizedType(item.type))}</span></td><td>${number.format(Number(item.quantity) || 0)}</td><td>${hasCost ? money(item.cost) : '<span class="muted">Sem dado</span>'}</td><td>${Number(item.price) > 0 ? money(item.price) : '<span class="muted">Pendente</span>'}</td><td class="strong">${money(value)}</td><td>${!hasResult ? '<span class="muted">—</span>' : `<span class="${gain >= 0 ? "positive" : "negative"}">${gain >= 0 ? "+" : "−"}${money(Math.abs(gain))}</span>${gainPercent !== null ? `<small class="result-percent ${gain >= 0 ? "positive" : "negative"}">${gainPercent >= 0 ? "+" : ""}${gainPercent.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%</small>` : '<small class="result-breakdown">Rentabilidade indisponível</small>'}<small class="result-breakdown">${esc(marketText)} · ${esc(incomeText)}</small>`}</td><td><div class="row-actions"><button class="icon-button" data-edit="${esc(item.id)}" aria-label="Editar ${esc(item.symbol)}">${icon("edit")}</button><button class="icon-button row-remove" data-remove="${esc(item.id)}" aria-label="Remover ${esc(item.symbol)}">×</button></div></td></tr>`;
  }).join("")}</tbody></table>${items.length ? "" : `<div class="empty-inline"><div class="empty-mark">${icon("wallet")}</div><strong>Sua carteira começa aqui</strong><p>Importe a planilha ou adicione uma posição para visualizar o painel.</p><div class="empty-actions"><button class="button button-primary" data-import>${icon("upload")} Importar planilha</button><button class="button button-secondary" data-add>${icon("plus")} Adicionar ativo</button></div></div>`}</div><div class="table-footer"><span>Exibindo ${items.length} de ${holdings.length} ativos</span><button class="link-button" data-import>Importar planilha ${icon("arrow")}</button></div>`;
}

function allocation() {
  if (!holdings.length) return `<div class="empty-chart"><span class="chart-ring">${icon("chart")}</span><p>A alocação aparecerá quando você adicionar ativos.</p></div>`;
  const totals = {};
  holdings.forEach((item) => { const key = normalizedType(item.type); totals[key] = (totals[key] || 0) + (Number(item.quantity) || 0) * (Number(item.price) || 0); });
  const sum = Object.values(totals).reduce((a, b) => a + b, 0) || 1;
  const colors = ["#4263eb", "#27a58b", "#d99b40", "#9c77d4", "#e27361", "#6d879b"];
  let offset = 0;
  const segments = Object.entries(totals).map(([label, value], index) => {
    const portion = (value / sum) * 100;
    const segment = `<circle cx="60" cy="60" r="46" fill="none" stroke="${colors[index % colors.length]}" stroke-width="11" stroke-dasharray="${portion} ${100 - portion}" stroke-dashoffset="${-offset}" pathLength="100"/>`;
    offset += portion;
    return segment;
  }).join("");
  return `<div class="allocation-body"><div class="donut"><svg viewBox="0 0 120 120" role="img" aria-label="Gráfico de distribuição da carteira">${segments}<circle cx="60" cy="60" r="35" fill="#fff"/><text x="60" y="56" text-anchor="middle">${holdings.length}</text><text x="60" y="70" text-anchor="middle">ativos</text></svg></div><div class="legend">${Object.entries(totals).map(([label, value], index) => `<div class="legend-row"><span class="legend-name"><i style="--legend:${colors[index % colors.length]}"></i>${esc(label)}</span><strong>${((value / sum) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%</strong></div>`).join("")}</div></div>`;
}

function render() {
  const metrics = getMetrics();
  const resultPct = metrics.gainPercent;
  const now = new Date();
  const greeting = now.getHours() < 12 ? "Bom dia" : now.getHours() < 18 ? "Boa tarde" : "Boa noite";
  const dateLabel = now.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" }).toLocaleUpperCase("pt-BR");
  const line = historyLine();
  const lastUpdated = localStorage.getItem(`${STORAGE_KEY}-updated`);
  app.innerHTML = `<div class="shell"><aside class="sidebar"><a class="brand" href="#" aria-label="Carteira início"><span class="brand-mark">${icon("chart")}</span><span>carteira<span class="brand-dot">.</span></span></a><div class="workspace-label">ESPAÇO PESSOAL</div><nav class="side-nav"><a class="nav-item active" href="#inicio">${icon("overview")}<span>Visão geral</span></a><a class="nav-item" href="#carteira">${icon("wallet")}<span>Meus ativos</span><span class="nav-count">${holdings.length}</span></a><a class="nav-item" href="#desempenho">${icon("chart")}<span>Desempenho</span></a><a class="nav-item" href="#proventos">${icon("trend")}<span>Proventos</span></a></nav><div class="sidebar-bottom"><div class="plan-card"><span class="plan-icon">✦</span><strong>Sua carteira,<br/>em um só lugar</strong><p>Uma visão clara para acompanhar suas decisões.</p><a href="#privacidade">Como funciona ${icon("arrow")}</a></div><button class="profile-button"><span class="avatar">F</span><span class="profile-copy"><strong>Minha carteira</strong><small>Espaço pessoal</small></span>${icon("down")}</button></div></aside><main class="main" id="inicio"><header class="topbar"><button class="mobile-brand"><span class="brand-mark">${icon("chart")}</span> carteira<span class="brand-dot">.</span></button><div class="breadcrumb"><span>Carteira</span>${icon("arrow")}<strong>Visão geral</strong></div><div class="top-actions"><span class="updated-label"><i class="live-dot"></i>${lastUpdated ? `Atualizado ${new Date(lastUpdated).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}` : "Seus dados neste dispositivo"}</span><button class="button button-secondary top-import" data-import>${icon("upload")}<span>Importar arquivos</span></button><button class="button button-primary" data-add>${icon("plus")}<span>Novo ativo</span></button></div></header><section class="content"><div class="page-heading"><div><p class="eyebrow">${esc(dateLabel)}</p><h1>${greeting}<span class="heading-period">.</span></h1><p class="subtitle">Acompanhe sua carteira e veja como seus investimentos estão evoluindo.</p></div><span class="period-label">Patrimônio consolidado</span></div><div class="metrics-grid"><article class="metric-card primary-metric"><div class="metric-top"><span>Patrimônio atual</span><span class="metric-icon">${icon("wallet")}</span></div><strong class="metric-value">${money(metrics.currentValue)}</strong><div class="metric-meta"><span class="metric-caption">${holdings.length} ${holdings.length === 1 ? "ativo acompanhado" : "ativos acompanhados"}</span></div>${line ? `<div class="metric-sparkline" aria-hidden="true"><svg viewBox="0 0 320 52" preserveAspectRatio="none"><path d="${line}"/></svg></div><span class="spark-note">Histórico deste dispositivo</span>` : `<div class="history-hint">${icon("trend")} <span>${holdings.length ? "Atualize os preços para iniciar o histórico" : "Importe sua carteira para começar"}</span></div>`}</article><article class="metric-card"><div class="metric-top"><span>Total investido</span><span class="metric-icon pale-blue">${icon("chart")}</span></div><strong class="metric-value">${metrics.hasCost ? money(metrics.pricedCost) : "—"}</strong><div class="metric-meta"><span class="metric-caption">${metrics.hasCost ? "Com base nos preços de compra informados" : "Adicione preço de compra para calcular"}</span></div><div class="metric-footnote">${icon("trend")} <span>Base de custo</span></div></article><article class="metric-card"><div class="metric-top"><span>Resultado acumulado</span><span class="metric-icon ${metrics.gain >= 0 ? "pale-green" : "pale-red"}">${icon("arrow")}</span></div><strong class="metric-value ${metrics.hasResult ? (metrics.gain >= 0 ? "positive" : "negative") : ""}">${metrics.hasResult ? `${metrics.gain >= 0 ? "+" : "−"}${money(Math.abs(metrics.gain))}` : "—"}</strong><div class="metric-meta">${metrics.gainPercent !== null ? `<span class="${metrics.gain >= 0 ? "positive" : "negative"}">${metrics.gain >= 0 ? "+" : ""}${resultPct.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%</span><span class="metric-caption">sobre o custo conhecido</span>` : metrics.incomeTotal > 0 ? `<span class="metric-caption">Proventos incluídos; custos insuficientes para calcular a rentabilidade</span>` : `<span class="metric-caption">Disponível após informar custos de compra</span>`}</div><div class="metric-footnote">${icon("trend")} <span>Valorização de mercado + proventos pagos</span></div></article></div><div class="section-heading" id="carteira"><div><div class="section-title-row"><h2>Meus ativos</h2><span class="count-badge">${holdings.length}</span></div><p>Posições e cotações da sua carteira</p></div><div class="section-actions"><button class="button button-secondary refresh-button" data-refresh>${icon("refresh")} Atualizar preços</button><button class="button button-primary add-small" data-add>${icon("plus")} Adicionar ativo</button></div></div>${quoteStatus ? `<div class="notice ${quoteStatus.includes("atualizadas") ? "notice-success" : ""}">${esc(quoteStatus)}</div>` : ""}<div class="filter-row">${["Todos", ...new Set(holdings.map((item) => normalizedType(item.type)))].map((type) => `<button class="filter-chip ${selectedFilter === type ? "selected" : ""}" data-filter="${esc(type)}">${esc(type)}${type === "Todos" ? ` <span>${holdings.length}</span>` : ""}</button>`).join("")}<button class="filter-more">Filtros ${icon("down")}</button></div><div class="panel holdings-panel">${portfolioList()}</div><div class="lower-grid"><section class="panel allocation-panel"><div class="panel-heading"><div><h2>Alocação por classe</h2><p>Distribuição do patrimônio atual</p></div><button class="icon-button" aria-label="Mais opções">${icon("more")}</button></div>${allocation()}</section><section class="panel insight-panel" id="desempenho"><div class="panel-heading"><div><h2>Desempenho</h2><p>Uma leitura transparente da sua carteira</p></div><span class="insight-symbol">${icon("trend")}</span></div><div class="insight-content"><div class="insight-line"><span>Posições com preço de compra</span><strong>${holdings.filter((item) => Number(item.cost) > 0).length} de ${holdings.length}</strong></div><div class="progress-track"><span style="width:${holdings.length ? (holdings.filter((item) => Number(item.cost) > 0).length / holdings.length) * 100 : 0}%"></span></div><p>O resultado geral soma a valorização das posições com custo conhecido aos proventos pagos importados. A rentabilidade percentual usa o custo conhecido; ativos sem histórico ficam fora da parcela de mercado.</p><div class="insight-divider"></div><div class="source-note"><span>${icon("settings")}</span><div><strong>Dados sob seu controle</strong><small>Carteira salva somente neste navegador.</small></div></div></div></section></div>${incomePanel()}<footer class="footer" id="privacidade"><span>Dados indicativos. Não constituem recomendação de investimento.</span><span>Privacidade por padrão <i>·</i> seus dados ficam no dispositivo</span></footer></section></main><input type="file" id="file-input" accept=".xlsx,.xls,.csv" multiple hidden/><dialog id="asset-dialog" class="asset-dialog"><form method="dialog" class="dialog-close-row"><button class="icon-button" aria-label="Fechar">×</button></form><div class="dialog-heading"><span class="dialog-badge">${icon("plus")}</span><p class="eyebrow">SUA CARTEIRA</p><h2>Adicionar posição</h2><p>Preencha os dados do ativo para acompanhar o valor e o desempenho.</p></div><form id="asset-form" class="asset-form"><label>Ativo ou ticker<input name="symbol" placeholder="Ex.: PETR4" required maxlength="20" /></label><label>Classe<select name="type"><option>Ação</option><option>FII</option><option>Exterior</option><option>Cripto</option><option>Tesouro</option><option>BDR</option></select></label><div class="form-two"><label>Quantidade<input name="quantity" type="number" min="0.000001" step="any" placeholder="0" required /></label><label>Preço atual (R$)<input name="price" type="number" min="0" step="any" placeholder="Opcional" /></label></div><div class="form-two"><label>Preço de compra (R$)<input name="cost" type="number" min="0" step="any" placeholder="Opcional" /></label><label>Data da compra<input name="date" type="date" /></label></div><div class="dialog-actions"><button type="button" class="button button-secondary" data-close>Cancelar</button><button class="button button-primary" type="submit">Salvar posição</button></div></form></dialog><div class="toast" role="status" aria-live="polite"></div></div>`;
  bindEvents();
}

function bindEvents() {
  document.querySelectorAll("[data-import]").forEach((button) => button.addEventListener("click", () => document.querySelector("#file-input").click()));
  document.querySelectorAll("[data-add]").forEach((button) => button.addEventListener("click", () => openAssetDialog()));
  document.querySelectorAll("[data-edit]").forEach((button) => button.addEventListener("click", () => openAssetDialog(button.dataset.edit)));
  document.querySelectorAll("[data-close]").forEach((button) => button.addEventListener("click", () => document.querySelector("#asset-dialog").close()));
  document.querySelectorAll("[data-filter]").forEach((button) => button.addEventListener("click", () => { selectedFilter = button.dataset.filter; render(); }));
  document.querySelectorAll("[data-remove]").forEach((button) => button.addEventListener("click", () => { holdings = holdings.filter((item) => item.id !== button.dataset.remove); saveHoldings(); render(); showToast("Ativo removido da carteira."); }));
  document.querySelector("#file-input").addEventListener("change", importFile);
  document.querySelector("#asset-form").addEventListener("submit", addAsset);
  document.querySelector("[data-refresh]").addEventListener("click", refreshQuotes);
}

function addAsset(event) {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const newHolding = {
    id: editingId || crypto.randomUUID(),
    symbol: String(data.get("symbol")).trim().toUpperCase(),
    name: String(data.get("symbol")).trim().toUpperCase(),
    type: data.get("type"),
    quantity: Number(data.get("quantity")),
    price: Number(data.get("price")) || 0,
    cost: Number(data.get("cost")) || 0,
    date: data.get("date") || "",
  };
  holdings = editingId ? holdings.map((item) => item.id === editingId ? newHolding : item) : [...holdings, newHolding];
  editingId = null;
  saveHoldings();
  render();
  showToast("Posição salva na carteira.");
}

function openAssetDialog(id = null) {
  editingId = id;
  const form = document.querySelector("#asset-form");
  form.reset();
  const item = holdings.find((holding) => holding.id === id);
  if (item) {
    form.elements.symbol.value = item.symbol || item.name || "";
    form.elements.type.value = normalizedType(item.type);
    form.elements.quantity.value = item.quantity ?? "";
    form.elements.price.value = item.price || "";
    form.elements.cost.value = item.cost || "";
    form.elements.date.value = item.date || "";
  }
  document.querySelector(".dialog-heading h2").textContent = item ? "Editar posição" : "Adicionar posição";
  document.querySelector("#asset-form button[type=submit]").textContent = item ? "Salvar alterações" : "Salvar posição";
  document.querySelector("#asset-dialog").showModal();
}

function headerKey(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function findColumn(headers, aliases) {
  const exact = headers.findIndex((header) => aliases.includes(header));
  return exact >= 0 ? exact : headers.findIndex((header) => aliases.some((alias) => header.includes(alias)));
}

function numberFromCell(value) {
  if (typeof value === "number") return value;
  let text = String(value ?? "").trim().replace(/[^\d,.-]/g, "");
  if (!text) return NaN;
  if (text.includes(",")) text = text.replace(/\./g, "").replace(",", ".");
  return Number(text);
}

function classifyB3Asset(symbol, label = "") {
  const normalized = headerKey(label);
  if (normalized.includes("fii")) return "FII";
  if (normalized.includes("bdr")) return "BDR";
  if (normalized.includes("etf")) return "Ação";
  if (/\d{2}$/.test(symbol) && !symbol.endsWith("31") && !symbol.endsWith("32")) return "FII";
  if (symbol.endsWith("31") || symbol.endsWith("32")) return "BDR";
  return "Ação";
}

function parseB3Transactions(workbook, { allowIncompleteHistory = false } = {}) {
  const dateAliases = ["data", "datadonegocio", "datadonegociacao", "dataoperacao", "datamovimento", "datadaliquidacao"];
  const symbolAliases = ["ticker", "ativo", "codigodenegociacao", "codigodoativo", "codigodeativo", "codigoativo", "nomeativo", "titulo"];
  const quantityAliases = ["quantidade", "qtd", "qtde", "quantidadeexecutada"];
  const operationAliases = ["operacao", "tipooperacao", "compraevenda", "natureza", "tipodetransacao", "tipodemovimentacao", "lado"];
  const priceAliases = ["precounitario", "preconegociado", "precoexecutado", "puoperacao", "valorunitario", "preco"];
  const valueAliases = ["valoroperacao", "valortotal", "financeiro", "valorliquido", "valor"];
  let recognizedReport = false;
  const transactions = [];

  for (const sheetName of workbook.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, defval: "", raw: true });
    const sheetIsNegotiation = headerKey(sheetName).includes("negociacao");
    for (let headerRow = 0; headerRow < Math.min(rows.length, 30); headerRow += 1) {
      const headers = (rows[headerRow] || []).map(headerKey);
      const dateIndex = findColumn(headers, dateAliases);
      const symbolIndex = findColumn(headers, symbolAliases);
      const quantityIndex = findColumn(headers, quantityAliases);
      let operationIndex = findColumn(headers, operationAliases);
      if (operationIndex < 0 && sheetIsNegotiation) operationIndex = findColumn(headers, ["tipo", "direcao"]);
      const priceIndex = findColumn(headers, priceAliases);
      const valueIndex = findColumn(headers, valueAliases);
      const assetTypeIndex = findColumn(headers, ["classe", "tipodeativo", "produto"]);

      if (dateIndex < 0 || symbolIndex < 0 || quantityIndex < 0 || operationIndex < 0 || (priceIndex < 0 && valueIndex < 0)) continue;
      recognizedReport = true;
      for (const row of rows.slice(headerRow + 1)) {
        const rawSymbol = String(row[symbolIndex] ?? "").trim().toUpperCase();
        const symbol = rawSymbol.split(/[\s–—]/)[0].replace(/\.SA$/, "");
        const rawOperation = headerKey(row[operationIndex]);
        const rawQuantity = numberFromCell(row[quantityIndex]);
        const quantity = Math.abs(rawQuantity);
        if (!symbol || !Number.isFinite(quantity) || quantity <= 0) continue;
        const side = rawOperation.includes("compra") || ["c", "buy", "compraavista"].includes(rawOperation)
          ? "buy"
          : rawOperation.includes("venda") || ["v", "sell", "vendaavista"].includes(rawOperation)
            ? "sell"
            : rawQuantity < 0 ? "sell" : "";
        if (!side) continue;
        const rawPrice = priceIndex >= 0 ? numberFromCell(row[priceIndex]) : NaN;
        const rawValue = valueIndex >= 0 ? Math.abs(numberFromCell(row[valueIndex])) : NaN;
        const unitPrice = Number.isFinite(rawPrice) && rawPrice > 0 ? rawPrice : Number.isFinite(rawValue) && rawValue > 0 ? rawValue / quantity : NaN;
        const date = formatDate(row[dateIndex]);
        if (!date || !Number.isFinite(unitPrice) || unitPrice <= 0 || !/^[A-Z0-9.\-^]{1,16}$/.test(symbol)) continue;
        transactions.push({ symbol, side, quantity, unitPrice, date, type: classifyB3Asset(symbol, row[assetTypeIndex]) });
      }
      break;
    }
  }

  if (!recognizedReport) return { recognized: false, holdings: [] };
  if (!transactions.length) return { recognized: true, holdings: [], error: "Encontrei um relatório de negociações, mas não consegui ler linhas com compra/venda, data, ativo, quantidade e preço." };

  transactions.sort((a, b) => a.date.localeCompare(b.date) || (a.side === b.side ? 0 : a.side === "buy" ? -1 : 1));
  const positions = new Map();
  for (const trade of transactions) {
    const key = trade.symbol;
    const position = positions.get(key) || { symbol: trade.symbol, name: trade.symbol, type: trade.type, quantity: 0, totalCost: 0, price: 0, date: "", purchaseDates: [], historyComplete: true };
    if (trade.side === "buy") {
      position.quantity += trade.quantity;
      if (position.historyComplete) {
        position.totalCost += trade.quantity * trade.unitPrice;
        position.purchaseDates.push(trade.date);
        if (!position.date) position.date = trade.date;
      }
    } else {
      if (trade.quantity > position.quantity + 1e-8) {
        if (!allowIncompleteHistory) return { recognized: true, holdings: [], error: `O relatório tem vendas anteriores às compras registradas. Selecione também o Excel de Posição da B3 para usar as quantidades atuais e evitar saldos incorretos.` };
        position.historyComplete = false;
        position.totalCost = 0;
        position.purchaseDates = [];
        position.date = "";
      }
      const averageCost = position.historyComplete && position.quantity > 0 ? position.totalCost / position.quantity : 0;
      position.quantity -= trade.quantity;
      if (position.historyComplete) position.totalCost -= averageCost * trade.quantity;
      if (position.quantity < 1e-8 && position.historyComplete) {
        position.quantity = 0;
        position.totalCost = 0;
        position.date = "";
        position.purchaseDates = [];
      }
    }
    positions.set(key, position);
  }

  const transactionPositions = [...positions.values()].map((position) => ({
    ...position,
    transactionCount: transactions.filter((trade) => trade.symbol === position.symbol).length,
    cost: position.historyComplete && position.quantity > 1e-8 ? position.totalCost / position.quantity : 0,
    purchaseDates: position.historyComplete ? [...new Set(position.purchaseDates)].sort() : [],
  }));
  const imported = transactionPositions.filter((position) => position.quantity > 1e-8).map((position) => ({ ...position, id: crypto.randomUUID(), totalCost: undefined }));
  return { recognized: true, holdings: imported, positions: transactionPositions, transactionCount: transactions.length };
}

function parseB3Position(workbook) {
  const positions = new Map();
  let recognized = false;
  for (const sheetName of workbook.SheetNames) {
    const sheetKey = headerKey(sheetName);
    if (sheetKey.includes("movimentacao")) continue;
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, defval: "", raw: true });
    for (let headerRow = 0; headerRow < Math.min(rows.length, 30); headerRow += 1) {
      const headers = (rows[headerRow] || []).map(headerKey);
      if (findColumn(headers, ["entradasaida"]) >= 0 && findColumn(headers, ["movimentacao"]) >= 0) continue;
      const productIndex = findColumn(headers, ["produto", "ativo", "nomeativo", "titulo"]);
      const symbolIndex = findColumn(headers, ["codigodenegociacao", "ticker", "symbol"]);
      const quantityIndex = findColumn(headers, ["quantidade"]);
      if (productIndex < 0 || quantityIndex < 0) continue;
      recognized = true;
      const closePriceIndex = findColumn(headers, ["precodefechamento", "precoatualizadomtm", "precoatualizadocurva", "precoatualizadofechamento"]);
      const currentValueIndex = findColumn(headers, ["valoratualizado", "valoratualizadomtm", "valoratualizadocurva", "valoratualizadofechamento", "valorbruto"]);
      const investedValueIndex = findColumn(headers, ["valoraplicado"]);
      for (const row of rows.slice(headerRow + 1)) {
        const product = String(row[productIndex] ?? "").trim();
        const rawSymbol = symbolIndex >= 0 ? String(row[symbolIndex] ?? "").trim().toUpperCase() : "";
        const quantity = numberFromCell(row[quantityIndex]);
        if (!product || !Number.isFinite(quantity) || quantity <= 0) continue;
        const symbol = rawSymbol || product;
        const type = sheetKey.includes("bdr") ? "BDR"
          : sheetKey.includes("tesouro") ? "Tesouro"
            : sheetKey.includes("rendafixa") ? "Renda Fixa"
              : classifyB3Asset(symbol, product);
        const unitPrice = closePriceIndex >= 0 ? numberFromCell(row[closePriceIndex]) : NaN;
        const totalValue = currentValueIndex >= 0 ? numberFromCell(row[currentValueIndex]) : NaN;
        const price = Number.isFinite(unitPrice) && unitPrice > 0 ? unitPrice
          : Number.isFinite(totalValue) && totalValue > 0 ? totalValue / quantity : 0;
        const investedValue = investedValueIndex >= 0 ? numberFromCell(row[investedValueIndex]) : NaN;
        const cost = sheetKey.includes("tesouro") && Number.isFinite(investedValue) && investedValue > 0 ? investedValue / quantity : 0;
        const key = symbol;
        const position = positions.get(key) || { symbol, name: product, type, quantity: 0, currentValue: 0, price: 0, cost: 0, date: "", purchaseDates: [] };
        position.quantity += quantity;
        position.currentValue += Number.isFinite(totalValue) && totalValue > 0 ? totalValue : quantity * price;
        if (cost > 0) position.cost = (position.cost * (position.quantity - quantity) + cost * quantity) / position.quantity;
        positions.set(key, position);
      }
      break;
    }
  }
  const imported = [...positions.values()].map((position) => ({
    ...position,
    id: crypto.randomUUID(),
    price: position.quantity > 0 ? position.currentValue / position.quantity : position.price,
    currentValue: undefined,
  }));
  return { recognized, holdings: imported };
}

function parseB3Income(workbook) {
  let recognized = false;
  const payments = [];
  const duplicateCounts = new Map();
  for (const sheetName of workbook.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, defval: "", raw: true });
    for (let headerRow = 0; headerRow < Math.min(rows.length, 30); headerRow += 1) {
      const headers = (rows[headerRow] || []).map(headerKey);
      const directionIndex = findColumn(headers, ["entradasaida"]);
      const dateIndex = findColumn(headers, ["data"]);
      const movementIndex = findColumn(headers, ["movimentacao"]);
      const productIndex = findColumn(headers, ["produto"]);
      const amountIndex = findColumn(headers, ["valordaoperacao", "valoroperacao"]);
      const institutionIndex = findColumn(headers, ["instituicao"]);
      if ([directionIndex, dateIndex, movementIndex, productIndex, amountIndex].some((index) => index < 0)) continue;
      recognized = true;
      for (const row of rows.slice(headerRow + 1)) {
        if (!headerKey(row[directionIndex]).includes("credito")) continue;
        const operation = headerKey(row[movementIndex]);
        let kind = "";
        if (operation === "dividendo") kind = "Dividendo";
        else if (operation === "jurossobrecapitalproprio") kind = "JCP";
        else if (operation === "rendimento" || operation.startsWith("rendimento")) kind = "Rendimento";
        else if (operation === "juros") kind = "Juros";
        if (!kind) continue;
        const amount = Math.abs(numberFromCell(row[amountIndex]));
        const date = formatDate(row[dateIndex]);
        const product = String(row[productIndex] ?? "").trim();
        if (!product || !date || !Number.isFinite(amount) || amount <= 0) continue;
        const code = product.match(/^([A-Z0-9][A-Z0-9.^-]{1,15})\s*[-–—]/)?.[1];
        const symbol = code || product;
        const institution = institutionIndex >= 0 ? String(row[institutionIndex] ?? "").trim() : "";
        const baseId = [date, symbol, kind, amount.toFixed(2), institution].join("|");
        const occurrence = duplicateCounts.get(baseId) || 0;
        duplicateCounts.set(baseId, occurrence + 1);
        const id = `${baseId}|${occurrence}`;
        payments.push({ id, date, symbol, name: product, kind, amount });
      }
      break;
    }
  }
  return { recognized, payments };
}

function combineB3Reports(positionReport, tradeReport) {
  const transactionPositions = new Map((tradeReport?.positions || []).map((position) => [position.symbol, position]));
  let reconciledCostCount = 0;
  const holdings = positionReport.holdings.map((position) => {
    const history = transactionPositions.get(position.symbol);
    const reconciled = history?.historyComplete
      && Math.abs(history.quantity - position.quantity) <= Math.max(0.01, position.quantity * 1e-6)
      && Number(history.cost) > 0;
    if (reconciled) reconciledCostCount += 1;
    return {
      ...position,
      cost: reconciled ? history.cost : position.cost,
      date: reconciled ? history.date : position.date,
      purchaseDates: reconciled ? history.purchaseDates : position.purchaseDates,
    };
  });
  return { holdings, reconciledCostCount, unknownCostCount: holdings.filter((position) => !(Number(position.cost) > 0)).length };
}

function parseSheetRows(rows) {
  if (!rows.length) return [];
  const headers = rows[0].map(headerKey);
  const find = (...aliases) => aliases.map((name) => headers.indexOf(name)).find((index) => index >= 0) ?? -1;
  const typeIndex = find("tipo", "classe", "classedoativo");
  const dateIndex = find("datacompra", "data", "purchasedate");
  const symbolIndex = find("titulo", "ativo", "ticker", "symbol");
  const quantityIndex = find("quantidade", "qtd", "quantity");
  const costIndex = find("valorcompra", "precocompra", "customedio", "precomedio");
  const priceIndex = find("valoratual", "precoatual", "cotacao", "price");
  if (symbolIndex < 0 || quantityIndex < 0) throw new Error("Não encontrei as colunas de ativo e quantidade. Confira se a planilha tem cabeçalhos na primeira linha.");
  return rows.slice(1).filter((row) => row[symbolIndex] && Number(row[quantityIndex]) > 0).map((row) => {
    const rawCost = Number(row[costIndex]) || 0;
    const rawPrice = Number(row[priceIndex]) || 0;
    return {
      id: crypto.randomUUID(),
      symbol: String(row[symbolIndex]).trim().toUpperCase(),
      name: String(row[symbolIndex]).trim(),
      type: normalizedType(row[typeIndex]),
      quantity: Number(row[quantityIndex]),
      cost: rawCost > 0 ? rawCost : 0,
      price: rawPrice > 0 ? rawPrice : 0,
      date: formatDate(row[dateIndex]),
    };
  });
}

function formatDate(value) {
  if (!value) return "";
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString().slice(0, 10);
  if (typeof value === "number" && value > 20000) {
    const parts = XLSX.SSF.parse_date_code(value);
    if (parts) return `${parts.y}-${String(parts.m).padStart(2, "0")}-${String(parts.d).padStart(2, "0")}`;
  }
  const text = String(value).trim();
  const brDate = text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
  if (brDate) return `${brDate[3]}-${String(brDate[2]).padStart(2, "0")}-${String(brDate[1]).padStart(2, "0")}`;
  const isoDate = text.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoDate) return isoDate[1];
  return "";
}

async function importFile(event) {
  const files = [...(event.target.files || [])];
  if (!files.length) return;
  try {
    if (files.length > 3) throw new Error("Selecione no máximo três arquivos da B3: Posição, Negociação e Movimentação.");
    const workbooks = await Promise.all(files.map(async (file) => XLSX.read(await file.arrayBuffer(), { cellDates: true })));
    const positionReports = workbooks.map(parseB3Position).filter((report) => report.recognized);
    const tradeReports = workbooks.map((workbook) => parseB3Transactions(workbook, { allowIncompleteHistory: positionReports.length > 0 })).filter((report) => report.recognized);
    const incomeReports = workbooks.map(parseB3Income).filter((report) => report.recognized);
    if (positionReports.length > 1 || tradeReports.length > 1 || incomeReports.length > 1) throw new Error("Selecione somente um arquivo de cada tipo da B3.");
    const positionReport = positionReports[0];
    const tradeReport = tradeReports[0];
    const incomeReport = incomeReports[0];
    const recognizedReportCount = positionReports.length + tradeReports.length + incomeReports.length;
    if (files.length > 1 && recognizedReportCount !== files.length) throw new Error("Selecione apenas arquivos B3 reconhecidos de Posição, Negociação ou Movimentação.");
    let imported = null;
    let message = "";
    const isB3PortfolioImport = Boolean(positionReport || tradeReport);

    if (positionReport && tradeReport) {
      if (tradeReport.error) throw new Error(tradeReport.error);
      const combined = combineB3Reports(positionReport, tradeReport);
      imported = combined.holdings;
      message = `Posição B3: ${imported.length} ativos; ${combined.reconciledCostCount} com custo conciliado e ${combined.unknownCostCount} sem histórico de custo suficiente.`;
    } else if (positionReport) {
      imported = positionReport.holdings;
      message = `Posição da B3 importada: ${imported.length} ativos.`;
    } else if (tradeReport) {
      if (tradeReport.error) throw new Error(tradeReport.error);
      imported = tradeReport.holdings;
      message = `${imported.length} posições importadas de ${tradeReport.transactionCount} negociações.`;
    } else if (incomeReport) {
      if (!incomeReport.payments.length) throw new Error("Não encontrei pagamentos de dividendos, JCP, rendimentos ou juros neste extrato.");
      message = "Extrato de Movimentação importado.";
    } else {
      if (files.length > 1) throw new Error("Para arquivos B3, selecione relatórios reconhecidos de Posição, Negociação ou Movimentação.");
      const workbook = workbooks[0];
      const sheetName = workbook.SheetNames.find((name) => headerKey(name) === "investimentos") || workbook.SheetNames[0];
      const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, defval: "", raw: true });
      imported = parseSheetRows(rows);
      if (!imported.length) throw new Error("Não encontrei posições com ativo e quantidade nesta planilha.");
      message = `${imported.length} ativos importados. A planilha foi lida localmente.`;
    }

    if (imported && !imported.length) throw new Error("O arquivo não contém posições atuais para importar.");
    if (isB3PortfolioImport && imported && holdings.length && !window.confirm(`Foram encontrados ${imported.length} ativos na B3. A confirmação substitui a carteira atual. Continuar?`)) return;
    if (imported && !isB3PortfolioImport) {
      const shouldReplace = holdings.length === 0 || window.confirm(`Foram encontrados ${imported.length} ativos. OK substitui a carteira atual; Cancelar adiciona à carteira existente.`);
      holdings = shouldReplace ? imported : [...holdings, ...imported];
    } else if (imported) {
      holdings = imported;
    }
    if (imported) {
      saveHoldings();
      selectedFilter = "Todos";
    }
    if (incomeReport) {
      const byId = new Map(distributions.map((payment) => [payment.id, payment]));
      let added = 0;
      for (const payment of incomeReport.payments) {
        if (!byId.has(payment.id)) added += 1;
        byId.set(payment.id, payment);
      }
      distributions = [...byId.values()].sort((a, b) => a.date.localeCompare(b.date));
      saveDistributions();
      message += ` ${added} novos proventos adicionados; ${distributions.length} no histórico.`;
    }
    render();
    showToast(message.trim());
  } catch (error) {
    showToast(error.message || "Não foi possível ler essa planilha.", true);
  } finally {
    event.target.value = "";
  }
}
async function refreshQuotes() {
  const candidates = holdings.filter((item) => ["Ação", "FII", "BDR"].includes(normalizedType(item.type)) && /^[A-Z0-9.\-^]{1,16}$/.test(item.symbol.replace(/^BVMF:/, "")));
  if (!candidates.length) {
    quoteStatus = "Ainda não há ações ou FIIs brasileiros para atualizar automaticamente. Preços de outros mercados podem ser preenchidos manualmente.";
    render();
    return;
  }
  quoteStatus = "Buscando cotações da B3…";
  render();
  try {
    const tickers = [...new Set(candidates.map((item) => item.symbol.replace(/^BVMF:/, "")))];
    const response = await fetch(`/.netlify/functions/quotes?tickers=${encodeURIComponent(tickers.join(","))}`);
    const payload = await response.json();
    if (!response.ok) throw new Error(payload.error || "Falha na consulta.");
    const quotes = new Map((payload.results || []).map((quote) => [quote.symbol.toUpperCase(), quote]));
    let changed = 0;
    holdings = holdings.map((item) => {
      const quote = quotes.get(item.symbol.replace(/^BVMF:/, "").toUpperCase());
      if (!quote || quote.currency !== "BRL") return item;
      changed += 1;
      return { ...item, price: quote.price, quoteUpdatedAt: quote.updatedAt };
    });
    saveHoldings();
    if (changed > 0) {
      const history = loadHistory();
      history.push({ at: new Date().toISOString(), value: getMetrics().currentValue });
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(-90)));
    }
    localStorage.setItem(`${STORAGE_KEY}-updated`, new Date().toISOString());
    quoteStatus = changed ? `${changed} cotações atualizadas. Outros ativos podem precisar de preço manual.` : "A provedora não retornou cotações para os ativos selecionados. Confira os tickers ou atualize os preços manualmente.";
  } catch (error) {
    quoteStatus = error.message || "Não foi possível atualizar os preços agora.";
  }
  render();
}

function showToast(message, isError = false) {
  const toast = document.querySelector(".toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.toggle("error", isError);
  toast.classList.add("show");
  window.setTimeout(() => toast.classList.remove("show"), 3400);
}

render();
