// 教師キャラのドット絵風スプライトを手続き的に描画する
// 世界座標(サーバーと同じスケール)で描く。cx=中心x, feetY=足元y
(function () {
  const CHARS = {
    ishii: {
      name: '石井先生',
      skin: '#f0c39a', skinShade: '#d9a679',
      hair: '#3a2c22', suit: '#6b4a3a', suitShade: '#54382b',
      shirt: '#f5eede', tie: '#8b2f2f',
      build: 1.32,        // 肥満体型 → 横幅広い
      beard: true, glasses: false, weapon: false, bald: true,
    },
    ooi: {
      name: '大井先生',
      skin: '#f3c9a0', skinShade: '#dcab7f',
      hair: '#161616', suit: '#37517a', suitShade: '#2a3f60',
      shirt: '#eef4ff', tie: '#3a6ea5',
      build: 0.98,
      beard: false, glasses: true, weapon: false, bald: false,
    },
    fujitani: {
      name: '藤谷先生',
      skin: '#f1c69c', skinShade: '#d9a878',
      hair: '#211c17', suit: '#356653', suitShade: '#284d3f',
      shirt: '#eef4ee', tie: '#204030',
      build: 0.82,        // 細身
      beard: false, glasses: true, weapon: true, bald: false,
    },
  };

  function r(ctx, x, y, w, h, c) {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  }

  // メイン描画
  // opts: {char, cx, feetY, facing, action, phase(0..1), attackTimer(ms), blink}
  function drawTeacher(ctx, opts) {
    const cfg = CHARS[opts.char] || CHARS.ishii;
    const f = opts.facing >= 0 ? 1 : -1;
    const cx = opts.cx;
    const fy = opts.feetY;
    const b = cfg.build;
    const phase = opts.phase || 0;
    const action = opts.action || 'idle';

    if (opts.blink) ctx.globalAlpha = 0.45;

    // 前方向(顔の向く側)のオフセット
    const px = (dx) => cx + f * dx;

    // ---- ポーズ計算 ----
    let bob = 0, legSwing = 0, lean = 0, armFront = 0, armBack = 0;
    const walkP = Math.sin(phase * Math.PI * 2);
    if (action === 'walk') {
      legSwing = walkP * 8;
      armFront = -walkP * 6;
      armBack = walkP * 6;
      bob = Math.abs(walkP) * -2;
    } else if (action === 'idle') {
      bob = Math.sin(phase * Math.PI * 2) * 1.5;
    } else if (action === 'jump') {
      legSwing = 0; lean = -3;
    } else if (action === 'hurt') {
      lean = 7 * -1; // のけぞり(後ろへ)
    }

    // 攻撃の腕の伸び(0→1→0)
    let atk = 0;
    if (action === 'attack' || action === 'air_attack') {
      const t = Math.min(1, (opts.attackTimer || 0) / 320);
      // 0.2で振りかぶり、0.5で最大、その後戻る
      atk = t < 0.28 ? t / 0.28 * 0.5 : t < 0.6 ? 0.5 + (t - 0.28) / 0.32 * 0.5 : Math.max(0, 1 - (t - 0.6) / 0.4);
    }

    const top = fy - 110; // 頭のてっぺん目安

    // 寸法
    const torsoW = 30 * b;
    const torsoH = 42;
    const torsoY = fy - 74;
    const torsoX = cx - torsoW / 2 + lean * f * 0.3;

    // ---- 後ろ腕 ----
    drawArm(ctx, cfg, px, fy, f, b, false, action, atk, armBack);

    // ---- 脚 ----
    const hipY = torsoY + torsoH - 2;
    const legH = fy - hipY;
    const legW = 10 * b;
    if (action === 'jump' || action === 'air_attack') {
      // 膝を曲げる
      r(ctx, px(-2) - legW, hipY, legW, legH - 8, cfg.suitShade);
      r(ctx, px(2), hipY, legW, legH - 14, cfg.suit);
      // 靴
      r(ctx, px(-2) - legW, fy - 12, legW + 2, 8, '#241a14');
      r(ctx, px(2), fy - 18, legW + 4, 8, '#241a14');
    } else {
      r(ctx, cx - legW - 1 - legSwing * f, hipY, legW, legH, cfg.suitShade);
      r(ctx, cx + 1 + legSwing * f, hipY, legW, legH, cfg.suit);
      // 靴
      r(ctx, cx - legW - 2 - legSwing * f, fy - 7, legW + 3, 7, '#241a14');
      r(ctx, cx + 1 + legSwing * f, fy - 7, legW + 3, 7, '#241a14');
    }

    // ---- 胴(スーツ) ----
    r(ctx, torsoX, torsoY + bob, torsoW, torsoH, cfg.suit);
    // シャツのV
    r(ctx, cx - 5, torsoY + bob, 10, 20, cfg.shirt);
    // ネクタイ
    r(ctx, cx - 2.5, torsoY + bob + 3, 5, 22, cfg.tie);
    // スーツの陰影(前身頃)
    r(ctx, torsoX, torsoY + bob, 5, torsoH, cfg.suitShade);

    // ---- 頭 ----
    const headW = 26, headH = 26;
    const headX = cx - headW / 2 + lean * f * 0.4;
    const headY = torsoY - headH + 4 + bob;
    // 首
    r(ctx, cx - 5, torsoY + bob - 5, 10, 7, cfg.skinShade);
    // 顔
    r(ctx, headX, headY, headW, headH, cfg.skin);
    r(ctx, headX, headY, 4, headH, cfg.skinShade); // 頬の陰

    // 髪
    if (cfg.bald) {
      // 薄毛(サイドと後ろだけ)
      r(ctx, headX - 1, headY + 6, 4, headH - 10, cfg.hair);
      r(ctx, headX + headW - 3, headY + 6, 4, headH - 10, cfg.hair);
      r(ctx, headX + 2, headY + 1, headW - 4, 3, '#e9b98f');
    } else {
      r(ctx, headX - 1, headY - 3, headW + 2, 9, cfg.hair);
      r(ctx, headX - 1, headY - 3, 4, 14, cfg.hair);
      r(ctx, headX + headW - 3, headY - 3, 4, 14, cfg.hair);
    }

    // 目(前方向側に寄せる)
    const eyeY = headY + 11;
    const eFront = px(3) - 1.5;
    const eBack = px(-6) - 1.5;
    if (cfg.glasses) {
      // 眼鏡
      r(ctx, headX + 3, eyeY - 2, headW - 6, 8, '#00000000');
      ctx.strokeStyle = '#222'; ctx.lineWidth = 1.5;
      ctx.strokeRect(px(1) - 1, eyeY - 2, 7, 7);
      ctx.strokeRect(px(-8) - 1, eyeY - 2, 7, 7);
      ctx.beginPath();
      ctx.moveTo(px(-1) - 1, eyeY + 1); ctx.lineTo(px(0), eyeY + 1); ctx.stroke();
      r(ctx, px(1) + 1, eyeY, 3, 3, '#1a1a1a');
      r(ctx, px(-6), eyeY, 3, 3, '#1a1a1a');
    } else {
      r(ctx, eFront, eyeY, 3, 4, '#1a1a1a');
      r(ctx, eBack, eyeY, 3, 4, '#1a1a1a');
      // 眉
      r(ctx, eFront - 1, eyeY - 3, 5, 2, cfg.hair);
      r(ctx, eBack - 1, eyeY - 3, 5, 2, cfg.hair);
    }

    // ひげ(石井先生)
    if (cfg.beard) {
      r(ctx, headX + 3, headY + 18, headW - 6, 6, cfg.hair);       // あご
      r(ctx, px(-6), eyeY + 4, 12, 3, cfg.hair);                    // 口ひげ
      r(ctx, headX + 2, headY + 14, 3, 10, cfg.hair);               // もみあげ
      r(ctx, headX + headW - 5, headY + 14, 3, 10, cfg.hair);
    } else {
      // 口
      r(ctx, px(-3), headY + 20, 6, 1.5, cfg.skinShade);
    }

    // ---- 前腕 + 武器 ----
    drawArm(ctx, cfg, px, fy, f, b, true, action, atk, armFront);

    ctx.globalAlpha = 1;
  }

  // 腕(前=front true)。攻撃時は前腕が伸びる/武器を振る
  function drawArm(ctx, cfg, px, fy, f, b, front, action, atk, swing) {
    const shoulderY = fy - 70;
    const armW = 9 * b;
    const armLen = 24;

    const attacking = (action === 'attack' || action === 'air_attack');

    if (front && attacking) {
      // 前方向へ突き出す腕
      const reach = 10 + atk * 26;
      const ay = shoulderY + 4 - atk * 4;
      r(ctx, px(6), ay, reach, armW, cfg.suit);
      r(ctx, px(6) + reach - 2, ay - 1, 8, armW + 2, cfg.skin); // こぶし

      if (cfg.weapon) {
        // 木刀を振り下ろす(藤谷先生)
        const wx = px(6) + reach + 4;
        const ang = -0.9 + atk * 1.7; // 振り下ろし
        ctx.save();
        ctx.translate(wx, ay + armW / 2);
        ctx.rotate(f * ang);
        r(ctx, 0, -3, 46, 6, '#9b6b3a');
        r(ctx, 0, -3, 46, 2, '#c98f52');
        r(ctx, -4, -4, 8, 8, '#6b4423'); // 柄
        ctx.restore();
      }
    } else if (front && cfg.weapon && !attacking) {
      // 待機中は木刀を前に構える
      const ay = shoulderY + 6;
      r(ctx, px(5), ay, armLen, armW, cfg.suit);
      r(ctx, px(5) + armLen - 2, ay - 1, 7, armW + 2, cfg.skin);
      ctx.save();
      ctx.translate(px(5) + armLen + 3, ay + armW / 2);
      ctx.rotate(f * -0.35);
      r(ctx, 0, -3, 44, 6, '#9b6b3a');
      r(ctx, 0, -3, 44, 2, '#c98f52');
      r(ctx, -4, -4, 8, 8, '#6b4423');
      ctx.restore();
    } else {
      // 通常の腕(体側に下ろす)
      const dir = front ? 6 : -6;
      const ax = px(dir) + (front ? 0 : -armW);
      r(ctx, ax, shoulderY + swing * 0.2, armW, armLen, front ? cfg.suit : cfg.suitShade);
      r(ctx, ax, shoulderY + armLen - 3 + swing * 0.2, armW, 5, cfg.skin); // 手
    }
  }

  // キャラ選択サムネ用(正面固定・小さめ)
  function drawThumb(canvas, char) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    // サムネはcanvas下寄せで足元を合わせる
    drawTeacher(ctx, {
      char, cx: canvas.width / 2, feetY: canvas.height - 2,
      facing: 1, action: 'idle', phase: 0.25, attackTimer: 0, blink: false,
    });
    ctx.restore();
  }

  window.Sprites = { drawTeacher, drawThumb, CHARS };
})();
