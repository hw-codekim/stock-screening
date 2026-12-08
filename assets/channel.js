// 차트 → 채널: 전 업종 하락채널 + 박스권 돌파(12/05) + 상승채널(12/08) (data/channel.json, collector/export_channel.py) - 2026-12-05
let chData = null, chTab = "all", chSec = "반도체", chObs = null;
const chCharts = {};   // 업종 파일 → {code: 차트 배열}
const CH_GROUPS = [["above", "돌파 후 상단 위"], ["back", "돌파 후 채널 복귀"], ["in", "채널 안"]];
const CH_PURPLE = "#8E44AD";
// 상승채널(12/08): 지지선(아래쪽 선) 기준, 채널 안 위치로 나눔
const R_GROUPS = [["low", "상승채널 하단 근처"], ["mid", "상승채널 중간"], ["high", "상승채널 상단 근처·위"], ["break", "지지선 이탈"]];
const CH_GREEN = "#1E8449";

async function chLoad() {
    try {
        chData = await (await fetch("data/channel.json")).json();
    } catch (e) {
        document.getElementById("ch-body").innerHTML = '<p class="placeholder">데이터를 불러오지 못했습니다.</p>';
        return;
    }
    document.getElementById("ch-generated-at").textContent = `기준: ${chData.asof} 종가 · 갱신 ${chData.generated_at}`;
    const secs = Object.keys(chData.sec_files);
    const nSec = sec => chData.items.filter(it => it.sec === sec).length;
    const sel = document.getElementById("ch-sec");
    sel.innerHTML = [["", `전체 업종 (${chData.items.length})`],
        ...secs.sort((a, b) => (b === "반도체") - (a === "반도체") || nSec(b) - nSec(a)).map(s => [s, `${s} (${nSec(s)})`])]
        .map(([v, l]) => `<option value="${v}">${l}</option>`).join("");
    sel.value = chSec;
    sel.addEventListener("change", () => { chSec = sel.value; chTabs(); chRender(); });
    chTabs();
    chRender();
}

const chItems = () => chData.items.filter(it => !chSec || it.sec === chSec);
const chNone = () => chData.none.filter(it => !chSec || it.sec === chSec);
const chRising = () => (chData.rising || []).filter(it => !chSec || it.sec === chSec);

function chTabs() {
    const its = chItems(), cnt = k => its.filter(it => it.status === k).length;
    const tabs = [["all", `전체 채널 ${its.length}`], ...CH_GROUPS.map(([k, l]) => [k, `${l} ${cnt(k)}`]),
                  ["none", `채널 없음 ${chNone().length}`],
                  ["r_all", `상승채널 ${chRising().length}`],
                  ...R_GROUPS.map(([k, l]) => ["r_" + k, `${l.replace("상승채널 ", "상승 ")} ${chRising().filter(it => it.status === k).length}`]),
                  ["box", `박스 돌파 ${chData.boxes.length}`], ["box_near", `박스 돌파 임박 ${chData.box_near.length}`]];
    const el = document.getElementById("ch-tabs");
    el.innerHTML = tabs.map(([k, l]) => `<button type="button" data-k="${k}">${l}</button>`).join("");
    el.querySelectorAll("button").forEach(b => b.addEventListener("click", () => { chTab = b.dataset.k; chRender(); }));
}

async function chLoadCharts(secs) {
    await Promise.all(secs.map(async sec => {
        const f = chData.sec_files[sec];
        if (chCharts[f]) return;
        try { chCharts[f] = await (await fetch(`data/channel/${f}.json?t=${encodeURIComponent(chData.generated_at)}`)).json(); }
        catch (e) { chCharts[f] = {}; }
    }));
}

const chPct = v => `${v > 0 ? "+" : ""}${v}%`;
const chDate = s => s.slice(5).replace("-", "/");

function chInfo(it) {
    const ch = `채널 ${chDate(it.chan_from)}~ <b>${chPct(it.drop)}</b> · 고점 ${it.touches}개`;
    if (it.status === "in")
        return `${ch} · 위쪽 선 ${it.up_now.toLocaleString()} (<b>${chPct(it.gap)}</b> 아래) · 채널 안 위치 <b>${it.pos}</b>`;
    const vol = it.volx == null ? "" : ` · 거래량 <span class="${it.volx >= chData.vol_x ? "ch-hot" : ""}">${it.volx}배</span>`;
    return `${ch}<br>돌파 ${chDate(it.brk)} (${it.brk_days}거래일 전)${vol} · 연장선 ${it.up_now.toLocaleString()} 대비 <b>${chPct(it.gap)}</b>`;
}

