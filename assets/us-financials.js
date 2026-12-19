// 해외기업 실적 — data/us_fin_index.json + data/us_fin/{CIK}.json (collector/us_financials.py, 2026-12-19)
// 검색(티커·영문·한글) → 요약 카드(연환산) → 연환산/분기/연간 탭 → 차트 3개 → 표
let ufIndex = [];
let ufCharts = [];
let ufMode = "ttm";
let ufCur = null;

async function ufInit() {
    try {
        const res = await fetch("data/us_fin_index.json?t=" + Date.now());
        ufIndex = (await res.json()).items || [];
    } catch (e) {
        document.getElementById("uf-body").innerHTML = '<p class="placeholder">종목 목록을 불러오지 못했습니다.</p>';
        return;
    }
    try { const m = localStorage.getItem("ufMode"); if (["ttm", "quarter", "annual"].includes(m)) ufMode = m; } catch (e) {}
    const q = document.getElementById("uf-q");
    const drop = document.getElementById("uf-drop");
    let sel = -1, list = [];
    const render = () => {
        drop.innerHTML = list.map((it, i) => `<div data-i="${i}" class="${i === sel ? "sel" : ""}"><b>${it[0][0]}</b><span>${it[2] || it[1]}</span><small>${it[2] ? it[1] : ""}</small></div>`).join("");
        drop.classList.toggle("on", list.length > 0);
    };
    q.addEventListener("input", () => { list = ufSearch(q.value); sel = list.length ? 0 : -1; render(); });
    q.addEventListener("keydown", ev => {
        if (ev.key === "ArrowDown") { sel = Math.min(list.length - 1, sel + 1); render(); ev.preventDefault(); }
        else if (ev.key === "ArrowUp") { sel = Math.max(0, sel - 1); render(); ev.preventDefault(); }
        else if (ev.key === "Enter") { const it = list[sel >= 0 ? sel : 0] || ufSearch(q.value)[0]; if (it) ufPick(it); }
        else if (ev.key === "Escape") { drop.classList.remove("on"); }
    });
    drop.addEventListener("mousedown", ev => {
        const d = ev.target.closest("div[data-i]");
        if (d) { ufPick(list[+d.dataset.i]); ev.preventDefault(); }
    });
    q.addEventListener("blur", () => setTimeout(() => drop.classList.remove("on"), 150));
    ufRecent();
    ufLatest();
    const t = new URLSearchParams(location.search).get("t");
    const first = t && ufSearch(t)[0];
    if (first) ufPick(first);
    window.addEventListener("resize", () => ufCharts.forEach(c => c.resize()));
}

function ufSearch(s) {
    s = (s || "").trim();
    if (!s) return [];
    const u = s.toUpperCase(), l = s.toLowerCase();
    const scored = [];
    ufIndex.forEach(it => {
        const [tks, en, ko] = it;
        let sc = 0;
        if (tks.some(t => t === u)) sc = 100;
        else if (tks.some(t => t.startsWith(u))) sc = 80;
        else if (ko && ko.startsWith(s)) sc = 70;
        else if (en.toLowerCase().startsWith(l)) sc = 60;
        else if (ko && ko.includes(s)) sc = 50;
        else if (en.toLowerCase().includes(l)) sc = 40;
        if (sc) scored.push([sc, it]);
    });
    return scored.sort((a, b) => b[0] - a[0]).slice(0, 15).map(x => x[1]);
}

async function ufPick(it) {
    const q = document.getElementById("uf-q");
    q.value = ""; q.blur();
    document.getElementById("uf-drop").classList.remove("on");
    const body = document.getElementById("uf-body");
    body.innerHTML = '<p class="placeholder">불러오는 중...</p>';
    try {
        const res = await fetch(`data/us_fin/${it[3]}.json?t=` + Date.now());
        ufCur = await res.json();
    } catch (e) {
        body.innerHTML = '<p class="placeholder">실적을 불러오지 못했습니다.</p>';
        return;
    }
    const tk = it[0][0];
    try {
        const r = JSON.parse(localStorage.getItem("ufRecent") || "[]").filter(x => x !== tk);
        r.unshift(tk); localStorage.setItem("ufRecent", JSON.stringify(r.slice(0, 10)));
    } catch (e) {}
    history.replaceState(null, "", "?t=" + encodeURIComponent(tk));
    ufRecent();
    ufRender();
}

function ufRecent() {
    let r = [];
    try { r = JSON.parse(localStorage.getItem("ufRecent") || "[]"); } catch (e) {}
    const el = document.getElementById("uf-recent");
    el.innerHTML = r.length ? "최근: " + r.map(t => `<button data-t="${t}">${t}</button>`).join("") : "";
    el.onclick = ev => { const t = ev.target.dataset && ev.target.dataset.t; const it = t && ufSearch(t)[0]; if (it) ufPick(it); };
}

