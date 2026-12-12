// 종목검색 — data/search_index.json + data/search/{code}.json (collector/export_stock_search.py)
//          일봉 캔들은 기존 data/stocks/{code}.json(1년) 을 함께 불러 그린다
let ssIndex = [], ssCharts = [], ssSel = -1, ssFinQ = null;   // ssFinQ: 우리 DB 분기 실적(data/stocks/{code}.json financial)
const SS_RECENT_KEY = "ssRecent";

const ssEsc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ssNum = (v, d = 0) => v == null ? "-" : Number(v).toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d });
const ssPct = (v, d = 1) => v == null ? "-" : `${v > 0 ? "+" : ""}${Number(v).toFixed(d)}%`;
const ssCls = v => v == null || v === 0 ? "" : v > 0 ? "up" : "down";
const ssCap = v => v == null ? "-" : v >= 10000 ? `${(v / 10000).toFixed(v >= 100000 ? 0 : 1)}조` : `${ssNum(v)}억`;

async function ssInit() {
    try {
        const d = await (await fetch("data/search_index.json", { cache: "no-cache" })).json();
        ssIndex = d.items.map(([code, name, market, sector]) => ({ code, name, market, sector, key: name.toLowerCase().replace(/\s/g, "") }));
    } catch (e) {
        document.getElementById("ss-body").innerHTML = '<p class="placeholder">종목 목록을 불러오지 못했습니다.</p>';
        return;
    }
    const q = document.getElementById("ss-q"), drop = document.getElementById("ss-drop");
    q.addEventListener("input", () => ssSuggest(q.value));
    q.addEventListener("keydown", e => {
        const items = [...drop.querySelectorAll("div")];
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            ssSel = Math.max(0, Math.min(items.length - 1, ssSel + (e.key === "ArrowDown" ? 1 : -1)));
            items.forEach((el, i) => el.classList.toggle("sel", i === ssSel));
        } else if (e.key === "Enter") {
            const el = items[ssSel >= 0 ? ssSel : 0];
            if (el) ssGo(el.dataset.code);
        } else if (e.key === "Escape") drop.classList.remove("on");
    });
    document.addEventListener("click", e => { if (!e.target.closest(".ss-search")) drop.classList.remove("on"); });
    window.addEventListener("hashchange", () => ssFromHash());
    ssRecent();
    ssFromHash();
}

function ssSuggest(text) {
    const drop = document.getElementById("ss-drop");
    const t = text.trim().toLowerCase().replace(/\s/g, "");
    ssSel = -1;
    if (!t) { drop.classList.remove("on"); return; }
    const hit = ssIndex.filter(x => x.key.includes(t) || x.code.startsWith(t));
    hit.sort((a, b) => (b.key.startsWith(t) || b.code.startsWith(t)) - (a.key.startsWith(t) || a.code.startsWith(t)));   // 앞글자 일치 먼저(시총 순 유지)
    drop.innerHTML = hit.slice(0, 12).map(x =>
        `<div data-code="${x.code}">${ssEsc(x.name)} <small>${x.code} · ${x.market === "KOSPI" ? "코스피" : "코스닥"} · ${ssEsc(x.sector)}</small></div>`).join("")
        || '<div class="ss-empty">검색 결과 없음</div>';
    drop.querySelectorAll("div[data-code]").forEach(el => el.addEventListener("click", () => ssGo(el.dataset.code)));
    drop.classList.add("on");
}

function ssGo(code) {
    document.getElementById("ss-drop").classList.remove("on");
    document.getElementById("ss-q").value = "";
    if (location.hash === "#" + code) ssLoad(code); else location.hash = code;
}

function ssFromHash() {
    const code = location.hash.replace("#", "").trim();
    if (/^[0-9A-Z]{6}$/.test(code)) ssLoad(code);
}

function ssRecent(add) {
    let r = [];
    try { r = JSON.parse(localStorage.getItem(SS_RECENT_KEY) || "[]"); } catch (e) {}
    if (add) { r = [add, ...r.filter(x => x.code !== add.code)].slice(0, 10); try { localStorage.setItem(SS_RECENT_KEY, JSON.stringify(r)); } catch (e) {} }
    const el = document.getElementById("ss-recent");
    el.innerHTML = r.length ? "최근: " + r.map(x => `<button data-code="${x.code}">${ssEsc(x.name)}</button>`).join("") : "";
    el.querySelectorAll("button").forEach(b => b.addEventListener("click", () => ssGo(b.dataset.code)));
}

