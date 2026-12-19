"use strict";
/* Chess for Personal Planner: complete rules (check, checkmate, stalemate,
   castling, en passant, promotion) with an alpha-beta computer opponent and
   pass-and-play. Engine is DOM-free so it can be tested in Node. */
const ChessEngine = (() => {
  const START = [
    ["bR", "bN", "bB", "bQ", "bK", "bB", "bN", "bR"],
    ["bP", "bP", "bP", "bP", "bP", "bP", "bP", "bP"],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    ["wP", "wP", "wP", "wP", "wP", "wP", "wP", "wP"],
    ["wR", "wN", "wB", "wQ", "wK", "wB", "wN", "wR"],
  ];
  const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
  const KING = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
  const BISHOP = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const ROOK = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  const VAL = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 20000 };

  const inside = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;

  function initialState() {
    return {
      board: START.map((row) => row.slice()),
      turn: "w",
      castling: { wK: true, wQ: true, bK: true, bQ: true },
      ep: null,
      halfmove: 0,
    };
  }
  function clone(s) {
    return {
      board: s.board.map((r) => r.slice()),
      turn: s.turn,
      castling: Object.assign({}, s.castling),
      ep: s.ep ? Object.assign({}, s.ep) : null,
      halfmove: s.halfmove,
    };
  }
  function findKing(s, color) {
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (s.board[r][c] === color + "K") return [r, c];
    return null;
  }
  function attacked(s, r, c, by) {
    const b = s.board;
    const pd = by === "w" ? 1 : -1;
    for (const dc of [-1, 1]) { const rr = r + pd, cc = c + dc; if (inside(rr, cc) && b[rr][cc] === by + "P") return true; }
    for (const [dr, dc] of KNIGHT) { const rr = r + dr, cc = c + dc; if (inside(rr, cc) && b[rr][cc] === by + "N") return true; }
    for (const [dr, dc] of KING) { const rr = r + dr, cc = c + dc; if (inside(rr, cc) && b[rr][cc] === by + "K") return true; }
    for (const [dr, dc] of BISHOP) {
      let rr = r + dr, cc = c + dc;
      while (inside(rr, cc)) { const p = b[rr][cc]; if (p) { if (p[0] === by && (p[1] === "B" || p[1] === "Q")) return true; break; } rr += dr; cc += dc; }
    }
    for (const [dr, dc] of ROOK) {
      let rr = r + dr, cc = c + dc;
      while (inside(rr, cc)) { const p = b[rr][cc]; if (p) { if (p[0] === by && (p[1] === "R" || p[1] === "Q")) return true; break; } rr += dr; cc += dc; }
    }
    return false;
  }
  function inCheck(s, color) {
    const k = findKing(s, color);
    return k ? attacked(s, k[0], k[1], color === "w" ? "b" : "w") : false;
  }
  function pseudoMoves(s) {
    const out = [], b = s.board;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const pc = b[r][c];
      if (!pc || pc[0] !== s.turn) continue;
      const me = pc[0], t = pc[1];
      const add = (tr, tc, extra) => {
        if (!inside(tr, tc)) return false;
        const target = b[tr][tc];
        if (target && target[0] === me) return false;
        out.push(Object.assign({ fr: r, fc: c, tr, tc, piece: pc, cap: target || null }, extra || {}));
        return !target;
      };
      if (t === "P") {
        const dir = me === "w" ? -1 : 1;
        const startRow = me === "w" ? 6 : 1;
        if (inside(r + dir, c) && !b[r + dir][c]) {
          add(r + dir, c);
          if (r === startRow && !b[r + 2 * dir][c]) add(r + 2 * dir, c, { double: true });
        }
        for (const dc of [-1, 1]) {
          const tr = r + dir, tc = c + dc;
          if (!inside(tr, tc)) continue;
          const target = b[tr][tc];
          if (target && target[0] !== me) add(tr, tc);
          else if (!target && s.ep && s.ep.r === tr && s.ep.c === tc) {
            out.push({ fr: r, fc: c, tr, tc, piece: pc, cap: (me === "w" ? "b" : "w") + "P", ep: true });
          }
        }
      } else if (t === "N") {
        for (const [dr, dc] of KNIGHT) add(r + dr, c + dc);
      } else if (t === "K") {
        for (const [dr, dc] of KING) add(r + dr, c + dc);
        const row = me === "w" ? 7 : 0;
        const enemy = me === "w" ? "b" : "w";
        if (r === row && c === 4) {
          if (s.castling[me + "K"] && !b[row][5] && !b[row][6] && b[row][7] === me + "R" &&
              !attacked(s, row, 4, enemy) && !attacked(s, row, 5, enemy) && !attacked(s, row, 6, enemy))
            out.push({ fr: r, fc: c, tr: row, tc: 6, piece: pc, cap: null, castle: "K" });
          if (s.castling[me + "Q"] && !b[row][3] && !b[row][2] && !b[row][1] && b[row][0] === me + "R" &&
              !attacked(s, row, 4, enemy) && !attacked(s, row, 3, enemy) && !attacked(s, row, 2, enemy))
            out.push({ fr: r, fc: c, tr: row, tc: 2, piece: pc, cap: null, castle: "Q" });
        }
      } else {
        const dirs = t === "B" ? BISHOP : t === "R" ? ROOK : BISHOP.concat(ROOK);
        for (const [dr, dc] of dirs) {
          let tr = r + dr, tc = c + dc;
          while (inside(tr, tc)) { if (!add(tr, tc)) break; tr += dr; tc += dc; }
        }
      }
    }
    return out;
  }
  function apply(s0, m) {
    const s = clone(s0), b = s.board;
    const pc = b[m.fr][m.fc];
    b[m.fr][m.fc] = null;
    if (m.ep) b[m.fr][m.tc] = null;
    if (m.castle) {
      const row = m.fr;
      if (m.castle === "K") { b[row][5] = b[row][7]; b[row][7] = null; }
      else { b[row][3] = b[row][0]; b[row][0] = null; }
    }
    b[m.tr][m.tc] = m.promo ? pc[0] + m.promo : pc;
    if (pc[1] === "K") { s.castling[pc[0] + "K"] = false; s.castling[pc[0] + "Q"] = false; }
    if (pc[1] === "R") {
      if (m.fc === 0) s.castling[pc[0] + "Q"] = false;
      if (m.fc === 7) s.castling[pc[0] + "K"] = false;
    }
    if (m.cap && m.cap[1] === "R") {
      const oc = m.cap[0];
      if (m.tc === 0) s.castling[oc + "Q"] = false;
      if (m.tc === 7) s.castling[oc + "K"] = false;
    }
    s.ep = m.double ? { r: (m.fr + m.tr) / 2, c: m.fc } : null;
    s.halfmove = pc[1] === "P" || m.cap ? 0 : s0.halfmove + 1;
    s.turn = s.turn === "w" ? "b" : "w";
    return s;
  }
  const isPromo = (m) => m.piece[1] === "P" && (m.tr === 0 || m.tr === 7);
  function legalMoves(s) {
    const out = [];
    for (const m of pseudoMoves(s)) {
      if (!inCheck(apply(s, m), s.turn)) out.push(m);
    }
    return out;
  }
  function status(s) {
    const moves = legalMoves(s);
    const check = inCheck(s, s.turn);
    if (!moves.length) return check ? "checkmate" : "stalemate";
    if (s.halfmove >= 100) return "draw";
    return check ? "check" : "playing";
  }
  function evaluate(s) {
    let score = 0;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      const pc = s.board[r][c];
      if (!pc) continue;
      const rr = pc[0] === "w" ? r : 7 - r;
      let pst = 0;
      if (pc[1] === "P") pst = (6 - rr) * 8 + (c === 3 || c === 4 ? 6 : 0);
      else if (pc[1] === "N" || pc[1] === "B") pst = 12 - (Math.abs(3.5 - rr) + Math.abs(3.5 - c)) * 3;
      else if (pc[1] === "R") pst = rr === 6 ? 10 : 0;
      else if (pc[1] === "Q") pst = 4 - (Math.abs(3.5 - rr) + Math.abs(3.5 - c));
      else if (pc[1] === "K") pst = -(Math.abs(3.5 - rr) + Math.abs(3.5 - c)) * 4;
      const total = VAL[pc[1]] + pst;
      score += pc[0] === "w" ? total : -total;
    }
    return score;
  }
  const scoreMove = (m) => (m.cap ? VAL[m.cap[1]] - VAL[m.piece[1]] / 10 : 0) + (isPromo(m) ? 800 : 0);
  const orderMoves = (moves) => moves.sort((a, b) => scoreMove(b) - scoreMove(a));
  function negamax(s, depth, alpha, beta) {
    const moves = legalMoves(s);
    if (!moves.length) return inCheck(s, s.turn) ? -99000 - depth : 0;
    if (depth === 0) { const e = evaluate(s); return s.turn === "w" ? e : -e; }
    orderMoves(moves);
    let best = -Infinity;
    for (const m0 of moves) {
      const m = isPromo(m0) ? Object.assign({}, m0, { promo: "Q" }) : m0;
      const v = -negamax(apply(s, m), depth - 1, -beta, -alpha);
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return best;
  }
  function bestMove(s, depth) {
    const moves = legalMoves(s);
    if (!moves.length) return null;
    orderMoves(moves);
    if (depth <= 1) {
      // easy: random among reasonable moves for variety
      const top = moves.slice(0, Math.min(4, moves.length));
      return top[Math.floor(Math.random() * top.length)];
    }
    let best = moves[0], bestScore = -Infinity, alpha = -Infinity;
    for (const m0 of moves) {
      const m = isPromo(m0) ? Object.assign({}, m0, { promo: "Q" }) : m0;
      const v = -negamax(apply(s, m), depth - 1, -Infinity, -alpha);
      if (v > bestScore) { bestScore = v; best = m0; }
      if (v > alpha) alpha = v;
    }
    return best;
  }
  return { initialState, clone, apply, legalMoves, status, inCheck, bestMove, evaluate, isPromo };
})();
if (typeof module !== "undefined") module.exports = { ChessEngine };

