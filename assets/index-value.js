// 지수 밸류 — data/index_valuation.json (collector/export_index_valuation.py, 2026-12-19)
// 탭(코스피 / 코스닥): 요약 카드 → PBR·지수 차트(기간 평균선) → 최근 30거래일 표
let ivChart = null;

async function ivLoad() {
    const body = document.getElementById("iv-body");
    let data;
    try {
        const res = await fetch("data/index_valuation.json?t=" + Date.now());
        data = await res.json();
    } catch (e) {
        body.innerHTML = '<p class="placeholder">데이터를 불러오지 못했습니다.</p>';
        return;
    }
    const genEl = document.getElementById("iv-generated-at");
    if (genEl) genEl.textContent = data.generated_at ? `기준: ${data.generated_at}` : "";

    const series = data.series || {};
    const keys = ["KOSPI", "KOSDAQ"];
    const labels = { KOSPI: "코스피", KOSDAQ: "코스닥" };
    let cur = "KOSPI";
    try { const saved = localStorage.getItem("ivTab"); if (keys.includes(saved)) cur = saved; } catch (e) {}

    const tabs = document.getElementById("iv-tabs");
    tabs.innerHTML = keys.map(k => `<button data-key="${k}">${labels[k]} PBR</button>`).join("");
    const show = k => {
        tabs.querySelectorAll("button").forEach(b => b.classList.toggle("active", b.dataset.key === k));
        try {
            const s = series[k];
            if (s && s.dates && s.dates.length) ivRender(body, s, labels[k]);
            else body.innerHTML = '<p class="placeholder">데이터가 없습니다.</p>';
        } catch (e) {
            body.innerHTML = '<p class="placeholder">화면을 그리지 못했습니다. 새로고침 해 주세요.</p>';
            console.error(e);
        }
        try { localStorage.setItem("ivTab", k); } catch (e) {}
    };
    tabs.onclick = ev => { const k = ev.target.dataset && ev.target.dataset.key; if (k) show(k); };
    show(cur);
    window.addEventListener("resize", () => ivChart && ivChart.resize());
}

