async function wrLoad() {
    const body = document.getElementById("wr-body");
    let data;
    try {
        const res = await fetch("data/weekly_returns.json");
        data = await res.json();
    } catch (e) {
        body.innerHTML = '<p class="placeholder">데이터를 불러오지 못했습니다.</p>';
        return;
    }

    const genEl = document.getElementById("wr-generated-at");
    if (genEl) genEl.textContent = data.generated_at ? `기준: ${data.generated_at}` : "";

    const items = data.items || [];
    const weeks = data.weeks || [];
    document.getElementById("wr-count-line").textContent = `${items.length}개 종목 · ${weeks.length}개 주`;

    if (items.length === 0) {
        body.innerHTML = '<p class="placeholder">데이터가 없습니다.</p>';
        return;
    }

    // 서버에서 이미 대분류→중분류→시총 내림차순으로 정렬해 보냈으므로,
    // 대분류가 바뀌는 지점마다 새 섹션을 시작하면 된다(재정렬 불필요).
    const sections = [];
    for (const it of items) {
        const last = sections[sections.length - 1];
        if (!last || last.sector !== it.sector_large) {
            sections.push({ sector: it.sector_large, items: [] });
        }
        sections[sections.length - 1].items.push(it);
    }

    const weekHead = weeks.map(w => `<th>${w.label}</th>`).join("");

    // 코스피/코스닥 지수 - 페이지 최상단에 별도 표로 두고 각 섹션 종목과 비교하는 기준으로 쓴다
    const indices = data.indices || [];
    const indexHtml = indices.length === 0 ? "" : `
        <div class="wr-section">
            <div class="wr-section-title">코스피 · 코스닥 지수</div>
            <div class="wr-table-wrap">
                <table class="wr-table wr-index-table">
                    <thead><tr>
                        <th>지수</th><th>YTD</th>${weekHead}
                    </tr></thead>
                    <tbody>
                        ${indices.map(ix => `
                        <tr>
                            <td>${ix.name}</td>
                            ${wrCell(ix.ytd)}
                            ${ix.rets.map(r => wrCell(r)).join("")}
                        </tr>`).join("")}
                    </tbody>
                </table>
            </div>
        </div>`;

    body.innerHTML = indexHtml + sections.map(sec => `
        <div class="wr-section">
            <div class="wr-section-title">${sec.sector}<span class="wr-section-count">${sec.items.length}개</span></div>
            <div class="wr-table-wrap">
                <table class="wr-table">
                    <thead><tr>
                        <th>종목명</th><th>시장</th><th>중분류</th><th>시총(억)</th><th>YTD</th>${weekHead}
                    </tr></thead>
                    <tbody>
                        ${sec.items.map(it => `
                        <tr>
                            <td>${it.name}<span class="wr-code">${it.code}</span></td>
                            <td>${it.market}</td>
                            <td>${it.sector_mid}</td>
                            <td>${Math.round(it.mktcap).toLocaleString()}</td>
                            ${wrCell(it.ytd)}
                            ${it.rets.map(r => wrCell(r, true)).join("")}
                        </tr>`).join("")}
                    </tbody>
                </table>
            </div>
        </div>`
    ).join("") + wrMidAvgHtml(items, weekHead);
}

// 중분류별 주간 평균 등락률 (2026-11-29 사용자 요청) - 페이지 맨 아래.
// 같은 대분류·중분류 종목들의 단순 평균(값이 없는 종목은 그 주에서 제외), 순서는 위 표와 같은 대분류→중분류 시총 순
function wrMidAvgHtml(items, weekHead) {
    const groups = [];
    const byKey = {};
    for (const it of items) {
        const key = it.sector_large + "|" + it.sector_mid;
        if (!byKey[key]) {
            byKey[key] = { large: it.sector_large, mid: it.sector_mid, items: [] };
            groups.push(byKey[key]);
        }
        byKey[key].items.push(it);
    }
    const avg = vals => {
        const v = vals.filter(x => x !== null && x !== undefined);
        return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
    };
    const nWeeks = items[0].rets.length;
    return `
        <div class="wr-section">
            <div class="wr-section-title">중분류별 주간 평균 등락률<span class="wr-section-count">${groups.length}개 중분류</span></div>
            <div class="wr-table-wrap">
                <table class="wr-table">
                    <thead><tr>
                        <th>대분류</th><th>중분류</th><th>종목 수</th><th>YTD</th>${weekHead}
                    </tr></thead>
                    <tbody>
                        ${groups.map(g => `
                        <tr>
                            <td>${g.large}</td>
                            <td>${g.mid}</td>
                            <td>${g.items.length}</td>
                            ${wrCell(avg(g.items.map(it => it.ytd)))}
                            ${Array.from({ length: nWeeks }, (_, i) => wrCell(avg(g.items.map(it => it.rets[i])), true)).join("")}
                        </tr>`).join("")}
                    </tbody>
                </table>
            </div>
        </div>`;
}

function wrCell(pct, highlight) {
    if (pct === null || pct === undefined) return '<td class="na">-</td>';
    const cls = pct > 0 ? "up" : pct < 0 ? "down" : "";
    const hi = highlight && pct >= 20 ? " wr-hi" : "";   // YTD는 제외, 주간 등락률 칸만 +20% 이상이면 연한 녹색
    const sign = pct > 0 ? "+" : "";
    return `<td class="${cls}${hi}">${sign}${pct.toFixed(1)}%</td>`;
}

const wrScrollTopBtn = document.getElementById("scroll-top-btn");
if (wrScrollTopBtn) {
    wrScrollTopBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    window.addEventListener("scroll", () => {
        wrScrollTopBtn.classList.toggle("visible", window.scrollY > 400);
    });
}

wrLoad();