// 12/12 사용자 요청: 5초 안에 기본 정보부터 — 요약 파일(약 13KB)만 받아 바로 그리고, 일봉·분기 실적(data/stocks)은 이어서 채운다.
// 기본(요약·지표·주가·PER/PBR) 아래 카드는 접어 두고 누르면 펼친다(차트는 펼칠 때 크기 맞춤)
let ssReq = 0;
async function ssLoad(code) {
    const body = document.getElementById("ss-body");
    const my = ++ssReq;
    body.innerHTML = '<p class="placeholder">불러오는 중...</p>';
    let d;
    const stocksP = fetch(`data/stocks/${code}.json`, { cache: "no-cache" }).then(r => r.ok ? r.json() : null).catch(() => null);
    try {
        const a = await fetch(`data/search/${code}.json`, { cache: "no-cache" });
        if (!a.ok) throw new Error("no data");
        d = await a.json();
    } catch (e) {
        body.innerHTML = '<p class="placeholder">이 종목의 데이터가 없습니다.</p>';
        return;
    }
    if (my !== ssReq) return;
    document.title = `${d.name} · 종목검색`;
    ssRecent({ code: d.code, name: d.name });
    ssCharts.forEach(c => c.dispose()); ssCharts = [];
    ssFinQ = null;
    body.innerHTML = ssRender(d, null);
    ssFold(body);
    ssDraw(d, null);
    body.querySelectorAll("a[data-code]").forEach(el => el.addEventListener("click", e => { e.preventDefault(); ssGo(el.dataset.code); }));
    body.querySelectorAll(".ss-tog").forEach(t => t.querySelectorAll("button").forEach(btn => btn.addEventListener("click", e => {
        e.preventDefault(); e.stopPropagation();
        const det = t.closest("details"); if (det) det.open = true;
        t.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === btn));
        document.getElementById(t.dataset.target).innerHTML = ssFinTable(d[btn.dataset.k]);
    })));
    window.scrollTo({ top: 0 });
    const sj = await stocksP;                      // 일봉·분기 실적 — 기본 화면이 뜬 뒤에 채운다
    if (my !== ssReq) return;
    if (sj && sj.price && sj.price.dates && sj.price.dates.length) {
        ssCharts = ssCharts.filter(c => { if (c.getDom().id === "ss-px") { c.dispose(); return false; } return true; });
        ssDrawPrice(d, sj.price);
    }
    if (sj && sj.financial && sj.financial.quarters && sj.financial.quarters.length) {
        ssFinQ = { ...sj.financial, type: sj.rep_type };
        ssDrawQ();
    } else {
        const el = document.getElementById("ss-q"); if (el) el.style.display = "none";
        const em = document.getElementById("ss-q-empty"); if (em) em.style.display = "";
    }
}

// .ss-card.fold → <details> (제목 = summary). 펼칠 때 안의 차트 크기를 다시 맞춘다
function ssFold(body) {
    body.querySelectorAll(".ss-card.fold").forEach(card => {
        const det = document.createElement("details");
        det.className = card.className;
        const sum = document.createElement("summary");
        sum.appendChild(card.querySelector("h3"));
        det.appendChild(sum);
        while (card.firstChild) det.appendChild(card.firstChild);
        card.replaceWith(det);
        det.addEventListener("toggle", () => {
            if (!det.open) return;
            det.querySelectorAll(".ss-chart").forEach(el => { const c = echarts.getInstanceByDom(el); if (c) c.resize(); });
        });
    });
}

function ssKpi(l, v, sub) { return `<div class="ss-kpi"><div class="l">${l}</div><div class="v">${v}${sub ? `<small>${sub}</small>` : ""}</div></div>`; }

