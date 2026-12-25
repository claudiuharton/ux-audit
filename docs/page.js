// The small broken app: a copy of the board from the example, with the same bug.
const NAMES = { booked: 'Booked in', repair: 'In repair', ready: 'Ready' };
const REPAIRS = [
  { id: 1037, name: 'Daniel Osei', bike: 'Ribble CGR', work: 'Headset loose, check bearings', due: 'Due tomorrow', who: 'Priya', stage: 'booked' },
  { id: 1056, name: 'Rosa Lindgren', bike: 'Ridgeback Comet, blue', work: 'Back brake squeals, new chain', due: 'Due Wed', who: 'Kofi', stage: 'booked' },
  { id: 1041, name: 'Jamal Wright', bike: 'Boardman SLR 8.9', work: 'Crash damage, quote for the insurance', due: 'Due Thu', who: 'Jonas', stage: 'booked' },
  { id: 1035, name: 'Ivy Caldwell', bike: 'Brompton C Line', work: 'Hinge clamp, new tyres', due: 'Due tomorrow', who: 'Jonas', stage: 'repair' },
  { id: 1029, name: 'Nia Blackwood', bike: 'Frog 55', work: 'Adjust brake levers for small hands', due: '', who: 'Priya', stage: 'ready' },
];
const $ = (id) => document.getElementById(id);
const [board, search, say, act, toast] = ['columns', 'q', 'say', 'act', 'toast'].map($);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let repairs, held, meant, moved, next, timer;

const matches = (r) => `${r.name} ${r.bike} ${r.work}`.toLowerCase().includes(search.value.trim().toLowerCase());
const first = (r) => r.name.split(' ')[0];

function draw() {
  board.innerHTML = Object.entries(NAMES).map(([stage, name]) => {
    const cards = repairs.filter((r) => r.stage === stage && matches(r));
    return `<section class="column" data-stage="${stage}"><h3>${name} <span>${cards.length}</span></h3><ul>${cards.map((r) => `
      <li class="card${next === restart && (r === moved || r === meant) ? ' marked' : ''}" data-id="${r.id}" draggable="true">
        ${next === restart && moved !== meant && r === moved ? '<p class="tag">Nobody touched this card</p>' : next === restart && moved !== meant && r === meant ? '<p class="tag">Never moved</p>' : ''}
        <b>${r.name}</b> ${r.bike}<p class="work">${r.work}</p>
        <p class="meta"><span class="due">${r.due}</span><span class="told">Not told yet</span><span>${r.who}</span></p></li>`).join('')}</ul></section>`;
  }).join('');
  const found = board.querySelectorAll('.card').length;
  $('found').textContent = search.value.trim() ? `${found} ${found === 1 ? 'repair' : 'repairs'} found` : '';
}

function tell(text, label, action) {
  say.textContent = text;
  act.textContent = label;
  next = action;
}

function restart() {
  repairs = REPAIRS.map((r) => ({ ...r }));
  meant = moved = null;
  search.value = 'rosa';
  tell('You work in a bicycle workshop. Rosa’s bike is finished: drag her card to Ready, or press the button.', 'Drag it for me', dragForMe);
  draw();
}

function clearSearch() {
  search.value = '';
  reveal();
}

function reveal() {
  tell(`${first(meant)}’s bike never moved. ${first(moved)}’s did, and nobody touched its card. A colleague would now ring the wrong customer.`, 'Start again', restart);
  draw();
}

function drop(card, to) {
  const from = card.closest('.column').dataset.stage;
  if (to === from) return;
  meant = repairs.find((r) => r.id === Number(card.dataset.id));
  // The bug: the card's place among the cards on show, looked up in the whole column.
  moved = repairs.filter((r) => r.stage === from)[[...card.parentElement.children].indexOf(card)];
  moved.stage = to;
  board.querySelector(`[data-stage="${to}"] ul`).prepend(card);
  for (const column of board.children) column.querySelector('h3 span').textContent = column.querySelectorAll('.card').length;
  toast.textContent = `Moved to ${NAMES[to]}`;
  clearTimeout(timer);
  timer = setTimeout(() => { toast.textContent = ''; }, 4000);
  if (moved === meant) tell(`“Moved to ${NAMES[to]}”, and this time it’s true: the bug needs a search. Start again and leave “rosa” in the search field.`, 'Start again', restart);
  else tell(`“Moved to ${NAMES[to]}”, says the board. Now clear the search, as the next person at the counter would.`, 'Clear the search', clearSearch);
}

async function dragForMe() {
  const card = board.querySelector('[data-stage="booked"] .card'), ready = board.querySelector('[data-stage="ready"]');
  if (!card) return restart();
  const a = card.getBoundingClientRect(), b = ready.getBoundingClientRect();
  next = () => {};
  if (!calm.matches) {
    card.style.zIndex = 2;
    await card.animate([{ translate: '0 0' }, { translate: `${b.left - a.left + (b.width - a.width) / 2}px 24px`, rotate: '1.5deg' }], { duration: 900, easing: 'cubic-bezier(.5, 0, .2, 1)' }).finished;
    card.style.zIndex = '';
  }
  drop(card, 'ready');
}

board.addEventListener('dragstart', (event) => {
  held = event.target.closest?.('.card');
  if (!held) return;
  event.dataTransfer.effectAllowed = 'move';
  event.dataTransfer.setData('text/plain', held.querySelector('b').textContent);
  held.classList.add('held');
});
board.addEventListener('dragover', (event) => {
  const over = event.target.closest('.column');
  if (!held || !over) return;
  event.preventDefault();
  for (const column of board.children) column.classList.toggle('over', column === over);
});
board.addEventListener('drop', (event) => {
  const column = event.target.closest('.column');
  if (!held || !column) return;
  event.preventDefault();
  drop(held, column.dataset.stage);
});
board.addEventListener('dragend', () => {
  held?.classList.remove('held');
  held = null;
  for (const column of board.children) column.classList.remove('over');
});
search.addEventListener('input', () => (next === clearSearch ? reveal() : draw()));
$('search').addEventListener('submit', (event) => event.preventDefault());
act.addEventListener('click', () => {
  if (board.getBoundingClientRect().bottom > innerHeight) $('try').scrollIntoView({ behavior: calm.matches ? 'instant' : 'smooth' });
  next();
});
restart();

// How to ask: arrow keys move between the four questions.
const tabs = [...document.querySelectorAll('[role="tab"]')], panels = [...document.querySelectorAll('[role="tabpanel"]')];
function choose(tab) {
  tabs.forEach((t, i) => {
    t.setAttribute('aria-selected', t === tab);
    t.tabIndex = t === tab ? 0 : -1;
    panels[i].hidden = t !== tab;
  });
}
tabs.forEach((tab, i) => {
  tab.addEventListener('click', () => choose(tab));
  tab.addEventListener('keydown', (event) => {
    const to = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: -1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const target = tabs.at(to % tabs.length);
    choose(target);
    target.focus();
  });
});

// Copy buttons
for (const button of document.querySelectorAll('[data-copy]')) {
  button.addEventListener('click', async () => {
    const done = await navigator.clipboard.writeText($(button.dataset.copy).textContent).then(() => 'Copied', () => 'Copy failed');
    button.textContent = done;
    $('copied').textContent = done;
    setTimeout(() => { button.textContent = 'Copy'; $('copied').textContent = ''; }, 2500);
  });
}
