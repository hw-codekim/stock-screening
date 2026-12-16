// 종목서칭 → DAILY (data/daily_page.json, collector/export_daily_page.py) - 2026-12-12
// 상한가 · 거래량 급증(20일 평균 1.5배↑ 또는 거래대금 500억↑) · 시총 상위 20 최근 5거래일 등락률
let dpData = null;

const dpPct = v => v == null ? "-" : `${v > 0 ? "+" : ""}${v.toFixed(2)}%`;
const dpCls = v => v == null ? "" : v > 0 ? "up" : v < 0 ? "down" : "";
const dpCap = v => v == null ? "-" : v >= 10000 ? `${(v / 10000).toFixed(v >= 100000 ? 0 : 1)}조` : `${Math.round(v).toLocaleString()}억`;
const dpTv = v => v == null ? "-" : v >= 10000 ? `${(v / 10000).toFixed(2)}조` : `${Math.round(v).toLocaleString()}억`;
const dpLink = it => `<a href="stock-search.html#${it.code}" class="dp-name">${it.name}</a>`;

async function dpLoad() {
    try { dpData = await (await fetch("data/daily_page.json")).json(); }
    catch (e) { document.getElementById("dp-surge").innerHTML = '<p class="placeholder">데이터를 불러오지 못했습니다.</p>'; return; }
    const r = dpData.rule;
    document.getElementById("dp-date").textContent = `기준일 ${dpData.date} · 갱신 ${dpData.generated_at}`;
    document.getElementById("dp-surge-rule").textContent = `거래량 ${r.avg_n}일 평균 ${r.vol_x}배↑ 또는 거래대금 ${r.tv_min}억↑ · 시총 ${(r.cap_min || 1000).toLocaleString()}억·거래대금 ${r.tv_floor || 10}억 이하 제외 · ${dpData.surge.length}종목`;
    dpUpper();
    dpTheme();
    dpTvcap();
    dpVolmax();
    dpHigap();
    const secs = {};
    dpData.surge.forEach(it => { (secs[it.sec] = secs[it.sec] || []).push(it); });
    const order = Object.keys(secs).sort((a, b) => secs[b].length - secs[a].length);
    document.getElementById("dp-sec").innerHTML = `<option value="">업종 전체</option>` + order.map(s => `<option value="${s}">${s} (${secs[s].length})</option>`).join("");
    document.getElementById("dp-secsum").innerHTML = order.map(s => {
        const a = secs[s], avg = a.reduce((x, it) => x + (it.chg || 0), 0) / a.length, up = a.filter(it => it.chg > 0).length;
        return `<a href="#" class="dp-chip" data-sec="${s}">${s} <b>${a.length}</b> <span class="${dpCls(avg)}">${dpPct(avg)}</span> <i>↑${up}</i></a>`;
    }).join("");
    document.querySelectorAll(".dp-chip").forEach(a => a.addEventListener("click", e => {
        e.preventDefault();
        const sel = document.getElementById("dp-sec");
        sel.value = sel.value === a.dataset.sec ? "" : a.dataset.sec;
        dpSurge();
    }));
    ["dp-cond", "dp-dir", "dp-cap", "dp-sec", "dp-sort"].forEach(id => document.getElementById(id).addEventListener("change", dpSurge));
    document.getElementById("dp-search").addEventListener("input", dpSurge);
    dpSurge();
    dpTop("kospi"); dpTop("kosdaq");
}

function dpUpper() {
    const u = dpData.upper;
    document.getElementById("dp-up-count").textContent = `${u.length}종목`;
    document.getElementById("dp-upper").innerHTML = u.length ? `<table class="dp-table"><thead><tr><th>종목</th><th>업종</th><th>종가</th><th>등락률</th><th>거래대금</th><th>거래량 배수</th><th>시총</th></tr></thead><tbody>
        ${u.map(it => `<tr><td>${dpLink(it)}${it.ipo ? ' <span class="dp-tag">신규상장</span>' : ""}</td><td class="sec">${it.sec}${it.mid ? " · " + it.mid : ""}</td>
            <td>${it.close != null ? it.close.toLocaleString() : "-"}</td><td class="up">${dpPct(it.chg)}</td><td>${dpTv(it.tv)}</td>
            <td>${it.volx != null ? it.volx + "배" : "-"}</td><td>${dpCap(it.cap)}</td></tr>`).join("")}</tbody></table>`
        : '<p class="placeholder">상한가 종목 없음</p>';
}

