/* 手机：四人拼合 WebP 精灵图 + 逐帧展开/收起，60fps。
   几何取自 cellphone_*.psb.m.json 的 originX/originY，show/close 由帧数推导，不存帧数组。
   资源烘焙在 ui/phone/，运行时不依赖任何外部工具或数据。

   独立层用 1920×1080 世界坐标、contain 等比缩放贴底，水平按 originX 对齐，
   任何视口手机的水平占比都等于全屏，既不变形也不被裁切。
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
    var MSGWIN_TOP = 790;  // 对话框底条上沿（1920×1080 世界坐标），以下区域交给 HUD/委托处理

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
        // 只拦「手机露出对话框的那部分」：点在对话框底条上沿以下不算点手机，
        // 照常冒泡到 document 的「点画面推进下一句」委托。
        el.addEventListener('click', function (e) {
            if (isUnderDialog(e.clientY)) return;
            e.stopPropagation();
        });
        fit();
        window.addEventListener('resize', fit);
    }

    /* contain 等比：s = min(vw/1920, vh/1080)，1920×1080 画布完整落进视口、贴底。
       X/Y 同一个 s，手机既不变形也不会像 HUD 的 vh/800 基准那样在宽屏下被裁掉顶部。 */
    function fitScale() {
        var s = Math.min(window.innerWidth / BASE_W, window.innerHeight / BASE_H);
        return (isFinite(s) && s > 0) ? s : 1;
    }
    /* 水平不居中：把手机 originX 放到与全屏相同的视口占比位置。
       居中会让宽屏（s 由高度决定）两侧留白、手机左移；这里按 originX*s + left = originX*vw/1920
       反推 left，使 left 恒为 originX*(1/sW - 1/s)，占比锁定全屏值。 */
    function fit() {
        if (!layer) return;
        var s = fitScale(), d = D[current] || D.okabe;
        var fullX = d.origin[0] / BASE_W;                 // 全屏时手机左沿的视口占比
        var left = fullX * window.innerWidth - d.origin[0] * s;
        layer.style.left = (isFinite(left) ? left : 0) + 'px';
        layer.style.transform = 'scale(' + s + ')';
    }
    // 对话框按自己的 HUD 变换贴底（s = min(vw/1920, vh/800)），
    // 与手机层的 contain s 不同，所以这里用 HUD 的缩放反推世界 y 再判断底条范围。
    function isUnderDialog(clientY) {
        var hs = Math.min(window.innerWidth / BASE_W, window.innerHeight / 800);
        if (!isFinite(hs) || hs <= 0) hs = 1;
        var worldY = (clientY - (window.innerHeight - BASE_H * hs)) / hs;
        return worldY >= MSGWIN_TOP;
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
        fit();   // 换角色时 originX 变了，水平占比要按新锚点重算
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
