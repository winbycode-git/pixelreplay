const GRID_SIZE = 16;
const TOTAL_CELLS = GRID_SIZE * GRID_SIZE;
const STORAGE_KEY = "pixelreplay_state_v1";
const PALETTE_COLORS = [
  "#111111", "#ffffff", "#ef4444", "#f97316",
  "#eab308", "#22c55e", "#06b6d4", "#3b82f6",
  "#8b5cf6", "#ec4899", "#854d0e", "#94a3b8"
];

const gridEl = document.getElementById("pixel-grid");
const paletteEl = document.getElementById("palette");
const customColorInput = document.getElementById("custom-color");
const toolBtns = document.querySelectorAll(".tool-btn");
const undoBtn = document.getElementById("undo-btn");
const redoBtn = document.getElementById("redo-btn");
const clearBtn = document.getElementById("clear-btn");
const replayBtn = document.getElementById("replay-btn");
const speedSelect = document.getElementById("speed-select");
const exportBtn = document.getElementById("export-btn");
const statusBadge = document.getElementById("status-badge");

let board = new Array(TOTAL_CELLS).fill(null);
let undoStack = [];
let redoStack = [];
let replayLog = [];

let activeTool = "brush";
let activeColor = PALETTE_COLORS[0];
let isDrawing = false;
let activeStroke = null;
let visitedInStroke = null;

let isReplaying = false;
let replayTimer = null;
let replaySessionId = 0;

function initGrid() {
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < TOTAL_CELLS; i++) {
    const cell = document.createElement("div");
    cell.className = "pixel-cell";
    cell.dataset.index = String(i);
    fragment.appendChild(cell);
  }
  gridEl.appendChild(fragment);
}

function initPalette() {
  PALETTE_COLORS.forEach((hex, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "swatch" + (idx === 0 ? " active" : "");
    btn.style.backgroundColor = hex;
    btn.dataset.color = hex;
    btn.ariaLabel = `Color ${hex}`;
    paletteEl.appendChild(btn);
  });
}

function renderBoard() {
  const cells = gridEl.children;
  for (let i = 0; i < TOTAL_CELLS; i++) {
    cells[i].style.backgroundColor = board[i] || "#ffffff";
  }
}

function updateUIControls() {
  undoBtn.disabled = isReplaying || undoStack.length === 0;
  redoBtn.disabled = isReplaying || redoStack.length === 0;
  exportBtn.disabled = isReplaying;
  replayBtn.disabled = replayLog.length === 0;
  replayBtn.textContent = isReplaying ? "⏹ Stop" : "▶ Replay";
  statusBadge.textContent = isReplaying ? "REPLAYING..." : "READY";
  statusBadge.classList.toggle("replaying", isReplaying);
}

function saveState() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ board, undoStack, redoStack, replayLog })
  );
}

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.board) && parsed.board.length === TOTAL_CELLS) {
      board = parsed.board;
      undoStack = parsed.undoStack || [];
      redoStack = parsed.redoStack || [];
      replayLog = parsed.replayLog || [];
    }
  } catch (err) {
    localStorage.removeItem(STORAGE_KEY);
  }
}

function recordStroke(strokeChanges) {
  if (strokeChanges.length === 0) return;
  undoStack.push(strokeChanges);
  redoStack = [];
  strokeChanges.forEach((change) => {
    replayLog.push({ index: change.index, color: change.newColor });
  });
  saveState();
  updateUIControls();
}

function paintSingleCell(index) {
  if (visitedInStroke.has(index)) return;
  visitedInStroke.add(index);

  const oldColor = board[index];
  const newColor = activeTool === "eraser" ? null : activeColor;
  if (oldColor === newColor) return;

  board[index] = newColor;
  gridEl.children[index].style.backgroundColor = newColor || "#ffffff";
  activeStroke.push({ index, oldColor, newColor });
}

function floodFill(startIndex) {
  const targetColor = board[startIndex];
  const replacementColor = activeColor;
  if (targetColor === replacementColor) return;

  const changes = [];
  const queue = [startIndex];
  const visited = new Set([startIndex]);

  while (queue.length > 0) {
    const idx = queue.shift();
    const oldColor = board[idx];
    board[idx] = replacementColor;
    gridEl.children[idx].style.backgroundColor = replacementColor;
    changes.push({ index: idx, oldColor, newColor: replacementColor });

    const row = Math.floor(idx / GRID_SIZE);
    const col = idx % GRID_SIZE;
    const neighbors = [];
    if (row > 0) neighbors.push(idx - GRID_SIZE);
    if (row < GRID_SIZE - 1) neighbors.push(idx + GRID_SIZE);
    if (col > 0) neighbors.push(idx - 1);
    if (col < GRID_SIZE - 1) neighbors.push(idx + 1);

    for (const n of neighbors) {
      if (!visited.has(n) && board[n] === targetColor) {
        visited.add(n);
        queue.push(n);
      }
    }
  }

  recordStroke(changes);
}

function undo() {
  if (isReplaying || undoStack.length === 0) return;
  const stroke = undoStack.pop();
  redoStack.push(stroke);

  for (let i = stroke.length - 1; i >= 0; i--) {
    const { index, oldColor } = stroke[i];
    board[index] = oldColor;
    gridEl.children[index].style.backgroundColor = oldColor || "#ffffff";
  }

  stroke.forEach((change) => {
    replayLog.push({ index: change.index, color: change.oldColor });
  });

  saveState();
  updateUIControls();
}