function ssRender(d, px) {
    const mk = d.market === "KOSPI" ? "코스피" : "코스닥";
    const ps = d.val && d.val.per_stat, bs = d.val && d.val.pbr_stat;
    const head = `
    <div class="ss-head"><h2>${ssEsc(d.name)}</h2><span class="code">${d.code}</span>
        <span class="px">${ssNum(d.close)}원</span><span class="${ssCls(d.chg)}">${ssPct(d.chg, 2)}</span>
        <span class="code">${d.asof} 종가</span></div>
    <div class="ss-tags"><span>${mk}</span><span>${ssEsc(d.sector)} › ${ssEsc((d.mid || "").replace(/_/g, " "))}</span>
        <a href="https://finance.naver.com/item/main.naver?code=${d.code}" target="_blank" rel="noopener">네이버</a>
        <a href="https://dart.fss.or.kr/dsab001/main.do?autoSearch=true&textCrpNm=${encodeURIComponent(d.name)}" target="_blank" rel="noopener">DART</a>
        ${d.company ? `<a href="company/${d.code}.html">기업분석 페이지</a>` : ""}</div>
    <div class="ss-kpis">
        ${ssKpi("시가총액", ssCap(d.cap))}
        ${ssKpi("PER", d.per == null ? "-" : d.per.toFixed(1), ps ? `3년 평균 ${ps.avg.toFixed(1)}` : "")}
        ${ssKpi("12M PER", d.fwd_per == null ? "-" : d.fwd_per.toFixed(1), "컨센서스")}
        ${ssKpi("PBR", d.pbr == null ? "-" : d.pbr.toFixed(2), bs ? `3년 평균 ${bs.avg.toFixed(2)}` : "")}
        ${ssKpi("ROE", d.roe == null ? "-" : d.roe.toFixed(1) + "%", "최근 연간")}
        ${ssKpi("배당수익률", d.dvr == null ? "-" : d.dvr.toFixed(2) + "%")}
        ${ssKpi("외국인", d.frgn == null ? "-" : d.frgn.toFixed(1) + "%")}
        ${ssKpi("52주 고/저", `${ssNum(d.hi52)}`, `/ ${ssNum(d.lo52)}`)}
        ${ssKpi("1개월", `<span class="${ssCls(d.r1m)}">${ssPct(d.r1m)}</span>`)}
        ${ssKpi("3개월", `<span class="${ssCls(d.r3m)}">${ssPct(d.r3m)}</span>`)}
        ${ssKpi("1년", `<span class="${ssCls(d.r1y)}">${ssPct(d.r1y)}</span>`)}
    </div>
    ${(d.summary && d.summary.length) || d.product ? `<div class="ss-sum">${(d.summary || []).map(ssEsc).join("<br>")}
        ${d.product ? `<div class="prod">주요 제품: ${ssEsc(d.product)}</div>` : ""}</div>` : ""}`;

    const valStat = (s, nm, dg) => s ? `<div class="ss-stat">${nm} 현재 <b>${s.cur.toFixed(dg)}</b> · 3년 평균 ${s.avg.toFixed(dg)} · 범위 ${s.min.toFixed(dg)}~${s.max.toFixed(dg)} · 3년 중 하위 <b>${s.pct}%</b></div>` : "";
    const cards = [];
    cards.push(`<div class="ss-card wide"><h3>주가 <small id="ss-px-sub">${d.has_chart ? "최근 1년 일봉 · 20·50·150일선" : "최근 3년 주간 종가"}</small></h3><div id="ss-px" class="ss-chart"></div></div>`);
    cards.push(`<div class="ss-card"><h3>PER 추이 <small>3년 · 주간 종가 ÷ 최근 4분기 EPS</small></h3>
        ${d.val && ps ? `<div id="ss-per" class="ss-chart sm"></div>${valStat(ps, "PER", 1)}` : '<p class="ss-empty">계산할 수 있는 EPS가 없습니다(적자 또는 실적 없음).</p>'}</div>`);
    cards.push(`<div class="ss-card"><h3>PBR 추이 <small>3년 · 주간 종가 ÷ BPS</small></h3>
        ${d.val && bs ? `<div id="ss-pbr" class="ss-chart sm"></div>${valStat(bs, "PBR", 2)}` : '<p class="ss-empty">BPS 데이터가 없습니다.</p>'}</div>`);
    cards.push(`<div class="ss-card fold wide"><h3>분기 실적 <small>최근 12개 분기 · 억원 · 막대 = 매출·영업이익, 선 = 영업이익률</small></h3>
        <div id="ss-q" class="ss-chart sm"></div><p id="ss-q-empty" class="ss-empty" style="display:none">분기 실적 데이터가 없습니다.</p></div>`);
    cards.push(`<div class="ss-card fold wide"><h3>투자지표·연간 실적 <small>네이버 실적분석 · 억원 · E = 컨센서스</small>
        <span class="ss-tog" data-target="ss-fin"><button data-k="annual" class="on">연간</button><button data-k="quarter">분기</button></span></h3>
        <div id="ss-fin" class="ss-tbl-wrap">${ssFinTable(d.annual)}</div></div>`);
    cards.push(`<div class="ss-card fold"><h3>배당 <small>주당배당금(원) · 현재 배당수익률 ${d.dvr == null ? "-" : d.dvr.toFixed(2) + "%"}</small></h3>
        ${d.annual && d.annual.rows["주당배당금"] && d.annual.rows["주당배당금"].some(v => v) ? '<div id="ss-div" class="ss-chart sm"></div>' : '<p class="ss-empty">배당 기록이 없습니다.</p>'}</div>`);
    cards.push(`<div class="ss-card fold"><h3>수주잔고 <small>DART 분기 보고서</small></h3>
        ${d.backlog ? '<div id="ss-bl" class="ss-chart sm"></div>' : '<p class="ss-empty">수주잔고를 공시하지 않는 종목입니다.</p>'}</div>`);
    cards.push(`<div class="ss-card fold"><h3>최대주주 및 특수관계인 <small>${d.holders.length ? `${d.holders[0].dt} 기준 · 합계 ${d.holders_total == null ? "-" : d.holders_total.toFixed(2) + "%"}` : ""}</small></h3>
        ${d.holders.length ? `<div class="ss-tbl-wrap"><table class="ss-tbl"><thead><tr><th>이름</th><th>관계</th><th>지분</th><th>기초 대비</th></tr></thead><tbody>
        ${d.holders.map(h => `<tr><td>${ssEsc(h.nm)}</td><td class="l">${ssEsc(h.rel || "")}</td><td>${h.ratio == null ? "-" : h.ratio.toFixed(2) + "%"}</td>
            <td class="${ssCls((h.ratio ?? 0) - (h.ratio_bf ?? 0))}">${h.ratio != null && h.ratio_bf != null && h.ratio !== h.ratio_bf ? `${(h.ratio - h.ratio_bf) > 0 ? "+" : ""}${(h.ratio - h.ratio_bf).toFixed(2)}%p` : "-"}</td></tr>`).join("")}
        </tbody></table></div>` : '<p class="ss-empty">데이터가 없습니다.</p>'}</div>`);
    cards.push(`<div class="ss-card fold"><h3>지분 변동 공시 <small>최근 1년 대량보유·임원 소유 보고</small></h3>
        ${d.disclosures.length ? `<div class="ss-tbl-wrap"><table class="ss-tbl"><thead><tr><th>날짜</th><th>보고자</th><th>보고서</th><th>지분</th></tr></thead><tbody>
        ${d.disclosures.map(x => `<tr><td>${x.dt.slice(2)}</td><td class="l">${ssEsc(x.flr || "")}</td>
            <td class="l"><a href="https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${x.rcp}" target="_blank" rel="noopener">${ssEsc((x.nm || "").replace("주식등의", "").replace("특정증권등소유상황보고서", " 소유보고"))}</a>${x.why ? ` <small>${ssEsc(x.why)}</small>` : ""}</td>
            <td>${x.bf != null && x.af != null && (x.bf || x.af) ? `${x.bf}→${x.af}%` : "-"}</td></tr>`).join("")}
        </tbody></table></div>` : '<p class="ss-empty">최근 1년 지분 공시가 없습니다.</p>'}</div>`);
    cards.push(`<div class="ss-card fold"><h3>증자·주식 발행 이력 <small>DART 증자(감자) 현황 · 유상증자 강조</small></h3>
        ${d.capital.length ? `<div class="ss-tbl-wrap"><table class="ss-tbl"><thead><tr><th>날짜</th><th>형태</th><th>주식</th><th>수량</th><th>발행가</th></tr></thead><tbody>
        ${d.capital.map(x => `<tr class="${/유상|전환|신주인수/.test(x.kind) ? "hl" : ""}"><td>${x.dt}</td><td class="l">${ssEsc(x.kind)}</td><td>${ssEsc(x.stock || "")}</td>
            <td>${ssNum(x.qty)}</td><td>${x.price ? ssNum(x.price) : "-"}</td></tr>`).join("")}
        </tbody></table></div>` : '<p class="ss-empty">공시된 증자 이력이 없습니다.</p>'}</div>`);
    cards.push(`<div class="ss-card fold"><h3>증권사 리포트 <small>최근 2년 · <a href="https://finance.naver.com/research/company_list.naver?searchType=itemCode&itemCode=${d.code}" target="_blank" rel="noopener">네이버 리서치에서 보기</a></small></h3>
        ${d.reports.length ? `<div class="ss-tbl-wrap"><table class="ss-tbl"><thead><tr><th>날짜</th><th>제목</th><th>목표가</th><th>의견</th></tr></thead><tbody>
        ${d.reports.map(x => `<tr><td>${x.dt.slice(2)}</td><td class="l">${ssEsc(x.title || "")}${x.an ? ` <small>${ssEsc(x.an)}</small>` : ""}</td>
            <td>${x.tp ? ssNum(x.tp) : "-"}</td><td>${ssEsc(x.op || "-")}</td></tr>`).join("")}
        </tbody></table></div>` : '<p class="ss-empty">최근 2년 리포트가 없습니다.</p>'}</div>`);
    cards.push(`<div class="ss-card fold wide"><h3>유사 종목 <small>${ssEsc((d.mid || "").replace(/_/g, " "))} 시총 상위 · 이름을 누르면 이동</small></h3>
        ${d.similar.length ? `<div class="ss-tbl-wrap"><table class="ss-tbl"><thead><tr><th>종목</th><th>시총</th><th>PER</th><th>PBR</th><th>ROE</th><th>배당</th><th>1개월</th><th>3개월</th></tr></thead><tbody>
        <tr class="hl"><td><b>${ssEsc(d.name)}</b></td><td>${ssCap(d.cap)}</td><td>${d.per ?? "-"}</td><td>${d.pbr ?? "-"}</td><td>${d.roe == null ? "-" : d.roe.toFixed(1) + "%"}</td>
            <td>${d.dvr == null ? "-" : d.dvr + "%"}</td><td class="${ssCls(d.r1m)}">${ssPct(d.r1m)}</td><td class="${ssCls(d.r3m)}">${ssPct(d.r3m)}</td></tr>
        ${d.similar.map(x => `<tr><td><a href="#${x.code}" data-code="${x.code}">${ssEsc(x.name)}</a></td><td>${ssCap(x.cap)}</td><td>${x.per ?? "-"}</td><td>${x.pbr ?? "-"}</td>
            <td>${x.roe == null ? "-" : x.roe.toFixed(1) + "%"}</td><td>${x.dvr == null ? "-" : x.dvr + "%"}</td>
            <td class="${ssCls(x.r1m)}">${ssPct(x.r1m)}</td><td class="${ssCls(x.r3m)}">${ssPct(x.r3m)}</td></tr>`).join("")}
        </tbody></table></div>` : '<p class="ss-empty">같은 업종 종목이 없습니다.</p>'}</div>`);
    return head + `<div class="ss-grid">${cards.join("")}</div>`;
}

