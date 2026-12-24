const $ = id => document.getElementById(id);
let puzzle, file, cells, words, pos, dir = "across";

async function getJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(url + " not found");
  return res.json();
}

async function start() {
  try {
    const list = await getJSON("puzzles/index.json");
    for (const p of list) $("picker").add(new Option(p.title, p.file));
    $("picker").onchange = () => load($("picker").value).catch(fail);
    await load(list[0].file);
  } catch (e) { fail(e); }
}
const fail = e => $("status").textContent = "Couldn’t load the puzzle: " + e.message;

async function load(name) {
  puzzle = await getJSON("puzzles/" + name);
  file = name;
  build();
}

const open = (r, c) => puzzle.grid[r]?.[c] && puzzle.grid[r][c] !== "#";

function build() {
  const rows = puzzle.grid.length, cols = puzzle.grid[0].length;
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem("xw:" + file)) || {}; } catch {}
  cells = {}; words = []; let n = 0;
  $("grid").innerHTML = $("across").innerHTML = $("down").innerHTML = $("status").textContent = "";
  $("grid").style.gridTemplateColumns = `repeat(${cols},1fr)`;
  $("grid").style.width = `min(${Math.max(420, cols * 32)}px, calc(100vw - 2rem))`;

  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const el = document.createElement("div");
    el.className = "cell";
    $("grid").append(el);
    if (!open(r, c)) { el.classList.add("block"); continue; }

    const key = r + "," + c;
    const input = document.createElement("input");
    input.value = saved[key] || "";
    input.autocomplete = "off";
    input.setAttribute("aria-label", `Row ${r + 1}, column ${c + 1}`);
    el.append(input);
    cells[key] = { el, input, answer: puzzle.grid[r][c].toUpperCase() };

    const starts = [];
    if (!open(r, c - 1) && open(r, c + 1)) starts.push(["across", 0, 1]);
    if (!open(r - 1, c) && open(r + 1, c)) starts.push(["down", 1, 0]);
    if (starts.length) {
      n++;
      el.insertAdjacentHTML("afterbegin", `<span>${n}</span>`);
      for (const [d, dr, dc] of starts) {
        const keys = [];
        for (let y = r, x = c; open(y, x); y += dr, x += dc) keys.push(y + "," + x);
        words.push({ n, dir: d, keys, clue: puzzle[d][n] || "(no clue)" });
      }
    }
    input.onpointerdown = e => {
      e.preventDefault();
      if (pos === key) dir = dir === "across" ? "down" : "across";
      select(key);
    };
    input.onfocus = () => { if (pos !== key) select(key); };
    input.oninput = () => {
      input.value = input.value.replace(/[^a-z]/gi, "").slice(-1).toUpperCase();
      el.classList.remove("wrong");
      save();
      if (input.value) step(1);
    };
    input.onkeydown = e => keydown(e, key);
  }

  for (const w of words) {
    const li = document.createElement("li");
    w.button = document.createElement("button");
    w.button.textContent = `${w.n}. ${w.clue}`;
    w.button.onclick = () => { dir = w.dir; select(w.keys[0]); };
    li.append(w.button);
    $(w.dir).append(li);
  }
  pos = null;
  dir = words[0].dir;
  select(words[0].keys[0]);
}

const wordAt = key => words.find(w => w.dir === dir && w.keys.includes(key));

function select(key) {
  pos = key;
  if (!wordAt(key)) dir = dir === "across" ? "down" : "across";
  const word = wordAt(key);
  for (const [k, c] of Object.entries(cells)) {
    c.el.classList.toggle("word", !!word?.keys.includes(k));
    c.el.classList.toggle("active", k === key);
  }
  for (const w of words) w.button.classList.toggle("on", w === word);
  $("current").textContent = word ? `${word.n} ${word.dir}: ${word.clue}` : "";
  cells[key].input.focus();
  cells[key].input.select();
}

function step(by) {
  const w = wordAt(pos), next = w?.keys[w.keys.indexOf(pos) + by];
  if (next) select(next); else cells[pos].input.select();
}

function keydown(e, key) {
  const arrows = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
  if (arrows[e.key]) {
    e.preventDefault();
    const [dr, dc] = arrows[e.key];
    let [r, c] = key.split(",").map(Number);
    dir = dr ? "down" : "across";
    do { r += dr; c += dc; } while (puzzle.grid[r]?.[c] === "#");
    select(cells[r + "," + c] ? r + "," + c : key);
  } else if (e.key === "Backspace") {
    e.preventDefault();
    if (!cells[key].input.value) step(-1);
    cells[pos].input.value = "";
    cells[pos].el.classList.remove("wrong");
    save();
  } else if (e.key === " ") {
    e.preventDefault();
    dir = dir === "across" ? "down" : "across";
    select(key);
  } else if (e.key.length === 1 && e.key.toUpperCase() === cells[key].input.value) {
    e.preventDefault();
    step(1);
  }
}

function save() {
  const data = {};
  for (const [k, c] of Object.entries(cells)) if (c.input.value) data[k] = c.input.value;
  try { localStorage.setItem("xw:" + file, JSON.stringify(data)); } catch {}
  const solved = Object.values(cells).every(c => c.input.value === c.answer);
  $("status").textContent = solved ? "Solved! Every letter is correct." : "";
  if (solved && puzzle.image && !$("prize").open) {
    $("prizeImg").src = puzzle.image;
    $("prize").showModal();
  }
}

$("check").onclick = () => {
  let wrong = 0;
  for (const c of Object.values(cells)) {
    const bad = !!c.input.value && c.input.value !== c.answer;
    c.el.classList.toggle("wrong", bad);
    wrong += bad;
  }
  const empty = Object.values(cells).filter(c => !c.input.value).length;
  $("status").textContent = `${wrong} wrong, ${empty} empty.`;
};
$("reveal").onclick = () => {
  for (const k of wordAt(pos).keys) {
    cells[k].input.value = cells[k].answer;
    cells[k].el.classList.remove("wrong");
  }
  save();
};
$("clear").onclick = () => {
  for (const c of Object.values(cells)) { c.input.value = ""; c.el.classList.remove("wrong"); }
  save();
};

start();

$("close").onclick = () => $("prize").close();
$("prize").oncancel = e => e.preventDefault(); // keeps Esc from closing it
