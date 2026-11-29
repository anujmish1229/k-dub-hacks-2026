// Builds the Town Lens business plan as a DECA-style written entry: an unnumbered title page and table of contents,
// then a numbered body of four pages that starts at "I. Executive Summary", on US Letter.
//
//   node docs/report/build.mjs        ->  docs/report/report.html and docs/Town-Lens-Business-Plan.pdf
//
// The water numbers and Figure 1 come from the site's own data (web/src/data/passes.json, web/public/data/history.json),
// so a new pass updates the report. Needs Google Chrome (printed headless). It stops if any page overflows.
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, "..", "..");
const passes = JSON.parse(readFileSync(join(ROOT, "web/src/data/passes.json"), "utf8"));
const history = JSON.parse(readFileSync(join(ROOT, "web/public/data/history.json"), "utf8"));

// ---------------------------------------------------------------- the numbers
const last = passes[passes.length - 1];
const openHa = last.measured.openWaterHa;
const vegHa = last.measured.vegWaterHa;
const normal = last.measured.normal;
const pctNormal = Math.round((openHa / normal.medianHa - 1) * 100);
const nov24 = history.frames.find((f) => f.month === "2024-11").openWaterHa;
const pct2024 = Math.round((openHa / nov24 - 1) * 100);
const nPasses = passes.length;
const firstDate = passes[0].date;
const fmtDay = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const minus = (n) => (n < 0 ? `−${Math.abs(n)}` : `+${n}`);
const money = (n) => (n < 0 ? `−$${Math.abs(n).toLocaleString("en-US")}` : `$${n.toLocaleString("en-US")}`);

