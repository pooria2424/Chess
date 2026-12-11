function createChessEngine(seedState = null) {
      const clonePiece = (piece) => piece ? { type: piece.type, color: piece.color, hasMoved: !!piece.hasMoved } : null;
      const cloneBoard = (source) => source.map((row) => row.map(clonePiece));
      const opposite = (color) => color === 'w' ? 'b' : 'w';
      const inside = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
      const makeInitialBoard = () => {
        const out = Array.from({ length: 8 }, () => Array(8).fill(null));
        const back = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
        for (let c = 0; c < 8; c += 1) {
          out[0][c] = { type: back[c], color: 'b', hasMoved: false };
          out[1][c] = { type: 'p', color: 'b', hasMoved: false };
          out[6][c] = { type: 'p', color: 'w', hasMoved: false };
          out[7][c] = { type: back[c], color: 'w', hasMoved: false };
        }
        return out;
      };

      let board = seedState && seedState.board ? cloneBoard(seedState.board) : makeInitialBoard();
      let turn = seedState && seedState.turn ? seedState.turn : 'w';
      let enPassant = seedState && seedState.enPassant ? { r: seedState.enPassant.r, c: seedState.enPassant.c } : null;
      let halfmove = seedState && Number.isFinite(seedState.halfmove) ? seedState.halfmove : 0;
      let fullmove = seedState && Number.isFinite(seedState.fullmove) ? seedState.fullmove : 1;
      let repetitions = new Map(seedState && Array.isArray(seedState.repetitions) ? seedState.repetitions : []);

      function castlingRights() {
        let rights = '';
        const whiteKing = board[7][4];
        const blackKing = board[0][4];
        if (whiteKing && whiteKing.type === 'k' && whiteKing.color === 'w' && !whiteKing.hasMoved) {
          const rookK = board[7][7];
          const rookQ = board[7][0];
          if (rookK && rookK.type === 'r' && rookK.color === 'w' && !rookK.hasMoved) rights += 'K';
          if (rookQ && rookQ.type === 'r' && rookQ.color === 'w' && !rookQ.hasMoved) rights += 'Q';
        }
        if (blackKing && blackKing.type === 'k' && blackKing.color === 'b' && !blackKing.hasMoved) {
          const rookK = board[0][7];
          const rookQ = board[0][0];
          if (rookK && rookK.type === 'r' && rookK.color === 'b' && !rookK.hasMoved) rights += 'k';
          if (rookQ && rookQ.type === 'r' && rookQ.color === 'b' && !rookQ.hasMoved) rights += 'q';
        }
        return rights || '-';
      }

      function positionKey() {
        let text = '';
        for (let r = 0; r < 8; r += 1) {
          for (let c = 0; c < 8; c += 1) {
            const piece = board[r][c];
            if (!piece) text += '.';
            else text += piece.color === 'w' ? piece.type.toUpperCase() : piece.type;
          }
        }
        const ep = enPassant ? `${enPassant.r}${enPassant.c}` : '-';
        return `${text}|${turn}|${castlingRights()}|${ep}`;
      }

      function findKing(color, targetBoard = board) {
        for (let r = 0; r < 8; r += 1) {
          for (let c = 0; c < 8; c += 1) {
            const piece = targetBoard[r][c];
            if (piece && piece.type === 'k' && piece.color === color) return { r, c };
          }
        }
        return null;
      }

      function squareAttacked(r, c, byColor, targetBoard = board) {
        const pawnDirection = byColor === 'w' ? -1 : 1;
        const pawnSourceRow = r - pawnDirection;
        for (const dc of [-1, 1]) {
          const sourceCol = c + dc;
          if (!inside(pawnSourceRow, sourceCol)) continue;
          const piece = targetBoard[pawnSourceRow][sourceCol];
          if (piece && piece.color === byColor && piece.type === 'p') return true;
        }

        const knightSteps = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
        for (const [dr, dc] of knightSteps) {
          const rr = r + dr;
          const cc = c + dc;
          if (!inside(rr, cc)) continue;
          const piece = targetBoard[rr][cc];
          if (piece && piece.color === byColor && piece.type === 'n') return true;
        }

        for (let dr = -1; dr <= 1; dr += 1) {
          for (let dc = -1; dc <= 1; dc += 1) {
            if (!dr && !dc) continue;
            const rr = r + dr;
            const cc = c + dc;
            if (!inside(rr, cc)) continue;
            const piece = targetBoard[rr][cc];
            if (piece && piece.color === byColor && piece.type === 'k') return true;
          }
        }

        const rays = [
          [-1, 0, ['r', 'q']], [1, 0, ['r', 'q']], [0, -1, ['r', 'q']], [0, 1, ['r', 'q']],
          [-1, -1, ['b', 'q']], [-1, 1, ['b', 'q']], [1, -1, ['b', 'q']], [1, 1, ['b', 'q']]
        ];
        for (const [dr, dc, types] of rays) {
          let rr = r + dr;
          let cc = c + dc;
          while (inside(rr, cc)) {
            const piece = targetBoard[rr][cc];
            if (piece) {
              if (piece.color === byColor && types.includes(piece.type)) return true;
              break;
            }
            rr += dr;
            cc += dc;
          }
        }
        return false;
      }

      function isInCheck(color, targetBoard = board) {
        const king = findKing(color, targetBoard);
        return !king || squareAttacked(king.r, king.c, opposite(color), targetBoard);
      }

      function pseudoMovesFrom(r, c, targetBoard = board, epTarget = enPassant) {
        const piece = targetBoard[r][c];
        if (!piece) return [];
        const moves = [];
        const color = piece.color;
        const enemy = opposite(color);
        const add = (toR, toC, extra = {}) => {
          if (!inside(toR, toC)) return;
          const occupant = targetBoard[toR][toC];
          if (occupant && (occupant.color === color || occupant.type === 'k')) return;
          moves.push({ from: { r, c }, to: { r: toR, c: toC }, capture: !!occupant, ...extra });
        };

        if (piece.type === 'p') {
          const dir = color === 'w' ? -1 : 1;
          const startRow = color === 'w' ? 6 : 1;
          const next = r + dir;
          if (inside(next, c) && !targetBoard[next][c]) {
            moves.push({ from: { r, c }, to: { r: next, c }, capture: false });
            const twice = r + dir * 2;
            if (r === startRow && !piece.hasMoved && inside(twice, c) && !targetBoard[twice][c]) {
              moves.push({ from: { r, c }, to: { r: twice, c }, capture: false, doublePawn: true });
            }
          }
          for (const dc of [-1, 1]) {
            const rr = r + dir;
            const cc = c + dc;
            if (!inside(rr, cc)) continue;
            const occupant = targetBoard[rr][cc];
            if (occupant && occupant.color === enemy && occupant.type !== 'k') {
              moves.push({ from: { r, c }, to: { r: rr, c: cc }, capture: true });
            } else if (epTarget && epTarget.r === rr && epTarget.c === cc) {
              const adjacent = targetBoard[r][cc];
              if (adjacent && adjacent.type === 'p' && adjacent.color === enemy) {
                moves.push({ from: { r, c }, to: { r: rr, c: cc }, capture: true, enPassant: true });
              }
            }
          }
        } else if (piece.type === 'n') {
          const steps = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
          for (const [dr, dc] of steps) add(r + dr, c + dc);
        } else if (piece.type === 'b' || piece.type === 'r' || piece.type === 'q') {
          const directions = [];
          if (piece.type !== 'b') directions.push([-1, 0], [1, 0], [0, -1], [0, 1]);
          if (piece.type !== 'r') directions.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
          for (const [dr, dc] of directions) {
            let rr = r + dr;
            let cc = c + dc;
            while (inside(rr, cc)) {
              const occupant = targetBoard[rr][cc];
              if (!occupant) moves.push({ from: { r, c }, to: { r: rr, c: cc }, capture: false });
              else {
                if (occupant.color === enemy && occupant.type !== 'k') moves.push({ from: { r, c }, to: { r: rr, c: cc }, capture: true });
                break;
              }
              rr += dr;
              cc += dc;
            }
          }
        } else if (piece.type === 'k') {
          for (let dr = -1; dr <= 1; dr += 1) {
            for (let dc = -1; dc <= 1; dc += 1) {
              if (dr || dc) add(r + dr, c + dc);
            }
          }
          const homeRow = color === 'w' ? 7 : 0;
          if (r === homeRow && c === 4 && !piece.hasMoved && !isInCheck(color, targetBoard)) {
            const kingRook = targetBoard[homeRow][7];
            if (kingRook && kingRook.type === 'r' && kingRook.color === color && !kingRook.hasMoved &&
                !targetBoard[homeRow][5] && !targetBoard[homeRow][6] &&
                !squareAttacked(homeRow, 5, enemy, targetBoard) && !squareAttacked(homeRow, 6, enemy, targetBoard)) {
              moves.push({ from: { r, c }, to: { r: homeRow, c: 6 }, capture: false, castle: 'king' });
            }
            const queenRook = targetBoard[homeRow][0];
            if (queenRook && queenRook.type === 'r' && queenRook.color === color && !queenRook.hasMoved &&
                !targetBoard[homeRow][1] && !targetBoard[homeRow][2] && !targetBoard[homeRow][3] &&
                !squareAttacked(homeRow, 3, enemy, targetBoard) && !squareAttacked(homeRow, 2, enemy, targetBoard)) {
              moves.push({ from: { r, c }, to: { r: homeRow, c: 2 }, capture: false, castle: 'queen' });
            }
          }
        }
        return moves;
      }

      function applyToBoard(targetBoard, move, promotion = 'q') {
        const from = move.from;
        const to = move.to;
        const piece = targetBoard[from.r][from.c];
        if (!piece) return null;
        const moving = clonePiece(piece);
        targetBoard[from.r][from.c] = null;
        let captured = null;
        let capturedSquare = { r: to.r, c: to.c };
        if (move.enPassant) {
          capturedSquare = { r: from.r, c: to.c };
          captured = targetBoard[capturedSquare.r][capturedSquare.c];
          targetBoard[capturedSquare.r][capturedSquare.c] = null;
        } else {
          captured = targetBoard[to.r][to.c];
        }
        moving.hasMoved = true;
        if (move.castle) {
          const row = from.r;
          const rookFrom = move.castle === 'king' ? 7 : 0;
          const rookTo = move.castle === 'king' ? 5 : 3;
          const rook = targetBoard[row][rookFrom];
          if (rook) {
            targetBoard[row][rookFrom] = null;
            targetBoard[row][rookTo] = { ...rook, hasMoved: true };
          }
        }
        if (moving.type === 'p' && (to.r === 0 || to.r === 7)) moving.type = promotion || 'q';
        targetBoard[to.r][to.c] = moving;
        return { moving, captured, capturedSquare };
      }

      function legalMoves(color = turn, expandPromotions = true) {
        const legal = [];
        const epTarget = color === turn ? enPassant : null;
        for (let r = 0; r < 8; r += 1) {
          for (let c = 0; c < 8; c += 1) {
            const piece = board[r][c];
            if (!piece || piece.color !== color) continue;
            const candidates = pseudoMovesFrom(r, c, board, epTarget);
            for (const move of candidates) {
              const testBoard = cloneBoard(board);
              applyToBoard(testBoard, move, 'q');
              if (isInCheck(color, testBoard)) continue;
              const promotes = piece.type === 'p' && (move.to.r === 0 || move.to.r === 7);
              if (promotes && expandPromotions) {
                for (const promotion of ['q', 'r', 'b', 'n']) legal.push({ ...move, promotion });
              } else if (promotes) {
                legal.push({ ...move, promotionRequired: true });
              } else {
                legal.push(move);
              }
            }
          }
        }
        return legal;
      }

      function moveMatches(candidate, requested, promotionChoice) {
        if (!candidate || !requested || !candidate.from || !candidate.to || !requested.from || !requested.to) return false;
        if (candidate.from.r !== requested.from.r || candidate.from.c !== requested.from.c ||
            candidate.to.r !== requested.to.r || candidate.to.c !== requested.to.c) return false;
        const expectedPromotion = promotionChoice || requested.promotion;
        return !candidate.promotion || !expectedPromotion || candidate.promotion === expectedPromotion;
      }

      function makeMove(requestedMove, promotionChoice = null, trusted = false) {
        let chosen = requestedMove;
        if (!trusted) {
          const candidates = legalMoves(turn, true);
          chosen = candidates.find((candidate) => moveMatches(candidate, requestedMove, promotionChoice));
          if (!chosen) return null;
        }
        const from = { r: chosen.from.r, c: chosen.from.c };
        const to = { r: chosen.to.r, c: chosen.to.c };
        const movingBefore = clonePiece(board[from.r][from.c]);
        if (!movingBefore) return null;
        const chosenPromotion = promotionChoice || chosen.promotion || 'q';
        const applied = applyToBoard(board, chosen, chosenPromotion);
        if (!applied) return null;
        enPassant = null;
        if (movingBefore.type === 'p' && Math.abs(to.r - from.r) === 2) enPassant = { r: (to.r + from.r) / 2, c: from.c };
        if (movingBefore.type === 'p' || applied.captured) halfmove = 0;
        else halfmove += 1;
        if (turn === 'b') fullmove += 1;
        const movingColor = turn;
        turn = opposite(turn);
        const key = positionKey();
        repetitions.set(key, (repetitions.get(key) || 0) + 1);
        return {
          move: { ...chosen, from, to, promotion: movingBefore.type === 'p' && (to.r === 0 || to.r === 7) ? chosenPromotion : chosen.promotion },
          piece: movingBefore,
          movedPiece: clonePiece(board[to.r][to.c]),
          captured: clonePiece(applied.captured),
          capturedSquare: applied.capturedSquare,
          movingColor
        };
      }

      function insufficientMaterial() {
        const nonKings = [];
        for (let r = 0; r < 8; r += 1) {
          for (let c = 0; c < 8; c += 1) {
            const piece = board[r][c];
            if (piece && piece.type !== 'k') nonKings.push({ ...piece, r, c });
          }
        }
        if (nonKings.length === 0) return true;
        if (nonKings.some((piece) => piece.type === 'p' || piece.type === 'r' || piece.type === 'q')) return false;
        if (nonKings.length === 1 && ['b', 'n'].includes(nonKings[0].type)) return true;
        if (nonKings.every((piece) => piece.type === 'b')) {
          const squareColors = new Set(nonKings.map((piece) => (piece.r + piece.c) % 2));
          return squareColors.size === 1;
        }
        return false;
      }

      function repetitionCount() {
        return repetitions.get(positionKey()) || 0;
      }

      function isDrawByRule() {
        return halfmove >= 100 || repetitionCount() >= 3 || insufficientMaterial();
      }

      function status() {
        const check = isInCheck(turn, board);
        const moves = legalMoves(turn, true);
        if (moves.length === 0) {
          if (check) return { state: 'checkmate', winner: opposite(turn), check: true, legalMoves: 0 };
          return { state: 'stalemate', winner: null, check: false, legalMoves: 0 };
        }
        if (halfmove >= 100) return { state: 'draw', reason: 'Fifty-move rule', winner: null, check, legalMoves: moves.length };
        if (repetitionCount() >= 3) return { state: 'draw', reason: 'Threefold repetition', winner: null, check, legalMoves: moves.length };
        if (insufficientMaterial()) return { state: 'draw', reason: 'Insufficient material', winner: null, check, legalMoves: moves.length };
        return { state: 'playing', winner: null, check, legalMoves: moves.length };
      }

      function exportState() {
        return {
          board: cloneBoard(board), turn, enPassant: enPassant ? { ...enPassant } : null,
          halfmove, fullmove, repetitions: Array.from(repetitions.entries())
        };
      }

      function clone() { return createChessEngine(exportState()); }

      if (!repetitions.size) repetitions.set(positionKey(), 1);

      return {
        get board() { return board; },
        get turn() { return turn; },
        get enPassant() { return enPassant ? { ...enPassant } : null; },
        get halfmove() { return halfmove; },
        get fullmove() { return fullmove; },
        legalMoves,
        legalMovesFrom(r, c, expandPromotions = false) { return legalMoves(turn, expandPromotions).filter((move) => move.from.r === r && move.from.c === c); },
        makeMove,
        isInCheck,
        squareAttacked,
        findKing,
        status,
        positionKey,
        castlingRights,
        insufficientMaterial,
        repetitionCount,
        isDrawByRule,
        exportState,
        clone
      };
    }


