// 教師大乱闘 - クライアント(CPU対戦・完全オフライン)
(function () {
  'use strict';

  // ===== 世界定数 =====
  const WORLD_W = 960, WORLD_H = 540;
  const GROUND_Y = 470;
  const PLAYER_W = 56, PLAYER_H = 110;
  const MOVE_SPEED = 5, GRAVITY = 0.9, JUMP_V = -17;
  const MAX_HP = 100, ATTACK_DMG = 10, KNOCKBACK = 14;
  const ATTACK_RANGE = 78;
  const ATTACK_COOLDOWN = 420, ATTACK_DURATION = 320;
  const ATTACK_ACTIVE_START = 90, ATTACK_ACTIVE_END = 220;
  const HURT_DURATION = 260, INVINCIBLE_TIME = 500;

  const CHAR_NAMES = { ishii: '石井先生', ooi: '大井先生', fujitani: '藤谷先生' };
  const CHAR_LIST = ['ishii', 'ooi', 'fujitani'];

  // 難易度ごとのCPU調整(移動速度など性能は同じ、判断だけ変える)
  const DIFF = {
    easy:   { atkGapMin: 900, atkGapMax: 1600, approachGap: 92, jumpChance: 0.05, idleChance: 0.45, label: 'よわい' },
    normal: { atkGapMin: 500, atkGapMax: 1000, approachGap: 90, jumpChance: 0.12, idleChance: 0.15, label: 'ふつう' },
    hard:   { atkGapMin: 260, atkGapMax: 560,  approachGap: 96, jumpChance: 0.22, idleChance: 0.03, label: 'つよい' },
  };

  // ===== DOM =====
  const $ = (id) => document.getElementById(id);
  const screens = { title: $('screen-title'), game: $('screen-game') };
  function show(name) {
    Object.values(screens).forEach((s) => s.classList.remove('active'));
    screens[name].classList.add('active');
  }

  // ===== スマホのズーム/拡大鏡を無効化(iOS Safari / Android Chrome 両対応) =====
  (function preventZoom() {
    // iOS Safari のピンチズーム(gesture系イベント)
    ['gesturestart', 'gesturechange', 'gestureend'].forEach((ev) => {
      document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
    });
    // 2本指ピンチ、およびゲーム中の1本指スワイプを無効化(タイトルの縦スクロールは残す)
    document.addEventListener('touchmove', (e) => {
      if (e.touches.length > 1 || screens.game.classList.contains('active')) {
        e.preventDefault();
      }
    }, { passive: false });
    // ダブルタップズーム防止(300ms以内の2度目のタップ。ボタン操作は邪魔しない)
    let lastTouchEnd = 0;
    document.addEventListener('touchend', (e) => {
      const now = Date.now();
      if (now - lastTouchEnd <= 300 && !e.target.closest('button, input')) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    }, { passive: false });
    // 操作ボタンは touchstart でデフォルト動作(選択・ズーム・コールアウト)を止める
    document.querySelectorAll('.tbtn').forEach((el) => {
      el.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
    });
  })();

  // ===== 選択状態 =====
  let myChar = 'ishii';
  let foeChar = 'random';
  let difficulty = 'normal';

  // 描画用ワールド
  let world = { players: {}, phase: 'waiting', countdownEnd: 0, winner: null };
  let animState = { 0: { action: '', since: 0 }, 1: { action: '', since: 0 } };
  let hitFx = [];
  let sim = null;

  const input = { left: false, right: false };

  // ===== キャラ選択(自分) =====
  document.querySelectorAll('#charSelectMe .char-card').forEach((card) => {
    card.addEventListener('click', () => {
      document.querySelectorAll('#charSelectMe .char-card').forEach((c) => c.classList.remove('selected'));
      card.classList.add('selected');
      myChar = card.dataset.char;
    });
  });
  // 相手選択
  document.querySelectorAll('#charSelectFoe .char-card').forEach((card) => {
    card.addEventListener('click', () => {
      document.querySelectorAll('#charSelectFoe .char-card').forEach((c) => c.classList.remove('selected'));
      card.classList.add('selected');
      foeChar = card.dataset.char;
    });
  });
  // 難易度
  document.querySelectorAll('#diffSelect .diff-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#diffSelect .diff-btn').forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
      difficulty = btn.dataset.diff;
    });
  });
  // 初期選択
  document.querySelector('#charSelectMe .char-card[data-char="ishii"]').classList.add('selected');
  document.querySelector('#charSelectFoe .char-card[data-char="random"]').classList.add('selected');
  document.querySelector('#diffSelect .diff-btn[data-diff="normal"]').classList.add('selected');
  // サムネ描画
  document.querySelectorAll('.char-thumb').forEach((cv) => Sprites.drawThumb(cv, cv.dataset.char));

  // ===== たたかう =====
  $('btnFight').addEventListener('click', startMatch);
  function startMatch() {
    let foe = foeChar;
    if (foe === 'random') foe = CHAR_LIST[Math.floor(Math.random() * CHAR_LIST.length)];
    sim = createSim(myChar, foe, DIFF[difficulty]);
    world = sim.world;
    show('game');
    $('resultOverlay').classList.add('hidden');
    resizeCanvas();
  }

  // ===== 結果 =====
  function showResult(winner) {
    const nm = winner ? (CHAR_NAMES[winner.character] || '') : '';
    const iWon = winner && winner.slot === 0;
    $('winText').textContent = nm + 'の勝ち！' + (iWon ? ' 🎉' : ' …');
    $('resultOverlay').classList.remove('hidden');
  }
  $('btnRematch').addEventListener('click', () => {
    sim.reset();
    $('resultOverlay').classList.add('hidden');
  });
  $('btnToTitle').addEventListener('click', backToTitle);
  function backToTitle() {
    sim = null;
    world = { players: {}, phase: 'waiting', winner: null };
    $('resultOverlay').classList.add('hidden');
    show('title');
  }

  // ===== 入力(タッチ / キーボード) =====
  function bindHold(el, onDown, onUp) {
    const down = (e) => { e.preventDefault(); el.classList.add('pressed'); onDown(); };
    const up = (e) => { if (e) e.preventDefault(); el.classList.remove('pressed'); onUp && onUp(); };
    el.addEventListener('pointerdown', (e) => { try { el.setPointerCapture(e.pointerId); } catch (_) {} down(e); });
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
  }
  function bindTap(el, onDown) {
    el.addEventListener('pointerdown', (e) => {
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      e.preventDefault(); el.classList.add('pressed'); onDown();
    });
    const up = (e) => { if (e) e.preventDefault(); el.classList.remove('pressed'); };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }
  function setInput() { if (sim) sim.setInput(input.left, input.right); }

  bindHold($('btnLeft'), () => { input.left = true; setInput(); }, () => { input.left = false; setInput(); });
  bindHold($('btnRight'), () => { input.right = true; setInput(); }, () => { input.right = false; setInput(); });
  bindTap($('btnJump'), () => sim && sim.jump());
  bindTap($('btnAttack'), () => sim && sim.attack());

  // キーボード(PC動作確認): ←→移動 / ↑orZジャンプ / XorSpace攻撃
  const keyState = {};
  window.addEventListener('keydown', (e) => {
    if (keyState[e.code]) return;
    keyState[e.code] = true;
    if (e.code === 'ArrowLeft') { input.left = true; setInput(); }
    else if (e.code === 'ArrowRight') { input.right = true; setInput(); }
    else if (e.code === 'ArrowUp' || e.code === 'KeyZ') { sim && sim.jump(); }
    else if (e.code === 'KeyX' || e.code === 'Space') { sim && sim.attack(); }
  });
  window.addEventListener('keyup', (e) => {
    keyState[e.code] = false;
    if (e.code === 'ArrowLeft') { input.left = false; setInput(); }
    else if (e.code === 'ArrowRight') { input.right = false; setInput(); }
  });

  // ===== Canvas / 描画 =====
  const canvas = $('gameCanvas');
  const ctx = canvas.getContext('2d');
  let dpr = 1, viewScale = 1, offX = 0, offY = 0, cw = 0, ch = 0;

  function resizeCanvas() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cw = window.innerWidth; ch = window.innerHeight;
    canvas.width = Math.floor(cw * dpr);
    canvas.height = Math.floor(ch * dpr);
    viewScale = Math.min(cw / WORLD_W, ch / WORLD_H);
    offX = (cw - WORLD_W * viewScale) / 2;
    offY = (ch - WORLD_H * viewScale) / 2;
    checkOrientation();
  }
  window.addEventListener('resize', resizeCanvas);
  window.addEventListener('orientationchange', () => setTimeout(resizeCanvas, 200));

  function checkOrientation() {
    const portrait = window.innerHeight > window.innerWidth;
    const hint = $('rotateHint');
    if (portrait && screens.game.classList.contains('active')) hint.classList.remove('hidden');
    else hint.classList.add('hidden');
  }

  function spawnHit(x, y) { hitFx.push({ x, y, t: 0 }); }

  function drawStage() {
    ctx.fillStyle = '#cdb58a'; ctx.fillRect(0, 0, WORLD_W, GROUND_Y);
    ctx.fillStyle = '#c0a87c'; ctx.fillRect(0, 0, WORLD_W, 40);
    for (let i = 0; i < 2; i++) {
      const wx = 40 + i * 130;
      ctx.fillStyle = '#5a4a34'; ctx.fillRect(wx - 6, 70, 118, 150);
      ctx.fillStyle = '#aee3ff'; ctx.fillRect(wx, 76, 106, 138);
      ctx.fillStyle = '#d7f2ff'; ctx.fillRect(wx, 76, 106, 40);
      ctx.fillStyle = '#5a4a34';
      ctx.fillRect(wx + 50, 76, 6, 138);
      ctx.fillRect(wx, 140, 106, 6);
    }
    ctx.fillStyle = '#5a3d22'; ctx.fillRect(430, 56, 420, 170);
    ctx.fillStyle = '#20402c'; ctx.fillRect(440, 64, 400, 150);
    ctx.fillStyle = 'rgba(235,245,235,.85)';
    ctx.font = 'bold 34px "Hiragino Kaku Gothic ProN", sans-serif';
    ctx.fillText('学級崩壊', 470, 130);
    ctx.font = '20px sans-serif';
    ctx.fillText('本日の議題：先生 vs 先生', 470, 175);
    ctx.fillStyle = '#4a3018'; ctx.fillRect(440, 214, 400, 8);
    ctx.fillStyle = '#f0f0f0'; ctx.fillRect(700, 216, 26, 4);
    ctx.fillStyle = '#8a6a44'; ctx.fillRect(560, 300, 150, 70);
    ctx.fillStyle = '#75583a'; ctx.fillRect(560, 300, 150, 12);
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 5; col++) {
        const dx = 70 + col * 165, dy = 300 + row * 70;
        ctx.fillStyle = '#c99a5b'; ctx.fillRect(dx, dy, 60, 10);
        ctx.fillStyle = '#8a6a44'; ctx.fillRect(dx + 4, dy + 10, 6, 26); ctx.fillRect(dx + 50, dy + 10, 6, 26);
      }
    }
    ctx.fillStyle = '#9c6b3f'; ctx.fillRect(0, GROUND_Y, WORLD_W, WORLD_H - GROUND_Y);
    ctx.fillStyle = '#8a5d35';
    for (let x = 0; x < WORLD_W; x += 64) ctx.fillRect(x, GROUND_Y, 3, WORLD_H - GROUND_Y);
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(0, GROUND_Y, WORLD_W, 5);
  }

  function drawPlayers(now) {
    for (const s of [0, 1]) {
      const p = world.players[s];
      if (!p) continue;
      const st = animState[s];
      if (st.action !== p.action) { st.action = p.action; st.since = now; }
      const elapsed = now - st.since;
      let phase = 0;
      if (p.action === 'walk') phase = (now % 460) / 460;
      else if (p.action === 'idle') phase = (now % 1600) / 1600;
      const blink = p.invincible && (Math.floor(now / 80) % 2 === 0);

      ctx.fillStyle = 'rgba(0,0,0,.25)';
      ctx.beginPath();
      ctx.ellipse(p.x, GROUND_Y + 2, PLAYER_W * 0.5, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      Sprites.drawTeacher(ctx, {
        char: p.character, cx: p.x, feetY: p.y, facing: p.facing,
        action: p.action, phase, attackTimer: elapsed, blink,
      });

      // 自分(slot0)の頭上マーカー / CPUには"CPU"表示
      if (s === 0) {
        ctx.fillStyle = '#ffcc44';
        ctx.beginPath();
        const mx = p.x, my = p.y - PLAYER_H - 14 + Math.sin(now / 250) * 3;
        ctx.moveTo(mx - 8, my); ctx.lineTo(mx + 8, my); ctx.lineTo(mx, my + 10);
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255,90,90,.9)';
        ctx.font = 'bold 15px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('CPU', p.x, p.y - PLAYER_H - 8);
        ctx.textAlign = 'left';
      }
    }
  }

  function drawHitFx() {
    for (const fx of hitFx) {
      const a = 1 - fx.t / 300;
      if (a <= 0) continue;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 4;
      const r = 10 + fx.t / 300 * 26;
      for (let i = 0; i < 6; i++) {
        const ang = (Math.PI * 2 / 6) * i + fx.t / 100;
        ctx.beginPath();
        ctx.moveTo(fx.x + Math.cos(ang) * r * 0.4, fx.y + Math.sin(ang) * r * 0.4);
        ctx.lineTo(fx.x + Math.cos(ang) * r, fx.y + Math.sin(ang) * r);
        ctx.stroke();
      }
      ctx.fillStyle = '#ffcc44';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText('!', fx.x - 5, fx.y - 30);
      ctx.restore();
    }
  }

  function updateHUD() {
    const p0 = world.players[0], p1 = world.players[1];
    $('hpName0').textContent = p0 ? CHAR_NAMES[p0.character] + '（あなた）' : '-';
    $('hpName1').textContent = p1 ? CHAR_NAMES[p1.character] + '（CPU）' : '-';
    $('hpFill0').style.width = (p0 ? p0.hp : 0) + '%';
    $('hpFill1').style.width = (p1 ? p1.hp : 0) + '%';
    [['hpFill0', p0], ['hpFill1', p1]].forEach(([id, p]) => {
      const el = $(id);
      if (!p) return;
      el.style.background = p.hp <= 30
        ? 'linear-gradient(180deg,#ff8a8a,#e23b3b)'
        : p.hp <= 60 ? 'linear-gradient(180deg,#ffd76d,#f2a93b)'
        : 'linear-gradient(180deg,#6dff8f,#21c94e)';
    });
    const cm = $('centerMsg');
    if (world.phase === 'countdown') {
      const remain = Math.ceil((world.countdownEnd - performance.now()) / 1000);
      cm.textContent = remain > 0 ? String(remain) : 'START!';
    } else {
      cm.textContent = '';
    }
  }

  // ===== メインループ =====
  let lastT = performance.now();
  function loop(now) {
    const dt = Math.min(50, now - lastT);
    lastT = now;

    if (sim) {
      sim.step(dt, now);
      hitFx.forEach((fx) => (fx.t += dt));
      hitFx = hitFx.filter((fx) => fx.t < 300);
      sim.drainHits().forEach((h) => spawnHit(h.x, h.y));
      if (sim.world.phase === 'over' && $('resultOverlay').classList.contains('hidden')) {
        showResult(sim.world.winner);
      }
    }

    if (screens.game.classList.contains('active')) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(viewScale * dpr, 0, 0, viewScale * dpr, offX * dpr, offY * dpr);
      drawStage();
      drawPlayers(now);
      drawHitFx();
      updateHUD();
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  // ===== シミュレーション(プレイヤー vs CPU) =====
  function createSim(playerChar, aiChar, diff) {
    function mk(slot, character) {
      return {
        slot, character,
        x: slot === 0 ? WORLD_W * 0.3 : WORLD_W * 0.7, y: GROUND_Y,
        vx: 0, vy: 0, facing: slot === 0 ? 1 : -1, onGround: true, hp: MAX_HP,
        action: 'idle', actionTimer: 0, attackCooldown: 0, invincible: 0,
        attackHasHit: false, input: { left: false, right: false }, qJump: false, qAtk: false,
      };
    }
    const P = [mk(0, playerChar), mk(1, aiChar)];
    const w = {
      players: { 0: viewOf(P[0]), 1: viewOf(P[1]) },
      phase: 'countdown', countdownEnd: performance.now() + 3000, winner: null,
    };
    let hits = [];
    let aiTimer = 400;

    function viewOf(p) {
      return {
        slot: p.slot, character: p.character, x: p.x, y: p.y, facing: p.facing,
        action: p.action, hp: p.hp, invincible: p.invincible > 0,
      };
    }
    function sync() {
      P.forEach((p) => {
        const v = w.players[p.slot];
        v.x = p.x; v.y = p.y; v.facing = p.facing; v.action = p.action;
        v.hp = p.hp; v.invincible = p.invincible > 0;
      });
    }
    function box(p) { return { left: p.x - PLAYER_W / 2, right: p.x + PLAYER_W / 2, top: p.y - PLAYER_H, bottom: p.y }; }
    function atkBox(p) {
      const air = p.action === 'air_attack';
      const cx = p.facing === 1 ? p.x + PLAYER_W / 2 - 8 : p.x - PLAYER_W / 2 + 8 - ATTACK_RANGE;
      const t = air ? p.y - PLAYER_H + 40 : p.y - PLAYER_H + 20;
      const b = air ? p.y - 10 : p.y - 25;
      return { left: cx, right: cx + ATTACK_RANGE, top: t, bottom: b };
    }
    function ov(a, b) { return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top; }

    function stepPlayer(p, dt) {
      if (p.attackCooldown > 0) p.attackCooldown = Math.max(0, p.attackCooldown - dt);
      if (p.invincible > 0) p.invincible = Math.max(0, p.invincible - dt);
      p.actionTimer += dt;
      const busy = p.action === 'attack' || p.action === 'air_attack' || p.action === 'hurt';
      let moving = false;
      const canMove = p.action !== 'hurt' && p.action !== 'attack';
      if (canMove) {
        if (p.input.left && !p.input.right) { p.vx = -MOVE_SPEED; p.facing = -1; moving = true; }
        else if (p.input.right && !p.input.left) { p.vx = MOVE_SPEED; p.facing = 1; moving = true; }
        else if (p.onGround) p.vx = 0;
      }
      if (p.qJump && p.onGround && p.action !== 'attack' && p.action !== 'hurt') { p.vy = JUMP_V; p.onGround = false; }
      p.qJump = false;
      if (p.qAtk && p.attackCooldown <= 0 && !busy) {
        p.action = p.onGround ? 'attack' : 'air_attack';
        p.actionTimer = 0; p.attackCooldown = ATTACK_COOLDOWN; p.attackHasHit = false;
        if (p.onGround) p.vx = 0;
      }
      p.qAtk = false;
      p.vy += GRAVITY; p.x += p.vx; p.y += p.vy;
      if (p.onGround && p.action === 'hurt') p.vx *= 0.85;
      if (p.y >= GROUND_Y) { p.y = GROUND_Y; p.vy = 0; p.onGround = true; }
      const half = PLAYER_W / 2;
      if (p.x < half) { p.x = half; p.vx = 0; }
      if (p.x > WORLD_W - half) { p.x = WORLD_W - half; p.vx = 0; }
      if (p.action === 'attack' || p.action === 'air_attack') {
        if (p.actionTimer >= ATTACK_DURATION) { p.action = p.onGround ? 'idle' : 'jump'; p.actionTimer = 0; }
      } else if (p.action === 'hurt') {
        if (p.actionTimer >= HURT_DURATION) { p.action = p.onGround ? 'idle' : 'jump'; p.actionTimer = 0; }
      } else {
        p.action = !p.onGround ? 'jump' : moving ? 'walk' : 'idle';
      }
    }

    function aiThink(dt) {
      const me = P[1], foe = P[0];
      me.input.left = me.input.right = false;
      const dist = foe.x - me.x;
      const adist = Math.abs(dist);
      me.facing = dist >= 0 ? 1 : -1;
      if (adist > diff.approachGap) { if (dist > 0) me.input.right = true; else me.input.left = true; }
      aiTimer -= dt;
      if (aiTimer <= 0) {
        if (adist < diff.approachGap + 8 && me.attackCooldown <= 0) {
          me.qAtk = true;
          aiTimer = diff.atkGapMin + Math.random() * (diff.atkGapMax - diff.atkGapMin);
        } else if (Math.random() < diff.jumpChance && me.onGround) {
          me.qJump = true; aiTimer = 700;
        } else if (Math.random() < diff.idleChance) {
          aiTimer = 300 + Math.random() * 400; // ちょっと様子見(隙)
        } else {
          aiTimer = 200;
        }
      }
    }

    function step(dt, now) {
      if (w.phase === 'countdown') {
        if ((now || performance.now()) >= w.countdownEnd) w.phase = 'playing';
        sync(); return;
      }
      if (w.phase !== 'playing') { sync(); return; }
      aiThink(dt);
      P.forEach((p) => stepPlayer(p, dt));
      for (let i = 0; i < 2; i++) {
        const atk = P[i], def = P[1 - i];
        const active = (atk.action === 'attack' || atk.action === 'air_attack') &&
          atk.actionTimer >= ATTACK_ACTIVE_START && atk.actionTimer <= ATTACK_ACTIVE_END && !atk.attackHasHit;
        if (!active || def.invincible > 0) continue;
        if (ov(atkBox(atk), box(def))) {
          atk.attackHasHit = true;
          def.hp = Math.max(0, def.hp - ATTACK_DMG);
          def.invincible = INVINCIBLE_TIME; def.action = 'hurt'; def.actionTimer = 0;
          def.vx = atk.facing * KNOCKBACK; def.vy = -6; def.onGround = false;
          hits.push({ x: def.x, y: def.y - PLAYER_H / 2 });
          if (def.hp <= 0) { w.phase = 'over'; w.winner = { slot: atk.slot, character: atk.character }; }
        }
      }
      sync();
    }

    return {
      world: w,
      step,
      setInput(l, r) { P[0].input.left = l; P[0].input.right = r; },
      jump() { P[0].qJump = true; },
      attack() { P[0].qAtk = true; },
      drainHits() { const h = hits; hits = []; return h; },
      reset() {
        P.forEach((p, i) => {
          p.x = i === 0 ? WORLD_W * 0.3 : WORLD_W * 0.7; p.y = GROUND_Y; p.vx = 0; p.vy = 0;
          p.facing = i === 0 ? 1 : -1; p.onGround = true; p.hp = MAX_HP; p.action = 'idle';
          p.actionTimer = 0; p.attackCooldown = 0; p.invincible = 0; p.attackHasHit = false;
          p.input = { left: false, right: false }; p.qJump = false; p.qAtk = false;
        });
        aiTimer = 400;
        w.phase = 'countdown'; w.countdownEnd = performance.now() + 3000; w.winner = null;
        sync();
      },
    };
  }

  resizeCanvas();
})();
