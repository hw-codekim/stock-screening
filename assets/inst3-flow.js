// 기관공통수급 (사모·투신·연기금 모두 순매수) - data/inst3_flow.json (collector/export_pe_flow.py _export_inst3)
let pfData = null, pfRoot = null, pfMk = "all", pfKey = "d0";

async function pfLoad() {
    const body = document.getElementById("pf-body");
    try {
        const res = await fetch(document.body.dataset.flow || "data/pe_flow.json");
        pfRoot = await res.json();
        pfRoots.net = pfRoot;
        pfData = pfRoot;
    } catch (e) {
        body.innerHTML = '<p class="placeholder">데이터를 불러오지 못했습니다.</p>';
        return;
    }
    const gen = document.getElementById("pf-generated-at");
    if (gen) gen.textContent = pfData.generated_at ? `기준: ${pfData.generated_at}` : "";

    const tabs = document.getElementById("pf-tabs");
    const defs = [];
    (pfData.daily || []).forEach((d, i) => defs.push({ key: "d" + i, label: pfDay(d.date) }));
    defs.push({ sep: true });
    defs.push({ key: "sum5", label: "5일 누적" });
    defs.push({ key: "sum20", label: "20일 누적" });
    tabs.innerHTML = defs.map(t => t.sep ? '<span class="pf-sep"></span>'
        : `<button type="button" data-k="${t.key}">${t.label}</button>`).join("");
    tabs.querySelectorAll("button").forEach(b => b.addEventListener("click", () => pfShow(b.dataset.k)));

    // 시장 선택 (전체 / 코스피 / 코스닥, 2026-12-02) - 시장별 순위는 data의 "mk"
    const mkBar = document.createElement("div");
    mkBar.className = "pf-tabs pf-mk";
    mkBar.innerHTML = [["all", "전체"], ["KOSPI", "코스피"], ["KOSDAQ", "코스닥"]]
        .map(([k, l]) => `<button type="button" data-m="${k}"${k === "all" ? ' class="on"' : ""}>${l}</button>`).join("");
    tabs.parentNode.insertBefore(mkBar, tabs);
    if (!pfRoot.mk) mkBar.hidden = true;
    mkBar.querySelectorAll("button").forEach(b => b.addEventListener("click", () => {
        pfMk = b.dataset.m;
        mkBar.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === b));
        pfData = pfMk === "all" ? pfRoot : Object.assign({}, pfRoot, pfRoot.mk[pfMk]);
        pfShow(pfKey);
    }));
    pfModeBar(tabs);
    pfShow("d0");
}

// 순매수 / 매수 선택 (2026-12-12) - 매수 순위는 {이름}_buy.json, 처음 고를 때 불러옴
let pfMode = "net";
const pfRoots = {};
function pfModeBar(tabs) {
    const bar = document.createElement("div");
    bar.className = "pf-mode";
    bar.innerHTML = [["net", "순매수"], ["buy", "매수"]].map(([k, l]) =>
        `<label><input type="radio" name="pf-mode" value="${k}"${k === "net" ? " checked" : ""}> ${l}</label>`).join("")
        + '<span class="pf-mode-note">순매수 = 매수 − 매도 · 매수 = 그 주체가 산 금액 전체(판 금액은 빼지 않음)</span>';
    tabs.parentNode.insertBefore(bar, tabs.previousElementSibling || tabs);
    bar.querySelectorAll("input").forEach(r => r.addEventListener("change", async () => {
        if (!r.checked) return;
        const m = r.value;
        if (!pfRoots[m]) {
            try {
                const url = (document.body.dataset.flow || "data/pe_flow.json").replace(".json", "_buy.json");
                pfRoots[m] = await (await fetch(url)).json();
            } catch (e) {
                document.getElementById("pf-body").innerHTML = '<p class="placeholder">매수 데이터를 불러오지 못했습니다.</p>';
                return;
            }
        }
        pfMode = m;
        pfRoot = pfRoots[m];
        pfData = pfMk === "all" ? pfRoot : Object.assign({}, pfRoot, pfRoot.mk[pfMk]);
        pfShow(pfKey);
    }));
}
const pfWord = () => pfMode === "buy" ? "매수" : "순매수";

function pfMkName() {
    return pfMk === "KOSPI" ? "코스피 " : pfMk === "KOSDAQ" ? "코스닥 " : "";
}

function pfDay(s) {
    const d = new Date(s + "T00:00:00");
    const w = "일월화수목금토"[d.getDay()];
    return `${s.slice(5).replace("-", "/")} (${w})`;
}

function pfShow(key) {
    pfKey = key;
    document.querySelectorAll("#pf-tabs button").forEach(b => b.classList.toggle("on", b.dataset.k === key));
    const title = document.getElementById("pf-title");
    const body = document.getElementById("pf-body");
    const cum = !key.startsWith("d");
    const s = cum ? pfData[key] : pfData.daily[+key.slice(1)];
    const when = cum ? `${s.from} ~ ${s.to} 누적` : s.date;
    title.textContent = `${when} 사모·투신·연기금 모두 ${pfWord()} ${s.n_all}종목 중 (합 ÷ 시총) 상위 ${s.items.length} (${pfMkName()}대상 ${pfData.universe}종목)`;
    body.innerHTML = pfTable(s.items, cum);
}