function ivRender(body, s, label) {
    const n = s.dates.length, L = n - 1;
    const p = s.pbr;
    const avg = p.reduce((a, b) => a + b, 0) / n;
    const sd = Math.sqrt(p.reduce((a, b) => a + (b - avg) ** 2, 0) / n);
    let iMin = 0, iMax = 0;
    p.forEach((v, i) => { if (v < p[iMin]) iMin = i; if (v > p[iMax]) iMax = i; });
    const pct = n > 1 ? p.filter(v => v < p[L]).length / (n - 1) * 100 : null;
    const book = s.close.map((c, i) => c != null && p[i] ? c / p[i] : null);   // PBR 1배 지수
    const d = x => x.slice(2).replace(/-/g, "/");
    const chg = (a, b) => a != null && b ? (a / b - 1) * 100 : null;
    const at = k => (L - k >= 0 ? p[L - k] : null);
    const heat = pct != null && pct <= 20 ? "cool" : pct != null && pct >= 80 ? "hot" : "";

    body.innerHTML = `
        <div class="id-latest"><span class="d">${d(s.dates[L])}</span>
            <span>${label} <b>${ivNum(s.close[L])}</b></span>
            <span>시가총액 ${ivNum(s.cap[L])}조 · 커버율 ${s.coverage[L]}%</span></div>
        <div class="op-cards">
            ${ivCard("PBR", p[L].toFixed(2) + "배", `1주 전 ${ivFix(at(5))} · 1달 전 ${ivFix(at(21))}`, heat)}
            ${ivCard("기간 백분위", pct == null ? "-" : pct.toFixed(0) + "%", "0% = 기간 최저")}
            ${ivCard("기간 평균", avg.toFixed(2) + "배", `±1σ ${(avg - sd).toFixed(2)} ~ ${(avg + sd).toFixed(2)}`)}
            ${ivCard("기간 최저", p[iMin].toFixed(2) + "배", d(s.dates[iMin]))}
            ${ivCard("기간 최고", p[iMax].toFixed(2) + "배", d(s.dates[iMax]))}
            ${ivCard("PBR 1배 지수", ivNum(book[L], 0), `현재 지수 대비 ${ivSigned(chg(book[L], s.close[L]))}`)}
        </div>
        <div class="op-chart" id="iv-chart"></div>
        <div class="id-wrap">
            <table class="id-table">
                <thead><tr>
                    <th>날짜</th><th>${label}</th><th>등락</th><th class="sep">PBR</th><th>PBR 1배<br>지수</th><th class="sep">시가총액<br>(조)</th><th>커버율</th><th>종목 수</th>
                </tr></thead>
                <tbody>
                    ${Array.from({ length: Math.min(30, n) }, (_, k) => L - k).map(i => {
                        const r = i > 0 ? chg(s.close[i], s.close[i - 1]) : null;
                        return `
                    <tr>
                        <td>${d(s.dates[i])}</td>
                        <td>${ivNum(s.close[i])}</td>
                        <td class="${r > 0 ? "up" : r < 0 ? "down" : ""}">${ivSigned(r)}</td>
                        <td class="sep b">${p[i].toFixed(2)}</td>
                        <td>${ivNum(book[i], 0)}</td>
                        <td class="sep">${ivNum(s.cap[i])}</td>
                        <td>${s.coverage[i]}%</td>
                        <td>${s.n[i]}</td>
                    </tr>`; }).join("")}
                </tbody>
            </table>
        </div>`;

    if (ivChart) ivChart.dispose();
    ivChart = echarts.init(document.getElementById("iv-chart"));
    const narrow = window.innerWidth < 700;
    const flat = v => s.dates.map(() => +v.toFixed(3));
    ivChart.setOption({
        animation: false,
        tooltip: { trigger: "axis", axisPointer: { type: "cross" },
            valueFormatter: v => v == null ? "-" : (Math.abs(v) < 20 ? v.toFixed(2) : Math.round(v).toLocaleString()) },
        legend: { top: 0, textStyle: { fontSize: narrow ? 10 : 12 } },
        grid: { left: 48, right: 60, top: 36, bottom: 30 },
        xAxis: { type: "category", data: s.dates, axisLabel: { fontSize: 10 } },
        yAxis: [
            { type: "value", name: "PBR", scale: true, nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10, formatter: v => v.toFixed(2) } },
            { type: "value", name: label, scale: true, position: "right", splitLine: { show: false }, nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 } },
        ],
        dataZoom: [{ type: "inside" }],
        series: [
            { name: "PBR", type: "line", data: p, symbol: "none", lineStyle: { width: 2, color: "#B4342A" }, itemStyle: { color: "#B4342A" } },
            { name: "기간 평균", type: "line", data: flat(avg), symbol: "none", lineStyle: { width: 1, type: "dashed", color: "#888" }, itemStyle: { color: "#888" } },
            { name: "−1σ", type: "line", data: flat(avg - sd), symbol: "none", lineStyle: { width: 1, type: "dotted", color: "#2E86C1" }, itemStyle: { color: "#2E86C1" } },
            { name: "+1σ", type: "line", data: flat(avg + sd), symbol: "none", lineStyle: { width: 1, type: "dotted", color: "#E8A33D" }, itemStyle: { color: "#E8A33D" } },
            { name: label, type: "line", yAxisIndex: 1, data: s.close, symbol: "none", lineStyle: { width: 1.4, color: "#14315C" }, itemStyle: { color: "#14315C" } },
            { name: "PBR 1배 지수", type: "line", yAxisIndex: 1, data: book.map(v => v == null ? null : Math.round(v)), symbol: "none", lineStyle: { width: 1.2, type: "dashed", color: "#7A8BA6" }, itemStyle: { color: "#7A8BA6" } },
        ],
    });
}

function ivCard(l, v, sub, cls) {
    return `<div class="op-card ${cls || ""}"><div class="l">${l}</div><div class="v">${v}</div>${sub ? `<div class="s">${sub}</div>` : ""}</div>`;
}
function ivFix(v) { return v == null ? "-" : v.toFixed(2); }
function ivNum(v, digits = 2) { return v == null ? "-" : v.toLocaleString(undefined, { maximumFractionDigits: digits }); }
function ivSigned(v) { return v == null ? "-" : `${v > 0 ? "+" : ""}${v.toFixed(2)}%`; }

const ivScrollTopBtn = document.getElementById("scroll-top-btn");
if (ivScrollTopBtn) {
    ivScrollTopBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    window.addEventListener("scroll", () => ivScrollTopBtn.classList.toggle("visible", window.scrollY > 400));
}

ivLoad();
