// 수출입 (trade.html) - data/trade/index.json + data/trade/{code}.json (collector/export_trade_public.py)
let trData = null;
let trCat = "all";
const trCharts = {};

// 분야·국가 색 - 국가 TOP5는 순위 순 고정 5색(검증된 범주 팔레트 1~5번)
const TR_COUNTRY_COLORS = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac"];
const TR_UP = "#B4342A", TR_DOWN = "#2E5FA3", TR_INK = "#14151A", TR_SUB = "#6B7280";

async function trLoad() {
    try {
        const res = await fetch("data/trade/index.json");
        trData = await res.json();
    } catch (e) {
        document.getElementById("tr-board").innerHTML = '<p class="placeholder">데이터를 불러오지 못했습니다.</p>';
        return;
    }
    document.getElementById("tr-generated-at").textContent = trData.generated_at ? `기준: ${trData.generated_at}` : "";
    trSummary();
    trCats();
    trLegend();
    document.getElementById("tr-search").addEventListener("input", trRender);
    document.getElementById("tr-sort").addEventListener("change", trRender);
    trRender();
}

const trMon = ym => `${+ym.slice(5)}월`;
const trYm = ym => `${ym.slice(2, 4)}.${ym.slice(5)}`;
function trPct(v, d = 0) { return v == null ? "-" : `${v > 0 ? "+" : ""}${v.toFixed(d)}%`; }
function trUsd(v) {
    if (v == null) return "-";
    if (v >= 1000) return `${(v / 1000).toLocaleString(undefined, { maximumFractionDigits: 1 })}B$`;
    return `${v.toLocaleString(undefined, { maximumFractionDigits: v >= 100 ? 0 : 1 })}M$`;
}
function trCls(v) { return v == null ? "" : v > 0 ? "up" : v < 0 ? "down" : ""; }