function pfTable(items, cum) {
    if (!items.length) return `<p class="placeholder">세 주체가 모두 ${pfWord()}한 종목이 없습니다.</p>`;
    const buy = pfMode === "buy", w = buy ? " 매수" : "";
    const head = `<tr><th class="l">#</th><th class="l">종목</th><th class="c">시장</th><th class="c">업종</th>
        <th>시총(억)</th><th>사모${w}(억)</th><th>투신${w}(억)</th><th>연기금${w}(억)</th><th>합계${w}(억)</th><th>합계/시총</th>
        ${buy ? "<th>세 주체 순매수(억)</th>" : ""}<th>${cum ? "기간 등락" : "등락"}</th>${cum ? `<th>동시 ${pfWord()}일</th>` : ""}<th>외국인 순매수(억)</th></tr>`;
    const ncol = (cum ? 13 : 12) + (buy ? 1 : 0);
    const rows = items.map((it, i) => `<tr class="pf-row${i % 2 ? " alt" : ""}" data-i="${i}">
        <td class="l rank">${i + 1}</td>
        <td class="l name"><span class="pf-tog">▸</span>${it.name}<span class="pf-code">${it.code}</span></td>
        <td class="c">${it.market === "KOSPI" ? "코스피" : it.market === "KOSDAQ" ? "코스닥" : it.market}</td>
        <td class="c">${it.sector}</td>
        <td>${it.mktcap.toLocaleString()}</td>
        ${pfAmt(it.pe)}${pfAmt(it.ivtr)}${pfAmt(it.fund)}${pfAmt(it.amt)}
        <td class="ratio">${it.ratio.toFixed(2)}%</td>
        ${buy ? pfAmt(it.net) : ""}
        ${pfPct(cum ? it.ret : it.chg)}
        ${cum ? `<td class="${it.all_days >= Math.ceil(it.n_days / 2) ? "hot" : ""}">${it.all_days}/${it.n_days}</td>` : ""}
        ${pfAmt(it.frgn)}
    </tr>
    <tr class="pf-detail" hidden><td colspan="${ncol}"><div class="pf-det-wrap">${pfHist(it.h)}${oscSlot(it.code)}</div></td></tr>`).join("");
    return `<div class="pf-table-wrap"><table class="pf-table"><thead>${head}</thead><tbody>${rows}</tbody></table></div>`;
}

// 종목 클릭 → 최근 10거래일 수급 펼침
function pfHist(h) {
    if (!h || !h.length) return '<p class="placeholder">최근 데이터가 없습니다.</p>';
    const buy = pfMode === "buy", w = buy ? " 매수" : "";
    const body = h.map(r => `<tr><td class="l">${pfDay(r[0])}</td>${pfAmt(r[1])}${pfAmt(r[2])}${pfAmt(r[3])}
        ${r[4] === null ? '<td class="na">-</td>' : `<td class="ratio">${r[4].toFixed(2)}%</td>`}
        ${buy ? pfAmt(r[7]) : ""}${pfPct(r[5])}${pfAmt(r[6])}</tr>`).join("");
    return `<table class="pf-hist"><thead><tr><th class="l">일자</th><th>사모${w}(억)</th><th>투신${w}(억)</th><th>연기금${w}(억)</th>
        <th>합계/시총</th>${buy ? "<th>세 주체 순매수(억)</th>" : ""}<th>등락</th><th>외국인 순매수(억)</th></tr></thead><tbody>${body}</tbody></table>`;
}

document.addEventListener("click", e => {
    const tr = e.target.closest("tr.pf-row");
    if (!tr) return;
    const det = tr.nextElementSibling;
    if (!det || !det.classList.contains("pf-detail")) return;
    det.hidden = !det.hidden;
    tr.classList.toggle("open", !det.hidden);
});

function pfAmt(v) {
    if (v === null || v === undefined) return '<td class="na">-</td>';
    const cls = v > 0 ? "up" : v < 0 ? "down" : "";
    return `<td class="${cls}">${v > 0 ? "+" : ""}${v.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>`;
}

function pfPct(v) {
    if (v === null || v === undefined) return '<td class="na">-</td>';
    const cls = v > 0 ? "up" : v < 0 ? "down" : "";
    return `<td class="${cls}">${v > 0 ? "+" : ""}${v.toFixed(1)}%</td>`;
}

const pfTopBtn = document.getElementById("scroll-top-btn");
if (pfTopBtn) {
    pfTopBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    window.addEventListener("scroll", () => pfTopBtn.classList.toggle("visible", window.scrollY > 400));
}

pfLoad();