// ---------------------------------------------------------------- Figure 1: the lagoon month by month
function monthChart() {
  const W = 672, H = 184, L = 40, R = 12, T = 16, B = 30;
  const frames = history.frames;
  const months = [];
  for (let d = new Date(Date.UTC(2024, 7, 1)); d <= new Date(Date.UTC(2026, 10, 1)); d.setUTCMonth(d.getUTCMonth() + 1)) months.push(d.toISOString().slice(0, 7));
  const x = (m) => L + (months.indexOf(m) / (months.length - 1)) * (W - L - R);
  const y = (ha) => T + (1 - ha / 1200) * (H - T - B);
  const band = months.map((m) => ({ m, n: history.normal[String(Number(m.slice(5)))] })).filter((p) => p.n);
  const area = `M${band.map((p) => `${x(p.m).toFixed(1)},${y(p.n.highHa).toFixed(1)}`).join("L")}L${band
    .slice()
    .reverse()
    .map((p) => `${x(p.m).toFixed(1)},${y(p.n.lowHa).toFixed(1)}`)
    .join("L")}Z`;
  // the line breaks where a month has no map (July and August 2026)
  const segs = [];
  let cur = [];
  for (const m of months) {
    const f = frames.find((q) => q.month === m);
    if (f) cur.push(`${x(m).toFixed(1)},${y(f.openWaterHa).toFixed(1)}`);
    else if (cur.length) (segs.push(cur), (cur = []));
  }
  if (cur.length) segs.push(cur);
  const dot = (m, label, dx = 6, dy = -6, anchor = "start") => {
    const f = frames.find((q) => q.month === m);
    return `<circle cx="${x(m)}" cy="${y(f.openWaterHa)}" r="3.2" fill="#1F5A99" stroke="#fff" stroke-width="1.5"/><text x="${x(m) + dx}" y="${y(f.openWaterHa) + dy}" text-anchor="${anchor}" class="lab">${label.replace("{ha}", f.openWaterHa)}</text>`;
  };
  const ticks = [0, 400, 800, 1200].map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#d9dde5" stroke-width="0.7"/><text x="${L - 6}" y="${y(v) + 3}" text-anchor="end" class="ax">${v.toLocaleString("en-US")}</text>`).join("");
  const xl = [["2024-08", "Aug 2024"], ["2025-01", "Jan 2025"], ["2025-07", "Jul 2025"], ["2026-01", "Jan 2026"], ["2026-11", "Nov 2026"]]
    .map(([m, t], i, a) => `<text x="${x(m)}" y="${H - 6}" text-anchor="${i === 0 ? "start" : i === a.length - 1 ? "end" : "middle"}" class="ax">${t}</text>`)
    .join("");
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Open water in the Caño Negro lagoon each month, August 2024 to November 2026, against the normal range">
    <style>.ax{font:8px "Times New Roman",serif;fill:#555}.lab{font:bold 8.5px "Times New Roman",serif;fill:#1F3864}</style>
    ${ticks}<text x="${L - 6}" y="${T - 6}" text-anchor="end" class="ax">ha</text>
    <path d="${area}" fill="rgba(43,108,176,0.16)"/>
    ${segs.map((s) => `<path d="M${s.join("L")}" fill="none" stroke="#1F5A99" stroke-width="1.8" stroke-linejoin="round"/>`).join("")}
    ${dot("2024-11", "Nov 2024: {ha} ha", -7, -3, "end")}${dot("2026-03", "Dry season: {ha} ha", 0, 14, "middle")}${dot("2026-11", "Nov 2026: {ha} ha", -4, 16, "end")}
    ${xl}
  </svg>`;
}

// ---------------------------------------------------------------- small helpers for the page HTML
const table = (head, rows, cls = "") => `<table class="${cls}"><thead><tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
const sec = (n, title, id) => `<h1 class="sec" id="${id}">${n}. ${title}</h1>`;
const sub = (l, title) => `<h2>${l}. ${title}</h2>`;
const s = (...n) => `<sup>${n.join(",")}</sup>`;
const LOGO = `<svg viewBox="0 0 32 32" width="64" height="64" aria-hidden="true"><circle cx="16" cy="16" r="12.5" fill="none" stroke="#1F3864" stroke-width="1.3"/><circle cx="16" cy="16" r="6" fill="none" stroke="#1F3864" stroke-width="1.3"/><path d="M5 19.5c3.6-2.2 7.4-2.2 11 0s7.4 2.2 11 0" fill="none" stroke="#2B6CB0" stroke-width="1.6"/></svg>`;

// ---------------------------------------------------------------- the financial model (planning assumptions)
// Every figure on the financial page and in the summary is computed here, so the statement always adds up.
// A lean, bootstrapped plan: three founders paid part-time in Year 1, salaries only as contracts are signed.
const fin = (() => {
  const Y = [0, 1, 2];
  const sum = (...rows) => Y.map((i) => rows.reduce((t, r) => t + r[i], 0));
  const r100 = (n) => Math.round(n / 100) * 100;
  const price = { site: 4_800, license: 50_000, ha: 2, report: 10_000, runSite: 100, onboardSite: 2_500, onboardLicense: 5_000 };
  const units = { sites: [5, 11, 15], licenses: [0, 1, 2], ha: [5_000, 40_000, 80_000], reports: [3, 3, 4] };
  const added = (a) => a.map((n, i) => n - (a[i - 1] ?? 0));
  const rev = {
    sites: units.sites.map((n) => n * price.site),
    licenses: units.licenses.map((n) => n * price.license),
    verification: units.ha.map((n) => n * price.ha),
    reports: units.reports.map((n) => n * price.report),
  };
  const revenue = sum(rev.sites, rev.licenses, rev.verification, rev.reports);
  const cor = {
    hosting: [2_400, 6_000, 12_000], // serverless hosting and Gemini; the satellite data is free
    onboarding: Y.map((i) => added(units.sites)[i] * price.onboardSite + added(units.licenses)[i] * price.onboardLicense),
    field: Y.map((i) => 0.1 * rev.verification[i] + 1_500 * units.reports[i]), // field checks and report work
    support: [0, 15_000, 30_000], // a coordinator in Costa Rica, part-time then full-time
  };
  const cost = sum(cor.hosting, cor.onboarding, cor.field, cor.support);
  const gross = Y.map((i) => revenue[i] - cost[i]);
  const opex = { team: [30_000, 3 * 34_000 * 1.1, 3 * 50_000 * 1.1], sales: [7_000, 18_000, 32_000], admin: [5_500, 12_000, 18_000] };
  const opTotal = sum(opex.team, opex.sales, opex.admin);
  const operating = Y.map((i) => gross[i] - opTotal[i]);
  const taxOn = (n) => r100(Math.max(0, n) * 0.12);
  const tax = operating.map(taxOn);
  const net = Y.map((i) => operating[i] - tax[i]);
  // cash: $15,000 to start. Yearly plans (sites, licenses) are billed in advance; verification and reports are
  // paid about 45 days after delivery, so only those are owed at year end.
  const start = 15_000;
  const owed = Y.map((i) => ((rev.verification[i] + rev.reports[i]) * 45) / 365);
  const before = [];
  Y.forEach((i) => before.push((before[i - 1] ?? start) + net[i] - (owed[i] - (owed[i - 1] ?? 0))));
  // Year 3 profit above a steadily growing reserve goes into opening the next countries (marketing plan, months
  // 18 to 36), so cash at year end rises by the same amount each year
  const c1 = r100(before[0]), c2 = r100(before[1]);
  const invest = [0, 0, Math.max(0, r100(before[2] - (2 * c2 - c1)))];
  const cash = Y.map((i) => before[i] - invest.slice(0, i + 1).reduce((a, b) => a + b, 0));
  // Year 1 break-even: onboarding and field work vary with sales; everything else is fixed
  const variable = cor.onboarding[0] + cor.field[0];
  const contribution = (revenue[0] - variable) / revenue[0];
  const fixed = cor.hosting[0] + cor.support[0] + opTotal[0];
  const breakEven = fixed / contribution;
  // sensitivity: only half the hectares sell, every year
  const half = Y.map((i) => {
    const op = operating[i] - rev.verification[i] / 2 + 0.1 * (rev.verification[i] / 2);
    return op - taxOn(op);
  });
  return {
    Y, price, units, rev, revenue, cor, cost, gross, opex, operating, tax, net, cash, invest, start, fixed, contribution, breakEven, half,
    payback: price.onboardSite / ((price.site - price.runSite) / 12),
  };
})();
const n$ = (n) => (n < 0 ? "−" : "") + Math.abs(Math.round(n)).toLocaleString("en-US");
const pct = (a, b) => `${Math.round((a / b) * 100)}%`;
const k$ = (n) => `$${Math.round(n / 1000).toLocaleString("en-US")},000`;
const statement = () => {
  const row = (label, basis, vals, cls = "") => `<tr class="${cls}"><td>${label}</td><td>${basis}</td>${vals.map((v) => `<td>${v}</td>`).join("")}</tr>`;
  const u = fin.units;
  const list = (a) => a.map((n) => n.toLocaleString("en-US")).join(", ");
  return `<table class="is"><thead><tr><th>Income statement (US$)</th><th>Basis</th><th>Year 1</th><th>Year 2</th><th>Year 3</th></tr></thead><tbody>
    ${row("Site plans", `${list(u.sites)} sites × $4,800 a year`, fin.rev.sites.map(n$))}
    ${row("Country licenses", `${list(u.licenses)} agencies × $50,000 a year`, fin.rev.licenses.map(n$))}
    ${row("Verification", `${list(u.ha)} ha × $2 a year`, fin.rev.verification.map(n$))}
    ${row("Evidence reports", `${list(u.reports)} reports × $10,000`, fin.rev.reports.map(n$))}
    ${row("Total revenue", "", fin.revenue.map(n$), "tot")}
    ${row("Cost of revenue", "Hosting, AI, site setup, field work, local support", fin.cost.map(n$))}
    ${row("Gross profit", `Gross margin ${fin.Y.map((i) => pct(fin.gross[i], fin.revenue[i])).join(", ")}`, fin.gross.map(n$), "tot")}
    ${row("Salaries and benefits", "3 founders: part-time, then $34k and $50k each + 10%", fin.opex.team.map(n$))}
    ${row("Sales and marketing", "Promotion, events, travel to Costa Rica", fin.opex.sales.map(n$))}
    ${row("General and administrative", "Legal, accounting, insurance, software", fin.opex.admin.map(n$))}
    ${row("Operating income (EBITDA)", "No loans or large equipment", fin.operating.map(n$), "tot")}
    ${row("Income tax", "Estimated at a 12% small-business rate", fin.tax.map(n$))}
    ${row("Net income", `Net margin ${fin.Y.map((i) => pct(fin.net[i], fin.revenue[i])).join(", ")}`, fin.net.map(n$), "tot net")}
    ${row("Invested in new countries", "Year 3 profit spent opening the next countries", fin.invest.map(n$))}
    ${row("Cash at year end", `Starts at ${k$(fin.start)}; yearly plans are billed in advance`, fin.cash.map((n) => n$(Math.round(n / 100) * 100)))}
  </tbody></table>`;
};

// ---------------------------------------------------------------- the body, page by page
const body = [
  // ---------------------------------------------------------------- page 1
  `${sec("I", "Executive Summary", "s1")}
  <div class="stats">
    <div><b>${minus(pct2024)}%</b><span>open water in Caño Negro compared with November 2024</span></div>
    <div><b>${nPasses}</b><span>radar passes measured, each checked against NASA</span></div>
    <div><b>9</b><span>wetlands we watch across the Americas</span></div>
    <div><b>Year 1</b><span>when we expect a profit; the daily guide is free</span></div>
  </div>
  <p><b>Town Lens uses free satellite radar from NASA and India's space agency to tell wetland communities, in simple words, what is happening to their water. We sell the detailed data to the agencies and programs that already have to track wetlands.</b> Every six days, even through cloud, it tells the people of Caño Negro, Costa Rica, how much water their wetland holds compared with a normal year. It also flags land that may be draining, sends rangers to check, and gives SINAC, Costa Rica's protected-areas agency, a dated report with sources.</p>
  ${sub("A", "The Problem")}
  <p>About 22% of the world's wetlands have disappeared since 1970${s(1)}, and 74% of the 2,535 wetlands listed as internationally important (Ramsar sites) have out-of-date records${s(2)}. Caño Negro, a Ramsar wetland in northern Costa Rica, is a good example. Its 800-hectare lagoon almost empties every dry season${s(3)}, canals drain the land around it for pineapple and cattle${s(4)}, and the environmental court has looked into 19 cases${s(5)}. Clouds hide the ground from ordinary satellites for most of the year, so a local group had to pay for aerial photos just to show the lagoon was shrinking${s(5)}.</p>
  ${sub("B", "The Solution")}
  <p>Town Lens reads NISAR, a radar satellite that NASA and ISRO launched in 2025${s(6)}. Its signal passes through cloud and partly through plants. Before we show any number, we check each pass against NASA's OPERA water maps${s(7)}. We then explain it in simple Spanish on a website and an iPhone app, with one word for each activity (boats, cattle, farming, drinking water) and a report people can take to the authorities. A field office turns radar flags and residents' reports into jobs for rangers and the local water association, and what they find goes back into the record.</p>
  ${sub("C", "The Business")}
  <p>The daily guide is free for everyone. Organizations pay for the technical side through site plans, country licenses, per-hectare checks for carbon and conservation-payment programs, and evidence reports. Because the satellite data is free, sales can grow much faster than costs: <b>$${n$(fin.revenue[0])} in Year 1, $${n$(fin.revenue[1])} in Year 2 and $${n$(fin.revenue[2])} in Year 3</b>. Because we keep the team small at first, we expect a <b>small profit in Year 1</b> ($${n$(fin.net[0])}), growing to $${n$(fin.net[2])} in Year 3 with a ${pct(fin.gross[2], fin.revenue[2])} gross margin. We need only ${k$(fin.start)} to start, with no loans and no investors.</p>
  ${sec("II", "The Problem, SDG 6 and the Market", "s2")}
  ${sub("A", "Proof on Real Data")}
  <p>We have measured all ${nPasses} NISAR passes over Caño Negro since ${fmtDay(firstDate)}, and every one agrees with NASA's OPERA maps on 68% to 89% of the water${s(13)}. On ${fmtDay(last.date)} the lagoon held <b>${openHa} ha of open water</b>, plus ${vegHa} ha of water under plants. That is <b>${Math.abs(pctNormal)}% below normal for November</b> (${normal.lowHa} to ${normal.highHa} ha) and ${Math.abs(pct2024)}% less than in November 2024 (${nov24} ha). The UN tracks this change for whole countries under SDG 6.6.1${s(8)}; we track it for one community.</p>
  <figure class="fig">${monthChart()}
    <figcaption><b>Figure 1.</b> Open water in the Caño Negro lagoon each month (line) compared with the normal range for that month (shaded). It almost empties every dry season, and this November is below normal. Monthly values come from NASA's OPERA maps${s(7, 13)}, so they differ slightly from single NISAR passes.</figcaption>
  </figure>`,

  // ---------------------------------------------------------------- page 2
  `${sub("B", "How Town Lens Targets SDG 6")}
  <p>SDG 6 calls for clean water and sanitation for everyone. Town Lens works on all eight targets, six directly. The main one is 6.6, protecting wetlands: we measure what indicator 6.6.1 measures${s(8)}, for one town every six days.</p>
  ${table(
    ["SDG 6 target", "What Town Lens does", "How we will measure it"],
    [
      ["<b>6.1</b> Safe drinking water", `Maps drinking-water risk at 261 places, sends crews to sample, and checks results against legal limits${s(14)}`, "Water tests logged and unsafe results followed up"],
      ["<b>6.2</b> Sanitation (indirect)", "Flags homes that flood or sit on low ground, where latrines and septic tanks can leak into wells", "Flood-prone homes checked after high water"],
      ["<b>6.3</b> Better water quality", "Measures how muddy the lagoon is on clear days; crews log turbidity and chlorine", "Turbidity over time at each site"],
      ["<b>6.4</b> Deal with water scarcity", "Shows when the wetland is drier than normal and where backup water is, so farms and homes can plan", "Dry-season outlooks shared with farmers"],
      ["<b>6.5</b> Manage water together, across borders", "One record for SINAC, the water association and farmers; the same method for shared wetlands like Lake Titicaca", "Agencies and countries using the same record"],
      ["<b>6.6</b> Protect and restore wetlands (main target)", "Measures open water and water under plants every six days against normal, and flags land that may be draining", "Hectares watched, flags confirmed on the ground, cases sent to SINAC"],
      ["<b>6.a</b> Support for developing countries (indirect)", "Turns free NASA and ISRO radar into a tool Latin American agencies can run, with training in Spanish", "Local staff trained, sites in developing countries"],
      ["<b>6.b</b> Local people take part in water decisions", "Residents report what they see by voice or photo. Each report becomes a job, and they hear what the crew found", "Reports received, acted on and answered"],
    ],
    "sdg",
  )}
  <p class="tight">Each number is checked against a second satellite source and by crews on the ground, so SINAC can act on it. Organizations pay for the technical side, which keeps the daily guide free for the communities that live with the water.</p>
  ${sub("C", "Industry and Trends")}
  <p>Earth observation analytics was worth US$5.1 billion in 2024 and grows about 6.2% a year, led by environmental monitoring${s(9)}. <b>Radar data is now better and free</b> (NISAR and OPERA${s(6, 7)}), and <b>carbon markets pay more for wetlands</b>: about US$26 a tonne for mangrove credits against US$6.63 overall${s(10)}, as long as the wetland is still there.</p>
  ${sub("D", "Market Size and Customers")}
  ${table(
    ["Market", "What it includes", "Size"],
    [
      ["<b>TAM</b> (total)", "Every Ramsar site in the world", `2,535 sites covering 257.9 million ha${s(2)}`],
      ["<b>SAM</b> (we can serve)", "Wetland monitoring in the Americas, starting with Costa Rica", `Costa Rica: 12 Ramsar sites (569,742 ha)${s(11)}; US$26M in FONAFIFO contracts, 2024${s(12)}`],
      ["<b>SOM</b> (we aim to win in 3 years)", "15 paying sites, 2 country licenses, 80,000 ha being checked and 4 reports a year", `${k$(fin.revenue[2])} a year by Year 3 (our planning estimate)`],
    ],
    "w3",
  )}
  <div class="gap"></div>
  ${table(
    ["Segment", "What they need", "How they pay"],
    [
      ["<b>Communities</b>: associations, residents, fishers, guides", "“Is it drier than normal? Is someone draining it?” Proof the authorities will accept", "The daily guide is free; they help check things on the ground"],
      ["<b>Agencies</b>: SINAC and similar agencies", "Dated numbers with sources for many sites, and crews sent where they are needed", "Country license"],
      ["<b>Payment and carbon programs</b>: FONAFIFO, blue carbon", "Proof that the wetland they pay for is still there, between costly field audits", "Per-hectare checks"],
      ["<b>Researchers and lawyers</b>", "A dated water record that others can repeat", "Evidence reports, site plans"],
    ],
    "w3",
  )}
  ${sub("E", "Competition")}
  ${table(
    ["Competitor", "What they offer", "How Town Lens is different"],
    [
      ["UNEP Global Wetland Watch", "World wetland maps for SDG reporting", "Local alerts and field checks, in Spanish"],
      ["SEI WetSAT-ML", "Free flood-mapping code for researchers", "Made for residents; sees under plants"],
      ["ICEYE, Floodbase", "Paid flood data for insurers", "For slow wetland loss, at agency prices"],
      ["Doing nothing new", "Field visits and aerial photos", "Every six days, through cloud, dated"],
    ],
    "w3",
  )}`,

  // ---------------------------------------------------------------- page 3
  `${sec("III", "Product and Operations", "s3")}
  ${sub("A", "How It Works")}
  <div class="flow">
    <div><b>1. Satellites</b>NISAR radar about every 6 days, NASA's OPERA maps, water history since 1984, land cover</div>
    <div><b>2. Pipeline</b>Checks for new passes every 6 hours, maps open water and water under plants, compares with normal, flags draining</div>
    <div><b>3. Check</b>Every NISAR pass is compared with OPERA. If the two disagree, we show no number</div>
    <div><b>4. Products</b>The residents' guide, the iPhone app, the technical map and report, and the field office</div>
    <div><b>5. People</b>Residents plan their day, crews check on the ground, and SINAC and paying programs get dated reports</div>
  </div>
  ${sub("B", "Features and Status")}
  ${table(
    ["Part", "What it does", "Status"],
    [
      ["<b>Data pipeline</b> (Python)", "Processes NISAR, OPERA, water history since 1984 and land cover. Spots possible draining, measures muddy water and maps drinking-water risk at 261 places", "Working; checks for new passes every 6 hours"],
      ["<b>Residents' guide</b> (web)", "A weather app for the wetland: today's condition, a word for each activity, the season ahead, photo checks, backup water sources and spoken questions", "Live; free for everyone"],
      ["<b>Technical side and map</b>", "Each pass and how it was checked, SDG 6.6.1, history since 1984, projections, places at risk, a report builder for SINAC, any wetland in the Americas", "Live; paid plans for organizations"],
      ["<b>Field office</b>", "Turns requests and radar flags into costed jobs. Crews accept them by phone and report by tapping, photo or voice. It plans the week around skills, shifts, storms and the radar, reads lab sheets, and has logins for each role", "Live; paid, with a Postgres database"],
      ["<b>iPhone app</b> (SwiftUI)", "Today, map, field checks, 3D and AR, widgets, Siri, voices that work offline, and a tab for field crews", "Working in the simulator"],
    ],
    "w3 feat",
  )}
  <div class="figrow">
    <figure class="fig"><img src="fig-product.jpg" alt="Four screens of Town Lens">
      <figcaption><b>Figure 2.</b> The working product on real Caño Negro data. Top: the residents' daily guide and the technical map. Bottom: the field office board and the iPhone app.</figcaption>
    </figure>
    <div>
      ${sub("C", "Operations and Quality Control")}
      <ul>
        <li><b>Low running costs.</b> The data is free and open (NASA, JRC, ESA, OpenStreetMap), and hosting costs about US$100 a month for the pilot. Adding a wetland takes one line of settings, plus about US$2,500 to set up with local staff.</li>
        <li><b>Checked twice, then on the ground.</b> Every NISAR pass is compared with OPERA, and crews and residents check on the ground. When they disagree, we keep it as a lead to follow up.</li>
        <li><b>Careful claims.</b> We never estimate water depth. A drainage flag only says it “needs checking on the ground” and never names anyone. AI only rewords numbers we measured, and a person confirms anything it fills in.</li>
        <li><b>Tested.</b> About 190 automated tests across the pipeline, website and app run on every change.</li>
      </ul>
    </div>
  </div>
  ${sec("IV", "Marketing Plan", "s4")}
  <p class="quote">For agencies and programs, Town Lens is an independent record of a wetland's water. For residents, it shows whether their wetland is drying out. Each group trusts it more because the other uses it.</p>
  ${table(
    ["Pilot, months 0 to 6", "Costa Rica, months 6 to 18", "The Americas, months 18 to 36"],
    [
      [
        "Caño Negro, with the community association and the local SINAC office, through the January to April dry season. Goals: one report SINAC accepts instead of aerial photos, and our first paid site plans and evidence reports.",
        "The other Ramsar sites (Palo Verde and Térraba-Sierpe are already in the app), a country license with SINAC, and a verification pilot with FONAFIFO or the marine PSA program.",
        "Blue-carbon and restoration projects, then agencies for the Pantanal, Lake Titicaca, the Paraná Delta and the Everglades, which we already watch.",
      ],
    ],
    "w3",
  )}`,

  // ---------------------------------------------------------------- page 4
  `<p class="tight"><b>Price.</b> The daily guide (the weather-app part) and sending reports are free for everyone. The technical side (data, maps, downloads, reports) and the field office are paid plans for organizations (section V). <b>Place.</b> The website and App Store, plus direct sales to organizations. <b>Promotion.</b> We will share the Caño Negro case study, run Spanish workshops, attend Ramsar and SDG 6 events and partner with CATIE and the University of Costa Rica. <b>Sales.</b> We find buyers in the Ramsar list and carbon registries, offer a free 90-day trial, check it in the field with them and sign a contract.</p>
  ${sec("V", "Financial Plan", "s5")}
  <p class="note">These are planning estimates that we will test with SINAC, FONAFIFO and a blue-carbon developer. The daily guide is always free.</p>
  ${statement()}
  <p class="tight"><b>Break-even.</b> Year 1 fixed costs are ${money(Math.round(fin.fixed / 100) * 100)}. Each dollar of sales keeps ${Math.round(fin.contribution * 100)} cents after setup and field work, so we break even at about ${k$(fin.breakEven)} in sales, just under the Year 1 plan of ${money(fin.revenue[0])}. <b>Payback.</b> A site plan costs about $100 a year to run and earns back its setup cost in about ${Math.round(fin.payback)} months. Our $2 a hectare is about 1.8% of what a mangrove hectare earns in carbon credits${s(10)}. <b>Starting money.</b> ${k$(fin.start)} covers start-up costs and the weeks before customers pay: $5,000 from the founders and $10,000 from prizes or SDG grants. <b>If sales are slower.</b> With half the hectares sold, ${((parts) => parts.slice(0, -1).join(', ') + ' and ' + parts.at(-1))(fin.half.map((v, i) => `Year ${i + 1} would ${v < 0 ? 'lose' : 'earn'} ${money(Math.abs(Math.round(v / 100) * 100))}`))}, so full salaries wait for those contracts.</p>
  ${sec("VI", "Risks", "s6")}
  ${table(
    ["Risk", "How we manage it"],
    [
      ["Organizations use the free guide", "The free guide has plain words, not data; data, reports and downloads need a paid plan"],
      ["Customers won't pay our prices", "Test prices with three buyers first, start with grant-funded pilots, sell licenses for many sites"],
      ["A wrong drainage flag hurts someone", "Flags say “needs checking on the ground”, crews check them, and no one is named"],
      ["People doubt our accuracy", "Two data sources, ground checks, clear limits on each report, an accuracy study in 2028"],
      ["Data sources or licenses change", "Several free sources; two non-commercial map layers will be replaced before our first sale"],
    ],
    "w2",
  )}
  ${sec("VII", "Conclusion", "s7")}
  <p class="tight">Wetlands are vanishing faster than anyone measures them, and the people beside them pay the price without proof. Town Lens already works on real radar for Caño Negro and eight other wetlands. The daily guide is free for residents, and organizations pay for the technical side. Next is a dry-season pilot in Caño Negro, January to April 2027.</p>
  ${sec("VIII", "Bibliography", "s8")}
  <ol class="bib">
    <li>Ramsar Convention (2025). <i>Global Wetland Outlook 2025.</i> ramsar.org</li>
    <li>Ramsar Convention (2025). <i>Status of the Ramsar List</i>, COP15 Doc. 9.</li>
    <li>SINAC. <i>Caño Negro: Aves, Agua y Gente.</i> sinac.go.cr</li>
    <li>Mongabay Latam, Agencia Ocote (2021). <i>Piñas en la mira.</i></li>
    <li>UCR Kioscos Ambientales. <i>Humedal Caño Negro.</i> ucr.ac.cr</li>
    <li>NASA. <i>NISAR data.</i> science.nasa.gov/mission/nisar</li>
    <li>NASA Earthdata. <i>OPERA DSWx product suite.</i></li>
    <li>UNEP. <i>SDG indicator 6.6.1.</i> sdgs.unep.org/indicator661</li>
    <li>Grand View Research. <i>Earth Observation Market, 2025–2030.</i></li>
    <li>Frontiers in Marine Science (2025). <i>Blue Carbon Cost Tool.</i></li>
    <li>Ramsar Sites Information Service. <i>Costa Rica summary.</i></li>
    <li>MINAE (2024). <i>R-135-2024-MINAE</i>; Delfino.cr (2026), Fonafifo.</li>
    <li>Town Lens (2026). <i>Data, code and live site.</i> town-lens.vercel.app</li>
    <li>Costa Rica. <i>Decreto 38924-S</i>, drinking-water rule. UNEP LEAP.</li>
  </ol>`,
];

// the table of contents reads where each section landed
const SECTIONS = [
  ["s1", "I", "Executive Summary"],
  ["s2", "II", "The Problem, SDG 6 and the Market"],
  ["s3", "III", "Product and Operations"],
  ["s4", "IV", "Marketing Plan"],
  ["s5", "V", "Financial Plan"],
  ["s6", "VI", "Risks"],
  ["s7", "VII", "Conclusion"],
  ["s8", "VIII", "Bibliography"],
];
const pageOf = (id) => body.findIndex((p) => p.includes(`id="${id}"`)) + 1;
const FIGS = [
  ["Figure 1", "The Caño Negro lagoon, month by month", pageOf("s2")],
  ["Figure 2", "The working product", pageOf("s3")],
];

const CSS = `
@page { size: Letter; margin: 0 }
* { box-sizing: border-box }
html, body { margin: 0; padding: 0 }
body { font-family: "Times New Roman", Times, serif; color: #141414; font-size: 10.4pt; line-height: 1.27; -webkit-print-color-adjust: exact; print-color-adjust: exact }
.page { width: 8.5in; height: 11in; position: relative; overflow: hidden; page-break-after: always; background: #fff }
.page:last-child { page-break-after: auto }
.hdr { position: absolute; top: 0.38in; left: 0.8in; right: 0.8in; display: flex; justify-content: space-between; font-size: 8.5pt; color: #4a5568; letter-spacing: 0.06em; text-transform: uppercase; border-bottom: 0.7pt solid #1F3864; padding-bottom: 3pt }
.ftr { position: absolute; bottom: 0.36in; left: 0; right: 0; text-align: center; font-size: 10pt }
.body { position: absolute; top: 0.66in; bottom: 0.62in; left: 0.8in; right: 0.8in; overflow: hidden }
h1.sec { font-size: 12.5pt; color: #1F3864; text-transform: uppercase; letter-spacing: 0.05em; border-bottom: 1.3pt solid #1F3864; margin: 8pt 0 4pt; padding-bottom: 2pt }
.body > h1.sec:first-child, .body > h2:first-child { margin-top: 2pt }
h2 { font-size: 10.8pt; margin: 6pt 0 2pt; color: #1F3864 }
p { margin: 0 0 4pt; text-align: justify; hyphens: auto }
p.tight { margin-top: 4pt }
p.small, .small { font-size: 9pt }
p.note { font-size: 9pt; font-style: italic; color: #333 }
p.quote { font-style: italic; border-left: 2.5pt solid #1F3864; padding-left: 7pt }
ul { margin: 2pt 0 4pt; padding-left: 14pt } li { margin-bottom: 2.5pt; text-align: justify }
sup { font-size: 6.3pt; line-height: 0 }
table { border-collapse: collapse; width: 100%; font-size: 8.7pt; line-height: 1.2; margin: 3pt 0 4pt }
th { background: #1F3864; color: #fff; text-align: left; padding: 2.6pt 5pt; font-weight: bold; vertical-align: bottom }
td { border-bottom: 0.5pt solid #c3c9d4; padding: 2.4pt 5pt; vertical-align: top }
tbody tr:nth-child(even) td { background: #F1F4F9 }
table.w3 td:first-child { width: 27% } table.w3 td:nth-child(2) { width: 38% }
table.feat td:first-child { width: 19% } table.feat td:nth-child(2) { width: 61% } table.feat td:last-child { width: 20% }
table.w2 td:first-child { width: 30%; font-weight: bold }
table.num td:not(:first-child), table.num th:not(:first-child) { text-align: right; white-space: nowrap }
table.fin td:nth-child(2) { white-space: nowrap }
table.sdg td:first-child { width: 22% } table.sdg td:nth-child(2) { width: 47% }
table.sdg { font-size: 8.3pt; line-height: 1.13 } table.sdg td { padding: 1.7pt 5pt }
table.is { font-size: 8.4pt; line-height: 1.1; margin: 4pt 0 5pt }
table.is td { padding: 1.25pt 5pt; background: none !important }
table.is td:first-child { width: 27% } table.is td:nth-child(2) { width: 43%; color: #444 }
table.is td:nth-child(n+3), table.is th:nth-child(n+3) { width: 10%; text-align: right; white-space: nowrap }
table.is tr.tot td { font-weight: bold; background: #E4E9F2 !important; border-top: 0.7pt solid #1F3864 }
table.is tr.tot td:nth-child(2) { font-weight: normal }
table.is tr.net td { border-bottom: 1.3pt double #1F3864 }
table.is .m { font-weight: normal; color: #444 }
.gap { height: 2pt }
.stats { display: grid; grid-template-columns: repeat(4, 1fr); border: 0.9pt solid #1F3864; margin: 3pt 0 7pt }
.stats div { padding: 5pt 8pt 6pt; border-right: 0.5pt solid #9aa7c0 } .stats div:last-child { border-right: 0 }
.stats b { display: block; font-size: 18pt; color: #1F3864; line-height: 1.05 } .stats span { font-size: 8.3pt; line-height: 1.15; display: block; margin-top: 2pt }
.fig { margin: 5pt 0 4pt } .fig img { width: 100%; display: block; border: 0.6pt solid #c3c9d4 }
figcaption { font-size: 8.4pt; line-height: 1.22; color: #333; margin-top: 3pt; text-align: justify }
.flow { display: grid; grid-template-columns: repeat(5, 1fr); gap: 0; margin: 3pt 0 2pt }
.flow div { border: 0.8pt solid #1F3864; padding: 4pt 5pt; font-size: 8.4pt; line-height: 1.2; position: relative; margin-right: 10pt; background: #F1F4F9 }
.flow div:last-child { margin-right: 0 }
.flow div:not(:last-child)::after { content: "▶"; position: absolute; right: -10.5pt; top: 42%; font-size: 7pt; color: #1F3864 }
.flow b { display: block; color: #1F3864; font-size: 9pt; margin-bottom: 1.5pt }
.two { display: grid; grid-template-columns: 0.92fr 1.08fr; gap: 10pt; align-items: start }
.figrow { display: grid; grid-template-columns: 1.35fr 1fr; gap: 11pt; align-items: start; margin-top: 3pt }
.figrow .fig { margin-top: 2pt } .figrow h2 { margin-top: 0 } .figrow li { font-size: 9.6pt; line-height: 1.22 }
ol.bib { columns: 2; column-gap: 14pt; font-size: 7.7pt; line-height: 1.2; margin: 2pt 0 0; padding-left: 13pt } ol.bib li { margin-bottom: 0.3pt; break-inside: avoid; text-align: left }
/* title page and contents */
.title { text-align: center; padding: 0.9in 0.9in 0 }
.title .event { font-size: 11pt; letter-spacing: 0.12em; text-transform: uppercase; color: #1F3864 }
.title h1 { font-size: 40pt; color: #1F3864; margin: 14pt 0 2pt; letter-spacing: 0.04em }
.title .kind { font-size: 15pt; letter-spacing: 0.18em; text-transform: uppercase; margin-bottom: 10pt }
.title .tag { font-size: 13pt; font-style: italic; color: #333; margin: 0 auto 18pt; max-width: 5.2in }
.title img { width: 6.2in; border: 0.8pt solid #1F3864 }
.title .who { position: absolute; bottom: 0.85in; left: 0; right: 0; font-size: 11.5pt; line-height: 1.55 }
.title .who b { color: #1F3864 }
.toc { padding: 1.1in 1.1in 0 }
.toc h1 { font-size: 15pt; color: #1F3864; letter-spacing: 0.08em; text-transform: uppercase; text-align: center; border-bottom: 1.3pt solid #1F3864; padding-bottom: 5pt; margin: 0 0 16pt }
.toc .row { display: flex; align-items: baseline; font-size: 12pt; margin: 0 0 9pt }
.toc .row .n { width: 0.55in } .toc .row .dots { flex: 1; border-bottom: 1.2pt dotted #777; margin: 0 6pt; transform: translateY(-3pt) }
.toc h2 { font-size: 11pt; color: #1F3864; text-transform: uppercase; letter-spacing: 0.06em; margin: 26pt 0 10pt }
.toc .fig-row { font-size: 11pt; margin-bottom: 6pt }
.toc .note { position: absolute; bottom: 0.9in; left: 1.1in; right: 1.1in; font-size: 9.5pt; color: #555; font-style: italic; text-align: center }
`;

const titlePage = `<section class="page"><div class="title">
  <div class="event">K-Dub Hacks 2026, Track 1: UN Sustainable Development Goals</div>
  <div style="margin-top:26pt">${LOGO}</div>
  <h1>TOWN LENS</h1>
  <div class="kind">Business Plan</div>
  <div class="tag">Satellite evidence for wetland communities, every six days, even through the clouds.</div>
  <img src="cover.jpg" alt="The Town Lens technical page: the radar lens cutting through cloud over Caño Negro">
  <div class="who">
    <div><b>Participants:</b> Anuj Mishra, Suad Alam and Tamir Saif</div>
    <div><b>Pilot site:</b> Caño Negro Wildlife Refuge, Los Chiles, Costa Rica</div>
    <div><b>Live:</b> town-lens.vercel.app</div>
    <div>November 29, 2026</div>
  </div>
</div></section>`;

const tocPage = `<section class="page"><div class="toc">
  <h1>Table of Contents</h1>
  ${SECTIONS.map(([id, n, t]) => `<div class="row"><span class="n">${n}.</span><span>${t}</span><span class="dots"></span><span>${pageOf(id)}</span></div>`).join("")}
  <h2>Figures and Tables</h2>
  ${[
    ...FIGS.map(([f, t, p]) => [`${f}. ${t}`, p]),
    ["SDG 6 targets, what Town Lens does and how we measure it", pageOf("s2") + 1],
    ["Market size, customers and competition", pageOf("s2") + 1],
    ["Projected income statement, Years 1 to 3", pageOf("s5")],
  ]
    .sort((a, b) => a[1] - b[1])
    .map(([t, p]) => `<div class="row fig-row"><span>${t}</span><span class="dots"></span><span>${p}</span></div>`)
    .join("")}
  <div class="note">The title page and this table of contents are not numbered. The numbered body begins with Section I.</div>
</div></section>`;

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Town Lens: Business Plan</title><style>${CSS}</style></head><body>
${titlePage}
${tocPage}
${body.map((b, i) => `<section class="page"><div class="hdr"><span>Town Lens</span><span>Business Plan, November 2026</span></div><div class="body">${b}</div><div class="ftr">${i + 1}</div></section>`).join("\n")}
</body></html>`;

const htmlPath = join(HERE, "report.html");
writeFileSync(htmlPath, html);

// ---------------------------------------------------------------- print with headless Chrome
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn(CHROME, ["--headless=new", "--hide-scrollbars", `--user-data-dir=${mkdtempSync(join(tmpdir(), "tl-report-"))}`, `--remote-debugging-port=${port}`, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let url = null;
for (let i = 0; i < 60 && !url; i++) {
  try {
    url = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page")?.webSocketDebuggerUrl ?? null;
  } catch {
    /* not up yet */
  }
  if (!url) await sleep(200);
}
if (!url) throw new Error("Chrome didn't start (set CHROME to its path)");
const ws = new WebSocket(url);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const pending = new Map();
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) (pending.get(msg.id)(msg), pending.delete(msg.id));
};
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
try {
  await send("Page.enable");
  await send("Page.navigate", { url: pathToFileURL(htmlPath).href });
  await sleep(2500);
  const over = (await send("Runtime.evaluate", { expression: `[...document.querySelectorAll('.body')].map((b, i) => b.scrollHeight > b.clientHeight + 1 ? (i + 1) + ': +' + (b.scrollHeight - b.clientHeight) + 'px' : null).filter(Boolean)`, returnByValue: true })).result.result.value;
  const room = (await send("Runtime.evaluate", { expression: `[...document.querySelectorAll('.body')].map((b) => { const last = b.lastElementChild.getBoundingClientRect().bottom - b.getBoundingClientRect().top; return Math.round(b.clientHeight - last) })`, returnByValue: true })).result.result.value;
  console.log("room left on each body page (px):", room.join(", "));
  if (over.length) {
    console.error("overflowing pages:", over.join(", "));
    process.exitCode = 1;
  }
  const pdf = await send("Page.printToPDF", { preferCSSPageSize: true, printBackground: true });
  const out = join(ROOT, "docs/Town-Lens-Business-Plan.pdf");
  writeFileSync(out, Buffer.from(pdf.result.data, "base64"));
  console.log("wrote", out);
} finally {
  ws.close();
  chrome.kill();
}