/* ---------------- Board UI (browser only) ---------------- */
if (typeof document !== "undefined") {
  const GLYPH = { K: "\u265A", Q: "\u265B", R: "\u265C", B: "\u265D", N: "\u265E", P: "\u265F" };
  const ui = {
    game: ChessEngine.initialState(),
    mode: "ai",
    difficulty: 2,
    playerColor: "w",
    selected: null,
    legal: [],
    last: null,
    thinking: false,
    history: [],
    pending: null,
    renderKey: "",
  };
  const $ = (id) => document.getElementById(id);
  const sqName = (r, c) => "abcdefgh"[c] + (8 - r);
  const flipped = () => ui.mode === "ai" && ui.playerColor === "b";
  const gameOver = () => ["checkmate", "stalemate", "draw"].includes(ChessEngine.status(ui.game));

  function pushHistory(move, stateBefore) {
    const after = ChessEngine.apply(stateBefore, move);
    const st = ChessEngine.status(after);
    const letter = move.piece[1] === "P" ? "" : move.piece[1];
    const body = move.castle === "K" ? "O-O" : move.castle === "Q" ? "O-O-O"
      : sqName(move.fr, move.fc) + (move.cap ? "x" : "-") + sqName(move.tr, move.tc);
    const suffix = st === "checkmate" ? "#" : st === "check" ? "+" : "";
    ui.history.push({ stateBefore, move, label: letter + body + (move.promo ? "=" + move.promo : "") + suffix });
  }
  function doMove(move) {
    const before = ui.game;
    const m = ChessEngine.isPromo(move) && !move.promo ? Object.assign({}, move, { promo: "Q" }) : move;
    ui.game = ChessEngine.apply(before, m);
    pushHistory(m, before);
    ui.last = { from: [m.fr, m.fc], to: [m.tr, m.tc] };
    ui.selected = null;
    ui.legal = [];
    ui.pending = null;
    renderChess();
    maybeAI();
  }
  function maybeAI() {
    if (ui.mode !== "ai" || ui.thinking) return;
    if (ui.game.turn === ui.playerColor) return;
    if (gameOver()) return;
    ui.thinking = true;
    renderChess();
    setTimeout(() => {
      const m = ChessEngine.bestMove(ui.game, ui.difficulty);
      ui.thinking = false;
      if (m) {
        const before = ui.game;
        ui.game = ChessEngine.apply(before, m);
        pushHistory(m, before);
        ui.last = { from: [m.fr, m.fc], to: [m.tr, m.tc] };
        if (ChessEngine.status(ui.game) === "checkmate" && window.funConfetti) window.funConfetti();
      }
      renderChess();
    }, 180);
  }
  function onSquare(r, c) {
    if (ui.thinking || ui.pending) return;
    const st = ChessEngine.status(ui.game);
    const finished = ["checkmate", "stalemate", "draw"].includes(st);
    if (finished) return;
    if (ui.mode === "ai" && ui.game.turn !== ui.playerColor) return;
    const piece = ui.game.board[r][c];
    if (ui.selected) {
      const target = ui.legal.find((m) => m.tr === r && m.tc === c && m.fr === ui.selected[0] && m.fc === ui.selected[1]);
      if (target) {
        if (ChessEngine.isPromo(target)) {
          ui.pending = target;
          renderChess();
        } else doMove(target);
        return;
      }
    }
    if (piece && piece[0] === ui.game.turn) {
      ui.selected = [r, c];
      ui.legal = ChessEngine.legalMoves(ui.game).filter((m) => m.fr === r && m.fc === c);
    } else {
      ui.selected = null;
      ui.legal = [];
    }
    renderChess();
  }
  function renderChess() {
    const boardEl = $("chessBoard");
    if (!boardEl) return;
    const key = JSON.stringify(ui.game.board) + ui.game.turn + ui.selected + JSON.stringify(ui.last) + ui.thinking + JSON.stringify(ui.pending) + ui.mode + ui.playerColor;
    if (key === ui.renderKey) return;
    ui.renderKey = key;
    const flip = flipped();
    const st = ChessEngine.status(ui.game);
    const checkSq = ChessEngine.inCheck(ui.game, ui.game.turn) ? (function () {
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (ui.game.board[r][c] === ui.game.turn + "K") return [r, c];
      return null;
    })() : null;
    let html = "";
    for (let dr = 0; dr < 8; dr++) for (let dc = 0; dc < 8; dc++) {
      const r = flip ? 7 - dr : dr, c = flip ? 7 - dc : dc;
      const piece = ui.game.board[r][c];
      const isSel = ui.selected && ui.selected[0] === r && ui.selected[1] === c;
      const isMove = ui.legal.some((m) => m.tr === r && m.tc === c);
      const isCap = isMove && ui.legal.some((m) => m.tr === r && m.tc === c && (m.cap || m.ep));
      const isLast = ui.last && ((ui.last.from[0] === r && ui.last.from[1] === c) || (ui.last.to[0] === r && ui.last.to[1] === c));
      const isCheck = checkSq && checkSq[0] === r && checkSq[1] === c;
      html += '<button type="button" class="sq ' + ((r + c) % 2 === 0 ? "light" : "dark") +
        (isSel ? " sel" : "") + (isMove ? (isCap ? " capture" : " move") : "") + (isLast ? " last" : "") + (isCheck ? " check" : "") +
        '" data-r="' + r + '" data-c="' + c + '" aria-label="' + sqName(r, c) + '">' +
        (piece ? '<span class="piece ' + piece[0] + '">' + GLYPH[piece[1]] + "</span>" : "") + "</button>";
    }
    boardEl.innerHTML = html;
    // status
    const statusEl = $("chessStatus");
    let text = "", cls = "chess-status";
    if (ui.pending) text = "Choose promotion piece:";
    else if (ui.thinking) { text = "Computer is thinking\u2026"; cls += " thinking"; }
    else if (st === "checkmate") {
      const winner = ui.game.turn === "w" ? "b" : "w";
      const youWin = ui.mode === "ai" && winner === ui.playerColor;
      text = "Checkmate! " + (ui.mode === "ai" ? (youWin ? "You win \ud83c\udf89" : "Computer wins") : (winner === "w" ? "White wins" : "Black wins"));
      cls += youWin ? " win" : " lose";
    } else if (st === "stalemate" || st === "draw") text = "Draw \u2014 no more moves.";
    else {
      const side = ui.game.turn === "w" ? "White" : "Black";
      const yours = ui.mode === "ai" ? (ui.game.turn === ui.playerColor ? "Your move" : "Computer's move") : side + " to move";
      text = yours + " (" + side + ")" + (st === "check" ? " \u2014 Check!" : "");
    }
    statusEl.textContent = text;
    statusEl.className = cls;
    // promotion picker
    const promoEl = $("chessPromo");
    promoEl.innerHTML = ui.pending
      ? '<div class="promo-bar">Promote to: ' + ["Q", "R", "B", "N"].map((p) =>
          '<button type="button" class="btn" data-promo="' + p + '">' + GLYPH[p] + " " + { Q: "Queen", R: "Rook", B: "Bishop", N: "Knight" }[p] + "</button>").join("") + "</div>"
      : "";
    // move list
    const movesEl = $("chessMoves");
    movesEl.innerHTML = ui.history.map((h, i) =>
      "<li><span class=\"muted\">" + (Math.floor(i / 2) + 1) + (i % 2 === 0 ? "." : "\u2026") + "</span> " + h.label + "</li>").join("");
    movesEl.scrollTop = movesEl.scrollHeight;
  }
  function newGame() {
    ui.game = ChessEngine.initialState();
    ui.history = []; ui.last = null; ui.selected = null; ui.legal = []; ui.pending = null; ui.thinking = false; ui.renderKey = "";
    ui.mode = $("chessMode").value;
    ui.difficulty = Number($("chessDifficulty").value) || 2;
    ui.playerColor = $("chessSide").value;
    renderChess();
    if (ui.mode === "ai" && ui.playerColor === "b") {
      ui.thinking = true; renderChess();
      setTimeout(() => {
        const m = ChessEngine.bestMove(ui.game, ui.difficulty);
        ui.thinking = false;
        if (m) {
          const before = ui.game;
          ui.game = ChessEngine.apply(before, m);
          pushHistory(m, before);
          ui.last = { from: [m.fr, m.fc], to: [m.tr, m.tc] };
        }
        renderChess();
      }, 180);
    }
  }
  function undo() {
    if (ui.thinking || !ui.history.length) return;
    ui.pending = null;
    let popped = 0;
    while (ui.history.length) {
      const h = ui.history.pop();
      ui.game = h.stateBefore;
      popped++;
      if (ui.mode !== "ai" || ui.game.turn === ui.playerColor) break;
    }
    const lastH = ui.history[ui.history.length - 1];
    ui.last = lastH ? { from: [lastH.move.fr, lastH.move.fc], to: [lastH.move.tr, lastH.move.tc] } : null;
    ui.selected = null; ui.legal = []; ui.renderKey = "";
    renderChess();
  }
  document.addEventListener("click", (e) => {
    const sq = e.target.closest("#chessBoard .sq");
    if (sq) { onSquare(Number(sq.dataset.r), Number(sq.dataset.c)); return; }
    const promo = e.target.closest("[data-promo]");
    if (promo && ui.pending) {
      const m = Object.assign({}, ui.pending, { promo: promo.dataset.promo });
      ui.pending = null;
      doMove(m);
    }
  });
  document.addEventListener("change", (e) => {
    if (e.target.closest("#chessMode, #chessDifficulty, #chessSide")) newGame();
  });
  document.addEventListener("click", (e) => {
    if (e.target.closest("#chessNew")) newGame();
    if (e.target.closest("#chessUndo")) undo();
  });
  window.renderChess = renderChess;
  renderChess();
}