// 네이버 테마 등락률 상위 8 (2026-12-16 사용자 요청, 5→8)
function dpTheme() {
    const u = dpData.themes || [];
    document.getElementById("dp-theme").innerHTML = u.length ? `<div class="dp-theme-grid">${u.map((th, i) => `<div class="dp-theme">
        <div class="dp-theme-h"><b>${i + 1}. ${th.name}</b> <span class="${dpCls(th.chg)}">${dpPct(th.chg)}</span> <i>↑${th.up ?? "-"} ↓${th.down ?? "-"} · ${th.n}종목</i></div>
        <table class="dp-table"><tbody>${th.stocks.map(it => `<tr><td>${dpLink(it)}</td><td class="${dpCls(it.chg)}">${dpPct(it.chg)}</td><td>${dpTv(it.tv)}</td></tr>`).join("")}</tbody></table>
    </div>`).join("")}</div>` : '<p class="placeholder">데이터 없음</p>';
}

function dpTvcap() {
    const u = dpData.tvcap || [];
    const why = it => it.why ? `<a href="${it.why.url}" target="_blank" rel="noopener">${it.why.t}</a>` : '<span class="none">관련 뉴스 없음</span>';
    document.getElementById("dp-tvcap").innerHTML = u.length ? `<div class="dp-wrap"><table class="dp-table dp-tvcap"><thead><tr><th>#</th><th>종목</th><th>업종</th><th>사유</th><th>등락률</th><th>시총</th><th>20일 평균</th><th>당일</th><th>배수</th><th>시총비</th></tr></thead><tbody>
        ${u.map((it, i) => `<tr${it.fill ? ' class="fill"' : ""}><td class="n">${i + 1}</td><td>${dpLink(it)}<span class="mk">${it.market === "KOSPI" ? "피" : it.market === "KOSDAQ" ? "닥" : ""}</span></td>
            <td class="sec">${it.mid || it.sec}</td><td class="why">${why(it)}</td><td class="${dpCls(it.chg)}">${dpPct(it.chg)}</td><td>${dpCap(it.cap)}</td>
            <td>${it.tv20 != null ? dpTv(it.tv20) : "-"}</td><td>${dpTv(it.tv)}${it.fill ? ' <span class="dp-tag">500억↓</span>' : ""}</td>
            <td class="${it.tvx >= 2 ? "hl" : ""}">${it.tvx != null ? it.tvx + "배" : '<span class="dp-tag">신규</span>'}</td>
            <td class="b">${it.tvcap != null ? it.tvcap.toFixed(1) + "%" : "-"}</td></tr>`).join("")}</tbody></table></div>`
        : '<p class="placeholder">데이터 없음</p>';
}

function dpVolmax() {
    const u = dpData.volmax || [];
    document.getElementById("dp-vmax-rule").textContent = `오늘 거래량 > 직전 ${dpData.rule.vmax_n || 250}거래일 최대 · ${u.length}종목`;
    document.getElementById("dp-volmax").innerHTML = u.length ? `<div class="dp-wrap"><table class="dp-table"><thead><tr><th>#</th><th>종목</th><th>업종</th><th>종가</th><th>등락률</th><th>거래대금</th><th>이전 최대 대비</th><th>이전 최대일</th><th>20일 평균 대비</th><th>시총</th></tr></thead><tbody>
        ${u.map((it, i) => `<tr><td class="n">${i + 1}</td><td>${dpLink(it)}<span class="mk">${it.market === "KOSPI" ? "피" : it.market === "KOSDAQ" ? "닥" : ""}</span></td>
            <td class="sec">${it.sec}${it.mid ? " · " + it.mid : ""}</td><td>${it.close != null ? it.close.toLocaleString() : "-"}</td>
            <td class="${dpCls(it.chg)}">${dpPct(it.chg)}</td><td>${dpTv(it.tv)}</td>
            <td class="${it.pmax >= 2 ? "hl" : ""}">${it.pmax != null ? it.pmax + "배" : "-"}</td><td>${it.pdate ? it.pdate.slice(2).replace(/-/g, "/") : "-"}</td>
            <td>${it.volx != null ? it.volx + "배" : "-"}</td><td>${dpCap(it.cap)}</td></tr>`).join("")}</tbody></table></div>`
        : '<p class="placeholder">해당 종목 없음</p>';
}

