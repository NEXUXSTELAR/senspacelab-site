/* Starfield background: twinkling stars + rare shooting star. Pauses when off-screen; static if reduced motion. */
(function () {
  'use strict';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('static');
  document.querySelectorAll('[data-stars]').forEach(cv => {
    const ctx = cv.getContext('2d');
    let W = 0, H = 0, stars = [], shoot = null, visible = true, raf = 0;
    const rnd = (a, b) => a + Math.random() * (b - a);
    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2), r = cv.getBoundingClientRect();
      W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(W * H / 2600);
      stars = Array.from({ length: n }, () => ({ x: rnd(0, W), y: rnd(0, H), r: Math.random() < .08 ? rnd(1.1, 1.8) : rnd(.35, 1), a: rnd(.25, .95), p: rnd(0, Math.PI * 2), s: rnd(.4, 1.6), warm: Math.random() < .12 }));
      draw(0);
    }
    function draw(t) {
      ctx.clearRect(0, 0, W, H);
      for (const s of stars) {
        const tw = reduce ? 1 : .65 + .35 * Math.sin(t * .001 * s.s + s.p);
        ctx.globalAlpha = s.a * tw;
        ctx.fillStyle = s.warm ? '#FFD9B8' : '#E8EEFF';
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill();
      }
      if (shoot) {
        const k = (t - shoot.t0) / 900;
        if (k > 1) shoot = null;
        else {
          const x = shoot.x + shoot.dx * k, y = shoot.y + shoot.dy * k;
          const g = ctx.createLinearGradient(x, y, x - shoot.dx * .25, y - shoot.dy * .25);
          g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.globalAlpha = 1 - k; ctx.strokeStyle = g; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - shoot.dx * .25, y - shoot.dy * .25); ctx.stroke();
        }
      } else if (!reduce && Math.random() < .0025) shoot = { x: rnd(W * .2, W), y: rnd(0, H * .4), dx: -rnd(250, 420), dy: rnd(120, 200), t0: t };
      ctx.globalAlpha = 1;
    }
    function loop(t) { if (visible) draw(t); raf = requestAnimationFrame(loop); }
    new ResizeObserver(resize).observe(cv);
    if ('IntersectionObserver' in window) new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(cv);
    resize();
    if (!reduce) raf = requestAnimationFrame(loop);
  });
})();