function ssFinTable(f) {
    if (!f || !f.p) return '<p class="ss-empty">실적 데이터가 없습니다.</p>';
    const est = f.p.map(p => p.endsWith("E"));
    const pctRows = new Set(["영업이익률", "ROE", "부채비율"]), dRows = new Set(["PER", "PBR"]);
    const fmt = (k, v) => v == null ? "-" : pctRows.has(k) ? v.toFixed(1) + "%" : dRows.has(k) ? v.toFixed(2) : ssNum(v);
    return `<table class="ss-tbl"><thead><tr><th></th>${f.p.map((p, i) => `<th class="${est[i] ? "est" : ""}">${p}</th>`).join("")}</tr></thead><tbody>
        ${Object.entries(f.rows).map(([k, vs]) => `<tr><td>${k}</td>${vs.map((v, i) =>
            `<td class="${est[i] ? "est" : ""} ${["영업이익", "당기순이익"].includes(k) && v < 0 ? "down" : ""}">${fmt(k, v)}</td>`).join("")}</tr>`).join("")}
    </tbody></table>`;
}

function ssMk(id) {
    const el = document.getElementById(id);
    if (!el || !window.echarts) return null;
    const c = echarts.init(el);
    ssCharts.push(c);
    return c;
}

function ssDraw(d, px) {
    const axis = { axisLabel: { fontSize: 10, color: "#777" }, axisLine: { lineStyle: { color: "#ccc" } } };
    const yv = { type: "value", scale: true, axisLabel: { fontSize: 10, color: "#777" }, splitLine: { lineStyle: { color: "#eee" } } };
    ssDrawPrice(d, px);
    // PER·PBR 추이: 평균선 + 현재
    ssDrawRest(d);
}

