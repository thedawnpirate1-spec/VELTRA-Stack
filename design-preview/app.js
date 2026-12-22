const $ = (s) => document.querySelector(s);
const paths = {
  panel: 'M3 4h18v16H3z M9 4v16',
  home: 'M3 10l9-7 9 7v10h-6v-6H9v6H3z',
  check: 'M20 11v9H4V4h12 M9 11l3 3 9-10',
  news: 'M3 5h18v14H3z M7 9h4v6H7z M15 9h2 M15 13h2',
  chat: 'M21 11a9 8 0 0 1-12 8l-6 2 2-5A9 8 0 1 1 21 11Z M8 11h.2 M12 11h.2 M16 11h.2',
  search: 'M18 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0 M15 15l6 6',
  plus: 'M12 4v16 M4 12h16',
  arrow: 'M4 12h16 M14 6l6 6-6 6',
  close: 'M5 5l14 14 M19 5L5 19',
  tick: 'M4 12l5 5L20 6',
  back: 'M20 12H4 M10 6l-6 6 6 6',
  send: 'M3 3l18 9-18 9 3-9z M6 12h14',
  folder: 'M3 5h7l2 3h9v12H3Z',
  menu: 'M4 6h16M4 12h16M4 18h16',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 7v6l3 2',
};
const icon = (k) =>
  `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[k]}"/></svg>`;
const escapeText = (t) =>
  t
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
function deadline(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(17, 0, 0, 0);
  return date;
}
const projects = [
  { name: 'Website', due: deadline(3) },
  { name: 'Mobile App', due: deadline(1) },
  { name: 'Marketing', due: deadline(6) },
];
function projectOrder() {
  return projects
    .map((_, i) => i)
    .sort(
      (a, b) =>
        (projects[a].due?.getTime() ?? Infinity) - (projects[b].due?.getTime() ?? Infinity) ||
        projects[a].name.localeCompare(projects[b].name, 'de'),
    );
}
function projectLink(i) {
  const { name, due } = projects[i];
  const date = due?.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) || '–';
  return press(
    'project:' + i,
    name,
    `<i class="p${i}"></i><span>${name}</span><small>${date}</small>`,
    project === i ? 'active' : '',
  );
}
const people = ['Mia Keller', 'Jonas Weber', 'Nora Stein', 'Lina Koch', 'Alex Wolf', 'Sam Berger'];
const conversations = [
  [
    'Wie findest du die neue Startseite?',
    'Die Typografie passt schon richtig gut.',
    'Super! Schau dir noch die mobile Navigation an.',
  ],
  [
    'Ich habe das neue App-Icon hochgeladen.',
    'Sieht gut aus!',
    'Sollen wir die Farben heute festlegen?',
  ],
  ['Der Entwurf für den Newsletter ist fertig.'],
  ['Die Freigabe für die Bilder ist da.'],
  ['Können wir den Zeitplan durchgehen?'],
  ['Das Board ist bereit.'],
];
const unread = [1, 1, 0, 0, 0, 0];
const lastActivity = [8, 23, 60, 35, 12, 4].map((minutes) => Date.now() - minutes * 60000);
const conversationOrder = () =>
  people.map((_, i) => i).sort((a, b) => lastActivity[a] - lastActivity[b] || a - b);
function conversationsByAge(renderPerson) {
  return conversationOrder()
    .map((i) => renderPerson(people[i], i))
    .join('');
}
const news = [
  [0, 'hat dich im Entwurf erwähnt.', 'Neue Startseite', 'vor 8 Min.', 0],
  [1, 'hat die Icons aktualisiert.', 'App-Navigation', 'vor 23 Min.', 1],
  [2, 'hat den Text freigegeben.', 'Newsletter', 'vor 1 Std.', 2],
  [0, 'hat ein Projekt erstellt.', 'Website', 'gestern', 0],
];
const seen = new Set([3]);
const tasks = [
  ['Mobile Navigation prüfen', 0, '09:30', false],
  ['Farben mit Jonas abstimmen', 1, '11:00', false],
  ['Newsletter finalisieren', 2, '14:00', false],
  ['Feedback zur Startseite geben', 0, '16:30', false],
  ['Sprint vorbereiten', 1, '08:30', true],
];
const sections = { home: 'Übersicht', check: 'Mein Tag', news: 'Neuigkeiten', chat: 'Nachrichten' };
let section = 'home',
  person = 0,
  project = -1,
  filter = false,
  compact = false,
  menu = false;
const drafts = people.map(() => '');
const small = matchMedia('(max-width: 760px)');
const count = (a) => (a ? '<span class="count">' + a + '</span>' : '');
const avatar = (i) =>
  `<span aria-hidden="true" class="avatar p${i % 3}">${people[i]
    .split(' ')
    .map((s) => s[0])
    .join('')}</span>`;