function dpHigap() {
    const u = dpData.higap || [];
    document.getElementById("dp-higap").innerHTML = u.length ? `<div class="dp-wrap"><table class="dp-table"><thead><tr><th>#</th><th>종목</th><th>업종</th><th>고가</th><th>종가</th><th>장중 고가 등락률</th><th>종가 등락률</th><th>고가 대비 종가</th><th>거래대금</th><th>시총</th></tr></thead><tbody>
        ${u.map((it, i) => `<tr><td class="n">${i + 1}</td><td>${dpLink(it)}<span class="mk">${it.market === "KOSPI" ? "피" : it.market === "KOSDAQ" ? "닥" : ""}</span></td>
            <td class="sec">${it.sec}${it.mid ? " · " + it.mid : ""}</td><td>${it.high != null ? it.high.toLocaleString() : "-"}</td>
            <td>${it.close != null ? it.close.toLocaleString() : "-"}</td><td class="${dpCls(it.hichg)}">${dpPct(it.hichg)}</td>
            <td class="${dpCls(it.chg)}">${dpPct(it.chg)}</td><td class="down b">${dpPct(it.higap)}</td>
            <td>${dpTv(it.tv)}</td><td>${dpCap(it.cap)}</td></tr>`).join("")}</tbody></table></div>`
        : '<p class="placeholder">데이터 없음</p>';
}

function dpSurge() {
    const cond = document.getElementById("dp-cond").value, dir = document.getElementById("dp-dir").value;
    const cap = +document.getElementById("dp-cap").value, sec = document.getElementById("dp-sec").value;
    const sort = document.getElementById("dp-sort").value, q = document.getElementById("dp-search").value.trim().toLowerCase();
    document.querySelectorAll(".dp-chip").forEach(a => a.classList.toggle("on", a.dataset.sec === sec));
    const rows = dpData.surge.filter(it =>
        (!cond || (cond === "vx" && it.vx) || (cond === "big" && it.big) || (cond === "both" && it.vx && it.big)) &&
        (!dir || (dir === "up" ? it.chg > 0 : it.chg < 0)) && (it.cap || 0) >= cap && (!sec || it.sec === sec) &&
        (!q || it.name.toLowerCase().includes(q) || it.code.includes(q))
    ).sort((a, b) => (b[sort] ?? -1e9) - (a[sort] ?? -1e9));
    const up = rows.filter(it => it.chg > 0).length;
    document.getElementById("dp-count").textContent = `${rows.length}종목 · 상승 ${up} / 하락 ${rows.length - up}`;
    document.getElementById("dp-surge").innerHTML = rows.length ? `<div class="dp-wrap"><table class="dp-table"><thead><tr><th>#</th><th>종목</th><th>업종</th><th>종가</th><th>등락률</th><th>거래대금</th><th>20일 평균 대비</th><th>시총</th></tr></thead><tbody>
        ${rows.map((it, i) => `<tr><td class="n">${i + 1}</td><td>${dpLink(it)}<span class="mk">${it.market === "KOSPI" ? "피" : it.market === "KOSDAQ" ? "닥" : ""}</span></td>
            <td class="sec">${it.sec}${it.mid ? " · " + it.mid : ""}</td><td>${it.close != null ? it.close.toLocaleString() : "-"}</td>
            <td class="${dpCls(it.chg)}">${dpPct(it.chg)}</td><td class="${it.big ? "hl" : ""}">${dpTv(it.tv)}</td>
            <td class="${it.vx ? "hl" : ""}">${it.volx != null ? it.volx + "배" : "-"}</td><td>${dpCap(it.cap)}</td></tr>`).join("")}</tbody></table></div>`
        : '<p class="placeholder">해당 종목 없음</p>';
}

function dpTop(key) {
    const items = (dpData.top_mktcap || {})[key] || [], dates = (dpData.top_dates || []).map(d => d.slice(5).replace("-", "/"));
    document.getElementById(`dp-top-${key}`).innerHTML = items.length ? `<table class="dp-table dp-top"><thead><tr><th>#</th><th>종목</th>${dates.map(d => `<th>${d}</th>`).join("")}<th>5일</th></tr></thead><tbody>
        ${items.map((it, i) => {
            const sum = (it.daily || []).reduce((a, v) => v == null ? a : a * (1 + v / 100), 1);
            const s5 = (sum - 1) * 100;
            return `<tr><td class="n">${i + 1}</td><td>${dpLink(it)}</td>${(it.daily || []).map(v => `<td class="${dpCls(v)}">${dpPct(v)}</td>`).join("")}<td class="${dpCls(s5)} b">${dpPct(s5)}</td></tr>`;
        }).join("")}</tbody></table>` : '<p class="placeholder">데이터 없음</p>';
}

const dpTopBtn = document.getElementById("scroll-top-btn");
if (dpTopBtn) {
    dpTopBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    window.addEventListener("scroll", () => dpTopBtn.classList.toggle("visible", window.scrollY > 400));
}

dpLoad();
