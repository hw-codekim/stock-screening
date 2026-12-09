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

// 관련 종목 입장의 좋고 나쁨 (12/09): sell 판매가 · cost 원가 · demand 수요 · mixed 혼재
const IMPACT_TXT = {
    sell:   { "상승": ["good", "판매가↑ 호재"], "하락": ["bad", "판매가↓ 부담"], "보합": ["neu", "판매가 보합"] },
    cost:   { "상승": ["bad", "원가↑ 부담"], "하락": ["good", "원가↓ 호재"], "보합": ["neu", "원가 보합"] },
    demand: { "상승": ["good", "수요↑ 호재"], "하락": ["bad", "수요↓ 부담"], "보합": ["neu", "수요 보합"] },
};

function impactBadge(it) {
    if (!it.impact) return '<span class="us-imp none">-</span>';
    if (it.impact === "mixed") return `<span class="us-imp neu" title="${it.impact_who}">영향 혼재</span>`;
    const [cls, txt] = IMPACT_TXT[it.impact][it.trend];
    return `<span class="us-imp ${cls}" title="관련 종목 입장: ${it.impact_who}">${txt}</span>`;
}

function dateText(it) {
    return it.daily ? `${it.date.slice(5).replace("-", "/")} <span class="us-tag">일별</span>` : it.date;
}

function renderUsSummary(d) {
    const rows = d.groups.map(g => {
        const head = `<tr class="us-grp"><td colspan="10">${g.category}</td></tr>`;
        const body = g.items.map(it => `
            <tr class="us-row" data-target="us-card-${it.key}">
                <td class="us-name">${it.label}<span class="us-unit">${it.unit}</span></td>
                <td>${dateText(it)}</td>
                <td class="us-num">${fmtVal(it.last)}</td>
                ${pctCell(it.chg1d)}${pctCell(it.chg1w)}${pctCell(it.chg1m)}${pctCell(it.chg3m)}${pctCell(it.chg12m)}
                <td>${trendBadge(it.trend)}</td>
                <td>${impactBadge(it)}</td>
            </tr>`).join("");
        return head + body;
    }).join("");
    return `
        <div class="us-table-wrap">
        <table class="us-table">
            <thead><tr><th>지표</th><th>기준</th><th>최근값</th><th>1일</th><th>1주</th><th>1개월</th><th>3개월</th><th>1년</th><th>방향</th><th title="관련 종목 입장에서 지금 방향이 좋은지 나쁜지">업종 영향</th></tr></thead>
            <tbody>${rows}</tbody>
        </table>
        </div>`;
}

// 관련 종목 (시총 큰 순 최대 5) — "지표가 이만큼 움직였으니 이 회사 다음 분기 실적은?" 을 읽는 표
// 종목마다 두 줄(매출·영업이익): 관계 r · 반영 시차 · 기울기(지표 +10% 일 때) · 다음 분기 추정
function rSpan(r) {
    if (r == null) return '-';
    const cls = r >= 0.6 ? "s3" : r >= 0.3 ? "s2" : r <= -0.3 ? "n2" : "s1";
    return `<span class="us-r ${cls}">${r.toFixed(2)}</span>`;
}

function signPct(v, digits = 0) {
    if (v == null) return '-';
    const a = Math.abs(v);
    const txt = a >= 100 ? (v > 0 ? "+100%↑" : "-100%↓") : `${v > 0 ? "+" : ""}${v.toFixed(digits)}%`;
    return `<b class="${pctCls(v)}">${txt}</b>`;
}

function lagText(l) { return l == null ? '-' : l === 0 ? '같은 분기' : `${l}분기 뒤`; }

function shortQ(q) { return q ? `${q.slice(2, 4)}.${q.slice(5)}Q` : ''; }   // 2026Q4 → 26.4Q

function estCell(m) {
    if (!m || m.dir === "na") return '<td class="est"><i class="flat">-</i></td>';
    if (m.dir === "weak") return '<td class="est"><i class="weak">관계 약함</i></td>';
    const icon = { up: "▲", down: "▼", flat: "―" }[m.dir];
    const cls = { up: "up", down: "down", flat: "flat" }[m.dir];
    const src = `지표 ${m.src_q}${m.src_months && m.src_months < 3 ? `(${m.src_months}개월)` : ""} YoY ${m.src_yoy > 0 ? "+" : ""}${m.src_yoy}%`;
    const tip = m.est != null ? `${src} × 기울기 → 약 ${m.est > 0 ? "+" : ""}${m.est}%` : `${src} (이익률이 낮아 크기는 생략)`;
    const amt = m.est != null ? ` ${signPct(m.est)}` : "";
    return `<td class="est" title="${tip}"><span class="${cls}">${icon}</span>${amt}</td>`;
}

