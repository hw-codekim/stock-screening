// 종목서칭 → 관심종목 (data/watchlist.json, collector/export_watchlist.py) - 2026-12-12
// 수주잔고 QoQ·YoY 증가 종목을 업종별로: 6개월 일봉(data/stocks/{code}.json) · 영업이익 컨센 변화 · 뉴스
let wlData = null, wlObs = null;
const WL_DAYS = 125;   // 약 6개월

async function wlLoad() {
    try { wlData = await (await fetch("data/watchlist.json")).json(); }
    catch (e) { document.getElementById("wl-body").innerHTML = '<p class="placeholder">데이터를 불러오지 못했습니다.</p>'; return; }
    document.getElementById("wl-generated-at").textContent = `수주잔고 ${wlData.latest_q} 기준 · 갱신 ${wlData.generated_at}`;
    const total = wlData.sectors.reduce((a, s) => a + s.items.length, 0);
    document.getElementById("wl-sec").innerHTML = `<option value="">전체 업종 (${total})</option>` +
        wlData.sectors.map(s => `<option value="${s.sector}">${s.sector} (${s.items.length})</option>`).join("");
    document.getElementById("wl-chips").innerHTML = wlData.sectors.map(s =>
        `<a href="#" class="wl-chip" data-sec="${s.sector}">${s.sector} <b>${s.items.length}</b></a>`).join("");
    document.querySelectorAll(".wl-chip").forEach(a => a.addEventListener("click", e => {
        e.preventDefault();
        const sel = document.getElementById("wl-sec");
        sel.value = sel.value === a.dataset.sec ? "" : a.dataset.sec;
        wlRender();
    }));
    ["wl-sec", "wl-sort"].forEach(id => document.getElementById(id).addEventListener("change", wlRender));
    document.getElementById("wl-search").addEventListener("input", wlRender);
    wlRender();
}

const wlPct = v => v == null ? "-" : `${v > 0 ? "+" : ""}${v}%`;
const wlCls = v => v == null ? "" : v > 0 ? "up" : v < 0 ? "down" : "";
function wlAmt(v, unit) {
    if (unit && unit !== "억원") return `${Math.round(v).toLocaleString()}백만$`;
    const a = Math.abs(v);
    return a >= 10000 ? `${(v / 10000).toFixed(a >= 100000 ? 1 : 2)}조` : `${Math.round(v).toLocaleString()}억`;
}
const wlNextYear = it => (it.cons || []).find(c => c.label === `${new Date().getFullYear() + 1}E`);

function wlRender() {
    const sec = document.getElementById("wl-sec").value, sort = document.getElementById("wl-sort").value;
    const q = document.getElementById("wl-search").value.trim().toLowerCase();
    document.querySelectorAll(".wl-chip").forEach(a => a.classList.toggle("on", a.dataset.sec === sec));
    if (wlObs) wlObs.disconnect();
    document.querySelectorAll(".wl-chart").forEach(el => { const c = echarts.getInstanceByDom(el); if (c) c.dispose(); });
    const key = {
        cap: it => -(it.cap || 0),
        yoy: it => -(it.bl_yoy ?? -1e9),
        cons: it => -((wlNextYear(it) || {}).m3 ?? -1e9),
    }[sort];
    const groups = wlData.sectors.filter(s => !sec || s.sector === sec).map(s => ({
        sector: s.sector,
        items: s.items.filter(it => !q || it.name.toLowerCase().includes(q) || it.code.includes(q)).sort((a, b) => key(a) - key(b)),
    })).filter(g => g.items.length);
    const n = groups.reduce((a, g) => a + g.items.length, 0);
    document.getElementById("wl-count").textContent = `${groups.length}개 업종 ${n}종목`;
    const byCode = {};
    document.getElementById("wl-body").innerHTML = groups.map(g => {
        const up = g.items.filter(it => { const c = wlNextYear(it); return c && c.m3 != null && c.m3 > 0; }).length;
        const has = g.items.filter(it => { const c = wlNextYear(it); return c && c.m3 != null; }).length;
        const head = has ? ` · 내년 영업이익 컨센 3개월 상향 ${up} / ${has}종목` : "";
        return `<div class="kc-sector"><div class="kc-sector-title">${g.sector}<span class="kc-sector-count">${g.items.length}종목${head}</span></div>
            <div class="kc-grid wl-grid">${g.items.map(it => { byCode[it.code] = it; return wlCard(it); }).join("")}</div></div>`;
    }).join("") || '<p class="placeholder">해당 종목 없음</p>';
    const draw = el => { if (!el.dataset.done) { el.dataset.done = "1"; wlDraw(el, byCode[el.dataset.code]); } };
    if (!("IntersectionObserver" in window)) { document.querySelectorAll(".wl-chart").forEach(draw); return; }
    wlObs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { draw(e.target); wlObs.unobserve(e.target); } }), { rootMargin: "300px" });
    document.querySelectorAll(".wl-chart").forEach(el => wlObs.observe(el));
}

