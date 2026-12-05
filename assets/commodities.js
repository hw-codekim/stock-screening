// ── 미국 산업 가격 지표 (FRED 월간, data/us_industry.json) ──
const usCharts = [];
const TREND_CLS = { "상승": "up", "하락": "down", "보합": "flat" };
const TREND_ICON = { "상승": "▲", "하락": "▼", "보합": "―" };

function fmtVal(v) {
    if (v == null) return "-";
    const a = Math.abs(v);
    if (a >= 1000) return v.toLocaleString("en-US", { maximumFractionDigits: 0 });
    if (a >= 10) return v.toFixed(1);
    return v.toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
}

function pctCls(p) {
    return p == null || p === 0 ? "flat" : p > 0 ? "up" : "down";
}

function pctText(p) {
    return p == null ? "-" : `${p > 0 ? "+" : ""}${p.toFixed(1)}%`;
}

function pctCell(p) {
    return `<td class="us-num ${pctCls(p)}">${pctText(p)}</td>`;
}

function trendBadge(t) {
    return `<span class="us-badge ${TREND_CLS[t]}">${TREND_ICON[t]} ${t}</span>`;
}

function renderUsSummary(d) {
    const rows = d.groups.map(g => {
        const head = `<tr class="us-grp"><td colspan="7">${g.category}</td></tr>`;
        const body = g.items.map(it => `
            <tr class="us-row" data-target="us-card-${it.key}">
                <td class="us-name">${it.label}<span class="us-unit">${it.unit}</span></td>
                <td>${it.date}</td>
                <td class="us-num">${fmtVal(it.last)}</td>
                ${pctCell(it.chg1m)}${pctCell(it.chg3m)}${pctCell(it.chg12m)}
                <td>${trendBadge(it.trend)}</td>
            </tr>`).join("");
        return head + body;
    }).join("");
    return `
        <div class="us-table-wrap">
        <table class="us-table">
            <thead><tr><th>지표</th><th>기준월</th><th>최근값</th><th>1개월</th><th>3개월</th><th>1년</th><th>방향</th></tr></thead>
            <tbody>${rows}</tbody>
        </table>
        </div>`;
}

// 관련 종목 상위 5 (지표 vs 매출·영업이익 분기 상관) — ETF 페이지 구성종목 표와 같은 형태
function rSpan(r) {
    if (r == null) return '-';
    const cls = r >= 0.6 ? "s3" : r >= 0.3 ? "s2" : r <= -0.3 ? "n2" : "s1";
    return `<span class="us-r ${cls}">${r.toFixed(2)}</span>`;
}

function yoyShort(p) {
    if (p == null) return '<i class="flat">-</i>';
    const v = Math.abs(p) >= 100 ? Math.round(p) : p.toFixed(0);
    return `<b class="${pctCls(p)}">${p > 0 ? "+" : ""}${v}%</b>`;
}

function relatedHtml(it) {
    const rel = it.related || [];
    if (rel.length === 0) return '';
    const lastQ = rel.map(r => r.last_q).filter(Boolean).sort().pop() || "";
    // 열 6개 고정 폭(colgroup) + 머리글 두 줄 — 칸마다 값 하나만 넣어 줄이 어긋나지 않게
    const rows = rel.map(r => `
        <tr><td class="n" title="${r.name} (${r.code}) · ${r.n}개 분기"><a href="https://finance.naver.com/item/main.naver?code=${r.code}" target="_blank" rel="noopener">${r.name}</a></td>
            <td>${rSpan(r.r_rev)}</td><td>${rSpan(r.r_op)}</td>
            <td title="지표가 ${r.lag}분기 앞설 때 영업이익 r">${rSpan(r.r_lag)}<span class="lag">${r.lag ? `${r.lag}Q` : ""}</span></td>
            <td class="yoy">${yoyShort(r.rev_yoy)}</td><td class="yoy">${yoyShort(r.op_yoy)}</td></tr>`).join("");
    return `
        <div class="us-rel">
            <div class="us-rel-title">관련 종목 <span>시총 상위 ${rel.length} · 실적 상관(분기 전년 동기 대비, 2019~)</span></div>
            <table class="us-rel-table">
                <colgroup><col class="c-name"><col class="c-r"><col class="c-r"><col class="c-lag"><col class="c-yoy"><col class="c-yoy"></colgroup>
                <thead>
                    <tr><th rowspan="2">종목</th>
                        <th colspan="2" class="grp" title="지표 분기평균 YoY vs 같은 분기 실적 YoY">같은 분기 r</th>
                        <th rowspan="2" title="지표가 1~4분기 앞설 때 영업이익 r 이 가장 높은 값과 시차">선행<br>이익 r</th>
                        <th colspan="2" class="grp" title="최근 분기 전년 동기 대비">${lastQ} YoY</th></tr>
                    <tr><th>매출</th><th>이익</th><th>매출</th><th>이익</th></tr>
                </thead>
                <tbody>${rows}</tbody>
            </table>
        </div>`;
}

