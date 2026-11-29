// 사모·투신·연기금·외국인수급 공통 - <body data-flow="data/xxx_flow.json"> (collector/export_pe_flow.py)
let pfData = null;

async function pfLoad() {
    const body = document.getElementById("pf-body");
    try {
        const res = await fetch(document.body.dataset.flow || "data/pe_flow.json");
        pfData = await res.json();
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
    pfShow("d0");
}

function pfDay(s) {
    const d = new Date(s + "T00:00:00");
    const w = "일월화수목금토"[d.getDay()];
    return `${s.slice(5).replace("-", "/")} (${w})`;
}

function pfShow(key) {
    document.querySelectorAll("#pf-tabs button").forEach(b => b.classList.toggle("on", b.dataset.k === key));
    const title = document.getElementById("pf-title");
    const body = document.getElementById("pf-body");
    if (key.startsWith("d")) {
        const d = pfData.daily[+key.slice(1)];
        title.textContent = `${d.date} ${pfData.investor || "사모"} 순매수 ÷ 시총 상위 ${d.items.length} (대상 ${pfData.universe}종목)`;
        body.innerHTML = pfTable(d.items, false);
    } else {
        const s = pfData[key];
        title.textContent = `${s.from} ~ ${s.to} ${pfData.investor || "사모"} 누적 순매수 ÷ 시총 상위 ${s.items.length} (대상 ${pfData.universe}종목)`;
        body.innerHTML = pfTable(s.items, true);
    }
}

function pfTable(items, cum) {
    if (!items.length) return '<p class="placeholder">데이터가 없습니다.</p>';
    const oth = pfData.others || ["외국인", "기관계"];
    const head = `<tr><th class="l">#</th><th class="l">종목</th><th class="c">시장</th><th class="c">업종</th>
        <th>시총(억)</th><th>${pfData.investor || "사모"} 순매수(억)</th><th>순매수/시총</th><th>${cum ? "기간 등락" : "등락"}</th>
        ${cum ? "<th>순매수일</th><th>상위일</th>" : ""}<th>${oth[0]}(억)</th><th>${oth[1]}(억)</th></tr>`;
    const rows = items.map((it, i) => `<tr>
        <td class="l rank">${i + 1}</td>
        <td class="l name">${it.name}<span class="pf-code">${it.code}</span></td>
        <td class="c">${it.market === "KOSPI" ? "코스피" : it.market === "KOSDAQ" ? "코스닥" : it.market}</td>
        <td class="c">${it.sector}</td>
        <td>${it.mktcap.toLocaleString()}</td>
        ${pfAmt(it.amt ?? it.pe)}
        <td class="ratio">${it.ratio.toFixed(2)}%</td>
        ${pfPct(cum ? it.ret : it.chg)}
        ${cum ? `<td>${it.buy_days}/${it.n_days}</td><td class="${it.top_days >= 3 ? "hot" : ""}">${it.top_days || "-"}</td>` : ""}
        ${pfAmt(it.o1 ?? it.frgn)}
        ${pfAmt(it.o2 ?? it.orgn)}
    </tr>`).join("");
    return `<div class="pf-table-wrap"><table class="pf-table"><thead>${head}</thead><tbody>${rows}</tbody></table></div>`;
}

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
