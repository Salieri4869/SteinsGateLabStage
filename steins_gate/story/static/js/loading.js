/* 加载开场：dialog.psb.m / NOTIFY.show 的 30 帧 stencil 擦入。
   JSON 里 L1「ダイアログ枠ワイプ」以 #mask/0 作 stencil、stc.wrt 1→0，
   L0「ベース」opa 0→1；灰线框子层常显但同样受 stencil。
   #mask/0 是沿框体轮廓的灰度图而非线性渐变，已按 wrt 烘焙成
   1920×512×30 的 alpha 序列；这里只做尺寸适配、逐帧推进与重播复位。 */
(function (global) {
    'use strict';

    var BASE_W = 1920, BASE_H = 512;
    var FRAMES = 30, CELL_H = 512, DURATION = 1000;   // lastTime=30 @ 30fps
    var host = null, art = null, masked = null, base = null, observer = null, raf = 0;

    function fit() {
        if (!host || !art) return;
        var w = host.clientWidth, h = host.clientHeight;
        if (!w || !h) return;
        var s = Math.min(w / BASE_W, h / BASE_H);
        art.style.setProperty('--load-scale', (isFinite(s) && s > 0) ? s.toFixed(5) : '1');
    }

    function setFrame(i) {
        if (!masked) return;
        i = Math.max(0, Math.min(FRAMES - 1, i | 0));
        masked.style.setProperty('--load-mask-y', (-i * CELL_H) + 'px');
    }

    function play() {
        if (!masked || !base) return;
        if (raf) { cancelAnimationFrame(raf); raf = 0; }
        base.style.animation = 'none';
        void base.offsetWidth;                  // 强制回流，让 opacity 动画从 0 重起
        base.style.animation = '';
        setFrame(0);
        var start = performance.now();
        function step(now) {
            var p = (now - start) / DURATION;
            if (p >= 1) { setFrame(FRAMES - 1); raf = 0; return; }
            setFrame(Math.round(p * (FRAMES - 1)));
            raf = requestAnimationFrame(step);
        }
        raf = requestAnimationFrame(step);
        fit();
    }

    function init() {
        host = document.getElementById('st-loading');
        if (!host) return;
        art = host.querySelector('.st-load-art');
        masked = host.querySelector('.st-load-masked');
        base = host.querySelector('.st-load-base');
        setFrame(0);
        fit();
        if (global.ResizeObserver && host.parentElement) {
            observer = new ResizeObserver(fit);
            observer.observe(host.parentElement);
            observer.observe(host);
        } else {
            global.addEventListener('resize', fit);
        }
    }

    global.SGLoading = {
        init: init, play: play, fit: fit, setFrame: setFrame,
        frames: FRAMES, duration: DURATION
    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})(window);
