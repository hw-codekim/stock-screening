// 기타 → 수주잔고 (data/backlog.json, collector/export_backlog.py) - 2026-12-05
let blData = null, blObs = null;

async function blLoad() {
    try { blData = await (await fetch("data/backlog.json")).json(); }
    catch (e) { document.getElementById("bl-body").innerHTML = '<p class="placeholder">데이터를 불러오지 못했습니다.</p>'; return; }
    document.getElementById("bl-generated-at").textContent = `최근 분기 ${blData.latest_q} · 갱신 ${blData.generated_at}`;
    const sel = document.getElementById("bl-sec");
    const total = blData.sectors.reduce((a, s) => a + s.items.length, 0);
    sel.innerHTML = `<option value="">전체 업종 (${total})</option>` +
        blData.sectors.map(s => `<option value="${s.sector}">${s.sector} (${s.items.length})</option>`).join("");
    sel.value = blData.sectors.some(s => s.sector === "에너지") ? "에너지" : "";
    ["bl-sec", "bl-sort"].forEach(id => document.getElementById(id).addEventListener("change", blRender));
    document.getElementById("bl-search").addEventListener("input", blRender);
    blRenderUp();
    blRender();
}

const blPct = v => v == null ? "-" : `${v > 0 ? "+" : ""}${v}%`;
const blCls = v => v == null ? "" : v > 0 ? "up" : v < 0 ? "down" : "";
function blFmt(v, unit) {
    if (unit === "억원") return v >= 10000 ? `${(v / 10000).toFixed(v >= 100000 ? 1 : 2)}조` : `${Math.round(v).toLocaleString()}억`;
    return `${Math.round(v).toLocaleString()}백만$`;
}

function blRender() {
    const sec = document.getElementById("bl-sec").value, sort = document.getElementById("bl-sort").value;
    const q = document.getElementById("bl-search").value.trim().toLowerCase();
    if (blObs) blObs.disconnect();
    document.querySelectorAll(".bl-chart").forEach(el => { const c = echarts.getInstanceByDom(el); if (c) c.dispose(); });
    const key = { cap: it => -(it.cap || 0), qoq: it => -(it.last_qoq ?? -1e9), yoy: it => -(it.last_yoy ?? -1e9) }[sort];
    // 검색어가 있으면 업종 선택과 상관없이 전체에서 찾는다 (2026-12-19: 에너지 선택 상태에서 LG씨엔에스 검색 안 됨)
    const groups = blData.sectors.filter(s => q || !sec || s.sector === sec).map(s => ({
        sector: s.sector,
        items: s.items.filter(it => !q || it.name.toLowerCase().includes(q) || (it.code || "").includes(q)).sort((a, b) => key(a) - key(b)),
    })).filter(g => g.items.length);
    const n = groups.reduce((a, g) => a + g.items.length, 0);
    document.getElementById("bl-count").textContent = `${n}종목`;
    const byKey = {};
    document.getElementById("bl-body").innerHTML = groups.map(g => {
        // 업종 합계(억원 종목만, 최근 분기 같은 종목끼리)
        const krw = g.items.filter(it => it.unit === "억원" && it.last_q === blData.latest_q);
        const sum = krw.reduce((a, it) => a + it.last, 0);
        const prevSum = krw.reduce((a, it) => a + (it.v.length > 1 ? it.v[it.v.length - 2] : it.last), 0);
        const head = krw.length ? ` · 최근 분기 반영 원화 ${krw.length}종목 합 ${blFmt(sum, "억원")} (QoQ ${blPct(+((sum / prevSum - 1) * 100).toFixed(1))})` : "";
        return `<div class="kc-sector"><div class="kc-sector-title">${g.sector}<span class="kc-sector-count">${g.items.length}종목${head}</span></div>
            <div class="kc-grid bl-grid">${g.items.map(it => { const k = `${g.sector}|${it.name}`; byKey[k] = it; return blCard(it, k); }).join("")}</div></div>`;
    }).join("") || '<p class="placeholder">해당 종목 없음</p>';
    const draw = el => { if (!el.dataset.done) { el.dataset.done = "1"; blDraw(el, byKey[el.dataset.k]); } };
    if (!("IntersectionObserver" in window)) { document.querySelectorAll(".bl-chart").forEach(draw); return; }
    blObs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { draw(e.target); blObs.unobserve(e.target); } }), { rootMargin: "300px" });
    document.querySelectorAll(".bl-chart").forEach(el => blObs.observe(el));
}