function chCard(it) {
    const lbl = CH_GROUPS.find(g => g[0] === it.status)[1];
    const dc = it.day > 0 ? "#B4342A" : it.day < 0 ? "#2E5FA3" : "#555";
    return `<div class="kc-card">
        <div class="kc-card-label"><div class="kc-card-left"><span class="kc-card-name">${it.name}</span>
            <span class="ch-badge ${it.status}">${lbl}</span></div>
            <span class="kc-card-mktcap">${(it.cap / 10000).toFixed(it.cap >= 100000 ? 0 : 1)}조</span></div>
        <div class="kc-card-sub"><span class="kc-card-mid">${it.sec} / ${it.mid} · ${it.code}</span><span class="kc-card-market">${it.market}</span></div>
        <div class="kc-card-price">${it.close.toLocaleString()}원 <span style="color:${dc};font-weight:600">${chPct(it.day)}</span> · 6개월 ${chPct(it.chg6)}</div>
        <div class="ch-info">${chInfo(it)}</div>
        <div class="kc-chart ch-chart" data-code="${it.code}"></div>
    </div>`;
}

async function chRender() {
    document.querySelectorAll("#ch-tabs button").forEach(b => b.classList.toggle("on", b.dataset.k === chTab));
    const body = document.getElementById("ch-body");
    if (chObs) chObs.disconnect();
    document.querySelectorAll(".ch-chart").forEach(el => { const c = echarts.getInstanceByDom(el); if (c) c.dispose(); });
    if (chTab === "none") {
        const nn = chNone();
        body.innerHTML = `<div class="kc-sector"><div class="kc-sector-title">최근 6개월 하락채널 없음<span class="kc-sector-count">${nn.length}종목 · 시총순 · 6개월 등락</span></div>
            <div class="ch-none">${nn.map(it => `<span>${it.name}${chSec ? "" : ` <small>${it.sec}</small>`} <em class="${it.chg6 >= 0 ? "up" : "down"}">${chPct(it.chg6)}</em></span>`).join("")}</div></div>`;
        return;
    }
    if (chTab === "box" || chTab === "box_near") return chRenderBox(body);
    if (chTab.startsWith("r_")) return chRenderRising(body);
    const all = chItems();
    body.innerHTML = '<p class="placeholder">차트 불러오는 중...</p>';
    await chLoadCharts([...new Set(all.map(it => it.sec))]);
    const groups = CH_GROUPS.filter(([k]) => chTab === "all" || chTab === k);
    body.innerHTML = groups.map(([k, l]) => {
        const its = all.filter(it => it.status === k);
        if (!its.length) return "";
        return `<div class="kc-sector"><div class="kc-sector-title">${l}<span class="kc-sector-count">${its.length}종목</span></div>
            <div class="kc-grid ch-grid">${its.map(chCard).join("")}</div></div>`;
    }).join("");
    const byCode = Object.fromEntries(all.map(it => [it.code, { ...it, ...(chCharts[chData.sec_files[it.sec]][it.code] || {}) }]));
    const draw = el => { if (!el.dataset.done) { el.dataset.done = "1"; chDraw(el, byCode[el.dataset.code]); } };
    if (!("IntersectionObserver" in window)) { document.querySelectorAll(".ch-chart").forEach(draw); return; }
    chObs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { draw(e.target); chObs.unobserve(e.target); } }),
                                     { rootMargin: "300px" });
    document.querySelectorAll(".ch-chart").forEach(el => chObs.observe(el));
}