function wlCard(it) {
    const cap = it.cap ? `${(it.cap / 10000).toFixed(it.cap >= 100000 ? 0 : 1)}조` : "";
    const cons = (it.cons || []).length ? `<table class="wl-cons"><thead><tr><th>영업이익 컨센</th><th>최신</th><th>1개월</th><th>3개월</th></tr></thead><tbody>
        ${it.cons.map(c => `<tr><td>${c.label}</td><td>${wlAmt(c.now)}</td><td class="${wlCls(c.m1)}">${wlPct(c.m1)}</td><td class="${wlCls(c.m3)}">${wlPct(c.m3)}</td></tr>`).join("")}
        </tbody></table>` : '<div class="wl-empty">컨센 없음</div>';
    const news = (it.news || []).length ? `<ul class="wl-news">${it.news.map(nw =>
        `<li class="${nw.own ? "" : "mkt"}"><span class="d">${nw.dt}</span><a href="${nw.url}" target="_blank" rel="noopener">${nw.title}</a><span class="o">${nw.office}${nw.own ? "" : " · 시황"}</span></li>`).join("")}</ul>`
        : '<div class="wl-empty">최근 30일 뉴스 없음</div>';
    return `<div class="kc-card wl-card">
        <div class="kc-card-label"><div class="kc-card-left"><span class="kc-card-name">${it.name}</span></div><span class="kc-card-mktcap">${cap}</span></div>
        <div class="kc-card-sub"><span class="kc-card-mid">${it.mid || "-"} · ${it.code}</span>${it.market ? `<span class="kc-card-market">${it.market}</span>` : ""}</div>
        <div class="wl-kpi">수주잔고 <b>${wlAmt(it.bl_last, it.unit)}</b> · QoQ <span class="up">${wlPct(it.bl_qoq)}</span> · YoY <span class="up">${wlPct(it.bl_yoy)}</span>
            <span class="wl-ret" id="wl-ret-${it.code}"></span></div>
        ${it.note ? `<div class="wl-note">${it.note}</div>` : ""}
        <div class="kc-chart wl-chart" data-code="${it.code}"></div>
        ${cons}
        ${news}
    </div>`;
}

const wlMA = (arr, n) => arr.map((_, i) => i + 1 < n ? null : +(arr.slice(i + 1 - n, i + 1).reduce((a, b) => a + b, 0) / n).toFixed(0));

async function wlDraw(el, it) {
    let p;
    try { p = (await (await fetch(`data/stocks/${it.code}.json`)).json()).price; }
    catch (e) { el.innerHTML = '<p class="placeholder">차트 없음</p>'; return; }
    if (!p || !p.dates || !p.dates.length) { el.innerHTML = '<p class="placeholder">차트 없음</p>'; return; }
    const ma50 = wlMA(p.close, 50), ma150 = wlMA(p.close, 150);
    const s = Math.max(0, p.dates.length - WL_DAYS);
    const d = p.dates.slice(s), c = p.close;
    const last = c[c.length - 1];
    const r = n => c.length > n ? +((last / c[c.length - 1 - n] - 1) * 100).toFixed(1) : null;
    const box = document.getElementById(`wl-ret-${it.code}`);
    if (box) box.innerHTML = ` · 주가 1개월 <span class="${wlCls(r(21))}">${wlPct(r(21))}</span> · 3개월 <span class="${wlCls(r(63))}">${wlPct(r(63))}</span>`;
    const chart = echarts.init(el);
    window.addEventListener("resize", () => chart.resize());
    chart.setOption({
        animation: false,
        grid: { left: 54, right: 10, top: 10, bottom: 22 },
        tooltip: { trigger: "axis", axisPointer: { type: "cross" } },
        xAxis: { type: "category", data: d.map(x => x.slice(2)), axisLabel: { color: "#888", fontSize: 10 }, axisTick: { show: false },
                 axisLine: { lineStyle: { color: "#D7E0EC" } } },
        yAxis: { type: "value", scale: true, axisLabel: { color: "#888", fontSize: 10, formatter: v => v.toLocaleString() },
                 splitLine: { lineStyle: { color: "#EEF2F7" } } },
        series: [
            { type: "candlestick", name: "일봉", data: d.map((_, i) => [p.open[s + i], p.close[s + i], p.low[s + i], p.high[s + i]]),
              itemStyle: { color: "#D24F45", color0: "#3B6FB6", borderColor: "#D24F45", borderColor0: "#3B6FB6" } },
            { type: "line", name: "50일선", data: ma50.slice(s), showSymbol: false, lineStyle: { color: "#E67E22", width: 1.2 } },
            { type: "line", name: "150일선", data: ma150.slice(s), showSymbol: false, lineStyle: { color: "#9AA4B2", width: 1.2 } },
        ],
    });
}

const wlTopBtn = document.getElementById("scroll-top-btn");
if (wlTopBtn) {
    wlTopBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    window.addEventListener("scroll", () => wlTopBtn.classList.toggle("visible", window.scrollY > 400));
}

wlLoad();