// 수주잔고 ÷ 최근 4분기 합산 매출 (2026-12-16 사용자 요청). 30배 넘으면 공시 단위 오류 가능성 → 숫자 대신 '확인'
function blRatio(it) {
    const r = it.bl_rev4;
    if (r == null) return "-";
    const t = `최근 4분기 매출 ${Math.round(it.rev4).toLocaleString()}억원`;
    if (r > 30) return `<span class="chk" title="${t} · 공시 단위 확인 필요">확인</span>`;
    return `<span title="${t}">${r.toFixed(2)}배</span>`;
}

// 증가 종목 정렬 = 잔고/매출 내림차순 (2026-12-16 사용자 요청). 값 없음·'확인'(30배 초과)은 맨 뒤
const blRatioKey = it => it.bl_rev4 == null || it.bl_rev4 > 30 ? -1 : it.bl_rev4;

// 수주잔고 증가 종목 (최근 분기 QoQ·YoY 둘 다 증가) - 2026-12-12 사용자 요청
function blRenderUp() {
    const box = document.getElementById("bl-up");
    const ok = v => v != null && v > 0 && v <= 1000;
    const groups = blData.sectors.map(s => {
        const cur = s.items.filter(it => it.last_q === blData.latest_q);
        return { sector: s.sector, n: cur.length,
                 items: cur.filter(it => ok(it.last_qoq) && ok(it.last_yoy)).sort((a, b) => blRatioKey(b) - blRatioKey(a)) };
    }).filter(g => g.items.length).sort((a, b) => b.items.length - a.items.length || b.items.length / b.n - a.items.length / a.n);
    const total = groups.reduce((a, g) => a + g.items.length, 0);
    const base = blData.sectors.reduce((a, s) => a + s.items.filter(it => it.last_q === blData.latest_q).length, 0);
    if (!total) { box.innerHTML = ""; return; }
    const cap = c => c ? `${(c / 10000).toFixed(c >= 100000 ? 0 : 1)}조` : "-";
    box.innerHTML = `<div class="bl-up">
        <div class="bl-up-title">📈 수주잔고 증가 종목 <span>${blData.latest_q} 기준 QoQ·YoY 둘 다 증가 · ${total}종목 / 최근 분기 반영 ${base}종목</span></div>
        <div class="bl-up-chips">${groups.map(g => `<a href="#bl-up-${g.sector}" class="bl-up-chip">${g.sector} <b>${g.items.length}</b>/${g.n}</a>`).join("")}</div>
        <div class="bl-up-grid">${groups.map(g => `<div class="bl-up-sec" id="bl-up-${g.sector}">
            <div class="bl-up-sec-title">${g.sector} <span>${g.items.length} / ${g.n}종목 증가</span></div>
            <table class="bl-up-table"><thead><tr><th>종목</th><th>중분류</th><th>시총</th><th>수주잔고</th><th>QoQ</th><th>YoY</th><th title="수주잔고 ÷ 최근 4분기 합산 매출">잔고/매출</th></tr></thead><tbody>
            ${g.items.map(it => `<tr><td>${it.code ? `<a href="stock-search.html#${it.code}" class="bl-up-link">${it.name}</a>` : it.name}</td><td class="mid">${it.mid || "-"}</td>
                <td>${cap(it.cap)}</td><td>${blFmt(it.last, it.unit)}</td><td class="up">${blPct(it.last_qoq)}</td><td class="up">${blPct(it.last_yoy)}</td><td class="ratio">${blRatio(it)}</td></tr>`).join("")}
            </tbody></table></div>`).join("")}</div></div>`;
    // 종목명 → 종목검색 페이지로 이동 (2026-12-16 사용자 요청, 이전엔 아래 차트로 스크롤)
}