function ssDrawPrice(d, px) {
    const axis = { axisLabel: { fontSize: 10, color: "#777" }, axisLine: { lineStyle: { color: "#ccc" } } };
    const yv = { type: "value", scale: true, axisLabel: { fontSize: 10, color: "#777" }, splitLine: { lineStyle: { color: "#eee" } } };
    const cp = ssMk("ss-px");
    if (cp && px && px.dates && px.dates.length) {
        const ma = (k, color) => ({ name: k.replace("ma", "") + "일", type: "line", data: px[k], showSymbol: false, lineStyle: { width: 1.2, color }, itemStyle: { color } });
        cp.setOption({
            animation: false, legend: { top: 0, left: 0, textStyle: { fontSize: 11 }, itemWidth: 14, itemHeight: 3 },
            tooltip: { trigger: "axis", axisPointer: { type: "cross" } },
            axisPointer: { link: [{ xAxisIndex: "all" }] },
            grid: [{ left: 56, right: 12, top: 26, height: "62%" }, { left: 56, right: 12, top: "76%", height: "16%" }],
            xAxis: [{ type: "category", data: px.dates, ...axis, axisLabel: { show: false } },
                    { type: "category", data: px.dates, gridIndex: 1, ...axis, axisLabel: { fontSize: 10, color: "#777", formatter: v => v.slice(2, 7).replace("-", "/") } }],
            yAxis: [{ ...yv }, { ...yv, gridIndex: 1, splitNumber: 2, axisLabel: { show: false } }],
            series: [
                { name: "일봉", type: "candlestick", data: px.dates.map((_, i) => [px.open[i], px.close[i], px.low[i], px.high[i]]),
                  itemStyle: { color: "#D32F2F", color0: "#1565C0", borderColor: "#D32F2F", borderColor0: "#1565C0" } },
                ma("ma20", "#F2A600"), ma("ma50", "#00A86B"), ma("ma150", "#7B4FC9"),
                { name: "거래량", type: "bar", xAxisIndex: 1, yAxisIndex: 1, data: px.volume, itemStyle: { color: "#B8C4D6" } },
            ],
        });
    } else if (cp && d.val) {
        cp.setOption({ animation: false, tooltip: { trigger: "axis" }, grid: { left: 56, right: 12, top: 14, bottom: 26 },
            xAxis: { type: "category", data: d.val.d, ...axis }, yAxis: yv,
            series: [{ type: "line", data: d.val.c, showSymbol: false, lineStyle: { width: 1.6, color: "#14315C" } }] });
    }
}

