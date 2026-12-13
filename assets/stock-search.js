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

// 12/12: 다른 페이지(TODAY 등)에서 넘어오면 그 주소를 기억해 '← 돌아가기' 버튼으로 되돌아간다
function ssBackInit() {
    const KEY = "ss_back_url";
    let from = "";
    try {
        const ref = document.referrer ? new URL(document.referrer) : null;
        if (ref && ref.origin === location.origin && !/stock-search\.html/.test(ref.pathname)) {
            from = ref.href; sessionStorage.setItem(KEY, from);
        } else from = sessionStorage.getItem(KEY) || "";
    } catch (e) {}
    const b = document.getElementById("ss-back");
    if (!b || !from) return;
    const file = new URL(from).pathname.split("/").pop() || "index.html";
    const a = [...document.querySelectorAll(".site-nav a")].find(x => (x.getAttribute("href") || "").split("#")[0] === file);
    b.textContent = "← " + (a ? a.textContent.trim() : "이전 페이지") + "로";
    b.href = from;
    b.style.display = "";
}
document.addEventListener("DOMContentLoaded", ssBackInit);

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
    body.querySelectorAll(".ss-tog[data-target]").forEach(t => t.querySelectorAll("button").forEach(btn => btn.addEventListener("click", e => {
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
    window.ssCur = d;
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
    cards.push(`<div class="ss-card wide"><h3>주가 <small id="ss-px-sub">${d.has_chart ? "최근 1년 일봉 · 20·50·150일선" : "최근 3년 주간 종가"}${ssChText(d.ch)}</small></h3><div id="ss-px" class="ss-chart"></div></div>`);
    cards.push(`<div class="ss-card"><h3>PER 추이 <small>3년 · 주간 종가 ÷ 최근 4분기 EPS</small></h3>
        ${d.val && ps ? `<div id="ss-per" class="ss-chart sm"></div>${valStat(ps, "PER", 1)}` : '<p class="ss-empty">계산할 수 있는 EPS가 없습니다(적자 또는 실적 없음).</p>'}</div>`);
    cards.push(`<div class="ss-card"><h3>PBR 추이 <small>3년 · 주간 종가 ÷ BPS</small></h3>
        ${d.val && bs ? `<div id="ss-pbr" class="ss-chart sm"></div>${valStat(bs, "PBR", 2)}` : '<p class="ss-empty">BPS 데이터가 없습니다.</p>'}</div>`);
    cards.push(`<div class="ss-card wide"><h3>매출 비중 <small>DART 매출실적 표${d.sales_mix && d.sales_mix.period ? " · " + ssEsc(d.sales_mix.period) : ""}</small></h3>${ssMixHtml(d.sales_mix)}</div>`);
    if (d.sales_mix && d.sales_mix.qs && d.sales_mix.qs.items.length) cards.push(`<div class="ss-card wide"><h3>분기별 매출 비중 <small>DART 매출실적 표 · 누적 차감으로 분기값 계산 · 비중 = 그 분기 합계 대비</small>
        <span class="ss-tog" id="ss-qs-tog"><button class="on" data-m="p">비중</button><button data-m="v">금액(억)</button></span></h3>
        <div class="ss-tbl-wrap" id="ss-qs">${ssQsTable(d.sales_mix.qs, "p")}</div></div>`);
    if (d.sales_mix && d.sales_mix.qs && d.sales_mix.qs.pr) cards.push(`<div class="ss-card wide"><h3>원재료·판매 단가 <small>DART 가격변동추이 · 분기 추정 · 공시한 회사만</small></h3>
        <div class="ss-tbl-wrap">${ssPrTable(d.sales_mix.qs.pr)}</div>
        <p class="ss-stat">공시는 1분기·반기·3분기·연간 누적 평균가 → 분기 물량이 같다고 보고 차감해 분기 단가를 추정(예: 2분기 ≈ 2×반기 평균 − 1분기). 범위를 크게 벗어난 값은 비움. '시점가' 표시 품목(출고가·약가 등)은 차감 없이 보고서 값 그대로. 단위가 '원'만 적힌 품목은 회사 공시가 수량 단위를 밝히지 않은 것. 마지막 열은 직전 분기 대비.</p></div>`);
    if (d.sales_mix && d.sales_mix.qs && d.sales_mix.qs.cp) cards.push(`<div class="ss-card wide"><h3>생산능력·가동률 <small>DART 생산 및 설비 · 분기 · 공시한 회사만</small></h3>
        <div class="ss-tbl-wrap">${ssCpTable(d.sales_mix.qs.cp)}</div>
        <p class="ss-stat">누적 공시를 차감해 분기 값으로 환산(자동 종목분석과 같은 계산). 가동률 90%↑ 빨강, 70% 미만 파랑. 단위는 회사 공시 그대로(수량·금액 등).</p></div>`);
    cards.push(`<div class="ss-card wide"><h3>분기 실적 <small>우리 DB · 최근 12개 분기 · 억원 · 막대 = 매출·영업이익, 선 = OPM·매출총이익률·판관비율</small></h3>
        ${d.fq ? `<div id="ss-fq" class="ss-chart sm"></div><div class="ss-tbl-wrap">${ssFqTable(d.fq)}</div>` : '<p class="ss-empty">분기 실적 데이터가 없습니다.</p>'}</div>`);
        if (d.fq && d.fq.fl) cards.push(`<div class="ss-card wide"><h3>성장률 흐름 <small>2018~ 연환산(최근 4개 분기 합) · 막대 = 매출·영업이익(같은 축) · 선 = 영업이익률(오른쪽)</small></h3>
        <div id="ss-g" class="ss-chart"></div><div class="ss-tbl-wrap" id="ss-g-tbl"></div>
        <p class="ss-stat">연환산 = 그 분기까지 최근 4개 분기 합. 계절성·일회성이 걸러져 매출·이익의 추세가 보인다. 출처: 우리 DB 분기 실적(연결 우선). 실적이 2018년 이후부터 있는 종목은 있는 분기부터 그림.</p></div>`);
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
    cards.push(`<div class="ss-card fold"><h3>IR 자료 <small>KRX KIND IR자료실 · <a href="https://kind.krx.co.kr/corpgeneral/irschedule.do?method=searchIRScheduleMain&gubun=iRMaterials" target="_blank" rel="noopener">KIND에서 보기</a></small></h3>
        ${(d.ir || []).length ? `<div class="ss-tbl-wrap"><table class="ss-tbl"><thead><tr><th>날짜</th><th>제목</th><th>자료</th></tr></thead><tbody>
        ${d.ir.map(x => `<tr><td>${(x.dt || "").slice(2)}</td><td class="l">${ssEsc(x.title || "")}</td>
            <td class="l">${(x.files || []).map(f => `<a href="${ssEsc(f.u)}" target="_blank" rel="noopener" title="${ssEsc(f.n)}">${ssEsc(f.n.length > 34 ? f.n.slice(0, 32) + "…" : f.n)}</a>`).join("<br>") || "-"}</td></tr>`).join("")}
        </tbody></table></div>` : '<p class="ss-empty">KIND에 올라온 IR 자료가 없습니다.</p>'}</div>`);
    if ((d.research || []).length) cards.push(`<div class="ss-card fold wide"><h3>증권사 리포트 요약 <small>네이버 증권 리서치 · 최근 1년 ${d.research.length}건 · 제목을 누르면 요약</small></h3>
        <div class="ss-tbl-wrap"><table class="ss-tbl"><thead><tr><th>날짜</th><th>증권사</th><th>제목 · 요약</th><th>목표가</th><th>의견</th></tr></thead><tbody>
        ${d.research.map(x => `<tr><td>${(x.dt || "").slice(2)}</td><td>${ssEsc(x.br || "")}</td>
            <td class="l"><details><summary>${ssEsc(x.title || "")}${x.pdf ? ` <a href="${ssEsc(x.pdf)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">PDF</a>` : ""}</summary><p style="margin:.4em 0;white-space:normal;line-height:1.55">${ssEsc(x.sum || "요약 없음")}</p></details></td>
            <td>${ssTp(x)}</td><td>${ssEsc(x.op || "-")}</td></tr>`).join("")}
        </tbody></table></div></div>`);
    cards.push(`<div class="ss-card fold"><h3>증권사 리포트 <small>최근 2년 · <a href="https://finance.naver.com/research/company_list.naver?searchType=itemCode&itemCode=${d.code}" target="_blank" rel="noopener">네이버 리서치에서 보기</a></small></h3>
        ${d.reports.length ? `<div class="ss-tbl-wrap"><table class="ss-tbl"><thead><tr><th>날짜</th><th>제목</th><th>목표가</th><th>의견</th></tr></thead><tbody>
        ${d.reports.map(x => `<tr><td>${x.dt.slice(2)}</td><td class="l">${ssEsc(x.title || "")}${x.an ? ` <small>${ssEsc(x.an)}</small>` : ""}</td>
            <td>${ssTp(x)}</td><td>${ssEsc(x.op || "-")}</td></tr>`).join("")}
        </tbody></table></div>` : '<p class="ss-empty">최근 2년 리포트가 없습니다.</p>'}</div>`);
    cards.push(`<div class="ss-card fold"><h3>수급 최근 10일 <small>순매수 억원 · 기관 = 금융투자+투신+사모+연기금 등</small></h3>${ssFlowTable(d.flow)}</div>`);
    cards.push(`<div class="ss-card fold"><h3>공매도·대차·신용 <small>최근 10일 · KIS · CFD는 종목별 공개 자료 없음</small></h3>${ssShortTable(d)}</div>`);
    cards.push(`<div class="ss-card fold wide"><h3>최근 뉴스 <small>네이버 종목 뉴스 ${d.news.length ? `· 최근 ${d.news[0].dt.slice(5)}` : ""}</small></h3>
        ${d.news.length ? `<ul class="ss-news">${d.news.map(x => `<li><a href="${ssEsc(x.url)}" target="_blank" rel="noopener">${ssEsc(x.title)}</a> <small>${ssEsc(x.press || "")} · ${ssEsc(x.dt.slice(5))}</small></li>`).join("")}</ul>` : '<p class="ss-empty">최근 뉴스가 없습니다.</p>'}</div>`);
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

// 목표가: 직전 목표가 대비 상향 ▲ / 하향 ▼ / 유지
function ssTp(x) {
    if (!x.tp) return x.prev_tp ? `<span class="ss-mute" title="직전 목표가">(${ssNum(x.prev_tp)})</span>` : "-";
    if (!x.prev_tp || x.prev_tp === x.tp) return `${ssNum(x.tp)}${x.prev_tp ? ' <small class="ss-mute">유지</small>' : ""}`;
    const up = x.tp > x.prev_tp, pct = (x.tp / x.prev_tp - 1) * 100;
    return `${ssNum(x.tp)} <span class="${up ? "up" : "down"}" title="직전 ${ssNum(x.prev_tp)}">${up ? "▲상향" : "▼하향"} ${pct > 0 ? "+" : ""}${pct.toFixed(0)}%</span>`;
}

const SS_DOWN_ST = { above: "하락채널 돌파 후 상단 위", back: "하락채널 돌파 후 복귀", in: "하락채널 안" };
const SS_RISE_ST = { low: "상승채널 하단 근처", mid: "상승채널 중간", high: "상승채널 상단 근처·위", break: "상승채널 지지선 이탈" };
function ssChText(ch) {
    if (!ch) return "";
    const t = [ch.down && SS_DOWN_ST[ch.down], ch.rise && SS_RISE_ST[ch.rise]].filter(Boolean);
    return t.length ? ` · <b class="ss-ch">${t.join(" · ")}</b>` : "";
}

// 분기별 품목 매출(자동 종목분석과 같은 계산): 금액 / 합계 대비 비중
// 12/13 생산능력·생산실적·가동률(분기)
function ssCpTable(cp) {
    const f = (n, v) => v == null ? "-" : /가동률/.test(n) ? v.toFixed(1) + "%" : ssNum(Math.round(v));
    const cls = (n, v) => !/가동률/.test(n) || v == null ? "" : v >= 90 ? "up" : v < 70 ? "down" : "";
    return `<table class="ss-tbl"><thead><tr><th>구분</th>${cp.q.map(q => `<th>${q}</th>`).join("")}</tr></thead><tbody>
        ${cp.groups.map(g => `<tr class="hl"><td class="l" colspan="${cp.q.length + 1}"><b>${ssEsc(g.l)}</b></td></tr>` +
            g.rows.map(r => `<tr><td class="l">${/가동률/.test(r.n) ? "<b>" + ssEsc(r.n) + "</b>" : ssEsc(r.n)}${r.u ? ` <small>${ssEsc(r.u)}</small>` : ""}${r.e ? " <small>(추정)</small>" : ""}</td>
            ${r.v.map(v => `<td class="${cls(r.n, v)}">${/가동률/.test(r.n) ? "<b>" + f(r.n, v) + "</b>" : f(r.n, v)}</td>`).join("")}</tr>`).join("")).join("")}</tbody></table>`;
}

// 12/13 원재료·판매 단가(분기 추정)
function ssPrTable(pr) {
    const f = v => v == null ? "-" : Math.abs(v) >= 100 ? ssNum(Math.round(v)) : v.toLocaleString(undefined, { maximumFractionDigits: 2 });
    return pr.groups.map(g => `<table class="ss-tbl" style="margin-bottom:8px"><thead><tr><th>${ssEsc(g.name)}</th><th>단위</th>${pr.q.map(q => `<th>${q}</th>`).join("")}<th>QoQ</th></tr></thead><tbody>
        ${g.items.map(it => { const q = it.qoq[it.qoq.length - 1];
            return `<tr><td class="l" title="${ssEsc(it.l)}">${ssEsc(it.l)}${it.pt ? ' <small title="출고가·약가 등 시점 가격(보고서 값 그대로)">시점가</small>' : ""}</td><td>${ssEsc(it.u)}</td>${it.v.map(v => `<td>${f(v)}</td>`).join("")}
            <td class="${q > 0 ? "up" : q < 0 ? "down" : ""}">${q == null ? "-" : (q > 0 ? "+" : "") + q.toFixed(1) + "%"}</td></tr>`; }).join("")}</tbody></table>`).join("");
}

function ssQsTable(qs, mode) {
    // 12/13: 분기별 매출 비중 표. 비중 = 각 분기 합계 대비 %. 상위 행(하위 품목 있음)은 굵게, 하위 품목은 └, 수출·내수 합계는 따로
    const tot = qs.items.find(it => it.t);
    const main = qs.items.filter(it => !it.t && !it.ed), ed = qs.items.filter(it => it.ed);
    const rows = [...main, ...(tot ? [tot] : []), ...ed];
    const cell = (it, i) => {
        const v = it.v[i];
        if (v == null) return "-";
        if (mode === "p") { const t = tot && tot.v[i]; return t ? (v / t * 100).toFixed(1) + "%" : "-"; }
        return ssNum(v);
    };
    const lbl = it => { const n = it.c ? "└ " + it.l.split(" · ").slice(1).join(" · ") : it.l; return it.t || it.p ? "<b>" + ssEsc(n) + "</b>" : ssEsc(n); };
    return `<table class="ss-tbl"><thead><tr><th>품목</th>${qs.q.map(q => `<th>${q}</th>`).join("")}</tr></thead><tbody>
        ${rows.map(it => `<tr class="${it.t ? "hl" : ""}" ${it.ed ? 'style="color:#666"' : ""}><td class="l" title="${ssEsc(it.l)}">${lbl(it)}</td>
        ${it.v.map((_, i) => `<td class="${it.v[i] < 0 ? "down" : ""}">${cell(it, i)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}
document.addEventListener("click", e => {
    const b = e.target.closest("#ss-qs-tog button");
    if (!b || !window.ssCur || !ssCur.sales_mix) return;
    document.querySelectorAll("#ss-qs-tog button").forEach(x => x.classList.toggle("on", x === b));
    document.getElementById("ss-qs").innerHTML = ssQsTable(ssCur.sales_mix.qs, b.dataset.m);
});

// 매출 비중(사업부) 가로 막대 + 수출/내수 막대
function ssMixHtml(m) {
    if (!m || !m.mix || !m.mix.length) return '<p class="ss-empty">DART 매출실적 표를 읽지 못했습니다(12월 결산 법인만, 표 형식에 따라 빠질 수 있음).</p>';
    const pal = ["#14315C", "#3D6CB9", "#7FA3D9", "#00A86B", "#F2A600", "#D9534F", "#8E6CC7", "#9AA0A8"];
    const rows = m.mix.slice(0, 8).map((x, i) => `<div class="ss-mix-row"><span class="nm" title="${ssEsc(x.nm)}">${ssEsc(x.nm)}</span>
        <span class="bar"><i style="width:${Math.max(x.pct, 0.5)}%;background:${pal[i % pal.length]}"></i></span>
        <span class="pct">${x.pct.toFixed(1)}%</span><span class="amt">${ssNum(x.v)}억</span></div>`
        + (x.sub || []).map(y => `<div class="ss-mix-row sub"><span class="nm" title="${ssEsc(y.nm)}">└ ${ssEsc(y.nm)}</span>
        <span class="bar"><i style="width:${Math.max(y.pct, 0.5)}%;background:${pal[i % pal.length]};opacity:.45"></i></span>
        <span class="pct">${y.pct.toFixed(1)}%</span><span class="amt">${ssNum(y.v)}억</span></div>`).join("")).join("");
    const ed = m.ed ? `<div class="ss-ed"><div class="ss-ed-lbl">수출 <b>${m.ed.exp_pct.toFixed(1)}%</b> <small>${ssNum(m.ed.exp)}억</small>
            <span style="margin-left:auto">내수 <b>${(100 - m.ed.exp_pct).toFixed(1)}%</b> <small>${ssNum(m.ed.dom)}억</small></span></div>
            <div class="ss-ed-bar"><i style="width:${m.ed.exp_pct}%"></i></div></div>`
        : '<p class="ss-empty">수출/내수 구분이 매출 표에 없습니다(대기업은 지역별 매출을 재무제표 주석에만 싣는 경우가 많음).</p>';
    return `<div class="ss-mix">${rows}</div>${ed}`;
}

function ssFqTable(f) {
    const rows = [["rev", "매출"], ["op", "영업이익"], ["ni", "순이익"], ["opm", "OPM"], ["gpm", "매출총이익률"], ["sga", "판관비율"],
                  ["cfo", "영업현금흐름"], ["capex", "CAPEX"], ["fcf", "FCF"]].filter(([k]) => f[k]);
    const pct = new Set(["opm", "gpm", "sga"]);
    return `<table class="ss-tbl"><thead><tr><th></th>${f.q.map(q => `<th>${q}</th>`).join("")}</tr></thead><tbody>
        ${rows.map(([k, nm]) => `<tr><td>${nm}</td>${f[k].map(v => `<td class="${v < 0 && !pct.has(k) ? "down" : ""}">${v == null ? "-" : pct.has(k) ? v.toFixed(1) + "%" : ssNum(v)}</td>`).join("")}</tr>`).join("")}
    </tbody></table>`;
}

function ssFlowTable(fl) {
    if (!fl || !fl.length) return '<p class="ss-empty">수급 데이터가 없습니다(시총 1000억 미만이거나 수집 전).</p>';
    const cols = [["frgn", "외국인"], ["inst", "기관"], ["indv", "개인"], ["pens", "연기금"], ["ivtr", "투신"], ["pe", "사모"]];
    const sum = k => fl.reduce((a, r) => a + (r[k] || 0), 0);
    const td = v => `<td class="${ssCls(v)}">${v == null ? "-" : (v > 0 ? "+" : "") + ssNum(v)}</td>`;
    return `<div class="ss-tbl-wrap"><table class="ss-tbl"><thead><tr><th>날짜</th>${cols.map(c => `<th>${c[1]}</th>`).join("")}</tr></thead><tbody>
        ${fl.map(r => `<tr><td>${r.d}</td>${cols.map(([k]) => td(r[k])).join("")}</tr>`).join("")}
        <tr class="hl"><td><b>10일 합</b></td>${cols.map(([k]) => td(sum(k))).join("")}</tr></tbody></table></div>`;
}

function ssShortTable(d) {
    const byD = {};
    const put = (arr, f) => (arr || []).forEach(x => { const k = x.d.length === 8 ? x.d.slice(4, 6) + "/" + x.d.slice(6) : x.d; byD[k] = { ...(byD[k] || {}), ...f(x) }; });
    put(d.short, x => ({ sr: x.ratio, sa: x.amt }));
    put(d.loan, x => ({ lr: x.rmnd, lc: x.chg }));
    put(d.credit, x => ({ cr: x.rate, cm: x.rmnd }));
    const ks = Object.keys(byD).sort().reverse().slice(0, 10);
    if (!ks.length) return '<p class="ss-empty">데이터가 없습니다(시총 1000억 미만이거나 수집 전).</p>';
    const sh = v => v == null ? "-" : v >= 1e6 ? (v / 1e6).toFixed(2) + "백만" : ssNum(v);
    return `<div class="ss-tbl-wrap"><table class="ss-tbl"><thead><tr><th>날짜</th><th title="당일 거래량 중 공매도 비중">공매도 비중</th><th>공매도 금액(억)</th>
        <th>대차잔고(주)</th><th>대차 증감</th><th title="융자 잔고율">신용잔고율</th></tr></thead><tbody>
        ${ks.map(k => { const r = byD[k]; return `<tr><td>${k}</td><td>${r.sr == null ? "-" : r.sr.toFixed(2) + "%"}</td><td>${r.sa == null ? "-" : ssNum(r.sa, 1)}</td>
            <td>${sh(r.lr)}</td><td class="${ssCls(r.lc)}">${r.lc == null ? "-" : (r.lc > 0 ? "+" : "") + sh(r.lc)}</td><td>${r.cr == null ? "-" : r.cr.toFixed(2) + "%"}</td></tr>`; }).join("")}
    </tbody></table></div>`;
}

function ssFinTable(f) {
    if (!f || !f.p) return '<p class="ss-empty">실적 데이터가 없습니다.</p>';
    const est = f.p.map(p => p.endsWith("E"));
    const pctRows = new Set(["영업이익률", "ROE", "부채비율"]), dRows = new Set(["PER", "PBR"]);
    const fmt = (k, v) => v == null ? "-" : pctRows.has(k) ? v.toFixed(1) + "%" : dRows.has(k) ? v.toFixed(2) : ssNum(v);
    return `<table class="ss-tbl"><thead><tr><th></th>${f.p.map((p, i) => `<th class="${est[i] ? "est" : ""}">${p}</th>`).join("")}</tr></thead><tbody>
        ${Object.entries(f.rows).map(([k, vs]) => `<tr><td>${k}</td>${vs.map((v, i) =>
            `<td class="${est[i] ? "est" : ""} ${["영업이익", "당기순이익"].includes(k) && v < 0 ? "down" : ""}">${fmt(k, v)}</td>`).join("")}</tr>`).join("")}
    </tbody></table>${f.cons_from != null ? `<p class="ss-stat">${f.p.slice(f.cons_from).join("·")}: 우리 DB 컨센서스(FnGuide) 추정. 그 앞 E는 네이버 추정.</p>` : ""}`;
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
                ...ssChSeries(d.ch, px.dates),
                { name: "거래량", type: "bar", xAxisIndex: 1, yAxisIndex: 1, data: px.volume, itemStyle: { color: "#B8C4D6" } },
            ],
        });
    } else if (cp && d.val) {
        cp.setOption({ animation: false, tooltip: { trigger: "axis" }, grid: { left: 56, right: 12, top: 14, bottom: 26 },
            xAxis: { type: "category", data: d.val.d, ...axis }, yAxis: yv,
            series: [{ type: "line", data: d.val.c, showSymbol: false, lineStyle: { width: 1.6, color: "#14315C" } }] });
    }
}

// 채널선(채널 페이지와 같은 선)을 일봉 날짜에 맞춰 겹친다: 하락채널 = 빨강 점선, 상승채널 = 초록 점선
function ssChSeries(ch, dates) {
    if (!ch) return [];
    const pos = {}; ch.d.forEach((x, i) => { pos[x] = i; });
    const mk = (k, nm, color) => ch[k] ? [{ name: nm, type: "line", data: dates.map(x => pos[x] == null ? null : ch[k][pos[x]]), showSymbol: false,
        connectNulls: false, lineStyle: { width: 1.4, type: "dashed", color }, itemStyle: { color }, tooltip: { show: false } }] : [];
    return [...mk("up", "하락채널 상단", "#C0392B"), ...mk("lo", "하락채널 하단", "#E39B94"),
            ...mk("rup", "상승채널 상단", "#1E8E5A"), ...mk("rlo", "상승채널 지지", "#7CC9A1")];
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
    ssDrawQ(d);
    ssGChart = null; ssDrawG(d);
    ssDrawExtra(d);
}

// 12/12 성장률 흐름: 2018년부터 연환산(최근 4개 분기 합) 매출·영업이익 막대 + 연환산 영업이익률 꺾은선
let ssGChart = null;
function ssDrawG(d) {
    const fl = d.fq && d.fq.fl; if (!fl) return;
    const el = document.getElementById("ss-g"); if (!el || !window.echarts) return;
    if (!ssGChart || ssGChart.getDom() !== el) { ssGChart = echarts.init(el); ssCharts.push(ssGChart); }
    let st = fl.q.findIndex((q, i) => q >= "18.03" && fl.rev_ttm[i] != null);
    if (st < 0) st = fl.q.findIndex((q, i) => fl.rev_ttm[i] != null);
    if (st < 0) { el.style.display = "none"; return; }
    const q = fl.q.slice(st), rv = fl.rev_ttm.slice(st), op = fl.op_ttm.slice(st), om = fl.opm_ttm.slice(st);
    const ax = (name, pos, off, fmt, color) => ({ type: "value", name, position: pos, offset: off, nameTextStyle: { fontSize: 10, color },
        axisLabel: { fontSize: 10, color, formatter: fmt }, splitLine: { show: pos === "left", lineStyle: { color: "#eee" } }, axisLine: { show: true, lineStyle: { color } } });
    ssGChart.setOption({ animation: false, legend: { top: 0, left: 0, textStyle: { fontSize: 11 }, itemWidth: 12, itemHeight: 8 },
        tooltip: { trigger: "axis" },
        grid: { left: 62, right: 50, top: 40, bottom: 24 },
        xAxis: { type: "category", data: q, axisLabel: { fontSize: 10, color: "#777" }, axisLine: { lineStyle: { color: "#ccc" } } },
        yAxis: [ax("억원", "left", 0, v => ssNum(v), "#777"), ax("OPM", "right", 0, v => v + "%", "#14315C")],
        series: [
            { name: "연환산 매출", type: "bar", data: rv, tooltip: { valueFormatter: v => v == null ? "-" : ssNum(v) + "억" }, itemStyle: { color: "#B8C9E0" }, barGap: "10%" },
            { name: "연환산 영업이익", type: "bar", yAxisIndex: 0, tooltip: { valueFormatter: v => v == null ? "-" : ssNum(v) + "억" }, data: op.map(v => ({ value: v, itemStyle: { color: v < 0 ? "#7FA3D9" : "#E8A3A0" } })), itemStyle: { color: "#E8A3A0" } },
            { name: "연환산 OPM", type: "line", yAxisIndex: 1, tooltip: { valueFormatter: v => v == null ? "-" : v.toFixed(1) + "%" }, data: om, z: 5, showSymbol: false, connectNulls: true, lineStyle: { width: 2.4, color: "#14315C" }, itemStyle: { color: "#14315C" } },
        ] }, true);
    const n = q.length, last = Math.max(0, n - 12);
    const yo = arr => arr.map((v, i) => v == null || i < 4 || arr[i - 4] == null || arr[i - 4] <= 0 ? null : (v / arr[i - 4] - 1) * 100);
    const pct = v => v == null ? "-" : (v > 0 ? "+" : "") + v.toFixed(0) + "%";
    const rows = [["연환산 매출(억)", rv.map(v => v == null ? "-" : ssNum(v))], ["전년 대비", yo(rv).map(pct)],
                  ["연환산 영업이익(억)", op.map(v => v == null ? "-" : ssNum(v))], ["전년 대비", yo(op).map(pct)],
                  ["연환산 OPM", om.map(v => v == null ? "-" : v.toFixed(1) + "%")]];
    const cls = t => /^\+/.test(t) ? "up" : /^-\d/.test(t) ? "down" : "";
    document.getElementById("ss-g-tbl").innerHTML = `<table class="ss-tbl"><thead><tr><th>최근 12개 분기</th>${q.slice(last).map(x => `<th>${x}</th>`).join("")}</tr></thead><tbody>
        ${rows.map(([nm, vs]) => `<tr><td>${nm}</td>${vs.slice(last).map(t => `<td class="${cls(t)}">${t}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}


// 분기 실적 (우리 DB) — 매출·영업이익 막대 + OPM·매출총이익률·판관비율 선
function ssDrawQ(d) {
    const f = d.fq;
    const axis = { axisLabel: { fontSize: 10, color: "#777" }, axisLine: { lineStyle: { color: "#ccc" } } };
    const yv = { type: "value", axisLabel: { fontSize: 10, color: "#777" }, splitLine: { lineStyle: { color: "#eee" } } };
    const cq = ssMk("ss-fq");
    if (!cq || !f) return;
    const line = (nm, k, color, dash) => f[k] ? [{ name: nm, type: "line", yAxisIndex: 1, data: f[k], showSymbol: true, symbolSize: 4, connectNulls: true,
        lineStyle: { width: 1.6, color, type: dash ? "dashed" : "solid" }, itemStyle: { color } }] : [];
    cq.setOption({ animation: false, legend: { top: 0, left: 0, textStyle: { fontSize: 11 }, itemWidth: 12, itemHeight: 8 },
        tooltip: { trigger: "axis" }, grid: { left: 60, right: 44, top: 28, bottom: 24 },
        xAxis: { type: "category", data: f.q, ...axis },
        yAxis: [{ ...yv, axisLabel: { fontSize: 10, color: "#777", formatter: v => ssNum(v) } },
                { ...yv, position: "right", splitLine: { show: false }, axisLabel: { fontSize: 10, color: "#aaa", formatter: v => v + "%" } }],
        series: [
            ...(f.rev ? [{ name: "매출", type: "bar", data: f.rev, itemStyle: { color: "#B8C9E0" } }] : []),
            ...(f.op ? [{ name: "영업이익", type: "bar", data: f.op.map(v => ({ value: v, itemStyle: { color: v < 0 ? "#1565C0" : "#D32F2F" } })), itemStyle: { color: "#D32F2F" } }] : []),
            ...line("OPM", "opm", "#14315C"), ...line("매출총이익률", "gpm", "#00A86B", true), ...line("판관비율", "sga", "#F2A600", true),
        ] });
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