function blCard(it, k) {
    const stale = it.last_q !== blData.latest_q ? `<span class="stale">(${it.last_q} 기준)</span>` : "";
    const cap = it.cap ? `${(it.cap / 10000).toFixed(it.cap >= 100000 ? 0 : 1)}조` : "";
    return `<div class="kc-card">
        <div class="kc-card-label"><div class="kc-card-left"><span class="kc-card-name">${it.name}</span></div><span class="kc-card-mktcap">${cap}</span></div>
        <div class="kc-card-sub"><span class="kc-card-mid">${it.mid || "-"}${it.code ? " · " + it.code : ""}</span>${it.market ? `<span class="kc-card-market">${it.market}</span>` : ""}</div>
        <div class="bl-kpi"><b>${blFmt(it.last, it.unit)}</b>${stale} · QoQ <span class="${blCls(it.last_qoq)}">${blPct(it.last_qoq)}</span> · YoY <span class="${blCls(it.last_yoy)}">${blPct(it.last_yoy)}</span>${it.bl_rev4 != null ? ` · 잔고/4분기매출 ${blRatio(it)}` : ""}${it.corr != null ? ` · 매출 상관 ${it.corr}` : ""}</div>
        ${it.note ? `<div class="bl-note">${it.note}</div>` : ""}
        <div class="kc-chart bl-chart" data-k="${k}"></div>
    </div>`;
}

function blDraw(el, it) {
    const chart = echarts.init(el);
    window.addEventListener("resize", () => chart.resize());
    const last = it.v.length - 1, stale = it.last_q !== blData.latest_q;
    chart.setOption({
        animation: false,
        grid: { left: 52, right: 36, top: 14, bottom: 22 },
        tooltip: { trigger: "axis", formatter: ps => {
            const i = ps[0].dataIndex;
            return `${it.q[i]}<br>수주잔고 ${blFmt(it.v[i], it.unit)}<br>QoQ ${blPct(it.qoq[i])} · YoY ${blPct(it.yoy[i])}`;
        } },
        xAxis: { type: "category", data: it.q, axisLabel: { color: "#888", fontSize: 10 }, axisTick: { show: false }, axisLine: { lineStyle: { color: "#D7E0EC" } } },
        yAxis: [
            { type: "value", axisLabel: { color: "#888", fontSize: 10, formatter: v => it.unit === "억원" ? (v >= 10000 ? `${v / 10000}조` : v.toLocaleString()) : v.toLocaleString() },
              splitLine: { lineStyle: { color: "#EEF2F7" } } },
            { type: "value", axisLabel: { color: "#B0B7C3", fontSize: 9, formatter: "{value}%" }, splitLine: { show: false } },
        ],
        series: [
            { type: "bar", data: it.v.map((v, i) => ({ value: v, itemStyle: { color: i === last ? (stale ? "#B8C2D0" : "#1F6FA8") : "#9DBFDD" } })), barWidth: "60%" },
            { type: "line", yAxisIndex: 1, data: it.qoq, showSymbol: true, symbolSize: 4, connectNulls: false,
              lineStyle: { color: "#E67E22", width: 1.3 }, itemStyle: { color: "#E67E22" },
              markLine: { silent: true, symbol: "none", label: { show: false }, lineStyle: { color: "#E5E7EB", type: "dashed" }, data: [{ yAxis: 0 }] } },
        ],
    });
}

const blTopBtn = document.getElementById("scroll-top-btn");
if (blTopBtn) {
    blTopBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    window.addEventListener("scroll", () => blTopBtn.classList.toggle("visible", window.scrollY > 400));
}

blLoad();
