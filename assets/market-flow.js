// 시장수급 (코스피·코스닥 투자자별 순매수) - data/market_flow.json (collector/export_market_flow.py)
let mfData = null, mfMk = "KOSPI", mfRange = 60, mfChart = null, mfOscRange = 250, mfOscChart = null;
const MF_DAYS = 10;
// 누적 그래프 계열: [열 이름, 색] - 고정 순서(시장을 바꿔도 같은 주체는 같은 색)
const MF_SERIES = [["외국인", "#257de0"], ["개인", "#f47230"], ["연기금", "#00b894"], ["투신", "#f2a600"], ["사모", "#ee7fac"]];

async function mfLoad() {
    try {
        mfData = await (await fetch("data/market_flow.json")).json();
    } catch (e) {
        document.getElementById("mf-table").innerHTML = '<p class="placeholder">데이터를 불러오지 못했습니다.</p>';
        return;
    }
    document.getElementById("mf-generated-at").textContent = mfData.generated_at ? `기준: ${mfData.generated_at}` : "";
    const mk = document.getElementById("mf-mk");
    mk.innerHTML = [["KOSPI", "코스피"], ["KOSDAQ", "코스닥"]]
        .map(([k, l]) => `<button type="button" data-m="${k}">${l}</button>`).join("");
    mk.querySelectorAll("button").forEach(b => b.addEventListener("click", () => { mfMk = b.dataset.m; mfRender(); }));
    const rg = document.getElementById("mf-range");
    rg.innerHTML = [20, 60].map(n => `<button type="button" data-n="${n}">${n}일</button>`).join("");
    rg.querySelectorAll("button").forEach(b => b.addEventListener("click", () => { mfRange = +b.dataset.n; mfDrawChart(); }));
    const og = document.getElementById("mf-osc-range");
    og.innerHTML = [[125, "6개월"], [250, "1년"], [750, "3년"]].map(([n, l]) => `<button type="button" data-n="${n}">${l}</button>`).join("");
    og.querySelectorAll("button").forEach(b => b.addEventListener("click", () => { mfOscRange = +b.dataset.n; mfDrawOsc(); }));
    mfRender();
}

function mfMkName() { return mfMk === "KOSPI" ? "코스피" : "코스닥"; }

function mfDay(s) {
    const d = new Date(s + "T00:00:00");
    return `${s.slice(5).replace("-", "/")} (${"일월화수목금토"[d.getDay()]})`;
}

function mfRender() {
    document.querySelectorAll("#mf-mk button").forEach(b => b.classList.toggle("on", b.dataset.m === mfMk));
    const m = mfData.markets[mfMk];
    const rows = m.rows.slice(0, MF_DAYS);
    const cols = mfData.cols;
    // 셀 색 기준: 이 표(10일)에서 각 열 절대값 최대
    const maxAbs = cols.map((_, j) => Math.max(1, ...rows.map(r => Math.abs(r.v[j] || 0))));
    const sum = n => cols.map((_, j) => m.rows.slice(0, n).reduce((a, r) => a + (r.v[j] || 0), 0));
    const head = `<tr><th class="l">일자</th><th>${mfMkName()}</th><th>등락</th>${cols.map((c, j) =>
        `<th class="${j === 2 ? "mf-sep" : ""}">${c}</th>`).join("")}</tr>`;
    const body = rows.map((r, i) => {
        const today = i === 0 && m.prov;
        return `<tr class="${today ? "mf-prov" : i % 2 ? "alt" : ""}">
        <td class="l">${mfDay(r.d)}${today ? ' <span class="mf-tag">오늘(장중)</span>' : ""}</td>
        <td>${r.idx == null ? "-" : r.idx.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
        ${mfPct(r.chg)}
        ${r.v.map((v, j) => mfCell(v, maxAbs[j], j === 2)).join("")}</tr>`;
    }).join("");
    const foot = [5, 20].map(n => `<tr class="mf-sum"><td class="l">${n}일 합${m.prov ? " (오늘 포함)" : ""}</td><td></td><td></td>
        ${sum(n).map((v, j) => `<td class="${v > 0 ? "up" : v < 0 ? "down" : ""}${j === 2 ? " mf-sep" : ""}">${mfFmt(v)}</td>`).join("")}</tr>`).join("");
    document.getElementById("mf-title").textContent =
        `${mfMkName()} 투자자별 순매수 (억원) · 최근 ${rows.length}거래일${m.prov ? " · 맨 위는 오늘 장중 잠정치" : ""}`;
    document.getElementById("mf-table").innerHTML =
        `<div class="pf-table-wrap"><table class="pf-table mf-table"><thead>${head}</thead><tbody>${body}${foot}</tbody></table></div>`;
    mfDrawChart();
    mfDrawOsc();
}

