// One drawing per project, built only from facts in its write-up. This file is
// markup; the motion lives in css/site.css (.play .fig .a-*). Each animation runs
// from a start state to the drawing as written here, so with reduced motion the
// finished drawing is what shows.

const R3 = v => Math.round(v * 1000) / 1000;
const S = (t, d, extra = '') => ` style="--t:${R3(t)}s${d == null ? '' : `;--d:${R3(d)}s`}${extra ? `;${extra}` : ''}"`;
const LINEAR = 'animation-timing-function:linear';
const rr = (x, y, w, h, r) =>
  `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}` +
  `H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
const ring = (cx, cy, r) => `M${cx} ${cy - r}A${r} ${r} 0 1 1 ${cx} ${cy + r}A${r} ${r} 0 1 1 ${cx} ${cy - r}`;
const draw = (cls, d, t, dur, extra) => `<path class="${cls} a-draw" pathLength="1" d="${d}"${S(t, dur, extra)}/>`;
const head = (x, y, t) => `<path class="ln-dim a-in" d="M${x - 7} ${y - 4.5}L${x} ${y}L${x - 7} ${y + 4.5}"${S(t, 0.2)}/>`;
const svg = (h, label, body) => `<svg class="fig" viewBox="0 0 560 ${h}" role="img" aria-label="${label}">${body}</svg>`;

// The attack as logged, played back with gaps in proportion to the clock:
// a long brute force, then six steps inside fifteen minutes.
function incident() {
  const y = min => 34 + min * 2.5;
  const at = min => 0.15 + (min / 147) * 2.4;
  const events = [
    [0, '13:49', 'Suricata flags a scan on MySQL port 3306', 'T1046 Network Service Scanning'],
    [39, '14:28', 'SSH brute force starts', 'T1110.001 Password Guessing'],
    [75, '15:04', 'In as admin after 807 failed guesses', 'T1078 Valid Accounts'],
    [96, '15:25', 'Adds a backdoor account with sudo rights', 'T1136.001 Create Account, T1098'],
    [132, '16:01', 'Logs back in over loopback', 'T1078 Valid Accounts'],
    [138, '16:07', 'Stages over 100 financial files', 'T1074.001 Local Data Staging'],
    [146, '16:15', 'Opens a root shell with sudo -i', 'T1548.003 Sudo'],
    [147, '16:16', 'A defender deletes the admin account', 'Response'],
  ];
  let body = '<text class="small dim" x="58" y="38" text-anchor="end">PDT</text>';
  for (const [min, label] of [[11, '14:00'], [71, '15:00'], [131, '16:00']]) {
    body += `<path class="ln" d="M64 ${y(min)}H72"/><text class="small dim" x="58" y="${y(min) + 4}" text-anchor="end">${label}</text>`;
  }
  body += draw('ln-dim', 'M72 34V404', 0.15, 2.42, LINEAR);
  body += draw('ln-am', `M72 ${y(39)}V${y(75)}`, at(39), (36 / 147) * 2.4, `${LINEAR};stroke-width:6`);
  events.forEach(([min, time, what, technique], k) => {
    const ey = y(min), ry = 40 + k * 52, t = at(min), defender = k === events.length - 1;
    body += draw('ln', `M72 ${ey}H100L150 ${ry - 5}H166`, t, 0.3);
    body += defender
      ? `<g class="a-pop"${S(t)}><circle cx="72" cy="${ey}" r="8" class="ln-ink f-bg"/><circle cx="72" cy="${ey}" r="3.5" class="f-ink"/></g>`
      : `<circle cx="72" cy="${ey}" r="4.5" class="f-am a-pop"${S(t)}/>`;
    body += `<g class="a-slide"${S(t + 0.06, null, '--dx:-14px')}>` +
      `<text x="176" y="${ry}" class="b${defender ? '' : ' am'}">${time}</text>` +
      `<text x="224" y="${ry}">${what}</text>` +
      `<text x="224" y="${ry + 17}" class="small dim">${technique}</text></g>`;
  });
  return svg(432, 'Attack timeline, 13:49 to 16:16 PDT: a port scan, an SSH brute force that got in as admin at 15:04 after 807 failed guesses, a backdoor sudo account at 15:25, a loopback login at 16:01, financial files staged at 16:07, a root shell at 16:15, and the defender deleting the admin account at 16:16.', body);
}

// The seven threats in the cells the report gives them, dropped in rank order,
// then the three notification deadlines one breach can start together.
function risk() {
  const cx = L => 95 + (L - 1) * 46, cy = I => 47 + (5 - I) * 46;
  const threats = [
    [4, 5, 'Internet attacks', 20],
    [4, 4, 'Production outages', 16],
    [3, 5, 'Vendor compromise', 15],
    [3, 4, 'Insider threats', 12],
    [4, 3, 'Lost or stolen devices', 12],
    [3, 3, 'Regulatory change', 9],
    [2, 4, 'Removed hardware', 8],
  ];
  let body = '';
  for (let L = 1; L <= 5; L++) {
    for (let I = 1; I <= 5; I++) {
      body += `<rect x="${cx(L) - 21.5}" y="${cy(I) - 21.5}" width="43" height="43" class="f-am" fill-opacity="${R3(0.04 + (L * I / 25) * 0.3)}"/>`;
    }
    body += `<text class="small dim" x="${cx(L)}" y="272" text-anchor="middle">${L}</text>`;
    body += `<text class="small dim" x="62" y="${cy(L) + 4}" text-anchor="end">${L}</text>`;
  }
  body += '<text class="small dim" x="187" y="292" text-anchor="middle">Likelihood</text>';
  body += '<text class="small dim" x="34" y="139" text-anchor="middle" transform="rotate(-90 34 139)">Impact</text>';
  threats.forEach(([L, I, name, score], k) => {
    const t = 0.2 + k * 0.18, ly = 40 + k * 32;
    body += `<g class="a-drop"${S(t)}><circle cx="${cx(L)}" cy="${cy(I)}" r="13" class="f-ink"/>` +
      `<text x="${cx(L)}" y="${cy(I) + 4.5}" class="num" text-anchor="middle">${k + 1}</text></g>`;
    body += `<g class="a-in"${S(t + 0.12, 0.35)}><circle cx="334" cy="${ly}" r="9" class="f-ink"/>` +
      `<text x="334" y="${ly + 4}" class="num small" text-anchor="middle">${k + 1}</text>` +
      `<text x="352" y="${ly + 5}" class="mid">${name}</text>` +
      `<text x="556" y="${ly + 5}" class="b am" text-anchor="end">${score}</text></g>`;
  });
  body += `<text class="small dim a-in" x="20" y="328"${S(1.5, 0.35)}>One breach can start all three at once</text>`;
  const clocks = [
    ['24 hours', 'early warning to the BSI', 0.7],
    ['72 hours', 'Bavaria’s data protection authority', 1.1],
    ['60 days', 'hospital customers, under HITECH', 2],
  ];
  clocks.forEach(([when, who, d], k) => {
    const y = 358 + k * 40;
    body += `<path class="ln" d="${ring(34, y, 13)}"/>` + draw('ln-am', ring(34, y, 13), 1.65, d, LINEAR);
    body += `<text x="60" y="${y + 5}" class="a-in"${S(1.65, 0.3)}><tspan class="b">${when}</tspan><tspan class="dim" dx="8">${who}</tspan></text>`;
  });
  return svg(460, 'Risk matrix of likelihood against impact. In rank order: internet attacks 20, production outages 16, vendor compromise 15, insider threats 12, lost or stolen devices 12, regulatory change 9, removed hardware 8. One breach can start three deadlines at once: 24 hours to the BSI, 72 hours to Bavaria’s data protection authority, and 60 days to hospital customers under HITECH.', body);
}

// The free scan: five checks in turn, then the report.
function earthshaker() {
  const checks = ['DNS records', 'TLS certificate', 'Security headers', 'Certificate transparency logs', 'Known vulnerabilities'];
  let body = draw('ln-dim', rr(20, 22, 300, 44, 6), 0.1, 0.6);
  body += `<text x="36" y="49" class="a-in"${S(0.3, 0.4)}>example.com</text>`;
  body += draw('ln', 'M34 100V300', 0.5, 1.6, LINEAR);
  checks.forEach((name, k) => {
    const y = 100 + k * 50, t = 0.55 + k * 0.32;
    body += `<circle cx="34" cy="${y}" r="11" class="ln-dim f-bg a-pop"${S(t, 0.8)}/>`;
    body += draw('ln-am', `M28.5 ${y + 0.5}L32.3 ${y + 4.5}L39.5 ${y - 4.1}`, t + 0.15, 0.3);
    body += `<text x="56" y="${y + 5}" class="a-in"${S(t, 0.35)}>${name}</text>`;
  });
  body += draw('ln-dim', 'M296 200H346', 2.05, 0.3) + head(348, 200, 2.3);
  let lines = '';
  [[150, 124], [166, 108], [182, 116], [224, 120], [240, 96], [256, 112]].forEach(([y, w]) => {
    lines += `<rect x="378" y="${y}" width="${w}" height="6" rx="3" class="f-dim" fill-opacity="0.4"/>`;
  });
  body += `<g class="a-slide"${S(2.25, null, '--dx:-36px')}>` +
    `<path class="ln-ink f-bg" d="M360 92H496L520 116V312H360Z"/><path class="ln-dim" d="M496 92V116H520"/>` +
    `<rect x="378" y="122" width="72" height="9" rx="2" class="f-ink" fill-opacity="0.85"/>${lines}` +
    `<rect x="378" y="204" width="58" height="7" rx="3" class="f-am" fill-opacity="0.8"/>` +
    `<text x="378" y="294" class="b am">PDF</text></g>`;
  return svg(330, 'A passive scan of a domain checks DNS records, the TLS certificate, security headers, certificate transparency logs and known vulnerabilities in turn, then produces a PDF report.', body);
}

// Five records that each know part of the story, matched to one device and one person.
function network() {
  const sources = ['DHCP lease', 'Auth session', 'Active Directory log', 'NetBIOS name', 'Aruba client list'];
  const arrive = [0.5, 0.8, 0.62, 0.95, 0.7];
  let body = '';
  sources.forEach((name, k) => {
    const y = 64 + k * 68;
    body += `<text x="168" y="${y + 5}" text-anchor="end" class="a-in"${S(0.1, 0.4)}>${name}</text>`;
    body += `<circle cx="184" cy="${y}" r="4" class="f-ink a-pop"${S(0.15, 0.8)}/>`;
    body += draw('ln-dim', `M188 ${y}C240 ${y} 246 200 290 200`, 0.35, arrive[k]);
  });
  body += `<g class="a-pop"${S(0.8)}><path class="ln-ink f-bg" d="${rr(290, 170, 120, 60, 8)}"/>` +
    '<text x="350" y="197" text-anchor="middle">MAC address</text>' +
    '<text x="350" y="215" text-anchor="middle" class="small dim">one device</text></g>';
  body += draw('ln-am', 'M410 200H440', 1.35, 0.25);
  body += `<g class="a-pop"${S(1.5)}><path class="ln-ink" d="${ring(470, 176, 13)}"/><path class="ln-ink" d="M446 226C448 204 492 204 494 226"/></g>`;
  body += `<text x="470" y="254" text-anchor="middle" class="a-in"${S(1.6, 0.4)}>A person</text>`;
  return svg(400, 'Five records, the DHCP lease, the auth session, the Active Directory log, the NetBIOS name and the Aruba client list, are matched to one MAC address, and through it to one person.', body);
}

// Version 1's 403 listed domains (13 × 31 marks), replaced by three rules.
function filter() {
  let list = '';
  for (let r = 0; r < 31; r++) for (let c = 0; c < 13; c++) list += `M${24 + c * 15} ${64 + r * 7}h10`;
  let body = `<g class="a-in"${S(0.1, 0.4)}><text x="24" y="32" class="b">Version 1</text>` +
    '<text x="24" y="50" class="small dim">403 domains, listed one at a time</text></g>';
  body += `<g class="a-in"${S(0.1, 0.4)}><path class="ln-dim a-dim" d="${list}" style="--t:0.9s;--d:0.8s;stroke-width:2.2"/></g>`;
  body += draw('ln-dim', 'M226 170H282', 0.7, 0.25) + head(284, 170, 0.95);
  body += `<g class="a-in"${S(0.75, 0.4)}><text x="296" y="32" class="b">Version 2</text>` +
    '<text x="296" y="50" class="small dim">three rules</text></g>';
  ['Gaming', 'Streaming', 'Social media'].forEach((name, k) => {
    const y = 70 + k * 52;
    body += `<g class="a-slide"${S(0.8 + k * 0.14, null, '--dx:-70px')}><path class="ln-ink f-bg" d="${rr(296, y, 240, 40, 6)}"/>` +
      `<text x="312" y="${y + 25}">${name}</text><text x="522" y="${y + 25}" text-anchor="end" class="small am">blocked</text></g>`;
  });
  body += `<text x="296" y="250" class="small dim a-in"${S(1.45, 0.35)}>Still allowed for class</text>`;
  [['YouTube', 296, 80], ['Instagram', 384, 88], ['Spotify', 480, 76]].forEach(([name, x, w], k) => {
    body += `<g class="a-pop"${S(1.55 + k * 0.12)}><path class="ln-ink" d="${rr(x, 262, w, 32, 16)}"/>` +
      `<text x="${x + w / 2}" y="283" text-anchor="middle">${name}</text></g>`;
  });
  return svg(310, 'Version 1 blocked 403 domains listed one at a time. Version 2 replaced the list with three rules, gaming, streaming and social media, that still allow YouTube, Instagram and Spotify for class.', body);
}

function homeLab() {
  const label = (x, title, sub, t) => `<g class="a-in"${S(t, 0.4)}><text x="${x}" y="36" text-anchor="middle" class="b">${title}</text>` +
    `<text x="${x}" y="54" text-anchor="middle" class="small dim">${sub}</text></g>`;
  let body = label(86, 'Windows PC', 'VMware Workstation', 0.1);
  body += draw('ln-ink', rr(36, 76, 100, 204, 6), 0.1, 0.7);
  body += `<g class="a-in"${S(0.45, 0.4)}><path class="ln-dim" d="${ring(86, 104, 8)}"/>` +
    '<path class="ln" d="M52 128H120M52 140H120M56 246H116M56 254H116M56 262H116"/></g>';
  body += `<circle cx="86" cy="104" r="3.5" class="f-am a-pop"${S(0.6)}/>`;
  body += draw('ln-dim', 'M136 128H184', 0.75, 0.2) + draw('ln-dim', 'M136 232H184', 0.8, 0.2);
  body += label(259, 'Two Debian 13 VMs', 'headless, start at boot', 0.85);
  for (const [y, t] of [[92, 0.9], [196, 1.05]]) {
    body += `<g class="a-pop"${S(t)}><path class="ln-dim dash f-bg" d="${rr(184, y, 150, 72, 6)}"/>` +
      `<text x="259" y="${y + 33}" text-anchor="middle">Debian 13</text>` +
      `<text x="259" y="${y + 52}" text-anchor="middle" class="small dim">SSH</text></g>`;
  }
  body += label(458, 'Mac mini', 'Ollama, local models', 1.25);
  body += draw('ln-ink', rr(392, 160, 132, 44, 12), 1.25, 0.5);
  body += `<circle cx="408" cy="182" r="2.5" class="f-am a-pop"${S(1.65)}/>`;
  for (const d of ['M86 280V320', 'M259 268V320', 'M458 204V320']) body += draw('ln-am', d, 1.85, 0.25);
  body += draw('ln-am', 'M86 320H458', 2.05, 0.6);
  for (const x of [86, 259, 458]) body += `<circle cx="${x}" cy="320" r="3" class="f-am a-pop"${S(2.15)}/>`;
  body += `<text x="272" y="352" text-anchor="middle" class="small a-in"${S(2.4, 0.4)}><tspan class="am">Tailscale</tspan>` +
    '<tspan class="dim"> links them; each machine reaches only the ports it needs</tspan></text>';
  return svg(368, 'A Windows PC running two headless Debian 13 virtual machines in VMware, and a Mac mini serving local models with Ollama, linked over Tailscale with each machine limited to the ports it needs.', body);
}

// Four agents on their own schedules, each reporting once to the shared channel.
function agents() {
  const list = [
    ['Lead', 'Penetration testing', 0.95, 1],
    ['Markets', 'Nine scheduled strategies on Alpaca', 0.6, 0],
    ['Career', 'Jobs, applications, company briefs', 1.25, 2],
    ['Systems', 'Reviews the others’ code', 1.55, 3],
  ];
  let body = `<path class="ln-dim dash a-in" d="M40 79V289"${S(0.3, 0.4)}/>`;
  body += `<text x="40" y="340" text-anchor="middle" class="small dim a-in"${S(0.3, 0.4)}>Tailscale</text>`;
  body += `<g class="a-in"${S(0.2, 0.4)}><path class="ln-dim" d="${rr(392, 40, 140, 290, 10)}"/>` +
    '<text x="462" y="68" text-anchor="middle" class="b">Discord</text>' +
    '<text x="462" y="86" text-anchor="middle" class="small dim">one shared channel</text></g>';
  list.forEach(([name, job, t, slot], k) => {
    const y = 64 + k * 80, my = 116 + slot * 40;
    body += `<g class="a-in"${S(0.1, 0.4)}><path class="ln-ink f-bg" d="${ring(40, y, 15)}"/>` +
      `<text x="68" y="${y - 2}" class="b">${name}</text><text x="68" y="${y + 16}" class="small dim">${job}</text></g>`;
    body += `<circle cx="40" cy="${y}" r="5" class="f-am a-pop"${S(t - 0.1)}/>`;
    body += draw('ln-dim', `M318 ${y}C355 ${y} 355 ${my} 392 ${my}`, t, 0.4);
    body += `<g class="a-pop"${S(t + 0.38)}><circle cx="410" cy="${my}" r="5" class="f-am"/>` +
      `<rect x="422" y="${my - 4}" width="${[92, 76, 98, 84][slot]}" height="8" rx="4" class="f-dim" fill-opacity="0.5"/></g>`;
  });
  return svg(356, 'Four agents, lead, markets, career and systems, each with one job, reach each other over Tailscale and report to one shared Discord channel.', body);
}

// A 1080 × 1920 frame put together from its layers.
function shortform() {
  const frame = rr(200, 36, 180, 320, 14);
  let dashes = '';
  for (let k = 0; k < 6; k++) dashes += `M290 ${166 + k * 32}v14`;
  let wave = '';
  for (let i = 0; i < 27; i++) {
    const h = R3(4 + 16 * Math.abs(Math.sin(i * 0.9) * Math.cos(i * 0.37)));
    wave += `M${212 + i * 6} ${R3(338 - h / 2)}v${h}`;
  }
  let body = `<defs><clipPath id="fig-frame"><path d="${frame}"/></clipPath></defs><g clip-path="url(#fig-frame)">`;
  body += `<g class="a-slide"${S(0.4, null, '--dx:-190px')}>` +
    '<path class="ln-dim" d="M200 150H380M290 150L214 356M290 150L366 356M200 176L262 150M380 182L318 150"/>' +
    `<path class="ln-dim" d="${dashes}"/></g>`;
  body += `<g class="a-slide"${S(1, null, '--dx:150px')}><path class="ln-ink f-bg" d="${ring(290, 262, 24)}"/>` +
    '<path class="ln-ink f-bg" d="M248 318C252 288 328 288 332 318Z"/></g>';
  body += `<path class="ln-am a-grow" d="${wave}"${S(1.35, 0.6, 'stroke-width:3;stroke-linecap:round')}/></g>`;
  body += draw('ln-ink', frame, 0.1, 0.7);
  body += `<text x="184" y="104" text-anchor="end" class="a-in"${S(0.55, 0.4)}>Gameplay footage</text>`;
  body += draw('ln-dim', 'M188 100L236 156', 0.6, 0.3);
  body += `<g class="a-pop"${S(0.8)}><path class="ln-ink f-bg" d="M40 226H80L96 242V300H40Z"/><path class="ln-dim" d="M80 226V242H96"/>` +
    '<path class="ln" d="M50 254H84M50 266H86M50 278H78M50 290H82"/></g>';
  body += `<g class="a-in"${S(0.85, 0.4)}><text x="68" y="322" text-anchor="middle" class="b">Script</text>` +
    '<text x="68" y="340" text-anchor="middle" class="small dim">written by Ollama</text></g>';
  body += draw('ln-dim', 'M100 264C150 270 168 338 204 338', 1, 0.4) + head(206, 338, 1.38);
  body += `<text x="118" y="372" text-anchor="middle" class="small dim a-in"${S(1.3, 0.4)}>voiced by local text-to-speech</text>`;
  body += `<text x="400" y="266" class="a-in"${S(1.1, 0.4)}>Animated avatar</text>`;
  body += draw('ln-dim', 'M396 262H318', 1.1, 0.3);
  body += `<g class="a-in"${S(1.9, 0.4)}><text x="290" y="394" text-anchor="middle" class="b">1080 × 1920 MP4</text>` +
    '<text x="290" y="412" text-anchor="middle" class="small dim">put together by FFmpeg</text></g>';
  return svg(420, 'A 1080 by 1920 video frame built from layers: gameplay footage, an animated avatar, and a voice track read by local text-to-speech from a script written by Ollama, put together by FFmpeg.', body);
}

// The rule a strategy has to clear before it trades real money. No results are drawn.
function trading() {
  let body = `<text x="24" y="32" class="b a-in"${S(0.1, 0.4)}>At least 100 closed trades</text>`;
  for (let k = 0; k < 100; k++) {
    const x = 24 + (k % 20) * 13, y = 50 + Math.floor(k / 20) * 28;
    body += `<path class="ln-dim a-in" d="M${x} ${y}v18"${S(0.25 + k * 0.012, 0.25, 'stroke-width:2.5;stroke-linecap:round')}/>`;
  }
  body += `<text x="24" y="212" class="b a-in"${S(0.45, 0.4)}>Profit factor of 1.3 or better</text>`;
  body += draw('ln-dim', 'M24 258H272', 0.55, 0.5);
  let scale = '';
  for (const v of [0, 0.5, 1, 1.5, 2]) {
    const x = 24 + v * 124;
    scale += `<path class="ln-dim" d="M${x} 254V262"/><text x="${x}" y="280" text-anchor="middle" class="small dim">${v}</text>`;
  }
  body += `<g class="a-in"${S(0.7, 0.4)}>${scale}</g>`;
  body += `<rect x="185.2" y="246" width="86.8" height="12" class="f-am a-grow" fill-opacity="0.22"${S(1.05, 0.6)}/>`;
  body += draw('ln-am', 'M185.2 240V266', 1, 0.3);
  body += `<text x="185.2" y="234" text-anchor="middle" class="b am a-in"${S(1.15, 0.3)}>1.3</text>`;
  body += draw('ln-dim', 'M286 116C310 116 312 160 330 160', 1.6, 0.35);
  body += draw('ln-dim', 'M286 252C310 252 312 160 330 160', 1.6, 0.35);
  body += `<path class="ln-am dash a-in" d="M332 24V300"${S(1.9, 0.4)}/>`;
  body += `<g class="a-in"${S(2.1, 0.4)}><text x="352" y="156" class="big">Real money</text>` +
    '<text x="352" y="176" class="small dim">only once both are true</text></g>';
  body += `<text x="318" y="318" text-anchor="end" class="small dim a-in"${S(0.1, 0.4)}>Until then, paper trading only</text>`;
  return svg(326, 'Before any strategy trades real money it needs at least 100 closed paper trades and a profit factor of 1.3 or better. Until then it only paper trades.', body);
}

function cafeteria() {
  let body = draw('ln-ink', rr(190, 20, 180, 420, 26), 0.1, 0.8);
  body += `<path class="ln-dim a-in" d="M262 38H298"${S(0.5, 0.3, 'stroke-width:4;stroke-linecap:round')}/>`;
  body += `<g class="a-pop"${S(0.6)}><path class="ln-dim" d="${rr(206, 56, 148, 84, 10)}"/>` +
    '<text x="222" y="92" class="big">Worth it</text><text x="222" y="116" class="big am">today?</text></g>';
  [162, 190, 218].forEach((y, k) => {
    let pips = '';
    for (let p = 0; p < 5; p++) pips += `<circle cx="${302 + p * 12}" cy="${y}" r="4" class="ln-dim"/>`;
    body += `<g class="a-slide"${S(0.8 + k * 0.1, null, '--dx:24px')}>` +
      `<rect x="206" y="${y - 5}" width="${[84, 70, 78][k]}" height="10" rx="5" class="f-dim" fill-opacity="0.45"/>${pips}</g>`;
  });
  body += `<g class="a-pop"${S(1.15)}><path class="ln-ink" d="${rr(206, 246, 70, 30, 15)}"/><path class="ln-am" d="${rr(284, 246, 70, 30, 15)}"/>` +
    '<path class="ln-ink" d="M235 261H247M241 255V267"/><path class="ln-am" d="M313 261H325"/></g>';
  body += `<g class="a-pop"${S(1.35)}><path class="ln-dim" d="${rr(206, 296, 148, 64, 10)}"/>` +
    '<text x="222" y="322" class="b">Plan B</text><rect x="222" y="336" width="96" height="8" rx="4" class="f-dim" fill-opacity="0.45"/></g>';
  [384, 404].forEach((y, k) => {
    body += `<g class="a-in"${S(1.5 + k * 0.1, 0.3)}><circle cx="212" cy="${y}" r="3" class="f-am"/>` +
      `<rect x="222" y="${y - 3.5}" width="${[110, 84][k]}" height="7" rx="3.5" class="f-dim" fill-opacity="0.45"/></g>`;
  });
  const note = (side, y, lines, t) => {
    const x = side === 'left' ? 170 : 390, anchor = side === 'left' ? ' text-anchor="end"' : '';
    const leader = side === 'left' ? `M174 ${y - 4}H204` : `M356 ${y - 4}H386`;
    return `<g class="a-in"${S(t, 0.4)}>${lines.map((s, i) => `<text x="${x}" y="${y + i * 17}"${anchor}${i ? ' class="small dim"' : ''}>${s}</text>`).join('')}</g>` +
      draw('ln-dim', leader, t, 0.25);
  };
  body += note('left', 102, ['Daily score'], 0.65);
  body += note('left', 194, ['Dish by dish'], 0.85);
  body += note('left', 392, ['Cheap places nearby', 'with hours and prices'], 1.55);
  body += note('right', 265, ['Student vote'], 1.2);
  body += note('right', 326, ['Walmart meal kits', 'priced per meal'], 1.4);
  return svg(460, 'A phone screen with the site’s parts: the daily score, dish-by-dish ratings, a student vote, Plan B with Walmart meal kits priced per meal, and cheap places nearby with hours and prices.', body);
}

function cube() {
  const face = ['f-am', 'f-ink', 'f-deep', 'f-dim', 'f-am', 'f-ink', 'f-ink', 'f-deep', 'f-am'];
  const label = (x, a, b, t, cls = 'b') => `<g class="a-in"${S(t, 0.4)}><text x="${x}" y="176" text-anchor="middle" class="${cls}">${a}</text>` +
    `<text x="${x}" y="194" text-anchor="middle" class="small dim">${b}</text></g>`;
  let body = `<g class="a-pop"${S(0.1)}><path class="ln-ink" d="${rr(24, 76, 64, 44, 8)}"/><path class="ln-ink" d="${ring(56, 98, 13)}"/>` +
    '<circle cx="56" cy="98" r="5" class="f-am"/><path class="ln-dim" d="M56 120V140M40 140H72"/></g>';
  body += `<path class="ln-dim dash a-in" d="M70 90L116 68M70 106L116 128"${S(0.35, 0.3)}/>`;
  face.forEach((cls, k) => {
    const x = 116 + (k % 3) * 20, y = 68 + Math.floor(k / 3) * 20;
    body += `<rect x="${x + 1}" y="${y + 1}" width="18" height="18" rx="2" class="${cls} a-pop"${S(0.45 + k * 0.045, 0.6)}/>`;
  });
  body += label(100, 'Webcam', 'reads each face', 0.3);
  body += draw('ln-dim', 'M190 98H214', 1, 0.25) + head(216, 98, 1.2);
  body += draw('ln-ink', rr(226, 60, 144, 76, 8), 1.15, 0.45);
  body += `<g class="a-in"${S(1.35, 0.4)}><text x="298" y="94" text-anchor="middle" class="b">Kociemba</text>` +
    '<text x="298" y="114" text-anchor="middle" class="small dim">two-phase algorithm</text></g>';
  body += label(298, 'R U’ F2 D L2 B’', 'a short solution', 1.55, 'b am');
  body += draw('ln-dim', 'M380 98H404', 1.75, 0.25) + head(406, 98, 1.95);
  body += `<g class="a-turn"${S(1.95, 1.08, '--r:-90deg')}>` +
    '<path class="ln-am" d="M430 78H418V118H430M506 78H518V118H506" style="stroke-width:3"/>' +
    '<rect x="438" y="68" width="60" height="60" rx="3" class="f-ink"/>' +
    '<path d="M438 88H498M438 108H498M458 68V128M478 68V128" style="fill:none;stroke:var(--bg-2);stroke-width:2"/></g>';
  body += label(468, 'Servo grippers', 'turn the cube', 1.95);
  body += '<rect x="100" y="222" width="360" height="4" rx="2" class="f-rule"/>';
  body += `<rect x="100" y="222" width="360" height="4" rx="2" class="f-am a-grow"${S(0.2, 2.6, LINEAR)}/>`;
  body += '<text x="280" y="250" text-anchor="middle" class="small dim">Under 90 seconds, start to finish</text>';
  return svg(262, 'A webcam reads each face of the cube, Kociemba’s two-phase algorithm finds a short solution, and servo grippers turn the cube. A full solve takes under 90 seconds.', body);
}

// Choices split the story into scenes; two of the paths reach the dragon.
function choiceEngine() {
  const at = {
    S: [40, 176], A: [150, 96], B: [150, 256],
    A1: [260, 56], A2: [260, 136], B1: [260, 216], B2: [260, 296],
    A1a: [370, 36], A2a: [370, 116], A2b: [370, 166], B1a: [370, 226], B2a: [370, 296], D: [486, 176],
  };
  const edges = [
    ['S', 'A', 0.25], ['S', 'B', 0.25], ['A', 'A1', 0.6], ['A', 'A2', 0.6], ['B', 'B1', 0.6], ['B', 'B2', 0.6],
    ['A1', 'A1a', 0.95], ['A2', 'A2a', 0.95], ['A2', 'A2b', 0.95], ['B1', 'B1a', 0.95], ['B2', 'B2a', 0.95],
    ['A2a', 'D', 1.3], ['B1a', 'D', 1.3],
  ];
  const appear = { S: 0.1, A: 0.5, B: 0.5, A1: 0.85, A2: 0.85, B1: 0.85, B2: 0.85, A1a: 1.2, A2a: 1.2, A2b: 1.2, B1a: 1.2, B2a: 1.2 };
  let body = '';
  for (const [from, to, t] of edges) {
    const [x1, y1] = at[from], [x2, y2] = at[to];
    body += draw(to === 'D' ? 'ln-am' : 'ln-dim', `M${x1} ${y1}L${x2} ${y2}`, t, 0.3);
  }
  for (const [id, t] of Object.entries(appear)) {
    const [x, y] = at[id];
    body += `<circle cx="${x}" cy="${y}" r="7" class="f-ink a-pop"${S(t)}/>`;
  }
  body += `<circle cx="486" cy="176" r="18" class="f-am a-pop"${S(1.6)}/>`;
  body += `<text x="40" y="206" text-anchor="middle" class="b a-in"${S(0.1, 0.4)}>Start</text>`;
  body += `<text x="486" y="216" text-anchor="middle" class="b a-in"${S(1.75, 0.4)}>Dragon boss fight</text>`;
  return svg(320, 'A branching story: from the start, choices split into scenes, and two of the paths lead to the dragon boss fight.', body);
}

// The crew in order inside the scope guard, and a finding's way through the
// verifier: confirmed ones go on to the report, the rest go elsewhere.
function pentestAgent() {
  const x = k => 72 + k * 104, y = 124;
  let body = draw('ln-ink', rr(210, 18, 140, 40, 8), 0.1, 0.5);
  body += `<text x="280" y="43" text-anchor="middle" class="b a-in"${S(0.2, 0.4)}>Lead agent</text>`;
  body += `<path class="ln-dim dash a-in" d="${rr(16, 90, 516, 104, 12)}"${S(0.3, 0.5)}/>`;
  body += `<text x="32" y="182" class="small am a-in"${S(0.45, 0.4)}>Scope guard: every command is checked and logged</text>`;
  body += `<g class="a-pop"${S(0.5)}><path class="ln-ink" d="${rr(452, 27, 44, 22, 11)}"/><circle cx="485" cy="38" r="7" class="f-am"/></g>`;
  body += `<text x="442" y="42" text-anchor="end" class="small dim a-in"${S(0.55, 0.4)}>Kill switch</text>`;
  body += `<path class="ln-dim dash a-in" d="M474 49V90"${S(0.6, 0.4)}/>`;
  ['Recon', 'Scanning', 'Exploitation', 'Verifier', 'Reporting'].forEach((name, k) => {
    const t = 0.45 + k * 0.12;
    body += draw('ln-dim', `M280 58C280 84 ${x(k)} 82 ${x(k)} ${y - 13}`, t, 0.35);
    body += `<circle cx="${x(k)}" cy="${y}" r="13" class="ln-ink f-bg a-pop"${S(t + 0.25)}/>`;
    body += `<text x="${x(k)}" y="${y + 30}" text-anchor="middle" class="a-in"${S(t + 0.3, 0.35)}>${name}</text>`;
    // Only the verifier hands work on to reporting, through its verdict.
    if (k < 3) body += draw('ln-dim', `M${x(k) + 17} ${y}H${x(k + 1) - 19}`, 1.2 + k * 0.12, 0.2) + head(x(k + 1) - 17, y, 1.35 + k * 0.12);
  });
  body += `<circle cx="${x(2)}" cy="${y}" r="5" class="f-am a-pop"${S(1.65)}/>`;
  body += `<g class="a-slide"${S(1.8, null, '--dx:-104px')}><circle cx="${x(3)}" cy="${y}" r="5" class="f-am"/></g>`;
  body += draw('ln-dim', `M${x(3)} 166V306`, 2.1, 0.45, LINEAR);
  const verdicts = [
    ['Confirmed', 'on to the report', 'ln-am', 'b am'],
    ['Unproven', 'to a person to review', 'ln-ink', 'b'],
    ['Rejected', 'back to its finder, with a note', 'ln-dim', 'b dim'],
  ];
  verdicts.forEach(([name, where, ln, cls], k) => {
    const vy = 226 + k * 40, t = 2.2 + k * 0.14;
    body += draw('ln-dim', `M${x(3)} ${vy}H398`, t, 0.15);
    body += `<g class="a-pop"${S(t + 0.08)}><path class="${ln} f-bg" d="${rr(398, vy - 14, 120, 28, 14)}"/>` +
      `<text x="458" y="${vy + 5}" text-anchor="middle" class="${cls}">${name}</text></g>`;
    body += `<text x="370" y="${vy + 5}" text-anchor="end" class="small dim a-in"${S(t + 0.12, 0.35)}>${where}</text>`;
  });
  body += draw('ln-am', 'M518 226H538Q546 226 546 218V132Q546 124 538 124H507', 2.75, 0.5);
  body += `<path class="ln-am a-in" d="M510 119.5L503 124L510 128.5"${S(3.2, 0.2)}/>`;
  body += `<circle cx="${x(4)}" cy="${y}" r="5" class="f-am a-pop"${S(3.25)}/>`;
  return svg(336, 'A lead agent hands a test to specialists in order, recon, scanning, exploitation and a verifier, all inside a scope guard that checks and logs every command, with a kill switch over the whole crew. A finding goes to the verifier, which marks it confirmed, unproven or rejected. Confirmed findings go on to reporting, unproven ones to a person to review, and rejected ones back to the agent that found them, with a note.', body);
}

// The six checks with the severity and CWE each one reports, and the exit code a CI job reads.
function mcpScanner() {
  const checks = [
    ['Secrets in tool definitions', 'critical', 'CWE-798'],
    ['Secrets in tool replies', 'high', 'CWE-200'],
    ['Shell commands in tools', 'high', 'CWE-78'],
    ['File writes in tools', 'medium', 'CWE-22'],
    ['No authentication', 'critical', 'CWE-306'],
    ['No rate limit', 'medium', 'CWE-770'],
  ];
  const chip = { critical: ['ln-am', 'small b am'], high: ['ln-ink', 'small b'], medium: ['ln-dim', 'small b dim'] };
  let body = draw('ln-ink', rr(16, 70, 124, 214, 10), 0.1, 0.6);
  body += `<g class="a-in"${S(0.25, 0.4)}><text x="32" y="98" class="b">MCP server</text><text x="32" y="116" class="small dim">tools</text></g>`;
  [92, 76, 98, 70, 86, 80].forEach((w, k) => {
    body += `<rect x="32" y="${132 + k * 22}" width="${w}" height="8" rx="4" class="f-dim a-in" fill-opacity="0.4"${S(0.35 + k * 0.05, 0.3)}/>`;
  });
  body += `<text x="32" y="272" class="small dim a-in"${S(0.5, 0.4)}>JSON-RPC</text>`;
  body += draw('ln-dim', 'M140 177H166', 0.6, 0.2) + head(168, 177, 0.75);
  body += `<g class="a-in"${S(0.6, 0.4)}><text x="447" y="58" text-anchor="middle" class="small dim">severity</text>` +
    '<text x="492" y="58" class="small dim">CWE</text></g>';
  body += draw('ln-dim', 'M184 84V284', 0.7, 1.3, LINEAR);
  checks.forEach(([name, severity, cwe], k) => {
    const y = 84 + k * 40, t = 0.8 + k * 0.22, [ln, cls] = chip[severity];
    body += `<circle cx="184" cy="${y}" r="6" class="ln-dim f-bg a-pop"${S(t)}/>`;
    body += `<circle cx="184" cy="${y}" r="2.5" class="f-am a-pop"${S(t + 0.1)}/>`;
    body += `<text x="200" y="${y + 5}" class="mid a-in"${S(t, 0.35)}>${name}</text>`;
    body += `<g class="a-pop"${S(t + 0.12)}><path class="${ln}" d="${rr(414, y - 12, 66, 24, 12)}"/>` +
      `<text x="447" y="${y + 4.5}" text-anchor="middle" class="${cls}">${severity}</text></g>`;
    body += `<text x="492" y="${y + 4.5}" class="small dim a-in"${S(t + 0.15, 0.35)}>${cwe}</text>`;
  });
  body += draw('ln-dim', 'M184 290C184 322 204 338 230 338', 2.15, 0.35) + head(232, 338, 2.45);
  body += `<text x="176" y="343" text-anchor="end" class="small dim a-in"${S(2.15, 0.35)}>any critical or high</text>`;
  body += `<g class="a-pop"${S(2.45)}><path class="ln-am f-bg" d="${rr(236, 322, 128, 32, 8)}"/>` +
    '<text x="300" y="343" text-anchor="middle" class="b am">exit code 1</text></g>';
  body += `<text x="374" y="343" class="small a-in"${S(2.6, 0.35)}>the CI job fails</text>`;
  return svg(370, 'The scanner reads an MCP server’s tools over JSON-RPC and runs six checks, each with the severity and CWE number it reports: secrets in tool definitions, critical, CWE-798; secrets in tool replies, high, CWE-200; shell commands in tools, high, CWE-78; file writes in tools, medium, CWE-22; no authentication, critical, CWE-306; no rate limit, medium, CWE-770. Any critical or high finding makes it exit with code 1, which fails a CI job.', body);
}

const FIGURES = {
  'pentest-agent': pentestAgent,
  'mcp-scanner': mcpScanner,
  'incident-analysis': incident,
  'risk-report': risk,
  earthshaker,
  'network-dashboard': network,
  'web-filter': filter,
  'home-lab': homeLab,
  'agent-fleet': agents,
  shortform,
  'trading-scanner': trading,
  wallawallacaf: cafeteria,
  'cube-solver': cube,
  'choice-engine': choiceEngine,
};
const made = new Map();

export function figureFor(slug) {
  const make = FIGURES[slug];
  if (!make) return '';
  if (!made.has(slug)) made.set(slug, make());
  return made.get(slug);
}