// ── 상단 요약 ─────────────────────────────────────
function trSummary() {
    const it = trData.items, last = trData.months[trData.months.length - 1];
    const has = it.filter(x => x.yoy != null);
    const up = has.filter(x => x.yoy > 0).length;
    const accel = it.map(x => ({ x, a: trAccel(x) })).filter(o => o.a != null).sort((a, b) => b.a - a.a);
    const best = has.slice().sort((a, b) => b.yoy - a.yoy)[0];
    const big = it.filter(x => x.v != null).sort((a, b) => b.v - a.v)[0];
    const kpi = (k, v, s) => `<div class="tr-kpi"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
    document.getElementById("tr-summary").innerHTML =
        kpi(`${trMon(last)} 수출 증가 품목`, `${up} / ${has.length}`, `전년 같은 달보다 늘어난 품목 수`) +
        kpi("YoY 1위", best ? best.name : "-", best ? `${trMon(last)} ${trPct(best.yoy)}` : "") +
        kpi("YoY 개선폭 1위", accel[0] ? accel[0].x.name : "-",
            accel[0] ? `3개월 전 ${trPct(accel[0].x.heat[trData.months.length - 4])} → ${trPct(accel[0].x.yoy)}` : "") +
        kpi("수출액 1위", big ? big.name : "-", big ? `${trMon(last)} ${trUsd(big.v)} (${trPct(big.yoy)})` : "");
}

// 최근 월 YoY - 3개월 전 YoY (%p)
function trAccel(x) {
    const n = trData.months.length;
    const a = x.heat[n - 1], b = x.heat[n - 4];
    return a == null || b == null ? null : a - b;
}

function trCats() {
    const cnt = {};
    trData.items.forEach(x => cnt[x.cat] = (cnt[x.cat] || 0) + 1);
    const defs = [{ key: "all", name: "전체", n: trData.items.length }]
        .concat(trData.categories.filter(c => cnt[c.key]).map(c => ({ ...c, n: cnt[c.key] })));
    const el = document.getElementById("tr-cats");
    el.innerHTML = defs.map(c => `<button type="button" data-k="${c.key}">${c.name}<span class="n">${c.n}</span></button>`).join("");
    el.querySelectorAll("button").forEach(b => b.addEventListener("click", () => { trCat = b.dataset.k; trRender(); }));
}

// ── YoY 색: 빨강(증가)·파랑(감소) 두 갈래, 0 근처 회색. ±100%에서 포화 ──
function trHeatColor(v) {
    if (v == null) return { bg: "#F3F4F6", fg: "#9CA3AF" };
    const t = Math.min(Math.abs(v) / 100, 1);
    const mix = (a, b) => Math.round(a + (b - a) * t);
    const base = [239, 239, 239];
    const pole = v >= 0 ? [180, 52, 42] : [46, 95, 163];
    const rgb = base.map((c, i) => mix(c, pole[i]));
    return { bg: `rgb(${rgb.join(",")})`, fg: t > 0.55 ? "#fff" : TR_INK };
}

function trLegend() {
    const steps = [-100, -60, -30, -10, 0, 10, 30, 60, 100];
    document.getElementById("tr-legend").innerHTML = `YoY <span>-100%</span><div class="bar">${
        steps.map(s => `<span style="background:${trHeatColor(s).bg}"></span>`).join("")}</div><span>+100% 이상</span>
        <span style="margin-left:10px;">점선 칸 = 당월 속보(월중 집계)</span>`;
}

// ── 히트맵 보드 ───────────────────────────────────
function trRender() {
    const q = document.getElementById("tr-search").value.trim().toLowerCase();
    const sort = document.getElementById("tr-sort").value;
    document.querySelectorAll("#tr-cats button").forEach(b => b.classList.toggle("on", b.dataset.k === trCat));
    const catName = Object.fromEntries(trData.categories.map(c => [c.key, c.name]));
    const catOrder = Object.fromEntries(trData.categories.map((c, i) => [c.key, i]));

    let items = trData.items.filter(x => (trCat === "all" || x.cat === trCat)
        && (!q || x.name.toLowerCase().includes(q) || (x.hs || "").includes(q)));
    const key = {
        yoy: x => x.yoy, cumyoy: x => x.cumyoy, pyoy: x => x.pyoy, v: x => x.v, accel: x => trAccel(x),
    }[sort];
    if (key) items.sort((a, b) => (key(b) ?? -1e9) - (key(a) ?? -1e9));
    else items.sort((a, b) => (catOrder[a.cat] ?? 99) - (catOrder[b.cat] ?? 99) || (b.yoy ?? -1e9) - (a.yoy ?? -1e9));

    const months = trData.months;
    const head = `<tr><th class="l">품목</th><th class="l">분야</th>
        ${months.map((m, i) => `<th class="m">${i === 0 || m.endsWith("-01") ? trYm(m) : trMon(m)}</th>`).join("")}
        <th>최근 월 수출액</th><th>12개월 누적</th><th>누적 YoY</th><th>물량 YoY</th><th>단가 YoY</th><th class="l">13개월 수출액</th></tr>`;
    const ncol = 2 + months.length + 6;
    const rows = items.map(x => {
        const cells = x.heat.map((v, i) => {
            const c = trHeatColor(v);
            const part = x.partial && i === months.length - 1;
            const tip = `${x.name} · ${trYm(months[i])} YoY ${trPct(v, 1)} · 수출 ${trUsd(x.spark[i])}${part ? ` (1~${x.tday}일 집계)` : ""}`;
            return `<td class="h${part ? " part" : ""}" title="${tip}"><div style="background:${c.bg};color:${c.fg}">${v == null ? "" : Math.round(v)}</div></td>`;
        }).join("");
        return `<tr class="tr-row" data-code="${x.code}">
            <td class="l name"><span class="tog">▸</span>${x.name}</td>
            <td class="l cat">${catName[x.cat] || x.cat}</td>
            ${cells}
            <td>${trUsd(x.v)}${x.partial ? `<span style="color:${TR_SUB};font-size:0.68rem;"> 1~${x.tday}일</span>` : ""}</td>
            <td>${trUsd(x.cum)}</td>
            <td class="${trCls(x.cumyoy)}">${trPct(x.cumyoy, 1)}</td>
            <td class="${trCls(x.wyoy)}">${trPct(x.wyoy, 1)}</td>
            <td class="${trCls(x.pyoy)}">${trPct(x.pyoy, 1)}</td>
            <td class="spark">${trSpark(x.spark)}</td>
        </tr>
        <tr class="tr-detail" hidden><td colspan="${ncol}"></td></tr>`;
    }).join("");
    document.getElementById("tr-board").innerHTML = items.length
        ? `<div class="tr-wrap"><table class="tr-table"><thead>${head}</thead><tbody>${rows}</tbody></table></div>`
        : '<p class="placeholder">조건에 맞는 품목이 없습니다.</p>';
}

// 13개월 수출액 미니 막대 (SVG)
function trSpark(vals) {
    const w = 78, h = 22, n = vals.length, bw = w / n;
    const max = Math.max(...vals.filter(v => v != null), 0) || 1;
    const bars = vals.map((v, i) => {
        if (v == null) return "";
        const bh = Math.max(1, v / max * (h - 2));
        return `<rect x="${(i * bw + 0.5).toFixed(1)}" y="${(h - bh).toFixed(1)}" width="${(bw - 1).toFixed(1)}" height="${bh.toFixed(1)}" rx="1"
            fill="${i === n - 1 ? "#14315C" : "#9DB4D3"}"/>`;
    }).join("");
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${bars}</svg>`;
}

// ── 품목 펼침 상세 ───────────────────────────────
document.addEventListener("click", async e => {
    const tr = e.target.closest("tr.tr-row");
    if (!tr) return;
    const det = tr.nextElementSibling;
    if (!det || !det.classList.contains("tr-detail")) return;
    det.hidden = !det.hidden;
    tr.classList.toggle("open", !det.hidden);
    if (det.hidden || det.dataset.loaded) return;
    det.dataset.loaded = "1";
    const td = det.firstElementChild;
    td.innerHTML = '<p class="placeholder">불러오는 중...</p>';
    try {
        const d = await (await fetch(`data/trade/${tr.dataset.code}.json`)).json();
        trDetail(td, d);
    } catch (err) {
        td.innerHTML = '<p class="placeholder">상세 데이터를 불러오지 못했습니다.</p>';
        det.dataset.loaded = "";
    }
});

function trDetail(td, d) {
    const n = d.dates.length, i = n - 1;
    const lastLab = trYm(d.dates[i]) + (d.partial ? ` (1~${d.tday}일)` : "");
    td.innerHTML = `
        <div class="tr-d-head">
            <span class="t">${d.name}</span><span class="hs">HS ${d.hs || "-"}</span>
            <div class="tr-d-kpis">
                <span>${lastLab} 수출 <b>${trUsd(d.v[i])}</b> <span class="${trCls(d.yoy[i])}">${trPct(d.yoy[i], 1)}</span></span>
                <span>12개월 누적 <b>${trUsd(d.cum[i])}</b> <span class="${trCls(d.cumyoy[i])}">${trPct(d.cumyoy[i], 1)}</span></span>
                <span>단가 <b>${d.p[i] == null ? "-" : d.p[i].toLocaleString()} $/kg</b> <span class="${trCls(d.pyoy[i])}">${trPct(d.pyoy[i], 1)}</span></span>
            </div>
        </div>
        <div class="tr-d-grid">
            <div class="tr-d-card"><h4>월별 수출액</h4><div class="sub">백만 달러 · 진한 막대 = 최근 월</div><div class="tr-d-chart" data-c="v"></div></div>
            <div class="tr-d-card"><h4>성장 분해: 수출액 = 물량 × 단가</h4><div class="sub">각각의 전년 같은 달 대비 %</div><div class="tr-d-chart" data-c="yoy"></div></div>
            <div class="tr-d-card"><h4>국가별 수출 (최근 12개월 TOP 5)</h4><div class="sub">백만 달러 · 누적 막대</div><div class="tr-d-chart" data-c="cty"></div></div>
        </div>`;
    const labels = d.dates.map(trYm);
    const axis = {
        xAxis: { type: "category", data: labels, axisLabel: { color: TR_SUB, fontSize: 9 }, axisTick: { show: false },
                 axisLine: { lineStyle: { color: "#D7E0EC" } } },
        grid: { left: 52, right: 14, top: 30, bottom: 24 },
    };
    const yAxis = fmt => ({ type: "value", axisLabel: { color: TR_SUB, fontSize: 9, formatter: fmt },
                            splitLine: { lineStyle: { color: "#EEF2F7" } } });
    const mk = (key, opt) => {
        const el = td.querySelector(`[data-c="${key}"]`);
        const ch = echarts.init(el);
        ch.setOption({ animation: false, textStyle: { fontFamily: "inherit" }, ...axis, ...opt });
        (trCharts[d.code] = trCharts[d.code] || []).push(ch);
    };

    // 1) 월별 수출액 막대 - 최근 월만 진하게, 속보 월은 빗금
    mk("v", {
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" },
                   formatter: p => `${p[0].axisValue}<br>수출 <b>${trUsd(p[0].value)}</b> · YoY ${trPct(d.yoy[p[0].dataIndex], 1)}` },
        yAxis: yAxis(v => v >= 1000 ? `${v / 1000}B` : v),
        series: [{
            type: "bar", barCategoryGap: "25%",
            data: d.v.map((v, k) => ({
                value: v,
                itemStyle: {
                    color: k === i ? "#14315C" : "#9DB4D3", borderRadius: [3, 3, 0, 0],
                    decal: k === i && d.partial ? { symbol: "rect", dashArrayX: [1, 0], dashArrayY: [2, 3], rotation: Math.PI / 4, color: "rgba(255,255,255,0.45)" } : undefined,
                },
            })),
            label: { show: true, position: "top", fontSize: 9, color: TR_INK,
                     formatter: p => p.dataIndex === i ? trUsd(p.value) : "" },
        }],
    });

    // 2) 수출액·물량·단가 YoY 선 3개 (한 축, 0% 기준선) - 범례 + 끝점 라벨
    const ser = [["수출액", d.yoy, "#257de0"], ["물량", d.wyoy, "#f47230"], ["단가", d.pyoy, "#00b894"]];
    mk("yoy", {
        legend: { top: 0, right: 4, itemWidth: 14, itemHeight: 2, textStyle: { color: TR_INK, fontSize: 10 }, icon: "rect" },
        tooltip: { trigger: "axis", valueFormatter: v => trPct(v, 1) },
        yAxis: yAxis(v => `${v}%`),
        grid: { left: 52, right: 44, top: 30, bottom: 24 },
        series: ser.map(([nm, arr, col], k) => ({
            name: nm, type: "line", data: arr, symbol: "circle", symbolSize: 4, showSymbol: false, connectNulls: true,
            lineStyle: { color: col, width: 2 }, itemStyle: { color: col },
            endLabel: { show: true, formatter: p => nm, color: TR_INK, fontSize: 9 },
            markLine: k === 0 ? { silent: true, symbol: "none", label: { show: false },
                                  lineStyle: { color: "#9CA3AF", type: "solid", width: 1 }, data: [{ yAxis: 0 }] } : undefined,
        })),
    });

    // 3) 국가별 누적 막대 - 순위 순 고정 색, 막대 사이 흰 경계
    mk("cty", {
        legend: { top: 0, right: 4, itemWidth: 10, itemHeight: 10, textStyle: { color: TR_INK, fontSize: 10 } },
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: v => trUsd(v) },
        yAxis: yAxis(v => v >= 1000 ? `${v / 1000}B` : v),
        series: d.countries.map((c, k) => ({
            name: c.nm, type: "bar", stack: "c", data: c.v, barCategoryGap: "25%",
            itemStyle: { color: TR_COUNTRY_COLORS[k], borderColor: "#fff", borderWidth: 1 },
        })),
    });
}

window.addEventListener("resize", () => Object.values(trCharts).flat().forEach(c => c.resize()));

const trTopBtn = document.getElementById("scroll-top-btn");
if (trTopBtn) {
    trTopBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    window.addEventListener("scroll", () => trTopBtn.classList.toggle("visible", window.scrollY > 400));
}

trLoad();