// 최근 1주 실적 공시(10-Q·10-K) 기업 — 누르면 그 종목을 보여 줌
function ufLatest() {
    const el = document.getElementById("uf-latest");
    const today = new Date();
    const cut = new Date(today.getTime() - 7 * 864e5).toISOString().slice(0, 10);
    const rows = ufIndex.filter(it => it[4] && it[4] >= cut).sort((a, b) => (b[4] > a[4] ? 1 : b[4] < a[4] ? -1 : (b[6] ?? -1e9) - (a[6] ?? -1e9)));
    if (!rows.length) { el.style.display = "none"; return; }
    el.innerHTML = `<div class="ttl">최근 1주 실적 공시 ${rows.length}개<small>날짜 = SEC 보고서 제출일 · 숫자 = 최근 분기 EPS 전년동기比</small></div>
        <div class="list">${rows.map((it, i) => {
            const y = it[6];
            return `<button data-i="${i}" title="${it[1]} · ${ufLbl(it[5])} 분기 · 매출 ${it[7] == null ? "-" : ufPct(it[7])}"><b>${it[0][0]}</b><span>${it[2] || it[1]}</span>`
                + `<span class="d">${it[4].slice(5).replace("-", "/")}</span><span class="y ${y == null ? "" : y > 0 ? "up" : "down"}">${y == null ? "" : ufPct(y)}</span></button>`;
        }).join("")}</div>`;
    el.onclick = ev => { const b = ev.target.closest("button[data-i]"); if (b) { ufPick(rows[+b.dataset.i]); window.scrollTo({ top: el.offsetTop + el.offsetHeight - 10, behavior: "smooth" }); } };
}

// ── 그리기 ──────────────────────────────────────────────
function ufRender() {
    const d = ufCur, body = document.getElementById("uf-body");
    const hasQ = d.quarter.ends.length > 0 && (d.ttm.rev.some(v => v != null) || d.ttm.ni.some(v => v != null));
    if (!hasQ && ufMode !== "annual") ufMode = "annual";
    const cur = d.currency;
    const T = d.ttm, L = T.ends.length - 1;
    const yo = (arr, i) => (i >= 4 && arr[i] != null && arr[i - 4] ? (arr[i] / Math.abs(arr[i - 4]) - (arr[i - 4] < 0 ? -1 : 1)) * 100 : null);
    const kp = (l, v, sub) => `<div class="uf-kpi"><div class="l">${l}</div><div class="v">${v}</div>${sub ? `<div class="s">${sub}</div>` : ""}</div>`;
    const yoyTxt = (arr) => { const y = yo(arr, L); return y == null ? "" : `전년比 <span class="${y > 0 ? "up" : "down"}">${ufPct(y)}</span>`; };
    const margin = (a, b) => (a != null && b ? a / b * 100 : null);

    body.innerHTML = `
        <div class="uf-head"><h2>${d.name_ko || d.name}</h2><span class="t">${d.tickers.join(" · ")}</span>${d.name_ko ? `<span class="en">${d.name}</span>` : ""}</div>
        <p class="uf-meta">${hasQ ? `최근 분기 ${ufLbl(T.ends[L])} · ` : ""}최근 공시 ${d.last_filed || "-"} · 단위 ${ufUnit(cur)} · ${d.taxonomy}${d.taxonomy === "IFRS" ? " (연간만)" : ""}</p>
        ${hasQ ? `<div class="uf-kpis">
            ${kp("매출 (연환산)", ufAmt(T.rev[L]), yoyTxt(T.rev))}
            ${kp("영업이익 (연환산)", ufAmt(T.op[L]), [yoyTxt(T.op), margin(T.op[L], T.rev[L]) != null ? "이익률 " + margin(T.op[L], T.rev[L]).toFixed(1) + "%" : ""].filter(Boolean).join(" · "))}
            ${kp("순이익 (연환산)", ufAmt(T.ni[L]), yoyTxt(T.ni))}
            ${kp("EPS (연환산)", ufEps(T.eps[L], cur), yoyTxt(T.eps))}
            ${kp("FCF (연환산)", ufAmt(T.fcf[L]), yoyTxt(T.fcf))}
        </div>` : ""}
        <div class="uf-tabs" id="uf-tabs">
            <button data-m="ttm" ${hasQ ? "" : "disabled"}>연환산</button>
            <button data-m="quarter" ${hasQ ? "" : "disabled"}>분기</button>
            <button data-m="annual">연간</button>
        </div>
        <div class="uf-charts">
            <div class="uf-chart wide"><div class="ttl">매출 · 영업이익 · 영업이익률</div><div class="c" id="uf-c1"></div></div>
            <div class="uf-chart"><div class="ttl">순이익 · EPS</div><div class="c" id="uf-c2"></div></div>
            <div class="uf-chart"><div class="ttl">매출 YoY · EPS YoY</div><div class="c" id="uf-c4"></div></div>
            <div class="uf-chart wide"><div class="ttl">영업현금흐름 · CAPEX · FCF</div><div class="c" id="uf-c3"></div></div>
        </div>
        <div class="uf-wrap" id="uf-table"></div>`;
    document.getElementById("uf-tabs").onclick = ev => {
        const m = ev.target.dataset && ev.target.dataset.m;
        if (!m || ev.target.disabled) return;
        ufMode = m;
        try { localStorage.setItem("ufMode", m); } catch (e) {}
        ufDraw();
    };
    ufDraw();
}