function ssDrawRest(d) {
    const axis = { axisLabel: { fontSize: 10, color: "#777" }, axisLine: { lineStyle: { color: "#ccc" } } };
    const yv = { type: "value", scale: true, axisLabel: { fontSize: 10, color: "#777" }, splitLine: { lineStyle: { color: "#eee" } } };
    const band = (id, key, st, color, dg) => {
        const c = ssMk(id);
        if (!c || !st) return;
        c.setOption({
            animation: false, tooltip: { trigger: "axis", valueFormatter: v => v == null ? "-" : Number(v).toFixed(dg) },
            grid: { left: 44, right: 50, top: 14, bottom: 24 },
            xAxis: { type: "category", data: d.val.d, ...axis, axisLabel: { fontSize: 10, color: "#777", formatter: v => v.slice(2, 7).replace("-", "/") } },
            yAxis: [{ ...yv }, { ...yv, position: "right", splitLine: { show: false }, axisLabel: { fontSize: 10, color: "#aaa", formatter: v => ssNum(v) } }],
            series: [
                { name: key.toUpperCase(), type: "line", data: d.val[key], showSymbol: false, connectNulls: false, lineStyle: { width: 1.8, color }, itemStyle: { color },
                  markLine: { silent: true, symbol: "none", lineStyle: { type: "dashed", color: "#9CA3AF" },
                              label: { fontSize: 10, color: "#6B7280", formatter: `평균 ${st.avg.toFixed(dg)}` }, data: [{ yAxis: st.avg }] } },
                { name: "주가", type: "line", yAxisIndex: 1, data: d.val.c, showSymbol: false, lineStyle: { width: 1, color: "#C5CCD6" }, itemStyle: { color: "#C5CCD6" } },
            ],
        });
    };
    if (d.val) { band("ss-per", "per", d.val.per_stat, "#D9534F", 1); band("ss-pbr", "pbr", d.val.pbr_stat, "#257DE0", 2); }
    ssDrawExtra(d);
}