function chDraw(el, it) {
    const chart = echarts.init(el);
    window.addEventListener("resize", () => chart.resize());
    const dates = it.d.map(s => `${s.slice(2, 4)}/${s.slice(4)}`);
    const ohlc = it.o.map((o, i) => [o, it.c[i], it.l[i], it.h[i]]);
    const vol = it.v.map((v, i) => ({ value: v, itemStyle: { color: i === (it.box ? it.bb : it.bx) ? "#E67E22" : (it.c[i] >= it.o[i] ? "rgba(192,57,43,.55)" : "rgba(46,95,163,.55)") } }));
    const line = (name, data, color, extra) => ({ name, type: "line", data, showSymbol: false, connectNulls: false, silent: true,
        xAxisIndex: 0, yAxisIndex: 0, lineStyle: { color, width: 1.2, ...(extra || {}) }, itemStyle: { color } });
    const bxIdx = it.box ? it.bb : it.bx;
    const pts = it.box ? [] : it.tp.map(i => ({ coord: [i, it.rising ? it.l[i] : it.h[i]], value: "" }));
    const lc = it.rising ? CH_GREEN : CH_PURPLE;
    const series = [
        { name: "일봉", type: "candlestick", data: ohlc, xAxisIndex: 0, yAxisIndex: 0,
          itemStyle: { color: "#C0392B", color0: "#2E5FA3", borderColor: "#C0392B", borderColor0: "#2E5FA3" },
          markPoint: { silent: true, data: [
              ...pts.map(p => ({ ...p, symbol: "triangle", symbolRotate: it.rising ? 0 : 180, symbolSize: 9, symbolOffset: [0, it.rising ? 9 : -9], itemStyle: { color: lc } })),
              ...(bxIdx != null ? [{ coord: [bxIdx, it.c[bxIdx]], value: "", symbol: "circle", symbolSize: 12,
                                     itemStyle: { color: "rgba(0,0,0,0)", borderColor: "#E67E22", borderWidth: 2 } }] : []),
          ], label: { show: false } } },
        line("20일선", it.ma20, "#F39C12"),
        line("50일선", it.ma50, "#2E86C1"),
    ];
    if (it.box) {
        const n = it.c.length;
        series[0].markArea = { silent: true, itemStyle: { color: "rgba(39,174,96,.10)", borderColor: "#27AE60", borderWidth: 1.2 },
                               data: [[{ coord: [it.bs, it.box_lo] }, { coord: [it.be, it.box_hi] }]] };
        series[0].markLine = { silent: true, symbol: "none", label: { show: false }, lineStyle: { color: "#27AE60", type: "dashed", width: 1.2 },
                               data: [[{ coord: [it.bs, it.box_hi] }, { coord: [n - 1, it.box_hi] }]] };
    } else {
        series.push({ ...line("채널 위", it.up, lc, { width: 1.8 }) }, line("채널 아래", it.lo, lc, { width: 1.8 }));
        if (it.up2) series.push(line("연장 위", it.up2, lc, { width: 1.3, type: "dashed", opacity: it.rising ? .6 : 1 }),
                                line("연장 아래", it.lo2, lc, { width: 1.3, type: "dashed", opacity: it.rising ? 1 : .6 }));
    }
    series.push({ name: "거래량", type: "bar", data: vol, xAxisIndex: 1, yAxisIndex: 1, barWidth: "70%" });
    const lows = it.box ? it.l : it.l.concat(it.lo.filter(v => v != null)), highs = it.rising ? it.h.concat(it.up.filter(v => v != null)) : it.h;
    const ymin = Math.min(...lows), ymax = Math.max(...highs), pad = (ymax - ymin) * 0.04;
    chart.setOption({
        animation: false,
        grid: [{ left: 58, right: 10, top: 10, height: "66%" }, { left: 58, right: 10, top: "78%", bottom: 22 }],
        tooltip: { trigger: "axis", axisPointer: { type: "cross", link: [{ xAxisIndex: "all" }] },
            formatter: ps => {
                const i = ps[0].dataIndex;
                return `${dates[i]}<br>시 ${it.o[i].toLocaleString()} 고 ${it.h[i].toLocaleString()}<br>저 ${it.l[i].toLocaleString()} 종 ${it.c[i].toLocaleString()}`
                    + (it.box ? "" : it.rising ? (it.lo[i] != null ? `<br>지지선 ${it.lo[i].toLocaleString()} · 위쪽 선 ${it.up[i].toLocaleString()}` : it.lo2 && it.lo2[i] != null ? `<br>지지선 연장 ${it.lo2[i].toLocaleString()}` : "") : it.up[i] != null ? `<br>채널 위 ${it.up[i].toLocaleString()}` : it.up2 && it.up2[i] != null ? `<br>연장선 ${it.up2[i].toLocaleString()}` : "")
                    + `<br>거래량 ${it.v[i].toLocaleString()}`;
            } },
        axisPointer: { link: [{ xAxisIndex: "all" }] },
        xAxis: [
            { type: "category", data: dates, gridIndex: 0, axisLabel: { show: false }, axisTick: { show: false },
              axisLine: { lineStyle: { color: "#D7E0EC" } }, splitLine: { show: true, lineStyle: { color: "#EFF2F6" } } },
            { type: "category", data: dates, gridIndex: 1, axisLabel: { color: "#888", fontSize: 10 }, axisTick: { show: false },
              axisLine: { lineStyle: { color: "#D7E0EC" } } },
        ],
        yAxis: [
            { gridIndex: 0, min: Math.floor(ymin - pad), max: Math.ceil(ymax + pad), axisLabel: { color: "#888", fontSize: 10, formatter: v => v.toLocaleString() },
              splitLine: { lineStyle: { color: "#E7EBF1" } } },
            { gridIndex: 1, axisLabel: { show: false }, splitLine: { show: false } },
        ],
        series,
    });
}