function ufDraw() {
    const d = ufCur, cur = d.currency;
    document.querySelectorAll("#uf-tabs button").forEach(b => b.classList.toggle("active", b.dataset.m === ufMode));
    const S = d[ufMode];
    // 앞쪽 빈 구간(연환산은 처음 3개 분기 등) 잘라냄
    let from = S.ends.findIndex((_, i) => S.rev[i] != null || S.ni[i] != null);
    if (from < 0) from = 0;
    const n = S.ends.length;
    const cut = k => S[k].slice(from);
    const x = S.ends.slice(from).map(ufLbl);
    const E8 = v => v == null ? null : +(v / 1e8).toFixed(1);
    const opm = S.ends.slice(from).map((_, i) => { const r = cut("rev")[i], o = cut("op")[i]; return r && o != null ? +(o / r * 100).toFixed(1) : null; });

    ufCharts.forEach(c => c.dispose());
    ufCharts = [];
    const narrow = window.innerWidth < 760;
    const base = (extra) => Object.assign({
        animation: false,
        tooltip: { trigger: "axis" },
        legend: { top: 0, textStyle: { fontSize: narrow ? 10 : 11 } },
        grid: { left: 54, right: 46, top: 30, bottom: 26 },
        xAxis: { type: "category", data: x, axisLabel: { fontSize: 10 } },
        dataZoom: [{ type: "inside" }],
    }, extra);
    const unit = ufUnit(cur);
    const c1 = echarts.init(document.getElementById("uf-c1"));
    c1.setOption(base({
        yAxis: [{ type: "value", name: unit, nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 } },
                { type: "value", name: "%", position: "right", splitLine: { show: false }, nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 } }],
        series: [
            { name: "매출", type: "bar", data: cut("rev").map(E8), itemStyle: { color: "#9FB7D6" } },
            { name: "영업이익", type: "bar", data: cut("op").map(E8), itemStyle: { color: "#14315C" } },
            { name: "영업이익률", type: "line", yAxisIndex: 1, data: opm, symbolSize: 4, lineStyle: { width: 2, color: "#E2A400" }, itemStyle: { color: "#E2A400" } },
        ],
    }));
    const c2 = echarts.init(document.getElementById("uf-c2"));
    c2.setOption(base({
        yAxis: [{ type: "value", name: unit, nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 } },
                { type: "value", name: "EPS", position: "right", splitLine: { show: false }, nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 } }],
        series: [
            { name: "순이익", type: "bar", data: cut("ni").map(E8), itemStyle: { color: "#5B7FB0" } },
            { name: "EPS", type: "line", yAxisIndex: 1, data: cut("eps"), symbolSize: 4, lineStyle: { width: 2, color: "#B4342A" }, itemStyle: { color: "#B4342A" } },
        ],
    }));
    const c3 = echarts.init(document.getElementById("uf-c3"));
    c3.setOption(base({
        yAxis: { type: "value", name: unit, nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 } },
        series: [
            { name: "영업CF", type: "bar", data: cut("cfo").map(E8), itemStyle: { color: "#9FB7D6" } },
            { name: "CAPEX", type: "bar", data: cut("capex").map(v => v == null ? null : -E8(v)), itemStyle: { color: "#C9CDD4" } },
            { name: "FCF", type: "line", data: cut("fcf").map(E8), symbolSize: 4, lineStyle: { width: 2, color: "#2E7D32" }, itemStyle: { color: "#2E7D32" } },
        ],
    }));
    // 매출·EPS 전년동기比(연간은 전년比). EPS는 분모가 작으면 크게 튀어 오른쪽 축을 따로 씀
    const lagC = ufMode === "annual" ? 1 : 4;
    const yoyC = k => S[k].map((v, i) => (i - lagC >= 0 && v != null && S[k][i - lagC] ? +((v - S[k][i - lagC]) / Math.abs(S[k][i - lagC]) * 100).toFixed(1) : null)).slice(from);
    const c4 = echarts.init(document.getElementById("uf-c4"));
    c4.setOption(base({
        tooltip: { trigger: "axis", valueFormatter: v => v == null ? "-" : ufPct(v) },
        yAxis: [{ type: "value", name: "매출 %", nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 } },
                { type: "value", name: "EPS %", position: "right", splitLine: { show: false }, nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 } }],
        series: [
            { name: "매출 YoY", type: "bar", data: yoyC("rev"), itemStyle: { color: "#9FB7D6" } },
            { name: "EPS YoY", type: "line", yAxisIndex: 1, data: yoyC("eps"), symbolSize: 4, connectNulls: false,
              lineStyle: { width: 2, color: "#B4342A" }, itemStyle: { color: "#B4342A" },
              markLine: { silent: true, symbol: "none", data: [{ yAxis: 0 }], lineStyle: { color: "#999", type: "dashed" }, label: { show: false } } },
        ],
    }));
    ufCharts = [c1, c2, c4, c3];

    // 표: 최근 12개(연간은 전부), 오른쪽이 최신
    const k0 = ufMode === "annual" ? from : Math.max(from, n - 12);
    const idx = Array.from({ length: n - k0 }, (_, j) => k0 + j);
    const lag = ufMode === "annual" ? 1 : 4;
    const yoy = (k, i) => { const a = S[k][i], b = S[k][i - lag]; return i - lag >= 0 && a != null && b ? (a - b) / Math.abs(b) * 100 : null; };
    const mg = (k, i) => (S[k][i] != null && S.rev[i] ? S[k][i] / S.rev[i] * 100 : null);
    const row = (lbl, f, cls) => `<tr class="${cls || ""}"><td>${lbl}</td>${idx.map(i => f(i)).join("")}</tr>`;
    const amt = k => i => `<td>${ufAmt(S[k][i], true)}</td>`;
    const pct = f => i => { const v = f(i); return `<td class="${v == null ? "" : v > 0 ? "up" : "down"}">${v == null ? "" : ufPct(v)}</td>`; };
    const plain = f => i => { const v = f(i); return `<td>${v == null ? "" : v.toFixed(1) + "%"}</td>`; };
    const yl = ufMode === "annual" ? "전년比" : "전년동기比";
    document.getElementById("uf-table").innerHTML = `
        <table class="uf-table">
            <thead><tr><th>${ufMode === "ttm" ? "연환산" : ufMode === "quarter" ? "분기" : "연간"} (${ufUnit(cur)})</th>${idx.map(i => `<th>${ufLbl(S.ends[i])}</th>`).join("")}</tr></thead>
            <tbody>
                ${row("매출", amt("rev"))}
                ${row(yl, pct(i => yoy("rev", i)), "sub")}
                ${row("매출총이익", amt("gp"), "grp")}
                ${row("매출총이익률", plain(i => mg("gp", i)), "sub")}
                ${row("영업이익", amt("op"), "grp")}
                ${row(yl, pct(i => yoy("op", i)), "sub")}
                ${row("영업이익률", plain(i => mg("op", i)), "sub")}
                ${row("순이익", amt("ni"), "grp")}
                ${row(yl, pct(i => yoy("ni", i)), "sub")}
                ${row("EPS", i => `<td>${ufEps(S.eps[i], cur, true)}</td>`, "grp")}
                ${row(yl, pct(i => yoy("eps", i)), "sub")}
                ${row("영업현금흐름", amt("cfo"), "grp")}
                ${row("CAPEX", amt("capex"))}
                ${row("FCF", amt("fcf"))}
            </tbody>
        </table>`;
}

// ── 형식 ────────────────────────────────────────────────
function ufLbl(e) { return e ? e.slice(2, 4) + "." + e.slice(5, 7) : ""; }
function ufUnit(cur) { return cur === "USD" ? "억 달러" : `억 ${cur}`; }
function ufAmt(v, bare) {
    if (v == null) return bare ? "" : "-";
    const x = v / 1e8;
    const s = Math.abs(x) >= 100 ? Math.round(x).toLocaleString() : x.toFixed(1);
    return bare ? s : s + `<small style="font-size:.7rem;color:#888;font-weight:400"> 억</small>`;
}
function ufEps(v, cur, bare) { return v == null ? (bare ? "" : "-") : (cur === "USD" ? "$" : "") + v.toFixed(2); }
function ufPct(v) { return `${v > 0 ? "+" : ""}${v.toFixed(1)}%`; }

const ufTopBtn = document.getElementById("scroll-top-btn");
if (ufTopBtn) {
    ufTopBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    window.addEventListener("scroll", () => ufTopBtn.classList.toggle("visible", window.scrollY > 400));
}

ufInit();
