// 이평선 위 종목수 — data/ma_breadth.json (collector/export_ma_breadth.py)
// 태블릿 이하에서는 코스피200/코스닥150 탭으로 하나씩 보여 준다(선택은 기기에 기억)
async function mbLoad() {
    const body = document.getElementById("mb-body");
    let data;
    try {
        const res = await fetch("data/ma_breadth.json?t=" + Date.now());
        data = await res.json();
    } catch (e) {
        body.innerHTML = '<p class="placeholder">데이터를 불러오지 못했습니다.</p>';
        return;
    }
    const genEl = document.getElementById("mb-generated-at");
    if (genEl) genEl.textContent = data.generated_at ? `기준: ${data.generated_at}` : "";
    try {
        mbRender(body, data);
    } catch (e) {
        body.innerHTML = '<p class="placeholder">표를 그리지 못했습니다. 새로고침 해 주세요.</p>';
        console.error(e);
    }
}

function mbRender(body, data) {
    const mas = data.ma_list || [10, 20, 50, 150, 200];
    const keys = Object.keys(data.universes || {});
    let cur = keys[0];
    try { const saved = localStorage.getItem("mbTab"); if (keys.includes(saved)) cur = saved; } catch (e) {}

    body.innerHTML = keys.map(k => {
        const u = data.universes[k];
        // 업종 표(반도체·배터리)는 지수 종가가 없어 종가 열을 빼고, 등락 = 대상 종목 동일가중 평균
        const sector = u.kind === "sector";
        const idx = u.index_label || (u.label.startsWith("코스피") ? "코스피" : "코스닥");
        const r0 = u.rows[0];
        const s50 = r0 ? r0.above[10] + r0.above[20] + r0.above[50] : 0;
        return `
        <div class="mb-section${k === cur ? "" : " mb-off"}" data-key="${k}">
            <div class="mb-title">${u.label}<span class="mb-count">${u.count}종목 · ${u.rows.length}거래일</span></div>
            ${mbLongList(u, r0)}
            ${r0 ? `<div class="mb-latest">
                <span>${r0.date.slice(5).replace("-", "/")}</span>
                <span>10일 위 <b>${r0.above[10]}</b></span>
                <span>50일 합계 <b>${s50}</b> (${(s50 / r0.total * 100).toFixed(1)}%)</span>
                <span>200일 아래 <b>${r0.below200}</b></span>
            </div>` : ""}
            <div class="mb-wrap">
                <table class="mb-table">
                    <thead><tr>
                        <th>날짜</th>${sector ? "" : `<th class="m-hide">${idx}</th>`}<th${sector ? ' title="대상 종목 동일가중 평균"' : ""}>${sector ? "평균<br>등락" : "등락"}</th>
                        ${mas.map((n, i) => `<th class="${i === 0 ? "sep" : ""}">${n}일<br>위</th>`).join("")}
                        <th class="sep">200일<br>아래</th><th>신규</th><th class="sep m-hide">합계</th>
                        <th class="sep2" title="10·20·50일 칸의 합">50일<br>합계</th>
                    </tr></thead>
                    <tbody>
                        ${u.rows.map(r => `
                        <tr>
                            <td>${r.date.slice(5).replace("-", "/")}</td>
                            ${sector ? "" : `<td class="m-hide">${r.index_close != null ? r.index_close.toLocaleString(undefined, {maximumFractionDigits: 2}) : "-"}</td>`}
                            ${mbChg(r.index_chg)}
                            ${mas.map((n, i) => mbCell(r.above[n], r.total, false, i === 0 ? "sep" : "")).join("")}
                            ${mbCell(r.below200, r.total, true, "sep")}
                            <td class="na">${r.short || "-"}</td>
                            <td class="sep m-hide">${r.total}</td>
                            ${mbA50(r.above[10] + r.above[20] + r.above[50], r.total)}
                        </tr>`).join("")}
                    </tbody>
                </table>
            </div>
        </div>`;
    }).join("");

    // 지수 표는 버튼, 업종 표(12/12 18개로 확대)는 선택 메뉴 — 화면 크기와 관계없이 한 번에 하나씩
    const tabs = document.getElementById("mb-tabs");
    const idxKeys = keys.filter(k => data.universes[k].kind !== "sector");
    const secKeys = keys.filter(k => data.universes[k].kind === "sector");
    const nLong = k => (data.universes[k].above_long || []).length;
    tabs.innerHTML = idxKeys.map(k => `<button data-key="${k}">${data.universes[k].label}</button>`).join("") +
        `<select id="mb-sec"><option value="">업종 선택 (${secKeys.length})</option>${secKeys.map(k =>
            `<option value="${k}">${data.universes[k].label} · ${data.universes[k].count}종목 · 목록 ${nLong(k)}</option>`).join("")}</select>`;
    const sel = document.getElementById("mb-sec");
    const show = k => {
        tabs.querySelectorAll("button").forEach(b => b.classList.toggle("active", b.dataset.key === k));
        sel.value = secKeys.includes(k) ? k : "";
        sel.classList.toggle("active", secKeys.includes(k));
        body.querySelectorAll(".mb-section").forEach(s => s.classList.toggle("mb-off", s.dataset.key !== k));
        try { localStorage.setItem("mbTab", k); } catch (e) {}
    };
    tabs.onclick = ev => { const k = ev.target.dataset && ev.target.dataset.key; if (k) show(k); };
    sel.onchange = () => { if (sel.value) show(sel.value); };
    show(cur);
}