// 박스권 돌파 / 돌파 임박 (업종 선택과 무관하게 전 업종)
async function chRenderBox(body) {
    const near = chTab === "box_near";
    const list = (near ? chData.box_near : chData.boxes).map(it => ({ ...it, box: true, near }));
    const title = near ? "박스 돌파 임박 (박스 유지 중 · 종가가 상단 3% 안)" : "박스권 상단 돌파 (최근 5거래일 안 첫 돌파 · 지금도 상단 위)";
    if (!list.length) {
        body.innerHTML = `<div class="kc-sector"><div class="kc-sector-title">${title}</div><p class="placeholder">해당 종목 없음</p></div>`;
        return;
    }
    body.innerHTML = '<p class="placeholder">차트 불러오는 중...</p>';
    await chLoadCharts([...new Set(list.map(it => it.sec))]);
    body.innerHTML = `<div class="kc-sector"><div class="kc-sector-title">${title}<span class="kc-sector-count">${list.length}종목 · 전 업종</span></div>
        <div class="kc-grid ch-grid">${list.map(chBoxCard).join("")}</div></div>`;
    const byCode = Object.fromEntries(list.map(it => [it.code, { ...it, ...(chCharts[chData.sec_files[it.sec]][it.code] || {}), box: true }]));
    document.querySelectorAll(".ch-chart").forEach(el => chDraw(el, byCode[el.dataset.code]));
}

function chBoxCard(it) {
    const dc = it.day > 0 ? "#B4342A" : it.day < 0 ? "#2E5FA3" : "#555";
    const dry = it.dry == null ? "" : ` · 박스 중 거래량 ${it.dry}배${it.dry < 0.7 ? "(마름)" : ""}`;
    const info = `박스 ${it.N}거래일 · ${it.box_lo.toLocaleString()} ~ <b>${it.box_hi.toLocaleString()}</b> (폭 ${it.range}%) · 상단 터치 ${it.touches}번${dry}<br>`
        + (it.near ? `상단까지 <b>${chPct(it.gap)}</b>`
                   : `돌파 ${chDate(it.brk)} (${it.brk_days}거래일 전) · 거래량 <span class="${it.volx >= 2 ? "ch-hot" : ""}">${it.volx}배</span> · 상단 대비 <b>${chPct(it.gap)}</b>`);
    return `<div class="kc-card">
        <div class="kc-card-label"><div class="kc-card-left"><span class="kc-card-name">${it.name}</span>
            <span class="ch-badge box">${it.near ? "돌파 임박" : "박스 돌파"}</span></div>
            <span class="kc-card-mktcap">${(it.cap / 10000).toFixed(it.cap >= 100000 ? 0 : 1)}조</span></div>
        <div class="kc-card-sub"><span class="kc-card-mid">${it.sec} / ${it.mid} · ${it.code}</span><span class="kc-card-market">${it.market}</span></div>
        <div class="kc-card-price">${it.close.toLocaleString()}원 <span style="color:${dc};font-weight:600">${chPct(it.day)}</span> · 6개월 ${chPct(it.chg6)}</div>
        <div class="ch-info">${info}</div>
        <div class="kc-chart ch-chart" data-code="${it.code}"></div>
    </div>`;
}

