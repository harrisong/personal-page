// Keep game coordinates independent of the screen's physical pixel density.
class CanvasSurface {
    static instances = new Set();

    constructor(canvas, redraw) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        this.redraw = redraw;
        this.setSize(canvas.width, canvas.height);
        CanvasSurface.instances.add(this);
        if ('ResizeObserver' in window) {
            this.observer = new ResizeObserver(() => this.refresh());
            this.observer.observe(canvas);
        }
        document.fonts.ready.then(() => this.redraw());
    }

    setSize(width, height) {
        this.width = width;
        this.height = height;
        this.canvas.style.width = `${width}px`;
        this.canvas.style.aspectRatio = `${width} / ${height}`;
        this.resize();
    }

    resize() {
        const rect = this.canvas.getBoundingClientRect();
        const displayWidth = rect.width || this.width;
        const displayHeight = rect.height || this.height;
        const ratio = window.devicePixelRatio || 1;
        const width = Math.max(1, Math.round(displayWidth * ratio));
        const height = Math.max(1, Math.round(displayHeight * ratio));
        const changed = this.canvas.width !== width || this.canvas.height !== height;
        if (changed) {
            this.canvas.width = width;
            this.canvas.height = height;
        }
        // setTransform replaces the previous scale, avoiding cumulative zoom.
        this.ctx.setTransform(width / this.width, 0, 0, height / this.height, 0, 0);
        return changed;
    }

    refresh() {
        // Hidden experiments keep their current image until shown again.
        if (!this.canvas.getClientRects().length) return;
        if (this.resize()) this.redraw();
    }

    point(event) {
        const rect = this.canvas.getBoundingClientRect();
        return {
            x: (event.clientX - rect.left) * this.width / rect.width,
            y: (event.clientY - rect.top) * this.height / rect.height
        };
    }

    static refreshAll() {
        CanvasSurface.instances.forEach(surface => surface.refresh());
    }
}

window.addEventListener('resize', () => CanvasSurface.refreshAll());

// Moving the window between monitors can change density without a CSS resize.
function watchCanvasDensity() {
    const media = matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    media.addEventListener('change', () => {
        CanvasSurface.refreshAll();
        window.dispatchEvent(new Event('canvasdensitychange'));
        watchCanvasDensity();
    }, { once: true });
}
watchCanvasDensity();
