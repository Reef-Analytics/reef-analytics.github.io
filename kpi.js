// KPI tiles: count up once when scrolled into view.
// Based on the ideas in the MIT-licensed "KPI Counter" by PrequelUI Animate (21st.dev).
// Without JavaScript, or with reduced motion on, the final values simply show.
(function () {
    var box = document.querySelector("[data-kpis]");
    if (!box || !("IntersectionObserver" in window)) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    var nums = box.querySelectorAll("[data-count]");
    var format = function (el, v) {
        el.textContent = v.toFixed(Number(el.dataset.decimals || 0)) + (el.dataset.suffix || "");
    };
    nums.forEach(function (el) { format(el, 0); });
    box.classList.add("is-armed");

    var run = function () {
        box.classList.add("is-in");
        var start = performance.now(), dur = 900;
        var step = function (now) {
            var t = Math.min(1, (now - start) / dur);
            var e = 1 - Math.pow(1 - t, 3); // ease out
            nums.forEach(function (el) { format(el, Number(el.dataset.count) * e); });
            if (t < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
    };

    var io = new IntersectionObserver(function (entries) {
        if (entries.some(function (en) { return en.isIntersecting; })) { io.disconnect(); run(); }
    }, { threshold: 0.4 });
    io.observe(box);
})();
