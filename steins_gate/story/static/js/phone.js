/* 手机：四人拼合 WebP 精灵图 + 逐帧展开/收起，60fps。
   几何取自 cellphone_*.psb.m.json 的 originX/originY，show/close 由帧数推导，不存帧数组。
   资源烘焙在 ui/phone/，运行时不依赖任何外部工具或数据。

   独立层，以全屏 1920×1080 为基准：X/Y 分别按 vw/1920、vh/1080 缩放，原点贴左上，
   使手机 left/top/宽/高 占视口比例恒等于全屏（约 68% / 3.6% / 29% / 99%）。
   z-index 夹在角色（canvas z:1）与对话框（#st-hud z:5）之间。 */
(function () {
    'use strict';

    window.PhoneData = {
        okabe: { file: 'static/ui/phone/cellphone_okabe.webp', cols: 8, rows: 4,
            cell: [556, 1069], origin: [1307, 39], count: 30 },
        faris: { file: 'static/ui/phone/cellphone_faris.webp', cols: 8, rows: 3,
            cell: [1042, 1039], origin: [1066, 23], count: 21 },
        mayuri: { file: 'static/ui/phone/cellphone_mayuri.webp', cols: 8, rows: 4,
            cell: [935, 1079], origin: [1114, 40], count: 30 },
        moeka: { file: 'static/ui/phone/cellphone_moeka.webp', cols: 8, rows: 3,
            cell: [1048, 1040], origin: [1066, 22], count: 21 }
    };

    var D = window.PhoneData;
    var el = null, layer = null, btn = null;
    var current = '', raf = 0, startTime = 0, seq = null, closing = false;
    var FPS = 60, STEP = 1000 / FPS, HOLD = 50;   // e-mote lastTime=50
    var BASE_W = 1920, BASE_H = 1080;

    // 帧序列由帧数推导，不落数组：show = 0..n-1，close = n-1..0，不足 50 帧用终帧补齐。
    function frames(count, reverse) {
        var a = [], last = Math.max(0, count - 1);
        for (var i = 0; i < count; i++) a.push(reverse ? last - i : i);
        while (a.length < HOLD) a.push(reverse ? 0 : last);
        return a;
    }

    function mount() {
        if (el) return;
        el = document.getElementById('st-phone');
        layer = el.parentElement;
        btn = document.querySelector('#st-pcbt .pcbt-phone');
        el.hidden = true;
        // 点击手机界面只留在这里，不冒泡到 document 的「点画面推进下一句」委托。
        el.addEventListener('click', function (e) { e.stopPropagation(); });
        fit();
        window.addEventListener('resize', fit);
    }

    /* 全屏 1920×1080 是唯一基准：X/Y 各自按视口比例缩放、原点贴左上。
       手机上手机相对视口的占比（left 68% / top 3.6% / 宽 29% / 高 99%）在任何窗口都等于全屏，
       全屏与非全屏大小位置严格一致——这是 contain/cover 都做不到的。 */
    function fit() {
        if (!layer) return;
        var sx = window.innerWidth / BASE_W, sy = window.innerHeight / BASE_H;
        if (!isFinite(sx) || sx <= 0) sx = 1;
        if (!isFinite(sy) || sy <= 0) sy = 1;
        layer.style.transform = 'scale(' + sx + ', ' + sy + ')';
    }

    /* 播放中把 PHONE 按钮切成第 4 格（灰字+红斜线），并标记 aria-disabled；
       状态由动效层独占，避免编辑层在动画中途改写 is-on。 */
    function setBusy(on) {
        if (!btn) return;
        btn.classList.toggle('is-busy', on);
        btn.setAttribute('aria-disabled', on ? 'true' : 'false');
    }
    function isBusy() { return !!raf; }

    // 几何与背景整段动画不变，只在换角色时写一次；逐帧只改 background-position。
    function layout() {
        var d = D[current];
        el.style.left = d.origin[0] + 'px';
        el.style.top = d.origin[1] + 'px';
        el.style.width = d.cell[0] + 'px';
        el.style.height = d.cell[1] + 'px';
        el.style.backgroundImage = 'url(' + d.file + ')';
        el.style.backgroundSize = (d.cols * d.cell[0]) + 'px ' + (d.rows * d.cell[1]) + 'px';
    }
    function paint(frame) {
        var d = D[current], f = Math.max(0, Math.min(d.count - 1, frame));
        var col = f % d.cols, row = Math.floor(f / d.cols);
        el.style.backgroundPosition = (-col * d.cell[0]) + 'px ' + (-row * d.cell[1]) + 'px';
    }
    // e-mote 的 lastTime 补帧在序列尾部是一串相同帧，播放时空转只会让收起停在终帧上卡顿。
    // 裁掉尾部连续重复帧：终帧本身仍会画到，之后立即 hidden / 停在 normal。
    function trimTail(list) {
        var n = list.length;
        while (n > 1 && list[n - 1] === list[n - 2]) n--;
        return n === list.length ? list : list.slice(0, n);
    }
    function tick(now) {
        var n = Math.min(seq.length - 1, Math.floor((now - startTime) / STEP));
        paint(seq[n]);
        if (n < seq.length - 1) { raf = requestAnimationFrame(tick); return; }
        raf = 0;
        setBusy(false);
        if (closing) { el.hidden = true; current = ''; el.style.pointerEvents = 'none'; }
        // 展开：最后一帧就是 normal，无需再补写；收起：上一行已隐藏。
    }
    function play(list, isClosing) {
        if (raf) cancelAnimationFrame(raf);
        seq = trimTail(list); closing = isClosing; startTime = performance.now();
        setBusy(true);
        paint(seq[0]); raf = requestAnimationFrame(tick);
    }
    function set(role) {
        if (!el) mount();
        if (raf) return false;   // 播放中不打断、不重播：忽略本次请求
        var next = (role === 'none' || !role || !D[role]) ? '' : String(role);
        if (next === current) return false;
        if (!next) {
            if (!current) return false;
            play(frames(D[current].count, true), true);   // 收起期间保持可拦截，结束时由 tick 关掉
            return true;
        }
        current = next; el.hidden = false; el.style.pointerEvents = 'auto';
        layout();
        play(frames(D[current].count, false), false);
        return true;
    }
    window.CellPhone = {
        set: set,
        roles: Object.keys(D),
        current: function () { return current; },
        isBusy: isBusy,
        playing: isBusy,
        data: D,
        frames: frames,
        fit: fit
    };

    // 尽早装好 resize 监听与初始 cover 变换，不等第一次展开
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
    else mount();
})();