function redo() {
  if (isReplaying || redoStack.length === 0) return;
  const stroke = redoStack.pop();
  undoStack.push(stroke);

  for (let i = 0; i < stroke.length; i++) {
    const { index, newColor } = stroke[i];
    board[index] = newColor;
    gridEl.children[index].style.backgroundColor = newColor || "#ffffff";
  }

  stroke.forEach((change) => {
    replayLog.push({ index: change.index, color: change.newColor });
  });

  saveState();
  updateUIControls();
}

function stopReplay(restoreFinalBoard = true) {
  replaySessionId++;
  if (replayTimer) {
    clearTimeout(replayTimer);
    replayTimer = null;
  }
  isReplaying = false;
  if (restoreFinalBoard) {
    renderBoard();
  }
  updateUIControls();
}

function startReplay() {
  if (replayLog.length === 0) return;
  if (isReplaying) {
    stopReplay(true);
    return;
  }

  isReplaying = true;
  isDrawing = false;
  const session = ++replaySessionId;
  updateUIControls();

  const cells = gridEl.children;
  for (let i = 0; i < TOTAL_CELLS; i++) {
    cells[i].style.backgroundColor = "#ffffff";
  }

  let step = 0;
  function playNextStep() {
    if (!isReplaying || session !== replaySessionId) return;

    if (step >= replayLog.length) {
      stopReplay(true);
      return;
    }

    const { index, color } = replayLog[step];
    cells[index].style.backgroundColor = color || "#ffffff";
    step++;

    const currentSpeed = Number(speedSelect.value) || 1;
    const delay = Math.max(10, Math.round(120 / currentSpeed));
    replayTimer = setTimeout(playNextStep, delay);
  }

  playNextStep();
}

function clearBoard() {
  if (isReplaying) {
    stopReplay(false);
  }
  board.fill(null);
  undoStack = [];
  redoStack = [];
  replayLog = [];
  renderBoard();
  saveState();
  updateUIControls();
}

function exportToPNG() {
  const scale = 20;
  const canvas = document.createElement("canvas");
  canvas.width = GRID_SIZE * scale;
  canvas.height = GRID_SIZE * scale;
  const ctx = canvas.getContext("2d");

  for (let i = 0; i < TOTAL_CELLS; i++) {
    const row = Math.floor(i / GRID_SIZE);
    const col = i % GRID_SIZE;
    ctx.fillStyle = board[i] || "#ffffff";
    ctx.fillRect(col * scale, row * scale, scale, scale);
  }

  const link = document.createElement("a");
  link.download = "pixelreplay-art.png";
  link.href = canvas.toDataURL("image/png");
  link.click();
}

gridEl.addEventListener("pointerdown", (e) => {
  if (isReplaying) return;
  const cell = e.target.closest(".pixel-cell");
  if (!cell) return;

  e.preventDefault();
  const index = Number(cell.dataset.index);

  if (activeTool === "fill") {
    floodFill(index);
    return;
  }

  isDrawing = true;
  activeStroke = [];
  visitedInStroke = new Set();
  paintSingleCell(index);
});

gridEl.addEventListener("pointermove", (e) => {
  if (!isDrawing || isReplaying) return;
  const target = document.elementFromPoint(e.clientX, e.clientY);
  const cell = target ? target.closest(".pixel-cell") : null;
  if (!cell) return;

  const index = Number(cell.dataset.index);
  paintSingleCell(index);
});

function finishStroke() {
  if (!isDrawing) return;
  isDrawing = false;
  recordStroke(activeStroke);
  activeStroke = null;
  visitedInStroke = null;
}

window.addEventListener("pointerup", finishStroke);
window.addEventListener("pointercancel", finishStroke);

paletteEl.addEventListener("click", (e) => {
  const swatch = e.target.closest(".swatch");
  if (!swatch) return;
  activeColor = swatch.dataset.color;
  customColorInput.value = activeColor;
  document.querySelectorAll(".swatch").forEach((s) => s.classList.remove("active"));
  swatch.classList.add("active");
  if (activeTool === "eraser") {
    activeTool = "brush";
    toolBtns.forEach((b) => b.classList.toggle("active", b.dataset.tool === "brush"));
  }
});

customColorInput.addEventListener("input", (e) => {
  activeColor = e.target.value;
  document.querySelectorAll(".swatch").forEach((s) => s.classList.remove("active"));
  if (activeTool === "eraser") {
    activeTool = "brush";
    toolBtns.forEach((b) => b.classList.toggle("active", b.dataset.tool === "brush"));
  }
});

toolBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    activeTool = btn.dataset.tool;
    toolBtns.forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
  });
});

undoBtn.addEventListener("click", undo);
redoBtn.addEventListener("click", redo);
clearBtn.addEventListener("click", clearBoard);
replayBtn.addEventListener("click", startReplay);
exportBtn.addEventListener("click", exportToPNG);

window.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
    e.preventDefault();
    if (e.shiftKey) {
      redo();
    } else {
      undo();
    }
  } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
    e.preventDefault();
    redo();
  }
});

initGrid();
initPalette();
loadState();
renderBoard();
updateUIControls();
