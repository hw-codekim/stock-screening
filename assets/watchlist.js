// 종목서칭 → 관심종목 (data/watchlist.json, collector/export_watchlist.py)
// 2026-12-19 교체: 매수 후보 풀 후보1·후보2 표(1일·3일·1주·1M·6M·YTD) + 아래 3개월 차트(50·150일선, 거래량)
let wlData = null, wlObs = null;
const WL_COLS = [["d1", "1일"], ["d3", "3일"], ["w1", "1주"], ["m1", "1M"], ["m6", "6M"], ["ytd", "YTD"]];

async function wlLoad() {
    try { wlData = await (await fetch("data/watchlist.json?t=" + Date.now())).json(); }
    catch (e) { document.getElementById("wl-tables").innerHTML = '<p class="placeholder">데이터를 불러오지 못했습니다.</p>'; return; }
    document.getElementById("wl-generated-at").textContent = `${wlData.asof || "-"} 종가 · 갱신 ${wlData.generated_at}`;
    wlRender();
}

const wlPct = v => v == null ? "-" : `${v > 0 ? "+" : ""}${v.toFixed(1)}%`;
const wlCls = v => v == null ? "" : v > 0 ? "up" : v < 0 ? "down" : "";
const wlCap = c => c ? (c >= 10000 ? `${(c / 10000).toFixed(c >= 100000 ? 0 : 1)}조` : `${Math.round(c).toLocaleString()}억`) : "-";

// 수급 (2026-12-19): 최근 5일 외국인·기관 순매수(억), 의미 있게 들어온 종목은 배지
const wlFlowCell = (v, sig, cap) => v == null ? "<td>-</td>" :
    `<td class="${sig ? "wl-sig" : wlCls(v)}" title="시총 대비 ${cap ?? "-"}%">${v > 0 ? "+" : ""}${v.toLocaleString()}억${sig ? " ✔" : ""}</td>`;
const wlBadges = it => (it.fsig ? '<span class="wl-badge f">외국인 유입</span>' : "") + (it.isig ? '<span class="wl-badge i">기관 유입</span>' : "");

function wlTable(t) {
    const nf = t.items.filter(it => it.fsig || it.isig).length;
    const head = `<h2 class="dp-h">⭐ ${t.title} <span>${t.desc} · ${t.items.length}종목${nf ? ` · 최근 5일 수급 유입 ${nf}종목` : ""}</span></h2>`;
    if (!t.items.length) return head + '<p class="placeholder">아직 종목이 없습니다.</p>';
    const rows = t.items.map((it, i) => `<tr><td class="n">${i + 1}</td>
        <td><a href="stock-search.html#${it.code}" class="wl-name">${it.name}</a> <span class="wl-code">${it.code}</span>${wlBadges(it)}</td>
        <td class="sec">${it.sm}</td><td>${wlCap(it.cap)}</td><td class="b">${it.close.toLocaleString()}</td>
        ${WL_COLS.map(([k]) => `<td class="${wlCls(it[k])}">${wlPct(it[k])}</td>`).join("")}
        ${wlFlowCell(it.f5, it.fsig, it.fcap)}${wlFlowCell(it.i5, it.isig, it.icap)}
        <td><a href="#wl-c-${it.code}" class="wl-jump">차트</a></td></tr>`).join("");
    return head + `<div class="dp-wrap"><table class="dp-table wl-table"><thead><tr><th></th><th>종목</th><th>업종</th><th>시총</th><th>종가</th>
        ${WL_COLS.map(([, l]) => `<th>${l}</th>`).join("")}<th>외국인 5일</th><th>기관 5일</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function wlRender() {
    document.getElementById("wl-tables").innerHTML = wlData.tiers.map(wlTable).join("");
    if (wlObs) wlObs.disconnect();
    const items = wlData.tiers.flatMap(t => t.items.map(it => ({ ...it, tier: t.title })));
    const byCode = Object.fromEntries(items.map(it => [it.code, it]));
    document.getElementById("wl-charts").innerHTML = items.length ? `<div class="kc-grid wl-grid">${items.map(it => `
        <div class="kc-card wl-card" id="wl-c-${it.code}">
            <div class="kc-card-label"><div class="kc-card-left"><span class="wl-tier">${it.tier}</span> <a href="stock-search.html#${it.code}" class="kc-card-name">${it.name}</a>${wlBadges(it)}</div>
            <span class="${wlCls(it.m1)}">1M ${wlPct(it.m1)}</span></div>
            <div class="wl-chart" data-code="${it.code}"></div></div>`).join("")}</div>` : "";
    const draw = el => { if (!el.dataset.done) { el.dataset.done = "1"; wlDraw(el, byCode[el.dataset.code]); } };
    wlObs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) draw(e.target); }), { rootMargin: "300px" });
    document.querySelectorAll(".wl-chart").forEach(el => wlObs.observe(el));
}

function wlDraw(el, it) {
    const c = it.chart, chart = echarts.init(el);
    const k = c.d.map((_, i) => [c.o[i], c.c[i], c.l[i], c.h[i]]);
    const vol = c.v.map((v, i) => ({ value: v, itemStyle: { color: c.c[i] >= c.o[i] ? "#E8A39C" : "#9DB5D9" } }));
    chart.setOption({
        animation: false,
        grid: [{ left: 48, right: 8, top: 8, height: "62%" }, { left: 48, right: 8, top: "76%", height: "16%" }],
        tooltip: { trigger: "axis", axisPointer: { type: "cross" }, textStyle: { fontSize: 11 } },
        xAxis: [{ type: "category", data: c.d, axisLabel: { fontSize: 9 }, boundaryGap: true },
                { type: "category", data: c.d, gridIndex: 1, axisLabel: { show: false }, axisTick: { show: false } }],
        yAxis: [{ scale: true, axisLabel: { fontSize: 9 }, splitLine: { lineStyle: { color: "#F0F3F8" } } },
                { gridIndex: 1, axisLabel: { show: false }, splitLine: { show: false } }],
        series: [
            { type: "candlestick", data: k, itemStyle: { color: "#D9534F", color0: "#3B6FB6", borderColor: "#D9534F", borderColor0: "#3B6FB6" } },
            { name: "50일선", type: "line", data: c.ma50, symbol: "none", lineStyle: { width: 1.3, color: "#F08C00" } },
            { name: "150일선", type: "line", data: c.ma150, symbol: "none", lineStyle: { width: 1.3, color: "#888" } },
            { name: "거래량", type: "bar", xAxisIndex: 1, yAxisIndex: 1, data: vol },
        ],
    });
    window.addEventListener("resize", () => chart.resize());
}

wlLoad();