// 분기 실적 (우리 DB, 2017~) — 최근 12개 분기. data/stocks 가 도착한 뒤 그린다
function ssDrawQ() {
    const axis = { axisLabel: { fontSize: 10, color: "#777" }, axisLine: { lineStyle: { color: "#ccc" } } };
    const yv = { type: "value", scale: true, axisLabel: { fontSize: 10, color: "#777" }, splitLine: { lineStyle: { color: "#eee" } } };
    const cq = ssMk("ss-q");
    if (cq && ssFinQ) {
        const n = Math.min(12, ssFinQ.quarters.length), sl = a => (a || []).slice(-n);
        const q = sl(ssFinQ.quarters).map(x => `${x.slice(2, 4)}.${x.slice(4, 5)}Q`);
        cq.setOption({ animation: false, legend: { top: 0, left: 0, textStyle: { fontSize: 11 }, itemWidth: 12, itemHeight: 8 },
            tooltip: { trigger: "axis" }, grid: { left: 60, right: 44, top: 28, bottom: 24 },
            xAxis: { type: "category", data: q, ...axis },
            yAxis: [{ ...yv, scale: false, axisLabel: { fontSize: 10, color: "#777", formatter: v => ssNum(v) } },
                    { ...yv, scale: false, position: "right", splitLine: { show: false }, axisLabel: { fontSize: 10, color: "#aaa", formatter: v => v + "%" } }],
            series: [
                { name: "매출", type: "bar", data: sl(ssFinQ.revenue), itemStyle: { color: "#B8C9E0" } },
                { name: "영업이익", type: "bar", data: sl(ssFinQ.op_income).map(v => ({ value: v, itemStyle: { color: v < 0 ? "#1565C0" : "#D32F2F" } })), itemStyle: { color: "#D32F2F" } },
                { name: "영업이익률", type: "line", yAxisIndex: 1, data: sl(ssFinQ.opm), showSymbol: true, symbolSize: 4, lineStyle: { width: 1.6, color: "#14315C" }, itemStyle: { color: "#14315C" } },
            ] });
    }
}

function ssDrawExtra(d) {
    const axis = { axisLabel: { fontSize: 10, color: "#777" }, axisLine: { lineStyle: { color: "#ccc" } } };
    const yv = { type: "value", scale: true, axisLabel: { fontSize: 10, color: "#777" }, splitLine: { lineStyle: { color: "#eee" } } };
    const cd = ssMk("ss-div");
    if (cd && d.annual) {
        const dps = d.annual.rows["주당배당금"];
        cd.setOption({ animation: false, tooltip: { trigger: "axis" }, grid: { left: 50, right: 10, top: 14, bottom: 24 },
            xAxis: { type: "category", data: d.annual.p, ...axis }, yAxis: yv,
            series: [{ type: "bar", data: dps.map((v, i) => ({ value: v, itemStyle: { color: d.annual.p[i].endsWith("E") ? "#C5CCD6" : "#00A86B" } })),
                       label: { show: true, position: "top", fontSize: 10, formatter: p => p.value ? ssNum(p.value) : "" } }] });
    }
    // 수주잔고
    const cb = ssMk("ss-bl");
    if (cb && d.backlog) {
        cb.setOption({ animation: false, tooltip: { trigger: "axis", valueFormatter: v => `${ssNum(v, 1)} ${d.backlog.unit}` }, grid: { left: 56, right: 10, top: 14, bottom: 24 },
            xAxis: { type: "category", data: d.backlog.q, ...axis }, yAxis: { ...yv, scale: false },
            series: [{ type: "bar", data: d.backlog.v, itemStyle: { color: "#14315C" } }] });
    }
}

window.addEventListener("resize", () => ssCharts.forEach(c => c.resize()));
const ssTop = document.getElementById("scroll-top-btn");
if (ssTop) {
    ssTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    window.addEventListener("scroll", () => ssTop.classList.toggle("visible", window.scrollY > 400));
}
ssInit();