function mbChg(p) {
    if (p === null || p === undefined) return '<td class="na">-</td>';
    const cls = p > 0 ? "up" : p < 0 ? "down" : "";
    return `<td class="${cls}">${p > 0 ? "+" : ""}${p.toFixed(2)}%</td>`;
}

// 최근일 '종가 > 150일선 > 200일선' 종목 (12/12 사용자 요청) — 표 맨 위, 시총 순
// 칩 앞 숫자 = 처음 위에 있는 이평선 칸(10·20·50·150), % = 150일선 대비 종가
function mbChipHtml(x) {
    const sg = v => `${v > 0 ? "+" : ""}${v}%`;
    return `<span class="mb-chip" title="50일선 대비 ${sg(x.pct50)} · 150일선 대비 ${sg(x.pct150)} · 200일선 대비 ${sg(x.pct200)}"><span class="mb-ma ma${x.ma}">${x.ma}</span>${x.name}<small>${sg(x.pct150)}</small></span>`;
}

function mbLongList(u, r0) {
    const list = u.above_long || [];
    if (!r0) return "";
    const dt = r0.date.slice(5).replace("-", "/");
    // 150일 위·50일 아래 (12/12 사용자 요청) — 위 목록 중 종가가 50일선 아래인 종목
    const pull = list.filter(x => x.pct50 != null && x.pct50 < 0);
    const box = (title, note, xs) => `<div class="mb-a50 mb-long">
        <div class="mb-a50-title">${dt} ${title} <b>${xs.length}</b>/${u.count}<span class="mb-a50-note">${note}</span></div>
        ${xs.length ? `<div class="mb-chips">${xs.map(mbChipHtml).join("")}</div>` : '<p class="na">없음</p>'}
    </div>`;
    return box("150일선 위 · 150일선 &gt; 200일선", "숫자 = 처음 위에 있는 이평선(10·20·50·150일) · % = 150일선 대비 종가 · 시총 순", list) +
           box("150일선 위 · 50일선 아래", "위 목록 중 종가가 50일선 아래(눌림) · % = 150일선 대비 종가 · 시총 순", pull);
}

// 칸끼리 중복이 없어(합계 = 대상 종목 수) 비율이 클수록 진하게. 이평선 위 칸은 빨강, 200일선 아래는 파랑
function mbCell(n, total, below, cls) {
    if (!total) return `<td class="na ${cls}">-</td>`;
    const pct = n / total * 100;
    const a = Math.min(0.55, pct / (below ? 100 : 40) * 0.55);
    const rgb = below ? "46,95,163" : "192,57,43";
    const bg = a > 0.04 ? `background: rgba(${rgb},${a.toFixed(2)});` : "";
    return `<td class="c ${cls}" style="${bg}"><b>${n}</b><small>${pct.toFixed(0)}%</small></td>`;
}

// 10·20·50일 칸의 합과 합계 대비 비율 — 50% 기준으로 위면 빨강, 아래면 파랑
function mbA50(n, total) {
    if (!total) return '<td class="na sep2">-</td>';
    const pct = n / total * 100;
    const a = Math.min(0.55, Math.abs(pct - 50) / 50 * 0.55);
    const rgb = pct >= 50 ? "192,57,43" : "46,95,163";
    return `<td class="c a50 sep2" style="background: rgba(${rgb},${a.toFixed(2)});"><b>${n}</b><small>${pct.toFixed(1)}%</small></td>`;
}

const mbScrollTopBtn = document.getElementById("scroll-top-btn");
if (mbScrollTopBtn) {
    mbScrollTopBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    window.addEventListener("scroll", () => mbScrollTopBtn.classList.toggle("visible", window.scrollY > 400));
}

mbLoad();
