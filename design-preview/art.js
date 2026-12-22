function artwork(theme) {
  const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
  const stars = repeat(
    155,
    (i) =>
      `<circle cx="${(i * 179.34) % 780}" cy="${(i * i * 11.37) % 240}" r="${i % 7 === 0 ? 1.25 : 0.55}" opacity="${0.22 + (i % 5) * 0.14}" fill="white"/>`,
  );
  const night = theme === 'd';
  const ranges = night
    ? ['#676aba', '#474e94', '#2b3265', '#1a2149', '#111735']
    : ['#ca7857', '#a05640', '#673a30', '#412923', '#2d201d'];
  const mountain = (i) => {
    const points = repeat(
      161,
      (j) =>
        `${j * 5},${148 + i * 24 + Math.cos(j / 16 + i * 1.1) * 24 + Math.cos(j / 7 + i) * 8 + Math.sin(j * 4) * 1.5 - (j > 125 ? (j - 125) * 1.7 : 0)} `,
    );
    return `<polygon points="0,270 ${points} 800,270" fill="${ranges[i]}"/>`;
  };
  const views = {
    a: `<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="${night ? '#141b44' : '#6d433b'}"/><stop offset=".7" stop-color="${night ? '#9398fd' : '#f6ad75'}"/></linearGradient>
    <filter id="paper"><feTurbulence baseFrequency=".7" numOctaves="3"/></filter></defs>
    <rect width="800" height="250" fill="url(#sky)"/>${night ? stars + '<defs><radialGradient id="moon"><stop stop-color="#b6e2ff" stop-opacity=".68"/><stop offset="1" stop-color="#859dff" stop-opacity="0"/></radialGradient></defs><circle cx="548" cy="108" r="130" fill="url(#moon)"/>' : ''}<circle cx="548" cy="108" r="67" fill="${night ? '#d7efff' : '#ffdfaa'}"/>
    ${repeat(5, mountain)}<rect width="800" height="250" filter="url(#paper)" opacity=".18"/>
    <path d="M398 67q8 0 11 5q4-6 13-7 M442 78q6 0 8 4q4-5 10-5 M425 50q4 0 6 3q2-4 8-4" stroke="${night ? '#202758' : '#382522'}" fill="none" stroke-width="2"/>`,
    b: `<defs><radialGradient id="haze"><stop stop-color="#7656ee"/><stop offset=".42" stop-color="#414cb5"/><stop offset="1" stop-color="#141832" stop-opacity="0"/></radialGradient>
    <radialGradient id="planet" cx=".23" cy=".09" r=".92"><stop stop-color="#e3ffff"/><stop offset=".11" stop-color="#79d8ff"/><stop offset=".34" stop-color="#5577ea"/><stop offset=".62" stop-color="#302867"/><stop offset=".88" stop-color="#151733"/><stop offset="1" stop-color="#241e53"/></radialGradient>
    <linearGradient id="orbit"><stop stop-color="#4781ff" stop-opacity="0"/><stop offset=".44" stop-color="#84dbff"/><stop offset=".65" stop-color="#c1a8ff"/><stop offset="1" stop-color="#663cff" stop-opacity=".1"/></linearGradient></defs>
    <ellipse cx="517" cy="116" rx="340" ry="208" fill="url(#haze)"/>${stars}
    <g transform="translate(508 122) rotate(-21)">
    ${repeat(6, (i) => `<ellipse rx="${161 + i * 32}" ry="${47 + i * 12}" stroke="#accdff" opacity=".22" fill="none"/>`)}
    <circle r="91" fill="url(#planet)" stroke="#a9baff" stroke-width=".8"/>
    ${repeat(29, (i) => `<path d="M-360 ${-29 + i} C-320 ${101 + i},260 ${70 + i},350 ${-10 + i}" fill="none" stroke="url(#orbit)" stroke-width="${i === 8 ? 3 : 0.8}" opacity="${i % 8 === 0 ? 0.95 : 0.36}"/>`)}
    <circle cx="-192" cy="-54" r="10" fill="url(#planet)"/><circle cx="167" cy="62" r="6" fill="#c5eaff"/>
    </g>`,
    c: `<g transform="translate(512 128)" fill="none" stroke="#47dfc1">
    ${repeat(32, (i) => `<path opacity=".13" d="M-500 ${i * 20 - 570}l1000 500 M-500 ${i * 20 - 70}l1000 -500"/>`)}
    ${repeat(
      4,
      (
        i,
      ) => `<g transform="translate(0 ${55 - i * 38})"><path d="M-121 0v12L0 73l121-61V0" fill="#125348"/><path d="M-121 0L0-61 121 0 0 61Z" fill="${i === 3 ? '#5eefd0' : '#123f39'}"/>
      ${repeat(10, (j) => `<path opacity=".38" stroke="${i === 3 ? '#117860' : '#47dfc1'}" d="M${-110 + j * 11} ${-5.5 - j * 5.5}l121 61"/>`)}
    </g>`,
    )}
    <path stroke-dasharray="4 5" d="M-121-134V120 M121-134V120 M0-134V120"/>
    <g fill="#72ffe2">${[-220, -180, 170, 230].map((x, i) => `<path transform="translate(${x} ${i % 2 ? 70 : -50})" d="M-5 0h10M0-5v10"/>`).join('')}</g></g>`,
  };
  return `<svg class="art" viewBox="0 0 800 250" aria-hidden="true">${views[night ? 'a' : theme]}</svg>`;
}
