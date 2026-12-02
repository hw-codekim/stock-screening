// 수급 페이지 종목 펼침 → 최근 10일 표 오른쪽 수급 오실레이터 차트 (2026-12-02)
// 데이터: data/flow_osc.json (collector/flow_osc_export.py)
// 오실레이터 = 20일 순매수 합 ÷ 20일 거래대금 합의 최근 250거래일 내 백분위(0~100)
const OSC_PAGES = {
    "pe_flow.json": ["pe", "사모"], "ivtr_flow.json": ["ivtr", "투신"], "pension_flow.json": ["fund", "연기금"],
    "frgn_flow.json": ["frgn", "외국인"], "inst3_flow.json": ["i3", "사모+투신+연기금"],
};
let oscData = null, oscLoading = null;

function oscPage() {
    const f = (document.body.dataset.flow || "").split("/").pop();
    return OSC_PAGES[f] || ["fi", ""];
}

function oscSlot(code) {
    return `<div class="pf-osc" data-code="${code}"><p class="placeholder">수급 오실레이터 불러오는 중...</p></div>`;
}

async function oscLoad() {
    if (oscData) return oscData;
    if (!oscLoading) oscLoading = fetch("data/flow_osc.json").then(r => r.json()).then(d => (oscData = d)).catch(() => null);
    return oscLoading;
}

async function oscRender(el) {
    if (el.dataset.done) return;
    el.dataset.done = "1";
    const d = await oscLoad();
    const s = d && d.codes && d.codes[el.dataset.code];
    if (!s) { el.innerHTML = '<p class="placeholder">수급 오실레이터 데이터가 없습니다.</p>'; return; }
    el.innerHTML = oscSvg(s);
}

function oscSvg(s) {
    const [key, label] = oscPage();
    const W = 560, H = 250, L = 30, R = 58, T = 34, B = 26, pw = W - L - R, ph = H - T - B;
    const n = s.d.length, x = i => L + (n > 1 ? i * pw / (n - 1) : 0), yo = v => T + ph * (1 - v / 100);
    const cs = s.c.filter(v => v != null), cmin = Math.min(...cs), cmax = Math.max(...cs), pad = (cmax - cmin) * 0.06 || 1;
    const yc = v => T + ph * (1 - (v - cmin + pad) / (cmax - cmin + 2 * pad));
    const path = (arr, y) => {
        let p = "", pen = false;
        arr.forEach((v, i) => {
            if (v == null) { pen = false; return; }
            p += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`; pen = true;
        });
        return p;
    };
    // 외+기 80↑·20↓ 구간 음영
    const bw = pw / Math.max(n - 1, 1);
    let bands = "";
    s.fi.forEach((v, i) => {
        if (v == null || (v < 80 && v > 20)) return;
        bands += `<rect x="${(x(i) - bw / 2).toFixed(1)}" y="${T}" width="${(bw + 0.3).toFixed(1)}" height="${ph}" fill="${v >= 80 ? "#D9534F" : "#1F6FA8"}" opacity=".10"/>`;
    });
    const grid = [20, 50, 80].map(v => `<line x1="${L}" x2="${L + pw}" y1="${yo(v)}" y2="${yo(v)}" stroke="#D7DCE3" stroke-width="1"${v === 50 ? "" : ' stroke-dasharray="3 3"'}/>
        <text x="${L - 5}" y="${yo(v) + 3.5}" text-anchor="end" class="osc-ax">${v}</text>`).join("");
    const fmt = v => Math.round(v).toLocaleString();
    const cTicks = [cmin, (cmin + cmax) / 2, cmax].map(v => `<text x="${L + pw + 5}" y="${yc(v) + 3.5}" class="osc-ax">${fmt(v)}</text>`).join("");
    let mTicks = "", lastM = "";
    s.d.forEach((d, i) => {
        const m = d.slice(2, 4);
        if (m !== lastM) {
            if (lastM && i > 2 && i < n - 3) mTicks += `<line x1="${x(i)}" x2="${x(i)}" y1="${T + ph}" y2="${T + ph + 4}" stroke="#9AA3AF"/><text x="${x(i)}" y="${T + ph + 16}" text-anchor="middle" class="osc-ax">${+m}월</text>`;
            lastM = m;
        }
    });
    const last = a => { for (let i = a.length - 1; i >= 0; i--) if (a[i] != null) return a[i]; return null; };
    const lf = last(s.fi), lk = key !== "fi" ? last(s[key]) : null;
    const tag = v => v == null ? "-" : `<tspan class="${v >= 80 ? "osc-hi" : v <= 20 ? "osc-lo" : ""}">${v}</tspan>`;
    const ln = `${s.d[n - 1].slice(2, 4)}/${s.d[n - 1].slice(4)}`;
    return `<svg class="osc-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="수급 오실레이터 6개월">
        <text x="${L}" y="14" class="osc-title">수급 오실레이터 6개월 · ${ln} 외국인+기관 ${tag(lf)}${key !== "fi" ? ` / ${label} ${tag(lk)}` : ""}</text>
        <g class="osc-leg" transform="translate(${L},26)">
            <line x1="0" x2="16" y1="0" y2="0" stroke="#14151A" stroke-width="1.6"/><text x="20" y="3.5">주가(오른쪽)</text>
            <line x1="92" x2="108" y1="0" y2="0" stroke="#D9534F" stroke-width="1.8"/><text x="112" y="3.5">외국인+기관</text>
            ${key !== "fi" ? `<line x1="190" x2="206" y1="0" y2="0" stroke="#E8A33D" stroke-width="1.5" stroke-dasharray="4 3"/><text x="210" y="3.5">${label}</text>` : ""}
        </g>
        ${bands}${grid}
        <rect x="${L}" y="${T}" width="${pw}" height="${ph}" fill="none" stroke="#E1E6EE"/>
        ${key !== "fi" ? `<path d="${path(s[key], yo)}" fill="none" stroke="#E8A33D" stroke-width="1.4" stroke-dasharray="4 3"/>` : ""}
        <path d="${path(s.fi, yo)}" fill="none" stroke="#D9534F" stroke-width="1.8"/>
        <path d="${path(s.c, yc)}" fill="none" stroke="#14151A" stroke-width="1.6"/>
        ${cTicks}${mTicks}
    </svg>
    <div class="osc-note">20일 순매수÷거래대금의 1년 내 백분위 · 80↑ 강한 매수(빨간 음영), 20↓ 강한 매도(파란 음영) · 백테스트상 단독 매매 신호로는 근거 약함, 추세 확인용</div>`;
}

document.addEventListener("click", e => {
    const tr = e.target.closest("tr.pf-row");
    if (!tr) return;
    const det = tr.nextElementSibling;
    const el = det && det.querySelector(".pf-osc");
    if (el) oscRender(el);
});