// 상승채널 (업종 선택 따름)
async function chRenderRising(body) {
    const all = chRising();
    const groups = R_GROUPS.filter(([k]) => chTab === "r_all" || chTab === "r_" + k);
    body.innerHTML = '<p class="placeholder">차트 불러오는 중...</p>';
    await chLoadCharts([...new Set(all.map(it => it.sec))]);
    const html = groups.map(([k, l]) => {
        const its = all.filter(it => it.status === k);
        if (!its.length) return "";
        return `<div class="kc-sector"><div class="kc-sector-title">${l}<span class="kc-sector-count">${its.length}종목</span></div>
            <div class="kc-grid ch-grid">${its.map(chRisingCard).join("")}</div></div>`;
    }).join("");
    body.innerHTML = html || '<div class="kc-sector"><p class="placeholder">해당 종목 없음</p></div>';
    const byCode = Object.fromEntries(all.map(it => {
        const c = chCharts[chData.sec_files[it.sec]][it.code] || {};
        return [it.code, { ...it, ...c, up: c.rup, lo: c.rlo, up2: c.rup2, lo2: c.rlo2, tp: c.rtp || [], bx: c.rbx, rising: true }];
    }));
    const draw = el => { if (!el.dataset.done) { el.dataset.done = "1"; chDraw(el, byCode[el.dataset.code]); } };
    if (!("IntersectionObserver" in window)) { document.querySelectorAll(".ch-chart").forEach(draw); return; }
    chObs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { draw(e.target); chObs.unobserve(e.target); } }),
                                     { rootMargin: "300px" });
    document.querySelectorAll(".ch-chart").forEach(el => chObs.observe(el));
}

function chRisingCard(it) {
    const lbl = R_GROUPS.find(g => g[0] === it.status)[1].replace("상승채널 ", "");
    const dc = it.day > 0 ? "#B4342A" : it.day < 0 ? "#2E5FA3" : "#555";
    const ch = `상승채널 ${chDate(it.chan_from)}~ <b>${chPct(it.rise)}</b> · 저점 ${it.touches}개`;
    let info;
    if (it.status === "break") {
        const vol = it.volx == null ? "" : ` · 거래량 <span class="${it.volx >= chData.vol_x ? "ch-hot" : ""}">${it.volx}배</span>`;
        info = `${ch}<br>이탈 ${chDate(it.brk)} (${it.brk_days}거래일 전)${vol} · 지지선 연장 ${it.sup_now.toLocaleString()} 대비 <b>${chPct(it.gap)}</b>`
            + (it.gap > 0 ? " (다시 위)" : "");
    } else {
        info = `${ch}<br>지지선 ${it.sup_now.toLocaleString()} (<b>${chPct(it.gap)}</b> 위) · 위쪽 선 ${it.top_now.toLocaleString()} · 채널 안 위치 <b>${it.pos}</b>`;
    }
    return `<div class="kc-card">
        <div class="kc-card-label"><div class="kc-card-left"><span class="kc-card-name">${it.name}</span>
            <span class="ch-badge r-${it.status}">${lbl}</span></div>
            <span class="kc-card-mktcap">${(it.cap / 10000).toFixed(it.cap >= 100000 ? 0 : 1)}조</span></div>
        <div class="kc-card-sub"><span class="kc-card-mid">${it.sec} / ${it.mid} · ${it.code}</span><span class="kc-card-market">${it.market}</span></div>
        <div class="kc-card-price">${it.close.toLocaleString()}원 <span style="color:${dc};font-weight:600">${chPct(it.day)}</span> · 6개월 ${chPct(it.chg6)}</div>
        <div class="ch-info">${info}</div>
        <div class="kc-chart ch-chart" data-code="${it.code}"></div>
    </div>`;
}

const chTopBtn = document.getElementById("scroll-top-btn");
if (chTopBtn) {
    chTopBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    window.addEventListener("scroll", () => chTopBtn.classList.toggle("visible", window.scrollY > 400));
}

chLoad();