// Cloudflare Pages Advanced Mode: dashboard Direct Upload entry point.
// Required Pages D1 binding: CHESS_DB. Static files are served by env.ASSETS.
let schemaReady = false;
let lastCleanup = 0;
const SCHEMA = `CREATE TABLE IF NOT EXISTS rooms (
  code TEXT PRIMARY KEY CHECK(length(code) = 10),
  white_token TEXT NOT NULL,
  black_token TEXT,
  state TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  chat TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  white_seen INTEGER NOT NULL,
  black_seen INTEGER
)`;
async function ensureSchema(db) {
  if (schemaReady) return;
  await db.prepare(SCHEMA).run();
  await db.prepare('CREATE INDEX IF NOT EXISTS rooms_updated_at ON rooms(updated_at)').run();
  schemaReady = true;
}
const json = (body, status=200) => new Response(JSON.stringify(body), {status, headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
const token = () => `${crypto.randomUUID()}${crypto.randomUUID()}`;
function roomCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  let value = 0n;
  for (const byte of bytes) value = (value << 8n) | BigInt(byte);
  return (value % 10000000000n).toString().padStart(10, '0');
}
const readRoom = (db, code) => db.prepare('SELECT * FROM rooms WHERE code = ?').bind(code).first();
const getColor = (room, auth) => auth === room.white_token ? 'w' : auth === room.black_token ? 'b' : null;
const chatItems = (room) => { try { const value = JSON.parse(room.chat || '[]'); return Array.isArray(value) ? value : []; } catch { return []; } };
function snapshot(room, color, now=Date.now()) {
  const otherSeen = color === 'w' ? room.black_seen : room.white_seen;
  return {code:room.code, color, state:JSON.parse(room.state), revision:room.revision, chat:chatItems(room), opponentOnline:!!otherSeen && now-otherSeen <= 5000};
}
async function bodyJson(request) {
  const length = Number(request.headers.get('content-length') || 0);
  if (length > 16384) throw new Error('Request is too large.');
  const value = await request.json();
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid request body.');
  return value;
}
function validSquare(square) { return square && Number.isInteger(square.r) && Number.isInteger(square.c) && square.r>=0 && square.r<8 && square.c>=0 && square.c<8; }
async function api(request, env) {
  if (!env.CHESS_DB) return json({error:'The CHESS_DB D1 binding is not configured.'}, 503);
  const db=env.CHESS_DB, url=new URL(request.url), path=url.pathname, now=Date.now();
  await ensureSchema(db);
  if (now-lastCleanup > 60000) {
    await db.prepare('DELETE FROM rooms WHERE updated_at < ?').bind(now - 12*60*60*1000).run();
    lastCleanup=now;
  }
  if (path === '/api/rooms/create' && request.method === 'POST') {
    const white=token(), engine=createChessEngine(), state=JSON.stringify(engine.exportState());
    for (let attempt=0;attempt<6;attempt++) {
      const code=roomCode();
      try {
        await db.prepare('INSERT INTO rooms (code,white_token,state,revision,chat,created_at,updated_at,white_seen,black_seen) VALUES (?,?,?,0,\'[]\',?,?,?,NULL)')
          .bind(code,white,state,now,now,now).run();
        const room=await readRoom(db,code); return json({...snapshot(room,'w',now),token:white});
      } catch (error) { if (attempt===5) throw error; }
    }
  }
  const match=path.match(/^\/api\/rooms\/(\d{10})\/(join|session|state|move|chat)$/);
  if (!match) return json({error:'Not found.'},404);
  const [,code,action]=match;
  if (action==='join' && request.method==='POST') {
    let data; try { data=await bodyJson(request); } catch(error) { return json({error:error.message},400); }
    const guest=token();
    const result=await db.prepare('UPDATE rooms SET black_token=?,black_seen=?,updated_at=? WHERE code=? AND black_token IS NULL AND updated_at>=?')
      .bind(guest,now,now,code,now-12*60*60*1000).run();
    if (!result.meta?.changes) return json({error:'Room not found, expired, or already full.'},404);
    const room=await readRoom(db,code); return json({...snapshot(room,'b',now),token:guest});
  }
  if (action==='state') {
    if (request.method!=='GET') return json({error:'Method not allowed.'},405);
    const auth=url.searchParams.get('token')||''; let room=await readRoom(db,code); const color=room&&getColor(room,auth);
    if (!color) return json({error:'Room or session not found.'},404);
    const column=color==='w'?'white_seen':'black_seen';
    await db.prepare(`UPDATE rooms SET ${column}=?,updated_at=? WHERE code=?`).bind(now,now,code).run();
    room=await readRoom(db,code); return json(snapshot(room,color,now));
  }
  if (request.method!=='POST') return json({error:'Method not allowed.'},405);
  let data; try { data=await bodyJson(request); } catch(error) { return json({error:error.message},400); }
  let room=await readRoom(db,code); const color=room&&getColor(room,String(data.token||''));
  if (!color) return json({error:'Room or session not found.'},404);
  if (action==='session') return json(snapshot(room,color,now));
  if (action==='chat') {
    const text=typeof data.text==='string'?data.text.trim():'';
    if (!text || text.length>300) return json({error:'Chat text must contain 1–300 characters.'},400);
    const message={id:crypto.randomUUID(),color,text,at:now};
    const result=await db.prepare(`UPDATE rooms SET chat=json_insert(CASE WHEN json_array_length(chat)>=80 THEN json_remove(chat,'$[0]') ELSE chat END,'$[#]',json(?)),updated_at=? WHERE code=? AND ${color==='w'?'white_token':'black_token'}=?`)
      .bind(JSON.stringify(message),now,code,data.token).run();
    if (!result.meta?.changes) return json({error:'Could not store chat message.'},409);
    return json({message});
  }
  if (action==='move') {
    if (!Number.isInteger(data.revision) || !validSquare(data.move?.from) || !validSquare(data.move?.to)) return json({error:'Invalid move request.'},400);
    const failSnapshot=()=>json({...snapshot(room,color,now),error:'The board changed. The latest position has been loaded.'},409);
    if (data.revision!==room.revision) return failSnapshot();
    const engine=createChessEngine(JSON.parse(room.state));
    if (engine.turn!==color || engine.status().state!=='playing') return json({...snapshot(room,color,now),error:'It is not your turn or the game has ended.'},409);
    const promotion=['q','r','b','n'].includes(data.move.promotion)?data.move.promotion:null;
    if (data.move.promotion!==undefined && data.move.promotion!==null && !promotion) return json({error:'Invalid promotion.'},400);
    if (!engine.makeMove(data.move,promotion)) return json({error:'Illegal move.'},400);
    const nextState=JSON.stringify(engine.exportState()), nextRevision=room.revision+1;
    const result=await db.prepare(`UPDATE rooms SET state=?,revision=?,updated_at=? WHERE code=? AND revision=? AND ${color==='w'?'white_token':'black_token'}=?`)
      .bind(nextState,nextRevision,now,code,room.revision,data.token).run();
    if (!result.meta?.changes) { room=await readRoom(db,code); return failSnapshot(); }
    room=await readRoom(db,code); return json(snapshot(room,color,now));
  }
  return json({error:'Not found.'},404);
}
export default {
  async fetch(request, env) {
    const url=new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try { return await api(request,env); }
      catch (error) { console.error('Chess API error:',error); return json({error:'The room service had a temporary error.'},500); }
    }
    return env.ASSETS.fetch(request);
  }
};