const press = (cmd, label, inside, cls = '') =>
  `<button data-cmd="${cmd}" aria-label="${escapeText(label)}" title="${escapeText(label)}" class="${cls}">${inside}</button>`;
const btn = (cmd, k, label) => press(cmd, label, icon(k), 'square');
const tag = (i) => `<span class="tag p${i}">${projects[i].name}</span>`;
const activityCount = () => news.length - seen.size;
function keepOffsets(selector) {
  const offsets = new Map(
    [...document.querySelectorAll(selector)].map((el) => [el.className, el.scrollTop]),
  );
  return () =>
    document.querySelectorAll(selector).forEach((el) => {
      if (offsets.has(el.className)) el.scrollTop = offsets.get(el.className);
    });
}
function nav() {
  const restore = keepOffsets('#rail .scrollbox');
  const links = Object.entries(sections)
    .map(([k, name]) =>
      press(
        k,
        name,
        icon(k) +
          '<span>' +
          name +
          '</span>' +
          count(k === 'chat' ? unread.reduce((a, b) => a + b) : k === 'news' ? activityCount() : 0),
        section === k ? 'active' : '',
      ),
    )
    .join('');
  $('footer').innerHTML = Object.entries(sections)
    .map(([k, name]) =>
      press(
        k,
        name,
        icon(k) +
          (k === 'home' ? 'Start' : k === 'news' ? 'News' : k === 'chat' ? 'Chats' : name) +
          count(k === 'chat' ? unread.reduce((a, b) => a + b) : k === 'news' ? activityCount() : 0),
        section === k ? 'active' : '',
      ),
    )
    .join('');
  const linksProjects = projectOrder().map(projectLink).join('');
  const contacts = conversationsByAge((p, i) =>
    press(
      'talk:' + i,
      p,
      avatar(i) + '<span>' + p + '</span>' + count(unread[i]),
      section === 'chat' && i === person ? 'active' : '',
    ),
  );
  $('#rail').innerHTML =
    `<div class="brand"><img class="mark" alt="" src="mark.svg"><svg viewBox="0 0 36 36" aria-hidden="true"><path fill="currentColor" d="M3 5h13v13l-6 6V12H3zm17 0h12v17l-9 9H8l7-7h6l4-4v-8h-5z"/></svg><strong>join</strong>${btn('menu', small.matches ? 'close' : 'panel', 'Seitenleiste umschalten')}</div>
 <nav>${links}<h3>Projekte</h3><div class="project-list scrollbox" aria-label="Projekte" role="region">${linksProjects}</div><h3>Direktnachrichten</h3><div class="contact-list scrollbox" aria-label="Gespräche" role="region">${contacts}</div></nav>
 <div class="profile"><span class="avatar p3">L</span><span>Leon<small>Mein Arbeitsbereich</small></span></div>`;
  $('#bar').innerHTML =
    `${btn('menu', small.matches ? 'menu' : 'panel', 'Menü')}<img class="mark" alt="" src="mark.svg"><b>${project >= 0 ? projects[project].name : sections[section]}</b><span class="grow"></span>
 ${btn('search', 'search', 'Suchen')}${press('new', 'Neue Aufgabe', icon('plus') + '<span>Neue Aufgabe</span>', 'primary')}`;
  document.body.classList.toggle('compact', compact && !small.matches);
  document.body.classList.toggle('opened', menu);
  $('#shade').hidden = !menu;
  $('#rail').inert = small.matches && !menu;
  $('main').inert = small.matches && menu;
  restore();
}
function taskList(indices) {
  return (
    indices
      .map((i) => {
        const [name, p, time, done] = tasks[i];
        return `<div class="task ${done ? 'done' : ''}">${press('toggle:' + i, (done ? 'Wieder öffnen: ' : 'Erledigen: ') + name, done ? icon('tick') : '', 'circle')}${press('detail:' + i, name, escapeText(name), 'taskname')}${tag(p)}<time>${time}</time></div>`;
      })
      .join('') || '<p class="empty">Keine Aufgaben gefunden.</p>'
  );
}
function feed(all = false) {
  return (
    news
      .map(([who, action, title, time, p], i) =>
        filter && seen.has(i) && all
          ? ''
          : press(
              'item:' + i,
              people[who] + ' ' + action + ' ' + title,
              `${avatar(who)}<span><b>${people[who]}</b> ${action}<strong>${title}</strong><small>${time} · ${projects[p].name}</small></span>${seen.has(i) ? '' : '<i class="dot"></i>'}`,
              'entry',
            ),
      )
      .slice(0, all ? news.length : 3)
      .join('') || '<p class="empty">Alles gelesen.</p>'
  );
}
function heading(name, action = '') {
  return '<div class="heading"><h2>' + name + '</h2>' + action + '</div>';
}
function dashboard() {
  const done = tasks.filter((t) => t[3]).length;
  const today = new Intl.DateTimeFormat('de-DE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());
  const time = new Date().getHours();
  const greeting =
    time < 5 || time >= 18 ? 'Guten Abend' : time < 12 ? 'Guten Morgen' : 'Guten Tag';
  const hero = `<section class="hero">${artwork(document.body.dataset.theme)}
 <div class="intro"><small>${today}</small><h1>${greeting}, Leon.</h1><p>${tasks.length - done ? tasks.length - done + ' Aufgaben offen' : 'Alles erledigt'} · ${activityCount()} ungelesene News</p>
 ${press('check', 'Mein Tag', 'Mein Tag ' + icon('arrow'), 'jump')}</div></section>`;
  const list = `<section class="card today">${heading('Meine Aufgaben', btn('new', 'plus', 'Aufgabe hinzufügen'))}
 <div class="progress"><div><span style="width:${(100 * done) / tasks.length}%"></span></div>${done} von ${tasks.length}</div>
 <div class="scrollbox task-list" role="region" aria-label="Aufgaben">${taskList(tasks.map((_, i) => i))}</div></section>`;
  const updates = `<section class="card updates">${heading('Neuigkeiten', btn('news', 'arrow', 'Alle Neuigkeiten'))}<div class="scrollbox events" role="region" aria-label="Aktuelle Neuigkeiten">${feed()}</div></section>`;
  const recent = conversationsByAge((name, i) =>
    press(
      'talk:' + i,
      name,
      avatar(i) +
        '<span><b>' +
        name +
        '</b><small>' +
        escapeText(outbox[i].length ? 'Du: ' + outbox[i].at(-1) : conversations[i].at(-1)) +
        '</small></span>' +
        count(unread[i]),
      'recent',
    ),
  );
  const inbox =
    '<section class="card inbox">' +
    heading('Direktnachrichten', btn('chat', 'arrow', 'Nachrichten öffnen')) +
    '<div class="scrollbox message-list" role="region" aria-label="Direktnachrichten">' +
    recent +
    '</div></section>';
  if (document.body.dataset.theme === 'c')
    return '<div class="gridview">' + hero + updates + list + inbox + '</div>';
  if (document.body.classList.contains('studio'))
    return (
      hero +
      '<div class="columns">' +
      list +
      '<div class="journal">' +
      updates +
      inbox +
      '</div></div>'
    );
  return hero + '<div class="columns">' + list + updates + '</div>' + inbox;
}
function chat() {
  const history = conversations[person]
    .map((s, i) => `<div class="bubble ${i % 2 === 1 ? 'mine' : ''}">${escapeText(s)}</div>`)
    .join('');
  return `<div class="chat"><div class="peers">${conversationsByAge((name, i) => press('talk:' + i, name, avatar(i) + name.split(' ')[0] + count(unread[i]), person === i ? 'active' : ''))}</div>
 <div class="chathead">${avatar(person)}<b>${people[person]}</b><small>Lokale Demo</small></div>
 <div class="history scrollbox" role="log" tabindex="0" aria-label="Chatverlauf">${history}${(outbox[person] || []).map((s) => '<div class="bubble mine">' + escapeText(s) + '</div>').join('')}</div>
 <form id="send"><input maxlength="1000" required aria-label="Nachricht" placeholder="Nachricht schreiben …" value="${escapeText(drafts[person])}"><button aria-label="Senden" class="primary">${icon('send')}</button></form></div>`;
}
const outbox = people.map(() => []);
function render() {
  const restore = keepOffsets('article .scrollbox:not(.history)');
  nav();
  const page = $('article');
  if (page.dataset.section !== section) page.scrollTop = 0;
  page.dataset.section = section;
  let html;
  if (section === 'home') html = dashboard();
  else if (section === 'chat') html = chat();
  else if (section === 'news')
    html = `<section class="card">${heading('Neuigkeiten', press('read', 'Alle lesen', 'Alle lesen', 'link'))}<div class="filters">${press('all', 'Alle', 'Alle', filter ? '' : 'active')}${press('unread', 'Ungelesen', 'Ungelesen ' + count(activityCount()), filter ? 'active' : '')}</div>${feed(true)}</section>`;
  else
    html = `<section class="card">${heading(project >= 0 ? projects[project].name : 'Mein Tag', btn('new', 'plus', 'Aufgabe hinzufügen'))}${taskList(tasks.map((_, i) => i).filter((i) => project < 0 || tasks[i][1] === project))}</section>`;
  page.innerHTML = html;
  restore();
  if (section === 'chat') {
    $('.peers .active').scrollIntoView({ block: 'nearest', inline: 'nearest' });
    $('#send input').oninput = (e) => (drafts[person] = e.target.value);
  }
}
function modal(title, content) {
  const dialog = $('dialog');
  dialog.innerHTML = `<div class="heading"><h2 id="modalHeading">${title}</h2>${btn('close', 'close', 'Schließen')}</div>${content}`;
  dialog.showModal();
  dialog.querySelector('input')?.focus();
}
function navigate(cmd, index) {
  const i = Number(index);
  if (cmd === 'menu') {
    if (small.matches) menu = !menu;
    else compact = !compact;
    nav();
    $(menu ? '#rail .brand button' : '#bar button').focus();
    return;
  }
  $('dialog').close();
  if (cmd === 'close') return;
  menu = false;
  if (cmd === 'new')
    return modal(
      'Neue Aufgabe',
      `<form id="add"><label>Titel<input name="title" maxlength="100" required></label><label>Projekt<select name="project">${projectOrder()
        .map(
          (n) =>
            `<option value="${n}" ${project === n ? 'selected' : ''}>${projects[n].name}</option>`,
        )
        .join(
          '',
        )}</select></label><label>Uhrzeit<input type="time" name="time" required value="12:00"></label><button class="primary">Hinzufügen</button></form>`,
    );
  if (cmd === 'search') {
    modal(
      'Suche',
      '<input id="query" aria-label="Aufgabe oder Person" placeholder="Aufgabe oder Person"><div id="results"></div>',
    );
    $('#query').oninput = () => {
      const match = (t) => t.toLowerCase().includes($('#query').value.toLowerCase());
      $('#results').innerHTML =
        people.map((n, j) => (match(n) ? press('talk:' + j, n, avatar(j) + n) : '')).join('') +
        taskList(tasks.map((_, j) => j).filter((j) => match(tasks[j][0])));
    };
    $('#query').oninput();
    return;
  }
  if (cmd === 'detail') {
    const [title, p, time, done] = tasks[i];
    return modal(
      escapeText(title),
      `<p>${projects[p].name} · ${time} Uhr</p>${press('toggle:' + i, 'Status ändern', done ? 'Wieder öffnen' : 'Erledigen', 'primary')}`,
    );
  }
  if (cmd === 'item') {
    seen.add(i);
    render();
    const [who, action, title, time, p] = news[i];
    return modal(
      title,
      `<p>${people[who]} ${action}</p><p>${time} · ${projects[p].name}</p><div class="filters">${press('project:' + p, 'Zum Projekt', 'Zum Projekt')}${press('talk:' + who, 'Schreiben', 'Nachricht', 'primary')}</div>`,
    );
  }
  if (cmd in sections || cmd === 'project' || cmd === 'talk') {
    section = cmd === 'talk' ? 'chat' : cmd === 'project' ? 'check' : cmd;
    project = cmd === 'project' ? i : -1;
    filter = false;
    if (section === 'chat') {
      if (cmd === 'talk') person = i;
      else if (unread.some(Boolean)) person = conversationOrder().find((i) => unread[i]);
      unread[person] = 0;
    }
    $('article').scrollTop = 0;
  }
  if (cmd === 'toggle') tasks[i][3] = !tasks[i][3];
  if (cmd === 'read') news.forEach((_, n) => seen.add(n));
  if (cmd === 'unread' || cmd === 'all') filter = cmd === 'unread';
  render();
  if (cmd === 'toggle') $(`[data-cmd="toggle:${i}"]`)?.focus({ preventScroll: true });
}
document.onclick = (e) => {
  const b = e.target.closest('[data-cmd]');
  if (b) navigate(...b.dataset.cmd.split(':'));
  else if (e.target === $('#shade')) navigate('menu');
};
document.onsubmit = (e) => {
  e.preventDefault();
  if (e.target.id === 'send') {
    if (!drafts[person].trim()) return;
    outbox[person].push(drafts[person].trim());
    lastActivity[person] = Date.now();
    drafts[person] = '';
    render();
    $('.history').scrollTop = $('.history').scrollHeight;
    $('#send input').focus({ preventScroll: true });
  } else if (e.target.id === 'add') {
    const data = new FormData(e.target);
    if (!data.get('title').trim()) return;
    const p = +data.get('project');
    tasks.unshift([data.get('title').trim(), p, data.get('time'), false]);
    navigate(section === 'home' ? 'home' : 'project', p);
  }
};
document.onkeydown = (e) => {
  if (e.key === 'Escape' && menu) navigate('menu');
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && !menu) {
    e.preventDefault();
    navigate('search');
  }
};
small.onchange = () => {
  menu = false;
  nav();
};
window.changeDesign = (v) => {
  if (document.body.dataset.theme === v) return;
  document.body.dataset.theme = ['a', 'b', 'c', 'd'].includes(v) ? v : 'd';
  document.body.classList.toggle('studio', ['a', 'd'].includes(document.body.dataset.theme));
  render();
};
changeDesign(new URLSearchParams(location.search).get('v') || 'd');