function relatedHtml(it) {
    const rel = it.related || [];
    if (rel.length === 0) return '';
    const tq = rel.map(r => r.target_q).sort().pop();
    const row = (r, m, label, first) => `
        <tr class="${first ? "first" : "second"}">
            ${first ? `<td class="n" rowspan="2" title="${r.name} (${r.code}) · ${r.n}개 분기 · ${r.last_q} 실적 YoY 매출 ${r.last_rev_yoy ?? "-"}% / 이익 ${r.last_op_yoy ?? "-"}%"><a href="https://finance.naver.com/item/main.naver?code=${r.code}" target="_blank" rel="noopener">${r.name}</a></td>` : ""}
            <td class="k">${label}</td>
            <td>${rSpan(m.r)}</td>
            <td class="lag">${lagText(m.lag)}</td>
            <td class="sl">${m.sens10 == null ? '-' : signPct(m.sens10)}</td>
            ${estCell(m)}
        </tr>`;
    const rows = rel.map(r => row(r, r.rev, "매출", true) + row(r, r.op, "이익", false)).join("");
    return `
        <div class="us-rel">
            <div class="us-rel-title">관련 종목 실적 <span>시총 상위 ${rel.length} · 2019~ 분기 실적과의 관계 · 추정은 과거 관계 기준</span></div>
            <table class="us-rel-table us-rel-v2">
                <colgroup><col class="c-name"><col class="c-k"><col class="c-r"><col class="c-lag"><col class="c-sl"><col class="c-est"></colgroup>
                <thead><tr><th>종목</th><th></th>
                    <th title="지표 YoY 와 실적 YoY 의 상관(스피어만). 0.6↑ 강함, 0.3~0.6 보통, 0.3↓ 약함">관계 r</th>
                    <th title="지표 변화가 실적에 반영되는 시차(상관이 가장 높은 시차)">반영</th>
                    <th title="지표 YoY 가 +10% 일 때 실적 YoY 가 평균 몇 % 움직였나">기울기<br><small>지표+10%</small></th>
                    <th title="반영 시차에 맞는 지표 분기 YoY × 기울기 (r 0.3 미만은 '관계 약함')">${tq}<br><small>추정</small></th></tr></thead>
                <tbody>${rows}</tbody>
            </table>
        </div>`;
}

// 지표 분기 평균 YoY (실적 비교와 같은 기준) — 진행 중 분기는 있는 달만
function qStripHtml(it) {
    const q = it.q_yoy || [];
    if (q.length === 0) return '';
    return `<div class="us-qstrip"><span class="lbl">분기 평균 YoY</span>${q.map(x => `
        <span class="qc" title="${x.q}${x.months < 3 ? ` (${x.months}개월만 반영)` : ""}">${shortQ(x.q)}${x.months < 3 ? "*" : ""} ${signPct(x.yoy)}</span>`).join("")}</div>`;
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
                        <span class="us-badges">${trendBadge(it.trend)}${it.impact ? impactBadge(it) : ""}</span>
                    </div>
                    <div class="us-card-sub">${it.note} · ${it.unit} · 최근 ${fmtVal(it.last)} (${it.date})
                        ${it.daily ? `· 1일 <b class="${pctCls(it.chg1d)}">${pctText(it.chg1d)}</b>
                        · 1주 <b class="${pctCls(it.chg1w)}">${pctText(it.chg1w)}</b>
                        · 1개월 <b class="${pctCls(it.chg1m)}">${pctText(it.chg1m)}</b>` : ""}
                        · 3개월 <b class="${pctCls(it.chg3m)}">${pctText(it.chg3m)}</b>
                        · 1년 <b class="${pctCls(it.chg12m)}">${pctText(it.chg12m)}</b>
                        ${it.impact_who ? `<br>영향: ${it.impact_who}` : ""}</div>
                    ${it.daily ? `<div class="us-freq" data-id="${it.id}"><button type="button" data-f="d" class="on">일별 1년</button><button type="button" data-f="m">월별 2019~${it.m_unit && it.m_unit !== it.unit ? ` (${it.m_unit})` : ""}</button></div>` : ""}
                    <div class="us-chart" data-id="${it.id}"></div>
                    ${qStripHtml(it)}
                    ${relatedHtml(it)}
                </div>`).join("")}
            </div>
        </div>`).join("");
}

// 일별 지표는 기본 '일별 1년', 버튼으로 '월별 2019~' 전환
function usChartOption(it, freq) {
    const color = it.trend === "상승" ? "#D32F2F" : it.trend === "하락" ? "#1565C0" : "#607D8B";
    const daily = freq === "d" && it.daily;
    const dates = daily ? it.daily.dates : it.dates, values = daily ? it.daily.values : it.values;
    return {
        grid: { left: 52, right: 12, top: 10, bottom: 24 },
        tooltip: { trigger: "axis", valueFormatter: v => fmtVal(v) },
        xAxis: { type: "category", data: dates, axisLabel: { fontSize: 10, color: "#777", formatter: v => daily ? v.slice(2, 7).replace("-", "/") : v } },
        yAxis: { type: "value", scale: true, axisLabel: { fontSize: 10, color: "#777", formatter: v => fmtVal(v) },
                 splitLine: { lineStyle: { color: "#eee" } } },
        series: [{ type: "line", data: values, showSymbol: false, lineStyle: { width: daily ? 1.4 : 1.8, color },
                   itemStyle: { color }, areaStyle: { color, opacity: 0.06 } }],
    };
}

function drawUsCharts(d) {
    const byId = {}, chartOf = {};
    d.groups.forEach(g => g.items.forEach(it => { byId[it.id] = it; }));
    document.querySelectorAll(".us-chart").forEach(el => {
        const it = byId[el.dataset.id];
        const c = echarts.init(el);
        c.setOption(usChartOption(it, "d"));
        chartOf[it.id] = c;
        usCharts.push(c);
    });
    document.querySelectorAll(".us-freq").forEach(box => box.querySelectorAll("button").forEach(b =>
        b.addEventListener("click", () => {
            box.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b));
            chartOf[box.dataset.id].setOption(usChartOption(byId[box.dataset.id], b.dataset.f), true);
        })));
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