function renderUsCards(d) {
    return d.groups.map(g => `
        <div class="uc-sector">
            <div class="uc-sector-title">${g.category}</div>
            <div class="uc-grid">
                ${g.items.map(it => `
                <div class="uc-card" id="us-card-${it.key}">
                    <div class="us-card-head">
                        <div class="uc-card-label">${it.label}</div>
                        ${trendBadge(it.trend)}
                    </div>
                    <div class="us-card-sub">${it.note} · ${it.unit} · 최근 ${fmtVal(it.last)} (${it.date})
                        · 3개월 <b class="${pctCls(it.chg3m)}">${pctText(it.chg3m)}</b>
                        · 1년 <b class="${pctCls(it.chg12m)}">${pctText(it.chg12m)}</b></div>
                    <div class="us-chart" data-id="${it.id}"></div>
                    ${relatedHtml(it)}
                </div>`).join("")}
            </div>
        </div>`).join("");
}

function drawUsCharts(d) {
    const byId = {};
    d.groups.forEach(g => g.items.forEach(it => { byId[it.id] = it; }));
    document.querySelectorAll(".us-chart").forEach(el => {
        const it = byId[el.dataset.id];
        const color = it.trend === "상승" ? "#D32F2F" : it.trend === "하락" ? "#1565C0" : "#607D8B";
        const c = echarts.init(el);
        c.setOption({
            grid: { left: 52, right: 12, top: 10, bottom: 24 },
            tooltip: { trigger: "axis", valueFormatter: v => fmtVal(v) },
            xAxis: { type: "category", data: it.dates, axisLabel: { fontSize: 10, color: "#777" },
                     axisLine: { lineStyle: { color: "#ccc" } } },
            yAxis: { type: "value", scale: true, axisLabel: { fontSize: 10, color: "#777", formatter: v => fmtVal(v) },
                     splitLine: { lineStyle: { color: "#eee" } } },
            series: [{ type: "line", data: it.values, showSymbol: false, lineStyle: { width: 1.8, color },
                       itemStyle: { color }, areaStyle: { color, opacity: 0.06 } }],
        });
        usCharts.push(c);
    });
    window.addEventListener("resize", () => usCharts.forEach(c => c.resize()));
}

async function loadUsIndustry() {
    const box = document.getElementById("us-body");
    let d;
    try {
        const res = await fetch("data/us_industry.json", { cache: "no-cache" });
        d = await res.json();
    } catch (e) {
        box.innerHTML = '<p class="placeholder">미국 지표 데이터를 불러오지 못했습니다.</p>';
        return;
    }
    document.getElementById("us-updated").textContent = `갱신 ${d.updated}`;
    box.innerHTML = renderUsSummary(d) + renderUsCards(d);
    box.querySelectorAll(".us-row").forEach(tr => tr.addEventListener("click", () => {
        const el = document.getElementById(tr.dataset.target);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    }));
    if (window.echarts) drawUsCharts(d);
}

// ── 중국 원자재 (sunsirs 차트 이미지) ──
async function loadCommodities() {
    const body = document.getElementById("cm-body");
    let categories;
    try {
        const res = await fetch("data/commodities.json");
        categories = await res.json();
    } catch (e) {
        body.innerHTML = '<p class="placeholder">데이터를 불러오지 못했습니다.</p>';
        return;
    }

    if (!categories || categories.length === 0) {
        body.innerHTML = '<p class="placeholder">목록 등록 예정입니다.</p>';
        return;
    }

    body.innerHTML = categories.map(c => `
        <div class="uc-sector">
            <div class="uc-sector-title">${c.category}</div>
            <div class="uc-grid">
                ${c.items.map(it => `
                <div class="uc-card">
                    <div class="uc-card-label">${it.label}</div>
                    <img src="https://www.100ppi.com/graph/?w=550&h=332&c=p&id=${it.id}&state=Korean" loading="lazy" alt="${it.label}">
                </div>
                `).join("")}
            </div>
        </div>
    `).join("");
}

const scrollTopBtn = document.getElementById("scroll-top-btn");
scrollTopBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
window.addEventListener("scroll", () => {
    scrollTopBtn.classList.toggle("visible", window.scrollY > 400);
});

loadUsIndustry();
loadCommodities();
