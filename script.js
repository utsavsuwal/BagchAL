const Game = {
  /* ================= CONFIG ================= */
  config: {
    maxHistory: 10,
    symbols: { goat: "🐐", tiger: "🐯" },
    adj: [
      [1,5,6],[0,2,6,7],[1,3,7,8],[2,4,8,9],[3,9],
      [0,6,10,11],[0,1,5,7,11,12],[1,2,6,8,12,13],[2,3,7,9,13,14],[3,4,8,14],
      [5,11,15,16],[5,6,10,12,16,17],[6,7,11,13,17,18],[7,8,12,14,18,19],[8,9,13,19],
      [10,16,20,21],[10,11,15,17,21,22],[11,12,16,18,22,23],[12,13,17,19,23,24],[13,14,18,24],
      [15,21],[15,16,20,22],[16,17,21,23],[17,18,22,24],[18,19,23]
    ]
  },

  /* ================= STATE ================= */
  state: {
    cells: Array(25).fill(null),
    turn: "goat",
    goatsLeft: 20,
    goatsCaptured: 0,
    selectedIndex: null,
    gameOver: false,
    canClick: true,
    history: [],
    mode: "friend" // friend | computer_goat | computer_tiger
  },

  /* ================= INIT ================= */
  init() {
    this.cacheDOM();
    this.createBoard();
    window.addEventListener("resize", () => this.drawLines());
  },

  cacheDOM() {
    this.dom = {
      board: document.getElementById("board"),
      info: document.getElementById("info"),
      svg: document.getElementById("lines")
    };

    this.sfx = {
      goat: document.getElementById("goatMoveSfx"),
      tiger: document.getElementById("tigerMoveSfx"),
      capture: document.getElementById("captureSfx"),
      win: document.getElementById("winSfx")
    };
  },

  /* ================= BOARD ================= */
  createBoard() {
    this.dom.board.innerHTML = "";
    this.state.cells.fill(null);
    [0,4,20,24].forEach(i => this.state.cells[i] = "tiger");

    for (let i = 0; i < 25; i++) {
      const c = document.createElement("div");
      c.className = "cell";
      c.onclick = () => this.handleCellClick(i);
      this.dom.board.appendChild(c);
    }
    this.render();
    this.drawLines();
  },

  /* ================= RENDER ================= */
  render() {
    const domCells = this.dom.board.children;
    this.state.cells.forEach((p, i) => {
      domCells[i].textContent = p ? this.config.symbols[p] : "";
      domCells[i].className = `cell ${p || ""} ${this.state.selectedIndex === i ? "selected" : ""}`;
    });

    if (!this.state.gameOver) {
      this.dom.info.textContent =
        this.state.turn === "goat"
          ? (this.state.goatsLeft > 0 ? `🐐 Place Goats: ${this.state.goatsLeft}` : "🐐 Goat Move")
          : "🐯 Tiger Move";
    }
  },

  /* ================= CLICK ================= */
  handleCellClick(i) {
    if (!this.state.canClick || this.state.gameOver) return;

    const { cells, turn, goatsLeft } = this.state;

    /* Goat placement ONLY */
    if (turn === "goat" && goatsLeft > 0) {
      if (!cells[i]) this.executeMove(null, i, "placeGoat");
      return;
    }

    /* Selection */
    if (cells[i] === turn) {
      this.state.selectedIndex = i;
      this.render();
      return;
    }

    /* Movement */
    if (this.state.selectedIndex !== null) {
      const valid = this.getValidMoves(this.state.selectedIndex);
      const move = valid.find(m => m.to === i);
      if (move) {
        this.executeMove(
          move.from,
          move.to,
          move.capture ? "capture" : "move"
        );
      }
    }
  },

  /* ================= MOVES ================= */
  getValidMoves(from) {
    const type = this.state.cells[from];
    let moves = [];

    this.config.adj[from].forEach(to => {
      if (!this.state.cells[to]) {
        moves.push({ from, to, capture: null });
      } else if (type === "tiger" && this.state.cells[to] === "goat") {
        const j = this.getJumpIndex(from, to);
        if (j !== null && !this.state.cells[j]) {
          moves.push({ from, to: j, capture: to });
        }
      }
    });

    /* Mandatory capture */
    if (type === "tiger") {
      const hasCapture = this.getAllTigerMoves().some(m => m.capture);
      if (hasCapture) moves = moves.filter(m => m.capture);
    }
    return moves;
  },

  getAllTigerMoves() {
    return this.state.cells
      .map((p, i) => p === "tiger" ? i : null)
      .filter(i => i !== null)
      .flatMap(i => this.getValidMoves(i));
  },

  getJumpIndex(a, b) {
    const r1 = Math.floor(a / 5), c1 = a % 5;
    const r2 = Math.floor(b / 5), c2 = b % 5;
    const r = r2 + (r2 - r1), c = c2 + (c2 - c1);
    return (r >= 0 && r < 5 && c >= 0 && c < 5) ? r * 5 + c : null;
  },

  /* ================= EXECUTE ================= */
  executeMove(from, to, type) {
    const s = this.state.cells;

    if (type === "placeGoat") {
      s[to] = "goat";
      this.state.goatsLeft--;
      this.playSound("goat");
    }

    if (type === "move") {
      s[to] = s[from];
      s[from] = null;
      this.playSound(this.state.turn);
    }

    if (type === "capture") {
      const m = this.getValidMoves(from).find(x => x.to === to);
      s[to] = s[from];
      s[from] = null;
      s[m.capture] = null;
      this.state.goatsCaptured++;
      this.playSound("capture");
    }

    this.state.selectedIndex = null;
    this.checkEnd();
    if (!this.state.gameOver) this.nextTurn();
    this.render();
  },

  /* ================= TURN ================= */
  nextTurn() {
    this.state.turn = this.state.turn === "goat" ? "tiger" : "goat";
  },

  /* ================= END ================= */
  checkEnd() {
    if (this.state.goatsCaptured >= 5) {
      this.end("🐯 Tigers Win");
      return;
    }

    if (this.state.goatsLeft === 0) {
      const movable = this.getAllTigerMoves().length;
      if (!movable) this.end("🐐 Goats Win");
    }

    const state = this.state.cells.join("");
    this.state.history.push(state);
    if (this.state.history.filter(x => x === state).length >= 3) {
      this.end("🤝 Draw");
    }
  },

  end(msg) {
    this.state.gameOver = true;
    this.dom.info.textContent = msg;
    this.playSound("win");
  },

  /* ================= SFX ================= */
  playSound(k) {
    const s = this.sfx[k];
    if (s) { s.currentTime = 0; s.play().catch(()=>{}); }
  },

  /* ================= LINES ================= */
  drawLines() {
    const svg = this.dom.svg;
    const board = this.dom.board;
    svg.innerHTML = "";
    const rect = board.getBoundingClientRect();
    const cells = board.children;

    this.config.adj.forEach((n, i) => {
      const r1 = cells[i].getBoundingClientRect();
      const x1 = r1.left - rect.left + r1.width / 2;
      const y1 = r1.top - rect.top + r1.height / 2;

      n.forEach(j => {
        if (j > i) {
          const r2 = cells[j].getBoundingClientRect();
          const x2 = r2.left - rect.left + r2.width / 2;
          const y2 = r2.top - rect.top + r2.height / 2;
          const l = document.createElementNS("http://www.w3.org/2000/svg", "line");
          l.setAttribute("x1", x1);
          l.setAttribute("y1", y1);
          l.setAttribute("x2", x2);
          l.setAttribute("y2", y2);
          l.setAttribute("stroke", "#a58a53");
          l.setAttribute("stroke-width", "3");
          svg.appendChild(l);
        }
      });
    });
  }
};