// 외국인+기관 수급 오실레이터 (2026-12-03) - 왼쪽 축 0~100, 오른쪽 축 지수
function mfDrawOsc() {
    document.querySelectorAll("#mf-osc-range button").forEach(b => b.classList.toggle("on", +b.dataset.n === mfOscRange));
    const o = mfData.markets[mfMk].osc;
    const el = document.getElementById("mf-osc");
    if (!o) { el.innerHTML = '<p class="placeholder">데이터가 없습니다.</p>'; return; }
    const n = Math.min(mfOscRange, o.d.length), sl = a => a.slice(-n);
    const d = sl(o.d), fi = sl(o.fi), last = fi[fi.length - 1];
    const zone = last == null ? "" : last >= 80 ? " (강한 매수)" : last <= 20 ? " (강한 매도)" : "";
    document.getElementById("mf-osc-title").textContent =
        `${mfMkName()} 외국인+기관 수급 오실레이터 · ${d[d.length - 1].slice(5).replace("-", "/")} ${last ?? "-"}${zone}`;
    if (!mfOscChart) {
        mfOscChart = echarts.init(el);
        window.addEventListener("resize", () => mfOscChart.resize());
    }
    const line = (name, data, color, extra) => ({ name, type: "line", data, showSymbol: false, connectNulls: false,
        lineStyle: { width: 1.6, color, ...(extra || {}) }, itemStyle: { color } });
    mfOscChart.setOption({
        animation: false,
        grid: { left: 40, right: 64, top: 36, bottom: 30 },
        legend: { top: 0, left: 0, itemWidth: 14, itemHeight: 3, textStyle: { color: "#4B5563", fontSize: 12 },
                  selected: { "외국인": false, "기관": false } },
        tooltip: { trigger: "axis", axisPointer: { type: "line" },
                   valueFormatter: v => v == null ? "-" : v.toLocaleString() },
        xAxis: { type: "category", data: d, boundaryGap: false, axisLine: { lineStyle: { color: "#D7E0EC" } },
                 axisLabel: { color: "#6B7280", fontSize: 11, formatter: v => v.slice(2, 7).replace("-", "/") }, axisTick: { show: false } },
        yAxis: [
            { type: "value", min: 0, max: 100, interval: 20, axisLabel: { color: "#6B7280", fontSize: 11 },
              splitLine: { lineStyle: { color: "#EEF2F7" } } },
            { type: "value", scale: true, position: "right", axisLabel: { color: "#6B7280", fontSize: 11, formatter: v => v.toLocaleString() },
              splitLine: { show: false } },
        ],
        series: [
            { ...line("외국인+기관", fi, "#D9534F", { width: 2 }),
              markArea: { silent: true, data: [[{ yAxis: 80, itemStyle: { color: "rgba(217,83,79,0.08)" } }, { yAxis: 100 }],
                                               [{ yAxis: 0, itemStyle: { color: "rgba(31,111,168,0.08)" } }, { yAxis: 20 }]] },
              markLine: { silent: true, symbol: "none", label: { show: false }, lineStyle: { color: "#C5CCD6", type: "dashed", width: 1 },
                          data: [{ yAxis: 20 }, { yAxis: 50 }, { yAxis: 80 }] } },
            line("외국인", sl(o.f), "#257de0", { width: 1.2, type: "dashed" }),
            line("기관", sl(o.i), "#E8A33D", { width: 1.2, type: "dashed" }),
            { ...line(mfMkName(), sl(o.idx), "#14151A", { width: 1.4 }), yAxisIndex: 1 },
        ],
    }, true);
}

