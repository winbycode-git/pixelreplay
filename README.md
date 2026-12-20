# PixelReplay — 16×16 Pixel Art Studio with Time-Lapse Replay

A DOM-based 16×16 pixel art editor built in **Vanilla HTML5, CSS3, and JavaScript (ES6+)** with zero external dependencies. It features event-delegated pointer painting, a branching stroke-grouped Undo/Redo stack, `localStorage` auto-persistence, and an animated Time-Lapse Replay mode.

🔗 **Live Demo:** https://winbycode-git.github.io/pixelreplay/

---

## 📸 Preview

![PixelReplay Demo Screenshot](./screenshot.png)

---

## ✨ Features

* **16×16 CSS Grid with Event Delegation:** Single `pointerdown` and `pointermove` listeners on the parent `#pixel-grid` container manage all 256 cells without attaching 256 separate listeners.
* **Smooth Click & Drag Painting:** Uses `document.elementFromPoint()` during `pointermove` and listens on `window` for `pointerup` / `pointercancel` so strokes finish cleanly even if the cursor leaves the grid.
* **Tools & Colors:** 12-swatch palette, `<input type="color">` custom picker, **Eraser**, **Flood Fill (Bucket)** tool, and **Export PNG** button.
* **Branching Undo / Redo Stack:** Supports `Ctrl+Z` / `Ctrl+Y` shortcuts, groups each continuous drag stroke into a single atomic undo/redo entry, and clears `redoStack` whenever a new edit occurs after undoing.
* **Animated Time-Lapse Replay:** Clears the grid and replays every recorded action chronologically at **1x**, **2x**, or **4x** speed while locking user edits during playback.
* **Auto-Persistence:** Automatically saves board state and history stacks to `localStorage`.

---

## 📝 Challenge Questions & Answers

### 🔹 Question 01
**Prompt:** *When I drag across 5 cells in one go, what exact data are you pushing to `undoStack`? And if my mouse moves over the same cell twice during that drag, how do you make sure you don't overwrite its original color?*

**Answer:**
1. **Exact Data Pushed to `undoStack`:**
   A single drag gesture creates one array (`activeStroke`) containing objects of the shape `{ index, oldColor, newColor }` for each modified cell, and pushes that single array onto `undoStack` on `pointerup` via `recordStroke(activeStroke)`:
   ```javascript
   [
     { index: 18, oldColor: null, newColor: "#111111" },
     { index: 19, oldColor: "#ef4444", newColor: "#111111" },
     // ... up to 5 cell diff objects
   ]
   ```
   Grouping the entire drag into one array ensures pressing **Undo (`Ctrl+Z`)** reverts the entire 5-cell stroke in one step.

2. **Preventing Duplicate Overwrites Within the Same Drag:**
   When `pointerdown` begins a stroke, a `Set` named `visitedInStroke` is initialized. Inside `paintSingleCell(index)`, the function checks `if (visitedInStroke.has(index)) return;` before recording `oldColor` or updating the cell. If the pointer crosses the same cell twice during one drag, the second pass exits immediately, preserving the cell's true pre-stroke `oldColor`.

```javascript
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
```

---

### 🔹 Question 02
**Prompt:** *For the replay feature, are you reading from `undoStack` or a separate log? Show me what happens in your code if I change the speed or hit Clear Board while a replay is running.*

**Answer:**
1. **Separate Chronological Log (`replayLog`):**
   Replay reads from a dedicated chronological array (`replayLog`) rather than `undoStack`. When the user undoes or redoes an action, `undoStack` pops or shifts strokes, whereas `replayLog` appends the exact visual state transitions in real time so the time-lapse faithfully reproduces the full creative process (including mistakes and corrections).

2. **Changing Speed Mid-Replay:**
   `playNextStep()` reads `Number(speedSelect.value)` dynamically on every scheduled tick (`const delay = Math.max(10, Math.round(120 / currentSpeed));`) before calling `setTimeout(playNextStep, delay)`. Changing the dropdown from `1x` to `4x` during playback immediately shortens the delay for the very next pixel without restarting or breaking the animation.

3. **Hitting Clear Board Mid-Replay:**
   `clearBoard()` checks `if (isReplaying) stopReplay(false);`, which increments `replaySessionId`, clears the active `replayTimer` via `clearTimeout`, resets `isReplaying = false`, wipes `board`, `undoStack`, `redoStack`, and `replayLog`, and renders a blank grid without restoring the old artwork.

```javascript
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
```
