/* 분진 → 스팀 정화 배경 효과 (첫 화면 · 새집증후군 케어)
 * - 외부 라이브러리 없이 <canvas> 하나로 그리는 원근(z 깊이) 입자.
 * - 처음: 크기·밝기·속도가 깊이마다 다른 분진이 천천히 떠다님.
 * - 스크롤(또는 마우스·손가락)로 스팀 웨이브가 지나가면, 지나간 자리의 분진은 바깥으로 밀려나며 사라지고
 *   일부가 민트·흰색 반짝이로 바뀜. 위로 스크롤하면 그대로 되감김(스크롤 위치만으로 상태가 정해짐).
 * - 캔버스는 pointer-events:none → 버튼·링크·글자 선택을 막지 않음.
 * - PC(768px 이상) 90개, 휴대폰 40개. 화면 밖이거나 탭이 숨으면 멈춤. 움직임 줄이기 설정이면 정지 화면 한 장만.
 * 사용: <section data-purify="dark|light" data-purify-mode="top|enter"> */
(function () {
  'use strict';
  var REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var THEMES = {
    // 어두운 첫 화면(사진 위 어두운 막) — 분진은 탁한 베이지, 정화 후 민트·흰색
    dark: { dust: [196, 182, 160], dustA: 0.55, spark: [[127, 227, 234], [255, 255, 255]], sparkA: 0.9, steam: [200, 245, 247], steamA: 0.16, clean: [127, 227, 234], cleanA: 0.06 },
    // 흰 섹션 — 글자 가독성을 위해 더 옅게, 정화 후 브랜드 청록(#0D8993)·민트
    light: { dust: [128, 112, 94], dustA: 0.32, spark: [[13, 137, 147], [92, 205, 212]], sparkA: 0.55, steam: [13, 137, 147], steamA: 0.07, clean: [228, 243, 244], cleanA: 0.55 }
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function smooth(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a.toFixed(3) + ')'; }
  // 같은 입자는 늘 같은 값을 갖도록 고정 난수(새로고침해도 배치가 크게 튀지 않음)
  function rng(seed) { return function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }

  function Field(sec) {
    var theme = THEMES[sec.getAttribute('data-purify')] || THEMES.dark;
    var mode = sec.getAttribute('data-purify-mode') || 'enter';
    var cv = document.createElement('canvas');
    cv.className = 'purify-cv';
    cv.setAttribute('aria-hidden', 'true');
    var anchor = sec.querySelector('[data-purify-before]');
    if (anchor) sec.insertBefore(cv, anchor); else sec.insertBefore(cv, sec.firstChild);
    var ctx = cv.getContext('2d');
    var W = 0, H = 0, DPR = 1, parts = [], running = false, visible = false, raf = 0, last = 0;
    var prog = 0, progTarget = 0;
    var ptr = { x: -9999, y: -9999, on: false, power: 0 };
    var cam = { x: 0, y: 0, tx: 0, ty: 0 };

    function build() {
      var n = innerWidth >= 768 ? 90 : 40;
      var r = rng(sec.id ? sec.id.length * 7919 + 13 : 4242);
      parts = [];
      for (var i = 0; i < n; i++) {
        parts.push({
          x: r() * 2.4 - 1.2, y: r() * 2.4 - 1.2, z: 1 + r() * 3,        // z: 1(가까움) ~ 4(멀리)
          vx: (r() - 0.5) * 0.04, vy: -0.01 - r() * 0.03, vz: -(0.02 + r() * 0.05),
          s: 0.6 + r() * 1.2,                                            // 기본 크기
          ph: r() * Math.PI * 2,                                         // 흔들림 위상
          jit: (r() - 0.5) * 0.12,                                       // 웨이브 앞머리 들쭉날쭉
          spark: i % 3 === 0,                                            // 3개 중 1개만 반짝이로(소량)
          ang: r() * Math.PI * 2, mix: 0
        });
      }
    }

    function resize() {
      var rc = sec.getBoundingClientRect();
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      W = Math.max(1, Math.round(rc.width)); H = Math.max(1, Math.round(rc.height));
      cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
      cv.style.width = W + 'px'; cv.style.height = H + 'px';
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      var want = innerWidth >= 768 ? 90 : 40;
      if (parts.length !== want) build();
      readScroll();
      if (REDUCE) draw(0);
    }

    // 스크롤 → 정화 진행도(0~1). top: 첫 화면을 내려가는 만큼 / enter: 섹션이 화면에 들어오는 만큼
    function readScroll() {
      var rc = sec.getBoundingClientRect(), vh = innerHeight;
      if (mode === 'top') progTarget = clamp(-rc.top / (rc.height * 0.55), 0, 1);
      else progTarget = clamp((vh * 0.9 - rc.top) / (Math.min(rc.height, vh) * 0.95), 0, 1);
    }

    function project(p) {
      var f = 1 / p.z, sc = Math.max(W, H) * 0.55;
      return { x: W / 2 + (p.x - cam.x) * f * sc, y: H / 2 + (p.y - cam.y) * f * sc, f: f };
    }

    function step(dt) {
      prog += (progTarget - prog) * Math.min(1, dt * 4);
      cam.x += (cam.tx - cam.x) * Math.min(1, dt * 2.5);
      cam.y += (cam.ty - cam.y) * Math.min(1, dt * 2.5);
      ptr.power += ((ptr.on ? 1 : 0) - ptr.power) * Math.min(1, dt * 5);
      var t = last / 1000;
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        p.x += (p.vx + Math.sin(t * 0.6 + p.ph) * 0.012) * dt;
        p.y += (p.vy + Math.cos(t * 0.5 + p.ph) * 0.01) * dt;
        p.z += p.vz * dt;
        if (p.z < 0.9) { p.z = 4; }                       // 너무 가까워지면 멀리서 다시
        if (p.y < -1.4) p.y = 1.4; if (p.y > 1.4) p.y = -1.4;
        if (p.x < -1.4) p.x = 1.4; if (p.x > 1.4) p.x = -1.4;
      }
    }

    function draw(dt) {
      ctx.clearRect(0, 0, W, H);
      var wx = -0.25 * W + prog * 1.5 * W;               // 웨이브 앞머리(왼쪽 → 오른쪽)
      var t = last / 1000;

      // 정화된 자리: 맑은 빛감(아주 옅게)
      if (wx > 0) {
        // 정화된 자리 전체에 고르게, 웨이브 앞머리 쪽은 부드럽게 사라지게(경계선이 생기지 않도록)
        var ca = theme.cleanA * 0.45 * smooth(prog * 3), soft = Math.max(160, W * 0.22);
        var g = ctx.createLinearGradient(wx - soft, 0, wx, 0);
        g.addColorStop(0, rgba(theme.clean, ca));
        g.addColorStop(1, rgba(theme.clean, 0));
        ctx.fillStyle = rgba(theme.clean, ca); ctx.fillRect(0, 0, Math.max(0, Math.min(W, wx - soft)), H);
        ctx.fillStyle = g; ctx.fillRect(Math.max(0, wx - soft), 0, Math.min(W, wx) - Math.max(0, wx - soft), H);
      }
      // 스팀 웨이브(부드러운 띠, 살짝 일렁임)
      if (prog > 0.001 && prog < 0.999) {
        var bw = Math.max(120, W * 0.18);
        for (var k = 0; k < 3; k++) {
          var off = Math.sin(t * 1.3 + k * 2.1) * bw * 0.18;
          var sg = ctx.createLinearGradient(wx - bw + off, 0, wx + bw * 0.4 + off, 0);
          sg.addColorStop(0, rgba(theme.steam, 0));
          sg.addColorStop(0.7, rgba(theme.steam, theme.steamA * (1 - k * 0.25)));
          sg.addColorStop(1, rgba(theme.steam, 0));
          ctx.fillStyle = sg; ctx.fillRect(wx - bw + off, 0, bw * 1.4, H);
        }
      }
      // 마우스·손가락 주변 작은 스팀
      if (ptr.power > 0.02) {
        var rg = ctx.createRadialGradient(ptr.x, ptr.y, 0, ptr.x, ptr.y, 130);
        rg.addColorStop(0, rgba(theme.steam, theme.steamA * 1.4 * ptr.power));
        rg.addColorStop(1, rgba(theme.steam, 0));
        ctx.fillStyle = rg; ctx.fillRect(ptr.x - 130, ptr.y - 130, 260, 260);
      }

      for (var i = 0; i < parts.length; i++) {
        var p = parts[i], q = project(p);
        if (q.x < -40 || q.x > W + 40 || q.y < -40 || q.y > H + 40) continue;
        // 웨이브가 지나갔는지(입자마다 앞머리를 살짝 다르게) + 포인터 근처는 국소 정화
        var target = q.x < wx + p.jit * W ? 1 : 0;
        var dx = q.x - ptr.x, dy = q.y - ptr.y, d = Math.sqrt(dx * dx + dy * dy);
        if (ptr.power > 0.05 && d < 120) target = Math.max(target, ptr.power * (1 - d / 120) * 1.6);
        target = clamp(target, 0, 1);
        p.mix += (target - p.mix) * (REDUCE ? 1 : Math.min(1, dt * 3));
        var m = smooth(p.mix), depthA = clamp(q.f * 1.4, 0.25, 1);

        // 분진: 바깥(오른쪽 위·포인터 반대쪽)으로 밀려나며 흐려짐
        if (m < 0.99) {
          var push = m * 70 * q.f * 2;
          var ax = Math.cos(p.ang) * 0.5 + 0.8, ay = Math.sin(p.ang) * 0.6 - 0.4;
          if (d < 140 && d > 0) { ax += dx / d; ay += dy / d; }
          var r = p.s * q.f * 2.6 * (1 - m * 0.4);
          ctx.fillStyle = rgba(theme.dust, theme.dustA * depthA * (1 - m));
          ctx.beginPath(); ctx.arc(q.x + ax * push, q.y + ay * push, Math.max(0.6, r), 0, 6.283); ctx.fill();
        }
        // 반짝이: 소량만, 은은하게 깜빡임
        if (p.spark && m > 0.01) {
          var c = theme.spark[i % 2], tw = 0.65 + 0.35 * Math.sin(t * 2.4 + p.ph);
          var a = theme.sparkA * m * tw * depthA, sz = (1 + p.s) * q.f * 2.2 * (0.6 + 0.4 * m);
          ctx.fillStyle = rgba(c, a * 0.35);
          ctx.beginPath(); ctx.arc(q.x, q.y, sz * 2.4, 0, 6.283); ctx.fill();
          ctx.strokeStyle = rgba(c, a); ctx.lineWidth = Math.max(0.8, sz * 0.35);
          ctx.beginPath(); ctx.moveTo(q.x - sz * 1.8, q.y); ctx.lineTo(q.x + sz * 1.8, q.y);
          ctx.moveTo(q.x, q.y - sz * 1.8); ctx.lineTo(q.x, q.y + sz * 1.8); ctx.stroke();
        }
      }
    }

    function loop(now) {
      if (!running) return;
      var dt = Math.min(0.05, (now - (last || now)) / 1000);
      last = now;
      step(dt); draw(dt);
      raf = requestAnimationFrame(loop);
    }
    function start() { if (running || REDUCE || !visible || document.hidden) return; running = true; last = 0; raf = requestAnimationFrame(loop); }
    function stop() { running = false; cancelAnimationFrame(raf); }

    // 캔버스는 포인터를 안 받으므로 섹션에서 위치만 읽음(클릭·선택은 그대로 통과)
    sec.addEventListener('pointermove', function (e) {
      var rc = sec.getBoundingClientRect();
      ptr.x = e.clientX - rc.left; ptr.y = e.clientY - rc.top; ptr.on = true;
      cam.tx = (ptr.x / W - 0.5) * 0.18; cam.ty = (ptr.y / H - 0.5) * 0.12;   // 살짝 시점 이동(원근감)
    }, { passive: true });
    sec.addEventListener('pointerleave', function () { ptr.on = false; cam.tx = 0; cam.ty = 0; }, { passive: true });
    sec.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') ptr.on = false; }, { passive: true });

    addEventListener('scroll', readScroll, { passive: true });
    addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', function () { document.hidden ? stop() : start(); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { visible = es[0].isIntersecting; visible ? start() : stop(); }, { rootMargin: '80px' }).observe(sec);
    } else { visible = true; }

    build(); resize();
    if (REDUCE) { prog = progTarget = 0.5; draw(0); }  // 정지 화면: 정화 전·후가 반씩 보이는 한 장
    else start();
    sec._purify = { get progress() { return prog; }, get count() { return parts.length; }, get running() { return running; } };
  }

  function init() {
    var els = document.querySelectorAll('[data-purify]');
    for (var i = 0; i < els.length; i++) if (!els[i]._purify) Field(els[i]);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