function mfFmt(v) {
    if (v == null) return "-";
    return (v > 0 ? "+" : "") + Math.round(v).toLocaleString();
}

function mfCell(v, max, sep) {
    if (v == null) return `<td class="na${sep ? " mf-sep" : ""}">-</td>`;
    const a = Math.min(1, Math.abs(v) / max) * 0.32;   // 진하기: 이 열 10일 중 최대 대비
    const bg = v > 0 ? `rgba(228,73,72,${a.toFixed(3)})` : v < 0 ? `rgba(42,120,214,${a.toFixed(3)})` : "transparent";
    return `<td class="${sep ? "mf-sep" : ""}" style="background:${bg}">${mfFmt(v)}</td>`;
}

function mfPct(v) {
    if (v == null) return '<td class="na">-</td>';
    return `<td class="${v > 0 ? "up" : v < 0 ? "down" : ""}">${v > 0 ? "+" : ""}${v.toFixed(2)}%</td>`;
}

// 누적 순매수 선 그래프 (하나의 축, 억원)
function mfDrawChart() {
    document.querySelectorAll("#mf-range button").forEach(b => b.classList.toggle("on", +b.dataset.n === mfRange));
    const m = mfData.markets[mfMk];
    const rows = m.rows.slice(0, mfRange).reverse();   // 오래된 날짜부터
    const dates = rows.map((r, i) => (i === rows.length - 1 && m.prov) ? r.d.slice(5) + " 장중" : r.d.slice(5));
    const series = MF_SERIES.map(([name, color]) => {
        const j = mfData.cols.indexOf(name);
        let acc = 0;
        const data = rows.map(r => { acc += r.v[j] || 0; return Math.round(acc); });
        return {
            name, type: "line", data, showSymbol: false, symbolSize: 8, lineStyle: { width: 2, color }, itemStyle: { color },
            endLabel: { show: true, formatter: p => `${name} ${p.value > 0 ? "+" : ""}${p.value.toLocaleString()}`, color: "#14151A", fontSize: 11 },
            emphasis: { focus: "series" },
        };
    });
    document.getElementById("mf-chart-title").textContent = `${mfMkName()} 최근 ${rows.length}거래일 누적 순매수 (억원)`;
    if (!mfChart) {
        mfChart = echarts.init(document.getElementById("mf-chart"));
        window.addEventListener("resize", () => mfChart.resize());
    }
    mfChart.setOption({
        animation: false,
        grid: { left: 64, right: 120, top: 36, bottom: 30 },
        legend: { top: 0, left: 0, itemWidth: 14, itemHeight: 3, textStyle: { color: "#4B5563", fontSize: 12 } },
        tooltip: {
            trigger: "axis", axisPointer: { type: "line" },
            valueFormatter: v => (v > 0 ? "+" : "") + v.toLocaleString() + "억",
        },
        xAxis: { type: "category", data: dates, boundaryGap: false, axisLine: { lineStyle: { color: "#D7E0EC" } },
                 axisLabel: { color: "#6B7280", fontSize: 11 }, axisTick: { show: false } },
        yAxis: { type: "value", axisLabel: { color: "#6B7280", fontSize: 11, formatter: v => v.toLocaleString() },
                 splitLine: { lineStyle: { color: "#EEF2F7" } } },
        series: series.map((s, i) => i === 0 ? { ...s, markLine: { silent: true, symbol: "none", label: { show: false },
                 lineStyle: { color: "#9CA3AF", type: "solid", width: 1 }, data: [{ yAxis: 0 }] } } : s),
    }, true);
}

const mfTopBtn = document.getElementById("scroll-top-btn");
if (mfTopBtn) {
    mfTopBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    window.addEventListener("scroll", () => mfTopBtn.classList.toggle("visible", window.scrollY > 400));
}

mfLoad();
